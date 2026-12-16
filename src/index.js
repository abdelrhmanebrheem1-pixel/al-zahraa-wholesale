// AL ZAHRAA WHOLESALE — Cloudflare Worker (واجهة API + تقديم ملفات الواجهة)
// قاعدة البيانات: D1 (binding: DB) — الصور تُخزَّن داخل D1 بدون R2.

const SEC = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'same-origin',
};
const enc = new TextEncoder();

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
const bad = (m, s = 400) => { throw new HttpError(s, m); };
const J = (d, s = 200, h = {}) =>
  new Response(JSON.stringify(d), {
    status: s,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC, ...h },
  });

/* ---------- أدوات التشفير ---------- */
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function pbk(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  // 100000 هو الحد الأقصى لعدد التكرارات المدعوم في Workers
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: 100000 }, key, 256);
  return hex(bits);
}
function safeEq(a, b) {
  a = String(a); b = String(b);
  let r = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) r |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return r === 0;
}

/* ---------- التحقق من المدخلات ---------- */
const toLatin = (s) => String(s ?? '')
  .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
  .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
const str = (v, max, req, label) => {
  v = String(v ?? '').trim();
  if (req && !v) bad(`${label} مطلوب`);
  if (v.length > max) bad(`${label || 'الحقل'} طويل جدًا (الحد ${max} حرفًا)`);
  return v;
};
const nnum = (v, label, { min = 0, max = 1e9, int = false, req = true } = {}) => {
  if (v === null || v === undefined || v === '') { if (req) bad(`${label} مطلوب`); return null; }
  const n = Number(toLatin(v));
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) bad(`${label} غير صحيح`);
  return n;
};
const flag = (v, d = 0) => (v === undefined || v === null ? d : (v === true || v === 1 || v === '1' || v === 'true') ? 1 : 0);
const R2 = (n) => Math.round(n * 100) / 100;
const safeJSON = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const idParam = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) bad('معرّف غير صحيح'); return n; };
async function body(req) {
  if (Number(req.headers.get('content-length') || 0) > 300000) bad('حجم الطلب كبير جدًا', 413);
  const t = await req.text();
  if (t.length > 300000) bad('حجم الطلب كبير جدًا', 413);
  try { const b = JSON.parse(t); if (b && typeof b === 'object' && !Array.isArray(b)) return b; } catch { /* fallthrough */ }
  return bad('بيانات غير صالحة');
}
// حد معدّل بسيط داخل D1 (النوافذ حتى 15 دقيقة لأن سجل المحاولات يُنظَّف بعدها)
async function rateLimit(env, key, max, msg) {
  const c = await env.DB.prepare("SELECT COUNT(*) n FROM login_attempts WHERE ip=? AND at>datetime('now','-15 minutes')").bind(key).first();
  if (c.n >= max) bad(msg, 429);
  await env.DB.prepare('INSERT INTO login_attempts(ip) VALUES(?)').bind(key).run();
}
const clientIp = (req) => req.headers.get('cf-connecting-ip') || 'local';
// جدول حارس ذرّي: إدخال NULL فيه يُفشل الـ batch كله فيتراجع الطلب (يُنشأ تلقائيًا بدون ترحيل يدوي)
let guardReady = false;
async function ensureGuard(env) {
  if (guardReady) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS guard (x INTEGER NOT NULL)').run();
  guardReady = true;
}
function normPhone(raw) {
  let p = toLatin(raw).replace(/[\s\-+()]/g, '');
  if (p.startsWith('0020')) p = '0' + p.slice(4);
  else if (p.startsWith('20') && p.length === 12) p = '0' + p.slice(2);
  if (!/^0\d{9,10}$/.test(p)) bad('رقم الهاتف غير صحيح (مثال: 01012345678)');
  return p;
}
async function uniq(fn, msg) {
  try { return await fn(); } catch (e) {
    if (/UNIQUE/i.test(String(e.message))) bad(msg, 409);
    throw e;
  }
}

/* ---------- الإعدادات الافتراضية ---------- */
const DEFAULTS = {
  store_name: 'الزهراء',
  store_name_en: 'AL ZAHRAA WHOLESALE',
  tagline: 'لمستحضرات التجميل ولوازم الصيدليات – جملة',
  hero_title: 'شريكك الموثوق لتوريد مستحضرات التجميل ولوازم الصيدليات بالجملة',
  hero_subtitle: 'تشكيلة واسعة من مستحضرات التجميل والعناية الشخصية والمستلزمات الطبية بأسعار جملة وشرائح كميات تناسب الصيدليات والمحلات والصالونات.',
  hero_btn_text: 'تصفح الأقسام',
  hero_image_id: '',
  logo_image_id: '',
  about_title: 'عن مؤسسة الزهراء',
  about_text: 'الزهراء مؤسسة متخصصة في توريد مستحضرات التجميل ومنتجات العناية الشخصية ولوازم الصيدليات بالجملة. نوفر لعملائنا من الصيدليات والمحلات ومراكز التجميل والصالونات تشكيلة متنوعة بأسعار واضحة وشرائح كميات، مع تنظيم دقيق للطلبات ومتابعة سريعة.',
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  working_hours: '',
  footer_text: 'جميع الحقوق محفوظة',
  min_order_total: '0',
  features: JSON.stringify([
    { icon: '💰', title: 'أسعار جملة بشرائح كميات', text: 'كلما زادت الكمية انخفض سعر القطعة تلقائيًا.' },
    { icon: '📦', title: 'عبوات وكراتين كاملة', text: 'اطلب بالقطعة أو بالعبوة أو بالكرتونة بسهولة.' },
    { icon: '🧾', title: 'أسعار وإجماليات واضحة', text: 'تُحسب الكميات والأسعار لحظيًا قبل إرسال الطلب.' },
    { icon: '💬', title: 'طلب عبر واتساب', text: 'أرسل تفاصيل طلبك مباشرة إلى فريق المبيعات.' },
    { icon: '🚚', title: 'توصيل للمحافظات', text: 'نرتب لك الشحن حسب العنوان والاتفاق.' },
    { icon: '✅', title: 'متابعة الطلب', text: 'تتبّع حالة طلبك برقم الطلب ورقم هاتفك.' },
  ]),
};
async function getSettings(env) {
  const rows = (await env.DB.prepare('SELECT key,value FROM settings').all()).results;
  const s = { ...DEFAULTS };
  for (const r of rows) if (r.key in DEFAULTS) s[r.key] = r.value;
  return s;
}
async function putSettings(env, b) {
  const st = [];
  for (const k of Object.keys(DEFAULTS)) {
    if (!(k in b)) continue;
    let v = b[k];
    if (k === 'features') {
      if (!Array.isArray(v) || v.length > 8) bad('المميزات غير صحيحة');
      v = JSON.stringify(v.map((f) => ({
        icon: str(f.icon, 8, false, 'الأيقونة'),
        title: str(f.title, 60, false, 'عنوان الميزة'),
        text: str(f.text, 200, false, 'نص الميزة'),
      })).filter((f) => f.title));
    } else if (k === 'hero_image_id' || k === 'logo_image_id') {
      v = v === '' || v == null ? '' : String(nnum(v, 'الصورة', { int: true, min: 1 }));
    } else if (k === 'whatsapp') {
      v = toLatin(v).replace(/\D/g, '');
      if (v.startsWith('00')) v = v.slice(2);
      else if (v.startsWith('0')) v = '20' + v.slice(1);
      if (v && (v.length < 10 || v.length > 15)) bad('رقم واتساب غير صحيح (يُفضّل بالصيغة الدولية مثل 201012345678)');
    } else if (k === 'phone') {
      v = str(toLatin(v), 30, false, 'رقم الهاتف');
    } else if (k === 'min_order_total') {
      v = String(nnum(v || 0, 'الحد الأدنى لقيمة الطلب', { min: 0, max: 1e7 }));
    } else {
      v = str(v, k === 'about_text' || k === 'hero_subtitle' ? 2000 : 300, false, 'النص');
    }
    st.push(env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, v));
  }
  if (st.length) await env.DB.batch(st);
}

/* ---------- الصور (مخزنة في D1 كـ Base64) ---------- */
const MAX_IMG = 1200000;
function sniff(u8) {
  if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return 'image/jpeg';
  if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return 'image/png';
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) return 'image/webp';
  return null;
}
function b64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
async function uploadImage(req, env) {
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.length) bad('لم يتم إرسال صورة');
  if (buf.length > MAX_IMG) bad('حجم الصورة كبير (الحد الأقصى ~1.2 ميجابايت). سيتم تصغيرها تلقائيًا من المتصفح.', 413);
  const mime = sniff(buf);
  if (!mime) bad('نوع الصورة غير مدعوم (JPG أو PNG أو WebP فقط)', 415);
  const r = await env.DB.prepare('INSERT INTO images(mime,data) VALUES(?,?)').bind(mime, b64(buf)).run();
  return { id: r.meta.last_row_id };
}
async function serveImage(env, id) {
  const r = await env.DB.prepare('SELECT mime,data FROM images WHERE id=?').bind(id).first();
  if (!r) return new Response('Not found', { status: 404, headers: SEC });
  const bin = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
  return new Response(bin, {
    headers: { 'content-type': r.mime, 'cache-control': 'public, max-age=31536000, immutable', 'content-security-policy': "default-src 'none'", ...SEC },
  });
}
// حذف الصور غير المرتبطة بأي عنصر (الأقدم من ساعة فقط حتى لا تُحذف صورة قيد الرفع)
async function cleanImages(env) {
  await env.DB.prepare(`DELETE FROM images WHERE created_at < datetime('now','-1 hour')
    AND id NOT IN (SELECT image_id FROM product_images)
    AND id NOT IN (SELECT image_id FROM categories WHERE image_id IS NOT NULL)
    AND id NOT IN (SELECT image_id FROM banners WHERE image_id IS NOT NULL)
    AND CAST(id AS TEXT) NOT IN (SELECT value FROM settings WHERE key IN ('hero_image_id','logo_image_id'))`).run();
}
async function checkImage(env, v, label = 'الصورة') {
  if (v === null || v === undefined || v === '') return null;
  const id = nnum(v, label, { int: true, min: 1 });
  const r = await env.DB.prepare('SELECT id FROM images WHERE id=?').bind(id).first();
  if (!r) bad(`${label} غير موجودة`);
  return id;
}

/* ---------- المنتجات ---------- */
const shape = (r, tiers = [], images) => ({
  id: r.id, code: r.code, name: r.name, description: r.description,
  category_id: r.category_id, category_name: r.category_name ?? null,
  price: r.price, sale_price: r.sale_price, min_qty: r.min_qty, pack_size: r.pack_size,
  stock: r.stock, in_stock: r.in_stock, active: r.active,
  available: !!r.in_stock && (r.stock === null || r.stock > 0),
  featured: r.featured, is_offer: r.is_offer,
  options: safeJSON(r.options, []), image_id: r.image_id ?? null,
  ...(images ? { images } : {}), tiers,
});
async function attachTiers(env, rows) {
  if (!rows.length) return [];
  // Split large catalogs into safe D1 bind-variable batches.
  const tierRows = [];
  for (let i = 0; i < rows.length; i += 80) {
    const ids = rows.slice(i, i + 80).map((r) => r.id);
    const batch = (await env.DB.prepare(
      `SELECT product_id,min_qty,price FROM tiers WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY min_qty`
    ).bind(...ids).all()).results;
    tierRows.push(...batch);
  }
  const byProduct = new Map();
  for (const t of tierRows) {
    if (!byProduct.has(t.product_id)) byProduct.set(t.product_id, []);
    byProduct.get(t.product_id).push({ min_qty: t.min_qty, price: t.price });
  }
  return rows.map((r) => shape(r, byProduct.get(r.id) || []));
}
const PCOLS = `p.*, c.name AS category_name,
  (SELECT image_id FROM product_images WHERE product_id=p.id ORDER BY sort_order,id LIMIT 1) AS image_id`;
async function listProducts(env, sp, admin = false) {
  const where = [], args = [];
  if (!admin) where.push('p.active=1');
  const cat = sp.get('cat'); if (cat) { where.push('p.category_id=?'); args.push(idParam(cat)); }
  const q = (sp.get('q') || '').trim().slice(0, 60);
  if (q) {
    const like = '%' + q.replace(/[%_\\]/g, '\\$&') + '%';
    where.push("(p.name LIKE ? ESCAPE '\\' OR p.code LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\')");
    args.push(like, like, like);
  }
  const mn = sp.get('min'), mx = sp.get('max');
  if (mn) { where.push('COALESCE(p.sale_price,p.price)>=?'); args.push(nnum(mn, 'أقل سعر')); }
  if (mx) { where.push('COALESCE(p.sale_price,p.price)<=?'); args.push(nnum(mx, 'أعلى سعر')); }
  if (sp.get('offer') === '1') where.push('(p.is_offer=1 OR p.sale_price IS NOT NULL OR EXISTS(SELECT 1 FROM tiers t WHERE t.product_id=p.id))');
  if (sp.get('featured') === '1') where.push('p.featured=1');
  if (admin && sp.get('status') === 'hidden') where.push('p.active=0');
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const ord = {
    new: 'p.id DESC', popular: 'p.sales_count DESC, p.id DESC',
    price_asc: 'COALESCE(p.sale_price,p.price) ASC, p.id DESC', price_desc: 'COALESCE(p.sale_price,p.price) DESC, p.id DESC',
    name: 'p.name ASC',
  }[sp.get('sort')] || 'p.id DESC';
  const limit = Math.min(Math.max(parseInt(sp.get('limit') || '24', 10) || 24, 1), 250);
  const page = Math.max(parseInt(sp.get('page') || '1', 10) || 1, 1);
  const total = (await env.DB.prepare(`SELECT COUNT(*) n FROM products p ${W}`).bind(...args).first()).n;
  const rows = (await env.DB.prepare(
    `SELECT ${PCOLS} FROM products p LEFT JOIN categories c ON c.id=p.category_id ${W} ORDER BY ${ord} LIMIT ? OFFSET ?`
  ).bind(...args, limit, (page - 1) * limit).all()).results;
  return { products: await attachTiers(env, rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}
async function getProduct(env, id, admin = false) {
  const r = await env.DB.prepare(
    `SELECT ${PCOLS} FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=? ${admin ? '' : 'AND p.active=1'}`
  ).bind(id).first();
  if (!r) bad('المنتج غير موجود', 404);
  const tiers = (await env.DB.prepare('SELECT min_qty,price FROM tiers WHERE product_id=? ORDER BY min_qty').bind(id).all()).results;
  const images = (await env.DB.prepare('SELECT image_id FROM product_images WHERE product_id=? ORDER BY sort_order,id').bind(id).all()).results.map((x) => x.image_id);
  return shape(r, tiers, images);
}
const unitPrice = (p, tiers, qty) => {
  let u = p.sale_price != null ? p.sale_price : p.price;
  for (const t of tiers) if (qty >= t.min_qty && t.price < u) u = t.price;
  return u;
};
async function parseProduct(env, b) {
  const name = str(b.name, 200, true, 'اسم المنتج');
  let code = str(b.code, 40, false, 'كود المنتج');
  const description = str(b.description, 600, false, 'الوصف');
  let category_id = null;
  if (b.category_id !== null && b.category_id !== undefined && b.category_id !== '') {
    category_id = idParam(b.category_id);
    if (!(await env.DB.prepare('SELECT id FROM categories WHERE id=?').bind(category_id).first())) bad('القسم غير موجود');
  }
  const price = nnum(b.price, 'سعر الجملة', { min: 0.01, max: 1e7 });
  const sale_price = nnum(b.sale_price, 'سعر العرض', { min: 0.01, max: 1e7, req: false });
  if (sale_price !== null && sale_price >= price) bad('سعر العرض يجب أن يكون أقل من سعر الجملة');
  const min_qty = nnum(b.min_qty ?? 1, 'الحد الأدنى للكمية', { min: 1, max: 1e6, int: true });
  const pack_size = nnum(b.pack_size, 'عدد القطع في العبوة', { min: 1, max: 1e6, int: true, req: false });
  const stock = nnum(b.stock, 'المخزون', { min: 0, max: 1e7, int: true, req: false });
  let options = [];
  if (b.options) {
    if (!Array.isArray(b.options) || b.options.length > 4) bad('الخيارات غير صحيحة (حد أقصى 4 مجموعات)');
    options = b.options.map((o) => {
      const n = str(o.name, 40, true, 'اسم الخيار');
      if (!Array.isArray(o.values)) bad('قيم الخيار غير صحيحة');
      const values = [...new Set(o.values.map((v) => str(v, 60, false, 'قيمة الخيار')).filter(Boolean))];
      if (!values.length || values.length > 20) bad(`الخيار "${n}" يحتاج من 1 إلى 20 قيمة`);
      return { name: n, values };
    });
  }
  const images = [];
  for (const i of Array.isArray(b.images) ? b.images.slice(0, 10) : []) images.push(await checkImage(env, i));
  const tiers = [];
  const seen = new Set();
  for (const t of Array.isArray(b.tiers) ? b.tiers : []) {
    if ((t.min_qty === '' || t.min_qty == null) && (t.price === '' || t.price == null)) continue;
    const q = nnum(t.min_qty, 'كمية الشريحة', { min: 2, max: 1e7, int: true });
    const p = nnum(t.price, 'سعر الشريحة', { min: 0.01, max: 1e7 });
    if (seen.has(q)) bad('كمية مكررة في أسعار الكميات');
    seen.add(q); tiers.push({ min_qty: q, price: p });
  }
  if (tiers.length > 8) bad('الحد الأقصى 8 شرائح سعرية');
  return {
    code: code || null, name, description, category_id, price, sale_price, min_qty, pack_size, stock,
    in_stock: flag(b.in_stock, 1), active: flag(b.active, 1), featured: flag(b.featured), is_offer: flag(b.is_offer),
    options: JSON.stringify(options), images, tiers,
  };
}
const childStmts = (env, pidExpr, p) => [
  ...p.images.map((im, i) => env.DB.prepare('INSERT INTO product_images(product_id,image_id,sort_order) VALUES(?,?,?)').bind(pidExpr, im, i)),
  ...p.tiers.map((t) => env.DB.prepare('INSERT INTO tiers(product_id,min_qty,price) VALUES(?,?,?)').bind(pidExpr, t.min_qty, t.price)),
];

/* ---------- الطلبات ---------- */
async function createOrder(req, env) {
  const b = await body(req);
  await rateLimit(env, 'ord:' + clientIp(req), 10, 'تم إرسال طلبات كثيرة. حاول مرة أخرى بعد قليل');
  const name = str(b.name, 80, true, 'الاسم');
  const phone = normPhone(str(b.phone, 25, true, 'رقم الهاتف'));
  const governorate = str(b.governorate, 40, true, 'المحافظة');
  const city = str(b.city, 80, true, 'المدينة / المنطقة');
  const address = str(b.address, 300, true, 'العنوان');
  if (address.length < 5) bad('اكتب العنوان بالتفصيل');
  const notes = str(b.notes, 500, false, 'الملاحظات');
  if (!Array.isArray(b.items) || !b.items.length) bad('السلة فارغة');
  if (b.items.length > 60) bad('عدد أصناف الطلب كبير جدًا');

  const ids = [...new Set(b.items.map((i) => idParam(i.product_id)))];
  const ph = ids.map(() => '?').join(',');
  const prods = (await env.DB.prepare(`SELECT * FROM products WHERE active=1 AND id IN (${ph})`).bind(...ids).all()).results;
  const tiers = (await env.DB.prepare(`SELECT product_id,min_qty,price FROM tiers WHERE product_id IN (${ph})`).bind(...ids).all()).results;
  const used = {};
  const lines = [];
  for (const it of b.items) {
    const p = prods.find((x) => x.id === Number(it.product_id));
    if (!p) bad('أحد المنتجات لم يعد متاحًا، حدّث السلة وحاول مرة أخرى');
    const qty = nnum(it.qty, 'الكمية', { min: 1, max: 1e6, int: true });
    if (qty < p.min_qty) bad(`الحد الأدنى لطلب "${p.name}" هو ${p.min_qty} قطعة`);
    if (!p.in_stock) bad(`المنتج "${p.name}" غير متوفر حاليًا`);
    used[p.id] = (used[p.id] || 0) + qty;
    if (p.stock !== null && used[p.id] > p.stock) bad(`الكمية المطلوبة من "${p.name}" أكبر من المتاح (${p.stock})`);
    const groups = safeJSON(p.options, []);
    const chosen = it.options && typeof it.options === 'object' ? it.options : {};
    const parts = [];
    for (const g of groups) {
      const v = String(chosen[g.name] ?? '');
      if (!g.values.includes(v)) bad(`اختر ${g.name} للمنتج "${p.name}"`);
      parts.push(`${g.name}: ${v}`);
    }
    lines.push({ p, qty, option_text: parts.join('، ') });
  }
  // شريحة السعر تُحدَّد بإجمالي كمية المنتج في الطلب (حتى لو اختلفت خياراته)
  for (const l of lines) {
    l.unit = unitPrice(l.p, tiers.filter((t) => t.product_id === l.p.id), used[l.p.id]);
    l.total = R2(l.unit * l.qty);
  }
  const total = R2(lines.reduce((s, l) => s + l.total, 0));
  const settings = await getSettings(env);
  const minTotal = Number(settings.min_order_total) || 0;
  if (total < minTotal) bad(`الحد الأدنى لقيمة الطلب هو ${minTotal} ج.م`);

  await ensureGuard(env);
  const tmp = 'T' + rand(8);
  const stmts = [
    // حراس ذرّية: تفشل (وتُلغي كل شيء) إن تغيّر السعر/الظهور/التوفر أو لم يعد المخزون كافيًا لحظة التنفيذ
    ...ids.map((pid) => {
      const p = prods.find((x) => x.id === pid);
      return env.DB.prepare(`INSERT INTO guard(x) SELECT NULL WHERE NOT EXISTS (SELECT 1 FROM products WHERE id=? AND active=1 AND in_stock=1
        AND price=? AND COALESCE(sale_price,-1)=? AND (stock IS NULL OR stock>=?))`).bind(pid, p.price, p.sale_price ?? -1, used[pid]);
    }),
    env.DB.prepare('INSERT INTO customers(phone,name) VALUES(?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name').bind(phone, name),
    env.DB.prepare(`INSERT INTO orders(order_no,customer_id,name,phone,governorate,city,address,notes,subtotal,total,status)
      VALUES(?,(SELECT id FROM customers WHERE phone=?),?,?,?,?,?,?,?,?,'new')`)
      .bind(tmp, phone, name, phone, governorate, city, address, notes, total, total),
    ...lines.map((l) => env.DB.prepare(`INSERT INTO order_items(order_id,product_id,code,name,option_text,qty,unit_price,line_total)
      VALUES((SELECT id FROM orders WHERE order_no=?),?,?,?,?,?,?,?)`)
      .bind(tmp, l.p.id, l.p.code, l.p.name, l.option_text, l.qty, l.unit, l.total)),
    ...lines.map((l) => env.DB.prepare(`UPDATE products SET stock=CASE WHEN stock IS NULL THEN NULL ELSE stock-? END,
      sales_count=sales_count+? WHERE id=?`).bind(l.qty, l.qty, l.p.id)),
    env.DB.prepare("UPDATE orders SET order_no='ZH-'||(1000+id) WHERE order_no=?").bind(tmp),
  ];
  let res;
  try { res = await env.DB.batch(stmts); } catch (e) {
    if (/NOT NULL|constraint/i.test(String(e.message))) bad('تغيّر سعر أو توفر أحد المنتجات أثناء إرسال الطلب. حدّث السلة وراجع الطلب ثم أعد المحاولة', 409);
    throw e;
  }
  const id = res[ids.length + 1].meta.last_row_id;
  return { order_no: 'ZH-' + (1000 + id), total, items: lines.map((l) => ({ name: l.p.name, option_text: l.option_text, qty: l.qty, unit_price: l.unit, line_total: l.total })) };
}
async function trackOrder(req, env, sp) {
  await rateLimit(env, 'trk:' + clientIp(req), 30, 'محاولات كثيرة. حاول مرة أخرى بعد قليل');
  const no = str(sp.get('no'), 20, true, 'رقم الطلب').toUpperCase();
  const phone = normPhone(sp.get('phone') || '');
  const o = await env.DB.prepare('SELECT id,order_no,status,total,created_at FROM orders WHERE order_no=? AND phone=?').bind(no, phone).first();
  if (!o) bad('لم يتم العثور على طلب بهذه البيانات', 404);
  const items = (await env.DB.prepare('SELECT name,option_text,qty,unit_price,line_total FROM order_items WHERE order_id=?').bind(o.id).all()).results;
  delete o.id;
  return { order: o, items };
}

/* ---------- المصادقة ---------- */
async function getAdmin(req, env) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)zs=([a-f0-9]{64})/);
  if (!m) return null;
  return env.DB.prepare(`SELECT u.id,u.username FROM sessions s JOIN admin_users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>datetime('now')`).bind(await sha(m[1])).first();
}
async function newSession(env, userId, secure) {
  const token = rand(32);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at<datetime('now')"),
    env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,datetime('now','+7 days'))").bind(await sha(token), userId),
  ]);
  return `zs=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure ? '; Secure' : ''}`;
}
async function createAdmin(env, username, password) {
  const salt = rand(16);
  await env.DB.prepare('INSERT INTO admin_users(username,salt,hash) VALUES(?,?,?)').bind(username, salt, await pbk(password, salt)).run();
  return env.DB.prepare('SELECT * FROM admin_users WHERE username=?').bind(username).first();
}
async function login(req, env, url) {
  const ip = clientIp(req);
  await env.DB.prepare("DELETE FROM login_attempts WHERE at<datetime('now','-15 minutes')").run();
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM login_attempts WHERE ip=?').bind(ip).first();
  if (c.n >= 8) bad('محاولات دخول كثيرة. حاول مرة أخرى بعد 15 دقيقة', 429);
  const b = await body(req);
  const username = str(b.username, 50, true, 'اسم المستخدم');
  const password = String(b.password || '');
  let u = await env.DB.prepare('SELECT * FROM admin_users WHERE username=?').bind(username).first();
  let ok = false;
  if (u) ok = safeEq(await pbk(password, u.salt), u.hash);
  else if (username === 'admin' && env.ADMIN_PASSWORD && String(env.ADMIN_PASSWORD).length >= 8) {
    const n = await env.DB.prepare('SELECT COUNT(*) n FROM admin_users').first();
    // أول دخول: ينشئ حساب admin بكلمة المرور المضبوطة في السر ADMIN_PASSWORD
    if (n.n === 0 && safeEq(password, String(env.ADMIN_PASSWORD))) { u = await createAdmin(env, 'admin', password); ok = true; }
  } else { await pbk(password, rand(16)); }
  if (!ok) {
    await env.DB.prepare('INSERT INTO login_attempts(ip) VALUES(?)').bind(ip).run();
    bad('اسم المستخدم أو كلمة المرور غير صحيحة', 401);
  }
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip=?').bind(ip).run();
  return J({ ok: true, username: u.username }, 200, { 'set-cookie': await newSession(env, u.id, url.protocol === 'https:') });
}
async function changePassword(env, admin, b) {
  const u = await env.DB.prepare('SELECT * FROM admin_users WHERE id=?').bind(admin.id).first();
  if (!safeEq(await pbk(String(b.current || ''), u.salt), u.hash)) bad('كلمة المرور الحالية غير صحيحة', 403);
  const np = String(b.password || '');
  if (np.length < 8) bad('كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف');
  if (np.length > 100) bad('كلمة المرور طويلة جدًا');
  const salt = rand(16);
  await env.DB.batch([
    env.DB.prepare('UPDATE admin_users SET salt=?,hash=? WHERE id=?').bind(salt, await pbk(np, salt), admin.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(admin.id),
  ]);
}

/* ---------- مسارات الإدارة ---------- */
const ORDER_STATUS = ['new', 'processing', 'shipped', 'completed', 'cancelled'];
const A = {};

A['GET /stats'] = async ({ env }) => {
  const s = await env.DB.prepare(`SELECT COUNT(*) total,
    COALESCE(SUM(status='new'),0) new_c, COALESCE(SUM(status='processing'),0) proc,
    COALESCE(SUM(status='shipped'),0) ship, COALESCE(SUM(status='completed'),0) done,
    COALESCE(SUM(status='cancelled'),0) canc,
    COALESCE(SUM(CASE WHEN status!='cancelled' THEN total END),0) sales FROM orders`).first();
  const products = (await env.DB.prepare('SELECT COUNT(*) n FROM products').first()).n;
  const customers = (await env.DB.prepare('SELECT COUNT(*) n FROM customers').first()).n;
  const recent = (await env.DB.prepare('SELECT id,order_no,name,total,status,created_at FROM orders ORDER BY id DESC LIMIT 8').all()).results;
  const daily = (await env.DB.prepare(`SELECT date(created_at) d, COUNT(*) n, COALESCE(SUM(total),0) t FROM orders
    WHERE status!='cancelled' AND created_at>=datetime('now','-14 days') GROUP BY date(created_at) ORDER BY d`).all()).results;
  const low = (await env.DB.prepare('SELECT id,name,code,stock FROM products WHERE active=1 AND stock IS NOT NULL AND stock<=? ORDER BY stock LIMIT 8').bind(20).all()).results;
  const top = (await env.DB.prepare(`SELECT i.name, SUM(i.qty) qty, SUM(i.line_total) total FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE o.status!='cancelled' GROUP BY COALESCE(i.product_id,i.name) ORDER BY qty DESC LIMIT 5`).all()).results;
  const hidden = (await env.DB.prepare('SELECT COUNT(*) n FROM products WHERE active=0').first()).n;
  const out = (await env.DB.prepare('SELECT COUNT(*) n FROM products WHERE active=1 AND (in_stock=0 OR stock=0)').first()).n;
  return { orders: s, products, customers, recent, daily, low, top, hidden, out };
};

// المنتجات
A['GET /products'] = async ({ env, url }) => listProducts(env, url.searchParams, true);
A['GET /products/:id'] = async ({ env, params }) => getProduct(env, idParam(params.id), true);
A['POST /products'] = async ({ env, req }) => {
  const p = await parseProduct(env, await body(req));
  const r = await uniq(() => env.DB.prepare(`INSERT INTO products(code,name,description,category_id,price,sale_price,min_qty,pack_size,stock,in_stock,active,featured,is_offer,options)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(p.code, p.name, p.description, p.category_id, p.price, p.sale_price, p.min_qty, p.pack_size, p.stock, p.in_stock, p.active, p.featured, p.is_offer, p.options).run(),
  'كود المنتج مستخدم من قبل');
  const id = r.meta.last_row_id;
  await env.DB.batch([
    env.DB.prepare("UPDATE products SET code='ZH'||printf('%04d',id) WHERE id=? AND code IS NULL").bind(id),
    ...childStmts(env, id, p),
  ]);
  return { id };
};
A['PUT /products/:id'] = async ({ env, req, params }) => {
  const id = idParam(params.id);
  if (!(await env.DB.prepare('SELECT id FROM products WHERE id=?').bind(id).first())) bad('المنتج غير موجود', 404);
  const p = await parseProduct(env, await body(req));
  await uniq(() => env.DB.batch([
    env.DB.prepare(`UPDATE products SET code=COALESCE(?,code),name=?,description=?,category_id=?,price=?,sale_price=?,min_qty=?,pack_size=?,stock=?,in_stock=?,active=?,featured=?,is_offer=?,options=? WHERE id=?`)
      .bind(p.code, p.name, p.description, p.category_id, p.price, p.sale_price, p.min_qty, p.pack_size, p.stock, p.in_stock, p.active, p.featured, p.is_offer, p.options, id),
    env.DB.prepare('DELETE FROM product_images WHERE product_id=?').bind(id),
    env.DB.prepare('DELETE FROM tiers WHERE product_id=?').bind(id),
    ...childStmts(env, id, p),
  ]), 'كود المنتج مستخدم من قبل');
  await cleanImages(env);
  return { ok: true };
};
A['PATCH /products/:id'] = async ({ env, req, params }) => { // تبديل سريع: إظهار/إخفاء، مخزون
  const id = idParam(params.id);
  const b = await body(req);
  const sets = [], args = [];
  if ('active' in b) { sets.push('active=?'); args.push(flag(b.active)); }
  if ('in_stock' in b) { sets.push('in_stock=?'); args.push(flag(b.in_stock)); }
  if ('featured' in b) { sets.push('featured=?'); args.push(flag(b.featured)); }
  if ('stock' in b) { sets.push('stock=?'); args.push(nnum(b.stock, 'المخزون', { min: 0, max: 1e7, int: true, req: false })); }
  if (!sets.length) bad('لا توجد تعديلات');
  await env.DB.prepare(`UPDATE products SET ${sets.join(',')} WHERE id=?`).bind(...args, id).run();
  return { ok: true };
};
A['DELETE /products/:id'] = async ({ env, params }) => {
  await env.DB.prepare('DELETE FROM products WHERE id=?').bind(idParam(params.id)).run();
  await cleanImages(env);
  return { ok: true };
};

// الأقسام
const catSelect = `SELECT c.*,(SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) n FROM categories c`;
A['GET /categories'] = async ({ env }) => ({ categories: (await env.DB.prepare(`${catSelect} ORDER BY sort_order,id`).all()).results });
async function parseCat(env, b) {
  return {
    name: str(b.name, 80, true, 'اسم القسم'),
    icon: str(b.icon, 8, false, 'الأيقونة') || null,
    image_id: await checkImage(env, b.image_id),
    active: flag(b.active, 1),
  };
}
A['POST /categories'] = async ({ env, req }) => {
  const c = await parseCat(env, await body(req));
  const m = await env.DB.prepare('SELECT COALESCE(MAX(sort_order),0)+1 n FROM categories').first();
  const r = await uniq(() => env.DB.prepare('INSERT INTO categories(name,icon,image_id,sort_order,active) VALUES(?,?,?,?,?)').bind(c.name, c.icon, c.image_id, m.n, c.active).run(), 'اسم القسم موجود من قبل');
  return { id: r.meta.last_row_id };
};
A['PUT /categories/:id'] = async ({ env, req, params }) => {
  const c = await parseCat(env, await body(req));
  await uniq(() => env.DB.prepare('UPDATE categories SET name=?,icon=?,image_id=?,active=? WHERE id=?').bind(c.name, c.icon, c.image_id, c.active, idParam(params.id)).run(), 'اسم القسم موجود من قبل');
  await cleanImages(env);
  return { ok: true };
};
A['POST /categories/reorder'] = async ({ env, req }) => {
  const b = await body(req);
  if (!Array.isArray(b.ids) || b.ids.length > 200) bad('ترتيب غير صحيح');
  await env.DB.batch(b.ids.map((id, i) => env.DB.prepare('UPDATE categories SET sort_order=? WHERE id=?').bind(i + 1, idParam(id))));
  return { ok: true };
};
A['DELETE /categories/:id'] = async ({ env, params }) => {
  await env.DB.prepare('DELETE FROM categories WHERE id=?').bind(idParam(params.id)).run();
  await cleanImages(env);
  return { ok: true };
};

// البانرات
A['GET /banners'] = async ({ env }) => ({ banners: (await env.DB.prepare('SELECT * FROM banners ORDER BY sort_order,id').all()).results });
async function parseBanner(env, b) {
  const link = str(b.link, 200, false, 'الرابط');
  if (link && !/^(#\/|\/|https:\/\/)/.test(link)) bad('الرابط يجب أن يبدأ بـ #/ أو / أو https://');
  return {
    title: str(b.title, 120, true, 'عنوان البانر'), subtitle: str(b.subtitle, 250, false, 'النص'),
    btn_text: str(b.btn_text, 40, false, 'نص الزر'), link,
    image_id: await checkImage(env, b.image_id), sort_order: nnum(b.sort_order ?? 0, 'الترتيب', { min: 0, max: 9999, int: true }),
    active: flag(b.active, 1),
  };
}
A['POST /banners'] = async ({ env, req }) => {
  const x = await parseBanner(env, await body(req));
  const r = await env.DB.prepare('INSERT INTO banners(title,subtitle,btn_text,link,image_id,sort_order,active) VALUES(?,?,?,?,?,?,?)')
    .bind(x.title, x.subtitle, x.btn_text, x.link, x.image_id, x.sort_order, x.active).run();
  return { id: r.meta.last_row_id };
};
A['PUT /banners/:id'] = async ({ env, req, params }) => {
  const x = await parseBanner(env, await body(req));
  await env.DB.prepare('UPDATE banners SET title=?,subtitle=?,btn_text=?,link=?,image_id=?,sort_order=?,active=? WHERE id=?')
    .bind(x.title, x.subtitle, x.btn_text, x.link, x.image_id, x.sort_order, x.active, idParam(params.id)).run();
  await cleanImages(env);
  return { ok: true };
};
A['DELETE /banners/:id'] = async ({ env, params }) => {
  await env.DB.prepare('DELETE FROM banners WHERE id=?').bind(idParam(params.id)).run();
  await cleanImages(env);
  return { ok: true };
};

// الطلبات
A['GET /orders'] = async ({ env, url }) => {
  const sp = url.searchParams, where = [], args = [];
  const st = sp.get('status');
  if (st) { if (!ORDER_STATUS.includes(st)) bad('حالة غير صحيحة'); where.push('status=?'); args.push(st); }
  const q = (sp.get('q') || '').trim();
  if (q) {
    const like = '%' + toLatin(q).replace(/[%_\\]/g, '\\$&') + '%';
    where.push("(order_no LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')");
    args.push(like, like, like);
  }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const page = Math.max(parseInt(sp.get('page') || '1', 10) || 1, 1), limit = 30;
  const total = (await env.DB.prepare(`SELECT COUNT(*) n FROM orders ${W}`).bind(...args).first()).n;
  const rows = (await env.DB.prepare(`SELECT id,order_no,name,phone,governorate,city,total,status,created_at FROM orders ${W} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, (page - 1) * limit).all()).results;
  const counts = {};
  for (const r of (await env.DB.prepare('SELECT status, COUNT(*) n FROM orders GROUP BY status').all()).results) counts[r.status] = r.n;
  return { orders: rows, total, page, pages: Math.max(1, Math.ceil(total / limit)), counts };
};
A['GET /orders/:id'] = async ({ env, params }) => {
  const id = idParam(params.id);
  const o = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first();
  if (!o) bad('الطلب غير موجود', 404);
  const items = (await env.DB.prepare('SELECT * FROM order_items WHERE order_id=? ORDER BY id').bind(id).all()).results;
  return { order: o, items };
};
const restockStmts = (env, items, dir) => items.filter((i) => i.product_id).map((i) =>
  env.DB.prepare(`UPDATE products SET stock=CASE WHEN stock IS NULL THEN NULL ELSE MAX(0,stock+?) END, sales_count=MAX(0,sales_count+?) WHERE id=?`)
    .bind(dir * i.qty, dir * -i.qty, i.product_id));
A['PUT /orders/:id/status'] = async ({ env, req, params }) => {
  const id = idParam(params.id);
  const { status } = await body(req);
  if (!ORDER_STATUS.includes(status)) bad('حالة غير صحيحة');
  const o = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(id).first();
  if (!o) bad('الطلب غير موجود', 404);
  const st = [env.DB.prepare('UPDATE orders SET status=? WHERE id=?').bind(status, id)];
  const wasC = o.status === 'cancelled', isC = status === 'cancelled';
  if (wasC !== isC) {
    const items = (await env.DB.prepare('SELECT product_id,qty FROM order_items WHERE order_id=?').bind(id).all()).results;
    st.push(...restockStmts(env, items, isC ? 1 : -1)); // الإلغاء يُعيد المخزون وإلغاء الإلغاء يخصمه
  }
  await env.DB.batch(st);
  return { ok: true };
};
A['DELETE /orders/:id'] = async ({ env, params }) => {
  const id = idParam(params.id);
  const o = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(id).first();
  if (!o) bad('الطلب غير موجود', 404);
  const st = [];
  if (o.status !== 'cancelled') {
    st.push(...restockStmts(env, (await env.DB.prepare('SELECT product_id,qty FROM order_items WHERE order_id=?').bind(id).all()).results, 1));
  }
  st.push(env.DB.prepare('DELETE FROM orders WHERE id=?').bind(id));
  await env.DB.batch(st);
  return { ok: true };
};

A['GET /customers'] = async ({ env, url }) => {
  const q = (url.searchParams.get('q') || '').trim();
  const like = '%' + toLatin(q).replace(/[%_\\]/g, '\\$&') + '%';
  const w = q ? "WHERE c.name LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\'" : '';
  const st = env.DB.prepare(`SELECT c.id,c.name,c.phone,c.created_at,
    COUNT(o.id) orders_n, COALESCE(SUM(CASE WHEN o.status!='cancelled' THEN o.total END),0) spent
    FROM customers c LEFT JOIN orders o ON o.customer_id=c.id ${w} GROUP BY c.id ORDER BY c.id DESC LIMIT 500`);
  return { customers: (await (q ? st.bind(like, like) : st).all()).results };
};

// الإعدادات والمحتوى
A['GET /settings'] = async ({ env }) => ({ settings: await getSettings(env) });
A['PUT /settings'] = async ({ env, req }) => {
  const b = await body(req);
  for (const k of ['hero_image_id', 'logo_image_id']) if (k in b && b[k] !== '' && b[k] != null) await checkImage(env, b[k]);
  await putSettings(env, b);
  await cleanImages(env);
  return { ok: true };
};
A['POST /upload'] = async ({ env, req }) => uploadImage(req, env);
A['POST /password'] = async ({ env, req, admin }) => { await changePassword(env, admin, await body(req)); return { ok: true }; };
A['POST /demo/clear'] = async ({ env }) => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM products WHERE is_demo=1'),
    env.DB.prepare('DELETE FROM banners WHERE is_demo=1'),
  ]);
  await cleanImages(env);
  return { ok: true };
};

function matchRoute(pattern, path) {
  const a = pattern.split('/'), b = path.split('/');
  if (a.length !== b.length) return null;
  const o = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] === ':') o[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return o;
}
async function adminRoute(req, env, url) {
  const p = url.pathname.slice('/api/admin'.length) || '/';
  const m = req.method;
  if (m !== 'GET' && req.headers.get('x-requested-with') !== 'fetch') bad('طلب غير صالح', 403);
  if (p === '/login' && m === 'POST') return login(req, env, url);
  const admin = await getAdmin(req, env);
  if (p === '/me' && m === 'GET') return admin ? J({ username: admin.username }) : J({ error: 'غير مصرح' }, 401);
  if (!admin) return J({ error: 'غير مصرح. سجّل الدخول أولًا' }, 401);
  if (p === '/logout' && m === 'POST') {
    const tok = (req.headers.get('cookie') || '').match(/zs=([a-f0-9]{64})/);
    if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(tok[1])).run();
    return J({ ok: true }, 200, { 'set-cookie': 'zs=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }
  for (const key of Object.keys(A)) {
    const [km, kp] = key.split(' ');
    if (km !== m) continue;
    const params = matchRoute(kp, p);
    if (params) return J(await A[key]({ req, env, url, params, admin }));
  }
  return J({ error: 'المسار غير موجود' }, 404);
}

/* ---------- المسارات العامة ---------- */
async function publicRoute(req, env, url) {
  const p = url.pathname, sp = url.searchParams;
  if (req.method === 'POST' && p === '/api/orders') return J(await createOrder(req, env), 201);
  if (req.method !== 'GET') return J({ error: 'الطريقة غير مسموحة' }, 405);

  if (p === '/api/bootstrap') {
    const [settings, cats, banners] = await Promise.all([
      getSettings(env),
      env.DB.prepare(`SELECT c.id,c.name,c.icon,c.image_id,(SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.active=1) n
        FROM categories c WHERE c.active=1 ORDER BY c.sort_order,c.id`).all(),
      env.DB.prepare('SELECT id,title,subtitle,btn_text,link,image_id FROM banners WHERE active=1 ORDER BY sort_order,id').all(),
    ]);
    return J({ settings, categories: cats.results, banners: banners.results });
  }
  if (p === '/api/home') {
    const mk = (extra) => listProducts(env, new URLSearchParams({ limit: '8', ...extra })).then((r) => r.products);
    const [popular, newest, offers, featured] = await Promise.all([
      mk({ sort: 'popular' }), mk({ sort: 'new' }), mk({ offer: '1', sort: 'popular' }), mk({ featured: '1', sort: 'popular' }),
    ]);
    return J({ popular, newest, offers, featured });
  }
  if (p === '/api/products') return J(await listProducts(env, sp));
  let m = matchRoute('/api/products/:id', p);
  if (m) return J(await getProduct(env, idParam(m.id)));
  if (p === '/api/cart') {
    const ids = (sp.get('ids') || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 60);
    if (!ids.length) return J({ products: [] });
    const rows = (await env.DB.prepare(`SELECT ${PCOLS} FROM products p LEFT JOIN categories c ON c.id=p.category_id
      WHERE p.active=1 AND p.id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results;
    return J({ products: await attachTiers(env, rows) });
  }
  if (p === '/api/orders/track') return J(await trackOrder(req, env, sp));
  return J({ error: 'المسار غير موجود' }, 404);
}

const STOREFRONT_CSS = "/* AL ZAHRAA WHOLESALE — نظام التصميم: بنفسجي عميق + وردي هادئ + ذهبي */\n:root{\n  --plum-9:#2e1744;--plum:#5d3380;--plum-2:#7b4ea3;--lilac:#efe7f8;--lilac-2:#f8f4fc;\n  --rose:#d9779b;--rose-2:#fbe9f0;--gold:#b98b2f;--gold-2:#e8c872;--gold-3:#f7ecc9;\n  --ink:#2a2233;--ink-2:#4c4358;--muted:#7a7085;--line:#ece5f2;--bg:#fffdfd;--white:#fff;\n  --ok:#14804f;--ok-bg:#e1f5ec;--warn:#9a6a00;--warn-bg:#fff2d6;--err:#d43f5e;--err-bg:#fde4ea;\n  --r:18px;--r-sm:12px;--sh-1:0 2px 10px rgba(93,51,128,.06);--sh:0 10px 34px rgba(93,51,128,.10);--sh2:0 18px 48px rgba(93,51,128,.18);\n  --ease:cubic-bezier(.2,.7,.2,1);\n}\n*{box-sizing:border-box;margin:0;padding:0}\nhtml{scroll-behavior:smooth;-webkit-text-size-adjust:100%}\nbody{font-family:'Cairo',Tahoma,Arial,sans-serif;background:var(--bg);color:var(--ink);line-height:1.75;font-size:15px;overflow-x:hidden;-webkit-font-smoothing:antialiased}\na{color:inherit;text-decoration:none}\nbutton,input,select,textarea{font:inherit;color:inherit}\nbutton{cursor:pointer;border:0;background:none}\nimg{max-width:100%;display:block}\nol,ul{list-style:none}\n:focus-visible{outline:3px solid rgba(123,78,163,.45);outline-offset:2px;border-radius:8px}\n.wrap{max-width:1260px;margin:0 auto;padding-inline:20px}\n.boot{padding:80px 20px;text-align:center;color:var(--muted)}\n.ic{flex:none;vertical-align:middle}\n.dim{opacity:.75}\n\n/* ===== topbar + header ===== */\n.topbar{background:var(--plum-9);color:#e7dcf3;font-size:12.5px}\n.topbar .wrap{display:flex;justify-content:space-between;gap:12px;padding-block:7px;flex-wrap:wrap}\n.topbar a,.tb-l span,.tb-r{display:inline-flex;gap:6px;align-items:center}\n.tb-l{display:flex;gap:18px;flex-wrap:wrap}\n.tb-r{color:var(--gold-2)}\n.hdr{position:sticky;top:0;z-index:50;background:rgba(255,255,255,.96);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}\n.hdr-in{display:flex;align-items:center;gap:18px;padding-block:12px}\n.logo{display:flex;align-items:center;gap:11px;flex:none}\n.logo img{height:48px;width:auto;border-radius:10px}\n.logo-mark{width:48px;height:48px;border-radius:15px;background:linear-gradient(135deg,var(--plum),var(--rose));color:var(--gold-2);display:grid;place-items:center;font-weight:800;font-size:26px;box-shadow:0 6px 16px rgba(93,51,128,.28)}\n.logo-t b{display:block;font-size:21px;font-weight:800;color:var(--plum);line-height:1.1}\n.logo-t small{display:block;font-size:10px;letter-spacing:.16em;color:var(--gold);font-weight:700}\n.search{position:relative;flex:1;display:flex;max-width:600px;margin-inline:auto;background:var(--lilac-2);border:1.5px solid var(--line);border-radius:999px;transition:.2s}\n.search:focus-within{border-color:var(--plum-2);box-shadow:0 0 0 4px rgba(123,78,163,.12);background:#fff}\n.search input{flex:1;border:0;background:none;padding:11px 20px;outline:0;min-width:0;border-radius:999px}\n.search>button{padding:0 20px;color:var(--plum)}\n.sug{position:absolute;top:calc(100% + 8px);inset-inline:0;background:#fff;border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--sh2);overflow:hidden;z-index:60}\n.sug a{display:flex;align-items:center;gap:12px;padding:9px 14px;border-bottom:1px solid var(--line)}\n.sug a:hover{background:var(--lilac-2)}\n.sug i{width:44px;height:44px;border-radius:10px;background:var(--lilac);display:grid;place-items:center;overflow:hidden;font-style:normal;font-size:22px;flex:none}\n.sug i img{width:100%;height:100%;object-fit:cover}\n.sug span{flex:1;font-weight:600;font-size:14px;line-height:1.4;min-width:0}\n.sug span small{display:block;color:var(--muted);font-weight:400;font-size:12px}\n.sug b{color:var(--plum);font-size:14px;white-space:nowrap}\n.sug a.all{justify-content:center;color:var(--plum-2);font-weight:700;border:0}\n.sug p{padding:16px;text-align:center;color:var(--muted)}\n.hacts{display:flex;gap:8px}\n.hbtn{position:relative;display:flex;align-items:center;gap:8px;height:46px;padding-inline:14px;border-radius:14px;background:var(--lilac-2);color:var(--plum);font-weight:700;font-size:13.5px;transition:.2s;line-height:1.2}\n.hbtn small{display:block;font-weight:600;color:var(--gold);font-size:11.5px}\n.hbtn:hover{background:var(--plum);color:#fff}.hbtn:hover small{color:var(--gold-2)}\n.cartbtn b{position:absolute;top:-6px;inset-inline-start:-6px;min-width:21px;height:21px;border-radius:11px;background:var(--rose);color:#fff;font-size:11px;display:grid;place-items:center;padding:0 5px;border:2px solid #fff}\n.icon-btn{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:var(--lilac-2);color:var(--plum)}\n.burger{display:none}\n.nav{border-top:1px solid var(--line);background:#fff}\n.nav .wrap{display:flex;gap:2px;align-items:stretch}\n.nav a{padding:12px 15px;font-weight:600;font-size:14px;white-space:nowrap;border-bottom:3px solid transparent;display:inline-flex;align-items:center;gap:4px;transition:.15s}\n.nav a:hover,.nav a.on{color:var(--plum);border-color:var(--gold)}\n.mega{position:relative}\n.mega-p{position:absolute;top:100%;inset-inline-start:0;width:min(760px,92vw);background:#fff;border:1px solid var(--line);border-radius:0 0 var(--r) var(--r);box-shadow:var(--sh2);padding:14px;display:none;grid-template-columns:repeat(3,1fr);gap:4px;z-index:55}\n.mega:hover .mega-p,.mega:focus-within .mega-p{display:grid}\n.mega-p a{border:0;border-radius:12px;padding:8px 10px;gap:10px;white-space:normal;font-weight:600;font-size:13.5px}\n.mega-p a:hover{background:var(--lilac-2)}\n.mega-p i{width:38px;height:38px;border-radius:11px;background:linear-gradient(135deg,var(--lilac),var(--rose-2));display:grid;place-items:center;font-style:normal;font-size:20px;flex:none;overflow:hidden}\n.mega-p i img{width:100%;height:100%;object-fit:cover}\n\n/* ===== buttons ===== */\n.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 24px;border-radius:999px;font-weight:700;transition:.22s var(--ease);white-space:nowrap}\n.btn-p{background:linear-gradient(135deg,var(--plum),var(--plum-2));color:#fff;box-shadow:0 8px 20px rgba(93,51,128,.26)}\n.btn-p:hover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(93,51,128,.34)}\n.btn-g{background:linear-gradient(135deg,var(--gold),var(--gold-2));color:#33250a;box-shadow:0 8px 22px rgba(185,139,47,.35)}\n.btn-g:hover{transform:translateY(-2px)}\n.btn-o{border:1.5px solid var(--plum);color:var(--plum);background:#fff}\n.btn-o:hover{background:var(--plum);color:#fff}\n.btn-w{background:#1fa855;color:#fff}.btn-w:hover{background:#188a45}\n.btn-sm{padding:8px 16px;font-size:13.5px}\n.btn-lg{padding:14px 30px;font-size:16px}\n.btn-block{width:100%}\n.btn[disabled]{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}\n\n/* ===== hero ===== */\n.hero{position:relative;overflow:hidden;background:radial-gradient(1100px 500px at 85% -10%,rgba(217,119,155,.55),transparent 60%),linear-gradient(120deg,#35194f 0%,#5d3380 55%,#8a4fa6 100%);color:#fff;isolation:isolate}\n.hero:after{content:\"\";position:absolute;inset:0;background:repeating-linear-gradient(115deg,rgba(255,255,255,.035) 0 2px,transparent 2px 26px);z-index:-1}\n.hero.has-img{background-size:cover;background-position:center}\n.hero.has-img:before{content:\"\";position:absolute;inset:0;background:linear-gradient(100deg,rgba(46,23,68,.94) 0%,rgba(46,23,68,.72) 52%,rgba(46,23,68,.2) 100%);z-index:-1}\n.hero .wrap{padding-block:74px 110px;display:grid;grid-template-columns:1.1fr .9fr;gap:30px;align-items:center}\n.eyebrow{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.22em;color:var(--gold-2);border:1px solid rgba(232,200,114,.45);padding:3px 14px;border-radius:999px;margin-bottom:16px;direction:ltr}\n.eyebrow.dk{color:var(--gold);border-color:rgba(185,139,47,.4);direction:rtl;letter-spacing:.05em;margin-bottom:10px}\n.hero h1{font-size:clamp(27px,4.3vw,48px);line-height:1.38;font-weight:800;margin-bottom:16px;text-wrap:balance}\n.hero p{font-size:clamp(14.5px,1.7vw,17.5px);opacity:.93;max-width:580px;margin-bottom:28px}\n.hero .cta{display:flex;gap:12px;flex-wrap:wrap}\n.hero .btn-o{background:rgba(255,255,255,.06);color:#fff;border-color:rgba(255,255,255,.65)}\n.hero .btn-o:hover{background:#fff;color:var(--plum)}\n.hero-art{position:relative;height:320px}\n.hero-art svg{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 20px 40px rgba(0,0,0,.25))}\n.trust{position:relative;z-index:3;margin-top:-62px;display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border:1px solid var(--line);border-radius:22px;box-shadow:var(--sh2);overflow:hidden}\n.trust>div{padding:20px 18px;display:grid;grid-template-columns:auto 1fr;column-gap:12px;align-items:center;border-inline-start:1px solid var(--line)}\n.trust>div:first-child{border:0}\n.trust i{grid-row:span 2;width:48px;height:48px;border-radius:15px;background:linear-gradient(135deg,var(--lilac),var(--rose-2));color:var(--plum);display:grid;place-items:center}\n.trust b{font-size:14.5px;line-height:1.4;align-self:end}\n.trust span{font-size:12.5px;color:var(--muted);line-height:1.4}\n\n/* ===== sections ===== */\n.sec{padding-block:50px}\n.sec.alt{background:linear-gradient(180deg,var(--lilac-2),#fff0f6 140%)}\n.sec-h{display:flex;align-items:end;justify-content:space-between;gap:14px;margin-bottom:24px}\n.sec-h h2{font-size:clamp(21px,2.7vw,29px);font-weight:800;color:var(--plum-9);position:relative;padding-inline-start:18px;line-height:1.4}\n.sec-h h2:before{content:\"\";position:absolute;inset-inline-start:0;top:7px;bottom:7px;width:5px;border-radius:4px;background:linear-gradient(var(--gold),var(--rose))}\n.sec-h p{color:var(--muted);font-size:13.5px;padding-inline-start:18px}\n.sec-h>a{color:var(--plum);font-weight:700;font-size:14px;display:inline-flex;gap:6px;align-items:center;padding:8px 16px;border-radius:999px;background:var(--lilac);white-space:nowrap;transition:.2s}\n.sec-h>a:hover{background:var(--plum);color:#fff}\n.banners{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px}\n.banner{position:relative;border-radius:var(--r);overflow:hidden;min-height:160px;padding:26px;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:4px;background:linear-gradient(120deg,var(--gold),#d99f3a);box-shadow:var(--sh);background-size:cover;background-position:center;transition:.3s var(--ease)}\n.banner:nth-child(2n){background-color:var(--rose);background-image:linear-gradient(120deg,#c45a86,#8f4fa5)}\n.banner:hover{transform:translateY(-4px);box-shadow:var(--sh2)}\n.banner.img:before{content:\"\";position:absolute;inset:0;background:linear-gradient(90deg,rgba(40,20,60,.78),rgba(40,20,60,.12))}\n.banner>*{position:relative}\n.banner h3{font-size:22px;font-weight:800;line-height:1.4}\n.banner p{font-size:14px;opacity:.95}\n.banner span{margin-top:8px;font-weight:700;font-size:14px;display:inline-flex;gap:6px;align-items:center}\n\n/* ===== categories ===== */\n.cats{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:16px}\n.cat{position:relative;border-radius:var(--r);overflow:hidden;aspect-ratio:1/1;background:linear-gradient(150deg,var(--lilac),var(--rose-2));border:1px solid var(--line);transition:.3s var(--ease);display:block}\n.cat:hover{transform:translateY(-6px);box-shadow:var(--sh2);border-color:var(--plum-2)}\n.cat-i{position:absolute;inset:0;display:grid;place-items:center;font-size:58px;padding-bottom:70px}\n.cat-i span{width:92px;height:92px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:var(--sh);font-size:46px;transition:.3s var(--ease)}\n.cat:hover .cat-i span{transform:scale(1.1) rotate(-4deg)}\n.cat-i img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:.5s var(--ease)}\n.cat:hover .cat-i img{transform:scale(1.08)}\n.cat-t{position:absolute;inset-inline:0;bottom:0;padding:12px 14px;text-align:center;background:linear-gradient(transparent,rgba(46,23,68,.9) 70%);color:#fff;padding-top:36px}\n.cat:not(.has) .cat-t{background:linear-gradient(135deg,var(--plum),var(--plum-2));padding-top:12px;min-height:72px;display:flex;flex-direction:column;justify-content:center}\n.cat-t b{display:block;font-size:14.5px;line-height:1.4}\n.cat-t small{opacity:.85;font-size:12px}\n\n/* ===== product card ===== */\n.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(228px,1fr));gap:20px}\n.pc{background:#fff;border:1px solid var(--line);border-radius:var(--r);overflow:hidden;display:flex;flex-direction:column;transition:.3s var(--ease);position:relative}\n.pc:hover{box-shadow:var(--sh2);transform:translateY(-5px);border-color:#ddd0ea}\n.pc-i{aspect-ratio:1/1;background:linear-gradient(135deg,var(--lilac-2),var(--rose-2));position:relative;overflow:hidden;display:block}\n.pc-i img{width:100%;height:100%;object-fit:cover;transition:.5s var(--ease)}\n.pc:hover .pc-i img{transform:scale(1.07)}\n.ph{width:100%;height:100%;display:grid;place-items:center;font-size:60px;background:linear-gradient(135deg,var(--lilac),var(--rose-2))}\n.tag{position:absolute;top:12px;inset-inline-start:12px;background:var(--rose);color:#fff;font-size:12px;font-weight:700;padding:2px 12px;border-radius:999px;z-index:1;box-shadow:0 4px 10px rgba(217,119,155,.4)}\n.tag.out{background:#6b6577;box-shadow:none}.tag.gold{background:linear-gradient(135deg,var(--gold),#d4a73e);box-shadow:0 4px 10px rgba(185,139,47,.35)}\n.pc-b{padding:15px;display:flex;flex-direction:column;gap:7px;flex:1}\n.pc-c{font-size:12px;color:var(--plum-2);font-weight:600}\n.pc-n{font-weight:700;line-height:1.55;font-size:14.5px;min-height:45px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}\n.pc-n:hover{color:var(--plum)}\n.price{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}\n.price small{flex-basis:100%;color:var(--muted);font-size:11.5px;line-height:1.2}\n.price b{font-size:20px;font-weight:800;color:var(--plum);line-height:1.2}\n.price s{color:var(--muted);font-size:13px}\n.pc-t{display:flex;gap:5px;align-items:center;font-size:12.5px;color:var(--ok);font-weight:700;background:var(--ok-bg);padding:4px 10px;border-radius:9px;line-height:1.4}\n.pc-m{display:flex;flex-wrap:wrap;gap:5px 10px;font-size:12px;color:var(--muted);align-items:center}\n.pc-m span{display:inline-flex;gap:4px;align-items:center}\n.pc-b .btn{margin-top:auto}\n.st{padding:1px 10px;border-radius:999px;font-weight:700;font-size:11.5px}\n.st-in{background:var(--ok-bg);color:var(--ok)}.st-low{background:var(--warn-bg);color:var(--warn)}.st-out{background:var(--err-bg);color:var(--err)}\n.sk .pc-i,.sk i{background:linear-gradient(90deg,#f1ebf7 25%,#fbf8fd 50%,#f1ebf7 75%);background-size:200% 100%;animation:sh 1.3s infinite}\n.sk i{display:block;height:14px;border-radius:8px;margin-bottom:8px}.sk i.s{width:55%}\n@keyframes sh{to{background-position:-200% 0}}\n.more{text-align:center;margin-top:28px}\n\n/* ===== filters / listing ===== */\n.filters{display:flex;gap:12px;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:16px;margin-bottom:20px;box-shadow:var(--sh-1)}\n.filters>*{flex:1 1 150px;min-width:0}\n.filters label{display:block;font-size:12px;color:var(--muted);margin-bottom:3px;font-weight:600}\n.fi{width:100%;padding:10px 14px;border:1.5px solid var(--line);border-radius:var(--r-sm);background:var(--lilac-2);outline:0;transition:.15s}\n.fi:focus{border-color:var(--plum-2);background:#fff;box-shadow:0 0 0 3px rgba(123,78,163,.12)}\n.crumbs{font-size:13px;color:var(--muted);margin-bottom:14px}\n.crumbs a:hover{color:var(--plum)}\n.page-t{font-size:clamp(23px,3vw,31px);font-weight:800;color:var(--plum-9);margin-bottom:6px}\n.chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:14px;scrollbar-width:none}\n.chips::-webkit-scrollbar{display:none}\n.chip{padding:7px 17px;border-radius:999px;background:#fff;border:1px solid var(--line);font-size:13.5px;font-weight:600;white-space:nowrap;transition:.15s}\n.chip.on,.chip:hover{background:var(--plum);color:#fff;border-color:var(--plum)}\n\n/* ===== product page ===== */\n.pd{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:36px;align-items:start}\n.pd-i{position:sticky;top:130px}\n.gal-m{position:relative;aspect-ratio:1/1;border-radius:22px;overflow:hidden;border:1px solid var(--line);background:linear-gradient(135deg,var(--lilac-2),var(--rose-2));box-shadow:var(--sh-1)}\n.gal-m img{width:100%;height:100%;object-fit:contain;background:#fff}\n.gal-t{display:flex;gap:10px;margin-top:12px;flex-wrap:wrap}\n.gal-t button{width:74px;height:74px;border-radius:14px;overflow:hidden;border:2px solid var(--line);padding:0;transition:.15s}\n.gal-t button.on,.gal-t button:hover{border-color:var(--plum)}\n.gal-t img{width:100%;height:100%;object-fit:cover}\n.pd h1{font-size:clamp(22px,2.8vw,29px);font-weight:800;line-height:1.5;color:var(--plum-9);margin-block:2px 6px}\n.meta-r{display:flex;gap:14px;align-items:center;flex-wrap:wrap;color:var(--muted);font-size:13px;margin-bottom:12px}\n.meta-r b{color:var(--ink)}\n.price.big small{font-size:12.5px}\n.price.big b{font-size:34px}\n.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0}\n.facts div{display:grid;grid-template-columns:auto 1fr;column-gap:10px;align-items:center;background:var(--lilac-2);border-radius:14px;padding:10px 12px}\n.facts i{grid-row:span 2;width:36px;height:36px;border-radius:11px;background:#fff;color:var(--plum);display:grid;place-items:center}\n.facts span{font-size:12px;color:var(--muted);line-height:1.3}.facts b{font-size:14px;line-height:1.3}\n.box{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:18px;margin:14px 0;box-shadow:var(--sh-1)}\n.box h4{font-size:15px;color:var(--plum);margin-bottom:10px;display:flex;gap:7px;align-items:center}\n.desc-b p{color:var(--ink-2);line-height:2}\n.buy{border-color:#dccdea;box-shadow:var(--sh)}\n.tiers{width:100%;border-collapse:collapse;font-size:14px}\n.tiers th{font-size:12px;color:var(--muted);font-weight:600;text-align:start;padding:4px 10px}\n.tiers td{padding:9px 10px;border-top:1px dashed var(--line);text-align:start}\n.tiers tr.on td{background:var(--gold-3);font-weight:800}\n.tiers tr.on td:first-child{border-radius:0 10px 10px 0}.tiers tr.on td:last-child{border-radius:10px 0 0 10px}\n.sv{color:var(--ok);font-weight:700}\n.opt{margin-bottom:12px}\n.opt label,.lbl{display:block;font-weight:700;font-size:13.5px;margin-bottom:6px}\n.qty{display:inline-flex;align-items:center;border:1.5px solid var(--line);border-radius:999px;overflow:hidden;background:#fff}\n.qty button{width:42px;height:44px;display:grid;place-items:center;color:var(--plum)}\n.qty button:hover{background:var(--lilac)}\n.qty input{width:74px;text-align:center;border:0;outline:0;font-weight:800;font-size:16px;background:none;-moz-appearance:textfield}\n.qty input::-webkit-outer-spin-button,.qty input::-webkit-inner-spin-button{-webkit-appearance:none}\n.qty.sm button{width:34px;height:36px}.qty.sm input{width:56px;font-size:14px}\n.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}\n.sum{display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:8px;background:var(--lilac-2);padding:12px 14px;border-radius:14px;margin:14px 0 8px}\n.sum small{display:block;color:var(--muted);font-size:11.5px;line-height:1.3}\n.sum b{font-size:16px;font-weight:800}.sum .tt b{font-size:22px;color:var(--plum)}\n.note{font-size:13px;color:var(--muted)}.note.warn{color:var(--err);font-weight:600}.note.ok{color:var(--ok);font-weight:700}\n.note:empty{display:none}\n.assure{display:grid;gap:7px;margin-top:6px;font-size:13px;color:var(--ink-2)}\n.assure li{display:flex;gap:8px;align-items:center}.assure .ic{color:var(--ok)}\n.buybar{display:none}\n\n/* ===== cart / checkout ===== */\n.steps{display:flex;justify-content:center;gap:0;margin:0 auto 26px;max-width:620px}\n.steps li{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;position:relative;color:var(--muted);font-size:13px;font-weight:600;text-align:center}\n.steps li:not(:last-child):after{content:\"\";position:absolute;top:17px;inset-inline-start:calc(50% + 22px);inset-inline-end:calc(-50% + 22px);height:2px;background:var(--line)}\n.steps li.dn:not(:last-child):after{background:var(--plum-2)}\n.steps i{width:34px;height:34px;border-radius:50%;background:#fff;border:2px solid var(--line);display:grid;place-items:center;font-style:normal;font-weight:800;position:relative;z-index:1}\n.steps li.on{color:var(--plum)}.steps li.on i{background:var(--plum);border-color:var(--plum);color:#fff;box-shadow:0 0 0 5px rgba(93,51,128,.15)}\n.steps li.dn{color:var(--plum-2)}.steps li.dn i{background:var(--plum-2);border-color:var(--plum-2);color:#fff}\n.cart-l{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:26px;align-items:start}\n.line{display:grid;grid-template-columns:86px minmax(0,1fr) auto;gap:16px;background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:14px;margin-bottom:12px;align-items:center;box-shadow:var(--sh-1)}\n.line .th{width:86px;height:86px;border-radius:14px;overflow:hidden;background:var(--lilac-2)}\n.line .th img{width:100%;height:100%;object-fit:cover}.line .th .ph{font-size:32px}\n.line h4{font-size:14.5px;line-height:1.5}\n.line .meta{font-size:12.5px;color:var(--muted)}\n.line .qty{margin-top:8px}\n.line .end{text-align:end}.line .end b{display:block;color:var(--plum);font-size:18px}\n.rm{color:var(--err);font-size:13px;display:inline-flex;gap:4px;align-items:center;margin-top:6px}\n.card{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:20px;box-shadow:var(--sh)}\n.card.sticky{position:sticky;top:130px}\n.card h3{color:var(--plum-9);margin-bottom:12px;font-size:18px}\n.kv{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed var(--line);gap:10px}\n.kv.ok{color:var(--ok);font-weight:700}\n.kv.t{border:0;font-size:19px;font-weight:800;color:var(--plum);padding-top:12px}\n.form{display:grid;grid-template-columns:1fr 1fr;gap:14px}\n.form .f{display:flex;flex-direction:column;gap:5px}.form .f.w{grid-column:1/-1}\n.form label{font-size:13px;font-weight:700}.form .fi{background:#fff}\n.empty{text-align:center;padding:64px 20px;color:var(--muted)}\n.empty .big{font-size:60px}.empty h3{color:var(--plum);margin:8px 0}\n.done{text-align:center;max-width:580px;margin:20px auto}\n.done .ok{width:88px;height:88px;margin:0 auto 14px;border-radius:50%;background:var(--ok);color:#fff;display:grid;place-items:center;box-shadow:0 12px 32px rgba(20,128,79,.35)}\n.done .no{display:inline-block;background:var(--lilac);color:var(--plum);font-size:27px;font-weight:800;padding:6px 28px;border-radius:14px;margin:10px 0;letter-spacing:.04em;direction:ltr}\n.status{display:inline-block;padding:3px 14px;border-radius:999px;font-size:13px;font-weight:700;background:var(--lilac);color:var(--plum)}\n.st-new{background:#e8f0ff;color:#2459c9}.st-processing{background:#fff2d6;color:#9a6a00}.st-shipped{background:#e7e2ff;color:#5a43c7}.st-completed{background:#dcf5e9;color:#16764f}.st-cancelled{background:#fde4ea;color:#c0304f}\n\n/* ===== about / features / contact ===== */\n.about{display:grid;grid-template-columns:1.1fr .9fr;gap:36px;align-items:center}\n.about p{color:var(--ink-2);font-size:15.5px;line-height:2.05}\n.about-art{border-radius:26px;background:linear-gradient(135deg,var(--plum-9),var(--plum) 55%,var(--rose));aspect-ratio:1.35;display:grid;place-items:center;box-shadow:var(--sh2);position:relative;overflow:hidden}\n.about-art span{font-size:96px;font-weight:800;color:var(--gold-2);line-height:1}\n.about-art:before{content:\"\";position:absolute;width:260px;height:260px;border-radius:50%;border:2px dashed rgba(232,200,114,.4);animation:spin 40s linear infinite}\n.about-art:after{content:\"AL ZAHRAA\";position:absolute;bottom:16px;font-size:13px;letter-spacing:.45em;color:#fff;opacity:.8}\n@keyframes spin{to{transform:rotate(360deg)}}\n.feats{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}\n.feat{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px;transition:.3s var(--ease)}\n.feat:hover{border-color:var(--gold);box-shadow:var(--sh);transform:translateY(-3px)}\n.feat i{font-style:normal;font-size:28px;width:58px;height:58px;border-radius:17px;background:linear-gradient(135deg,var(--lilac),var(--gold-3));display:grid;place-items:center;margin-bottom:12px}\n.feat h4{color:var(--plum-9);margin-bottom:4px}.feat p{font-size:13.5px;color:var(--muted)}\n.contact{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}\n.cn{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:20px;display:flex;gap:14px;align-items:center;transition:.25s var(--ease)}\na.cn:hover{box-shadow:var(--sh);transform:translateY(-3px);border-color:var(--plum-2)}\n.cn .ci{width:52px;height:52px;border-radius:16px;background:linear-gradient(135deg,var(--plum),var(--plum-2));color:#fff;display:grid;place-items:center;flex:none}\n.cn.wa .ci{background:#1fa855}\n.cn small{display:block;color:var(--muted)}.cn b{unicode-bidi:plaintext}\n.howto{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin-top:22px;counter-reset:s}\n.howto div{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:16px;font-weight:600;font-size:14px;counter-increment:s;line-height:1.6}\n.howto div:before{content:counter(s);display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,var(--gold),var(--gold-2));color:#33250a;margin-bottom:8px;font-size:14px;font-weight:800}\n\n/* ===== footer ===== */\n.ftr{background:var(--plum-9);color:#d9cde6;margin-top:30px;position:relative}\n.ftr:before{content:\"\";position:absolute;top:0;inset-inline:0;height:4px;background:linear-gradient(90deg,var(--gold),var(--rose),var(--plum-2))}\n.ftr-g{display:grid;grid-template-columns:1.5fr 1fr 1.1fr 1.2fr;gap:32px;padding-block:48px 34px}\n.ftr .logo{color:#fff;margin-bottom:12px}.ftr .logo-t b{color:#fff}\n.ftr h4{color:var(--gold-2);margin-bottom:12px;font-size:15.5px}\n.ftr a{display:block;padding:3px 0;color:#d9cde6;transition:.15s}.ftr a:hover{color:var(--gold-2);padding-inline-start:4px}\n.ftr p{font-size:14px;margin-bottom:6px}\n.ftr p a{display:inline}\n.ftr-soc{display:flex;gap:10px;margin-top:14px}\n.ftr-soc a{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.09);display:grid;place-items:center;padding:0}\n.ftr-soc a:hover{background:var(--gold);color:#33250a;padding:0}\n.cp{border-top:1px solid rgba(255,255,255,.1);font-size:13px;color:#a798b8}\n.cp .wrap{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-block:16px}\n.cp a{display:inline;color:var(--gold-2)}\n\n/* ===== floating ===== */\n.fab{position:fixed;inset-inline-start:18px;bottom:18px;z-index:60;display:flex;flex-direction:column;gap:10px}\n.fab a{width:54px;height:54px;border-radius:50%;display:grid;place-items:center;color:#fff;box-shadow:0 10px 26px rgba(0,0,0,.28);transition:.2s}\n.fab a:hover{transform:scale(1.08)}\n.fab .w{background:#1fa855}.fab .c{background:var(--plum)}\n#toasts{position:fixed;top:14px;inset-inline:0;z-index:100;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;padding-inline:14px}\n.toast{background:var(--ink);color:#fff;padding:12px 24px;border-radius:14px;box-shadow:var(--sh2);font-weight:600;animation:tin .3s var(--ease);max-width:520px}\n.toast.ok{background:var(--ok)}.toast.err{background:var(--err)}\n@keyframes tin{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:none}}\n.fade{animation:fin .4s var(--ease)}\n@keyframes fin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n\n/* ===== responsive ===== */\n@media(max-width:1000px){\n  .hero .wrap{grid-template-columns:1fr;padding-block:48px 96px}\n  .hero-art{display:none}\n  .trust{grid-template-columns:repeat(2,1fr)}\n  .trust>div:nth-child(3){border-inline-start:0}\n  .trust>div:nth-child(n+3){border-top:1px solid var(--line)}\n  .pd,.about,.cart-l{grid-template-columns:1fr}\n  .pd-i,.card.sticky{position:static}\n  .ftr-g{grid-template-columns:1fr 1fr}\n  .hbtn span{display:none}.hbtn{width:46px;justify-content:center;padding:0}\n}\n@media(max-width:700px){\n  .wrap{padding-inline:14px}\n  .topbar .tb-r{display:none}\n  .hdr-in{flex-wrap:wrap;gap:10px}\n  .burger{display:grid}\n  .logo-t small{display:none}.logo img,.logo-mark{height:42px;width:42px}.logo img{width:auto}\n  .hacts{margin-inline-start:auto}\n  .search{order:5;flex:1 1 100%;max-width:none}\n  .nav{display:none;max-height:70vh;overflow:auto}.nav.open{display:block}\n  .nav .wrap{flex-direction:column;padding-block:6px}\n  .nav a{border-bottom:1px solid var(--line);padding:12px 4px}\n  .mega-p{position:static;display:grid;width:auto;box-shadow:none;border:0;padding:0 0 6px;grid-template-columns:1fr 1fr}\n  .mega-p a{border:0;padding:7px 6px;font-size:13px}\n  .hero .wrap{padding-block:36px 84px}\n  .trust{grid-template-columns:1fr 1fr;margin-top:-52px}\n  .trust>div{padding:14px 12px;grid-template-columns:1fr;row-gap:6px;text-align:start}\n  .trust i{grid-row:auto;width:40px;height:40px}\n  .trust b{font-size:13px}.trust span{font-size:11.5px}\n  .grid{grid-template-columns:repeat(2,1fr);gap:12px}\n  .cats{grid-template-columns:repeat(2,1fr);gap:12px}\n  .cat-i span{width:64px;height:64px;font-size:32px}\n  .cat-i{padding-bottom:66px}\n  .cat-t b{font-size:13px}\n  .pc-b{padding:11px;gap:6px}.pc-n{font-size:13.5px;min-height:42px}.price b{font-size:17px}\n  .pc-t{font-size:11.5px;padding:3px 8px}.pc-m{font-size:11px}\n  .pc-b .btn{padding:9px 8px;font-size:12.5px}\n  .form{grid-template-columns:1fr}\n  .line{grid-template-columns:70px minmax(0,1fr)}\n  .line .th{width:70px;height:70px}\n  .line .end{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;text-align:start}\n  .steps{font-size:11.5px}\n  .ftr-g{grid-template-columns:1fr;gap:24px}\n  .sec{padding-block:36px}\n  .sec-h{flex-wrap:wrap}\n  .sum{grid-template-columns:1fr 1fr}.sum .tt{grid-column:1/-1}\n  .fab{inset-inline-start:10px;bottom:12px;gap:8px}.fab a{width:44px;height:44px}.fab a svg{width:21px;height:21px}\n  body{padding-bottom:64px}\n  [data-page=product] .buybar{display:flex}\n  [data-page=product] .fab{display:none}\n  [data-page=product]{padding-bottom:84px}\n  .buybar{position:fixed;inset-inline:0;bottom:0;z-index:55;background:#fff;border-top:1px solid var(--line);box-shadow:0 -8px 24px rgba(93,51,128,.12);padding:10px 14px;align-items:center;justify-content:space-between;gap:12px}\n  .buybar small{display:block;color:var(--muted);font-size:11.5px;line-height:1.2}.buybar b{font-size:19px;color:var(--plum);line-height:1.2}\n  .buybar .btn{flex:1;max-width:220px}\n}\n@media print{.hdr,.topbar,.ftr,.fab,.buybar{display:none}}\n\n/* AL ZAHRAA refreshed rose storefront */\n:root{--plum-9:#5b0738;--plum:#a20c59;--plum-2:#d01879;--lilac:#fff0f6;--lilac-2:#fff7fa;--rose:#ed5b9e;--rose-2:#ffe4ef;--gold:#b77b32;--gold-2:#f0c77a;--gold-3:#fff0d4;--ink:#321b29;--ink-2:#654456;--muted:#927887;--line:#f2dce7;--bg:#fff9fc;--sh-1:0 3px 12px rgba(162,12,89,.07);--sh:0 10px 30px rgba(162,12,89,.10);--sh2:0 18px 45px rgba(162,12,89,.16)}body{background:linear-gradient(180deg,#fff7fb 0%,#fff 44%,#fff8fb 100%)}.hdr{background:linear-gradient(110deg,#78083f,#b50d68 58%,#e34c91);color:#fff;border:0;box-shadow:0 5px 20px rgba(91,7,56,.18)}.logo-t b,.logo-t small{color:#fff}.logo-mark{background:linear-gradient(135deg,#f8d8e8,#fff);color:#a20c59}.hdr .search{background:#fff;border-color:#f6d5e4}.hdr .search>button,.hdr .icon-btn{color:#a20c59}.hdr .hbtn{background:rgba(255,255,255,.15);color:#fff}.hdr .hbtn small{color:#ffe0a5}.nav{background:#fff8fb;border-color:#f5dce8}.nav a:hover,.nav a.on{color:#bd126b;border-color:#e5b65f}.hero{background:radial-gradient(ellipse at 15% 20%,rgba(255,255,255,.65),transparent 34%),radial-gradient(ellipse at 90% 10%,#ffd4e6,transparent 40%),linear-gradient(120deg,#fff0f6,#f8c3dc 52%,#e95c9b);color:#70083f}.hero:after{background:radial-gradient(circle at 80% 70%,rgba(255,255,255,.48) 0 2px,transparent 3px);background-size:32px 32px}.hero.has-img:before{background:linear-gradient(90deg,rgba(91,7,56,.72),rgba(91,7,56,.12))}.hero .eyebrow{color:#a20c59;border-color:#e9b7ce}.hero .btn-g,.btn-p{background:linear-gradient(135deg,#a20c59,#e51a82);color:#fff;box-shadow:0 8px 20px rgba(162,12,89,.22)}.hero .btn-o{color:#9d0b58;border-color:#b90d68;background:rgba(255,255,255,.65)}.trust{border-color:#f2d5e3}.trust i,.cat-i{background:linear-gradient(135deg,#ffe6f0,#fff7fb);color:#b20d65}.btn-o{border-color:#c51a70;color:#a20c59}.sec-h h2,.page-t{color:#850b4b}.cat{background:linear-gradient(150deg,#fff,#fff4f8);box-shadow:0 5px 16px rgba(162,12,89,.06)}.cat:hover{border-color:#e6a7c5;box-shadow:0 12px 28px rgba(162,12,89,.13)}.pc{border-radius:19px;overflow:hidden;box-shadow:0 5px 18px rgba(162,12,89,.07)}.pc .btn{background:linear-gradient(135deg,#a20c59,#e51a82);color:#fff}.pc-n,.price b{color:#9b0b56}.chip.on,.chip:hover{background:#a20c59;border-color:#a20c59;color:#fff}.ftr{background:linear-gradient(135deg,#5b0738,#850b4b 60%,#a20c59)}.fab .c{background:#a20c59}\n@media(max-width:700px){body{padding-bottom:84px}.topbar{display:none}.hdr{position:relative}.hdr-in{padding-block:10px}.hdr .logo-t b{font-size:19px}.hdr .logo-mark{background:#fff;color:#a20c59}.hero .wrap{padding-block:30px 78px}.hero h1{font-size:29px}.hero p{font-size:14px}.hero .cta{gap:8px}.hero .btn{padding:11px 16px;font-size:13px}.trust{margin-top:-42px}.mobile-dock{position:fixed;z-index:80;inset-inline:0;bottom:0;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;background:rgba(255,255,255,.97);backdrop-filter:blur(16px);border-top:1px solid #f0d4e2;box-shadow:0 -7px 25px rgba(91,7,56,.10);padding:7px 5px calc(7px + env(safe-area-inset-bottom))}.mobile-dock a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;color:#8c7180;font-size:11px;line-height:1.35;min-height:48px}.mobile-dock a>span{font-size:23px;line-height:1.2;position:relative}.mobile-dock a small{font-size:10px;font-weight:700}.mobile-dock a.on{color:#b20d65}.dock-cart b{position:absolute;top:-3px;inset-inline-start:-8px;background:#e51a82;color:#fff;border-radius:12px;min-width:16px;height:16px;padding:0 4px;font-size:10px;display:grid;place-items:center}.fab{bottom:94px}[data-page=product] .mobile-dock{display:none}[data-page=product]{padding-bottom:90px}}\n@media(min-width:701px){.mobile-dock{display:none}}\n\n/* AL ZAHRAA brand identity and focused home page */\n.logo-art{display:flex;align-items:center;justify-content:center;width:132px;max-width:100%;line-height:0}\n.logo-art svg{display:block;width:100%;height:auto;max-height:88px}\n.hdr .logo-art{width:118px}\n.ftr .logo-art{width:150px}\n.brand-hero{position:relative;overflow:hidden;isolation:isolate;min-height:270px;display:grid;place-items:center;padding:26px 18px;background:radial-gradient(ellipse at 50% 0%,#fff 0%,#fff2f7 36%,transparent 70%),linear-gradient(135deg,#ffe9f1 0%,#f7c7d9 48%,#fff1f6 100%);border-bottom:1px solid #f1d6e2}\n.brand-hero:before,.brand-hero:after{content:none!important;display:none!important}\n.brand-hero-inner{width:min(420px,82vw);padding:12px 20px;background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.8);border-radius:28px;box-shadow:0 12px 38px rgba(150,20,55,.08);backdrop-filter:blur(3px)}\n.brand-hero-inner .logo-art{width:100%;max-width:360px;margin:auto}\n.brand-hero-inner .logo-art svg{max-height:none}\n.category-only{padding-top:28px}\n.category-only .sec-h{margin-bottom:18px}\n@media(max-width:700px){\n .hdr-in{min-height:72px}\n .hdr .logo-art{width:100px}\n .brand-hero{min-height:225px;padding:20px 14px}\n .brand-hero-inner{width:min(350px,88vw);padding:10px 14px;border-radius:22px}\n .category-only{padding-top:22px}\n .category-only .cats{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}\n .category-only .cat{aspect-ratio:1/1.08}\n}\n";
const STOREFRONT_JS = "/* AL ZAHRAA WHOLESALE — واجهة المتجر (SPA بسيطة بدون مكتبات) */\n(() => {\n'use strict';\n\nconst $ = (s, r = document) => r.querySelector(s);\nconst esc = (s) => String(s ?? '').replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\nconst nf = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });\nconst num = (n) => nf.format(n);\nconst money = (n) => nf.format(n) + ' ج.م';\nconst plain = (n) => String(Math.round(n * 100) / 100);\nconst R2 = (n) => Math.round(n * 100) / 100;\nconst toLatin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);\n\nconst GOV = ['القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'البحر الأحمر', 'البحيرة', 'الفيوم', 'الغربية', 'الإسماعيلية', 'المنوفية', 'المنيا', 'القليوبية', 'الوادي الجديد', 'الشرقية', 'السويس', 'أسوان', 'أسيوط', 'بني سويف', 'بورسعيد', 'دمياط', 'جنوب سيناء', 'كفر الشيخ', 'مطروح', 'الأقصر', 'قنا', 'شمال سيناء', 'سوهاج'];\nconst ST = { new: 'جديد', processing: 'قيد التجهيز', shipped: 'تم الشحن', completed: 'مكتمل', cancelled: 'ملغي' };\n\nconst I = {\n  search: '<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"m21 21-4.3-4.3\"/>',\n  cart: '<path d=\"M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z\"/><path d=\"M3 6h18\"/><path d=\"M16 10a4 4 0 0 1-8 0\"/>',\n  user: '<path d=\"M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\"/>',\n  menu: '<path d=\"M3 6h18M3 12h18M3 18h18\"/>',\n  trash: '<path d=\"M3 6h18\"/><path d=\"M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6\"/><path d=\"M10 11v6M14 11v6\"/><path d=\"M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2\"/>',\n  plus: '<path d=\"M12 5v14M5 12h14\"/>', minus: '<path d=\"M5 12h14\"/>',\n  phone: '<path d=\"M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z\"/>',\n  wa: '<path d=\"M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.6-5.4A8.4 8.4 0 1 1 21 11.5z\"/><path d=\"M9 9.5c.3 2 2.5 4.2 5 5l1.2-1.3-1.8-.9-.8.6c-.8-.4-1.5-1.1-1.9-1.9l.6-.8-.9-1.8z\"/>',\n  check: '<path d=\"M20 6 9 17l-5-5\"/>', mail: '<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/>',\n  pin: '<path d=\"M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/>',\n  clock: '<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>',\n  truck: '<path d=\"M1 3h15v13H1zM16 8h4l3 3v5h-7z\"/><circle cx=\"5.5\" cy=\"18.5\" r=\"2.5\"/><circle cx=\"18.5\" cy=\"18.5\" r=\"2.5\"/>',\n  chev: '<path d=\"m6 9 6 6 6-6\"/>', arrow: '<path d=\"M19 12H5M12 19l-7-7 7-7\"/>',\n  tag: '<path d=\"M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z\"/><circle cx=\"7\" cy=\"7\" r=\"1.5\"/>',\n  box: '<path d=\"M21 8 12 3 3 8v8l9 5 9-5z\"/><path d=\"m3 8 9 5 9-5M12 13v8\"/>',\n  pack: '<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 9h18M9 21V9\"/>',\n  trend: '<path d=\"m22 7-8.5 8.5-5-5L2 17\"/><path d=\"M16 7h6v6\"/>',\n};\nconst ic = (n, s = 20) => `<svg class=\"ic\" width=\"${s}\" height=\"${s}\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">${I[n]}</svg>`;\n\n/* ---------- الحالة ---------- */\nlet S = {}, CATS = [], BANNERS = [];\nconst PR = {}; // منتجات شوهدت (للإضافة السريعة)\nlet cart = [];\ntry { cart = JSON.parse(localStorage.getItem('zh_cart') || '[]'); if (!Array.isArray(cart)) cart = []; } catch { cart = []; }\nconst saveCart = () => { try { localStorage.setItem('zh_cart', JSON.stringify(cart)); } catch { /* ignore */ } updBadge(); };\nconst lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };\nconst lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };\n\nasync function api(path, opt) {\n  let r;\n  try { r = await fetch(path, opt); } catch { throw new Error('تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى'); }\n  const d = await r.json().catch(() => ({}));\n  if (!r.ok) throw new Error(d.error || 'حدث خطأ، حاول مرة أخرى');\n  return d;\n}\nfunction toast(msg, type = '') {\n  const el = document.createElement('div');\n  el.className = 'toast ' + type; el.textContent = msg;\n  $('#toasts').appendChild(el);\n  setTimeout(() => el.remove(), 3600);\n}\n\n/* ---------- حساب الأسعار (نفس منطق السيرفر) ---------- */\nconst basePrice = (p) => (p.sale_price != null ? p.sale_price : p.price);\nfunction unit(p, qty) {\n  let u = basePrice(p);\n  for (const t of p.tiers || []) if (qty >= t.min_qty && t.price < u) u = t.price;\n  return u;\n}\nconst catIcon = (id) => (CATS.find((c) => c.id === id) || {}).icon || '🧴';\nconst catName = (id) => (CATS.find((c) => c.id === id) || {}).name || '';\nconst imgOf = (p) => (p.image_id ? `<img loading=\"lazy\" src=\"/img/${p.image_id}\" alt=\"${esc(p.name)}\">` : `<div class=\"ph\">${catIcon(p.category_id)}</div>`);\nconst optKey = (pid, opts) => pid + '|' + JSON.stringify(Object.keys(opts || {}).sort().map((k) => [k, opts[k]]));\n\n/* ---------- السلة ---------- */\nconst cartCount = () => cart.length;\nfunction updBadge() {\n  const b = $('#cbadge'); if (b) { b.textContent = num(cartCount()); b.style.display = cartCount() ? '' : 'none'; }\n  const d = $('#dockCartCount'); if (d) { d.textContent = num(cartCount()); d.style.display = cartCount() ? '' : 'none'; }\n  const t = $('#ctot'); if (t) t.textContent = cartCount() ? money(cartTotal()) : '';\n}\nfunction addToCart(p, qty, opts = {}) {\n  qty = parseInt(toLatin(qty), 10);\n  if (!p.available) return toast('هذا المنتج غير متوفر حاليًا', 'err');\n  if (!Number.isInteger(qty) || qty < p.min_qty) return toast(`الحد الأدنى لطلب هذا المنتج ${num(p.min_qty)} قطعة`, 'err');\n  for (const g of p.options || []) if (!opts[g.name]) return toast(`اختر ${g.name} أولًا`, 'err');\n  const key = optKey(p.id, opts);\n  const ex = cart.find((c) => optKey(c.pid, c.opts) === key);\n  const inCart = cart.filter((c) => c.pid === p.id).reduce((s, c) => s + c.qty, 0);\n  if (p.stock != null && inCart + qty > p.stock) return toast(`المتاح من هذا المنتج ${num(p.stock)} فقط`, 'err');\n  if (ex) { ex.qty += qty; ex.p = p; } else cart.push({ pid: p.id, qty, opts, p });\n  saveCart();\n  toast('تمت الإضافة إلى السلة ✓', 'ok');\n}\n\n/* ---------- الهيكل ---------- */\nconst ZAHRAA_LOGO_SVG = \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"0 0 931 663\\\" role=\\\"img\\\" aria-label=\\\"الزهراء للوازم الصيدليات ومستحضرات التجميل\\\"><path fill=\\\"#d52e20\\\" fill-rule=\\\"evenodd\\\" d=\\\"M322,462 L318,469 L317,477 L312,486 L307,508 L308,523 L312,527 L316,528 L324,527 L328,523 L334,512 L335,506 L334,504 L330,510 L327,512 L322,512 L316,505 L316,478 L320,471Z M185,389 L176,413 L172,430 L172,444 L179,451 L189,450 L195,444 L200,430 L199,427 L192,435 L187,435 L181,430 L180,407Z M193,215 L185,212 L174,214 L161,222 L147,236 L137,253 L127,280 L128,291 L138,299 L140,303 L121,322 L114,332 L106,349 L105,357 L109,355 L113,349 L128,334 L144,322 L171,307 L203,293 L210,286 L217,268 L217,262 L213,262 L191,272 L167,273 L159,272 L149,268 L142,261 L145,256 L154,249 L166,244 L175,244 L185,249 L196,228 L196,219Z M393,221 L390,212 L386,208 L376,208 L368,217 L360,232 L357,241 L356,253 L353,257 L351,256 L346,244 L337,233 L314,215 L306,211 L304,211 L301,214 L295,229 L298,236 L311,245 L313,245 L318,240 L321,240 L325,243 L342,265 L346,281 L348,282 L350,281 L357,265 L361,251 L362,234 L365,227 L371,222 L378,222 L381,224 L385,234 L387,235 L392,228Z M596,206 L590,213 L579,238 L579,244 L589,255 L609,271 L612,275 L616,275 L632,240 L631,236 L619,224 L608,216 L598,206Z M611,97 L608,100 L608,107 L614,117 L614,122 L612,124 L608,124 L602,120 L596,99 L593,96 L591,98 L590,103 L594,118 L594,127 L589,130 L578,130 L571,124 L570,104 L568,106 L566,116 L566,129 L568,134 L573,139 L584,139 L592,133 L594,128 L598,129 L603,133 L608,133 L612,131 L618,120 L618,109Z M497,91 L489,112 L484,132 L484,146 L486,150 L492,154 L497,154 L504,150 L511,137 L511,131 L502,138 L498,137 L493,132 L492,112Z M446,89 L438,88 L431,90 L398,104 L392,112 L392,115 L388,122 L387,131 L393,130 L421,118 L425,118 L426,121 L403,140 L373,155 L383,155 L392,153 L415,143 L423,137 L431,129 L441,111 L446,96Z M249,52 L245,55 L234,77 L232,89 L240,145 L246,219 L256,294 L257,355 L253,380 L254,384 L265,366 L270,350 L274,324 L275,282 L273,251 L266,199 L259,121 L261,119 L263,119 L267,124 L270,125 L271,117 L260,86 L254,61Z M850,291 L843,270 L833,248 L804,204 L777,172 L703,94 L685,70 L677,50 L677,30 L672,37 L664,55 L659,75 L659,86 L665,105 L666,116 L672,138 L682,189 L684,193 L696,254 L698,258 L708,313 L710,336 L703,344 L682,355 L671,359 L653,363 L630,362 L615,356 L610,351 L604,341 L597,323 L593,320 L588,327 L582,344 L580,357 L595,390 L601,410 L603,422 L602,430 L595,438 L575,450 L524,474 L496,485 L463,493 L424,494 L411,491 L390,480 L379,468 L371,452 L367,434 L368,409 L372,394 L376,389 L392,385 L410,377 L452,378 L468,376 L495,370 L513,364 L535,352 L548,339 L561,318 L569,297 L571,284 L570,271 L565,261 L556,252 L537,245 L486,244 L460,239 L448,233 L443,227 L442,221 L440,220 L435,229 L429,252 L408,269 L395,285 L381,320 L378,333 L377,355 L363,356 L353,354 L337,346 L332,340 L321,315 L319,313 L316,314 L309,330 L304,347 L306,355 L318,381 L326,409 L326,422 L324,426 L317,432 L302,441 L263,460 L211,480 L191,485 L174,487 L156,487 L141,485 L127,480 L113,471 L104,461 L98,451 L93,437 L91,426 L91,404 L98,379 L97,372 L85,402 L77,438 L77,468 L79,478 L84,492 L92,505 L102,515 L119,524 L144,528 L167,527 L208,518 L270,493 L302,473 L315,462 L329,444 L335,430 L339,410 L340,392 L342,390 L365,391 L367,393 L362,406 L355,437 L354,475 L356,487 L363,505 L369,514 L383,526 L391,530 L410,535 L447,535 L465,531 L500,520 L547,500 L581,478 L596,463 L608,442 L613,422 L614,410 L617,404 L647,403 L671,396 L686,388 L698,379 L711,365 L717,355 L721,345 L723,332 L723,296 L714,231 L697,152 L699,150 L752,205 L784,242 L796,258 L815,288 L828,317 L836,346 L838,376 L831,404 L831,409 L835,406 L844,387 L850,367 L854,345 L854,313Z M444,287 L454,296 L460,306 L463,315 L463,319 L460,322 L447,330 L424,340 L419,340 L408,335 L395,324 L391,317 L391,311 L416,289 L426,285 L439,285Z M466,339 L466,335 L473,318 L476,305 L477,280 L518,280 L535,283 L545,288 L553,296 L557,303 L555,310 L543,320 L517,332 L495,338 L475,341 L468,341Z\\\"/><path fill=\\\"#32227d\\\" fill-rule=\\\"evenodd\\\" d=\\\"M732,594 L729,592 L714,593 L710,591 L707,587 L703,587 L700,583 L695,581 L691,577 L682,575 L680,572 L673,576 L670,576 L669,571 L676,568 L673,565 L669,565 L665,569 L655,569 L649,572 L648,574 L647,573 L643,575 L609,574 L604,572 L568,573 L564,571 L560,574 L548,574 L545,572 L545,570 L540,574 L536,572 L532,574 L524,571 L522,573 L508,573 L496,569 L479,569 L469,573 L446,573 L438,574 L435,576 L427,576 L423,574 L416,581 L408,580 L402,574 L393,576 L381,575 L378,577 L368,575 L366,577 L364,576 L361,578 L355,577 L353,575 L338,574 L334,576 L316,578 L304,573 L300,573 L289,578 L288,577 L274,581 L268,577 L269,574 L267,572 L260,573 L258,571 L253,571 L249,569 L244,572 L237,571 L231,574 L222,574 L222,576 L217,580 L213,581 L209,585 L203,586 L200,590 L191,591 L189,594 L180,594 L182,596 L183,594 L186,594 L188,596 L188,599 L191,600 L194,605 L194,608 L188,614 L185,623 L190,623 L198,629 L196,635 L197,640 L200,643 L199,644 L214,646 L216,643 L223,644 L223,647 L242,647 L245,645 L252,647 L257,645 L261,648 L267,648 L269,652 L268,653 L270,654 L281,651 L302,651 L306,653 L329,652 L335,653 L338,657 L344,655 L351,655 L353,653 L361,654 L364,657 L368,655 L379,656 L385,652 L415,652 L418,654 L431,654 L433,652 L437,652 L439,654 L445,654 L448,652 L462,649 L476,650 L477,652 L485,651 L489,652 L492,656 L495,656 L499,651 L504,651 L507,649 L514,649 L519,652 L545,649 L558,653 L560,651 L587,651 L591,649 L604,650 L608,647 L615,648 L618,645 L621,645 L626,649 L649,649 L657,654 L675,652 L676,653 L678,651 L691,651 L698,649 L706,650 L703,649 L703,645 L700,643 L702,641 L708,640 L708,636 L703,636 L701,632 L705,629 L717,630 L717,628 L720,626 L718,625 L717,620 L719,617 L725,616 L724,614 L726,612 L703,610 L699,606 L699,601 L702,599 L710,598 L719,599 L722,598 L724,595Z M629,595 L633,598 L633,620 L625,625 L619,624 L618,635 L614,638 L611,637 L609,634 L609,624 L612,616 L615,613 L616,601 L623,595Z M636,590 L640,587 L643,589 L646,586 L649,586 L653,592 L652,603 L654,599 L660,595 L665,595 L672,599 L670,600 L670,612 L672,613 L673,588 L675,586 L678,586 L681,592 L680,601 L682,613 L683,589 L686,586 L689,586 L692,592 L692,620 L688,624 L687,623 L670,625 L666,634 L662,637 L657,637 L655,629 L660,625 L656,622 L655,623 L654,621 L652,621 L649,624 L644,623 L642,632 L636,637 L632,637 L630,629 L635,624 L634,622 L636,621 L637,614 L636,603 L638,599 L636,596Z M480,608 L482,603 L485,601 L489,604 L489,612 L496,613 L497,600 L495,602 L493,600 L486,599 L485,591 L489,589 L494,589 L498,592 L498,597 L504,597 L504,589 L507,586 L509,586 L512,589 L513,593 L512,607 L514,610 L515,606 L512,599 L520,596 L523,600 L524,613 L525,612 L523,611 L525,607 L525,588 L527,586 L530,586 L533,588 L534,598 L535,596 L542,596 L546,599 L549,604 L551,613 L551,599 L553,597 L557,596 L561,599 L561,612 L561,599 L565,596 L570,597 L572,595 L579,595 L583,598 L585,613 L586,589 L589,586 L592,586 L594,589 L596,586 L600,586 L603,591 L603,621 L599,624 L597,624 L594,620 L589,624 L559,624 L563,628 L563,631 L559,635 L552,635 L548,629 L550,624 L537,624 L533,621 L528,624 L523,624 L526,628 L526,631 L522,635 L515,635 L511,629 L514,625 L513,624 L509,624 L504,621 L497,625 L486,623 L482,619Z M575,606 L571,608 L571,613 L576,613Z M533,604 L533,615 L535,613 L542,613 L541,608Z M342,632 L344,627 L347,625 L350,617 L350,602 L352,600 L357,601 L359,613 L359,600 L362,596 L368,596 L365,589 L369,586 L372,586 L375,589 L374,595 L378,596 L382,601 L382,613 L392,613 L391,608 L385,606 L382,602 L385,596 L390,596 L396,599 L400,605 L402,613 L403,600 L405,597 L411,598 L413,610 L413,600 L417,596 L420,598 L424,596 L427,596 L429,598 L433,596 L437,599 L437,612 L441,599 L447,595 L452,595 L458,600 L460,597 L469,595 L474,599 L474,623 L470,633 L466,637 L461,637 L457,632 L459,631 L462,624 L457,620 L455,623 L451,624 L358,624 L354,633 L350,637 L345,637Z M465,606 L463,609 L464,613 L466,612Z M373,606 L370,606 L368,608 L368,613 L373,612Z M342,586 L345,589 L345,621 L343,623 L339,623 L337,621 L333,624 L317,623 L314,619 L313,607 L316,601 L321,604 L322,613 L329,612 L329,600 L320,600 L317,597 L317,592 L321,589 L327,589 L330,591 L330,597 L337,597 L337,589 L340,586Z M404,585 L411,586 L414,589 L414,592 L411,596 L404,596 L400,592 L401,588Z M306,589 L307,600 L305,606 L307,611 L305,615 L306,621 L304,624 L300,624 L297,620 L294,624 L291,625 L286,623 L269,624 L269,631 L265,635 L261,631 L262,624 L235,624 L238,626 L239,629 L236,635 L230,635 L226,632 L225,627 L227,624 L225,625 L224,629 L218,633 L211,631 L208,627 L206,619 L207,609 L209,607 L214,609 L216,622 L218,619 L217,593 L218,588 L220,586 L224,586 L226,588 L226,613 L228,612 L228,600 L231,596 L237,599 L237,612 L239,609 L240,600 L244,596 L252,595 L257,600 L256,606 L258,613 L268,613 L265,607 L260,606 L258,604 L257,599 L259,596 L266,595 L270,598 L276,606 L276,612 L278,612 L278,598 L280,596 L277,595 L276,588 L279,585 L287,586 L289,588 L292,586 L295,586 L297,588 L300,586 L304,586Z M289,593 L285,597 L282,596 L284,596 L287,599 L287,612 L289,612 L290,607Z\\\"/></svg>\";\nconst logoHtml = () => `<span class=\"logo-art\">${ZAHRAA_LOGO_SVG}</span>`;const telHref = () => (S.phone ? 'tel:' + String(S.phone).replace(/[^\\d+]/g, '') : '');\nconst waBase = () => (S.whatsapp ? 'https://wa.me/' + S.whatsapp : '');\nconst lowStock = (p) => p.stock != null && p.stock <= Math.max(20, p.min_qty * 3);\nfunction stockChip(p) {\n  if (!p.available) return '<span class=\"st st-out\">نفد المخزون</span>';\n  if (lowStock(p)) return `<span class=\"st st-low\">كمية محدودة${p.stock != null ? ` · ${num(p.stock)}` : ''}</span>`;\n  return '<span class=\"st st-in\">متوفر</span>';\n}\nconst bestPrice = (p) => Math.min(basePrice(p), ...(p.tiers || []).map((t) => t.price));\n\nfunction shell() {\n  const wa = waBase();\n  const cats = CATS.slice(0, 14);\n  $('#root').innerHTML = `\n  <div class=\"topbar\"><div class=\"wrap\">\n    <span class=\"tb-l\">${S.phone ? `<a href=\"${telHref()}\">${ic('phone', 14)} ${esc(S.phone)}</a>` : ''}${S.working_hours ? `<span>${ic('clock', 14)} ${esc(S.working_hours)}</span>` : ''}</span>\n    <span class=\"tb-r\">${ic('truck', 14)} توصيل لجميع المحافظات · أسعار جملة وشرائح كميات</span>\n  </div></div>\n  <header class=\"hdr\"><div class=\"wrap hdr-in\">\n    <button class=\"icon-btn burger\" data-act=\"menu\" aria-label=\"القائمة\">${ic('menu')}</button>\n    <a class=\"logo\" href=\"#/\">${logoHtml()}</a>\n    <form class=\"search\" id=\"sf\" role=\"search\" autocomplete=\"off\"><input name=\"q\" placeholder=\"ابحث عن منتج أو كود المنتج…\" aria-label=\"بحث\"><button aria-label=\"بحث\">${ic('search')}</button><div class=\"sug\" id=\"sug\" hidden></div></form>\n    <div class=\"hacts\">\n      <a class=\"hbtn\" href=\"#/account\" aria-label=\"حسابي وتتبع الطلب\">${ic('user')}<span>حسابي</span></a>\n      <a class=\"hbtn cartbtn\" href=\"#/cart\" aria-label=\"السلة\">${ic('cart')}<span>السلة<small id=\"ctot\"></small></span><b id=\"cbadge\">0</b></a>\n    </div>\n  </div>\n  <nav class=\"nav\" id=\"nav\"><div class=\"wrap\">\n    <a href=\"#/\" data-n=\"home\">الرئيسية</a>\n    <div class=\"mega\"><a href=\"#/categories\" data-n=\"categories\">الأقسام ${ic('chev', 14)}</a>\n      <div class=\"mega-p\">${cats.map((c) => `<a href=\"#/products?cat=${c.id}\"><i>${c.image_id ? `<img loading=\"lazy\" src=\"/img/${c.image_id}\" alt=\"\">` : esc(c.icon || '🧴')}</i>${esc(c.name)}</a>`).join('')}</div></div>\n    <a href=\"#/products\" data-n=\"products\">كل المنتجات</a><a href=\"#/products?offer=1\" data-n=\"offers\">العروض وأسعار الجملة</a>\n    <a href=\"#/about\" data-n=\"about\">من نحن</a><a href=\"#/contact\" data-n=\"contact\">تواصل معنا</a><a href=\"#/account\" data-n=\"account\">تتبع طلبي</a>\n  </div></nav></header>\n  <main id=\"view\"></main>\n  <footer class=\"ftr\"><div class=\"wrap ftr-g\">\n    <div class=\"ftr-b\"><div class=\"logo\">${logoHtml()}</div>\n      <p>${esc(S.tagline)}</p><p class=\"dim\">${esc((S.about_text || '').slice(0, 170))}${(S.about_text || '').length > 170 ? '…' : ''}</p>\n      <div class=\"ftr-soc\">${S.whatsapp ? `<a target=\"_blank\" rel=\"noopener\" href=\"${wa}\" aria-label=\"واتساب\">${ic('wa', 18)}</a>` : ''}${S.phone ? `<a href=\"${telHref()}\" aria-label=\"اتصال\">${ic('phone', 18)}</a>` : ''}${S.email ? `<a href=\"mailto:${esc(S.email)}\" aria-label=\"بريد\">${ic('mail', 18)}</a>` : ''}</div></div>\n    <div><h4>روابط سريعة</h4><a href=\"#/products\">كل المنتجات</a><a href=\"#/products?offer=1\">العروض وأسعار الجملة</a><a href=\"#/categories\">الأقسام</a><a href=\"#/account\">تتبع الطلب</a><a href=\"#/about\">من نحن</a><a href=\"#/contact\">تواصل معنا</a></div>\n    <div><h4>أقسام المنتجات</h4>${CATS.slice(0, 6).map((c) => `<a href=\"#/products?cat=${c.id}\">${esc(c.name)}</a>`).join('')}</div>\n    <div><h4>بيانات المؤسسة</h4>\n      ${S.phone ? `<p>${ic('phone', 15)} <a href=\"${telHref()}\">${esc(S.phone)}</a></p>` : ''}\n      ${S.whatsapp ? `<p>${ic('wa', 15)} <a target=\"_blank\" rel=\"noopener\" href=\"${wa}\">واتساب</a></p>` : ''}\n      ${S.email ? `<p>${ic('mail', 15)} <a href=\"mailto:${esc(S.email)}\">${esc(S.email)}</a></p>` : ''}\n      ${S.address ? `<p>${ic('pin', 15)} ${esc(S.address)}</p>` : ''}\n      ${S.working_hours ? `<p>${ic('clock', 15)} ${esc(S.working_hours)}</p>` : ''}\n      ${!S.phone && !S.whatsapp && !S.email && !S.address ? '<p class=\"dim\">تُضاف بيانات التواصل من لوحة الإدارة.</p>' : ''}\n    </div>\n  </div><div class=\"cp\"><div class=\"wrap\"><span>© ${new Date().getFullYear()} ${esc(S.store_name)} — ${esc(S.store_name_en)} · ${esc(S.footer_text)}</span><a href=\"#\" data-act=\"top\">العودة للأعلى ↑</a></div></div></footer>\n  <div class=\"fab\">\n    ${wa ? `<a class=\"w\" href=\"${wa}\" target=\"_blank\" rel=\"noopener\" aria-label=\"واتساب\">${ic('wa', 24)}</a>` : ''}\n    ${S.phone ? `<a class=\"c\" href=\"${telHref()}\" aria-label=\"اتصال\">${ic('phone', 22)}</a>` : ''}\n  </div>`;\n  const mobileNav = document.createElement('nav'); mobileNav.className='mobile-dock'; mobileNav.setAttribute('aria-label','التنقل الرئيسي'); mobileNav.innerHTML=`<a href=\"#/\" data-dock=\"home\"><span>⌂</span><small>الرئيسية</small></a><a href=\"#/categories\" data-dock=\"categories\"><span>▦</span><small>الأقسام</small></a><a href=\"#/cart\" data-dock=\"cart\" class=\"dock-cart\"><span>🛒<b id=\"dockCartCount\">0</b></span><small>السلة</small></a><a href=\"#/products?featured=1\" data-dock=\"favorites\"><span>♡</span><small>المفضلة</small></a><a href=\"#/account\" data-dock=\"account\"><span>♙</span><small>حسابي</small></a>`; document.body.appendChild(mobileNav); updBadge();\n}\n\n/* ---------- بطاقة المنتج ---------- */\nfunction card(p) {\n  PR[p.id] = p;\n  const base = basePrice(p), low = bestPrice(p);\n  const off = p.sale_price != null ? Math.round((1 - p.sale_price / p.price) * 100) : 0;\n  const save = low < base ? Math.round((1 - low / base) * 100) : 0;\n  const tag = !p.available ? '<span class=\"tag out\">نفد</span>' : off ? `<span class=\"tag\">خصم ${num(off)}٪</span>` : save ? `<span class=\"tag gold\">وفّر حتى ${num(save)}٪</span>` : p.is_offer ? '<span class=\"tag\">عرض</span>' : '';\n  const btn = !p.available ? `<a class=\"btn btn-o btn-sm btn-block\" href=\"#/product/${p.id}\">التفاصيل</a>`\n    : p.options.length ? `<a class=\"btn btn-p btn-sm btn-block\" href=\"#/product/${p.id}\">اختر الخيارات</a>`\n      : `<button class=\"btn btn-p btn-sm btn-block\" data-act=\"quick\" data-id=\"${p.id}\">${ic('plus', 16)} أضف ${num(p.min_qty)} للسلة</button>`;\n  const first = p.tiers[0];\n  return `<article class=\"pc fade\">\n    <a class=\"pc-i\" href=\"#/product/${p.id}\" aria-label=\"${esc(p.name)}\">${tag}${imgOf(p)}</a>\n    <div class=\"pc-b\">\n      <span class=\"pc-c\">${esc(p.category_name || '')}</span>\n      <a class=\"pc-n\" href=\"#/product/${p.id}\">${esc(p.name)}</a>\n      <div class=\"price\"><small>سعر الجملة</small><b>${money(base)}</b>${p.sale_price != null ? `<s>${money(p.price)}</s>` : ''}</div>\n      ${first && low < base ? `<div class=\"pc-t\">${ic('trend', 14)} ${money(Math.min(base, first.price))} عند ${num(first.min_qty)}+ قطعة</div>` : ''}\n      <div class=\"pc-m\"><span>${ic('box', 13)} أقل كمية ${num(p.min_qty)}</span>${p.pack_size ? `<span>${ic('pack', 13)} عبوة ${num(p.pack_size)}</span>` : ''}${stockChip(p)}</div>\n      ${btn}\n    </div></article>`;\n}\nconst grid = (arr) => `<div class=\"grid\">${arr.map(card).join('')}</div>`;\nconst skel = (n = 8) => `<div class=\"grid\">${Array.from({ length: n }, () => '<div class=\"pc sk\"><div class=\"pc-i\"></div><div class=\"pc-b\"><i></i><i></i><i class=\"s\"></i></div></div>').join('')}</div>`;\nconst secHead = (t, link, sub) => `<div class=\"sec-h\"><div><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a href=\"${link}\">عرض الكل ${ic('arrow', 14)}</a>` : ''}</div>`;\n\n/* ---------- الصفحات ---------- */\nconst view = () => $('#view');\nfunction setTitle(t) { document.title = (t ? t + ' | ' : '') + S.store_name + ' | ' + S.store_name_en; }\nfunction nav(n) { document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.n === n)); document.querySelectorAll('.mobile-dock a').forEach((a) => a.classList.toggle('on', a.dataset.dock === n || (n === 'offers' && a.dataset.dock === 'categories') || (n === 'products' && a.dataset.dock === 'categories'))); $('#nav')?.classList.remove('open'); }\nconst loading = () => { view().innerHTML = '<div class=\"boot\">جارٍ التحميل…</div>'; };\nconst errBox = (m) => { view().innerHTML = `<div class=\"wrap\"><div class=\"empty\"><div class=\"big\">⚠️</div><h3>${esc(m)}</h3><a class=\"btn btn-p\" href=\"#/\">العودة للرئيسية</a></div></div>`; };\n\nconst HERO_ART = `<svg viewBox=\"0 0 400 300\" fill=\"none\" aria-hidden=\"true\"><circle cx=\"205\" cy=\"150\" r=\"125\" fill=\"rgba(255,255,255,.07)\"/><circle cx=\"205\" cy=\"150\" r=\"85\" stroke=\"rgba(232,200,114,.55)\" stroke-dasharray=\"3 9\" stroke-width=\"2\"/>\n<rect x=\"112\" y=\"116\" width=\"62\" height=\"136\" rx=\"18\" fill=\"rgba(255,255,255,.18)\" stroke=\"#e8c872\" stroke-width=\"2\"/><rect x=\"131\" y=\"84\" width=\"24\" height=\"36\" rx=\"7\" fill=\"#e8c872\"/><rect x=\"124\" y=\"150\" width=\"38\" height=\"46\" rx=\"8\" fill=\"rgba(255,255,255,.3)\"/>\n<rect x=\"198\" y=\"146\" width=\"58\" height=\"106\" rx=\"14\" fill=\"rgba(217,119,155,.6)\" stroke=\"#fff\" stroke-opacity=\".6\" stroke-width=\"2\"/><rect x=\"210\" y=\"122\" width=\"34\" height=\"28\" rx=\"7\" fill=\"#fff\" opacity=\".9\"/>\n<rect x=\"278\" y=\"196\" width=\"84\" height=\"56\" rx=\"14\" fill=\"rgba(255,255,255,.2)\" stroke=\"#e8c872\" stroke-width=\"2\"/><rect x=\"284\" y=\"174\" width=\"72\" height=\"28\" rx=\"9\" fill=\"#e8c872\"/>\n<path d=\"M58 70h22V48h16v22h22v16H96v22H80V86H58z\" fill=\"#e8c872\" opacity=\".9\"/>\n<circle cx=\"330\" cy=\"86\" r=\"5\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"350\" cy=\"120\" r=\"3\" fill=\"#e8c872\"/><circle cx=\"82\" cy=\"206\" r=\"4\" fill=\"#fff\" opacity=\".7\"/><path d=\"M300 52l4 10 10 4-10 4-4 10-4-10-10-4 10-4z\" fill=\"#fff\" opacity=\".85\"/></svg>`;\n\nasync function pgHome() {\n  nav('home'); setTitle('');\n  view().innerHTML = `<section class=\"brand-hero\" aria-label=\"الزهراء للوازم الصيدليات ومستحضرات التجميل\">\n    <div class=\"brand-hero-inner\">${logoHtml()}</div>\n  </section>\n  <section class=\"sec category-only\"><div class=\"wrap\">\n    ${secHead('أقسام المنتجات')}\n    ${catGrid(CATS)}\n  </div></section>\n  <section class=\"sec\" id=\"home-products\"><div class=\"wrap\">\n    ${secHead('كل المنتجات', '#/products', 'تصفح جميع المنتجات المتاحة في المتجر')}\n    <div class=\"note\">جارٍ تحميل المنتجات…</div>\n  </div></section>`;\n  try {\n    const r = await api('/api/products?limit=200&page=1&sort=new');\n    const section = $('#home-products .wrap');\n    if (!section) return;\n    section.innerHTML = `${secHead('كل المنتجات', '#/products', 'تصفح جميع المنتجات المتاحة في المتجر')}\n      <p class=\"note\" style=\"margin-bottom:12px\">${num(r.total)} منتج متاح</p>\n      ${r.products.length ? grid(r.products) : '<div class=\"empty\">لا توجد منتجات منشورة حاليًا</div>'}`;\n  } catch (e) {\n    const section = $('#home-products .wrap');\n    if (section) section.innerHTML = `${secHead('كل المنتجات', '#/products')}\n      <p class=\"note warn\">${esc(e.message || 'تعذر تحميل المنتجات')}</p>`;\n  }\n}\nfunction catGrid(list) {\n  if (!list.length) return '<div class=\"empty\">لا توجد أقسام بعد</div>';\n  return `<div class=\"cats\">${list.map((c) => `<a class=\"cat fade ${c.image_id ? 'has' : ''}\" href=\"#/products?cat=${c.id}\">\n    <div class=\"cat-i\">${c.image_id ? `<img loading=\"lazy\" src=\"/img/${c.image_id}\" alt=\"${esc(c.name)}\">` : `<span>${esc(c.icon || '🧴')}</span>`}</div>\n    <div class=\"cat-t\"><b>${esc(c.name)}</b>${c.n ? `<small>${num(c.n)} منتج</small>` : ''}</div></a>`).join('')}</div>`;\n}\nfunction featsHtml() {\n  let f = []; try { f = JSON.parse(S.features || '[]'); } catch { f = []; }\n  return `<div class=\"feats\">${f.map((x) => `<div class=\"feat\"><i>${esc(x.icon || '✨')}</i><h4>${esc(x.title)}</h4><p>${esc(x.text)}</p></div>`).join('')}</div>`;\n}\nfunction contactHtml() {\n  const items = [];\n  if (S.whatsapp) items.push(`<a class=\"cn wa\" target=\"_blank\" rel=\"noopener\" href=\"${waBase()}\"><span class=\"ci\">${ic('wa', 24)}</span><div><small>واتساب</small><b>راسلنا الآن</b></div></a>`);\n  if (S.phone) items.push(`<a class=\"cn\" href=\"${telHref()}\"><span class=\"ci\">${ic('phone', 24)}</span><div><small>اتصل بنا</small><b>${esc(S.phone)}</b></div></a>`);\n  if (S.email) items.push(`<a class=\"cn\" href=\"mailto:${esc(S.email)}\"><span class=\"ci\">${ic('mail', 24)}</span><div><small>البريد الإلكتروني</small><b>${esc(S.email)}</b></div></a>`);\n  if (S.address) items.push(`<div class=\"cn\"><span class=\"ci\">${ic('pin', 24)}</span><div><small>العنوان</small><b style=\"direction:rtl\">${esc(S.address)}</b></div></div>`);\n  items.push(`<a class=\"cn\" href=\"#/products\"><span class=\"ci\">${ic('cart', 24)}</span><div><small>اطلب أونلاين</small><b>تصفح المنتجات وأضفها للسلة</b></div></a>`);\n  return `<div class=\"contact\">${items.join('')}</div><div class=\"howto\"><div>تصفّح المنتجات وأضفها للسلة بالكميات المطلوبة</div><div>راجع الإجمالي وأسعار الكميات تلقائيًا</div><div>أدخل بيانات التوصيل وأرسل الطلب</div><div>أرسل تفاصيل الطلب عبر واتساب ليتابعه فريقنا</div></div>`;\n}\nfunction pgCategories() {\n  nav('categories'); setTitle('الأقسام');\n  view().innerHTML = `<div class=\"wrap sec\"><div class=\"crumbs\"><a href=\"#/\">الرئيسية</a> / الأقسام</div><h1 class=\"page-t\">أقسام المنتجات</h1><div style=\"height:14px\"></div>${catGrid(CATS)}</div>`;\n}\nfunction pgAbout() {\n  nav('about'); setTitle('من نحن');\n  view().innerHTML = `<div class=\"sec\"><div class=\"wrap about\"><div><div class=\"crumbs\"><a href=\"#/\">الرئيسية</a> / من نحن</div><h1 class=\"page-t\">${esc(S.about_title)}</h1><p>${esc(S.about_text)}</p></div><div class=\"about-art\">ز</div></div></div>\n  <section class=\"sec alt\"><div class=\"wrap\">${secHead('مميزات التعامل معنا')}${featsHtml()}</div></section>`;\n}\nfunction pgContact() {\n  nav('contact'); setTitle('تواصل معنا');\n  view().innerHTML = `<div class=\"wrap sec\"><div class=\"crumbs\"><a href=\"#/\">الرئيسية</a> / تواصل معنا</div><h1 class=\"page-t\">طرق التواصل والطلب</h1><div style=\"height:14px\"></div>${contactHtml()}</div>`;\n}\n\n/* قائمة المنتجات */\nlet listState = null;\nasync function pgProducts(q, append = false) {\n  nav(q.get('offer') === '1' ? 'offers' : 'products');\n  const cat = q.get('cat') || '';\n  const title = q.get('offer') === '1' ? 'العروض وأسعار الجملة' : q.get('featured') === '1' ? 'منتجات مميزة' : cat ? catName(Number(cat)) || 'المنتجات' : q.get('q') ? `نتائج البحث: ${q.get('q')}` : 'كل المنتجات';\n  setTitle(title);\n  const page = Number(q.get('page') || 1);\n  if (!append) {\n    view().innerHTML = `<div class=\"wrap sec\"><div class=\"crumbs\"><a href=\"#/\">الرئيسية</a> / ${esc(title)}</div><h1 class=\"page-t\">${esc(title)}</h1>\n    <div class=\"chips\"><a class=\"chip ${!cat ? 'on' : ''}\" href=\"#/products${q.get('offer') ? '?offer=1' : ''}\">الكل</a>${CATS.map((c) => `<a class=\"chip ${String(c.id) === cat ? 'on' : ''}\" href=\"#/products?cat=${c.id}\">${esc(c.name)}</a>`).join('')}</div>\n    <form class=\"filters\" id=\"ff\"><div><label>بحث</label><input class=\"fi\" name=\"q\" value=\"${esc(q.get('q') || '')}\" placeholder=\"اسم أو كود المنتج\"></div>\n    <div><label>من سعر</label><input class=\"fi\" name=\"min\" inputmode=\"decimal\" value=\"${esc(q.get('min') || '')}\" placeholder=\"0\"></div>\n    <div><label>إلى سعر</label><input class=\"fi\" name=\"max\" inputmode=\"decimal\" value=\"${esc(q.get('max') || '')}\" placeholder=\"∞\"></div>\n    <div><label>الترتيب</label><select class=\"fi\" name=\"sort\">${[['new', 'الأحدث'], ['popular', 'الأكثر طلبًا'], ['price_asc', 'السعر: الأقل أولًا'], ['price_desc', 'السعر: الأعلى أولًا'], ['name', 'الاسم']].map(([v, t]) => `<option value=\"${v}\" ${(q.get('sort') || 'new') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>\n    <div style=\"flex:0 0 auto;align-self:end\"><button class=\"btn btn-p btn-sm\">تطبيق</button></div></form>\n    <div id=\"plist\">${skel(8)}</div></div>`;\n  }\n  const sp = new URLSearchParams(); ['cat', 'q', 'min', 'max', 'sort', 'offer', 'featured'].forEach((k) => q.get(k) && sp.set(k, q.get(k)));\n  sp.set('page', page); sp.set('limit', 200);\n  try {\n    const r = await api('/api/products?' + sp);\n    const box = $('#plist');\n    if (!r.products.length && !append) { box.innerHTML = '<div class=\"empty\"><div class=\"big\">🔍</div><h3>لا توجد منتجات مطابقة</h3><p>جرّب تغيير كلمات البحث أو الفلاتر</p><a class=\"btn btn-p\" href=\"#/products\" style=\"margin-top:12px\">عرض كل المنتجات</a></div>'; return; }\n    const html = r.products.map(card).join('');\n    if (append) { $('#plist .grid').insertAdjacentHTML('beforeend', html); $('#more')?.remove(); }\n    else box.innerHTML = `<p class=\"note\" style=\"margin-bottom:10px\">${num(r.total)} منتج</p><div class=\"grid\">${html}</div>`;\n    if (r.page < r.pages) { box.insertAdjacentHTML('beforeend', `<div class=\"more\" id=\"more\"><button class=\"btn btn-o\" data-act=\"more\">عرض المزيد</button></div>`); listState = { q, page: r.page }; }\n  } catch (e) { $('#plist').innerHTML = `<p class=\"note warn\">${esc(e.message)}</p>`; }\n}\n\n/* صفحة المنتج */\nasync function pgProduct(id) {\n  nav('products'); loading();\n  let p;\n  try { p = await api('/api/products/' + id); } catch (e) { return errBox(e.message); }\n  PR[p.id] = p; setTitle(p.name);\n  const imgs = p.images && p.images.length ? p.images : [];\n  const base = basePrice(p);\n  const off = p.sale_price != null ? Math.round((1 - p.sale_price / p.price) * 100) : 0;\n  view().innerHTML = `<div class=\"wrap sec\"><div class=\"crumbs\"><a href=\"#/\">الرئيسية</a> ‹ <a href=\"#/products?cat=${p.category_id || ''}\">${esc(p.category_name || 'المنتجات')}</a> ‹ ${esc(p.name)}</div>\n  <div class=\"pd fade\"><div class=\"pd-g\"><div class=\"gal-m\" id=\"gm\">${off ? `<span class=\"tag\">خصم ${num(off)}٪</span>` : ''}${imgs.length ? `<img src=\"/img/${imgs[0]}\" alt=\"${esc(p.name)}\">` : `<div class=\"ph\" style=\"font-size:110px\">${catIcon(p.category_id)}</div>`}</div>\n  ${imgs.length > 1 ? `<div class=\"gal-t\">${imgs.map((i, k) => `<button class=\"${k ? '' : 'on'}\" data-act=\"gal\" data-src=\"${i}\" aria-label=\"صورة ${k + 1}\"><img src=\"/img/${i}\" alt=\"\"></button>`).join('')}</div>` : ''}\n  ${p.description ? `<div class=\"box desc-b\"><h4>وصف المنتج</h4><p>${esc(p.description)}</p></div>` : ''}</div>\n  <div class=\"pd-i\"><span class=\"pc-c\">${esc(p.category_name || '')}</span><h1>${esc(p.name)}</h1>\n  <div class=\"meta-r\"><span>كود المنتج: <b>${esc(p.code || '')}</b></span>${stockChip(p)}</div>\n  <div class=\"price big\"><small>سعر الجملة للقطعة</small><b id=\"pu\">${money(base)}</b>${p.sale_price != null ? `<s>${money(p.price)}</s>` : ''}</div>\n  <div class=\"facts\"><div><i>${ic('box', 18)}</i><span>الحد الأدنى للطلب</span><b>${num(p.min_qty)} قطعة</b></div>${p.pack_size ? `<div><i>${ic('pack', 18)}</i><span>العبوة / الكرتونة</span><b>${num(p.pack_size)} قطعة</b></div>` : ''}${p.stock != null ? `<div><i>${ic('check', 18)}</i><span>المتاح بالمخزون</span><b>${num(p.stock)} قطعة</b></div>` : ''}</div>\n  ${p.tiers.length ? `<div class=\"box\"><h4>${ic('trend', 16)} أسعار الجملة حسب الكمية</h4><table class=\"tiers\" id=\"tt\"><thead><tr><th>الكمية</th><th>سعر القطعة</th><th>التوفير</th></tr></thead><tbody><tr data-q=\"1\"><td>من ${num(p.min_qty)} قطعة</td><td>${money(base)}</td><td>—</td></tr>${p.tiers.map((t) => { const pr = Math.min(base, t.price); return `<tr data-q=\"${t.min_qty}\"><td>من ${num(t.min_qty)} قطعة</td><td>${money(pr)}</td><td>${pr < base ? `<span class=\"sv\">${num(Math.round((1 - pr / base) * 100))}٪</span>` : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}\n  <div class=\"box buy\"><h4>تفاصيل الطلب</h4>\n    ${p.options.map((g) => `<div class=\"opt\"><label>${esc(g.name)}</label><select class=\"fi\" data-opt=\"${esc(g.name)}\"><option value=\"\">اختر ${esc(g.name)}…</option>${g.values.map((v) => `<option>${esc(v)}</option>`).join('')}</select></div>`).join('')}\n    <label class=\"lbl\">الكمية المطلوبة</label>\n    <div class=\"row\"><div class=\"qty\"><button type=\"button\" data-act=\"qm\" aria-label=\"إنقاص\">${ic('minus', 16)}</button><input id=\"qi\" inputmode=\"numeric\" value=\"${p.min_qty}\" aria-label=\"الكمية\"><button type=\"button\" data-act=\"qp\" aria-label=\"زيادة\">${ic('plus', 16)}</button></div>\n    ${p.pack_size ? `<button type=\"button\" class=\"btn btn-o btn-sm\" data-act=\"carton\" data-n=\"${p.pack_size}\">+ كرتونة (${num(p.pack_size)})</button><button type=\"button\" class=\"btn btn-o btn-sm\" data-act=\"carton\" data-n=\"${p.pack_size * 2}\">+ ${num(2)} كرتونة</button>` : ''}</div>\n    <div class=\"sum\"><div><small>سعر القطعة</small><b id=\"su\"></b></div><div><small>الكمية</small><b id=\"sq\"></b></div><div class=\"tt\"><small>الإجمالي</small><b id=\"st\"></b></div></div>\n    <p class=\"note warn\" id=\"qw\"></p><p class=\"note ok\" id=\"qs\"></p>\n    <div class=\"row\"><button class=\"btn btn-p btn-lg\" id=\"addb\" data-act=\"add\" data-id=\"${p.id}\" ${p.available ? '' : 'disabled'} style=\"flex:1\">${ic('cart', 18)} ${p.available ? 'أضف إلى السلة' : 'غير متوفر حاليًا'}</button>\n    ${S.whatsapp ? `<a class=\"btn btn-w btn-lg\" target=\"_blank\" rel=\"noopener\" href=\"${waBase()}?text=${encodeURIComponent('استفسار عن المنتج: ' + p.name + ' (كود ' + (p.code || '') + ')')}\">${ic('wa', 18)} استفسار</a>` : ''}</div></div>\n  <ul class=\"assure\"><li>${ic('check', 16)} الأسعار والإجماليات تُحسب وتُراجع تلقائيًا</li><li>${ic('truck', 16)} توصيل لجميع المحافظات</li><li>${ic('wa', 16)} تأكيد الطلب ومتابعته عبر واتساب</li></ul></div></div>\n  <div id=\"rel\"></div></div>\n  <div class=\"buybar\"><div><small>الإجمالي</small><b id=\"st2\"></b></div><button class=\"btn btn-p\" data-act=\"add\" data-id=\"${p.id}\" ${p.available ? '' : 'disabled'}>${ic('cart', 18)} أضف للسلة</button></div>`;\n  pdUpdate();\n  if (p.category_id) {\n    api('/api/products?' + new URLSearchParams({ cat: p.category_id, limit: 5, sort: 'popular' })).then((r) => {\n      const l = r.products.filter((x) => x.id !== p.id).slice(0, 4);\n      if (l.length && $('#rel')) $('#rel').innerHTML = `<div style=\"margin-top:44px\">${secHead('منتجات مشابهة', '#/products?cat=' + p.category_id)}${grid(l)}</div>`;\n    }).catch(() => {});\n  }\n}\nfunction pdQty() { return parseInt(toLatin($('#qi')?.value || '0'), 10) || 0; }\nfunction pdUpdate() {\n  const el = $('#addb'); if (!el) return;\n  const p = PR[el.dataset.id], q = pdQty();\n  const u = unit(p, Math.max(q, 1)), base = basePrice(p);\n  $('#pu').textContent = money(u); $('#su').textContent = money(u); $('#sq').textContent = num(q);\n  $('#st').textContent = money(R2(u * q)); if ($('#st2')) $('#st2').textContent = money(R2(u * q));\n  document.querySelectorAll('#tt tbody tr').forEach((r) => r.classList.remove('on'));\n  let hit = null; document.querySelectorAll('#tt tbody tr').forEach((r) => { if (q >= Number(r.dataset.q)) hit = r; }); hit?.classList.add('on');\n  $('#qw').textContent = q < p.min_qty ? `الحد الأدنى للطلب ${num(p.min_qty)} قطعة` : p.stock != null && q > p.stock ? `المتاح ${num(p.stock)} قطعة فقط` : '';\n  $('#qs').textContent = u < base && q >= p.min_qty ? `وفّرت ${money(R2((base - u) * q))} بسعر الكمية` : '';\n}\nfunction pdSet(v) { const p = PR[$('#addb').dataset.id]; $('#qi').value = Math.max(p.min_qty, v); pdUpdate(); return p; }\n\n/* السلة */\nasync function refreshCart() {\n  if (!cart.length) return;\n  try {\n    const r = await api('/api/cart?ids=' + [...new Set(cart.map((c) => c.pid))].join(','));\n    const map = Object.fromEntries(r.products.map((p) => [p.id, p]));\n    const notes = [];\n    cart = cart.filter((c) => { if (!map[c.pid]) { notes.push(`تم حذف \"${c.p?.name || 'منتج'}\" لأنه لم يعد متاحًا`); return false; } c.p = map[c.pid]; PR[c.pid] = c.p; return true; });\n    cart.forEach((c) => {\n      if (!c.p.available) { notes.push(`\"${c.p.name}\" غير متوفر حاليًا`); }\n      if (c.qty < c.p.min_qty) c.qty = c.p.min_qty;\n      if (c.p.stock != null && c.qty > c.p.stock) { c.qty = Math.max(c.p.stock, 0); notes.push(`تم تعديل كمية \"${c.p.name}\" حسب المتاح`); }\n    });\n    cart = cart.filter((c) => c.qty > 0);\n    saveCart();\n    notes.slice(0, 3).forEach((n) => toast(n, 'err'));\n  } catch { /* نعمل بالنسخة المحفوظة */ }\n}\nconst prodQty = (pid) => cart.filter((c) => c.pid === pid).reduce((s, c) => s + c.qty, 0);\nconst lu = (c) => unit(c.p, prodQty(c.pid)); // سعر القطعة بحسب إجمالي كمية المنتج في السلة (مثل السيرفر)\nconst lineTotal = (c) => R2(lu(c) * c.qty);\nconst cartTotal = () => R2(cart.reduce((s, c) => s + lineTotal(c), 0));\nconst cartSaving = () => R2(cart.reduce((s, c) => s + Math.max(0, (basePrice(c.p) - lu(c)) * c.qty), 0));\nconst cartBlocked = () => cart.some((c) => !c.p.available);\nconst steps = (n) => `<ol class=\"steps\">${['سلة المشتريات', 'بيانات التوصيل', 'تأكيد الطلب'].map((t, i) => `<li class=\"${i + 1 < n ? 'dn' : i + 1 === n ? 'on' : ''}\"><i>${i + 1 < n ? '✓' : i + 1}</i><span>${t}</span></li>`).join('')}</ol>`;\nasync function pgCart() {\n  nav(''); setTitle('سلة المشتريات'); loading();\n  await refreshCart(); drawCart();\n}\nfunction drawCart() {\n  if (!cart.length) { view().innerHTML = `<div class=\"wrap sec\"><div class=\"empty\"><div class=\"big\">🛒</div><h3>سلتك فارغة</h3><p>ابدأ بإضافة المنتجات بالكميات المطلوبة</p><a class=\"btn btn-p\" href=\"#/products\" style=\"margin-top:12px\">تصفح المنتجات</a></div></div>`; return; }\n  const minT = Number(S.min_order_total) || 0, tot = cartTotal(), sv = cartSaving();\n  const qtyN = cart.reduce((s, c) => s + c.qty, 0);\n  const blocked = (minT && tot < minT) || cartBlocked();\n  view().innerHTML = `<div class=\"wrap sec\">${steps(1)}<div class=\"cart-l\"><div>\n    ${cart.map((c, i) => { const u = lu(c); const ot = Object.entries(c.opts || {}).map(([k, v]) => `${esc(k)}: ${esc(v)}`).join(' · ');\n      return `<div class=\"line fade\"><a class=\"th\" href=\"#/product/${c.pid}\">${imgOf(c.p)}</a>\n      <div class=\"li\"><h4><a href=\"#/product/${c.pid}\">${esc(c.p.name)}</a></h4>${ot ? `<div class=\"meta\">${ot}</div>` : ''}<div class=\"meta\">${money(u)} للقطعة · الحد الأدنى ${num(c.p.min_qty)}${u < basePrice(c.p) ? ' · <span class=\"sv\">سعر كمية مطبّق</span>' : ''}</div>\n      ${!c.p.available ? '<div class=\"meta\" style=\"color:var(--err)\">غير متوفر حاليًا — احذفه لإكمال الطلب</div>' : ''}\n      <div class=\"qty sm\"><button data-act=\"cm\" data-i=\"${i}\" aria-label=\"إنقاص\">${ic('minus', 14)}</button><input data-act-in=\"cq\" data-i=\"${i}\" inputmode=\"numeric\" value=\"${c.qty}\" aria-label=\"الكمية\"><button data-act=\"cp\" data-i=\"${i}\" aria-label=\"زيادة\">${ic('plus', 14)}</button></div></div>\n      <div class=\"end\"><b>${money(lineTotal(c))}</b><button class=\"rm\" data-act=\"rm\" data-i=\"${i}\">${ic('trash', 15)} حذف</button></div></div>`; }).join('')}\n    <a class=\"btn btn-o btn-sm\" href=\"#/products\">+ إضافة منتجات أخرى</a></div>\n    <aside class=\"card sticky\"><h3>ملخص الطلب</h3>\n    <div class=\"kv\"><span>عدد الأصناف</span><b>${num(cart.length)}</b></div><div class=\"kv\"><span>إجمالي الكمية</span><b>${num(qtyN)} قطعة</b></div>\n    ${sv > 0 ? `<div class=\"kv ok\"><span>وفّرت بأسعار الكميات</span><b>${money(sv)}</b></div>` : ''}\n    <div class=\"kv t\"><span>الإجمالي</span><span>${money(tot)}</span></div>\n    ${minT && tot < minT ? `<p class=\"note warn\" style=\"margin:8px 0\">الحد الأدنى لقيمة الطلب ${money(minT)} — تبقّى ${money(minT - tot)}</p>` : ''}\n    ${cartBlocked() ? '<p class=\"note warn\" style=\"margin:8px 0\">احذف المنتجات غير المتوفرة لإكمال الطلب</p>' : ''}\n    <a class=\"btn btn-p btn-lg btn-block\" style=\"margin-top:12px;${blocked ? 'pointer-events:none;opacity:.5' : ''}\" href=\"#/checkout\">متابعة لإتمام الطلب ${ic('arrow', 18)}</a>\n    <button class=\"btn btn-o btn-block btn-sm\" style=\"margin-top:8px\" data-act=\"clear\">تفريغ السلة</button></aside></div></div>`;\n}\nfunction setLineQty(i, v) {\n  const c = cart[i]; if (!c) return;\n  v = parseInt(toLatin(v), 10);\n  if (!Number.isInteger(v) || v < c.p.min_qty) { toast(`الحد الأدنى ${num(c.p.min_qty)} قطعة`, 'err'); v = c.p.min_qty; }\n  const others = cart.filter((x, k) => k !== i && x.pid === c.pid).reduce((s, x) => s + x.qty, 0);\n  if (c.p.stock != null && v + others > c.p.stock) { v = Math.max(c.p.min_qty, c.p.stock - others); toast(`المتاح ${num(c.p.stock)} فقط`, 'err'); }\n  c.qty = v; saveCart(); drawCart();\n}\n\n/* إتمام الطلب */\nasync function pgCheckout() {\n  nav(''); setTitle('إتمام الطلب'); loading();\n  await refreshCart();\n  if (!cart.length) { location.hash = '#/cart'; return; }\n  const minT = Number(S.min_order_total) || 0;\n  if (cartTotal() < minT || cartBlocked()) { toast('راجع السلة قبل إتمام الطلب', 'err'); location.hash = '#/cart'; return; }\n  const c = lsGet('zh_cust', {});\n  view().innerHTML = `<div class=\"wrap sec\">${steps(2)}<div class=\"cart-l\">\n  <form class=\"card\" id=\"of\" novalidate><h3>بيانات العميل والتوصيل</h3><div class=\"form\">\n    <div class=\"f\"><label>الاسم *</label><input class=\"fi\" name=\"name\" maxlength=\"80\" value=\"${esc(c.name || '')}\" autocomplete=\"name\" required></div>\n    <div class=\"f\"><label>رقم الهاتف *</label><input class=\"fi\" name=\"phone\" inputmode=\"tel\" maxlength=\"20\" value=\"${esc(c.phone || '')}\" placeholder=\"01XXXXXXXXX\" autocomplete=\"tel\" required></div>\n    <div class=\"f\"><label>المحافظة *</label><select class=\"fi\" name=\"governorate\" required><option value=\"\">اختر المحافظة…</option>${GOV.map((g) => `<option ${c.governorate === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>\n    <div class=\"f\"><label>المدينة / المنطقة *</label><input class=\"fi\" name=\"city\" maxlength=\"80\" value=\"${esc(c.city || '')}\" required></div>\n    <div class=\"f w\"><label>العنوان بالتفصيل *</label><input class=\"fi\" name=\"address\" maxlength=\"300\" value=\"${esc(c.address || '')}\" placeholder=\"الشارع، رقم المبنى، علامة مميزة\" required></div>\n    <div class=\"f w\"><label>ملاحظات الطلب</label><textarea class=\"fi\" name=\"notes\" rows=\"3\" maxlength=\"500\" placeholder=\"أي تعليمات إضافية (اختياري)\"></textarea></div></div>\n    <p class=\"note warn\" id=\"oerr\" style=\"margin-top:10px\"></p>\n    <button class=\"btn btn-p btn-lg btn-block\" id=\"osub\" style=\"margin-top:12px\">تأكيد وإرسال الطلب</button></form>\n  <aside class=\"card sticky\"><h3>مراجعة الطلب</h3>\n    ${cart.map((x) => `<div class=\"kv\"><span>${esc(x.p.name)}${Object.keys(x.opts || {}).length ? ` <small class=\"note\">(${esc(Object.values(x.opts).join('، '))})</small>` : ''}<br><small class=\"note\">${num(x.qty)} × ${money(lu(x))}</small></span><b>${money(lineTotal(x))}</b></div>`).join('')}\n    ${cartSaving() > 0 ? `<div class=\"kv ok\"><span>وفّرت بأسعار الكميات</span><b>${money(cartSaving())}</b></div>` : ''}\n    <div class=\"kv t\"><span>الإجمالي</span><span>${money(cartTotal())}</span></div>\n    <p class=\"note\">الدفع والتسليم حسب الاتفاق مع فريق المبيعات بعد تأكيد الطلب.</p><a class=\"btn btn-o btn-sm btn-block\" style=\"margin-top:10px\" href=\"#/cart\">تعديل السلة</a></aside></div></div>`;\n}\nasync function submitOrder(form) {\n  const f = Object.fromEntries(new FormData(form));\n  const err = $('#oerr'), btn = $('#osub'); err.textContent = '';\n  const need = [['name', 'الاسم'], ['phone', 'رقم الهاتف'], ['governorate', 'المحافظة'], ['city', 'المدينة / المنطقة'], ['address', 'العنوان']];\n  for (const [k, l] of need) if (!String(f[k] || '').trim()) { err.textContent = `${l} مطلوب`; form.elements[k].focus(); return; }\n  if (!/^0\\d{9,10}$/.test(toLatin(f.phone).replace(/[\\s\\-+()]/g, '').replace(/^0020/, '0').replace(/^20(\\d{10})$/, '0$1'))) { err.textContent = 'رقم الهاتف غير صحيح (مثال: 01012345678)'; return; }\n  btn.disabled = true; btn.textContent = 'جارٍ إرسال الطلب…';\n  try {\n    const items = cart.map((c) => ({ product_id: c.pid, qty: c.qty, options: c.opts || {} }));\n    const r = await api('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, items }) });\n    lsSet('zh_cust', { name: f.name, phone: f.phone, governorate: f.governorate, city: f.city, address: f.address });\n    lsSet('zh_last', { ...r, customer: f });\n    cart = []; saveCart();\n    location.hash = '#/done/' + r.order_no;\n  } catch (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = 'تأكيد وإرسال الطلب'; toast(e.message, 'err'); }\n}\nfunction waMessage(o) {\n  const c = o.customer || {};\n  const lines = (o.items || []).map((x, i) => `${i + 1}) ${x.name}${x.option_text ? ` (${x.option_text})` : ''} × ${x.qty} = ${plain(x.line_total)} ج.م`);\n  return [`طلب جديد رقم ${o.order_no}`, c.name ? `الاسم: ${c.name}` : '', c.phone ? `الهاتف: ${c.phone}` : '', c.governorate ? `العنوان: ${c.governorate} - ${c.city} - ${c.address}` : '', lines.length ? 'الأصناف:\\n' + lines.join('\\n') : '', o.total != null ? `الإجمالي: ${plain(o.total)} ج.م` : '', c.notes ? `ملاحظات: ${c.notes}` : ''].filter(Boolean).join('\\n');\n}\nfunction pgDone(no) {\n  nav(''); setTitle('تم استلام طلبك');\n  const o = lsGet('zh_last', null); const same = o && o.order_no === no;\n  const data = same ? o : { order_no: no };\n  view().innerHTML = `<div class=\"wrap sec\">${steps(4)}<div class=\"done fade\"><div class=\"ok\">${ic('check', 44)}</div><h1 class=\"page-t\">تم استلام طلبك بنجاح</h1>\n  <div class=\"no\">${esc(no)}</div><p>احتفظ برقم الطلب لمتابعته. سيتواصل معك فريق المبيعات لتأكيد الطلب والتوصيل.</p>\n  ${same ? `<p style=\"margin-top:8px\">إجمالي الطلب: <b style=\"color:var(--plum)\">${money(o.total)}</b></p>` : ''}\n  <div class=\"row\" style=\"justify-content:center;margin-top:20px\">\n  ${S.whatsapp ? `<a class=\"btn btn-w\" target=\"_blank\" rel=\"noopener\" href=\"${waBase()}?text=${encodeURIComponent(waMessage(data))}\">${ic('wa', 18)} إرسال تفاصيل الطلب عبر واتساب</a>` : ''}\n  <a class=\"btn btn-o\" href=\"#/account\">تتبع الطلب</a><a class=\"btn btn-p\" href=\"#/\">متابعة التسوق</a></div></div></div>`;\n}\n\n/* حسابي / تتبع الطلب */\nfunction pgAccount(q) {\n  nav('account'); setTitle('حسابي وتتبع الطلب');\n  const c = lsGet('zh_cust', {}), l = lsGet('zh_last', null);\n  view().innerHTML = `<div class=\"wrap sec\"><h1 class=\"page-t\" style=\"margin-bottom:16px\">حسابي وتتبع الطلب</h1><div class=\"cart-l\"><div>\n  <form class=\"card\" id=\"tf\"><h3>تتبع حالة طلبك</h3><div class=\"form\"><div class=\"f\"><label>رقم الطلب</label><input class=\"fi\" name=\"no\" placeholder=\"ZH-1001\" value=\"${esc(q.get('no') || (l ? l.order_no : ''))}\" style=\"direction:ltr;text-align:right\" required></div>\n  <div class=\"f\"><label>رقم الهاتف المسجّل بالطلب</label><input class=\"fi\" name=\"phone\" inputmode=\"tel\" value=\"${esc(c.phone || '')}\" required></div></div>\n  <p class=\"note warn\" id=\"terr\" style=\"margin-top:8px\"></p><button class=\"btn btn-p\" style=\"margin-top:10px\">عرض حالة الطلب</button></form>\n  <div id=\"tres\" style=\"margin-top:16px\"></div></div>\n  <aside class=\"card\"><h3>بياناتي المحفوظة</h3>${c.name ? `<div class=\"kv\"><span>الاسم</span><b>${esc(c.name)}</b></div><div class=\"kv\"><span>الهاتف</span><b>${esc(c.phone)}</b></div><div class=\"kv\"><span>العنوان</span><b>${esc(c.governorate || '')} - ${esc(c.city || '')}</b></div><button class=\"btn btn-o btn-sm btn-block\" style=\"margin-top:12px\" data-act=\"forget\">مسح بياناتي من هذا الجهاز</button>` : '<p class=\"note\">تُحفظ بياناتك على جهازك تلقائيًا بعد أول طلب لتسهيل الطلبات القادمة.</p>'}\n  <a class=\"btn btn-p btn-sm btn-block\" style=\"margin-top:10px\" href=\"#/products\">ابدأ طلبًا جديدًا</a></aside></div></div>`;\n}\nasync function track(form) {\n  const f = Object.fromEntries(new FormData(form)); const err = $('#terr'); err.textContent = '';\n  try {\n    const r = await api('/api/orders/track?' + new URLSearchParams({ no: f.no.trim(), phone: f.phone.trim() }));\n    const o = r.order;\n    $('#tres').innerHTML = `<div class=\"card fade\"><h3>طلب ${esc(o.order_no)} <span class=\"status st-${o.status}\">${ST[o.status] || o.status}</span></h3>\n    <p class=\"note\" style=\"margin-bottom:8px\">تاريخ الطلب: ${new Date(o.created_at.replace(' ', 'T') + 'Z').toLocaleString('ar-EG')}</p>\n    ${r.items.map((x) => `<div class=\"kv\"><span>${esc(x.name)}${x.option_text ? ` <small class=\"note\">(${esc(x.option_text)})</small>` : ''}<br><small class=\"note\">${num(x.qty)} × ${money(x.unit_price)}</small></span><b>${money(x.line_total)}</b></div>`).join('')}\n    <div class=\"kv t\"><span>الإجمالي</span><span>${money(o.total)}</span></div></div>`;\n  } catch (e) { err.textContent = e.message; $('#tres').innerHTML = ''; }\n}\n\n/* ---------- التوجيه ---------- */\nasync function route() {\n  const h = location.hash.slice(1) || '/';\n  const [path, qs] = h.split('?'); const q = new URLSearchParams(qs || '');\n  const seg = path.split('/').filter(Boolean);\n  window.scrollTo(0, 0);\n  document.body.dataset.page = seg[0] || 'home';\n  try {\n    if (!seg.length) return await pgHome();\n    switch (seg[0]) {\n      case 'categories': return pgCategories();\n      case 'products': return await pgProducts(q);\n      case 'product': return await pgProduct(Number(seg[1]));\n      case 'cart': return await pgCart();\n      case 'checkout': return await pgCheckout();\n      case 'done': return pgDone(decodeURIComponent(seg[1] || ''));\n      case 'account': return pgAccount(q);\n      case 'about': return pgAbout();\n      case 'contact': return pgContact();\n      default: location.hash = '#/';\n    }\n  } catch (e) { errBox(e.message || 'حدث خطأ'); }\n}\n\n/* ---------- الأحداث ---------- */\ndocument.addEventListener('click', (e) => {\n  const t = e.target.closest('[data-act]'); if (!t) return;\n  const a = t.dataset.act, i = Number(t.dataset.i);\n  if (a === 'menu') $('#nav').classList.toggle('open');\n  else if (a === 'top') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }\n  else if (a === 'quick') { const p = PR[t.dataset.id]; if (p) addToCart(p, p.min_qty); }\n  else if (a === 'more') { if (listState) { const q = new URLSearchParams(listState.q); q.set('page', listState.page + 1); pgProducts(q, true); } }\n  else if (a === 'gal') { $('#gm').innerHTML = `<img src=\"/img/${t.dataset.src}\" alt=\"\">`; document.querySelectorAll('.gal-t button').forEach((b) => b.classList.toggle('on', b === t)); }\n  else if (a === 'qm') { pdSet(pdQty() - 1); } else if (a === 'qp') { pdSet(pdQty() + 1); }\n  else if (a === 'carton') { pdSet(pdQty() + Number(t.dataset.n)); }\n  else if (a === 'add') {\n    const p = PR[t.dataset.id]; const opts = {};\n    document.querySelectorAll('[data-opt]').forEach((s) => { if (s.value) opts[s.dataset.opt] = s.value; });\n    addToCart(p, pdQty(), opts);\n  }\n  else if (a === 'cm') setLineQty(i, cart[i].qty - 1);\n  else if (a === 'cp') setLineQty(i, cart[i].qty + 1);\n  else if (a === 'rm') { cart.splice(i, 1); saveCart(); drawCart(); }\n  else if (a === 'clear') { if (confirm('هل تريد تفريغ السلة بالكامل؟')) { cart = []; saveCart(); drawCart(); } }\n  else if (a === 'forget') { localStorage.removeItem('zh_cust'); localStorage.removeItem('zh_last'); toast('تم مسح بياناتك من هذا الجهاز', 'ok'); pgAccount(new URLSearchParams()); }\n});\nlet sugT = 0, sugSeq = 0;\ndocument.addEventListener('input', (e) => {\n  if (e.target.id === 'qi') return pdUpdate();\n  if (e.target.matches('#sf [name=q]')) {\n    clearTimeout(sugT); const q = e.target.value.trim(), box = $('#sug');\n    if (q.length < 2) { box.hidden = true; return; }\n    const seq = ++sugSeq;\n    sugT = setTimeout(async () => {\n      try {\n        const r = await api('/api/products?' + new URLSearchParams({ q, limit: 6, sort: 'popular' }));\n        if (seq !== sugSeq) return;\n        box.innerHTML = r.products.length ? r.products.map((p) => `<a href=\"#/product/${p.id}\"><i>${p.image_id ? `<img src=\"/img/${p.image_id}\" alt=\"\">` : catIcon(p.category_id)}</i><span>${esc(p.name)}<small>${esc(p.code || '')}</small></span><b>${money(basePrice(p))}</b></a>`).join('') + `<a class=\"all\" href=\"#/products?q=${encodeURIComponent(q)}\">عرض كل النتائج ←</a>` : '<p>لا توجد نتائج مطابقة</p>';\n        box.hidden = false;\n      } catch { box.hidden = true; }\n    }, 250);\n  }\n});\ndocument.addEventListener('click', (e) => { const b = $('#sug'); if (b && !e.target.closest('#sf')) b.hidden = true; else if (b && e.target.closest('#sug a')) b.hidden = true; });\ndocument.addEventListener('change', (e) => {\n  const t = e.target;\n  if (t.dataset && t.dataset.actIn === 'cq') setLineQty(Number(t.dataset.i), t.value);\n  if (t.id === 'qi') { const p = PR[$('#addb').dataset.id]; if (pdQty() < p.min_qty) $('#qi').value = p.min_qty; pdUpdate(); }\n});\ndocument.addEventListener('submit', (e) => {\n  const f = e.target;\n  if (f.id === 'sf') { e.preventDefault(); const q = f.q.value.trim(); if (q) location.hash = '#/products?q=' + encodeURIComponent(q); }\n  else if (f.id === 'ff') { e.preventDefault(); const q = new URLSearchParams(location.hash.split('?')[1] || ''); for (const [k, v] of new FormData(f)) { if (String(v).trim()) q.set(k, String(v).trim()); else q.delete(k); } q.delete('page'); location.hash = '#/products?' + q; }\n  else if (f.id === 'of') { e.preventDefault(); submitOrder(f); }\n  else if (f.id === 'tf') { e.preventDefault(); track(f); }\n});\nwindow.addEventListener('hashchange', route);\n\n/* ---------- الإقلاع ---------- */\n(async () => {\n  try {\n    const d = await api('/api/bootstrap');\n    S = d.settings; CATS = d.categories; BANNERS = d.banners;\n  } catch (e) {\n    $('#root').innerHTML = `<div class=\"boot\">${esc(e.message)}<br><br><button class=\"btn btn-p\" id=\"retry\">إعادة المحاولة</button></div>`; $('#retry').onclick = () => location.reload(); return;\n  }\n  shell(); route();\n})();\n})();\n";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/css/store.css') return new Response(STOREFRONT_CSS, { headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-cache' } });
    if (req.method === 'GET' && url.pathname === '/js/store.js') return new Response(STOREFRONT_JS, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache' } });
    const p = url.pathname;
    try {
      if (p.startsWith('/img/')) {
        const id = Number(p.slice(5));
        if (!Number.isInteger(id) || id < 1) return new Response('Not found', { status: 404 });
        return await serveImage(env, id);
      }
      if (p.startsWith('/api/admin/') || p === '/api/admin') return await adminRoute(req, env, url);
      if (p.startsWith('/api/')) return await publicRoute(req, env, url);
      return env.ASSETS.fetch(req);
    } catch (e) {
      if (e instanceof HttpError) return J({ error: e.message }, e.status);
      console.error(e && e.stack ? e.stack : e);
      return J({ error: 'حدث خطأ غير متوقع، حاول مرة أخرى' }, 500);
    }
  },
};
