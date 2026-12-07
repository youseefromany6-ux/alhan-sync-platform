/**
 * Alhan Sync Platform - Authentication & Admin Authorization Service
 * Security Principle: Strict separation of Authentication and Authorization (RBAC).
 */

import { supabase } from "../config/supabase-client.js";
import { validateLoginInput } from "../utils/validator.js";

/**
 * Checks whether a given authenticated user ID exists in the approved admin_users table.
 *
 * @param {string} userId - Authenticated Supabase user UUID
 * @returns {Promise<boolean>} True if user is an approved admin
 */
export async function checkIsApprovedAdmin(userId) {
  if (!userId) {
    return false;
  }

  const { data, error } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return false;
  }

  return Boolean(data && data.user_id === userId);
}

/**
 * Signs in an admin user and enforces admin allowlist verification.
 *
 * @param {string} email - Admin email address
 * @param {string} password - Admin password
 * @returns {Promise<{ success: boolean, user?: object, error?: string }>}
 */
export async function loginAdmin(email, password) {
  const validation = validateLoginInput(email, password);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: validation.data.email,
    password: validation.data.password,
  });

  if (error || !data?.user) {
    // Generic error message prevents user enumeration attacks
    return {
      success: false,
      error: "بيانات الدخول غير صحيحة أو الحساب غير مصرح له بالدخول.",
    };
  }

  // Authorization check against admin_users allowlist
  const isAdmin = await checkIsApprovedAdmin(data.user.id);
  if (!isAdmin) {
    await supabase.auth.signOut();
    return {
      success: false,
      error: "هذا الحساب غير مدرج ضمن قائمة مديري النظام المعتمدين.",
    };
  }

  return {
    success: true,
    user: data.user,
  };
}

/**
 * Retrieves the currently active session only if the user is an approved admin.
 *
 * @returns {Promise<{ authenticated: boolean, user: object | null }>}
 */
export async function getCurrentAdminSession() {
  const { data, error } = await supabase.auth.getSession();

  if (error || !data?.session?.user) {
    return { authenticated: false, user: null };
  }

  const user = data.session.user;
  const isAdmin = await checkIsApprovedAdmin(user.id);

  if (!isAdmin) {
    await supabase.auth.signOut();
    return { authenticated: false, user: null };
  }

  return { authenticated: true, user };
}

/**
 * Signs out the current admin user safely.
 *
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function logoutAdmin() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    return {
      success: false,
      error: "حدث خطأ أثناء تسجيل الخروج. حاول مرة أخرى.",
    };
  }
  return { success: true };
}
