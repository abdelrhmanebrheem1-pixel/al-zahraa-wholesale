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
  const ids = rows.map((r) => r.id);
  const t = (await env.DB.prepare(
    `SELECT product_id,min_qty,price FROM tiers WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY min_qty`
  ).bind(...ids).all()).results;
  return rows.map((r) => shape(r, t.filter((x) => x.product_id === r.id).map(({ min_qty, price }) => ({ min_qty, price }))));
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
  const limit = Math.min(Math.max(parseInt(sp.get('limit') || '24', 10) || 24, 1), 100);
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

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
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
