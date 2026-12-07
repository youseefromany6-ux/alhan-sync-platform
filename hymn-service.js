/**
 * Alhan Sync Platform - Categories & Hymns Data Service
 * Priority 1: Data Integrity (atomic rollback on partial failure)
 * Priority 2: Security First (strict input validation & RLS enforcement)
 */

import { supabase } from "../config/supabase-client.js";
import {
  validateCategoryInput,
  validateHymnInput,
  validateAudioFile,
  validatePageImageFile,
} from "../utils/validator.js";
import {
  uploadHymnAudio,
  uploadHymnPageImage,
  deleteStorageFile,
} from "./storage-service.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Fetches all categories ordered by sort_order then creation date.
 */
export async function fetchCategories() {
  const { data, error } = await supabase
    .from("categories")
    .select("id, title, description, sort_order, created_at")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return {
      success: false,
      error: "تعذر تحميل التصنيفات. تحقق من الاتصال بالإنترنت.",
    };
  }

  return { success: true, data: data || [] };
}

/**
 * Creates a new category after strict input validation.
 */
export async function createCategory({
  title,
  description = "",
  sortOrder = 0,
}) {
  const validation = validateCategoryInput(title, description, sortOrder);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const { data, error } = await supabase
    .from("categories")
    .insert([validation.data])
    .select("id, title, description, sort_order")
    .single();

  if (error) {
    return {
      success: false,
      error: "فشل حفظ التصنيف. تأكد من تسجيل الدخول كمدير.",
    };
  }

  return { success: true, data };
}

/**
 * Deletes a category by ID. Fails safely if hymns still reference it.
 */
export async function deleteCategory(categoryId) {
  if (!UUID_REGEX.test(String(categoryId || ""))) {
    return { success: false, error: "معرف التصنيف غير صالح." };
  }

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId);

  if (error) {
    // PostgreSQL foreign key violation code 23503
    if (error.code === "23503") {
      return {
        success: false,
        error:
          "لا يمكن حذف هذا التصنيف لأنه يحتوي على ألحان مرتبطة به. احذف الألحان أولاً.",
      };
    }
    return { success: false, error: "فشل حذف التصنيف." };
  }

  return { success: true };
}

/**
 * Fetches all hymns (including drafts) for the admin dashboard.
 */
export async function fetchAdminHymns() {
  const { data, error } = await supabase
    .from("hymns")
    .select(
      `
            id,
            title,
            audio_url,
            duration_seconds,
            is_published,
            created_at,
            category:categories ( id, title ),
            pages:hymn_pages ( id, page_number, image_url, start_time, end_time )
        `,
    )
    .order("created_at", { ascending: false });

  if (error) {
    return { success: false, error: "تعذر تحميل قائمة الألحان." };
  }

  return { success: true, data: data || [] };
}

/**
 * Creates a new hymn, uploads its audio and page images, and inserts page records.
 * Performs automatic cleanup if any step fails to preserve data consistency.
 */
export async function createHymnWithPages({
  title,
  categoryId,
  durationSeconds,
  audioFile,
  pageFiles,
  isPublished = false,
}) {
  // 1. Validate metadata
  const hymnValidation = validateHymnInput(title, categoryId, durationSeconds);
  if (!hymnValidation.valid) {
    return { success: false, error: hymnValidation.error };
  }

  // 2. Validate audio file
  const audioValidation = validateAudioFile(audioFile);
  if (!audioValidation.valid) {
    return { success: false, error: audioValidation.error };
  }

  // 3. Validate page images before uploading anything
  const filesArray = Array.from(pageFiles || []);
  if (filesArray.length === 0) {
    return {
      success: false,
      error: "يرجى اختيار صورة واحدة على الأقل لصفحات اللحن.",
    };
  }

  for (let i = 0; i < filesArray.length; i++) {
    const imgCheck = validatePageImageFile(filesArray[i]);
    if (!imgCheck.valid) {
      return {
        success: false,
        error: `خطأ في صورة الصفحة رقم (${i + 1}): ${imgCheck.error}`,
      };
    }
  }

  // 4. Upload audio file
  const audioUpload = await uploadHymnAudio(audioFile);
  if (!audioUpload.success) {
    return { success: false, error: audioUpload.error };
  }

  // 5. Upload all page images sequentially to preserve exact page order
  const uploadedPageUrls = [];
  for (let i = 0; i < filesArray.length; i++) {
    const pageUpload = await uploadHymnPageImage(filesArray[i]);
    if (!pageUpload.success) {
      // Rollback previously uploaded files
      await deleteStorageFile("hymn-audio", audioUpload.url);
      for (const url of uploadedPageUrls) {
        await deleteStorageFile("hymn-pages", url);
      }
      return {
        success: false,
        error: `فشل رفع صورة الصفحة رقم (${i + 1}): ${pageUpload.error}`,
      };
    }
    uploadedPageUrls.push(pageUpload.url);
  }

  // 6. Insert hymn record
  const { data: hymnRecord, error: hymnInsertError } = await supabase
    .from("hymns")
    .insert([
      {
        title: hymnValidation.data.title,
        category_id: hymnValidation.data.category_id,
        audio_url: audioUpload.url,
        duration_seconds: hymnValidation.data.duration_seconds,
        is_published: Boolean(isPublished),
      },
    ])
    .select("id")
    .single();

  if (hymnInsertError || !hymnRecord) {
    await deleteStorageFile("hymn-audio", audioUpload.url);
    for (const url of uploadedPageUrls) {
      await deleteStorageFile("hymn-pages", url);
    }
    return { success: false, error: "فشل حفظ بيانات اللحن في قاعدة البيانات." };
  }

  // 7. Build initial sequential page time ranges (refined in Stage 3 Sync Tool)
  const totalDuration = hymnValidation.data.duration_seconds;
  const sliceDuration = totalDuration / uploadedPageUrls.length;

  const pagesPayload = uploadedPageUrls.map((imageUrl, index) => {
    const startTime = Number((index * sliceDuration).toFixed(3));
    const endTime =
      index === uploadedPageUrls.length - 1
        ? totalDuration
        : Number(((index + 1) * sliceDuration).toFixed(3));

    return {
      hymn_id: hymnRecord.id,
      page_number: index + 1,
      image_url: imageUrl,
      start_time: startTime,
      end_time: Math.max(endTime, Number((startTime + 0.1).toFixed(3))),
    };
  });

  const { error: pagesInsertError } = await supabase
    .from("hymn_pages")
    .insert(pagesPayload);

  if (pagesInsertError) {
    // Rollback hymn record and uploaded media
    await supabase.from("hymns").delete().eq("id", hymnRecord.id);
    await deleteStorageFile("hymn-audio", audioUpload.url);
    for (const url of uploadedPageUrls) {
      await deleteStorageFile("hymn-pages", url);
    }
    return { success: false, error: "فشل حفظ صفحات اللحن في قاعدة البيانات." };
  }

  return { success: true, hymnId: hymnRecord.id };
}

/**
 * Updates the published visibility status of a hymn.
 */
export async function toggleHymnPublish(hymnId, isPublished) {
  if (!UUID_REGEX.test(String(hymnId || ""))) {
    return { success: false, error: "معرف اللحن غير صالح." };
  }

  const { error } = await supabase
    .from("hymns")
    .update({ is_published: Boolean(isPublished) })
    .eq("id", hymnId);

  if (error) {
    return { success: false, error: "فشل تحديث حالة نشر اللحن." };
  }

  return { success: true };
}

/**
 * Deletes a hymn, its database records (via CASCADE), and its associated storage files.
 */
export async function deleteHymn(hymnId) {
  if (!UUID_REGEX.test(String(hymnId || ""))) {
    return { success: false, error: "معرف اللحن غير صالح." };
  }

  // Fetch media URLs first so we can remove files from Storage
  const { data: hymnData } = await supabase
    .from("hymns")
    .select("audio_url, pages:hymn_pages ( image_url )")
    .eq("id", hymnId)
    .maybeSingle();

  const { error } = await supabase.from("hymns").delete().eq("id", hymnId);

  if (error) {
    return { success: false, error: "فشل حذف اللحن." };
  }

  // Best-effort cleanup of stored files
  if (hymnData?.audio_url) {
    await deleteStorageFile("hymn-audio", hymnData.audio_url);
  }

  if (Array.isArray(hymnData?.pages)) {
    for (const page of hymnData.pages) {
      if (page?.image_url) {
        await deleteStorageFile("hymn-pages", page.image_url);
      }
    }
  }

  return { success: true };
}
