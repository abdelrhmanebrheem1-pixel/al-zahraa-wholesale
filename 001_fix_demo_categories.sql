-- اختياري: تصحيح أقسام 3 منتجات تجريبية فقط (is_demo=1) في قاعدة بيانات منشورة مسبقًا.
-- لا يمسّ أي منتج أضفته أنت، ولا يغيّر أي منتج نقلتَه يدويًا إلى قسم آخر.
-- التنفيذ: npx wrangler d1 execute zahraa-db --remote --file=./migrations/001_fix_demo_categories.sql
UPDATE products SET category_id=(SELECT id FROM categories WHERE name='القطن والشاش والضمادات')
 WHERE code='ZH1017' AND is_demo=1 AND category_id=(SELECT id FROM categories WHERE name='مستلزمات الصيدليات');
UPDATE products SET category_id=(SELECT id FROM categories WHERE name='المطهرات والتعقيم')
 WHERE code='ZH1022' AND is_demo=1 AND category_id=(SELECT id FROM categories WHERE name='عروض الجملة');
UPDATE products SET category_id=(SELECT id FROM categories WHERE name='مستلزمات الصالونات والتجميل')
 WHERE code='ZH1030' AND is_demo=1 AND category_id=(SELECT id FROM categories WHERE name='عروض الجملة');
