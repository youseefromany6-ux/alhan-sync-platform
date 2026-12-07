# دليل النشر والتشغيل (DEPLOYMENT.md)

## 1. تجهيز قاعدة البيانات والحماية في Supabase
1. افتح لوحة تحكم **Supabase** وتأكد أن المشروع (`rlsfeckgbgioawfhqnsn`) نشط (`Active`) وليس في وضع الإيقاف المؤقت.
2. من القائمة الجانبية افتح **SQL Editor** وشغّل الملفات الثلاثة بالترتيب:
   - `database/01_schema.sql`
   - `database/02_rls_policies.sql`
   - `database/03_storage_policies.sql`
3. من **Authentication -> Users** أنشئ حساب المدير أو تأكد من وجوده، ثم انسخ `User UID` الخاص به وشغّل في **SQL Editor**:
   ```sql
   INSERT INTO public.admin_users (user_id, note)
   VALUES ('YOUR-USER-UUID-HERE', 'Main Admin')
   ON CONFLICT (user_id) DO NOTHING;