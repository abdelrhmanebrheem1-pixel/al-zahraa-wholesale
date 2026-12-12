-- AL ZAHRAA WHOLESALE — بيانات البداية
-- 1) الأقسام الافتراضية (حقيقية، قابلة للتعديل والحذف من لوحة الإدارة)
-- 2) بيانات تجريبية (منتجات + بانرات) موسومة is_demo=1 ويمكن حذفها كلها بضغطة واحدة من
--    لوحة الإدارة: إعدادات الموقع ← حذف البيانات التجريبية
-- الملف آمن لإعادة التشغيل (INSERT OR IGNORE).

INSERT OR IGNORE INTO categories (name, icon, sort_order) VALUES
 ('مستحضرات التجميل والمكياج', '💄', 1),
 ('العناية بالبشرة',           '🧴', 2),
 ('العناية بالشعر',            '💆', 3),
 ('العطور ومزيلات العرق',      '🌸', 4),
 ('منتجات العناية الشخصية',    '🧼', 5),
 ('مستلزمات الصيدليات',        '💊', 6),
 ('الأدوات والمستلزمات الطبية','🩺', 7),
 ('القطن والشاش والضمادات',    '🩹', 8),
 ('المطهرات والتعقيم',         '🧪', 9),
 ('منتجات الأطفال',            '🍼', 10),
 ('مستلزمات الصالونات والتجميل','✂️', 11),
 ('عروض الجملة',               '🏷️', 12);

-- ===== منتجات تجريبية =====
INSERT OR IGNORE INTO products (code,name,description,category_id,price,sale_price,min_qty,pack_size,stock,in_stock,featured,is_offer,options,sales_count,is_demo) VALUES
('ZH1001','أحمر شفاه مات طويل الثبات','أحمر شفاه بتركيبة مات مريحة وثبات يدوم لساعات، عبوة 3.5 جم.',(SELECT id FROM categories WHERE name='مستحضرات التجميل والمكياج'),35,NULL,12,12,1200,1,1,0,'[{"name":"اللون","values":["وردي","أحمر","بيج","عنابي"]}]',320,1),
('ZH1002','كحل عيون مقاوم للماء','قلم كحل أسود كثيف مقاوم للماء والانتشار.',(SELECT id FROM categories WHERE name='مستحضرات التجميل والمكياج'),18,NULL,24,24,2400,1,0,0,'[]',410,1),
('ZH1003','كريم أساس سائل 30 مل','كريم أساس بتغطية متوسطة إلى عالية وملمس خفيف.',(SELECT id FROM categories WHERE name='مستحضرات التجميل والمكياج'),85,NULL,6,6,600,1,0,0,'[{"name":"الدرجة","values":["فاتح","متوسط","حنطي","غامق"]}]',150,1),
('ZH1004','مجموعة فرش مكياج 10 قطع','طقم فرش ناعمة للوجه والعيون مع حقيبة تخزين.',(SELECT id FROM categories WHERE name='مستحضرات التجميل والمكياج'),120,99,3,NULL,150,1,1,1,'[]',95,1),
('ZH1005','كريم مرطب للبشرة الجافة 200 مل','كريم ترطيب مكثف يومي مناسب للوجه والجسم.',(SELECT id FROM categories WHERE name='العناية بالبشرة'),65,NULL,12,12,900,1,1,0,'[]',380,1),
('ZH1006','غسول وجه لطيف للبشرة الحساسة 150 مل','غسول خالٍ من الصابون ينظف بلطف دون جفاف.',(SELECT id FROM categories WHERE name='العناية بالبشرة'),55,NULL,12,12,800,1,0,0,'[]',260,1),
('ZH1007','واقي شمس SPF50 75 مل','حماية عالية من الأشعة فوق البنفسجية بملمس غير دهني.',(SELECT id FROM categories WHERE name='العناية بالبشرة'),110,95,6,6,500,1,1,1,'[]',210,1),
('ZH1008','سيروم فيتامين سي 30 مل','سيروم لإشراقة البشرة وتوحيد اللون.',(SELECT id FROM categories WHERE name='العناية بالبشرة'),140,NULL,6,6,360,1,0,0,'[]',175,1),
('ZH1009','شامبو للشعر الجاف 400 مل','شامبو مغذٍّ يعيد النعومة والليونة للشعر الجاف.',(SELECT id FROM categories WHERE name='العناية بالشعر'),48,NULL,12,12,1000,1,0,0,'[]',340,1),
('ZH1010','ماسك مغذي للشعر 500 مل','ماسك عميق التغذية لإصلاح الشعر التالف.',(SELECT id FROM categories WHERE name='العناية بالشعر'),75,NULL,6,6,420,1,0,0,'[]',130,1),
('ZH1011','زيت أرجان للشعر 100 مل','زيت مغذٍّ يمنح لمعانًا ويقلل التقصف.',(SELECT id FROM categories WHERE name='العناية بالشعر'),90,79,6,12,480,1,1,1,'[]',190,1),
('ZH1012','بخاخ عطر للجسم 250 مل','بخاخ معطر منعش يدوم طوال اليوم.',(SELECT id FROM categories WHERE name='العطور ومزيلات العرق'),60,NULL,12,12,960,1,1,0,'[{"name":"الرائحة","values":["فانيليا","ورد","مسك"]}]',300,1),
('ZH1013','مزيل عرق رول أون 50 مل','حماية من العرق والرائحة لمدة 24 ساعة.',(SELECT id FROM categories WHERE name='العطور ومزيلات العرق'),28,NULL,24,24,3000,1,0,0,'[]',520,1),
('ZH1014','صابون سائل لليدين 500 مل','صابون سائل لطيف مع مرطب، عبوة بمضخة.',(SELECT id FROM categories WHERE name='منتجات العناية الشخصية'),32,NULL,12,12,1500,1,0,0,'[]',280,1),
('ZH1015','معجون أسنان للعناية اليومية 100 جم','معجون بالفلورايد لحماية يومية من التسوس.',(SELECT id FROM categories WHERE name='منتجات العناية الشخصية'),22,NULL,24,24,4800,1,0,0,'[]',610,1),
('ZH1016','مناديل مبللة عبوة 80 منديل','مناديل مبللة لطيفة على البشرة بغطاء محكم.',(SELECT id FROM categories WHERE name='منتجات العناية الشخصية'),20,NULL,24,24,3600,1,0,0,'[]',450,1),
('ZH1017','شاش طبي معقم 10×10 سم (100 قطعة)','شاش معقم قطني للاستخدام الطبي والتضميد.',(SELECT id FROM categories WHERE name='القطن والشاش والضمادات'),45,NULL,10,10,700,1,0,0,'[]',220,1),
('ZH1018','قطن طبي 100 جم','قطن طبي نقي ماص ومعقم التغليف.',(SELECT id FROM categories WHERE name='القطن والشاش والضمادات'),18,NULL,24,24,5000,1,0,0,'[]',700,1),
('ZH1019','لاصق جروح (100 قطعة)','لاصق جروح مقاوم للماء بوسادة ماصة.',(SELECT id FROM categories WHERE name='القطن والشاش والضمادات'),40,NULL,12,12,900,1,0,0,'[]',240,1),
('ZH1020','رباط ضاغط مرن','رباط ضاغط مرن للدعم والتثبيت.',(SELECT id FROM categories WHERE name='القطن والشاش والضمادات'),22,NULL,24,24,2000,1,0,0,'[{"name":"العرض","values":["5 سم","7.5 سم","10 سم"]}]',180,1),
('ZH1021','كحول طبي 70% — 500 مل','كحول إيزوبروبيل للتطهير الطبي العام.',(SELECT id FROM categories WHERE name='المطهرات والتعقيم'),38,NULL,12,12,1200,1,0,0,'[]',360,1),
('ZH1022','جل معقم لليدين 250 مل','جل مطهر سريع الجفاف مع مرطب.',(SELECT id FROM categories WHERE name='المطهرات والتعقيم'),30,26,24,24,2400,1,1,1,'[]',480,1),
('ZH1023','ترمومتر رقمي لقياس الحرارة','ترمومتر رقمي سريع القراءة مع إنذار.',(SELECT id FROM categories WHERE name='الأدوات والمستلزمات الطبية'),85,NULL,6,6,300,1,0,0,'[]',110,1),
('ZH1024','كمامات طبية (50 قطعة)','كمامات طبية ثلاثية الطبقات بحزام مرن.',(SELECT id FROM categories WHERE name='الأدوات والمستلزمات الطبية'),55,NULL,10,10,1500,1,0,0,'[]',390,1),
('ZH1025','قفازات فحص لاتكس (100 قطعة)','قفازات فحص طبية غير معقمة بدون بودرة.',(SELECT id FROM categories WHERE name='الأدوات والمستلزمات الطبية'),120,NULL,5,10,400,1,0,0,'[{"name":"المقاس","values":["S","M","L"]}]',270,1),
('ZH1026','حفاضات أطفال مقاس 4 عبوة اقتصادية','حفاضات ماصة ولطيفة على بشرة الطفل.',(SELECT id FROM categories WHERE name='منتجات الأطفال'),220,NULL,4,4,320,1,1,0,'[]',340,1),
('ZH1027','شامبو أطفال بدون دموع 200 مل','تركيبة لطيفة مناسبة للبشرة والشعر الحساس.',(SELECT id FROM categories WHERE name='منتجات الأطفال'),42,NULL,12,12,840,1,0,0,'[]',200,1),
('ZH1028','رضّاعة أطفال 250 مل خالية من BPA','رضّاعة آمنة بحلمة سيليكون ناعمة.',(SELECT id FROM categories WHERE name='منتجات الأطفال'),48,NULL,12,12,0,0,0,0,'[]',90,1),
('ZH1029','رداء صالون للحلاقة والتجميل','رداء مقاوم للماء بأزرار تثبيت للصالونات.',(SELECT id FROM categories WHERE name='مستلزمات الصالونات والتجميل'),70,NULL,6,6,240,1,0,0,'[{"name":"اللون","values":["أسود","وردي"]}]',60,1),
('ZH1030','شمع إزالة شعر 400 جم','شمع ناعم لإزالة الشعر بسهولة، مناسب للصالونات.',(SELECT id FROM categories WHERE name='مستلزمات الصالونات والتجميل'),65,58,6,6,360,1,0,1,'[]',140,1);

-- ===== أسعار الكميات =====
INSERT OR IGNORE INTO tiers (product_id, min_qty, price) VALUES
((SELECT id FROM products WHERE code='ZH1001'), 48, 32),
((SELECT id FROM products WHERE code='ZH1001'), 144, 29),
((SELECT id FROM products WHERE code='ZH1002'), 120, 15),
((SELECT id FROM products WHERE code='ZH1003'), 24, 78),
((SELECT id FROM products WHERE code='ZH1005'), 48, 58),
((SELECT id FROM products WHERE code='ZH1005'), 144, 52),
((SELECT id FROM products WHERE code='ZH1006'), 60, 49),
((SELECT id FROM products WHERE code='ZH1008'), 36, 128),
((SELECT id FROM products WHERE code='ZH1009'), 60, 43),
((SELECT id FROM products WHERE code='ZH1012'), 72, 54),
((SELECT id FROM products WHERE code='ZH1013'), 240, 24),
((SELECT id FROM products WHERE code='ZH1014'), 60, 28),
((SELECT id FROM products WHERE code='ZH1016'), 240, 17),
((SELECT id FROM products WHERE code='ZH1018'), 240, 15),
((SELECT id FROM products WHERE code='ZH1021'), 60, 34),
((SELECT id FROM products WHERE code='ZH1023'), 36, 76),
((SELECT id FROM products WHERE code='ZH1024'), 100, 48),
((SELECT id FROM products WHERE code='ZH1026'), 16, 205),
((SELECT id FROM products WHERE code='ZH1027'), 60, 37);

-- ===== بانرات تجريبية (بدون صور: تظهر بخلفية متدرجة؛ يمكن رفع صورة لكل بانر من الإدارة) =====
INSERT INTO banners (title, subtitle, btn_text, link, sort_order, active, is_demo)
SELECT 'عروض الجملة الأسبوعية', 'خصومات على كميات مختارة من مستحضرات التجميل والعناية', 'شاهد العروض', '#/products?offer=1', 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM banners);
INSERT INTO banners (title, subtitle, btn_text, link, sort_order, active, is_demo)
SELECT 'مستلزمات الصيدليات والتعقيم', 'شاش وقطن ومطهرات وأدوات طبية بأسعار شرائح الكميات', 'تصفح القسم', '#/products?cat=6', 2, 1, 1
WHERE (SELECT COUNT(*) FROM banners) = 1;
