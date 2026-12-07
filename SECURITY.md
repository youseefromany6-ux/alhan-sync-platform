# سياسة الأمان والضوابط الدفاعية (SECURITY.md)

## 1. نموذج الصلاحيات (RBAC & Least Privilege)
- **الزوار (Anon):** صلاحية قراءة (`SELECT`) فقط للألحان المنشورة (`is_published = true`) وملفاتها.
- **المديرون (Approved Admins):** يجب أن يكون الحساب مسجلاً في Supabase Auth ومضافاً يدوياً في جدول `public.admin_users`.

## 2. حماية قاعدة البيانات (Database Hardening)
- تفعيل `ROW LEVEL SECURITY` على جميع الجداول الخمسة.
- استخدام قيود `CHECK` لضمان عدم وجود توقيتات سالبة أو نهاية مقطع تسبق بدايته (`end_time > start_time`).
- تأمين الدوال البرمجية باستخدام `SET search_path = public`.

## 3. حماية رفع الملفات (Storage Security)
- حاوية `hymn-audio`: الحد الأقصى 25 ميجابايت، الصيغ المسموحة: `MP3, M4A, OGG, WAV`.
- حاوية `hymn-pages`: الحد الأقصى 5 ميجابايت، الصيغ المسموحة: `WEBP, PNG, JPEG`.
- الرفع والتعديل والحذف محصور تماماً في المديرين المعتمدين.
