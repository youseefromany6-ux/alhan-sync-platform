/**
 * Alhan Sync Platform - Input & File Validation Utilities
 * Priority 1: Data Integrity | Priority 2: Security First
 */

import { sanitizeText } from "./sanitizer.js";

const MAX_AUDIO_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB (matches storage policy)
const ALLOWED_AUDIO_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
  "audio/wav",
];

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (matches storage policy)
const ALLOWED_IMAGE_TYPES = ["image/webp", "image/png", "image/jpeg"];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validates admin login credentials before calling Supabase Auth.
 */
export function validateLoginInput(email, password) {
  const cleanEmail = sanitizeText(email, 254).toLowerCase();
  const rawPassword = typeof password === "string" ? password : "";

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { valid: false, error: "يرجى إدخال بريد إلكتروني صحيح." };
  }

  if (rawPassword.length < 8) {
    return { valid: false, error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل." };
  }

  return {
    valid: true,
    data: { email: cleanEmail, password: rawPassword },
  };
}

/**
 * Validates category fields to match database CHECK constraints.
 */
export function validateCategoryInput(title, description = "", sortOrder = 0) {
  const cleanTitle = sanitizeText(title, 120);
  const cleanDescription = sanitizeText(description, 500);
  const parsedOrder = Number(sortOrder);

  if (cleanTitle.length < 2 || cleanTitle.length > 120) {
    return {
      valid: false,
      error: "اسم التصنيف يجب أن يكون بين 2 و 120 حرفاً.",
    };
  }

  if (!Number.isInteger(parsedOrder) || parsedOrder < 0) {
    return {
      valid: false,
      error: "ترتيب العرض يجب أن يكون رقماً صحيحاً (0 أو أكبر).",
    };
  }

  return {
    valid: true,
    data: {
      title: cleanTitle,
      description: cleanDescription || null,
      sort_order: parsedOrder,
    },
  };
}

/**
 * Validates hymn metadata before saving.
 */
export function validateHymnInput(title, categoryId, durationSeconds) {
  const cleanTitle = sanitizeText(title, 150);
  const cleanCategoryId = sanitizeText(categoryId, 60);
  const parsedDuration = Number(durationSeconds);

  if (cleanTitle.length < 2 || cleanTitle.length > 150) {
    return { valid: false, error: "اسم اللحن يجب أن يكون بين 2 و 150 حرفاً." };
  }

  if (!UUID_REGEX.test(cleanCategoryId)) {
    return { valid: false, error: "يرجى اختيار تصنيف صحيح للحن." };
  }

  if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
    return {
      valid: false,
      error: "مدة الملف الصوتي غير صالحة. تأكد من تحميل ملف صوتي سليم.",
    };
  }

  return {
    valid: true,
    data: {
      title: cleanTitle,
      category_id: cleanCategoryId,
      duration_seconds: Number(parsedDuration.toFixed(3)),
    },
  };
}

/**
 * Validates an uploaded audio file against allowed MIME types and size limits.
 */
export function validateAudioFile(file) {
  if (!(file instanceof File)) {
    return { valid: false, error: "يرجى اختيار ملف صوتي صالح." };
  }

  if (file.size <= 0) {
    return { valid: false, error: "الملف الصوتي فارغ." };
  }

  if (file.size > MAX_AUDIO_SIZE_BYTES) {
    return {
      valid: false,
      error: "حجم الملف الصوتي يتجاوز الحد الأقصى المسموح به (25 ميجابايت).",
    };
  }

  if (!ALLOWED_AUDIO_TYPES.includes(file.type)) {
    return {
      valid: false,
      error:
        "صيغة الملف الصوتي غير مدعومة. الصيغ المسموحة: MP3, M4A, OGG, WAV.",
    };
  }

  return { valid: true };
}

/**
 * Validates an uploaded hymn page image against allowed MIME types and size limits.
 */
export function validatePageImageFile(file) {
  if (!(file instanceof File)) {
    return { valid: false, error: "يرجى اختيار ملف صورة صالح." };
  }

  if (file.size <= 0) {
    return { valid: false, error: "ملف الصورة فارغ." };
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: "حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت).",
    };
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: "صيغة الصورة غير مدعومة. الصيغ المسموحة: WEBP, PNG, JPG.",
    };
  }

  return { valid: true };
}

/**
 * Validates start and end timestamps for pages or segments.
 */
export function validateTimeRange(startTime, endTime, maxDuration = null) {
  const start = Number(startTime);
  const end = Number(endTime);

  if (!Number.isFinite(start) || start < 0) {
    return { valid: false, error: "وقت البداية يجب أن يكون 0 أو أكبر." };
  }

  if (!Number.isFinite(end) || end <= start) {
    return {
      valid: false,
      error: "وقت النهاية يجب أن يكون أكبر من وقت البداية.",
    };
  }

  if (
    maxDuration !== null &&
    Number.isFinite(maxDuration) &&
    end > maxDuration + 0.5
  ) {
    return { valid: false, error: "وقت النهاية يتجاوز المدة الإجمالية للحن." };
  }

  return {
    valid: true,
    data: {
      start_time: Number(start.toFixed(3)),
      end_time: Number(end.toFixed(3)),
    },
  };
}
