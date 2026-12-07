# AGENTS.md - الدستور الهندسي للمشروع

## الأولويات الإلزامية (بالترتيب الصارم)
1. صحة البيانات والوظائف (Data Integrity & Correctness)
2. الأمن السيبراني أولاً (Security First - OWASP ASVS / Top 10)
3. الاعتمادية والاستقرار (Reliability & Stability)
4. قابلية الصيانة (Maintainability)
5. الأداء والسرعة (Performance)
6. سهولة الاستخدام (Usability)
7. سرعة التطوير (Development Speed)

## قواعد التنفيذ
- ممنوع بناء المشروع دفعة واحدة أو الانتقال لمرحلة جديدة دون موافقة صاحب المشروع.
- ممنوع ترك أي جدول بدون Row Level Security (RLS).
- ممنوع وضع مفاتيح سرية (Service Role Keys) في ملفات الواجهة الأمامية.
- كل تعديل يخضع لمراجعة ثلاثية: المطور (Developer)، مراجع الأمان (Security Reviewer)، ومراجع الجودة (QA Reviewer).
