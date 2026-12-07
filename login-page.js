/**
 * Alhan Sync Platform - Standalone Admin Login Page Controller
 * Priority 1: Data Integrity | Priority 2: Security First (No innerHTML XSS)
 */

import {
  loginAdmin,
  getCurrentAdminSession,
} from "../services/auth-service.js";

// DOM Elements
const loginAlert = document.getElementById("login-alert");
const loginForm = document.getElementById("login-form");
const loginEmailInput = document.getElementById("login-email");
const loginPasswordInput = document.getElementById("login-password");
const togglePasswordBtn = document.getElementById("toggle-password-btn");
const loginBtn = document.getElementById("login-btn");

const ADMIN_DASHBOARD_PATH = "./admin.html";

/**
 * Displays a status or error message safely using textContent (prevents XSS).
 *
 * @param {string} message - Message to show
 * @param {'danger' | 'success' | 'warning'} type - Alert style class from base.css
 */
function showLoginAlert(message, type = "danger") {
  loginAlert.textContent = message;
  loginAlert.className = `alert alert--${type}`;
}

/**
 * Clears and hides the alert box.
 */
function clearLoginAlert() {
  loginAlert.textContent = "";
  loginAlert.className = "alert hidden";
}

/**
 * Redirects an already authenticated admin straight to the dashboard.
 */
async function redirectIfAuthenticated() {
  try {
    const session = await getCurrentAdminSession();
    if (session.authenticated) {
      window.location.replace(ADMIN_DASHBOARD_PATH);
    }
  } catch {
    // Keep user on login page if session check fails
  }
}

// Toggle Password Visibility (Show / Hide)
togglePasswordBtn.addEventListener("click", () => {
  const isHidden = loginPasswordInput.type === "password";
  loginPasswordInput.type = isHidden ? "text" : "password";
  togglePasswordBtn.textContent = isHidden ? "إخفاء" : "إظهار";
  togglePasswordBtn.setAttribute(
    "aria-label",
    isHidden ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
  );
});

// Handle Login Form Submission
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearLoginAlert();

  loginBtn.disabled = true;
  loginBtn.textContent = "جاري التحقق...";

  try {
    const result = await loginAdmin(
      loginEmailInput.value,
      loginPasswordInput.value
    );

    if (!result.success) {
      showLoginAlert(result.error, "danger");
      loginBtn.disabled = false;
      loginBtn.textContent = "دخول إلى لوحة الإدارة";
      return;
    }

    loginPasswordInput.value = "";
    showLoginAlert(
      "تم تسجيل الدخول بنجاح. جاري الانتقال إلى لوحة الإدارة...",
      "success"
    );
    window.location.replace(ADMIN_DASHBOARD_PATH);
  } catch {
    showLoginAlert(
      "حدث خطأ غير متوقع أثناء الاتصال بالخادم. تأكد من الاتصال بالإنترنت.",
      "danger"
    );
    loginBtn.disabled = false;
    loginBtn.textContent = "دخول إلى لوحة الإدارة";
  }
});

// Check existing session on page load
redirectIfAuthenticated();