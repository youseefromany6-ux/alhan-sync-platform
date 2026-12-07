/**
 * Alhan Sync Platform - Secure Media Storage Service
 * Security First: Validates files, generates random UUID filenames (preventing
 * path traversal or filename collisions), and enforces strict bucket isolation.
 */

import { supabase } from "../config/supabase-client.js";
import {
  validateAudioFile,
  validatePageImageFile,
} from "../utils/validator.js";
import { isSafeHttpUrl } from "../utils/sanitizer.js";

const AUDIO_BUCKET = "hymn-audio";
const PAGES_BUCKET = "hymn-pages";

const MIME_TO_EXT = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

/**
 * Generates a cryptographically random, path-safe filename with a verified extension.
 *
 * @param {string} mimeType - Verified file MIME type
 * @returns {string} Safe filename (e.g., "c9b1e2a4-...-8f12.mp3")
 */
function buildSafeFilename(mimeType) {
  const ext = MIME_TO_EXT[mimeType] || "bin";
  const randomId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  return `${randomId}.${ext}`;
}

/**
 * Uploads a validated audio file to the 'hymn-audio' bucket.
 *
 * @param {File} file - Audio file selected by admin
 * @returns {Promise<{ success: boolean, url?: string, error?: string }>}
 */
export async function uploadHymnAudio(file) {
  const validation = validateAudioFile(file);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const safeFileName = buildSafeFilename(file.type);

  const { error: uploadError } = await supabase.storage
    .from(AUDIO_BUCKET)
    .upload(safeFileName, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    return {
      success: false,
      error:
        "فشل رفع الملف الصوتي. تأكد من تسجيل الدخول كمدير ومن الاتصال بالإنترنت.",
    };
  }

  const { data: urlData } = supabase.storage
    .from(AUDIO_BUCKET)
    .getPublicUrl(safeFileName);

  const publicUrl = urlData?.publicUrl || "";
  if (!isSafeHttpUrl(publicUrl)) {
    return { success: false, error: "تعذر الحصول على رابط آمن للملف الصوتي." };
  }

  return { success: true, url: publicUrl };
}

/**
 * Uploads a validated hymn page image to the 'hymn-pages' bucket.
 *
 * @param {File} file - Image file selected by admin
 * @returns {Promise<{ success: boolean, url?: string, error?: string }>}
 */
export async function uploadHymnPageImage(file) {
  const validation = validatePageImageFile(file);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const safeFileName = buildSafeFilename(file.type);

  const { error: uploadError } = await supabase.storage
    .from(PAGES_BUCKET)
    .upload(safeFileName, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    return {
      success: false,
      error:
        "فشل رفع صورة الصفحة. تأكد من تسجيل الدخول كمدير ومن صيغة وحجم الصورة.",
    };
  }

  const { data: urlData } = supabase.storage
    .from(PAGES_BUCKET)
    .getPublicUrl(safeFileName);

  const publicUrl = urlData?.publicUrl || "";
  if (!isSafeHttpUrl(publicUrl)) {
    return { success: false, error: "تعذر الحصول على رابط آمن لصورة الصفحة." };
  }

  return { success: true, url: publicUrl };
}

/**
 * Deletes an uploaded file from a bucket using its public URL.
 * Used for cleanup when deleting hymns or rolling back failed saves.
 *
 * @param {'hymn-audio' | 'hymn-pages'} bucketName - Target storage bucket
 * @param {string} publicUrl - Public URL of the stored file
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteStorageFile(bucketName, publicUrl) {
  if (!publicUrl || typeof publicUrl !== "string") {
    return { success: false };
  }

  try {
    const marker = `/object/public/${bucketName}/`;
    const markerIndex = publicUrl.indexOf(marker);
    if (markerIndex === -1) {
      return { success: false };
    }

    const filePath = decodeURIComponent(
      publicUrl.slice(markerIndex + marker.length),
    );
    if (!filePath || filePath.includes("..") || filePath.includes("/")) {
      return { success: false };
    }

    const { error } = await supabase.storage
      .from(bucketName)
      .remove([filePath]);
    return { success: !error };
  } catch {
    return { success: false };
  }
}
