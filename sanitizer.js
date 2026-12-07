/**
 * Alhan Sync Platform - Input & Output Sanitization Utilities
 * Security First: Prevents Cross-Site Scripting (XSS) and unsafe URL schemes.
 */

/**
 * Cleans user-provided text by trimming whitespace, stripping invisible
 * control characters, and enforcing a maximum length.
 *
 * @param {unknown} value - Raw input value
 * @param {number} maxLength - Maximum allowed character length
 * @returns {string} Cleaned safe string
 */
export function sanitizeText(value, maxLength = 500) {
  if (value === null || value === undefined) {
    return "";
  }

  const str = String(value)
    // Remove ASCII control characters except standard newline/tab
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();

  if (maxLength > 0 && str.length > maxLength) {
    return str.slice(0, maxLength);
  }

  return str;
}

/**
 * Validates that a URL uses a safe HTTP/HTTPS protocol.
 * Blocks dangerous schemes like javascript:, data:, or file:.
 *
 * @param {string} rawUrl - URL string to validate
 * @returns {boolean} True if URL is safe to render or load
 */
export function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return false;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "https:") {
      return true;
    }
    // Allow http only for local development testing
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Safely creates a DOM element without using innerHTML.
 *
 * @param {string} tag - HTML tag name (e.g., 'div', 'button', 'span')
 * @param {Object} options - Optional className, text, and attributes
 * @returns {HTMLElement} Safe DOM element
 */
export function createSafeElement(tag, options = {}) {
  const element = document.createElement(tag);

  if (options.className) {
    element.className = options.className;
  }

  if (options.text !== undefined && options.text !== null) {
    element.textContent = String(options.text);
  }

  if (options.attrs && typeof options.attrs === "object") {
    for (const [key, val] of Object.entries(options.attrs)) {
      // Block inline event handlers like onclick, onerror, onload
      if (key.toLowerCase().startsWith("on")) {
        continue;
      }
      if (val !== undefined && val !== null) {
        element.setAttribute(key, String(val));
      }
    }
  }

  return element;
}
