let D = null; // public salon data
const app = $('#app');
$('#brand').innerHTML = brandHtml();
const st = { barber: null, service: null, date: null, slot: null };
const STATUS_AR = { available: ['متاح اليوم', 'ok'], delayed: ['متأخر قليلا اليوم', 'amber'], holiday: ['في إجازة اليوم', 'gray'], off_today: ['لا يعمل اليوم', 'gray'], paused: ['متوقف عن الحجز مؤقتا', 'red'], closed: ['الحجز مغلق مؤقتا', 'red'] };

async function load() {
  try { D = await pubRpc('get_public_salon', { p_slug: SLUG }); } catch (e) { D = null; app.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; return false; }
  if (!D) { app.innerHTML = '<div class="err">لم نجد هذا الصالون. تأكد من الرابط.</div>'; return false; }
  document.title = `${D.salon.name} | SOFYAN Barber`;
  return true;
}
const initials = n => esc(String(n).trim().charAt(0));
const avatar = b => b.photo_url ? `<img class="avatar" src="${esc(b.photo_url)}" alt="${esc(b.name)}" loading="lazy">` : `<div class="avatar">${initials(b.name)}</div>`;
const bookable = () => D.services.length > 0 && D.barbers.some(b => b.services.length > 0);

function hoursSummary(b) {
  if (!b.schedule.length) return '<span class="muted">لم تُحدد مواعيد العمل بعد</span>';
  const byDay = {}; b.schedule.forEach(s => (byDay[s.weekday] = byDay[s.weekday] || []).push(`${t12(s.start)} - ${t12(s.end)}`));
  return Object.keys(byDay).map(d => `<div class="muted">${WEEKDAYS[d]}: ${byDay[d].join(' و ')}</div>`).join('');
}
function t12(t) { const [h, m] = hm(t).split(':').map(Number); const d = new Date(Date.UTC(2026, 0, 1, h, m)); return d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }); }

function allHours() {
  const days = {};
  D.barbers.forEach(b => b.schedule.forEach(s => { const k = s.weekday; (days[k] = days[k] || []).push([hm(s.start), hm(s.end)]); }));
  const out = [];
  for (let i = 0; i < 7; i++) { const d = (i + 6) % 7; /* start Saturday */ if (days[d]) { const mn = days[d].map(x => x[0]).sort()[0], mx = days[d].map(x => x[1]).sort().slice(-1)[0]; out.push(`<tr><td>${WEEKDAYS[d]}</td><td>${t12(mn)} - ${t12(mx)}</td></tr>`); } else out.push(`<tr><td>${WEEKDAYS[d]}</td><td class="muted">إجازة</td></tr>`); }
  return `<table class="t"><tbody>${out.join('')}</tbody></table>`;
}

function viewHome() {
  const s = D.salon;
  const phoneBtn = s.phone ? `<a class="btn line sm" href="tel:${esc(s.phone)}">اتصل بالصالون: <span dir="ltr">${esc(s.phone)}</span></a>` : '';
  const waBtn = (s.whatsapp || s.phone) ? `<a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(s.whatsapp || s.phone, 'السلام عليكم')}">واتساب</a>` : '';
  app.innerHTML = `
  <section class="hero">
    <div style="width:84px;height:84px;margin:0 auto">${LOGO_SVG}</div>
    <h1>${esc(s.name)}</h1>
    ${s.city || s.address ? `<p class="loc"><svg class="pin" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.500a2.5 2.5 0 0 1 0 5z"/></svg> ${[s.city, s.address].filter(Boolean).map(esc).join(' - ')}</p>` : ''}
    <p>${esc(s.description || '')}</p>
    <div class="row c" style="margin-top:16px">
      <a class="btn gold" href="#/book">احجز موعدك</a>
      <a class="btn ghost" href="#/barbers">عرض الحلاقين</a>
    </div>
    ${D.settings.bookings_open ? '' : '<div class="note warn" style="color:#7a4b00;margin-top:14px">الحجز الإلكتروني مغلق مؤقتا. تواصل مع الصالون.</div>'}
    ${bookable() ? '' : '<div class="note warn" style="color:#7a4b00;margin-top:14px">الصالون يجهز مواعيده وخدماته، سيفتح الحجز قريبا.</div>'}
  </section>
  <section class="sec"><h2>الخدمات والأسعار</h2>
    ${D.services.length ? `<div class="grid">${D.services.map(x => `<div class="card"><h3>${esc(x.name)}</h3><div class="row" style="justify-content:space-between"><span class="tag gold">${money(x.price)}</span><span class="muted">${num(x.duration_min)} دقيقة تقريبا</span></div></div>`).join('')}</div>` : '<div class="card muted">لم تُضف الخدمات بعد.</div>'}
    <p class="muted">الحجز مجاني تماما، والدفع داخل الصالون بعد انتهاء الخدمة.</p>
  </section>
  <section class="sec"><h2>الحلاقون</h2>${barbersList(true)}<div class="row c" style="margin-top:12px"><a class="btn line" href="#/barbers">كل الحلاقين ومواعيدهم</a></div></section>
  <section class="sec"><h2>مواعيد العمل</h2><div class="card">${D.barbers.some(b => b.schedule.length) ? allHours() : '<span class="muted">ستظهر مواعيد العمل هنا.</span>'}${s.hours_text ? `<p>${esc(s.hours_text)}</p>` : ''}</div></section>
  <section class="sec"><h2>التواصل</h2><div class="card">${s.city || s.address ? `<p style="margin-top:0"><svg class="pin" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.500a2.5 2.5 0 0 1 0 5z"/></svg> ${[s.city, s.address].filter(Boolean).map(esc).join(' - ')}</p>` : ''}
    ${(phoneBtn || waBtn) ? `<div class="row">${phoneBtn}${waBtn}</div>` : '<p class="muted">رقم التواصل سيظهر هنا قريبا.</p>'}</div></section>
  <section class="sec"><h2>عندك حجز؟</h2><div class="card"><div class="row"><a class="btn green" href="#/my">تابع حجزك أو ألغه</a></div></div></section>
  ${footHtml()}`;
}

function barbersList(compact) {
  if (!D.barbers.length) return '<div class="card muted">لا يوجد حلاقون مسجلون بعد.</div>';
  return `<div class="grid">${D.barbers.map(b => {
    const [lbl, cls] = STATUS_AR[b.status] || ['', ''];
    const sv = b.services.map(x => { const s = D.services.find(y => y.id === x.service_id); return s ? `<span class="tag">${esc(s.name)} - ${money(x.price)}</span>` : ''; }).join(' ');
    return `<div class="card barber ${b.is_featured ? 'featured' : ''}" style="align-items:flex-start">${avatar(b)}
      <div style="flex:1;min-width:0"><h3>${esc(b.name)} ${b.is_featured ? '<span class="tag gold">الأكثر طلبا</span>' : ''}</h3>
      ${b.bio ? `<div class="muted">${esc(b.bio)}</div>` : ''}
      <div style="margin:6px 0"><span class="tag ${cls}">${lbl}</span>${b.status === 'delayed' && b.delay_until ? ` <span class="muted">تأخير حتى حوالي ${fmtTime(b.delay_until)}</span>` : ''}</div>
      ${compact ? '' : `<div style="margin:6px 0">${sv || '<span class="muted">لم تُحدد الخدمات بعد</span>'}</div>${hoursSummary(b)}`}
      <div style="margin-top:10px"><button class="btn green sm" data-book="${b.id}" ${b.services.length && b.accepting ? '' : 'disabled'}>احجز عند ${esc(b.name)}</button></div></div></div>`;
  }).join('')}</div>`;
}
function viewBarbers() {
  app.innerHTML = `<section class="sec" style="margin-top:0"><h2>الحلاقون</h2><p class="muted">اختر الحلاق الذي تفضله، ولن نحولك لحلاق آخر بدون موافقتك.</p>${barbersList(false)}</section>${footHtml()}`;
}

// ----- booking wizard -----
const STEPS = ['الحلاق', 'الخدمة', 'الموعد', 'بياناتك'];
function stepsBar(n) { return `<div class="steps">${STEPS.map((s, i) => `<span class="${i === n ? 'on' : i < n ? 'done' : ''}">${i + 1}. ${s}</span>`).join('')}</div>`; }
function viewBook(step) {
  if (!D.settings.bookings_open) { app.innerHTML = '<div class="note warn">الحجز الإلكتروني مغلق مؤقتا. تواصل مع الصالون.</div>' + contactCard(); return; }
  if (!bookable()) { app.innerHTML = '<div class="note warn">الخدمات أو الحلاقون لم يُجهزوا بعد. سيفتح الحجز قريبا.</div>' + contactCard(); return; }
  if (!st.barber) step = 0;
  if (step >= 2 && !st.service) step = 1;
  if (step === 0) {
    app.innerHTML = `${stepsBar(0)}<h2 style="color:var(--g)">اختر الحلاق</h2>` + D.barbers.map(b => {
      const [lbl, cls] = STATUS_AR[b.status] || ['', ''];
      return `<button class="opt ${b.is_featured ? 'sel' : ''}" data-pick-barber="${b.id}" ${b.services.length && b.accepting ? '' : 'disabled style="opacity:.5"'}><span class="barber">${avatar(b)}<span><b>${esc(b.name)}</b> ${b.is_featured ? '<span class="tag gold">الأكثر طلبا</span>' : ''}<br><span class="tag ${cls}">${lbl}</span></span></span><span>‹</span></button>`;
    }).join('');
  } else if (step === 1) {
    const b = D.barbers.find(x => x.id === st.barber);
    app.innerHTML = `${stepsBar(1)}<h2 style="color:var(--g)">اختر الخدمة عند ${esc(b.name)}</h2>` + b.services.map(x => { const s = D.services.find(y => y.id === x.service_id); return s ? `<button class="opt" data-pick-service="${s.id}"><span><b>${esc(s.name)}</b><br><span class="muted">${num(x.duration_min)} دقيقة</span></span><span class="tag gold">${money(x.price)}</span></button>` : ''; }).join('') + `<button class="btn line sm" data-back="0">رجوع</button>`;
  } else if (step === 2) {
    const b = D.barbers.find(x => x.id === st.barber);
    const today = D.today; const days = [];
    for (let i = 0; i <= D.settings.max_days_ahead; i++) days.push(addDays(today, i));
    app.innerHTML = `${stepsBar(2)}<h2 style="color:var(--g)">اختر اليوم والساعة</h2>
      <div class="days" id="days">${days.map(d => `<button class="day ${d === st.date ? 'sel' : ''}" data-day="${d}"><span>${WEEKDAYS[weekdayOf(d)]}</span><b>${new Date(d + 'T12:00:00Z').getUTCDate()}</b><span class="muted" style="color:inherit;opacity:.8">${new Date(d + 'T12:00:00Z').toLocaleDateString('ar-EG', { month: 'short', timeZone: 'UTC' })}</span></button>`).join('')}</div>
      <div id="slots"><p class="muted">اختر اليوم لعرض المواعيد المتاحة.</p></div><div class="row"><button class="btn line sm" data-back="1">رجوع</button></div>`;
    if (b.status === 'delayed') $('#slots').insertAdjacentHTML('beforebegin', `<div class="note warn">${esc(b.name)} متأخر قليلا اليوم، والمواعيد المعروضة اليوم تراعي هذا التأخير.</div>`);
    if (st.date) loadSlots();
  } else if (step === 3) {
    const b = D.barbers.find(x => x.id === st.barber); const s = D.services.find(y => y.id === st.service); const bs = b.services.find(x => x.service_id === st.service);
    app.innerHTML = `${stepsBar(3)}<h2 style="color:var(--g)">بياناتك</h2>
      <div class="note"><b>${esc(b.name)}</b> - ${esc(s.name)} - ${money(bs.price)}<br>${fmtDateTime(st.slot)}</div>
      <form id="f" autocomplete="on"><label class="f" for="nm">الاسم</label><input class="in" id="nm" name="name" required minlength="2" maxlength="60" autocomplete="name" value="${esc(localStorage.getItem('sb_name') || '')}">
      <label class="f" for="ph">رقم الموبايل</label><input class="in" id="ph" name="tel" type="tel" inputmode="tel" dir="ltr" required placeholder="01012345678" autocomplete="tel" value="${esc(localStorage.getItem('sb_phone') || '')}">
      <div class="muted" style="margin-top:4px">الحجز مجاني. لا يوجد دفع إلكتروني ولا عربون، والدفع داخل الصالون بعد الخدمة.</div>
      <div class="note">${esc(D.settings.cancel_policy_text)}</div>
      <div id="e"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="go" type="submit">تأكيد الحجز</button><button class="btn line sm" type="button" data-back="2">رجوع</button></div></form>`;
    $('#f').onsubmit = async ev => {
      ev.preventDefault(); const btn = $('#go'); btn.disabled = true; btn.textContent = 'جاري الحجز...'; $('#e').innerHTML = '';
      try {
        const r = await pubRpc('create_booking', { p_slug: SLUG, p_barber: st.barber, p_service: st.service, p_start: st.slot, p_name: $('#nm').value, p_phone: $('#ph').value });
        localStorage.setItem('sb_name', $('#nm').value); localStorage.setItem('sb_phone', $('#ph').value);
        rememberBooking(r); showTicket(r);
      } catch (e) { $('#e').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; btn.disabled = false; btn.textContent = 'تأكيد الحجز'; if (/محجوز|الآن/.test(errMsg(e))) { st.slot = null; setTimeout(() => viewBook(2), 1800); } }
    };
  }
}
async function loadSlots() {
  const box = $('#slots'); box.innerHTML = '<p class="muted">جاري تحميل المواعيد...</p>';
  try {
    const sl = await pubRpc('get_available_slots', { p_slug: SLUG, p_barber: st.barber, p_service: st.service, p_date: st.date });
    if (!sl.length) { box.innerHTML = '<div class="note">لا توجد مواعيد متاحة في هذا اليوم. جرّب يوما آخر.</div>'; return; }
    box.innerHTML = `<div class="slots">${sl.map(x => `<button class="slot ${x.start === st.slot ? 'sel' : ''}" data-slot="${esc(x.start)}">${fmtTime(x.start)}</button>`).join('')}</div>`;
  } catch (e) { box.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
}
function rememberBooking(r) { const l = JSON.parse(localStorage.getItem('sb_mine') || '[]'); l.unshift({ code: r.code, phone: r.phone }); localStorage.setItem('sb_mine', JSON.stringify(l.slice(0, 10))); }
function ticketHtml(r, opts = {}) {
  const exp = r.expected_start_at && r.status === 'confirmed' && r.barber_delayed && Math.abs(new Date(r.expected_start_at) - new Date(r.start_at)) > 60000;
  const salonWa = r.salon_whatsapp || r.salon_phone;
  return `<div class="ticket"><div class="muted">رقم الحجز</div><div class="code">${esc(r.code)}</div><div>${statusTag(r.status)}</div>
    <div class="kv"><span>الحلاق</span><b>${esc(r.barber_name)}</b><span>الخدمة</span><b>${esc(r.service_name)}</b><span>السعر</span><b>${money(r.price)}</b><span>الموعد</span><b>${fmtDateTime(r.start_at)}</b><span>الاسم</span><b>${esc(r.customer_name)}</b></div>
    ${exp ? `<div class="note warn">الحلاق متأخر حاليا. الوقت المتوقع لبدء خدمتك حوالي <b>${fmtTime(r.expected_start_at)}</b> (تقديري وليس موعدا مضمونا، وقد يتغير).</div>` : ''}
    <div class="muted">الحجز مجاني، والدفع داخل الصالون بعد الخدمة.</div>
    <div class="row c" style="margin-top:14px">${salonWa ? `<a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(salonWa, MSG.toSalon(r))}">أرسل تفاصيل الحجز للصالون واتساب</a>` : ''}
    ${opts.cancel && r.status === 'confirmed' ? `<button class="btn red sm" id="cancelBtn">إلغاء الحجز</button>` : ''}</div>${makerHtml()}</div>`;
}
function showTicket(r) {
  app.innerHTML = `<h2 style="color:var(--ok);text-align:center">تم تأكيد حجزك</h2>${ticketHtml(r, { cancel: true })}
  <div class="note">احتفظ برقم الحجز. تقدر تتابع حجزك أو تلغيه من صفحة «حجوزاتي» برقم الحجز ورقم موبايلك.</div>
  <div class="note">${esc(D.settings.cancel_policy_text)}</div>
  <div class="row c"><a class="btn green" href="#/my">حجوزاتي</a><a class="btn line" href="#/">الرئيسية</a></div>${footHtml()}`;
  bindCancel(r);
}
function bindCancel(r) {
  const b = $('#cancelBtn'); if (!b) return;
  b.onclick = async () => {
    if (!confirm('هل تريد إلغاء هذا الحجز؟')) return;
    try { const x = await pubRpc('cancel_booking', { p_code: r.code, p_phone: r.phone }); toast('تم إلغاء الحجز'); st.barber = st.service = st.date = st.slot = null; showMy(x.code, x.phone); }
    catch (e) { toast(errMsg(e), true); }
  };
}
function contactCard() { const s = D.salon; return `<div class="card" style="margin-top:12px"><h3>تواصل مع الصالون</h3>${s.phone ? `<a class="btn line sm" href="tel:${esc(s.phone)}">اتصل: <span dir="ltr">${esc(s.phone)}</span></a>` : '<span class="muted">رقم التواصل سيظهر قريبا</span>'}</div>`; }

// ----- my bookings -----
async function viewMy() {
  const saved = JSON.parse(localStorage.getItem('sb_mine') || '[]');
  app.innerHTML = `<section class="sec" style="margin-top:0"><h2>حجوزاتي</h2>
  <form id="lf" class="card"><label class="f" for="mph" style="margin-top:0">رقم الموبايل الذي حجزت به</label><input class="in" id="mph" type="tel" inputmode="tel" dir="ltr" required placeholder="01012345678" value="${esc(localStorage.getItem('sb_phone') || '')}">
  <label class="f" for="mcode">رقم الحجز (اختياري، لو عايز حجز واحد)</label><input class="in" id="mcode" dir="ltr" placeholder="SB-XXXXXX" style="text-transform:uppercase">
  <div class="row" style="margin-top:12px"><button class="btn green" type="submit">عرض حجوزاتي</button></div></form><div id="out"></div></section>${footHtml()}`;
  $('#lf').onsubmit = async ev => { ev.preventDefault(); showMy($('#mcode').value.trim(), $('#mph').value); };
  if (saved.length && saved[0].phone) { /* auto-load most recent */ showMy('', saved[0].phone, true); }
}
async function showMy(code, phone, quiet) {
  const out = $('#out') || (viewMy(), $('#out'));
  if (!out) return;
  out.innerHTML = '<p class="muted">جاري البحث...</p>';
  try {
    let list;
    if (code) { const r = await pubRpc('get_booking', { p_code: code, p_phone: phone }); list = r ? [r] : []; }
    else list = await pubRpc('list_my_bookings', { p_slug: SLUG, p_phone: phone });
    if (!list.length) { out.innerHTML = quiet ? '' : '<div class="note">لم نجد حجوزات بهذه البيانات. تأكد من رقم الموبايل ورقم الحجز.</div>'; return; }
    out.innerHTML = list.map((r, i) => `<div style="margin-top:14px" data-i="${i}">${ticketHtml(r, { cancel: true })}</div>`).join('') + `<div class="note">${esc(D.settings.cancel_policy_text)}</div>`;
    $$('#out [data-i]').forEach(el => { const r = list[el.dataset.i]; const b = $('#cancelBtn', el); if (b) { b.id = ''; b.onclick = async () => { if (!confirm('هل تريد إلغاء هذا الحجز؟')) return; try { await pubRpc('cancel_booking', { p_code: r.code, p_phone: r.phone }); toast('تم إلغاء الحجز'); showMy(code, phone); } catch (e) { toast(errMsg(e), true); } }; } });
  } catch (e) { out.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
}

// ----- events / routing -----
document.addEventListener('click', e => {
  const t = e.target.closest('[data-book],[data-pick-barber],[data-pick-service],[data-day],[data-slot],[data-back]'); if (!t) return;
  if (t.dataset.book) { st.barber = t.dataset.book; st.service = st.date = st.slot = null; location.hash = '#/book'; viewBook(1); }
  else if (t.dataset.pickBarber) { st.barber = t.dataset.pickBarber; st.service = st.date = st.slot = null; viewBook(1); }
  else if (t.dataset.pickService) { st.service = t.dataset.pickService; st.slot = null; if (!st.date) st.date = D.today; viewBook(2); }
  else if (t.dataset.day) { st.date = t.dataset.day; st.slot = null; $$('.day').forEach(x => x.classList.toggle('sel', x === t)); loadSlots(); }
  else if (t.dataset.slot) { st.slot = t.dataset.slot; viewBook(3); }
  else if (t.dataset.back) { viewBook(Number(t.dataset.back)); }
});
async function route() {
  if (!D && !(await load())) return;
  const r = (location.hash || '#/').slice(1);
  $$('.hdr nav a').forEach(a => a.classList.toggle('on', '#' + r === a.getAttribute('href')));
  window.scrollTo(0, 0);
  if (r === '/barbers') viewBarbers();
  else if (r === '/book') { if (!st.barber) { st.service = st.date = st.slot = null; } viewBook(st.slot ? 3 : st.service ? 2 : st.barber ? 1 : 0); }
  else if (r === '/my') viewMy();
  else viewHome();
}
window.addEventListener('hashchange', route);
route();
