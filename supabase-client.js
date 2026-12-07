/**
 * Alhan Sync Platform - Supabase Client Configuration
 * Security Note: Only use the public Anon/Publishable key here.
 * Never expose the secret service_role key in client-side code.
 */

const SUPABASE_URL = " sb_publishable_pT61eJr_btbsjflJzrLcEQ_4eAd95ZP";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

function createSupabaseClient() {
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new Error(
      "مكتبة Supabase غير محملة. تأكد من الاتصال بالإنترنت أو من رابط المكتبة في الصفحة.",
    );
  }

  if (
    !SUPABASE_URL ||
    SUPABASE_URL === "YOUR_SUPABASE_PROJECT_URL" ||
    !SUPABASE_ANON_KEY ||
    SUPABASE_ANON_KEY === "YOUR_SUPABASE_ANON_KEY"
  ) {
    console.warn(
      "تنبيه: يرجى وضع رابط المشروع والمفتاح العام في ملف js/config/supabase-client.js",
    );
  }

  return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}

export const supabase = createSupabaseClient();
