/**
 * Alhan Sync Platform - Interactive Timing & Segment Synchronization Service
 * Priority 1: Data Integrity (strict timestamp validation & sequential ordering)
 * Priority 2: Security First (UUID checks, input sanitization, RLS-protected writes)
 */

import { supabase } from '../config/supabase-client.js';
import { sanitizeText } from '../utils/sanitizer.js';
import { validateTimeRange } from '../utils/validator.js';
import { roundSeconds } from '../utils/time-formatter.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Fetches full synchronization details for a specific hymn:
 * metadata, ordered pages, and segments grouped by page.
 *
 * @param {string} hymnId - Target hymn UUID
 * @returns {Promise<{ success: boolean, data?: object, error?: string }>}
 */
export async function fetchHymnSyncDetails(hymnId) {
    if (!UUID_REGEX.test(String(hymnId || ''))) {
        return { success: false, error: 'معرف اللحن غير صالح.' };
    }

    const { data: hymn, error: hymnError } = await supabase
        .from('hymns')
        .select('id, title, audio_url, duration_seconds, is_published')
        .eq('id', hymnId)
        .maybeSingle();

    if (hymnError || !hymn) {
        return { success: false, error: 'تعذر تحميل بيانات اللحن المطلوب.' };
    }

    const { data: pages, error: pagesError } = await supabase
        .from('hymn_pages')
        .select('id, hymn_id, page_number, image_url, start_time, end_time')
        .eq('hymn_id', hymnId)
        .order('page_number', { ascending: true });

    if (pagesError) {
        return { success: false, error: 'تعذر تحميل صفحات اللحن.' };
    }

    const { data: segments, error: segmentsError } = await supabase
        .from('hymn_segments')
        .select('id, hymn_id, page_id, segment_order, label, start_time, end_time')
        .eq('hymn_id', hymnId)
        .order('segment_order', { ascending: true });

    if (segmentsError) {
        return { success: false, error: 'تعذر تحميل مقاطع اللحن.' };
    }

    const segmentsByPage = new Map();
    for (const seg of segments || []) {
        const list = segmentsByPage.get(seg.page_id) || [];
        list.push(seg);
        segmentsByPage.set(seg.page_id, list);
    }

    const enrichedPages = (pages || []).map((page) => ({
        ...page,
        segments: segmentsByPage.get(page.id) || []
    }));

    return {
        success: true,
        data: {
            hymn,
            pages: enrichedPages
        }
    };
}

/**
 * Validates and saves start_time and end_time for all pages of a hymn.
 * Enforces chronological order across pages and matches DB CHECK constraints.
 *
 * @param {Array<{ id: string, page_number: number, start_time: number, end_time: number }>} pagesList
 * @param {number} maxDuration - Total audio duration in seconds
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function saveAllPageTimings(pagesList, maxDuration) {
    if (!Array.isArray(pagesList) || pagesList.length === 0) {
        return { success: false, error: 'لا توجد صفحات لحفظ توقيتاتها.' };
    }

    const sortedPages = [...pagesList].sort((a, b) => a.page_number - b.page_number);
    const validatedUpdates = [];

    for (let i = 0; i < sortedPages.length; i++) {
        const page = sortedPages[i];
        if (!UUID_REGEX.test(String(page?.id || ''))) {
            return { success: false, error: `معرف الصفحة رقم (${i + 1}) غير صالح.` };
        }

        const rangeCheck = validateTimeRange(page.start_time, page.end_time, maxDuration);
        if (!rangeCheck.valid) {
            return {
                success: false,
                error: `خطأ في توقيت الصفحة رقم (${page.page_number}): ${rangeCheck.error}`
            };
        }

        if (i > 0) {
            const prev = validatedUpdates[i - 1];
            if (rangeCheck.data.start_time < prev.start_time) {
                return {
                    success: false,
                    error: `وقت بداية الصفحة رقم (${page.page_number}) لا يمكن أن يسبق بداية الصفحة رقم (${prev.page_number}).`
                };
            }
        }

        validatedUpdates.push({
            id: page.id,
            page_number: page.page_number,
            start_time: rangeCheck.data.start_time,
            end_time: rangeCheck.data.end_time
        });
    }

    for (const item of validatedUpdates) {
        const { error } = await supabase
            .from('hymn_pages')
            .update({
                start_time: item.start_time,
                end_time: item.end_time
            })
            .eq('id', item.id);

        if (error) {
            return {
                success: false,
                error: `فشل حفظ توقيت الصفحة رقم (${item.page_number}). تأكد من تسجيل الدخول كمدير.`
            };
        }
    }

    return { success: true };
}

/**
 * Creates a new synchronized verse/phrase segment inside a specific hymn page.
 * Automatically assigns the next safe segment_order to prevent unique constraint collisions.
 *
 * @param {object} params
 * @param {string} params.hymnId
 * @param {string} params.pageId
 * @param {string} params.label - Verse or phrase title/text (1..250 chars)
 * @param {number} params.startTime
 * @param {number} params.endTime
 * @param {number} params.maxDuration
 * @returns {Promise<{ success: boolean, data?: object, error?: string }>}
 */
export async function createHymnSegment({
    hymnId,
    pageId,
    label,
    startTime,
    endTime,
    maxDuration
}) {
    if (!UUID_REGEX.test(String(hymnId || '')) || !UUID_REGEX.test(String(pageId || ''))) {
        return { success: false, error: 'معرف اللحن أو الصفحة غير صالح.' };
    }

    const cleanLabel = sanitizeText(label, 250);
    if (cleanLabel.length < 1 || cleanLabel.length > 250) {
        return { success: false, error: 'نص أو عنوان المقطع يجب أن يكون بين 1 و 250 حرفاً.' };
    }

    const rangeCheck = validateTimeRange(startTime, endTime, maxDuration);
    if (!rangeCheck.valid) {
        return { success: false, error: rangeCheck.error };
    }

    // Determine next segment_order safely for this page
    const { data: existingSegments, error: fetchOrderError } = await supabase
        .from('hymn_segments')
        .select('segment_order')
        .eq('page_id', pageId)
        .order('segment_order', { ascending: false })
        .limit(1);

    if (fetchOrderError) {
        return { success: false, error: 'تعذر التحقق من ترتيب المقاطع في هذه الصفحة.' };
    }

    const nextOrder = existingSegments && existingSegments.length > 0
        ? Number(existingSegments[0].segment_order) + 1
        : 1;

    const { data, error } = await supabase
        .from('hymn_segments')
        .insert([{
            hymn_id: hymnId,
            page_id: pageId,
            segment_order: nextOrder,
            label: cleanLabel,
            start_time: roundSeconds(rangeCheck.data.start_time),
            end_time: roundSeconds(rangeCheck.data.end_time)
        }])
        .select('id, hymn_id, page_id, segment_order, label, start_time, end_time')
        .single();

    if (error) {
        return { success: false, error: 'فشل حفظ المقطع. تأكد من صحة البيانات ومن تسجيل الدخول كمدير.' };
    }

    return { success: true, data };
}

/**
 * Updates an existing hymn segment's label and timestamps.
 *
 * @param {string} segmentId
 * @param {object} params
 * @param {string} params.label
 * @param {number} params.startTime
 * @param {number} params.endTime
 * @param {number} params.maxDuration
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function updateHymnSegment(segmentId, { label, startTime, endTime, maxDuration }) {
    if (!UUID_REGEX.test(String(segmentId || ''))) {
        return { success: false, error: 'معرف المقطع غير صالح.' };
    }

    const cleanLabel = sanitizeText(label, 250);
    if (cleanLabel.length < 1 || cleanLabel.length > 250) {
        return { success: false, error: 'نص أو عنوان المقطع يجب أن يكون بين 1 و 250 حرفاً.' };
    }

    const rangeCheck = validateTimeRange(startTime, endTime, maxDuration);
    if (!rangeCheck.valid) {
        return { success: false, error: rangeCheck.error };
    }

    const { error } = await supabase
        .from('hymn_segments')
        .update({
            label: cleanLabel,
            start_time: roundSeconds(rangeCheck.data.start_time),
            end_time: roundSeconds(rangeCheck.data.end_time)
        })
        .eq('id', segmentId);

    if (error) {
        return { success: false, error: 'فشل تحديث بيانات المقطع.' };
    }

    return { success: true };
}

/**
 * Deletes a hymn segment by ID.
 *
 * @param {string} segmentId
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function deleteHymnSegment(segmentId) {
    if (!UUID_REGEX.test(String(segmentId || ''))) {
        return { success: false, error: 'معرف المقطع غير صالح.' };
    }

    const { error } = await supabase
        .from('hymn_segments')
        .delete()
        .eq('id', segmentId);

    if (error) {
        return { success: false, error: 'فشل حذف المقطع.' };
    }

    return { success: true };
}