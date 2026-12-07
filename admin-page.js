/**
 * Alhan Sync Platform - Admin Dashboard & Interactive Timing Sync Controller
 * Priority 1: Data Integrity | Priority 2: Security First (No innerHTML XSS)
 */

import {
    getCurrentAdminSession,
    logoutAdmin
} from '../services/auth-service.js';
import {
    fetchCategories,
    createCategory,
    deleteCategory,
    fetchAdminHymns,
    createHymnWithPages,
    toggleHymnPublish,
    deleteHymn
} from '../services/hymn-service.js';
import {
    fetchHymnSyncDetails,
    saveAllPageTimings,
    createHymnSegment,
    deleteHymnSegment
} from '../services/sync-admin-service.js';
import { createSafeElement, isSafeHttpUrl } from '../utils/sanitizer.js';
import {
    formatSecondsToTimestamp,
    parseTimestampToSeconds,
    roundSeconds
} from '../utils/time-formatter.js';

const LOGIN_PAGE_PATH = './login.html';

// Core Layout DOM Elements
const globalAlert = document.getElementById('global-alert');
const logoutBtn = document.getElementById('logout-btn');
const dashboardSection = document.getElementById('dashboard-section');
const syncEditorSection = document.getElementById('sync-editor-section');

// Category Form Elements
const categoryForm = document.getElementById('category-form');
const catTitleInput = document.getElementById('cat-title');
const catDescInput = document.getElementById('cat-desc');
const catOrderInput = document.getElementById('cat-order');
const saveCatBtn = document.getElementById('save-cat-btn');
const categoriesContainer = document.getElementById('categories-container');

// Hymn Form Elements
const hymnForm = document.getElementById('hymn-form');
const hymnCategorySelect = document.getElementById('hymn-category');
const hymnTitleInput = document.getElementById('hymn-title');
const hymnAudioInput = document.getElementById('hymn-audio');
const audioDurationDisplay = document.getElementById('audio-duration-display');
const hymnPagesInput = document.getElementById('hymn-pages');
const pagesPreviewList = document.getElementById('pages-preview-list');
const hymnPublishedCheckbox = document.getElementById('hymn-published');
const saveHymnBtn = document.getElementById('save-hymn-btn');
const hymnsContainer = document.getElementById('hymns-container');

// Stage 3: Sync Editor DOM Elements
const syncHymnTitle = document.getElementById('sync-hymn-title');
const syncHymnMeta = document.getElementById('sync-hymn-meta');
const closeSyncBtn = document.getElementById('close-sync-btn');
const syncAudioPlayer = document.getElementById('sync-audio-player');
const syncLiveClock = document.getElementById('sync-live-clock');
const syncPagesList = document.getElementById('sync-pages-list');
const savePagesTimingBtn = document.getElementById('save-pages-timing-btn');
const syncPreviewPageLabel = document.getElementById('sync-preview-page-label');
const syncPlayPageBtn = document.getElementById('sync-play-page-btn');
const syncPreviewImg = document.getElementById('sync-preview-img');
const syncSegmentsHeading = document.getElementById('sync-segments-heading');
const segmentForm = document.getElementById('segment-form');
const segmentLabelInput = document.getElementById('segment-label');
const segmentStartInput = document.getElementById('segment-start');
const captureSegStartBtn = document.getElementById('capture-seg-start-btn');
const segmentEndInput = document.getElementById('segment-end');
const captureSegEndBtn = document.getElementById('capture-seg-end-btn');
const addSegmentBtn = document.getElementById('add-segment-btn');
const syncSegmentsList = document.getElementById('sync-segments-list');

// Page State
let detectedAudioDuration = 0;
let activeSyncState = {
    hymn: null,
    pages: [],
    selectedPageId: null,
    pageInputsMap: new Map()
};

/**
 * Displays a status banner message to the admin.
 */
function showAlert(message, type = 'success') {
    globalAlert.textContent = message;
    globalAlert.className = `alert alert--${type}`;
    globalAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/**
 * Hides the global alert banner.
 */
function clearAlert() {
    globalAlert.textContent = '';
    globalAlert.className = 'alert hidden';
}

/**
 * Formats seconds into MM:SS for summary metadata.
 */
function formatSecondsToMinutes(totalSeconds) {
    const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const minutes = Math.floor(secs / 60);
    const remaining = secs % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
}

/**
 * Reads the exact audio duration in seconds using a temporary Audio element.
 */
function extractAudioDuration(file) {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const tempAudio = new Audio();
        tempAudio.preload = 'metadata';

        const cleanup = () => {
            tempAudio.removeAttribute('src');
            URL.revokeObjectURL(objectUrl);
        };

        tempAudio.addEventListener('loadedmetadata', () => {
            const duration = tempAudio.duration;
            cleanup();
            if (!Number.isFinite(duration) || duration <= 0) {
                reject(new Error('تعذر قراءة مدة الملف الصوتي.'));
            } else {
                resolve(duration);
            }
        });

        tempAudio.addEventListener('error', () => {
            cleanup();
            reject(new Error('الملف الصوتي تالف أو غير مدعوم في المتصفح.'));
        });

        tempAudio.src = objectUrl;
    });
}

/**
 * Stops and resets the sync editor audio player safely.
 */
function resetSyncAudioPlayer() {
    syncAudioPlayer.pause();
    syncAudioPlayer.removeAttribute('src');
    syncAudioPlayer.load();
    syncLiveClock.textContent = '00:00.0';
}

/**
 * Verifies admin session on page load; redirects unauthenticated visitors to login.html.
 */
async function updateAuthView() {
    const session = await getCurrentAdminSession();

    if (!session.authenticated) {
        resetSyncAudioPlayer();
        window.location.replace(LOGIN_PAGE_PATH);
        return;
    }

    syncEditorSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    await refreshDashboardData();
}

/**
 * Loads categories and hymns into the dashboard.
 */
async function refreshDashboardData() {
    await Promise.all([loadAndRenderCategories(), loadAndRenderHymns()]);
}

/**
 * Fetches categories and updates both the category list and hymn select dropdown.
 */
async function loadAndRenderCategories() {
    const result = await fetchCategories();
    categoriesContainer.textContent = '';

    hymnCategorySelect.textContent = '';
    hymnCategorySelect.appendChild(
        createSafeElement('option', {
            text: '-- اختر التصنيف --',
            attrs: { value: '' }
        })
    );

    if (!result.success) {
        categoriesContainer.appendChild(
            createSafeElement('p', { className: 'alert alert--danger', text: result.error })
        );
        return;
    }

    const categories = result.data;

    if (categories.length === 0) {
        categoriesContainer.appendChild(
            createSafeElement('p', {
                className: 'empty-state',
                text: 'لا توجد تصنيفات حتى الآن. أضف أول تصنيف من النموذج أعلاه.'
            })
        );
        return;
    }

    const listEl = createSafeElement('ul', { className: 'item-list' });

    for (const cat of categories) {
        hymnCategorySelect.appendChild(
            createSafeElement('option', {
                text: cat.title,
                attrs: { value: cat.id }
            })
        );

        const row = createSafeElement('li', { className: 'item-row' });
        const info = createSafeElement('div', { className: 'item-row__info' });

        info.appendChild(createSafeElement('span', { className: 'item-row__title', text: cat.title }));

        const metaText = cat.description
            ? `${cat.description} (الترتيب: ${cat.sort_order})`
            : `الترتيب: ${cat.sort_order}`;
        info.appendChild(createSafeElement('span', { className: 'item-row__meta', text: metaText }));

        const actions = createSafeElement('div', { className: 'item-row__actions' });
        const deleteBtn = createSafeElement('button', {
            className: 'btn btn--danger btn--sm',
            text: 'حذف',
            attrs: { type: 'button' }
        });

        deleteBtn.addEventListener('click', async () => {
            const confirmed = window.confirm(`هل أنت متأكد من حذف تصنيف "${cat.title}"؟`);
            if (!confirmed) return;

            deleteBtn.disabled = true;
            const delResult = await deleteCategory(cat.id);
            if (delResult.success) {
                showAlert('تم حذف التصنيف بنجاح.', 'success');
                await loadAndRenderCategories();
            } else {
                showAlert(delResult.error, 'danger');
                deleteBtn.disabled = false;
            }
        });

        actions.appendChild(deleteBtn);
        row.appendChild(info);
        row.appendChild(actions);
        listEl.appendChild(row);
    }

    categoriesContainer.appendChild(listEl);
}

/**
 * Fetches hymns and renders the management list with Sync Editor trigger.
 */
async function loadAndRenderHymns() {
    const result = await fetchAdminHymns();
    hymnsContainer.textContent = '';

    if (!result.success) {
        hymnsContainer.appendChild(
            createSafeElement('p', { className: 'alert alert--danger', text: result.error })
        );
        return;
    }

    const hymns = result.data;

    if (hymns.length === 0) {
        hymnsContainer.appendChild(
            createSafeElement('p', {
                className: 'empty-state',
                text: 'لا توجد ألحان مضافة حتى الآن.'
            })
        );
        return;
    }

    const listEl = createSafeElement('ul', { className: 'item-list' });

    for (const hymn of hymns) {
        const row = createSafeElement('li', { className: 'item-row' });
        const info = createSafeElement('div', { className: 'item-row__info' });

        info.appendChild(createSafeElement('span', { className: 'item-row__title', text: hymn.title }));

        const categoryName = hymn.category?.title || 'بدون تصنيف';
        const pagesCount = Array.isArray(hymn.pages) ? hymn.pages.length : 0;
        const durationText = formatSecondsToMinutes(hymn.duration_seconds);

        info.appendChild(
            createSafeElement('span', {
                className: 'item-row__meta',
                text: `التصنيف: ${categoryName} | المدة: ${durationText} | عدد الصفحات: ${pagesCount}`
            })
        );

        const actions = createSafeElement('div', { className: 'item-row__actions' });

        // Status badge
        const statusBadge = createSafeElement('span', {
            className: hymn.is_published ? 'badge badge--published' : 'badge badge--draft',
            text: hymn.is_published ? 'منشور' : 'مسودة'
        });

        // Open Interactive Timing & Segment Sync Editor
        const syncBtn = createSafeElement('button', {
            className: 'btn btn--primary btn--sm',
            text: 'ضبط التوقيت والمقاطع',
            attrs: { type: 'button' }
        });

        syncBtn.addEventListener('click', async () => {
            clearAlert();
            syncBtn.disabled = true;
            syncBtn.textContent = 'جاري الفتح...';
            await openSyncEditor(hymn.id);
            syncBtn.disabled = false;
            syncBtn.textContent = 'ضبط التوقيت والمقاطع';
        });

        // Toggle Publish Button
        const toggleBtn = createSafeElement('button', {
            className: 'btn btn--secondary btn--sm',
            text: hymn.is_published ? 'إخفاء (مسودة)' : 'نشر للزوار',
            attrs: { type: 'button' }
        });

        toggleBtn.addEventListener('click', async () => {
            toggleBtn.disabled = true;
            const updateRes = await toggleHymnPublish(hymn.id, !hymn.is_published);
            if (updateRes.success) {
                showAlert(
                    !hymn.is_published ? 'تم نشر اللحن للزوار بنجاح.' : 'تم تحويل اللحن إلى مسودة.',
                    'success'
                );
                await loadAndRenderHymns();
            } else {
                showAlert(updateRes.error, 'danger');
                toggleBtn.disabled = false;
            }
        });

        // Delete Hymn Button
        const deleteBtn = createSafeElement('button', {
            className: 'btn btn--danger btn--sm',
            text: 'حذف',
            attrs: { type: 'button' }
        });

        deleteBtn.addEventListener('click', async () => {
            const confirmed = window.confirm(
                `تحذير: سيتم حذف لحن "${hymn.title}" وملفاته الصوتية وصوره نهائياً. هل تريد المتابعة؟`
            );
            if (!confirmed) return;

            deleteBtn.disabled = true;
            const delRes = await deleteHymn(hymn.id);
            if (delRes.success) {
                showAlert('تم حذف اللحن وملفاته بنجاح.', 'success');
                await loadAndRenderHymns();
            } else {
                showAlert(delRes.error, 'danger');
                deleteBtn.disabled = false;
            }
        });

        actions.appendChild(statusBadge);
        actions.appendChild(syncBtn);
        actions.appendChild(toggleBtn);
        actions.appendChild(deleteBtn);

        row.appendChild(info);
        row.appendChild(actions);
        listEl.appendChild(row);
    }

    hymnsContainer.appendChild(listEl);
}

// ============================================================================
// Stage 3: Interactive Timing & Segment Sync Editor Logic
// ============================================================================

/**
 * Opens the sync editor for a given hymn ID and renders its pages & segments.
 */
async function openSyncEditor(hymnId, preserveSelectedPageId = null) {
    const result = await fetchHymnSyncDetails(hymnId);
    if (!result.success) {
        showAlert(result.error, 'danger');
        return;
    }

    const { hymn, pages } = result.data;
    if (!isSafeHttpUrl(hymn.audio_url)) {
        showAlert('رابط الملف الصوتي غير صالح.', 'danger');
        return;
    }

    activeSyncState.hymn = hymn;
    activeSyncState.pages = pages;

    const validSelected = pages.some((p) => p.id === preserveSelectedPageId)
        ? preserveSelectedPageId
        : (pages[0]?.id || null);
    activeSyncState.selectedPageId = validSelected;

    syncHymnTitle.textContent = `ضبط توقيت: ${hymn.title}`;
    syncHymnMeta.textContent = `المدة الكلية: ${formatSecondsToTimestamp(hymn.duration_seconds)} | عدد الصفحات: ${pages.length}`;

    if (syncAudioPlayer.src !== hymn.audio_url) {
        syncAudioPlayer.src = hymn.audio_url;
        syncLiveClock.textContent = '00:00.0';
    }

    renderSyncPagesList();
    renderSelectedPagePreviewAndSegments();

    dashboardSection.classList.add('hidden');
    syncEditorSection.classList.remove('hidden');
    syncEditorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Renders timing controls for all pages of the active hymn.
 */
function renderSyncPagesList() {
    syncPagesList.textContent = '';
    activeSyncState.pageInputsMap.clear();

    const pages = activeSyncState.pages;
    if (pages.length === 0) {
        syncPagesList.appendChild(
            createSafeElement('p', {
                className: 'empty-state',
                text: 'لا توجد صفحات مسجلة لهذا اللحن.'
            })
        );
        return;
    }

    pages.forEach((page, index) => {
        const isSelected = page.id === activeSyncState.selectedPageId;
        const row = createSafeElement('div', {
            className: isSelected ? 'sync-page-row sync-page-row--active' : 'sync-page-row'
        });

        // Header row: Page number + Segment count + Select button
        const topBar = createSafeElement('div', { className: 'sync-page-row__top' });
        const segCount = Array.isArray(page.segments) ? page.segments.length : 0;

        topBar.appendChild(
            createSafeElement('span', {
                className: 'sync-page-row__name',
                text: `صفحة ${page.page_number} (${segCount} مقاطع)`
            })
        );

        const selectBtn = createSafeElement('button', {
            className: isSelected ? 'btn btn--accent btn--sm' : 'btn btn--secondary btn--sm',
            text: isSelected ? 'الصفحة المحددة حالياً' : 'معاينة وتعديل المقاطع',
            attrs: { type: 'button' }
        });

        selectBtn.addEventListener('click', () => {
            activeSyncState.selectedPageId = page.id;
            renderSyncPagesList();
            renderSelectedPagePreviewAndSegments();
        });

        topBar.appendChild(selectBtn);
        row.appendChild(topBar);

        // Start & End time inputs with live Capture buttons
        const grid = createSafeElement('div', { className: 'sync-time-grid' });

        // Start time box
        const startBox = createSafeElement('div', { className: 'sync-time-box' });
        startBox.appendChild(
            createSafeElement('label', {
                className: 'sync-time-box__label',
                text: 'بداية الصفحة'
            })
        );

        const startControls = createSafeElement('div', { className: 'sync-time-box__controls' });
        const startInput = createSafeElement('input', {
            className: 'form-control sync-time-input',
            attrs: {
                type: 'text',
                value: formatSecondsToTimestamp(page.start_time)
            }
        });

        const captureStartBtn = createSafeElement('button', {
            className: 'btn btn--secondary btn--sm',
            text: 'التقاط',
            attrs: { type: 'button', title: 'تسجيل توقيت الصوت الحالي كبداية للصفحة' }
        });

        captureStartBtn.addEventListener('click', () => {
            const nowSec = roundSeconds(syncAudioPlayer.currentTime);
            startInput.value = formatSecondsToTimestamp(nowSec);
            activeSyncState.selectedPageId = page.id;
            renderSelectedPagePreviewAndSegments();
        });

        startControls.appendChild(startInput);
        startControls.appendChild(captureStartBtn);
        startBox.appendChild(startControls);

        // End time box
        const endBox = createSafeElement('div', { className: 'sync-time-box' });
        endBox.appendChild(
            createSafeElement('label', {
                className: 'sync-time-box__label',
                text: 'نهاية الصفحة'
            })
        );

        const endControls = createSafeElement('div', { className: 'sync-time-box__controls' });
        const endInput = createSafeElement('input', {
            className: 'form-control sync-time-input',
            attrs: {
                type: 'text',
                value: formatSecondsToTimestamp(page.end_time)
            }
        });

        const captureEndBtn = createSafeElement('button', {
            className: 'btn btn--secondary btn--sm',
            text: 'التقاط',
            attrs: { type: 'button', title: 'تسجيل توقيت الصوت الحالي كنهاية للصفحة' }
        });

        captureEndBtn.addEventListener('click', () => {
            const nowSec = roundSeconds(syncAudioPlayer.currentTime);
            endInput.value = formatSecondsToTimestamp(nowSec);

            // Auto-fill next page's start time if it hasn't been set yet
            const nextPage = pages[index + 1];
            if (nextPage && activeSyncState.pageInputsMap.has(nextPage.id)) {
                const nextInputs = activeSyncState.pageInputsMap.get(nextPage.id);
                const nextStartSec = parseTimestampToSeconds(nextInputs.startInput.value);
                if (nextStartSec === null || nextStartSec < nowSec) {
                    nextInputs.startInput.value = formatSecondsToTimestamp(nowSec);
                }
            }
        });

        endControls.appendChild(endInput);
        endControls.appendChild(captureEndBtn);
        endBox.appendChild(endControls);

        grid.appendChild(startBox);
        grid.appendChild(endBox);
        row.appendChild(grid);

        activeSyncState.pageInputsMap.set(page.id, {
            pageNumber: page.page_number,
            startInput,
            endInput
        });

        syncPagesList.appendChild(row);
    });
}

/**
 * Updates the active page image preview and renders its synchronized segments.
 */
function renderSelectedPagePreviewAndSegments() {
    const activePage = activeSyncState.pages.find(
        (p) => p.id === activeSyncState.selectedPageId
    );

    syncSegmentsList.textContent = '';

    if (!activePage) {
        syncPreviewPageLabel.textContent = 'معاينة الصفحة';
        syncPreviewImg.removeAttribute('src');
        syncSegmentsHeading.textContent = 'ثانياً: مقاطع / أرباع الصفحة المحددة';
        return;
    }

    syncPreviewPageLabel.textContent = `معاينة صفحة (${activePage.page_number})`;
    syncSegmentsHeading.textContent = `ثانياً: مقاطع / أرباع صفحة (${activePage.page_number})`;

    if (isSafeHttpUrl(activePage.image_url)) {
        syncPreviewImg.src = activePage.image_url;
    } else {
        syncPreviewImg.removeAttribute('src');
    }

    const segments = Array.isArray(activePage.segments) ? activePage.segments : [];

    // Suggest sensible default start time for the next segment
    if (segments.length > 0) {
        const lastSeg = segments[segments.length - 1];
        segmentStartInput.value = formatSecondsToTimestamp(lastSeg.end_time);
    } else {
        const pageInputs = activeSyncState.pageInputsMap.get(activePage.id);
        segmentStartInput.value = pageInputs
            ? pageInputs.startInput.value
            : formatSecondsToTimestamp(activePage.start_time);
    }
    segmentEndInput.value = '';

    if (segments.length === 0) {
        syncSegmentsList.appendChild(
            createSafeElement('p', {
                className: 'empty-state',
                text: 'لا توجد مقاطع مضافة لهذه الصفحة بعد. أضف أول ربع أو جملة من النموذج أعلاه.'
            })
        );
        return;
    }

    for (const seg of segments) {
        const row = createSafeElement('div', { className: 'segment-row' });
        const info = createSafeElement('div', { className: 'segment-row__info' });

        info.appendChild(
            createSafeElement('span', {
                className: 'segment-row__title',
                text: `${seg.segment_order}. ${seg.label}`
            })
        );

        info.appendChild(
            createSafeElement('span', {
                className: 'segment-row__time',
                text: `${formatSecondsToTimestamp(seg.start_time)}  →  ${formatSecondsToTimestamp(seg.end_time)}`
            })
        );

        const actions = createSafeElement('div', { className: 'item-row__actions' });

        // Play segment preview button
        const playSegBtn = createSafeElement('button', {
            className: 'btn btn--secondary btn--sm',
            text: 'تشغيل المقطع',
            attrs: { type: 'button' }
        });

        playSegBtn.addEventListener('click', () => {
            syncAudioPlayer.currentTime = Number(seg.start_time) || 0;
            syncAudioPlayer.play().catch(() => {});
        });

        // Delete segment button
        const delSegBtn = createSafeElement('button', {
            className: 'btn btn--danger btn--sm',
            text: 'حذف',
            attrs: { type: 'button' }
        });

        delSegBtn.addEventListener('click', async () => {
            const confirmed = window.confirm(`هل تريد حذف المقطع "${seg.label}"؟`);
            if (!confirmed) return;

            delSegBtn.disabled = true;
            const delRes = await deleteHymnSegment(seg.id);
            if (delRes.success) {
                showAlert('تم حذف المقطع بنجاح.', 'success');
                await openSyncEditor(activeSyncState.hymn.id, activePage.id);
            } else {
                showAlert(delRes.error, 'danger');
                delSegBtn.disabled = false;
            }
        });

        actions.appendChild(playSegBtn);
        actions.appendChild(delSegBtn);

        row.appendChild(info);
        row.appendChild(actions);
        syncSegmentsList.appendChild(row);
    }
}

// ============================================================================
// Event Listeners
// ============================================================================

logoutBtn.addEventListener('click', async () => {
    clearAlert();
    logoutBtn.disabled = true;
    const result = await logoutAdmin();
    logoutBtn.disabled = false;

    if (result.success) {
        resetSyncAudioPlayer();
        window.location.replace(LOGIN_PAGE_PATH);
    } else {
        showAlert(result.error, 'danger');
    }
});

categoryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert();

    saveCatBtn.disabled = true;
    saveCatBtn.textContent = 'جاري الحفظ...';

    const result = await createCategory({
        title: catTitleInput.value,
        description: catDescInput.value,
        sortOrder: catOrderInput.value
    });

    saveCatBtn.disabled = false;
    saveCatBtn.textContent = 'حفظ التصنيف';

    if (!result.success) {
        showAlert(result.error, 'danger');
        return;
    }

    categoryForm.reset();
    catOrderInput.value = '0';
    showAlert('تم إضافة التصنيف بنجاح.', 'success');
    await loadAndRenderCategories();
});

hymnAudioInput.addEventListener('change', async () => {
    detectedAudioDuration = 0;
    const file = hymnAudioInput.files?.[0];

    if (!file) {
        audioDurationDisplay.textContent = 'الصيغ المسموحة: MP3, M4A, OGG, WAV (بحد أقصى 25 ميجابايت).';
        return;
    }

    audioDurationDisplay.textContent = 'جاري قراءة مدة الملف الصوتي...';

    try {
        const duration = await extractAudioDuration(file);
        detectedAudioDuration = duration;
        audioDurationDisplay.textContent = `مدة الملف الصوتي: ${formatSecondsToMinutes(duration)} (${duration.toFixed(1)} ثانية)`;
    } catch (err) {
        detectedAudioDuration = 0;
        audioDurationDisplay.textContent = err.message;
        showAlert(err.message, 'danger');
    }
});

hymnPagesInput.addEventListener('change', () => {
    pagesPreviewList.textContent = '';
    const files = Array.from(hymnPagesInput.files || []);

    if (files.length === 0) {
        pagesPreviewList.classList.add('hidden');
        return;
    }

    files.forEach((file, index) => {
        const li = createSafeElement('li', { className: 'page-preview-list__item' });
        li.appendChild(createSafeElement('span', { text: file.name }));
        li.appendChild(
            createSafeElement('span', {
                className: 'page-preview-list__badge',
                text: `صفحة ${index + 1}`
            })
        );
        pagesPreviewList.appendChild(li);
    });

    pagesPreviewList.classList.remove('hidden');
});

hymnForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert();

    const audioFile = hymnAudioInput.files?.[0];
    if (!audioFile) {
        showAlert('يرجى اختيار الملف الصوتي للحن أولاً.', 'danger');
        return;
    }

    if (detectedAudioDuration <= 0) {
        showAlert('تعذر قراءة مدة الملف الصوتي. تأكد من اختيار ملف صوتي سليم.', 'danger');
        return;
    }

    saveHymnBtn.disabled = true;
    saveHymnBtn.textContent = 'جاري رفع الملفات وحفظ اللحن...';

    const result = await createHymnWithPages({
        title: hymnTitleInput.value,
        categoryId: hymnCategorySelect.value,
        durationSeconds: detectedAudioDuration,
        audioFile,
        pageFiles: hymnPagesInput.files,
        isPublished: hymnPublishedCheckbox.checked
    });

    saveHymnBtn.disabled = false;
    saveHymnBtn.textContent = 'رفع وحفظ اللحن';

    if (!result.success) {
        showAlert(result.error, 'danger');
        return;
    }

    hymnForm.reset();
    detectedAudioDuration = 0;
    audioDurationDisplay.textContent = 'الصيغ المسموحة: MP3, M4A, OGG, WAV (بحد أقصى 25 ميجابايت).';
    pagesPreviewList.textContent = '';
    pagesPreviewList.classList.add('hidden');

    showAlert('تم رفع الملفات وحفظ اللحن وصفحاته بنجاح!', 'success');
    await loadAndRenderHymns();
});

// Stage 3 Sync Editor Event Listeners
syncAudioPlayer.addEventListener('timeupdate', () => {
    syncLiveClock.textContent = formatSecondsToTimestamp(syncAudioPlayer.currentTime);
});

closeSyncBtn.addEventListener('click', async () => {
    clearAlert();
    resetSyncAudioPlayer();
    syncEditorSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    await loadAndRenderHymns();
});

syncPlayPageBtn.addEventListener('click', () => {
    const activePageId = activeSyncState.selectedPageId;
    if (!activePageId) return;

    const inputs = activeSyncState.pageInputsMap.get(activePageId);
    const startSec = inputs ? parseTimestampToSeconds(inputs.startInput.value) : 0;
    syncAudioPlayer.currentTime = startSec ?? 0;
    syncAudioPlayer.play().catch(() => {});
});

savePagesTimingBtn.addEventListener('click', async () => {
    clearAlert();
    if (!activeSyncState.hymn) return;

    const payload = [];
    for (const [pageId, entry] of activeSyncState.pageInputsMap.entries()) {
        const startSec = parseTimestampToSeconds(entry.startInput.value);
        const endSec = parseTimestampToSeconds(entry.endInput.value);

        if (startSec === null || endSec === null) {
            showAlert(
                `صيغة التوقيت في الصفحة رقم (${entry.pageNumber}) غير صحيحة. استخدم صيغة مثل 01:12.5 أو 72.5.`,
                'danger'
            );
            return;
        }

        payload.push({
            id: pageId,
            page_number: entry.pageNumber,
            start_time: startSec,
            end_time: endSec
        });
    }

    savePagesTimingBtn.disabled = true;
    savePagesTimingBtn.textContent = 'جاري حفظ التوقيتات...';

    const result = await saveAllPageTimings(payload, activeSyncState.hymn.duration_seconds);

    savePagesTimingBtn.disabled = false;
    savePagesTimingBtn.textContent = 'حفظ توقيتات جميع الصفحات';

    if (!result.success) {
        showAlert(result.error, 'danger');
        return;
    }

    showAlert('تم حفظ توقيتات جميع الصفحات بنجاح!', 'success');
    await openSyncEditor(activeSyncState.hymn.id, activeSyncState.selectedPageId);
});

captureSegStartBtn.addEventListener('click', () => {
    const nowSec = roundSeconds(syncAudioPlayer.currentTime);
    segmentStartInput.value = formatSecondsToTimestamp(nowSec);
});

captureSegEndBtn.addEventListener('click', () => {
    const nowSec = roundSeconds(syncAudioPlayer.currentTime);
    segmentEndInput.value = formatSecondsToTimestamp(nowSec);
});

segmentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert();

    if (!activeSyncState.hymn || !activeSyncState.selectedPageId) {
        showAlert('يرجى اختيار صفحة أولاً قبل إضافة مقطع.', 'danger');
        return;
    }

    const startSec = parseTimestampToSeconds(segmentStartInput.value);
    const endSec = parseTimestampToSeconds(segmentEndInput.value);

    if (startSec === null || endSec === null) {
        showAlert('يرجى إدخال وقت بداية ونهاية صحيحين للمقطع (مثل 00:15.0).', 'danger');
        return;
    }

    addSegmentBtn.disabled = true;
    addSegmentBtn.textContent = 'جاري الإضافة...';

    const result = await createHymnSegment({
        hymnId: activeSyncState.hymn.id,
        pageId: activeSyncState.selectedPageId,
        label: segmentLabelInput.value,
        startTime: startSec,
        endTime: endSec,
        maxDuration: activeSyncState.hymn.duration_seconds
    });

    addSegmentBtn.disabled = false;
    addSegmentBtn.textContent = 'إضافة المقطع للصفحة';

    if (!result.success) {
        showAlert(result.error, 'danger');
        return;
    }

    segmentLabelInput.value = '';
    showAlert('تم إضافة المقطع وتوقيته للصفحة بنجاح!', 'success');
    await openSyncEditor(activeSyncState.hymn.id, activeSyncState.selectedPageId);
});

// Initialize on load
updateAuthView();