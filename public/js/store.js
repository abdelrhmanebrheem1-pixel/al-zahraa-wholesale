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
const ZAHRAA_LOGO_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 931 663\" role=\"img\" aria-label=\"الزهراء للوازم الصيدليات ومستحضرات التجميل\"><path fill=\"#d52e20\" fill-rule=\"evenodd\" d=\"M322,462 L318,469 L317,477 L312,486 L307,508 L308,523 L312,527 L316,528 L324,527 L328,523 L334,512 L335,506 L334,504 L330,510 L327,512 L322,512 L316,505 L316,478 L320,471Z M185,389 L176,413 L172,430 L172,444 L179,451 L189,450 L195,444 L200,430 L199,427 L192,435 L187,435 L181,430 L180,407Z M193,215 L185,212 L174,214 L161,222 L147,236 L137,253 L127,280 L128,291 L138,299 L140,303 L121,322 L114,332 L106,349 L105,357 L109,355 L113,349 L128,334 L144,322 L171,307 L203,293 L210,286 L217,268 L217,262 L213,262 L191,272 L167,273 L159,272 L149,268 L142,261 L145,256 L154,249 L166,244 L175,244 L185,249 L196,228 L196,219Z M393,221 L390,212 L386,208 L376,208 L368,217 L360,232 L357,241 L356,253 L353,257 L351,256 L346,244 L337,233 L314,215 L306,211 L304,211 L301,214 L295,229 L298,236 L311,245 L313,245 L318,240 L321,240 L325,243 L342,265 L346,281 L348,282 L350,281 L357,265 L361,251 L362,234 L365,227 L371,222 L378,222 L381,224 L385,234 L387,235 L392,228Z M596,206 L590,213 L579,238 L579,244 L589,255 L609,271 L612,275 L616,275 L632,240 L631,236 L619,224 L608,216 L598,206Z M611,97 L608,100 L608,107 L614,117 L614,122 L612,124 L608,124 L602,120 L596,99 L593,96 L591,98 L590,103 L594,118 L594,127 L589,130 L578,130 L571,124 L570,104 L568,106 L566,116 L566,129 L568,134 L573,139 L584,139 L592,133 L594,128 L598,129 L603,133 L608,133 L612,131 L618,120 L618,109Z M497,91 L489,112 L484,132 L484,146 L486,150 L492,154 L497,154 L504,150 L511,137 L511,131 L502,138 L498,137 L493,132 L492,112Z M446,89 L438,88 L431,90 L398,104 L392,112 L392,115 L388,122 L387,131 L393,130 L421,118 L425,118 L426,121 L403,140 L373,155 L383,155 L392,153 L415,143 L423,137 L431,129 L441,111 L446,96Z M249,52 L245,55 L234,77 L232,89 L240,145 L246,219 L256,294 L257,355 L253,380 L254,384 L265,366 L270,350 L274,324 L275,282 L273,251 L266,199 L259,121 L261,119 L263,119 L267,124 L270,125 L271,117 L260,86 L254,61Z M850,291 L843,270 L833,248 L804,204 L777,172 L703,94 L685,70 L677,50 L677,30 L672,37 L664,55 L659,75 L659,86 L665,105 L666,116 L672,138 L682,189 L684,193 L696,254 L698,258 L708,313 L710,336 L703,344 L682,355 L671,359 L653,363 L630,362 L615,356 L610,351 L604,341 L597,323 L593,320 L588,327 L582,344 L580,357 L595,390 L601,410 L603,422 L602,430 L595,438 L575,450 L524,474 L496,485 L463,493 L424,494 L411,491 L390,480 L379,468 L371,452 L367,434 L368,409 L372,394 L376,389 L392,385 L410,377 L452,378 L468,376 L495,370 L513,364 L535,352 L548,339 L561,318 L569,297 L571,284 L570,271 L565,261 L556,252 L537,245 L486,244 L460,239 L448,233 L443,227 L442,221 L440,220 L435,229 L429,252 L408,269 L395,285 L381,320 L378,333 L377,355 L363,356 L353,354 L337,346 L332,340 L321,315 L319,313 L316,314 L309,330 L304,347 L306,355 L318,381 L326,409 L326,422 L324,426 L317,432 L302,441 L263,460 L211,480 L191,485 L174,487 L156,487 L141,485 L127,480 L113,471 L104,461 L98,451 L93,437 L91,426 L91,404 L98,379 L97,372 L85,402 L77,438 L77,468 L79,478 L84,492 L92,505 L102,515 L119,524 L144,528 L167,527 L208,518 L270,493 L302,473 L315,462 L329,444 L335,430 L339,410 L340,392 L342,390 L365,391 L367,393 L362,406 L355,437 L354,475 L356,487 L363,505 L369,514 L383,526 L391,530 L410,535 L447,535 L465,531 L500,520 L547,500 L581,478 L596,463 L608,442 L613,422 L614,410 L617,404 L647,403 L671,396 L686,388 L698,379 L711,365 L717,355 L721,345 L723,332 L723,296 L714,231 L697,152 L699,150 L752,205 L784,242 L796,258 L815,288 L828,317 L836,346 L838,376 L831,404 L831,409 L835,406 L844,387 L850,367 L854,345 L854,313Z M444,287 L454,296 L460,306 L463,315 L463,319 L460,322 L447,330 L424,340 L419,340 L408,335 L395,324 L391,317 L391,311 L416,289 L426,285 L439,285Z M466,339 L466,335 L473,318 L476,305 L477,280 L518,280 L535,283 L545,288 L553,296 L557,303 L555,310 L543,320 L517,332 L495,338 L475,341 L468,341Z\"/><path fill=\"#32227d\" fill-rule=\"evenodd\" d=\"M732,594 L729,592 L714,593 L710,591 L707,587 L703,587 L700,583 L695,581 L691,577 L682,575 L680,572 L673,576 L670,576 L669,571 L676,568 L673,565 L669,565 L665,569 L655,569 L649,572 L648,574 L647,573 L643,575 L609,574 L604,572 L568,573 L564,571 L560,574 L548,574 L545,572 L545,570 L540,574 L536,572 L532,574 L524,571 L522,573 L508,573 L496,569 L479,569 L469,573 L446,573 L438,574 L435,576 L427,576 L423,574 L416,581 L408,580 L402,574 L393,576 L381,575 L378,577 L368,575 L366,577 L364,576 L361,578 L355,577 L353,575 L338,574 L334,576 L316,578 L304,573 L300,573 L289,578 L288,577 L274,581 L268,577 L269,574 L267,572 L260,573 L258,571 L253,571 L249,569 L244,572 L237,571 L231,574 L222,574 L222,576 L217,580 L213,581 L209,585 L203,586 L200,590 L191,591 L189,594 L180,594 L182,596 L183,594 L186,594 L188,596 L188,599 L191,600 L194,605 L194,608 L188,614 L185,623 L190,623 L198,629 L196,635 L197,640 L200,643 L199,644 L214,646 L216,643 L223,644 L223,647 L242,647 L245,645 L252,647 L257,645 L261,648 L267,648 L269,652 L268,653 L270,654 L281,651 L302,651 L306,653 L329,652 L335,653 L338,657 L344,655 L351,655 L353,653 L361,654 L364,657 L368,655 L379,656 L385,652 L415,652 L418,654 L431,654 L433,652 L437,652 L439,654 L445,654 L448,652 L462,649 L476,650 L477,652 L485,651 L489,652 L492,656 L495,656 L499,651 L504,651 L507,649 L514,649 L519,652 L545,649 L558,653 L560,651 L587,651 L591,649 L604,650 L608,647 L615,648 L618,645 L621,645 L626,649 L649,649 L657,654 L675,652 L676,653 L678,651 L691,651 L698,649 L706,650 L703,649 L703,645 L700,643 L702,641 L708,640 L708,636 L703,636 L701,632 L705,629 L717,630 L717,628 L720,626 L718,625 L717,620 L719,617 L725,616 L724,614 L726,612 L703,610 L699,606 L699,601 L702,599 L710,598 L719,599 L722,598 L724,595Z M629,595 L633,598 L633,620 L625,625 L619,624 L618,635 L614,638 L611,637 L609,634 L609,624 L612,616 L615,613 L616,601 L623,595Z M636,590 L640,587 L643,589 L646,586 L649,586 L653,592 L652,603 L654,599 L660,595 L665,595 L672,599 L670,600 L670,612 L672,613 L673,588 L675,586 L678,586 L681,592 L680,601 L682,613 L683,589 L686,586 L689,586 L692,592 L692,620 L688,624 L687,623 L670,625 L666,634 L662,637 L657,637 L655,629 L660,625 L656,622 L655,623 L654,621 L652,621 L649,624 L644,623 L642,632 L636,637 L632,637 L630,629 L635,624 L634,622 L636,621 L637,614 L636,603 L638,599 L636,596Z M480,608 L482,603 L485,601 L489,604 L489,612 L496,613 L497,600 L495,602 L493,600 L486,599 L485,591 L489,589 L494,589 L498,592 L498,597 L504,597 L504,589 L507,586 L509,586 L512,589 L513,593 L512,607 L514,610 L515,606 L512,599 L520,596 L523,600 L524,613 L525,612 L523,611 L525,607 L525,588 L527,586 L530,586 L533,588 L534,598 L535,596 L542,596 L546,599 L549,604 L551,613 L551,599 L553,597 L557,596 L561,599 L561,612 L561,599 L565,596 L570,597 L572,595 L579,595 L583,598 L585,613 L586,589 L589,586 L592,586 L594,589 L596,586 L600,586 L603,591 L603,621 L599,624 L597,624 L594,620 L589,624 L559,624 L563,628 L563,631 L559,635 L552,635 L548,629 L550,624 L537,624 L533,621 L528,624 L523,624 L526,628 L526,631 L522,635 L515,635 L511,629 L514,625 L513,624 L509,624 L504,621 L497,625 L486,623 L482,619Z M575,606 L571,608 L571,613 L576,613Z M533,604 L533,615 L535,613 L542,613 L541,608Z M342,632 L344,627 L347,625 L350,617 L350,602 L352,600 L357,601 L359,613 L359,600 L362,596 L368,596 L365,589 L369,586 L372,586 L375,589 L374,595 L378,596 L382,601 L382,613 L392,613 L391,608 L385,606 L382,602 L385,596 L390,596 L396,599 L400,605 L402,613 L403,600 L405,597 L411,598 L413,610 L413,600 L417,596 L420,598 L424,596 L427,596 L429,598 L433,596 L437,599 L437,612 L441,599 L447,595 L452,595 L458,600 L460,597 L469,595 L474,599 L474,623 L470,633 L466,637 L461,637 L457,632 L459,631 L462,624 L457,620 L455,623 L451,624 L358,624 L354,633 L350,637 L345,637Z M465,606 L463,609 L464,613 L466,612Z M373,606 L370,606 L368,608 L368,613 L373,612Z M342,586 L345,589 L345,621 L343,623 L339,623 L337,621 L333,624 L317,623 L314,619 L313,607 L316,601 L321,604 L322,613 L329,612 L329,600 L320,600 L317,597 L317,592 L321,589 L327,589 L330,591 L330,597 L337,597 L337,589 L340,586Z M404,585 L411,586 L414,589 L414,592 L411,596 L404,596 L400,592 L401,588Z M306,589 L307,600 L305,606 L307,611 L305,615 L306,621 L304,624 L300,624 L297,620 L294,624 L291,625 L286,623 L269,624 L269,631 L265,635 L261,631 L262,624 L235,624 L238,626 L239,629 L236,635 L230,635 L226,632 L225,627 L227,624 L225,625 L224,629 L218,633 L211,631 L208,627 L206,619 L207,609 L209,607 L214,609 L216,622 L218,619 L217,593 L218,588 L220,586 L224,586 L226,588 L226,613 L228,612 L228,600 L231,596 L237,599 L237,612 L239,609 L240,600 L244,596 L252,595 L257,600 L256,606 L258,613 L268,613 L265,607 L260,606 L258,604 L257,599 L259,596 L266,595 L270,598 L276,606 L276,612 L278,612 L278,598 L280,596 L277,595 L276,588 L279,585 L287,586 L289,588 L292,586 L295,586 L297,588 L300,586 L304,586Z M289,593 L285,597 L282,596 L284,596 L287,599 L287,612 L289,612 L290,607Z\"/></svg>";
const logoHtml = () => `<span class="logo-art">${ZAHRAA_LOGO_SVG}</span>`;const telHref = () => (S.phone ? 'tel:' + String(S.phone).replace(/[^\d+]/g, '') : '');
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
  view().innerHTML = `<section class="brand-hero" aria-label="الزهراء للوازم الصيدليات ومستحضرات التجميل">
    <div class="brand-hero-inner">${logoHtml()}</div>
  </section>
  <section class="sec category-only"><div class="wrap">
    ${secHead('أقسام المنتجات')}
    ${catGrid(CATS)}
  </div></section>
  <section class="sec" id="home-products"><div class="wrap">
    ${secHead('كل المنتجات', '#/products', 'تصفح جميع المنتجات المتاحة في المتجر')}
    <div class="note">جارٍ تحميل المنتجات…</div>
  </div></section>`;
  try {
    const r = await api('/api/products?limit=200&page=1&sort=new');
    const section = $('#home-products .wrap');
    if (!section) return;
    section.innerHTML = `${secHead('كل المنتجات', '#/products', 'تصفح جميع المنتجات المتاحة في المتجر')}
      <p class="note" style="margin-bottom:12px">${num(r.total)} منتج متاح</p>
      ${r.products.length ? grid(r.products) : '<div class="empty">لا توجد منتجات منشورة حاليًا</div>'}`;
  } catch (e) {
    const section = $('#home-products .wrap');
    if (section) section.innerHTML = `${secHead('كل المنتجات', '#/products')}
      <p class="note warn">${esc(e.message || 'تعذر تحميل المنتجات')}</p>`;
  }
}
function catGrid(list) {
  if (!list.length) return '<div class="empty">لا توجد أقسام بعد</div>';
  return `<div class="cats">${list.map((c) => `<a class="cat fade ${c.image_id ? 'has' : ''}" href="#/products?cat=${c.id}">
    <div class="cat-i">${c.image_id ? `<img loading="lazy" src="/img/${c.image_id}" alt="${esc(c.name)}">` : `<span>${esc(c.icon || '🧴')}</span>`}</div>
    <div class="cat-t"><b>${esc(c.name)}</b>${c.n ? `<small>${num(c.n)} منتج</small>` : ''}</div></a>`).join('')}</div>`;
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
  sp.set('page', page); sp.set('limit', 200);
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
