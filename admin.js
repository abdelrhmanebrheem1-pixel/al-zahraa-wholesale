/* AL ZAHRAA WHOLESALE — لوحة الإدارة */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
const num = (n) => nf.format(n ?? 0);
const money = (n) => nf.format(n ?? 0) + ' ج.م';
const toLatin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
const when = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const ST = { new: 'جديد', processing: 'قيد التجهيز', shipped: 'تم الشحن', completed: 'مكتمل', cancelled: 'ملغي' };
const badge = (s) => `<span class="badge st-${s}">${ST[s] || s}</span>`;

function toast(m, t = '') {
  const e = document.createElement('div'); e.className = 'toast ' + t; e.textContent = m;
  $('#toasts').appendChild(e); setTimeout(() => e.remove(), 3500);
}
async function api(path, { method = 'GET', json, body, headers = {} } = {}) {
  let r;
  try {
    r = await fetch('/api/admin' + path, {
      method, credentials: 'same-origin', body: json ? JSON.stringify(json) : body,
      headers: { 'x-requested-with': 'fetch', ...(json ? { 'content-type': 'application/json' } : {}), ...headers },
    });
  } catch { throw new Error('تعذر الاتصال بالخادم'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login' && path !== '/me') { showLogin(); throw new Error(d.error || 'انتهت الجلسة، سجّل الدخول'); }
  if (!r.ok) throw new Error(d.error || 'حدث خطأ');
  return d;
}

/* ---------- الصور ---------- */
async function resizeImage(file, max = 1400, type = 'image/jpeg') {
  let src;
  try { src = await createImageBitmap(file); } catch {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('تعذر قراءة الصورة')); im.src = URL.createObjectURL(file); });
  }
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
  let scale = Math.min(1, max / Math.max(w0, h0));
  for (let attempt = 0; attempt < 5; attempt++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * scale)); c.height = Math.max(1, Math.round(h0 * scale));
    const x = c.getContext('2d');
    if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(src, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, type, attempt ? 0.7 : 0.86));
    if (blob && blob.size <= 1100000) return blob;
    scale *= 0.75;
  }
  throw new Error('الصورة كبيرة جدًا حتى بعد التصغير');
}
async function uploadFile(file, max, type) {
  if (!/^image\//.test(file.type)) throw new Error('الملف ليس صورة');
  const blob = await resizeImage(file, max, type);
  const r = await api('/upload', { method: 'POST', body: blob, headers: { 'content-type': blob.type } });
  return r.id;
}
function chooseFiles(multiple) {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = !!multiple;
    i.onchange = () => res([...i.files]); i.click();
  });
}
const imgField = (name, id, opts = {}) => `<div class="imgf" data-img="${name}" data-max="${opts.max || 1400}" data-type="${opts.type || 'image/jpeg'}">
  <div class="imgp">${id ? `<img src="/img/${id}" alt="">` : 'لا توجد صورة'}</div><input type="hidden" name="${name}" value="${id || ''}">
  <div class="acts"><button type="button" class="btn btn-o btn-sm" data-up>📷 رفع / تصوير</button><button type="button" class="btn btn-d btn-sm" data-clr>إزالة</button></div></div>`;
const galField = (ids) => `<div data-gal><div class="gal-list">${ids.map(galThumb).join('')}</div><button type="button" class="btn btn-o btn-sm" data-gal-add>📷 إضافة صور (من الهاتف أو الجهاز)</button><div class="muted" style="font-size:12px;margin-top:4px">أول صورة هي الصورة الرئيسية. اضغط ★ لجعل صورة رئيسية.</div></div>`;
const galThumb = (id) => `<div class="gt" data-id="${id}"><img src="/img/${id}" alt=""><button type="button" class="x" data-gal-rm aria-label="حذف">×</button><button type="button" class="m" data-gal-main aria-label="رئيسية">★</button></div>`;
function markMain(g) { $$('.gt', g).forEach((t, i) => t.classList.toggle('main', i === 0)); }

/* ---------- نافذة منبثقة ---------- */
function modal(title, html, { onSubmit, submitText = 'حفظ', wide = false, footer = true } = {}) {
  const ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<form class="md ${wide ? 'wide' : ''}" novalidate><div class="md-h"><h3>${esc(title)}</h3><button type="button" data-close aria-label="إغلاق">×</button></div>
    <div class="md-b">${html}<p class="err" data-err></p></div>
    ${footer ? `<div class="md-f"><button type="button" class="btn btn-o" data-close>إلغاء</button>${onSubmit ? `<button class="btn btn-p" data-sub>${submitText}</button>` : ''}</div>` : ''}</form>`;
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  const close = () => { ov.remove(); document.body.style.overflow = ''; };
  ov.addEventListener('mousedown', (e) => { if (e.target === ov && !onSubmit) close(); });
  ov.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-close')) return close();
    const f = $('form', ov);
    if (t.hasAttribute('data-up')) { const box = t.closest('.imgf'); const [file] = await chooseFiles(false); if (!file) return; box.classList.add('up-busy'); try { const id = await uploadFile(file, Number(box.dataset.max), box.dataset.type); $('input', box).value = id; $('.imgp', box).innerHTML = `<img src="/img/${id}" alt="">`; } catch (er) { toast(er.message, 'err'); } box.classList.remove('up-busy'); }
    else if (t.hasAttribute('data-clr')) { const box = t.closest('.imgf'); $('input', box).value = ''; $('.imgp', box).textContent = 'لا توجد صورة'; }
    else if (t.hasAttribute('data-gal-add')) { const g = t.closest('[data-gal]'); const files = await chooseFiles(true); if (!files.length) return; g.classList.add('up-busy'); for (const file of files.slice(0, 10)) { try { const id = await uploadFile(file, 1400, 'image/jpeg'); if ($$('.gt', g).length >= 10) break; $('.gal-list', g).insertAdjacentHTML('beforeend', galThumb(id)); } catch (er) { toast(er.message, 'err'); } } markMain(g); g.classList.remove('up-busy'); }
    else if (t.hasAttribute('data-gal-rm')) { const g = t.closest('[data-gal]'); t.closest('.gt').remove(); markMain(g); }
    else if (t.hasAttribute('data-gal-main')) { const g = t.closest('[data-gal]'); $('.gal-list', g).prepend(t.closest('.gt')); markMain(g); }
    else if (t.hasAttribute('data-tier-add')) { t.previousElementSibling.insertAdjacentHTML('beforeend', tierRow()); }
    else if (t.hasAttribute('data-tier-rm')) { t.closest('.tr').remove(); }
    else if (t.hasAttribute('data-sub') && onSubmit) {
      e.preventDefault(); const err = $('[data-err]', ov); err.textContent = ''; t.disabled = true;
      try { const r = await onSubmit(f, ov); if (r !== false) close(); } catch (er) { err.textContent = er.message; $('.md', ov).scrollTo?.(0, 0); }
      t.disabled = false;
    }
  });
  $('form', ov).addEventListener('submit', (e) => e.preventDefault());
  $$('[data-gal]', ov).forEach(markMain);
  return { ov, close };
}
const confirmBox = (msg) => confirm(msg);

/* ---------- الدخول ---------- */
function showLogin() {
  document.body.style.overflow = '';
  $('#app').innerHTML = `<div class="login"><form id="lf"><div class="lm">Z</div><h1>لوحة تحكم الزهراء</h1><p class="s">AL ZAHRAA WHOLESALE — تسجيل دخول الإدارة</p>
  <div class="f" style="margin-bottom:10px"><label>اسم المستخدم</label><input class="fi" name="username" value="admin" autocomplete="username" required></div>
  <div class="f" style="margin-bottom:6px"><label>كلمة المرور</label><input class="fi" type="password" name="password" autocomplete="current-password" required autofocus></div>
  <p class="err" id="le"></p><button class="btn btn-p" style="width:100%;margin-top:6px">دخول</button></form></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, b = $('button', f); $('#le').textContent = ''; b.disabled = true;
    try { await api('/login', { method: 'POST', json: { username: f.username.value.trim(), password: f.password.value } }); await boot(); }
    catch (er) { $('#le').textContent = er.message; b.disabled = false; }
  };
}

/* ---------- الهيكل ---------- */
const VIEWS = {
  dashboard: ['📊', 'الإحصائيات', vDash], orders: ['🧾', 'الطلبات', vOrders], products: ['📦', 'المنتجات', vProducts],
  categories: ['🗂️', 'الأقسام', vCats], banners: ['🏷️', 'البانرات والعروض', vBanners], customers: ['👥', 'العملاء', vCustomers],
  settings: ['⚙️', 'إعدادات الموقع', vSettings], security: ['🔐', 'الأمان', vSecurity],
};
let me = '';
function layout() {
  $('#app').innerHTML = `<div class="lay"><aside class="side"><div class="brand"><i>Z</i><span>الزهراء — الإدارة</span></div>
  ${Object.entries(VIEWS).map(([k, [i, t]]) => `<a href="#/${k}" data-v="${k}"><i>${i}</i><span>${t}</span></a>`).join('')}
  <div class="sp"></div><a href="/" target="_blank" rel="noopener"><i>🌐</i><span>عرض المتجر</span></a><a href="#" class="out" id="lo"><i>🚪</i><span>تسجيل الخروج</span></a></aside>
  <main class="main" id="main"></main></div>`;
  $('#lo').onclick = async (e) => { e.preventDefault(); try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ } showLogin(); };
}
async function route() {
  if (!$('#main')) return;
  const k = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  const v = VIEWS[k] || VIEWS.dashboard; const key = VIEWS[k] ? k : 'dashboard';
  $$('.side a[data-v]').forEach((a) => a.classList.toggle('on', a.dataset.v === key));
  $('#main').innerHTML = `<div class="top"><h1>${v[0]} ${v[1]}</h1><span class="who">مرحبًا ${esc(me)}</span></div><div id="vb"><div class="boot">جارٍ التحميل…</div></div>`;
  try { await v[2]($('#vb')); } catch (e) { if ($('#vb')) $('#vb').innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}
async function boot() {
  try { const r = await api('/me'); me = r.username; } catch { return showLogin(); }
  layout(); route();
}
window.addEventListener('hashchange', route);
function labelTables() {
  $$('table:not([data-lab])').forEach((t) => {
    const hs = $$('thead th', t).map((h) => h.textContent.trim());
    if (!hs.length || !$('tbody tr', t)) return;
    $$('tbody tr', t).forEach((tr) => $$('td', tr).forEach((td, i) => { if (hs[i]) td.dataset.l = hs[i]; }));
    t.dataset.lab = '1';
  });
}
let labT = 0;
new MutationObserver(() => { clearTimeout(labT); labT = setTimeout(labelTables, 30); }).observe(document.body, { childList: true, subtree: true });

/* ---------- الإحصائيات ---------- */
async function vDash(el) {
  const s = await api('/stats'); const o = s.orders;
  const max = Math.max(1, ...s.daily.map((d) => d.t));
  el.innerHTML = `<div class="stats">
    <div class="stat"><small>إجمالي الطلبات</small><b>${num(o.total)}</b></div>
    <div class="stat n"><small>الطلبات الجديدة</small><b>${num(o.new_c)}</b></div>
    <div class="stat p"><small>قيد التجهيز</small><b>${num(o.proc)}</b></div>
    <div class="stat d"><small>المكتملة</small><b>${num(o.done)}</b></div>
    <div class="stat g"><small>إجمالي المبيعات</small><b style="font-size:20px">${money(o.sales)}</b></div>
    <div class="stat"><small>عدد المنتجات</small><b>${num(s.products)}</b></div>
    <div class="stat"><small>عدد العملاء</small><b>${num(s.customers)}</b></div></div>
  <div class="card"><h3>حالة الطلبات</h3><div class="stl">${Object.entries(ST).map(([k, v]) => { const n = { new: o.new_c, processing: o.proc, shipped: o.ship, completed: o.done, cancelled: o.canc }[k]; return `<a href="#/orders" data-st="${k}" class="st-${k}"><b>${num(n)}</b><span>${v}</span></a>`; }).join('')}</div></div>
  <div class="two"><div class="card"><h3>المبيعات آخر 14 يومًا</h3>${s.daily.length ? `<div class="bars">${s.daily.map((d) => `<div title="${money(d.t)} — ${num(d.n)} طلب"><span style="height:${Math.max(3, (d.t / max) * 100)}%"></span>${d.d.slice(5)}</div>`).join('')}</div>` : '<p class="muted">لا توجد مبيعات في هذه الفترة</p>'}</div>
  <div class="card"><h3>🏆 الأكثر مبيعًا</h3>${s.top.length ? s.top.map((t, i) => `<div class="kv"><span><b class="rk">${i + 1}</b> ${esc(t.name)}</span><b>${num(t.qty)} قطعة</b></div>`).join('') : '<p class="muted">ستظهر هنا بعد أول طلب</p>'}</div></div>
  <div class="card"><h3>أحدث الطلبات</h3>${s.recent.length ? `<div class="tw"><table><thead><tr><th>الطلب</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${s.recent.map((r) => `<tr class="clk" data-o="${r.id}"><td><b>${esc(r.order_no)}</b></td><td>${esc(r.name)}</td><td>${money(r.total)}</td><td>${badge(r.status)}</td><td>${when(r.created_at)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا توجد طلبات بعد</p>'}</div>
  ${s.low.length ? `<div class="card"><h3>⚠️ منتجات مخزونها منخفض</h3>${s.low.map((p) => `<a class="kv lk" href="#/products" data-pq="${esc(p.code)}"><span>${esc(p.name)} <small class="muted">${esc(p.code)}</small></span><b>${num(p.stock)}</b></a>`).join('')}</div>` : ''}
  ${s.hidden || s.out ? `<p class="muted" style="font-size:13px">منتجات مخفية: <b>${num(s.hidden)}</b> · منتجات نفد مخزونها: <b>${num(s.out)}</b></p>` : ''}`;
  $$('[data-o]', el).forEach((r) => (r.onclick = () => orderModal(r.dataset.o)));
  $$('[data-st]', el).forEach((a) => (a.onclick = () => { oState = { q: '', status: a.dataset.st, page: 1 }; }));
  $$('[data-pq]', el).forEach((a) => (a.onclick = () => { pState = { q: a.dataset.pq, cat: '', page: 1 }; }));
}

/* ---------- الطلبات ---------- */
let oState = { status: '', q: '', page: 1 };
async function vOrders(el) {
  el.innerHTML = `<div class="tabs" id="otabs"></div><div class="tb"><input class="fi" id="oq" placeholder="بحث برقم الطلب أو الهاتف أو الاسم" value="${esc(oState.q)}"><button class="btn btn-p" id="ob">بحث</button></div><div id="ol"></div>`;
  const load = async () => {
    const r = await api('/orders?' + new URLSearchParams({ status: oState.status, q: oState.q, page: oState.page }));
    const all = Object.values(r.counts || {}).reduce((a, b) => a + b, 0);
    $('#otabs').innerHTML = [['', 'الكل', all], ...Object.entries(ST).map(([k, v]) => [k, v, (r.counts || {})[k] || 0])].map(([k, v, n]) => `<button class="${oState.status === k ? 'on' : ''}" data-ts="${k}">${v} <i>${num(n)}</i></button>`).join('');
    $$('[data-ts]', el).forEach((b) => (b.onclick = () => { oState = { ...oState, status: b.dataset.ts, page: 1 }; load(); }));
    $('#ol').innerHTML = r.orders.length ? `<div class="tw"><table><thead><tr><th>رقم الطلب</th><th>العميل</th><th>الهاتف</th><th>المحافظة</th><th>الإجمالي</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${r.orders.map((x) => `<tr class="clk" data-o="${x.id}"><td><b>${esc(x.order_no)}</b></td><td>${esc(x.name)}</td><td dir="ltr" style="text-align:right">${esc(x.phone)}</td><td>${esc(x.governorate)}</td><td>${money(x.total)}</td><td>${badge(x.status)}</td><td>${when(x.created_at)}</td></tr>`).join('')}</tbody></table></div>
    <div class="pg"><button class="btn btn-o btn-sm" id="pp" ${r.page <= 1 ? 'disabled' : ''}>السابق</button><span class="muted">صفحة ${num(r.page)} من ${num(r.pages)} · ${num(r.total)} طلب</span><button class="btn btn-o btn-sm" id="pn" ${r.page >= r.pages ? 'disabled' : ''}>التالي</button></div>` : '<div class="card muted">لا توجد طلبات مطابقة</div>';
    $$('[data-o]', el).forEach((t) => (t.onclick = () => orderModal(t.dataset.o, load)));
    $('#pp')?.addEventListener('click', () => { oState.page--; load(); }); $('#pn')?.addEventListener('click', () => { oState.page++; load(); });
  };
  const go = () => { oState = { ...oState, q: $('#oq').value.trim(), page: 1 }; load(); };
  $('#ob').onclick = go; $('#oq').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  await load();
}
async function orderModal(id, reload) {
  const { order: o, items } = await api('/orders/' + id).catch((e) => { toast(e.message, 'err'); return {}; });
  if (!o) return;
  const wa = (p) => { p = String(p).replace(/\D/g, ''); return 'https://wa.me/' + (p.startsWith('0') ? '20' + p.slice(1) : p); };
  const m = modal('طلب ' + o.order_no, `<div class="kv"><span>الحالة</span><span><select class="fi" id="ost" style="width:auto">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></span></div>
  <div class="kv"><span>التاريخ</span><b>${when(o.created_at)}</b></div>
  <div class="sec-t">بيانات العميل</div>
  <div class="kv"><span>الاسم</span><b>${esc(o.name)}</b></div><div class="kv"><span>الهاتف</span><b dir="ltr">${esc(o.phone)}</b></div>
  <div class="kv"><span>المحافظة / المدينة</span><b>${esc(o.governorate)} — ${esc(o.city)}</b></div><div class="kv"><span>العنوان</span><b>${esc(o.address)}</b></div>
  ${o.notes ? `<div class="kv"><span>ملاحظات</span><b>${esc(o.notes)}</b></div>` : ''}
  <div class="sec-t">المنتجات</div><div class="tw"><table style="min-width:420px"><thead><tr><th>المنتج</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>
  ${items.map((i) => `<tr><td>${esc(i.name)}${i.option_text ? `<br><small class="muted">${esc(i.option_text)}</small>` : ''}<br><small class="muted">${esc(i.code || '')}</small></td><td>${num(i.qty)}</td><td>${money(i.unit_price)}</td><td>${money(i.line_total)}</td></tr>`).join('')}</tbody></table></div>
  <div class="kv" style="font-size:18px;font-weight:800;color:var(--plum);border:0;margin-top:8px"><span>الإجمالي</span><span>${money(o.total)}</span></div>
  <div class="acts" style="margin-top:14px"><button type="button" class="btn btn-p btn-sm" id="oprint">🖨️ طباعة الفاتورة</button><a class="btn btn-o btn-sm" target="_blank" rel="noopener" href="${wa(o.phone)}">💬 واتساب العميل</a><a class="btn btn-o btn-sm" href="tel:${esc(o.phone)}">📞 اتصال</a><button type="button" class="btn btn-d btn-sm" id="odel">حذف الطلب</button></div>`,
  { wide: true, footer: false });
  $('#ost', m.ov).onchange = async (e) => { try { await api(`/orders/${id}/status`, { method: 'PUT', json: { status: e.target.value } }); toast('تم تحديث حالة الطلب', 'ok'); reload && reload(); } catch (er) { toast(er.message, 'err'); } };
  $('#oprint', m.ov).onclick = () => printInvoice(o, items);
  $('#odel', m.ov).onclick = async () => { if (!confirmBox(`حذف الطلب ${o.order_no} نهائيًا؟ سيُعاد المخزون إن لم يكن ملغيًا.`)) return; try { await api('/orders/' + id, { method: 'DELETE' }); toast('تم حذف الطلب', 'ok'); m.close(); reload ? reload() : route(); } catch (er) { toast(er.message, 'err'); } };
}
async function printInvoice(o, items) {
  const { settings: s } = await api('/settings');
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${esc(o.order_no)}</title>
  <style>*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;margin:0;padding:24px;color:#222;font-size:14px}h1{margin:0;color:#5d3380;font-size:26px}.h{display:flex;justify-content:space-between;border-bottom:3px solid #b98b2f;padding-bottom:12px;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;margin:14px 0}th,td{border:1px solid #ccc;padding:8px;text-align:right}th{background:#f1e9f7}.t{font-size:18px;font-weight:bold;text-align:left;margin-top:8px}.s{color:#666;font-size:12px}.g{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;margin-bottom:10px}@media print{body{padding:0}}</style></head><body>
  <div class="h"><div><h1>${esc(s.store_name)}</h1><div class="s">${esc(s.store_name_en)} — ${esc(s.tagline)}</div><div class="s">${esc(s.phone)} ${esc(s.address)}</div></div><div style="text-align:left"><b>فاتورة طلب</b><br><span dir="ltr">${esc(o.order_no)}</span><br><span class="s">${when(o.created_at)}</span></div></div>
  <div class="g"><div><b>العميل:</b> ${esc(o.name)}</div><div><b>الهاتف:</b> <span dir="ltr">${esc(o.phone)}</span></div><div><b>المحافظة:</b> ${esc(o.governorate)} — ${esc(o.city)}</div><div><b>العنوان:</b> ${esc(o.address)}</div></div>
  ${o.notes ? `<div><b>ملاحظات:</b> ${esc(o.notes)}</div>` : ''}
  <table><thead><tr><th>#</th><th>المنتج</th><th>الكمية</th><th>سعر القطعة</th><th>الإجمالي</th></tr></thead><tbody>${items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}${i.option_text ? ` (${esc(i.option_text)})` : ''}</td><td>${num(i.qty)}</td><td>${money(i.unit_price)}</td><td>${money(i.line_total)}</td></tr>`).join('')}</tbody></table>
  <div class="t">الإجمالي: ${money(o.total)}</div><p class="s" style="text-align:center;margin-top:30px">${esc(s.footer_text)} — شكرًا لتعاملكم معنا</p></body></html>`;
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(fr);
  fr.onload = () => { setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch { toast('تعذرت الطباعة', 'err'); } setTimeout(() => fr.remove(), 2000); }, 250); };
  fr.srcdoc = html;
}

/* ---------- المنتجات ---------- */
let pState = { q: '', cat: '', status: '', page: 1 }; let CATS = [];
async function vProducts(el) {
  CATS = (await api('/categories')).categories;
  el.innerHTML = `<div class="tb"><input class="fi" id="pq" placeholder="بحث بالاسم أو الكود" value="${esc(pState.q)}"><select class="fi" id="pc" style="max-width:220px"><option value="">كل الأقسام</option>${CATS.map((c) => `<option value="${c.id}" ${String(c.id) === pState.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
  <select class="fi" id="ps" style="max-width:160px"><option value="">كل الحالات</option><option value="hidden" ${pState.status === 'hidden' ? 'selected' : ''}>المخفية فقط</option></select><button class="btn btn-o" id="pb">بحث</button><button class="btn btn-p" id="pa">+ إضافة منتج</button></div><div id="pl"></div>`;
  const load = async () => {
    const r = await api('/products?' + new URLSearchParams({ q: pState.q, cat: pState.cat, status: pState.status || '', page: pState.page, limit: 30, sort: 'new' }));
    $('#pl').innerHTML = r.products.length ? `<div class="tw"><table><thead><tr><th>المنتج</th><th>القسم</th><th>السعر</th><th>الحد الأدنى</th><th>المخزون</th><th>الظهور</th><th></th></tr></thead><tbody>
    ${r.products.map((p) => `<tr><td><div class="pn"><div class="th">${p.image_id ? `<img src="/img/${p.image_id}" alt="">` : '📦'}</div><div><b>${esc(p.name)}</b><small>${esc(p.code || '')}${p.tiers.length ? ` · ${num(p.tiers.length)} شرائح` : ''}</small></div></div></td>
    <td>${esc(p.category_name || '—')}</td><td>${money(p.price)}${p.sale_price != null ? `<br><small style="color:var(--rose)">عرض ${money(p.sale_price)}</small>` : ''}</td><td>${num(p.min_qty)}</td>
    <td><input class="fi stk ${p.stock != null && p.stock <= 20 ? 'low' : ''}" data-stk="${p.id}" inputmode="numeric" value="${p.stock ?? ''}" placeholder="∞" aria-label="المخزون" title="اتركه فارغًا لمخزون غير محدود"> ${!p.in_stock ? '<span class="badge st-cancelled">نفد</span>' : ''}</td>
    <td><label class="sw"><input type="checkbox" data-tg="${p.id}" ${p.active ? 'checked' : ''}> ${p.active ? 'ظاهر' : 'مخفي'}</label></td>
    <td><div class="acts"><button class="btn btn-o btn-sm" data-ed="${p.id}">تعديل</button><button class="btn btn-d btn-sm" data-dl="${p.id}" data-nm="${esc(p.name)}">حذف</button></div></td></tr>`).join('')}</tbody></table></div>
    <div class="pg"><button class="btn btn-o btn-sm" id="pp" ${r.page <= 1 ? 'disabled' : ''}>السابق</button><span class="muted">صفحة ${num(r.page)} من ${num(r.pages)} · ${num(r.total)} منتج</span><button class="btn btn-o btn-sm" id="pn" ${r.page >= r.pages ? 'disabled' : ''}>التالي</button></div>` : '<div class="card muted">لا توجد منتجات. اضغط «إضافة منتج» للبدء.</div>';
    $$('[data-ed]', el).forEach((b) => (b.onclick = () => productForm(b.dataset.ed, load)));
    $$('[data-dl]', el).forEach((b) => (b.onclick = async () => { if (!confirmBox(`حذف المنتج "${b.dataset.nm}" نهائيًا؟`)) return; try { await api('/products/' + b.dataset.dl, { method: 'DELETE' }); toast('تم حذف المنتج', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } }));
    $$('[data-stk]', el).forEach((i) => (i.onchange = async () => { const v = toLatin(i.value.trim()); try { await api('/products/' + i.dataset.stk, { method: 'PATCH', json: { stock: v === '' ? null : v } }); toast('تم تحديث المخزون', 'ok'); i.classList.toggle('low', v !== '' && Number(v) <= 20); } catch (e) { toast(e.message, 'err'); load(); } }));
    $$('[data-tg]', el).forEach((c) => (c.onchange = async () => { try { await api('/products/' + c.dataset.tg, { method: 'PATCH', json: { active: c.checked } }); toast(c.checked ? 'المنتج ظاهر الآن' : 'تم إخفاء المنتج', 'ok'); load(); } catch (e) { toast(e.message, 'err'); c.checked = !c.checked; } }));
    $('#pp')?.addEventListener('click', () => { pState.page--; load(); }); $('#pn')?.addEventListener('click', () => { pState.page++; load(); });
  };
  const go = () => { pState = { q: $('#pq').value.trim(), cat: $('#pc').value, status: $('#ps').value, page: 1 }; load(); };
  $('#pb').onclick = go; $('#pc').onchange = go; $('#ps').onchange = go; $('#pq').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  $('#pa').onclick = () => productForm(null, load);
  await load();
}
const tierRow = (t = {}) => `<div class="tr"><input class="fi" inputmode="numeric" placeholder="من كمية (مثال 50)" data-tq value="${t.min_qty ?? ''}"><input class="fi" inputmode="decimal" placeholder="سعر القطعة" data-tp value="${t.price ?? ''}"><button type="button" class="btn btn-d btn-sm" data-tier-rm>×</button></div>`;
async function productForm(id, reload) {
  if (!CATS.length) CATS = (await api('/categories')).categories;
  const p = id ? await api('/products/' + id) : { name: '', code: '', description: '', category_id: '', price: '', sale_price: null, min_qty: 1, pack_size: null, stock: null, in_stock: 1, active: 1, featured: 0, is_offer: 0, options: [], images: [], tiers: [] };
  const optsTxt = (p.options || []).map((o) => `${o.name}: ${o.values.join('، ')}`).join('\n');
  modal(id ? 'تعديل منتج' : 'إضافة منتج', `<div class="fg">
  <div class="f w"><label>اسم المنتج *</label><input class="fi" name="name" maxlength="200" value="${esc(p.name)}"></div>
  <div class="f"><label>كود المنتج</label><input class="fi" name="code" maxlength="40" value="${esc(p.code || '')}" placeholder="يُولَّد تلقائيًا"></div>
  <div class="f"><label>القسم</label><select class="fi" name="category_id"><option value="">بدون قسم</option>${CATS.map((c) => `<option value="${c.id}" ${p.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
  <div class="f w"><label>وصف مختصر</label><textarea class="fi" name="description" rows="2" maxlength="600">${esc(p.description)}</textarea></div>
  <div class="f"><label>سعر الجملة (ج.م) *</label><input class="fi" name="price" inputmode="decimal" value="${p.price}"></div>
  <div class="f"><label>سعر العرض (اختياري)</label><input class="fi" name="sale_price" inputmode="decimal" value="${p.sale_price ?? ''}"><small>يجب أن يكون أقل من سعر الجملة</small></div>
  <div class="f"><label>أقل كمية للطلب *</label><input class="fi" name="min_qty" inputmode="numeric" value="${p.min_qty}"></div>
  <div class="f"><label>عدد القطع في العبوة / الكرتونة</label><input class="fi" name="pack_size" inputmode="numeric" value="${p.pack_size ?? ''}"></div>
  <div class="f"><label>المخزون المتاح</label><input class="fi" name="stock" inputmode="numeric" value="${p.stock ?? ''}"><small>اتركه فارغًا لمخزون غير محدود</small></div></div>
  <div class="chk"><label class="sw"><input type="checkbox" name="in_stock" ${p.in_stock ? 'checked' : ''}> متوفر</label><label class="sw"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> ظاهر في المتجر</label><label class="sw"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}> منتج مميز</label><label class="sw"><input type="checkbox" name="is_offer" ${p.is_offer ? 'checked' : ''}> ضمن العروض</label></div>
  <div class="sec-t">صور المنتج</div>${galField(p.images || [])}
  <div class="sec-t">أسعار الكميات (جملة)</div><div class="muted" style="font-size:12px;margin-bottom:6px">مثال: من 12 قطعة بسعر 30، ومن 50 قطعة بسعر 27</div><div data-tiers>${(p.tiers || []).map(tierRow).join('')}</div><button type="button" class="btn btn-o btn-sm" data-tier-add>+ إضافة شريحة سعرية</button>
  <div class="sec-t">خيارات المنتج (أحجام / ألوان / ...)</div><textarea class="fi" name="options" rows="3" placeholder="الحجم: 50 مل، 100 مل&#10;اللون: أحمر، وردي">${esc(optsTxt)}</textarea><div class="muted" style="font-size:12px">سطر لكل خيار بالشكل: الاسم: قيمة1، قيمة2</div>`,
  { wide: true, onSubmit: async (f, ov) => {
    const v = (n) => f.elements[n].value.trim();
    const options = v('options').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const i = l.search(/[:：]/); if (i < 1) throw new Error('صيغة الخيارات: الاسم: قيمة1، قيمة2');
      return { name: l.slice(0, i).trim(), values: l.slice(i + 1).split(/[،,]/).map((x) => x.trim()).filter(Boolean) };
    });
    const body = {
      name: v('name'), code: v('code'), description: v('description'), category_id: v('category_id') || null,
      price: toLatin(v('price')), sale_price: toLatin(v('sale_price')) || null, min_qty: toLatin(v('min_qty')) || 1,
      pack_size: toLatin(v('pack_size')) || null, stock: toLatin(v('stock')) === '' ? null : toLatin(v('stock')),
      in_stock: f.elements.in_stock.checked, active: f.elements.active.checked, featured: f.elements.featured.checked, is_offer: f.elements.is_offer.checked,
      options, images: $$('.gt', ov).map((t) => Number(t.dataset.id)),
      tiers: $$('.tr', ov).map((r) => ({ min_qty: toLatin($('[data-tq]', r).value.trim()), price: toLatin($('[data-tp]', r).value.trim()) })),
    };
    await api(id ? '/products/' + id : '/products', { method: id ? 'PUT' : 'POST', json: body });
    toast(id ? 'تم حفظ التعديلات' : 'تمت إضافة المنتج', 'ok'); reload && reload();
  } });
}

/* ---------- الأقسام ---------- */
async function vCats(el) {
  const draw = async () => {
    const { categories: cs } = await api('/categories');
    el.innerHTML = `<div class="tb"><button class="btn btn-p" id="ca">+ إضافة قسم</button><span class="muted">استخدم الأسهم لتغيير ترتيب ظهور الأقسام في المتجر</span></div>
    ${cs.length ? `<div class="tw"><table><thead><tr><th>القسم</th><th>المنتجات</th><th>الحالة</th><th>الترتيب</th><th></th></tr></thead><tbody>${cs.map((c, i) => `<tr><td><div class="pn"><div class="th">${c.image_id ? `<img src="/img/${c.image_id}" alt="">` : esc(c.icon || '🗂️')}</div><b>${esc(c.name)}</b></div></td><td>${num(c.n)}</td><td>${c.active ? '<span class="badge st-completed">ظاهر</span>' : '<span class="badge off">مخفي</span>'}</td>
    <td><div class="acts"><button class="btn btn-o btn-sm" data-mv="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>▲</button><button class="btn btn-o btn-sm" data-mv="${i}" data-d="1" ${i === cs.length - 1 ? 'disabled' : ''}>▼</button></div></td>
    <td><div class="acts"><button class="btn btn-o btn-sm" data-ec="${c.id}">تعديل</button><button class="btn btn-d btn-sm" data-dc="${c.id}" data-nm="${esc(c.name)}" data-n="${c.n}">حذف</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="card muted">لا توجد أقسام</div>'}`;
    $('#ca').onclick = () => catForm(null, draw);
    $$('[data-ec]', el).forEach((b) => (b.onclick = () => catForm(cs.find((c) => c.id === Number(b.dataset.ec)), draw)));
    $$('[data-dc]', el).forEach((b) => (b.onclick = async () => { if (!confirmBox(`حذف القسم "${b.dataset.nm}"؟` + (Number(b.dataset.n) ? `\nسيبقى ${b.dataset.n} منتج بدون قسم.` : ''))) return; try { await api('/categories/' + b.dataset.dc, { method: 'DELETE' }); toast('تم حذف القسم', 'ok'); draw(); } catch (e) { toast(e.message, 'err'); } }));
    $$('[data-mv]', el).forEach((b) => (b.onclick = async () => { const i = Number(b.dataset.mv), j = i + Number(b.dataset.d); const ids = cs.map((c) => c.id); [ids[i], ids[j]] = [ids[j], ids[i]]; try { await api('/categories/reorder', { method: 'POST', json: { ids } }); draw(); } catch (e) { toast(e.message, 'err'); } }));
  };
  await draw();
}
function catForm(c, reload) {
  modal(c ? 'تعديل قسم' : 'إضافة قسم', `<div class="fg"><div class="f w"><label>اسم القسم *</label><input class="fi" name="name" maxlength="80" value="${esc(c?.name || '')}"></div>
  <div class="f"><label>أيقونة (إيموجي) تظهر عند عدم وجود صورة</label><input class="fi" name="icon" maxlength="8" value="${esc(c?.icon || '')}" placeholder="💄"></div>
  <div class="f"><label>&nbsp;</label><label class="sw"><input type="checkbox" name="active" ${!c || c.active ? 'checked' : ''}> ظاهر في المتجر</label></div>
  <div class="f w"><label>صورة القسم</label>${imgField('image_id', c?.image_id, { max: 900 })}</div></div>`,
  { onSubmit: async (f) => {
    await api(c ? '/categories/' + c.id : '/categories', { method: c ? 'PUT' : 'POST', json: { name: f.name.value.trim(), icon: f.icon.value.trim(), image_id: f.image_id.value || null, active: f.active.checked } });
    toast('تم الحفظ', 'ok'); reload();
  } });
}

/* ---------- البانرات ---------- */
async function vBanners(el) {
  const draw = async () => {
    const { banners: bs } = await api('/banners');
    el.innerHTML = `<div class="tb"><button class="btn btn-p" id="ba">+ إضافة بانر / عرض</button></div>${bs.length ? `<div class="tw"><table><thead><tr><th>البانر</th><th>الرابط</th><th>الترتيب</th><th>الحالة</th><th></th></tr></thead><tbody>${bs.map((b) => `<tr><td><div class="pn"><div class="th">${b.image_id ? `<img src="/img/${b.image_id}" alt="">` : '🏷️'}</div><div><b>${esc(b.title)}</b><small>${esc(b.subtitle)}</small></div></div></td><td dir="ltr" style="text-align:right">${esc(b.link || '—')}</td><td>${num(b.sort_order)}</td><td>${b.active ? '<span class="badge st-completed">ظاهر</span>' : '<span class="badge off">مخفي</span>'}</td>
    <td><div class="acts"><button class="btn btn-o btn-sm" data-eb="${b.id}">تعديل</button><button class="btn btn-d btn-sm" data-db="${b.id}">حذف</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="card muted">لا توجد بانرات بعد</div>'}`;
    $('#ba').onclick = () => bannerForm(null, draw);
    $$('[data-eb]', el).forEach((b) => (b.onclick = () => bannerForm(bs.find((x) => x.id === Number(b.dataset.eb)), draw)));
    $$('[data-db]', el).forEach((b) => (b.onclick = async () => { if (!confirmBox('حذف هذا البانر؟')) return; try { await api('/banners/' + b.dataset.db, { method: 'DELETE' }); toast('تم الحذف', 'ok'); draw(); } catch (e) { toast(e.message, 'err'); } }));
  };
  await draw();
}
function bannerForm(b, reload) {
  modal(b ? 'تعديل بانر' : 'إضافة بانر', `<div class="fg"><div class="f w"><label>العنوان *</label><input class="fi" name="title" maxlength="120" value="${esc(b?.title || '')}"></div>
  <div class="f w"><label>نص فرعي</label><input class="fi" name="subtitle" maxlength="250" value="${esc(b?.subtitle || '')}"></div>
  <div class="f"><label>نص الزر</label><input class="fi" name="btn_text" maxlength="40" value="${esc(b?.btn_text || '')}" placeholder="شاهد العروض"></div>
  <div class="f"><label>الرابط</label><input class="fi" name="link" dir="ltr" maxlength="200" value="${esc(b?.link || '')}" placeholder="#/products?offer=1"><small>أمثلة: #/products?offer=1 أو #/products?cat=3</small></div>
  <div class="f"><label>الترتيب</label><input class="fi" name="sort_order" inputmode="numeric" value="${b?.sort_order ?? 0}"></div>
  <div class="f"><label>&nbsp;</label><label class="sw"><input type="checkbox" name="active" ${!b || b.active ? 'checked' : ''}> ظاهر</label></div>
  <div class="f w"><label>صورة البانر (اختيارية — بدونها تظهر خلفية ملونة)</label>${imgField('image_id', b?.image_id, { max: 1400 })}</div></div>`,
  { onSubmit: async (f) => {
    await api(b ? '/banners/' + b.id : '/banners', { method: b ? 'PUT' : 'POST', json: { title: f.title.value.trim(), subtitle: f.subtitle.value.trim(), btn_text: f.btn_text.value.trim(), link: f.link.value.trim(), sort_order: toLatin(f.sort_order.value) || 0, image_id: f.image_id.value || null, active: f.active.checked } });
    toast('تم الحفظ', 'ok'); reload();
  } });
}

/* ---------- العملاء ---------- */
async function vCustomers(el) {
  const q = el.dataset.q || '';
  const { customers: cs } = await api('/customers?' + new URLSearchParams({ q }));
  const head = `<div class="tb"><input class="fi" id="cq" placeholder="بحث بالاسم أو الهاتف" value="${esc(q)}"><button class="btn btn-p" id="cb">بحث</button></div>`;
  el.innerHTML = head + (cs.length ? `<div class="tw"><table><thead><tr><th>الاسم</th><th>الهاتف</th><th>عدد الطلبات</th><th>إجمالي المشتريات</th><th>أول طلب</th><th></th></tr></thead><tbody>${cs.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td dir="ltr" style="text-align:right">${esc(c.phone)}</td><td>${num(c.orders_n)}</td><td>${money(c.spent)}</td><td>${when(c.created_at)}</td><td><a class="btn btn-o btn-sm" href="#/orders" data-ph="${esc(c.phone)}">طلباته</a></td></tr>`).join('')}</tbody></table></div>` : '<div class="card muted">لا يوجد عملاء مطابقون. يُسجَّل العميل تلقائيًا عند أول طلب.</div>');
  $$('[data-ph]', el).forEach((a) => (a.onclick = () => { oState = { q: a.dataset.ph, status: '', page: 1 }; }));
  const go = () => { el.dataset.q = $('#cq').value.trim(); vCustomers(el); };
  $('#cb').onclick = go; $('#cq').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

/* ---------- إعدادات الموقع ---------- */
async function vSettings(el) {
  const { settings: s } = await api('/settings');
  let feats = []; try { feats = JSON.parse(s.features || '[]'); } catch { feats = []; }
  while (feats.length < 6) feats.push({ icon: '', title: '', text: '' });
  const inp = (n, l, ex = '') => `<div class="f"><label>${l}</label><input class="fi" name="${n}" value="${esc(s[n])}" ${ex}></div>`;
  el.innerHTML = `<form id="sf" novalidate>
  <div class="card"><h3>هوية المؤسسة</h3><div class="fg">${inp('store_name', 'اسم المؤسسة')}${inp('store_name_en', 'الاسم الإنجليزي')}<div class="f w">${inp('tagline', 'الوصف المختصر (Tagline)').replace('class="f"', 'class="f" style="margin:0"')}</div>
  <div class="f w"><label>الشعار (يُفضَّل صورة PNG شفافة)</label>${imgField('logo_image_id', s.logo_image_id, { max: 600, type: 'image/png' })}</div></div></div>
  <div class="card"><h3>الواجهة الرئيسية (Hero)</h3><div class="fg"><div class="f w"><label>صورة الواجهة (ارفعها من الهاتف مباشرة — أفقية وعالية الجودة)</label>${imgField('hero_image_id', s.hero_image_id, { max: 1920 })}<small>بدون صورة يظهر تصميم افتراضي أنيق.</small></div>
  <div class="f w"><label>العنوان الرئيسي</label><input class="fi" name="hero_title" value="${esc(s.hero_title)}"></div>
  <div class="f w"><label>النص التعريفي</label><textarea class="fi" name="hero_subtitle" rows="3">${esc(s.hero_subtitle)}</textarea></div>${inp('hero_btn_text', 'نص زر الواجهة')}</div></div>
  <div class="card"><h3>بيانات التواصل</h3><div class="fg">${inp('phone', 'رقم الهاتف', 'dir="ltr" inputmode="tel"')}${inp('whatsapp', 'رقم واتساب (بالصيغة الدولية)', 'dir="ltr" inputmode="tel" placeholder="201012345678"')}${inp('email', 'البريد الإلكتروني', 'dir="ltr"')}${inp('working_hours', 'مواعيد العمل')}<div class="f w"><label>العنوان</label><input class="fi" name="address" value="${esc(s.address)}"></div></div></div>
  <div class="card"><h3>نبذة عن المؤسسة</h3><div class="fg">${inp('about_title', 'عنوان النبذة')}<div class="f w"><label>نص النبذة</label><textarea class="fi" name="about_text" rows="5">${esc(s.about_text)}</textarea></div></div></div>
  <div class="card"><h3>مميزات التعامل معنا</h3>${feats.slice(0, 8).map((f, i) => `<div class="tr" style="grid-template-columns:70px 1fr 2fr" data-ft><input class="fi" placeholder="🙂" data-fi value="${esc(f.icon)}"><input class="fi" placeholder="العنوان" data-ftt value="${esc(f.title)}"><input class="fi" placeholder="الوصف" data-ftx value="${esc(f.text)}"></div>`).join('')}<small class="muted">اترك العنوان فارغًا لإخفاء الميزة.</small></div>
  <div class="card"><h3>الطلبات والفوتر</h3><div class="fg">${inp('min_order_total', 'أقل قيمة إجمالية للطلب (ج.م) — 0 لإلغائه', 'inputmode="decimal"')}${inp('footer_text', 'نص الفوتر')}</div></div>
  <p class="err" id="se"></p><div class="acts"><button class="btn btn-p" id="ss">💾 حفظ الإعدادات</button></div></form>
  <div class="card" style="margin-top:18px"><h3>البيانات التجريبية</h3><p class="muted" style="margin-bottom:10px">حذف المنتجات والبانرات التجريبية التي أُضيفت مع المشروع (لن تتأثر منتجاتك الحقيقية ولا الأقسام).</p><button class="btn btn-d" id="sd">🗑️ حذف البيانات التجريبية</button></div>`;
  $('#sf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, b = $('#ss'); $('#se').textContent = ''; b.disabled = true;
    const data = {};
    for (const k of ['store_name', 'store_name_en', 'tagline', 'logo_image_id', 'hero_image_id', 'hero_title', 'hero_subtitle', 'hero_btn_text', 'phone', 'whatsapp', 'email', 'working_hours', 'address', 'about_title', 'about_text', 'min_order_total', 'footer_text']) data[k] = f.elements[k].value.trim();
    data.features = $$('[data-ft]', f).map((r) => ({ icon: $('[data-fi]', r).value.trim(), title: $('[data-ftt]', r).value.trim(), text: $('[data-ftx]', r).value.trim() }));
    try { await api('/settings', { method: 'PUT', json: data }); toast('تم حفظ الإعدادات', 'ok'); } catch (er) { $('#se').textContent = er.message; toast(er.message, 'err'); }
    b.disabled = false;
  };
  // رفع الصور داخل صفحة الإعدادات (خارج المودال)
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const box = t.closest('.imgf'); if (!box) return;
    if (t.hasAttribute('data-up')) { const [file] = await chooseFiles(false); if (!file) return; box.classList.add('up-busy'); try { const id = await uploadFile(file, Number(box.dataset.max), box.dataset.type); $('input', box).value = id; $('.imgp', box).innerHTML = `<img src="/img/${id}" alt="">`; toast('تم رفع الصورة — اضغط «حفظ الإعدادات» لتطبيقها', 'ok'); } catch (er) { toast(er.message, 'err'); } box.classList.remove('up-busy'); }
    else if (t.hasAttribute('data-clr')) { $('input', box).value = ''; $('.imgp', box).textContent = 'لا توجد صورة'; }
  });
  $('#sd').onclick = async () => { if (!confirmBox('حذف كل المنتجات والبانرات التجريبية؟ لا يمكن التراجع.')) return; try { await api('/demo/clear', { method: 'POST' }); toast('تم حذف البيانات التجريبية', 'ok'); } catch (e) { toast(e.message, 'err'); } };
}

/* ---------- الأمان ---------- */
function vSecurity(el) {
  el.innerHTML = `<div class="card" style="max-width:480px"><h3>تغيير كلمة المرور</h3><form id="pf" novalidate>
  <div class="f" style="margin-bottom:10px"><label>كلمة المرور الحالية</label><input class="fi" type="password" name="cur" autocomplete="current-password"></div>
  <div class="f" style="margin-bottom:10px"><label>كلمة المرور الجديدة (8 أحرف على الأقل)</label><input class="fi" type="password" name="np" autocomplete="new-password"></div>
  <div class="f" style="margin-bottom:6px"><label>تأكيد كلمة المرور الجديدة</label><input class="fi" type="password" name="np2" autocomplete="new-password"></div>
  <p class="err" id="pe"></p><button class="btn btn-p">تغيير كلمة المرور</button></form></div>
  <div class="card" style="max-width:480px"><h3>الحماية</h3><p class="muted">كلمات المرور مشفّرة (PBKDF2-SHA256 مع Salt) والجلسات مخزّنة بصيغة مجزّأة وصالحة 7 أيام، وجميع واجهات الإدارة محمية بتسجيل الدخول مع حد لمحاولات الدخول الفاشلة. عند تغيير كلمة المرور تُغلق كل الجلسات.</p></div>`;
  $('#pf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target; $('#pe').textContent = '';
    if (f.np.value !== f.np2.value) { $('#pe').textContent = 'تأكيد كلمة المرور غير مطابق'; return; }
    try { await api('/password', { method: 'POST', json: { current: f.cur.value, password: f.np.value } }); toast('تم تغيير كلمة المرور، سجّل الدخول من جديد', 'ok'); setTimeout(showLogin, 900); }
    catch (er) { $('#pe').textContent = er.message; }
  };
}

boot();
})();
