# سجل التغييرات (CHANGELOG.md)

## [Stage 1] - التأسيس وقاعدة البيانات والأمان
- إنشاء هيكل مجلدات المشروع القياسي.
- إنشاء ملف `database/01_schema.sql` (جداول `admin_users`, `categories`, `hymns`, `hymn_pages`, `hymn_segments`).
- إنشاء ملف `database/02_rls_policies.sql` (سياسات RLS وقائمة المديرين المعتمدين).
- إنشاء ملف `database/03_storage_policies.sql` (حاويات الصوت والصور وقيود MIME والحجم).
- إنشاء ملفات التوثيق التأسيسية (`AGENTS.md`, `README.md`, `docs/SECURITY.md`, `docs/THREAT_MODEL.md`, `docs/ARCHITECTURE.md`).
