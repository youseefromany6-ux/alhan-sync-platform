/**
 * Alhan Sync Platform - Public Library & Real-Time Audio Sync Controller
 * Priority 1: Data Integrity & Smooth Sync | Priority 2: Security First (No innerHTML XSS)
 */

import {
  fetchPublicLibrary,
  fetchPublicHymnDetails,
} from "../services/public-hymn-service.js";
import { createSafeElement, isSafeHttpUrl } from "../utils/sanitizer.js";
import { formatSecondsToTimestamp } from "../utils/time-formatter.js";

// DOM Elements
const publicAlert = document.getElementById("public-alert");
const backToLibraryBtn = document.getElementById("back-to-library-btn");
const librarySection = document.getElementById("library-section");
const categoryTabs = document.getElementById("category-tabs");
const publicHymnsContainer = document.getElementById("public-hymns-container");

// Player DOM Elements
const playerSection = document.getElementById("player-section");
const playerCategoryBadge = document.getElementById("player-category-badge");
const playerHymnTitle = document.getElementById("player-hymn-title");
const playbackSpeedSelect = document.getElementById("playback-speed-select");
const hymnAudioPlayer = document.getElementById("hymn-audio-player");
const loopSegmentBtn = document.getElementById("loop-segment-btn");
const prevPageBtn = document.getElementById("prev-page-btn");
const currentPageIndicator = document.getElementById("current-page-indicator");
const nextPageBtn = document.getElementById("next-page-btn");
const activePageImage = document.getElementById("active-page-image");
const segmentsCardTitle = document.getElementById("segments-card-title");
const publicSegmentsList = document.getElementById("public-segments-list");

// Application State
let libraryState = {
  categories: [],
  hymns: [],
  selectedCategoryId: "ALL",
};

let playerState = {
  hymn: null,
  pages: [],
  activePageIndex: 0,
  activeSegmentId: null,
  loopSegment: false,
  segmentButtonsMap: new Map(),
};

/**
 * Displays a status banner message safely.
 */
function showPublicAlert(message, type = "danger") {
  publicAlert.textContent = message;
  publicAlert.className = `alert alert--${type}`;
}

/**
 * Hides the global alert banner.
 */
function clearPublicAlert() {
  publicAlert.textContent = "";
  publicAlert.className = "alert hidden";
}

/**
 * Formats seconds into MM:SS.
 */
function formatDurationMinutes(totalSeconds) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutes = Math.floor(secs / 60);
  const remaining = secs % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

/**
 * Renders category filter tabs.
 */
function renderCategoryTabs() {
  categoryTabs.textContent = "";

  const allTab = createSafeElement("button", {
    className:
      libraryState.selectedCategoryId === "ALL"
        ? "category-tab category-tab--active"
        : "category-tab",
    text: "جميع الألحان",
    attrs: { type: "button", role: "tab" },
  });

  allTab.addEventListener("click", () => {
    libraryState.selectedCategoryId = "ALL";
    renderCategoryTabs();
    renderHymnsGrid();
  });

  categoryTabs.appendChild(allTab);

  for (const cat of libraryState.categories) {
    const isSelected = libraryState.selectedCategoryId === cat.id;
    const tab = createSafeElement("button", {
      className: isSelected
        ? "category-tab category-tab--active"
        : "category-tab",
      text: cat.title,
      attrs: { type: "button", role: "tab" },
    });

    tab.addEventListener("click", () => {
      libraryState.selectedCategoryId = cat.id;
      renderCategoryTabs();
      renderHymnsGrid();
    });

    categoryTabs.appendChild(tab);
  }
}

/**
 * Renders published hymns filtered by the selected category.
 */
function renderHymnsGrid() {
  publicHymnsContainer.textContent = "";

  const filteredHymns =
    libraryState.selectedCategoryId === "ALL"
      ? libraryState.hymns
      : libraryState.hymns.filter(
          (h) => h.category_id === libraryState.selectedCategoryId
        );

  if (filteredHymns.length === 0) {
    publicHymnsContainer.appendChild(
      createSafeElement("p", {
        className: "empty-state",
        text: "لا توجد ألحان منشورة في هذا التصنيف حالياً.",
      })
    );
    return;
  }

  const grid = createSafeElement("div", { className: "hymns-grid" });

  for (const hymn of filteredHymns) {
    const card = createSafeElement("article", { className: "card hymn-card" });

    const top = createSafeElement("div");
    const meta = createSafeElement("div", { className: "hymn-card__meta" });

    meta.appendChild(
      createSafeElement("span", {
        className: "badge badge--published",
        text: hymn.category?.title || "ألحان كنسية",
      })
    );

    const pagesCount = Array.isArray(hymn.pages) ? hymn.pages.length : 0;
    meta.appendChild(
      createSafeElement("span", {
        text: `${formatDurationMinutes(hymn.duration_seconds)} | ${pagesCount} صفحة`,
      })
    );

    top.appendChild(meta);
    top.appendChild(
      createSafeElement("h2", {
        className: "hymn-card__title",
        text: hymn.title,
      })
    );

    const openBtn = createSafeElement("button", {
      className: "btn btn--primary",
      text: "فتح اللحن والتحفيظ",
      attrs: { type: "button" },
    });

    openBtn.addEventListener("click", async () => {
      openBtn.disabled = true;
      openBtn.textContent = "جاري التحميل...";
      await openHymnPlayer(hymn.id);
      openBtn.disabled = false;
      openBtn.textContent = "فتح اللحن والتحفيظ";
    });

    card.appendChild(top);
    card.appendChild(openBtn);
    grid.appendChild(card);
  }

  publicHymnsContainer.appendChild(grid);
}

/**
 * Loads and opens the synchronized player for a chosen hymn.
 */
async function openHymnPlayer(hymnId) {
  clearPublicAlert();
  const result = await fetchPublicHymnDetails(hymnId);

  if (!result.success) {
    showPublicAlert(result.error, "danger");
    return;
  }

  const { hymn, pages } = result.data;
  if (!isSafeHttpUrl(hymn.audio_url)) {
    showPublicAlert("رابط الملف الصوتي غير صالح.", "danger");
    return;
  }

  playerState = {
    hymn,
    pages,
    activePageIndex: 0,
    activeSegmentId: null,
    loopSegment: false,
    segmentButtonsMap: new Map(),
  };

  updateLoopButtonUI();
  playerCategoryBadge.textContent = hymn.category?.title || "ألحان كنسية";
  playerHymnTitle.textContent = hymn.title;

  hymnAudioPlayer.src = hymn.audio_url;
  hymnAudioPlayer.playbackRate = Number(playbackSpeedSelect.value) || 1;

  renderActivePageAndSegments(0);

  librarySection.classList.add("hidden");
  playerSection.classList.remove("hidden");
  backToLibraryBtn.classList.remove("hidden");
  playerSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Renders a specific page image and its synchronized segments list.
 */
function renderActivePageAndSegments(pageIndex) {
  const pages = playerState.pages;
  publicSegmentsList.textContent = "";
  playerState.segmentButtonsMap.clear();

  if (pages.length === 0) {
    currentPageIndicator.textContent = "لا توجد صفحات";
    activePageImage.removeAttribute("src");
    prevPageBtn.disabled = true;
    nextPageBtn.disabled = true;
    return;
  }

  const safeIndex = Math.max(0, Math.min(pageIndex, pages.length - 1));
  playerState.activePageIndex = safeIndex;
  const page = pages[safeIndex];

  currentPageIndicator.textContent = `صفحة ${page.page_number} من ${pages.length}`;
  segmentsCardTitle.textContent = `مقاطع / أرباع صفحة (${page.page_number})`;

  prevPageBtn.disabled = safeIndex === 0;
  nextPageBtn.disabled = safeIndex === pages.length - 1;

  if (isSafeHttpUrl(page.image_url)) {
    activePageImage.src = page.image_url;
  } else {
    activePageImage.removeAttribute("src");
  }

  const segments = Array.isArray(page.segments) ? page.segments : [];
  if (segments.length === 0) {
    publicSegmentsList.appendChild(
      createSafeElement("p", {
        className: "empty-state",
        text: "لا توجد مقاطع مقسمة لهذه الصفحة؛ يمكنك متابعة الصفحة كاملة مع الصوت.",
      })
    );
    return;
  }

  for (const seg of segments) {
    const isActive = seg.id === playerState.activeSegmentId;
    const btn = createSafeElement("button", {
      className: isActive
        ? "segment-item-btn segment-item-btn--active"
        : "segment-item-btn",
      attrs: { type: "button" },
    });

    btn.appendChild(
      createSafeElement("span", {
        className: "segment-item-btn__label",
        text: `${seg.segment_order}. ${seg.label}`,
      })
    );

    btn.appendChild(
      createSafeElement("span", {
        className: "segment-item-btn__time",
        text: `${formatSecondsToTimestamp(seg.start_time)} → ${formatSecondsToTimestamp(seg.end_time)}`,
      })
    );

    btn.addEventListener("click", () => {
      playerState.activeSegmentId = seg.id;
      highlightActiveSegment(seg.id);
      hymnAudioPlayer.currentTime = Number(seg.start_time) || 0;
      hymnAudioPlayer.play().catch(() => {});
    });

    playerState.segmentButtonsMap.set(seg.id, btn);
    publicSegmentsList.appendChild(btn);
  }
}

/**
 * Updates visual highlight on the active segment button.
 */
function highlightActiveSegment(segmentId) {
  for (const [id, btn] of playerState.segmentButtonsMap.entries()) {
    if (id === segmentId) {
      btn.className = "segment-item-btn segment-item-btn--active";
    } else {
      btn.className = "segment-item-btn";
    }
  }
}

/**
 * Updates the loop toggle button text and style.
 */
function updateLoopButtonUI() {
  loopSegmentBtn.setAttribute("aria-pressed", String(playerState.loopSegment));
  if (playerState.loopSegment) {
    loopSegmentBtn.textContent = "تكرار الربع الحالي: مفعّل";
    loopSegmentBtn.className = "btn btn--loop-active btn--sm";
  } else {
    loopSegmentBtn.textContent = "تكرار الربع الحالي: متوقف";
    loopSegmentBtn.className = "btn btn--secondary btn--sm";
  }
}

/**
 * Synchronizes page image and active segment with current audio playback time.
 */
function handleAudioTimeSync() {
  const pages = playerState.pages;
  if (!pages.length) return;

  const currentTime = hymnAudioPlayer.currentTime;

  // 1. Handle Segment Repeat Loop if enabled
  if (playerState.loopSegment && playerState.activeSegmentId) {
    const currentPage = pages[playerState.activePageIndex];
    const loopSeg = currentPage?.segments?.find(
      (s) => s.id === playerState.activeSegmentId
    );
    if (loopSeg && currentTime >= Number(loopSeg.end_time)) {
      hymnAudioPlayer.currentTime = Number(loopSeg.start_time) || 0;
      return;
    }
  }

  // 2. Find matching page for current timestamp
  let matchedPageIndex = pages.findIndex(
    (p) =>
      currentTime >= Number(p.start_time) && currentTime < Number(p.end_time)
  );

  // If at the very end of the last page
  if (
    matchedPageIndex === -1 &&
    currentTime >= Number(pages[pages.length - 1].start_time)
  ) {
    matchedPageIndex = pages.length - 1;
  }

  if (
    matchedPageIndex !== -1 &&
    matchedPageIndex !== playerState.activePageIndex &&
    !playerState.loopSegment
  ) {
    renderActivePageAndSegments(matchedPageIndex);
  }

  // 3. Find matching segment inside the currently displayed page
  const activePage = pages[playerState.activePageIndex];
  const segments = activePage?.segments || [];
  const matchedSeg = segments.find(
    (s) =>
      currentTime >= Number(s.start_time) && currentTime < Number(s.end_time)
  );

  const newSegId = matchedSeg ? matchedSeg.id : null;
  if (newSegId !== playerState.activeSegmentId && !playerState.loopSegment) {
    playerState.activeSegmentId = newSegId;
    highlightActiveSegment(newSegId);
  }
}

// ============================================================================
// Event Listeners
// ============================================================================

hymnAudioPlayer.addEventListener("timeupdate", handleAudioTimeSync);

playbackSpeedSelect.addEventListener("change", () => {
  const rate = Number(playbackSpeedSelect.value);
  if (Number.isFinite(rate) && rate >= 0.5 && rate <= 2) {
    hymnAudioPlayer.playbackRate = rate;
  }
});

loopSegmentBtn.addEventListener("click", () => {
  playerState.loopSegment = !playerState.loopSegment;
  updateLoopButtonUI();
});

prevPageBtn.addEventListener("click", () => {
  if (playerState.activePageIndex > 0) {
    playerState.loopSegment = false;
    updateLoopButtonUI();
    const targetIndex = playerState.activePageIndex - 1;
    renderActivePageAndSegments(targetIndex);
    hymnAudioPlayer.currentTime =
      Number(playerState.pages[targetIndex].start_time) || 0;
  }
});

nextPageBtn.addEventListener("click", () => {
  if (playerState.activePageIndex < playerState.pages.length - 1) {
    playerState.loopSegment = false;
    updateLoopButtonUI();
    const targetIndex = playerState.activePageIndex + 1;
    renderActivePageAndSegments(targetIndex);
    hymnAudioPlayer.currentTime =
      Number(playerState.pages[targetIndex].start_time) || 0;
  }
});

backToLibraryBtn.addEventListener("click", () => {
  hymnAudioPlayer.pause();
  hymnAudioPlayer.removeAttribute("src");
  hymnAudioPlayer.load();

  playerSection.classList.add("hidden");
  backToLibraryBtn.classList.add("hidden");
  librarySection.classList.remove("hidden");
});

/**
 * Initializes the public library on load.
 */
async function initPublicLibrary() {
  const result = await fetchPublicLibrary();
  if (!result.success) {
    publicHymnsContainer.textContent = "";
    showPublicAlert(result.error, "danger");
    return;
  }

  libraryState.categories = result.data.categories;
  libraryState.hymns = result.data.hymns;

  renderCategoryTabs();
  renderHymnsGrid();
}

initPublicLibrary();