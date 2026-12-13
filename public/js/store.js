/* AL ZAHRAA WHOLESALE — واجهة المتجر (SPA بسيطة بدون مكتبات) */
(() => {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
const num = (n) => nf.format(n);
const money = (n) => nf.format(n) + ' ج.م';
const plain = (n) => String(Math.round(n * 100) / 100);
const R2 = (n) => Math.round(n * 100) / 100;
const toLatin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);

const GOV = ['القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'البحر الأحمر', 'البحيرة', 'الفيوم', 'الغربية', 'الإسماعيلية', 'المنوفية', 'المنيا', 'القليوبية', 'الوادي الجديد', 'الشرقية', 'السويس', 'أسوان', 'أسيوط', 'بني سويف', 'بورسعيد', 'دمياط', 'جنوب سيناء', 'كفر الشيخ', 'مطروح', 'الأقصر', 'قنا', 'شمال سيناء', 'سوهاج'];
const ST = { new: 'جديد', processing: 'قيد التجهيز', shipped: 'تم الشحن', completed: 'مكتمل', cancelled: 'ملغي' };

const I = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  cart: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  wa: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.6-5.4A8.4 8.4 0 1 1 21 11.5z"/><path d="M9 9.5c.3 2 2.5 4.2 5 5l1.2-1.3-1.8-.9-.8.6c-.8-.4-1.5-1.1-1.9-1.9l.6-.8-.9-1.8z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  truck: '<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  chev: '<path d="m6 9 6 6 6-6"/>', arrow: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  pack: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

/* ---------- الحالة ---------- */
let S = {}, CATS = [], BANNERS = [];
const PR = {}; // منتجات شوهدت (للإضافة السريعة)
let cart = [];
try { cart = JSON.parse(localStorage.getItem('zh_cart') || '[]'); if (!Array.isArray(cart)) cart = []; } catch { cart = []; }
const saveCart = () => { try { localStorage.setItem('zh_cart', JSON.stringify(cart)); } catch { /* ignore */ } updBadge(); };
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

async function api(path, opt) {
  let r;
  try { r = await fetch(path, opt); } catch { throw new Error('تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'حدث خطأ، حاول مرة أخرى');
  return d;
}
function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

/* ---------- حساب الأسعار (نفس منطق السيرفر) ---------- */
const basePrice = (p) => (p.sale_price != null ? p.sale_price : p.price);
function unit(p, qty) {
  let u = basePrice(p);
  for (const t of p.tiers || []) if (qty >= t.min_qty && t.price < u) u = t.price;
  return u;
}
const catIcon = (id) => (CATS.find((c) => c.id === id) || {}).icon || '🧴';
const catName = (id) => (CATS.find((c) => c.id === id) || {}).name || '';
const imgOf = (p) => (p.image_id ? `<img loading="lazy" src="/img/${p.image_id}" alt="${esc(p.name)}">` : `<div class="ph">${catIcon(p.category_id)}</div>`);
const optKey = (pid, opts) => pid + '|' + JSON.stringify(Object.keys(opts || {}).sort().map((k) => [k, opts[k]]));

/* ---------- السلة ---------- */
const cartCount = () => cart.length;
function updBadge() {
  const b = $('#cbadge'); if (b) { b.textContent = num(cartCount()); b.style.display = cartCount() ? '' : 'none'; }
  const d = $('#dockCartCount'); if (d) { d.textContent = num(cartCount()); d.style.display = cartCount() ? '' : 'none'; }
  const t = $('#ctot'); if (t) t.textContent = cartCount() ? money(cartTotal()) : '';
}
function addToCart(p, qty, opts = {}) {
  qty = parseInt(toLatin(qty), 10);
  if (!p.available) return toast('هذا المنتج غير متوفر حاليًا', 'err');
  if (!Number.isInteger(qty) || qty < p.min_qty) return toast(`الحد الأدنى لطلب هذا المنتج ${num(p.min_qty)} قطعة`, 'err');
  for (const g of p.options || []) if (!opts[g.name]) return toast(`اختر ${g.name} أولًا`, 'err');
  const key = optKey(p.id, opts);
  const ex = cart.find((c) => optKey(c.pid, c.opts) === key);
  const inCart = cart.filter((c) => c.pid === p.id).reduce((s, c) => s + c.qty, 0);
  if (p.stock != null && inCart + qty > p.stock) return toast(`المتاح من هذا المنتج ${num(p.stock)} فقط`, 'err');
  if (ex) { ex.qty += qty; ex.p = p; } else cart.push({ pid: p.id, qty, opts, p });
  saveCart();
  toast('تمت الإضافة إلى السلة ✓', 'ok');
}

/* ---------- الهيكل ---------- */
const logoHtml = () => (S.logo_image_id
  ? `<img src="/img/${esc(S.logo_image_id)}" alt="${esc(S.store_name)}">`
  : `<span class="logo-mark">ز</span>`) + `<span class="logo-t"><b>${esc(S.store_name)}</b><small>${esc(S.store_name_en)}</small></span>`;
const telHref = () => (S.phone ? 'tel:' + String(S.phone).replace(/[^\d+]/g, '') : '');
const waBase = () => (S.whatsapp ? 'https://wa.me/' + S.whatsapp : '');
const lowStock = (p) => p.stock != null && p.stock <= Math.max(20, p.min_qty * 3);
function stockChip(p) {
  if (!p.available) return '<span class="st st-out">نفد المخزون</span>';
  if (lowStock(p)) return `<span class="st st-low">كمية محدودة${p.stock != null ? ` · ${num(p.stock)}` : ''}</span>`;
  return '<span class="st st-in">متوفر</span>';
}
const bestPrice = (p) => Math.min(basePrice(p), ...(p.tiers || []).map((t) => t.price));

function shell() {
  const wa = waBase();
  const cats = CATS.slice(0, 14);
  $('#root').innerHTML = `
  <div class="topbar"><div class="wrap">
    <span class="tb-l">${S.phone ? `<a href="${telHref()}">${ic('phone', 14)} ${esc(S.phone)}</a>` : ''}${S.working_hours ? `<span>${ic('clock', 14)} ${esc(S.working_hours)}</span>` : ''}</span>
    <span class="tb-r">${ic('truck', 14)} توصيل لجميع المحافظات · أسعار جملة وشرائح كميات</span>
  </div></div>
  <header class="hdr"><div class="wrap hdr-in">
    <button class="icon-btn burger" data-act="menu" aria-label="القائمة">${ic('menu')}</button>
    <a class="logo" href="#/">${logoHtml()}</a>
    <form class="search" id="sf" role="search" autocomplete="off"><input name="q" placeholder="ابحث عن منتج أو كود المنتج…" aria-label="بحث"><button aria-label="بحث">${ic('search')}</button><div class="sug" id="sug" hidden></div></form>
    <div class="hacts">
      <a class="hbtn" href="#/account" aria-label="حسابي وتتبع الطلب">${ic('user')}<span>حسابي</span></a>
      <a class="hbtn cartbtn" href="#/cart" aria-label="السلة">${ic('cart')}<span>السلة<small id="ctot"></small></span><b id="cbadge">0</b></a>
    </div>
  </div>
  <nav class="nav" id="nav"><div class="wrap">
    <a href="#/" data-n="home">الرئيسية</a>
    <div class="mega"><a href="#/categories" data-n="categories">الأقسام ${ic('chev', 14)}</a>
      <div class="mega-p">${cats.map((c) => `<a href="#/products?cat=${c.id}"><i>${c.image_id ? `<img loading="lazy" src="/img/${c.image_id}" alt="">` : esc(c.icon || '🧴')}</i>${esc(c.name)}</a>`).join('')}</div></div>
    <a href="#/products" data-n="products">كل المنتجات</a><a href="#/products?offer=1" data-n="offers">العروض وأسعار الجملة</a>
    <a href="#/about" data-n="about">من نحن</a><a href="#/contact" data-n="contact">تواصل معنا</a><a href="#/account" data-n="account">تتبع طلبي</a>
  </div></nav></header>
  <main id="view"></main>
  <footer class="ftr"><div class="wrap ftr-g">
    <div class="ftr-b"><div class="logo">${logoHtml()}</div>
      <p>${esc(S.tagline)}</p><p class="dim">${esc((S.about_text || '').slice(0, 170))}${(S.about_text || '').length > 170 ? '…' : ''}</p>
      <div class="ftr-soc">${S.whatsapp ? `<a target="_blank" rel="noopener" href="${wa}" aria-label="واتساب">${ic('wa', 18)}</a>` : ''}${S.phone ? `<a href="${telHref()}" aria-label="اتصال">${ic('phone', 18)}</a>` : ''}${S.email ? `<a href="mailto:${esc(S.email)}" aria-label="بريد">${ic('mail', 18)}</a>` : ''}</div></div>
    <div><h4>روابط سريعة</h4><a href="#/products">كل المنتجات</a><a href="#/products?offer=1">العروض وأسعار الجملة</a><a href="#/categories">الأقسام</a><a href="#/account">تتبع الطلب</a><a href="#/about">من نحن</a><a href="#/contact">تواصل معنا</a></div>
    <div><h4>أقسام المنتجات</h4>${CATS.slice(0, 6).map((c) => `<a href="#/products?cat=${c.id}">${esc(c.name)}</a>`).join('')}</div>
    <div><h4>بيانات المؤسسة</h4>
      ${S.phone ? `<p>${ic('phone', 15)} <a href="${telHref()}">${esc(S.phone)}</a></p>` : ''}
      ${S.whatsapp ? `<p>${ic('wa', 15)} <a target="_blank" rel="noopener" href="${wa}">واتساب</a></p>` : ''}
      ${S.email ? `<p>${ic('mail', 15)} <a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p>` : ''}
      ${S.address ? `<p>${ic('pin', 15)} ${esc(S.address)}</p>` : ''}
      ${S.working_hours ? `<p>${ic('clock', 15)} ${esc(S.working_hours)}</p>` : ''}
      ${!S.phone && !S.whatsapp && !S.email && !S.address ? '<p class="dim">تُضاف بيانات التواصل من لوحة الإدارة.</p>' : ''}
    </div>
  </div><div class="cp"><div class="wrap"><span>© ${new Date().getFullYear()} ${esc(S.store_name)} — ${esc(S.store_name_en)} · ${esc(S.footer_text)}</span><a href="#" data-act="top">العودة للأعلى ↑</a></div></div></footer>
  <div class="fab">
    ${wa ? `<a class="w" href="${wa}" target="_blank" rel="noopener" aria-label="واتساب">${ic('wa', 24)}</a>` : ''}
    ${S.phone ? `<a class="c" href="${telHref()}" aria-label="اتصال">${ic('phone', 22)}</a>` : ''}
  </div>`;
  const mobileNav = document.createElement('nav'); mobileNav.className='mobile-dock'; mobileNav.setAttribute('aria-label','التنقل الرئيسي'); mobileNav.innerHTML=`<a href="#/" data-dock="home"><span>⌂</span><small>الرئيسية</small></a><a href="#/categories" data-dock="categories"><span>▦</span><small>الأقسام</small></a><a href="#/cart" data-dock="cart" class="dock-cart"><span>🛒<b id="dockCartCount">0</b></span><small>السلة</small></a><a href="#/products?featured=1" data-dock="favorites"><span>♡</span><small>المفضلة</small></a><a href="#/account" data-dock="account"><span>♙</span><small>حسابي</small></a>`; document.body.appendChild(mobileNav); updBadge();
}

/* ---------- بطاقة المنتج ---------- */
function card(p) {
  PR[p.id] = p;
  const base = basePrice(p), low = bestPrice(p);
  const off = p.sale_price != null ? Math.round((1 - p.sale_price / p.price) * 100) : 0;
  const save = low < base ? Math.round((1 - low / base) * 100) : 0;
  const tag = !p.available ? '<span class="tag out">نفد</span>' : off ? `<span class="tag">خصم ${num(off)}٪</span>` : save ? `<span class="tag gold">وفّر حتى ${num(save)}٪</span>` : p.is_offer ? '<span class="tag">عرض</span>' : '';
  const btn = !p.available ? `<a class="btn btn-o btn-sm btn-block" href="#/product/${p.id}">التفاصيل</a>`
    : p.options.length ? `<a class="btn btn-p btn-sm btn-block" href="#/product/${p.id}">اختر الخيارات</a>`
      : `<button class="btn btn-p btn-sm btn-block" data-act="quick" data-id="${p.id}">${ic('plus', 16)} أضف ${num(p.min_qty)} للسلة</button>`;
  const first = p.tiers[0];
  return `<article class="pc fade">
    <a class="pc-i" href="#/product/${p.id}" aria-label="${esc(p.name)}">${tag}${imgOf(p)}</a>
    <div class="pc-b">
      <span class="pc-c">${esc(p.category_name || '')}</span>
      <a class="pc-n" href="#/product/${p.id}">${esc(p.name)}</a>
      <div class="price"><small>سعر الجملة</small><b>${money(base)}</b>${p.sale_price != null ? `<s>${money(p.price)}</s>` : ''}</div>
      ${first && low < base ? `<div class="pc-t">${ic('trend', 14)} ${money(Math.min(base, first.price))} عند ${num(first.min_qty)}+ قطعة</div>` : ''}
      <div class="pc-m"><span>${ic('box', 13)} أقل كمية ${num(p.min_qty)}</span>${p.pack_size ? `<span>${ic('pack', 13)} عبوة ${num(p.pack_size)}</span>` : ''}${stockChip(p)}</div>
      ${btn}
    </div></article>`;
}
const grid = (arr) => `<div class="grid">${arr.map(card).join('')}</div>`;
const skel = (n = 8) => `<div class="grid">${Array.from({ length: n }, () => '<div class="pc sk"><div class="pc-i"></div><div class="pc-b"><i></i><i></i><i class="s"></i></div></div>').join('')}</div>`;
const secHead = (t, link, sub) => `<div class="sec-h"><div><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a href="${link}">عرض الكل ${ic('arrow', 14)}</a>` : ''}</div>`;

/* ---------- الصفحات ---------- */
const view = () => $('#view');
function setTitle(t) { document.title = (t ? t + ' | ' : '') + S.store_name + ' | ' + S.store_name_en; }
function nav(n) { document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.n === n)); document.querySelectorAll('.mobile-dock a').forEach((a) => a.classList.toggle('on', a.dataset.dock === n || (n === 'offers' && a.dataset.dock === 'categories') || (n === 'products' && a.dataset.dock === 'categories'))); $('#nav')?.classList.remove('open'); }
const loading = () => { view().innerHTML = '<div class="boot">جارٍ التحميل…</div>'; };
const errBox = (m) => { view().innerHTML = `<div class="wrap"><div class="empty"><div class="big">⚠️</div><h3>${esc(m)}</h3><a class="btn btn-p" href="#/">العودة للرئيسية</a></div></div>`; };

const HERO_ART = `<svg viewBox="0 0 400 300" fill="none" aria-hidden="true"><circle cx="205" cy="150" r="125" fill="rgba(255,255,255,.07)"/><circle cx="205" cy="150" r="85" stroke="rgba(232,200,114,.55)" stroke-dasharray="3 9" stroke-width="2"/>
<rect x="112" y="116" width="62" height="136" rx="18" fill="rgba(255,255,255,.18)" stroke="#e8c872" stroke-width="2"/><rect x="131" y="84" width="24" height="36" rx="7" fill="#e8c872"/><rect x="124" y="150" width="38" height="46" rx="8" fill="rgba(255,255,255,.3)"/>
<rect x="198" y="146" width="58" height="106" rx="14" fill="rgba(217,119,155,.6)" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><rect x="210" y="122" width="34" height="28" rx="7" fill="#fff" opacity=".9"/>
<rect x="278" y="196" width="84" height="56" rx="14" fill="rgba(255,255,255,.2)" stroke="#e8c872" stroke-width="2"/><rect x="284" y="174" width="72" height="28" rx="9" fill="#e8c872"/>
<path d="M58 70h22V48h16v22h22v16H96v22H80V86H58z" fill="#e8c872" opacity=".9"/>
<circle cx="330" cy="86" r="5" fill="#fff" opacity=".8"/><circle cx="350" cy="120" r="3" fill="#e8c872"/><circle cx="82" cy="206" r="4" fill="#fff" opacity=".7"/><path d="M300 52l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#fff" opacity=".85"/></svg>`;

async function pgHome() {
  nav('home'); setTitle('');
  const hasImg = !!S.hero_image_id;
  const totalP = CATS.reduce((s, c) => s + (c.n || 0), 0);
  view().innerHTML = `<section class="hero ${hasImg ? 'has-img' : ''}" ${hasImg ? `style="background-image:url('/img/${esc(S.hero_image_id)}')"` : ''}>
    <div class="wrap"><div class="hero-t">
      <span class="eyebrow">${esc(S.store_name_en)}</span>
      <h1>${esc(S.hero_title)}</h1><p>${esc(S.hero_subtitle)}</p>
      <div class="cta"><a class="btn btn-g btn-lg" href="#/categories">${esc(S.hero_btn_text || 'تصفح الأقسام')} ${ic('arrow', 18)}</a>
      <a class="btn btn-o btn-lg" href="#/products?offer=1">عروض وأسعار الجملة</a></div>
    </div>${hasImg ? '<div></div>' : `<div class="hero-art">${HERO_ART}</div>`}</div></section>
    <div class="wrap"><div class="trust">
      <div><i>${ic('tag', 22)}</i><b>أسعار جملة بشرائح كميات</b><span>السعر ينخفض كلما زادت الكمية</span></div>
      <div><i>${ic('pack', 22)}</i><b>عبوات وكراتين كاملة</b><span>اطلب بالقطعة أو بالكرتونة</span></div>
      <div><i>${ic('truck', 22)}</i><b>توصيل للمحافظات</b><span>نرتب الشحن حسب عنوانك</span></div>
      <div><i>${ic('check', 22)}</i><b>${totalP ? `${num(totalP)} منتج في ${num(CATS.length)} قسمًا` : 'متابعة كاملة للطلب'}</b><span>تتبّع حالة طلبك بسهولة</span></div>
    </div></div>
    ${BANNERS.length ? `<div class="wrap" style="margin-top:26px"><div class="banners">${BANNERS.map((b) => `<a class="banner ${b.image_id ? 'img' : ''}" href="${esc(b.link || '#/products')}" ${b.image_id ? `style="background-image:url('/img/${b.image_id}')"` : ''}><h3>${esc(b.title)}</h3>${b.subtitle ? `<p>${esc(b.subtitle)}</p>` : ''}${b.btn_text ? `<span>${esc(b.btn_text)} ${ic('arrow', 14)}</span>` : ''}</a>`).join('')}</div></div>` : ''}
    <section class="sec"><div class="wrap">${secHead('أقسام المنتجات', '#/categories', 'اختر القسم الذي تحتاجه وتصفّح أسعار الجملة')}${catGrid(CATS)}</div></section>
    <div id="hsecs"><section class="sec alt"><div class="wrap">${skel(4)}</div></section></div>
    <section class="sec alt"><div class="wrap about"><div><span class="eyebrow dk">من نحن</span><div class="sec-h" style="margin-bottom:12px"><h2>${esc(S.about_title)}</h2></div><p>${esc(S.about_text)}</p><div style="margin-top:18px"><a class="btn btn-p" href="#/about">اعرف المزيد</a></div></div><div class="about-art"><span>ز</span></div></div></section>
    <section class="sec"><div class="wrap">${secHead('مميزات التعامل معنا')}${featsHtml()}</div></section>
    <section class="sec alt"><div class="wrap">${secHead('طرق التواصل والطلب', null, 'أربع خطوات بسيطة من التصفح حتى استلام الطلب')}${contactHtml()}</div></section>`;
  try {
    const h = await api('/api/home');
    const parts = [['المنتجات الأكثر طلبًا', h.popular, '#/products?sort=popular', '', 'الأعلى مبيعًا بين عملائنا'], ['أحدث المنتجات', h.newest, '#/products?sort=new', 'alt', 'وصل حديثًا إلى المخزن'], ['عروض وأسعار الجملة', h.offers, '#/products?offer=1', '', 'خصومات وشرائح كميات'], ['منتجات مميزة', h.featured, '#/products?featured=1', 'alt', 'اختيارات فريق المبيعات']];
    const html = parts.filter((x) => x[1].length).map(([t, a, l, c, sub]) => `<section class="sec ${c}"><div class="wrap">${secHead(t, l, sub)}${grid(a)}</div></section>`).join('');
    $('#hsecs').innerHTML = html || '';
  } catch (e) { $('#hsecs').innerHTML = `<div class="wrap"><p class="note warn">${esc(e.message)}</p></div>`; }
}
function catGrid(list) {
  if (!list.length) return '<div class="empty">لا توجد أقسام بعد</div>';
  return `<div class="cats">${list.map((c) => `<a class="cat fade ${c.image_id ? 'has' : ''}" href="#/products?cat=${c.id}">
    <div class="cat-i">${c.image_id ? `<img loading="lazy" src="/img/${c.image_id}" alt="${esc(c.name)}">` : `<span>${esc(c.icon || '🧴')}</span>`}</div>
    <div class="cat-t"><b>${esc(c.name)}</b><small>${num(c.n)} منتج</small></div></a>`).join('')}</div>`;
}
function featsHtml() {
  let f = []; try { f = JSON.parse(S.features || '[]'); } catch { f = []; }
  return `<div class="feats">${f.map((x) => `<div class="feat"><i>${esc(x.icon || '✨')}</i><h4>${esc(x.title)}</h4><p>${esc(x.text)}</p></div>`).join('')}</div>`;
}
function contactHtml() {
  const items = [];
  if (S.whatsapp) items.push(`<a class="cn wa" target="_blank" rel="noopener" href="${waBase()}"><span class="ci">${ic('wa', 24)}</span><div><small>واتساب</small><b>راسلنا الآن</b></div></a>`);
  if (S.phone) items.push(`<a class="cn" href="${telHref()}"><span class="ci">${ic('phone', 24)}</span><div><small>اتصل بنا</small><b>${esc(S.phone)}</b></div></a>`);
  if (S.email) items.push(`<a class="cn" href="mailto:${esc(S.email)}"><span class="ci">${ic('mail', 24)}</span><div><small>البريد الإلكتروني</small><b>${esc(S.email)}</b></div></a>`);
  if (S.address) items.push(`<div class="cn"><span class="ci">${ic('pin', 24)}</span><div><small>العنوان</small><b style="direction:rtl">${esc(S.address)}</b></div></div>`);
  items.push(`<a class="cn" href="#/products"><span class="ci">${ic('cart', 24)}</span><div><small>اطلب أونلاين</small><b>تصفح المنتجات وأضفها للسلة</b></div></a>`);
  return `<div class="contact">${items.join('')}</div><div class="howto"><div>تصفّح المنتجات وأضفها للسلة بالكميات المطلوبة</div><div>راجع الإجمالي وأسعار الكميات تلقائيًا</div><div>أدخل بيانات التوصيل وأرسل الطلب</div><div>أرسل تفاصيل الطلب عبر واتساب ليتابعه فريقنا</div></div>`;
}
function pgCategories() {
  nav('categories'); setTitle('الأقسام');
  view().innerHTML = `<div class="wrap sec"><div class="crumbs"><a href="#/">الرئيسية</a> / الأقسام</div><h1 class="page-t">أقسام المنتجات</h1><div style="height:14px"></div>${catGrid(CATS)}</div>`;
}
function pgAbout() {
  nav('about'); setTitle('من نحن');
  view().innerHTML = `<div class="sec"><div class="wrap about"><div><div class="crumbs"><a href="#/">الرئيسية</a> / من نحن</div><h1 class="page-t">${esc(S.about_title)}</h1><p>${esc(S.about_text)}</p></div><div class="about-art">ز</div></div></div>
  <section class="sec alt"><div class="wrap">${secHead('مميزات التعامل معنا')}${featsHtml()}</div></section>`;
}
function pgContact() {
  nav('contact'); setTitle('تواصل معنا');
  view().innerHTML = `<div class="wrap sec"><div class="crumbs"><a href="#/">الرئيسية</a> / تواصل معنا</div><h1 class="page-t">طرق التواصل والطلب</h1><div style="height:14px"></div>${contactHtml()}</div>`;
}

/* قائمة المنتجات */
let listState = null;
async function pgProducts(q, append = false) {
  nav(q.get('offer') === '1' ? 'offers' : 'products');
  const cat = q.get('cat') || '';
  const title = q.get('offer') === '1' ? 'العروض وأسعار الجملة' : q.get('featured') === '1' ? 'منتجات مميزة' : cat ? catName(Number(cat)) || 'المنتجات' : q.get('q') ? `نتائج البحث: ${q.get('q')}` : 'كل المنتجات';
  setTitle(title);
  const page = Number(q.get('page') || 1);
  if (!append) {
    view().innerHTML = `<div class="wrap sec"><div class="crumbs"><a href="#/">الرئيسية</a> / ${esc(title)}</div><h1 class="page-t">${esc(title)}</h1>
    <div class="chips"><a class="chip ${!cat ? 'on' : ''}" href="#/products${q.get('offer') ? '?offer=1' : ''}">الكل</a>${CATS.map((c) => `<a class="chip ${String(c.id) === cat ? 'on' : ''}" href="#/products?cat=${c.id}">${esc(c.name)}</a>`).join('')}</div>
    <form class="filters" id="ff"><div><label>بحث</label><input class="fi" name="q" value="${esc(q.get('q') || '')}" placeholder="اسم أو كود المنتج"></div>
    <div><label>من سعر</label><input class="fi" name="min" inputmode="decimal" value="${esc(q.get('min') || '')}" placeholder="0"></div>
    <div><label>إلى سعر</label><input class="fi" name="max" inputmode="decimal" value="${esc(q.get('max') || '')}" placeholder="∞"></div>
    <div><label>الترتيب</label><select class="fi" name="sort">${[['new', 'الأحدث'], ['popular', 'الأكثر طلبًا'], ['price_asc', 'السعر: الأقل أولًا'], ['price_desc', 'السعر: الأعلى أولًا'], ['name', 'الاسم']].map(([v, t]) => `<option value="${v}" ${(q.get('sort') || 'new') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div style="flex:0 0 auto;align-self:end"><button class="btn btn-p btn-sm">تطبيق</button></div></form>
    <div id="plist">${skel(8)}</div></div>`;
  }
  const sp = new URLSearchParams(); ['cat', 'q', 'min', 'max', 'sort', 'offer', 'featured'].forEach((k) => q.get(k) && sp.set(k, q.get(k)));
  sp.set('page', page); sp.set('limit', 24);
  try {
    const r = await api('/api/products?' + sp);
    const box = $('#plist');
    if (!r.products.length && !append) { box.innerHTML = '<div class="empty"><div class="big">🔍</div><h3>لا توجد منتجات مطابقة</h3><p>جرّب تغيير كلمات البحث أو الفلاتر</p><a class="btn btn-p" href="#/products" style="margin-top:12px">عرض كل المنتجات</a></div>'; return; }
    const html = r.products.map(card).join('');
    if (append) { $('#plist .grid').insertAdjacentHTML('beforeend', html); $('#more')?.remove(); }
    else box.innerHTML = `<p class="note" style="margin-bottom:10px">${num(r.total)} منتج</p><div class="grid">${html}</div>`;
    if (r.page < r.pages) { box.insertAdjacentHTML('beforeend', `<div class="more" id="more"><button class="btn btn-o" data-act="more">عرض المزيد</button></div>`); listState = { q, page: r.page }; }
  } catch (e) { $('#plist').innerHTML = `<p class="note warn">${esc(e.message)}</p>`; }
}

/* صفحة المنتج */
async function pgProduct(id) {
  nav('products'); loading();
  let p;
  try { p = await api('/api/products/' + id); } catch (e) { return errBox(e.message); }
  PR[p.id] = p; setTitle(p.name);
  const imgs = p.images && p.images.length ? p.images : [];
  const base = basePrice(p);
  const off = p.sale_price != null ? Math.round((1 - p.sale_price / p.price) * 100) : 0;
  view().innerHTML = `<div class="wrap sec"><div class="crumbs"><a href="#/">الرئيسية</a> ‹ <a href="#/products?cat=${p.category_id || ''}">${esc(p.category_name || 'المنتجات')}</a> ‹ ${esc(p.name)}</div>
  <div class="pd fade"><div class="pd-g"><div class="gal-m" id="gm">${off ? `<span class="tag">خصم ${num(off)}٪</span>` : ''}${imgs.length ? `<img src="/img/${imgs[0]}" alt="${esc(p.name)}">` : `<div class="ph" style="font-size:110px">${catIcon(p.category_id)}</div>`}</div>
  ${imgs.length > 1 ? `<div class="gal-t">${imgs.map((i, k) => `<button class="${k ? '' : 'on'}" data-act="gal" data-src="${i}" aria-label="صورة ${k + 1}"><img src="/img/${i}" alt=""></button>`).join('')}</div>` : ''}
  ${p.description ? `<div class="box desc-b"><h4>وصف المنتج</h4><p>${esc(p.description)}</p></div>` : ''}</div>
  <div class="pd-i"><span class="pc-c">${esc(p.category_name || '')}</span><h1>${esc(p.name)}</h1>
  <div class="meta-r"><span>كود المنتج: <b>${esc(p.code || '')}</b></span>${stockChip(p)}</div>
  <div class="price big"><small>سعر الجملة للقطعة</small><b id="pu">${money(base)}</b>${p.sale_price != null ? `<s>${money(p.price)}</s>` : ''}</div>
  <div class="facts"><div><i>${ic('box', 18)}</i><span>الحد الأدنى للطلب</span><b>${num(p.min_qty)} قطعة</b></div>${p.pack_size ? `<div><i>${ic('pack', 18)}</i><span>العبوة / الكرتونة</span><b>${num(p.pack_size)} قطعة</b></div>` : ''}${p.stock != null ? `<div><i>${ic('check', 18)}</i><span>المتاح بالمخزون</span><b>${num(p.stock)} قطعة</b></div>` : ''}</div>
  ${p.tiers.length ? `<div class="box"><h4>${ic('trend', 16)} أسعار الجملة حسب الكمية</h4><table class="tiers" id="tt"><thead><tr><th>الكمية</th><th>سعر القطعة</th><th>التوفير</th></tr></thead><tbody><tr data-q="1"><td>من ${num(p.min_qty)} قطعة</td><td>${money(base)}</td><td>—</td></tr>${p.tiers.map((t) => { const pr = Math.min(base, t.price); return `<tr data-q="${t.min_qty}"><td>من ${num(t.min_qty)} قطعة</td><td>${money(pr)}</td><td>${pr < base ? `<span class="sv">${num(Math.round((1 - pr / base) * 100))}٪</span>` : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
  <div class="box buy"><h4>تفاصيل الطلب</h4>
    ${p.options.map((g) => `<div class="opt"><label>${esc(g.name)}</label><select class="fi" data-opt="${esc(g.name)}"><option value="">اختر ${esc(g.name)}…</option>${g.values.map((v) => `<option>${esc(v)}</option>`).join('')}</select></div>`).join('')}
    <label class="lbl">الكمية المطلوبة</label>
    <div class="row"><div class="qty"><button type="button" data-act="qm" aria-label="إنقاص">${ic('minus', 16)}</button><input id="qi" inputmode="numeric" value="${p.min_qty}" aria-label="الكمية"><button type="button" data-act="qp" aria-label="زيادة">${ic('plus', 16)}</button></div>
    ${p.pack_size ? `<button type="button" class="btn btn-o btn-sm" data-act="carton" data-n="${p.pack_size}">+ كرتونة (${num(p.pack_size)})</button><button type="button" class="btn btn-o btn-sm" data-act="carton" data-n="${p.pack_size * 2}">+ ${num(2)} كرتونة</button>` : ''}</div>
    <div class="sum"><div><small>سعر القطعة</small><b id="su"></b></div><div><small>الكمية</small><b id="sq"></b></div><div class="tt"><small>الإجمالي</small><b id="st"></b></div></div>
    <p class="note warn" id="qw"></p><p class="note ok" id="qs"></p>
    <div class="row"><button class="btn btn-p btn-lg" id="addb" data-act="add" data-id="${p.id}" ${p.available ? '' : 'disabled'} style="flex:1">${ic('cart', 18)} ${p.available ? 'أضف إلى السلة' : 'غير متوفر حاليًا'}</button>
    ${S.whatsapp ? `<a class="btn btn-w btn-lg" target="_blank" rel="noopener" href="${waBase()}?text=${encodeURIComponent('استفسار عن المنتج: ' + p.name + ' (كود ' + (p.code || '') + ')')}">${ic('wa', 18)} استفسار</a>` : ''}</div></div>
  <ul class="assure"><li>${ic('check', 16)} الأسعار والإجماليات تُحسب وتُراجع تلقائيًا</li><li>${ic('truck', 16)} توصيل لجميع المحافظات</li><li>${ic('wa', 16)} تأكيد الطلب ومتابعته عبر واتساب</li></ul></div></div>
  <div id="rel"></div></div>
  <div class="buybar"><div><small>الإجمالي</small><b id="st2"></b></div><button class="btn btn-p" data-act="add" data-id="${p.id}" ${p.available ? '' : 'disabled'}>${ic('cart', 18)} أضف للسلة</button></div>`;
  pdUpdate();
  if (p.category_id) {
    api('/api/products?' + new URLSearchParams({ cat: p.category_id, limit: 5, sort: 'popular' })).then((r) => {
      const l = r.products.filter((x) => x.id !== p.id).slice(0, 4);
      if (l.length && $('#rel')) $('#rel').innerHTML = `<div style="margin-top:44px">${secHead('منتجات مشابهة', '#/products?cat=' + p.category_id)}${grid(l)}</div>`;
    }).catch(() => {});
  }
}
function pdQty() { return parseInt(toLatin($('#qi')?.value || '0'), 10) || 0; }
function pdUpdate() {
  const el = $('#addb'); if (!el) return;
  const p = PR[el.dataset.id], q = pdQty();
  const u = unit(p, Math.max(q, 1)), base = basePrice(p);
  $('#pu').textContent = money(u); $('#su').textContent = money(u); $('#sq').textContent = num(q);
  $('#st').textContent = money(R2(u * q)); if ($('#st2')) $('#st2').textContent = money(R2(u * q));
  document.querySelectorAll('#tt tbody tr').forEach((r) => r.classList.remove('on'));
  let hit = null; document.querySelectorAll('#tt tbody tr').forEach((r) => { if (q >= Number(r.dataset.q)) hit = r; }); hit?.classList.add('on');
  $('#qw').textContent = q < p.min_qty ? `الحد الأدنى للطلب ${num(p.min_qty)} قطعة` : p.stock != null && q > p.stock ? `المتاح ${num(p.stock)} قطعة فقط` : '';
  $('#qs').textContent = u < base && q >= p.min_qty ? `وفّرت ${money(R2((base - u) * q))} بسعر الكمية` : '';
}
function pdSet(v) { const p = PR[$('#addb').dataset.id]; $('#qi').value = Math.max(p.min_qty, v); pdUpdate(); return p; }

/* السلة */
async function refreshCart() {
  if (!cart.length) return;
  try {
    const r = await api('/api/cart?ids=' + [...new Set(cart.map((c) => c.pid))].join(','));
    const map = Object.fromEntries(r.products.map((p) => [p.id, p]));
    const notes = [];
    cart = cart.filter((c) => { if (!map[c.pid]) { notes.push(`تم حذف "${c.p?.name || 'منتج'}" لأنه لم يعد متاحًا`); return false; } c.p = map[c.pid]; PR[c.pid] = c.p; return true; });
    cart.forEach((c) => {
      if (!c.p.available) { notes.push(`"${c.p.name}" غير متوفر حاليًا`); }
      if (c.qty < c.p.min_qty) c.qty = c.p.min_qty;
      if (c.p.stock != null && c.qty > c.p.stock) { c.qty = Math.max(c.p.stock, 0); notes.push(`تم تعديل كمية "${c.p.name}" حسب المتاح`); }
    });
    cart = cart.filter((c) => c.qty > 0);
    saveCart();
    notes.slice(0, 3).forEach((n) => toast(n, 'err'));
  } catch { /* نعمل بالنسخة المحفوظة */ }
}
const prodQty = (pid) => cart.filter((c) => c.pid === pid).reduce((s, c) => s + c.qty, 0);
const lu = (c) => unit(c.p, prodQty(c.pid)); // سعر القطعة بحسب إجمالي كمية المنتج في السلة (مثل السيرفر)
const lineTotal = (c) => R2(lu(c) * c.qty);
const cartTotal = () => R2(cart.reduce((s, c) => s + lineTotal(c), 0));
const cartSaving = () => R2(cart.reduce((s, c) => s + Math.max(0, (basePrice(c.p) - lu(c)) * c.qty), 0));
const cartBlocked = () => cart.some((c) => !c.p.available);
const steps = (n) => `<ol class="steps">${['سلة المشتريات', 'بيانات التوصيل', 'تأكيد الطلب'].map((t, i) => `<li class="${i + 1 < n ? 'dn' : i + 1 === n ? 'on' : ''}"><i>${i + 1 < n ? '✓' : i + 1}</i><span>${t}</span></li>`).join('')}</ol>`;
async function pgCart() {
  nav(''); setTitle('سلة المشتريات'); loading();
  await refreshCart(); drawCart();
}
function drawCart() {
  if (!cart.length) { view().innerHTML = `<div class="wrap sec"><div class="empty"><div class="big">🛒</div><h3>سلتك فارغة</h3><p>ابدأ بإضافة المنتجات بالكميات المطلوبة</p><a class="btn btn-p" href="#/products" style="margin-top:12px">تصفح المنتجات</a></div></div>`; return; }
  const minT = Number(S.min_order_total) || 0, tot = cartTotal(), sv = cartSaving();
  const qtyN = cart.reduce((s, c) => s + c.qty, 0);
  const blocked = (minT && tot < minT) || cartBlocked();
  view().innerHTML = `<div class="wrap sec">${steps(1)}<div class="cart-l"><div>
    ${cart.map((c, i) => { const u = lu(c); const ot = Object.entries(c.opts || {}).map(([k, v]) => `${esc(k)}: ${esc(v)}`).join(' · ');
      return `<div class="line fade"><a class="th" href="#/product/${c.pid}">${imgOf(c.p)}</a>
      <div class="li"><h4><a href="#/product/${c.pid}">${esc(c.p.name)}</a></h4>${ot ? `<div class="meta">${ot}</div>` : ''}<div class="meta">${money(u)} للقطعة · الحد الأدنى ${num(c.p.min_qty)}${u < basePrice(c.p) ? ' · <span class="sv">سعر كمية مطبّق</span>' : ''}</div>
      ${!c.p.available ? '<div class="meta" style="color:var(--err)">غير متوفر حاليًا — احذفه لإكمال الطلب</div>' : ''}
      <div class="qty sm"><button data-act="cm" data-i="${i}" aria-label="إنقاص">${ic('minus', 14)}</button><input data-act-in="cq" data-i="${i}" inputmode="numeric" value="${c.qty}" aria-label="الكمية"><button data-act="cp" data-i="${i}" aria-label="زيادة">${ic('plus', 14)}</button></div></div>
      <div class="end"><b>${money(lineTotal(c))}</b><button class="rm" data-act="rm" data-i="${i}">${ic('trash', 15)} حذف</button></div></div>`; }).join('')}
    <a class="btn btn-o btn-sm" href="#/products">+ إضافة منتجات أخرى</a></div>
    <aside class="card sticky"><h3>ملخص الطلب</h3>
    <div class="kv"><span>عدد الأصناف</span><b>${num(cart.length)}</b></div><div class="kv"><span>إجمالي الكمية</span><b>${num(qtyN)} قطعة</b></div>
    ${sv > 0 ? `<div class="kv ok"><span>وفّرت بأسعار الكميات</span><b>${money(sv)}</b></div>` : ''}
    <div class="kv t"><span>الإجمالي</span><span>${money(tot)}</span></div>
    ${minT && tot < minT ? `<p class="note warn" style="margin:8px 0">الحد الأدنى لقيمة الطلب ${money(minT)} — تبقّى ${money(minT - tot)}</p>` : ''}
    ${cartBlocked() ? '<p class="note warn" style="margin:8px 0">احذف المنتجات غير المتوفرة لإكمال الطلب</p>' : ''}
    <a class="btn btn-p btn-lg btn-block" style="margin-top:12px;${blocked ? 'pointer-events:none;opacity:.5' : ''}" href="#/checkout">متابعة لإتمام الطلب ${ic('arrow', 18)}</a>
    <button class="btn btn-o btn-block btn-sm" style="margin-top:8px" data-act="clear">تفريغ السلة</button></aside></div></div>`;
}
function setLineQty(i, v) {
  const c = cart[i]; if (!c) return;
  v = parseInt(toLatin(v), 10);
  if (!Number.isInteger(v) || v < c.p.min_qty) { toast(`الحد الأدنى ${num(c.p.min_qty)} قطعة`, 'err'); v = c.p.min_qty; }
  const others = cart.filter((x, k) => k !== i && x.pid === c.pid).reduce((s, x) => s + x.qty, 0);
  if (c.p.stock != null && v + others > c.p.stock) { v = Math.max(c.p.min_qty, c.p.stock - others); toast(`المتاح ${num(c.p.stock)} فقط`, 'err'); }
  c.qty = v; saveCart(); drawCart();
}

/* إتمام الطلب */
async function pgCheckout() {
  nav(''); setTitle('إتمام الطلب'); loading();
  await refreshCart();
  if (!cart.length) { location.hash = '#/cart'; return; }
  const minT = Number(S.min_order_total) || 0;
  if (cartTotal() < minT || cartBlocked()) { toast('راجع السلة قبل إتمام الطلب', 'err'); location.hash = '#/cart'; return; }
  const c = lsGet('zh_cust', {});
  view().innerHTML = `<div class="wrap sec">${steps(2)}<div class="cart-l">
  <form class="card" id="of" novalidate><h3>بيانات العميل والتوصيل</h3><div class="form">
    <div class="f"><label>الاسم *</label><input class="fi" name="name" maxlength="80" value="${esc(c.name || '')}" autocomplete="name" required></div>
    <div class="f"><label>رقم الهاتف *</label><input class="fi" name="phone" inputmode="tel" maxlength="20" value="${esc(c.phone || '')}" placeholder="01XXXXXXXXX" autocomplete="tel" required></div>
    <div class="f"><label>المحافظة *</label><select class="fi" name="governorate" required><option value="">اختر المحافظة…</option>${GOV.map((g) => `<option ${c.governorate === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
    <div class="f"><label>المدينة / المنطقة *</label><input class="fi" name="city" maxlength="80" value="${esc(c.city || '')}" required></div>
    <div class="f w"><label>العنوان بالتفصيل *</label><input class="fi" name="address" maxlength="300" value="${esc(c.address || '')}" placeholder="الشارع، رقم المبنى، علامة مميزة" required></div>
    <div class="f w"><label>ملاحظات الطلب</label><textarea class="fi" name="notes" rows="3" maxlength="500" placeholder="أي تعليمات إضافية (اختياري)"></textarea></div></div>
    <p class="note warn" id="oerr" style="margin-top:10px"></p>
    <button class="btn btn-p btn-lg btn-block" id="osub" style="margin-top:12px">تأكيد وإرسال الطلب</button></form>
  <aside class="card sticky"><h3>مراجعة الطلب</h3>
    ${cart.map((x) => `<div class="kv"><span>${esc(x.p.name)}${Object.keys(x.opts || {}).length ? ` <small class="note">(${esc(Object.values(x.opts).join('، '))})</small>` : ''}<br><small class="note">${num(x.qty)} × ${money(lu(x))}</small></span><b>${money(lineTotal(x))}</b></div>`).join('')}
    ${cartSaving() > 0 ? `<div class="kv ok"><span>وفّرت بأسعار الكميات</span><b>${money(cartSaving())}</b></div>` : ''}
    <div class="kv t"><span>الإجمالي</span><span>${money(cartTotal())}</span></div>
    <p class="note">الدفع والتسليم حسب الاتفاق مع فريق المبيعات بعد تأكيد الطلب.</p><a class="btn btn-o btn-sm btn-block" style="margin-top:10px" href="#/cart">تعديل السلة</a></aside></div></div>`;
}
async function submitOrder(form) {
  const f = Object.fromEntries(new FormData(form));
  const err = $('#oerr'), btn = $('#osub'); err.textContent = '';
  const need = [['name', 'الاسم'], ['phone', 'رقم الهاتف'], ['governorate', 'المحافظة'], ['city', 'المدينة / المنطقة'], ['address', 'العنوان']];
  for (const [k, l] of need) if (!String(f[k] || '').trim()) { err.textContent = `${l} مطلوب`; form.elements[k].focus(); return; }
  if (!/^0\d{9,10}$/.test(toLatin(f.phone).replace(/[\s\-+()]/g, '').replace(/^0020/, '0').replace(/^20(\d{10})$/, '0$1'))) { err.textContent = 'رقم الهاتف غير صحيح (مثال: 01012345678)'; return; }
  btn.disabled = true; btn.textContent = 'جارٍ إرسال الطلب…';
  try {
    const items = cart.map((c) => ({ product_id: c.pid, qty: c.qty, options: c.opts || {} }));
    const r = await api('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, items }) });
    lsSet('zh_cust', { name: f.name, phone: f.phone, governorate: f.governorate, city: f.city, address: f.address });
    lsSet('zh_last', { ...r, customer: f });
    cart = []; saveCart();
    location.hash = '#/done/' + r.order_no;
  } catch (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = 'تأكيد وإرسال الطلب'; toast(e.message, 'err'); }
}
function waMessage(o) {
  const c = o.customer || {};
  const lines = (o.items || []).map((x, i) => `${i + 1}) ${x.name}${x.option_text ? ` (${x.option_text})` : ''} × ${x.qty} = ${plain(x.line_total)} ج.م`);
  return [`طلب جديد رقم ${o.order_no}`, c.name ? `الاسم: ${c.name}` : '', c.phone ? `الهاتف: ${c.phone}` : '', c.governorate ? `العنوان: ${c.governorate} - ${c.city} - ${c.address}` : '', lines.length ? 'الأصناف:\n' + lines.join('\n') : '', o.total != null ? `الإجمالي: ${plain(o.total)} ج.م` : '', c.notes ? `ملاحظات: ${c.notes}` : ''].filter(Boolean).join('\n');
}
function pgDone(no) {
  nav(''); setTitle('تم استلام طلبك');
  const o = lsGet('zh_last', null); const same = o && o.order_no === no;
  const data = same ? o : { order_no: no };
  view().innerHTML = `<div class="wrap sec">${steps(4)}<div class="done fade"><div class="ok">${ic('check', 44)}</div><h1 class="page-t">تم استلام طلبك بنجاح</h1>
  <div class="no">${esc(no)}</div><p>احتفظ برقم الطلب لمتابعته. سيتواصل معك فريق المبيعات لتأكيد الطلب والتوصيل.</p>
  ${same ? `<p style="margin-top:8px">إجمالي الطلب: <b style="color:var(--plum)">${money(o.total)}</b></p>` : ''}
  <div class="row" style="justify-content:center;margin-top:20px">
  ${S.whatsapp ? `<a class="btn btn-w" target="_blank" rel="noopener" href="${waBase()}?text=${encodeURIComponent(waMessage(data))}">${ic('wa', 18)} إرسال تفاصيل الطلب عبر واتساب</a>` : ''}
  <a class="btn btn-o" href="#/account">تتبع الطلب</a><a class="btn btn-p" href="#/">متابعة التسوق</a></div></div></div>`;
}

/* حسابي / تتبع الطلب */
function pgAccount(q) {
  nav('account'); setTitle('حسابي وتتبع الطلب');
  const c = lsGet('zh_cust', {}), l = lsGet('zh_last', null);
  view().innerHTML = `<div class="wrap sec"><h1 class="page-t" style="margin-bottom:16px">حسابي وتتبع الطلب</h1><div class="cart-l"><div>
  <form class="card" id="tf"><h3>تتبع حالة طلبك</h3><div class="form"><div class="f"><label>رقم الطلب</label><input class="fi" name="no" placeholder="ZH-1001" value="${esc(q.get('no') || (l ? l.order_no : ''))}" style="direction:ltr;text-align:right" required></div>
  <div class="f"><label>رقم الهاتف المسجّل بالطلب</label><input class="fi" name="phone" inputmode="tel" value="${esc(c.phone || '')}" required></div></div>
  <p class="note warn" id="terr" style="margin-top:8px"></p><button class="btn btn-p" style="margin-top:10px">عرض حالة الطلب</button></form>
  <div id="tres" style="margin-top:16px"></div></div>
  <aside class="card"><h3>بياناتي المحفوظة</h3>${c.name ? `<div class="kv"><span>الاسم</span><b>${esc(c.name)}</b></div><div class="kv"><span>الهاتف</span><b>${esc(c.phone)}</b></div><div class="kv"><span>العنوان</span><b>${esc(c.governorate || '')} - ${esc(c.city || '')}</b></div><button class="btn btn-o btn-sm btn-block" style="margin-top:12px" data-act="forget">مسح بياناتي من هذا الجهاز</button>` : '<p class="note">تُحفظ بياناتك على جهازك تلقائيًا بعد أول طلب لتسهيل الطلبات القادمة.</p>'}
  <a class="btn btn-p btn-sm btn-block" style="margin-top:10px" href="#/products">ابدأ طلبًا جديدًا</a></aside></div></div>`;
}
async function track(form) {
  const f = Object.fromEntries(new FormData(form)); const err = $('#terr'); err.textContent = '';
  try {
    const r = await api('/api/orders/track?' + new URLSearchParams({ no: f.no.trim(), phone: f.phone.trim() }));
    const o = r.order;
    $('#tres').innerHTML = `<div class="card fade"><h3>طلب ${esc(o.order_no)} <span class="status st-${o.status}">${ST[o.status] || o.status}</span></h3>
    <p class="note" style="margin-bottom:8px">تاريخ الطلب: ${new Date(o.created_at.replace(' ', 'T') + 'Z').toLocaleString('ar-EG')}</p>
    ${r.items.map((x) => `<div class="kv"><span>${esc(x.name)}${x.option_text ? ` <small class="note">(${esc(x.option_text)})</small>` : ''}<br><small class="note">${num(x.qty)} × ${money(x.unit_price)}</small></span><b>${money(x.line_total)}</b></div>`).join('')}
    <div class="kv t"><span>الإجمالي</span><span>${money(o.total)}</span></div></div>`;
  } catch (e) { err.textContent = e.message; $('#tres').innerHTML = ''; }
}

/* ---------- التوجيه ---------- */
async function route() {
  const h = location.hash.slice(1) || '/';
  const [path, qs] = h.split('?'); const q = new URLSearchParams(qs || '');
  const seg = path.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  document.body.dataset.page = seg[0] || 'home';
  try {
    if (!seg.length) return await pgHome();
    switch (seg[0]) {
      case 'categories': return pgCategories();
      case 'products': return await pgProducts(q);
      case 'product': return await pgProduct(Number(seg[1]));
      case 'cart': return await pgCart();
      case 'checkout': return await pgCheckout();
      case 'done': return pgDone(decodeURIComponent(seg[1] || ''));
      case 'account': return pgAccount(q);
      case 'about': return pgAbout();
      case 'contact': return pgContact();
      default: location.hash = '#/';
    }
  } catch (e) { errBox(e.message || 'حدث خطأ'); }
}

/* ---------- الأحداث ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, i = Number(t.dataset.i);
  if (a === 'menu') $('#nav').classList.toggle('open');
  else if (a === 'top') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  else if (a === 'quick') { const p = PR[t.dataset.id]; if (p) addToCart(p, p.min_qty); }
  else if (a === 'more') { if (listState) { const q = new URLSearchParams(listState.q); q.set('page', listState.page + 1); pgProducts(q, true); } }
  else if (a === 'gal') { $('#gm').innerHTML = `<img src="/img/${t.dataset.src}" alt="">`; document.querySelectorAll('.gal-t button').forEach((b) => b.classList.toggle('on', b === t)); }
  else if (a === 'qm') { pdSet(pdQty() - 1); } else if (a === 'qp') { pdSet(pdQty() + 1); }
  else if (a === 'carton') { pdSet(pdQty() + Number(t.dataset.n)); }
  else if (a === 'add') {
    const p = PR[t.dataset.id]; const opts = {};
    document.querySelectorAll('[data-opt]').forEach((s) => { if (s.value) opts[s.dataset.opt] = s.value; });
    addToCart(p, pdQty(), opts);
  }
  else if (a === 'cm') setLineQty(i, cart[i].qty - 1);
  else if (a === 'cp') setLineQty(i, cart[i].qty + 1);
  else if (a === 'rm') { cart.splice(i, 1); saveCart(); drawCart(); }
  else if (a === 'clear') { if (confirm('هل تريد تفريغ السلة بالكامل؟')) { cart = []; saveCart(); drawCart(); } }
  else if (a === 'forget') { localStorage.removeItem('zh_cust'); localStorage.removeItem('zh_last'); toast('تم مسح بياناتك من هذا الجهاز', 'ok'); pgAccount(new URLSearchParams()); }
});
let sugT = 0, sugSeq = 0;
document.addEventListener('input', (e) => {
  if (e.target.id === 'qi') return pdUpdate();
  if (e.target.matches('#sf [name=q]')) {
    clearTimeout(sugT); const q = e.target.value.trim(), box = $('#sug');
    if (q.length < 2) { box.hidden = true; return; }
    const seq = ++sugSeq;
    sugT = setTimeout(async () => {
      try {
        const r = await api('/api/products?' + new URLSearchParams({ q, limit: 6, sort: 'popular' }));
        if (seq !== sugSeq) return;
        box.innerHTML = r.products.length ? r.products.map((p) => `<a href="#/product/${p.id}"><i>${p.image_id ? `<img src="/img/${p.image_id}" alt="">` : catIcon(p.category_id)}</i><span>${esc(p.name)}<small>${esc(p.code || '')}</small></span><b>${money(basePrice(p))}</b></a>`).join('') + `<a class="all" href="#/products?q=${encodeURIComponent(q)}">عرض كل النتائج ←</a>` : '<p>لا توجد نتائج مطابقة</p>';
        box.hidden = false;
      } catch { box.hidden = true; }
    }, 250);
  }
});
document.addEventListener('click', (e) => { const b = $('#sug'); if (b && !e.target.closest('#sf')) b.hidden = true; else if (b && e.target.closest('#sug a')) b.hidden = true; });
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.actIn === 'cq') setLineQty(Number(t.dataset.i), t.value);
  if (t.id === 'qi') { const p = PR[$('#addb').dataset.id]; if (pdQty() < p.min_qty) $('#qi').value = p.min_qty; pdUpdate(); }
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (f.id === 'sf') { e.preventDefault(); const q = f.q.value.trim(); if (q) location.hash = '#/products?q=' + encodeURIComponent(q); }
  else if (f.id === 'ff') { e.preventDefault(); const q = new URLSearchParams(location.hash.split('?')[1] || ''); for (const [k, v] of new FormData(f)) { if (String(v).trim()) q.set(k, String(v).trim()); else q.delete(k); } q.delete('page'); location.hash = '#/products?' + q; }
  else if (f.id === 'of') { e.preventDefault(); submitOrder(f); }
  else if (f.id === 'tf') { e.preventDefault(); track(f); }
});
window.addEventListener('hashchange', route);

/* ---------- الإقلاع ---------- */
(async () => {
  try {
    const d = await api('/api/bootstrap');
    S = d.settings; CATS = d.categories; BANNERS = d.banners;
  } catch (e) {
    $('#root').innerHTML = `<div class="boot">${esc(e.message)}<br><br><button class="btn btn-p" id="retry">إعادة المحاولة</button></div>`; $('#retry').onclick = () => location.reload(); return;
  }
  shell(); route();
})();
})();
