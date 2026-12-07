/**
 * Alhan Sync Platform - Public Hymns & Synchronization Data Service
 * Priority 1: Data Integrity | Priority 2: Security First (Published content only)
 */

import { supabase } from "../config/supabase-client.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Fetches all categories and published hymns for the public library.
 */
export async function fetchPublicLibrary() {
  const [categoriesRes, hymnsRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, title, description, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("hymns")
      .select(
        `
        id,
        category_id,
        title,
        duration_seconds,
        created_at,
        category:categories ( id, title ),
        pages:hymn_pages ( id )
      `
      )
      .eq("is_published", true)
      .order("created_at", { ascending: false }),
  ]);

  if (categoriesRes.error || hymnsRes.error) {
    return {
      success: false,
      error: "تعذر تحميل مكتبة الألحان. تحقق من الاتصال بالإنترنت.",
    };
  }

  return {
    success: true,
    data: {
      categories: categoriesRes.data || [],
      hymns: hymnsRes.data || [],
    },
  };
}

/**
 * Fetches full playback and synchronization data for a single published hymn.
 *
 * @param {string} hymnId - Target hymn UUID
 */
export async function fetchPublicHymnDetails(hymnId) {
  if (!UUID_REGEX.test(String(hymnId || ""))) {
    return { success: false, error: "معرف اللحن غير صالح." };
  }

  const { data: hymn, error: hymnError } = await supabase
    .from("hymns")
    .select(
      `
      id,
      title,
      audio_url,
      duration_seconds,
      category:categories ( id, title )
    `
    )
    .eq("id", hymnId)
    .eq("is_published", true)
    .maybeSingle();

  if (hymnError || !hymn) {
    return {
      success: false,
      error: "اللحن المطلوب غير متاح أو غير منشور حالياً.",
    };
  }

  const [pagesRes, segmentsRes] = await Promise.all([
    supabase
      .from("hymn_pages")
      .select("id, page_number, image_url, start_time, end_time")
      .eq("hymn_id", hymnId)
      .order("page_number", { ascending: true }),
    supabase
      .from("hymn_segments")
      .select("id, page_id, segment_order, label, start_time, end_time")
      .eq("hymn_id", hymnId)
      .order("segment_order", { ascending: true }),
  ]);

  if (pagesRes.error || segmentsRes.error) {
    return {
      success: false,
      error: "تعذر تحميل صفحات ومقاطع اللحن.",
    };
  }

  const segmentsByPage = new Map();
  for (const seg of segmentsRes.data || []) {
    const list = segmentsByPage.get(seg.page_id) || [];
    list.push(seg);
    segmentsByPage.set(seg.page_id, list);
  }

  const pages = (pagesRes.data || []).map((page) => ({
    ...page,
    segments: segmentsByPage.get(page.id) || [],
  }));

  return {
    success: true,
    data: {
      hymn,
      pages,
    },
  };
}