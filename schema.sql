-- AL ZAHRAA WHOLESALE — مخطط قاعدة بيانات Cloudflare D1
-- التنفيذ: npm run db:init:remote   (أو db:init:local للتطوير المحلي)
-- الملف آمن لإعادة التشغيل (IF NOT EXISTS) ولا يحذف أي بيانات.

-- الصور تُخزَّن داخل D1 نفسها (Base64) بدون الحاجة إلى R2
CREATE TABLE IF NOT EXISTS images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  mime       TEXT NOT NULL,
  data       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  icon       TEXT,
  image_id   INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  price       REAL NOT NULL CHECK (price > 0),
  sale_price  REAL,
  min_qty     INTEGER NOT NULL DEFAULT 1 CHECK (min_qty >= 1),
  pack_size   INTEGER,
  stock       INTEGER,                       -- NULL = مخزون غير محدود / غير متتبَّع
  in_stock    INTEGER NOT NULL DEFAULT 1,
  active      INTEGER NOT NULL DEFAULT 1,
  featured    INTEGER NOT NULL DEFAULT 0,
  is_offer    INTEGER NOT NULL DEFAULT 0,
  options     TEXT NOT NULL DEFAULT '[]',    -- JSON: [{"name":"الحجم","values":["50 مل","100 مل"]}]
  sales_count INTEGER NOT NULL DEFAULT 0,
  is_demo     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_products_cat    ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(active);

CREATE TABLE IF NOT EXISTS product_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_id   INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_pimg_product ON product_images(product_id);

-- أسعار الكميات: عند شراء min_qty فأكثر يُطبَّق السعر
CREATE TABLE IF NOT EXISTS tiers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  min_qty    INTEGER NOT NULL CHECK (min_qty >= 2),
  price      REAL NOT NULL CHECK (price > 0),
  UNIQUE (product_id, min_qty)
);

CREATE TABLE IF NOT EXISTS banners (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  subtitle   TEXT NOT NULL DEFAULT '',
  btn_text   TEXT NOT NULL DEFAULT '',
  link       TEXT NOT NULL DEFAULT '',
  image_id   INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1,
  is_demo    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS customers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  phone      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no    TEXT NOT NULL UNIQUE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  governorate TEXT NOT NULL,
  city        TEXT NOT NULL,
  address     TEXT NOT NULL,
  notes       TEXT NOT NULL DEFAULT '',
  subtotal    REAL NOT NULL,
  total       REAL NOT NULL,
  status      TEXT NOT NULL DEFAULT 'new'
              CHECK (status IN ('new','processing','shipped','completed','cancelled')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_phone  ON orders(phone);

CREATE TABLE IF NOT EXISTS order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  INTEGER,
  code        TEXT,
  name        TEXT NOT NULL,
  option_text TEXT NOT NULL DEFAULT '',
  qty         INTEGER NOT NULL,
  unit_price  REAL NOT NULL,
  line_total  REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS admin_users (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  salt     TEXT NOT NULL,
  hash     TEXT NOT NULL,   -- PBKDF2-SHA256
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,   -- SHA-256 للتوكن (لا يُخزَّن التوكن نفسه)
  user_id    INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id  INTEGER PRIMARY KEY AUTOINCREMENT,
  ip  TEXT NOT NULL,
  at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_ip ON login_attempts(ip);

-- جدول حارس للعمليات الذرّية (يمنع تجاوز المخزون في الطلبات المتزامنة). يُنشأ تلقائيًا أيضًا من الـ Worker.
CREATE TABLE IF NOT EXISTS guard (x INTEGER NOT NULL);
