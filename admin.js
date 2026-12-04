/* SOFYAN Barber - admin panel */
const app = $('#app');
$('#brand').innerHTML = brandHtml('admin.html');
let SALON = null, SETTINGS = null, BARBERS = [], SERVICES = [], BS = [], POLL = null;
const TABS = [['home', 'الرئيسية'], ['bookings', 'الحجوزات'], ['barbers', 'الحلاقون'], ['services', 'الخدمات'], ['customers', 'العملاء'], ['reports', 'التقارير'], ['settings', 'الإعدادات']];
const DAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // week starts Saturday
const guard = async (fn, btn) => { if (btn) btn.disabled = true; try { return await fn(); } catch (e) { if (e.status === 401 && !getSession()) { showLogin(); } toast(errMsg(e), true); } finally { if (btn) btn.disabled = false; } };

// ================= login =================
function showLogin(msg) {
  clearInterval(POLL); $('#topnav').innerHTML = '';
  app.innerHTML = `<form class="card login" id="lf"><div style="width:70px;margin:0 auto 6px">${LOGO_SVG}</div><h2 style="text-align:center;margin:6px 0;color:var(--g)">دخول لوحة الإدارة</h2>
  ${msg ? `<div class="err">${esc(msg)}</div>` : ''}<label class="f" for="em">البريد الإلكتروني</label><input class="in" id="em" type="email" dir="ltr" autocomplete="username" required>
  <label class="f" for="pw">كلمة المرور</label><input class="in" id="pw" type="password" dir="ltr" autocomplete="current-password" required>
  <div id="le"></div><div class="row" style="margin-top:14px"><button class="btn green" style="flex:1" id="lb" type="submit">دخول</button></div>
  <p class="muted" style="text-align:center">هذه الصفحة خاصة بإدارة الصالون فقط.</p></form>${footHtml()}`;
  $('#lf').onsubmit = async ev => {
    ev.preventDefault(); const b = $('#lb'); b.disabled = true; b.textContent = 'جاري الدخول...'; $('#le').innerHTML = '';
    try {
      const r = await rawFetch('/auth/v1/token?grant_type=password', { body: { email: $('#em').value.trim(), password: $('#pw').value } });
      setSession({ access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || (Date.now() / 1000 + r.expires_in), email: $('#em').value.trim() });
      await boot();
    } catch (e) {
      $('#le').innerHTML = `<div class="err">${/invalid|credentials/i.test(errMsg(e)) ? 'البريد أو كلمة المرور غير صحيحة' : esc(errMsg(e))}</div>`; b.disabled = false; b.textContent = 'دخول';
    }
  };
}
function logout() { rawFetch('/auth/v1/logout', { token: getSession()?.access_token }).catch(() => { }); setSession(null); SALON = null; showLogin(); }

async function boot() {
  if (!getSession()) return showLogin();
  try {
    const adm = await tbl.get('salon_admins', 'select=salon_id');
    if (!adm.length) { setSession(null); return showLogin('هذا الحساب ليس مديرا لأي صالون.'); }
    await loadAll();
  } catch (e) { if (e.status === 401) { setSession(null); return showLogin('سجّل الدخول من جديد'); } app.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; return; }
  $('#topnav').innerHTML = `<a href="index.html" target="_blank" rel="noopener">صفحة العملاء</a><button id="lo">خروج</button>`;
  $('#lo').onclick = logout;
  route();
}
async function loadAll() {
  const [s, se, b, sv, bs] = await Promise.all([tbl.get('salons', 'select=*'), tbl.get('settings', 'select=*'), tbl.get('barbers', 'select=*&order=sort_order,name'), tbl.get('services', 'select=*&order=sort_order,name'), tbl.get('barber_services', 'select=*')]);
  SALON = s[0]; SETTINGS = se[0]; BARBERS = b; SERVICES = sv; BS = bs;
}
const activeBarbers = () => BARBERS.filter(b => b.is_active);
const servicesOf = bid => BS.filter(x => x.barber_id === bid).map(x => { const s = SERVICES.find(y => y.id === x.service_id); return s && s.is_active ? { ...s, duration: x.duration_override_min || s.duration_min, price: x.price_override ?? s.price } : null; }).filter(Boolean);

// ================= routing =================
function route() {
  clearInterval(POLL);
  const r = (location.hash || '#/home').slice(2) || 'home';
  const tabs = `<div class="tabs">${TABS.map(([k, n]) => `<a href="#/${k}" class="${k === r ? 'on' : ''}">${n}</a>`).join('')}</div>`;
  app.innerHTML = tabs + '<div id="view"><div class="card">جاري التحميل...</div></div>';
  window.scrollTo(0, 0);
  const v = { home: viewHome, bookings: viewBookings, barbers: viewBarbers, services: viewServices, customers: viewCustomers, reports: viewReports, settings: viewSettings }[r] || viewHome;
  guard(v);
}
window.addEventListener('hashchange', () => { if (SALON) route(); });

// ================= actions & notifications =================
async function notifyModal(type, b, text, expected) {
  const msg = text;
  const has = !!b.phone;
  const m = modal(`<h3>إشعار العميل عبر واتساب</h3><p class="muted">${has ? `إلى ${esc(b.customer_name)} - <span dir="ltr">${esc(b.phone)}</span>` : 'هذا العميل لا يوجد له رقم هاتف.'}</p>
    <textarea class="in" id="nm" rows="8">${esc(msg)}</textarea>
    <div class="note">الرسالة تُفتح جاهزة في واتساب وأنت تضغط إرسال بنفسك. لا يوجد إرسال تلقائي.</div>
    <div class="row">${has ? '<button class="btn ok" id="nsend">فتح واتساب</button>' : ''}<button class="btn line" id="nx">إغلاق</button></div>`);
  $('#nx', m).onclick = () => m.remove();
  if (has) $('#nsend', m).onclick = async () => {
    const text2 = $('#nm', m).value;
    try { const id = await adminRpc('admin_log_notification', { p_appointment: b.id, p_type: type, p_message: text2, p_expected: expected || null }); window.open(waLink(b.phone, text2), '_blank'); adminRpc('admin_mark_notification_opened', { p_id: id }).catch(() => { }); m.remove(); } catch (e) { toast(errMsg(e), true); }
  };
}
function actionButtons(a) {
  const btn = (act, label, cls = 'line') => `<button class="btn ${cls} sm" data-act="${act}" data-id="${a.id}">${label}</button>`;
  let h = '';
  if (a.status === 'confirmed') h = btn('arrive', 'وصل', 'green') + btn('start', 'بدء الخدمة', 'ok') + (a.kind === 'booking' ? btn('noshow', 'لم يحضر') + btn('edit', 'تعديل الموعد') : '') + btn('cancel', 'إلغاء', 'red') + (a.phone ? btn('remind', 'تذكير') : '');
  else if (a.status === 'arrived') h = btn('start', 'بدء الخدمة', 'ok') + btn('cancel', 'إلغاء', 'red');
  else if (a.status === 'in_service') h = btn('finish', 'إنهاء الخدمة', 'ok');
  return h;
}
let ACT_CACHE = {};
async function doAction(act, id) {
  const a = ACT_CACHE[id]; if (!a) return;
  if (act === 'arrive') { await adminRpc('admin_set_status', { p_id: id, p_action: 'arrive' }); toast('تم تسجيل وصول العميل'); }
  else if (act === 'start') { await adminRpc('admin_set_status', { p_id: id, p_action: 'start' }); toast('بدأت الخدمة'); }
  else if (act === 'finish') {
    const v = prompt("المبلغ المحصل (جنيه):", a.price ?? ""); if (v === null) return; const amt = Number(String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (!isFinite(amt) || amt < 0) return toast('مبلغ غير صالح', true);
    await adminRpc('admin_set_status', { p_id: id, p_action: 'finish', p_amount: amt }); toast('تم إنهاء الخدمة وتسجيل المبلغ');
  } else if (act === 'noshow') { if (!confirm('تسجيل عدم حضور ' + a.customer_name + '؟')) return; await adminRpc('admin_set_status', { p_id: id, p_action: 'no_show' }); toast('تم تسجيل عدم الحضور'); }
  else if (act === 'cancel') {
    if (!confirm('إلغاء حجز ' + a.customer_name + '؟')) return;
    const r = await adminRpc('admin_set_status', { p_id: id, p_action: 'cancel' }); toast('تم الإلغاء');
    await refreshView(); if (r.phone && r.kind === 'booking') notifyModal('cancel', { ...r, id }, MSG.cancel(r, 'admin')); return;
  } else if (act === 'remind') { return notifyModal('reminder', { ...a, id }, MSG.reminder({ ...a, salon_name: SALON.name })); }
  else if (act === 'edit') return editBooking(a);
  await refreshView();
}
document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t) return; guard(() => doAction(t.dataset.act, t.dataset.id), t); });
async function refreshView() { const r = (location.hash || '#/home').slice(2) || 'home'; if (['home', 'bookings'].includes(r)) { const v = r === 'home' ? viewHome : viewBookings; await v(true); } }

function editBooking(a) {
  const bars = activeBarbers().filter(b => servicesOf(b.id).some(s => s.id === a.service_id));
  const m = modal(`<h3>تعديل موعد ${esc(a.customer_name)}</h3><p class="muted">${esc(a.service_name)} - ${fmtDateTime(a.start_at)}</p>
    <label class="f">الحلاق</label><select class="in" id="eb">${bars.map(b => `<option value="${b.id}" ${b.id === a.barber_id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
    <label class="f">اليوم</label><input class="in" type="date" id="ed" value="${cairoDate(a.start_at)}" min="${cairoDate()}">
    <label class="f">الساعات المتاحة</label><div id="es" class="slots"></div><div id="ee"></div>
    <div class="row" style="margin-top:12px"><button class="btn gold" id="esave" disabled>حفظ التعديل</button><button class="btn line" id="ex">إغلاق</button></div>`);
  let chosen = null;
  const load = async () => {
    $('#es', m).innerHTML = '<span class="muted">جاري التحميل...</span>'; chosen = null; $('#esave', m).disabled = true;
    try {
      const sl = await adminRpc('admin_slots', { p_barber: $('#eb', m).value, p_service: a.service_id, p_date: $('#ed', m).value });
      $('#es', m).innerHTML = sl.length ? sl.map(x => `<button class="slot" data-s="${esc(x.start)}">${fmtTime(x.start)}</button>`).join('') : '<span class="muted">لا توجد مواعيد متاحة</span>';
      $$('.slot', m).forEach(s => s.onclick = () => { chosen = s.dataset.s; $$('.slot', m).forEach(z => z.classList.toggle('sel', z === s)); $('#esave', m).disabled = false; });
    } catch (e) { $('#es', m).innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
  };
  $('#eb', m).onchange = load; $('#ed', m).onchange = load; load();
  $('#ex', m).onclick = () => m.remove();
  $('#esave', m).onclick = ev => guard(async () => {
    const r = await adminRpc('admin_reschedule', { p_id: a.id, p_start: chosen, p_barber: $('#eb', m).value });
    m.remove(); toast('تم تعديل الموعد'); await refreshView();
    if (r.phone) notifyModal('reschedule', { ...r, id: a.id }, MSG.reschedule(r, a.start_at));
  }, ev.target);
}

// ================= home (dashboard + live queue) =================
async function viewHome(quiet) {
  const [dash, queue] = await Promise.all([adminRpc('admin_dashboard'), adminRpc('admin_queue')]);
  ACT_CACHE = {};
  queue.forEach(q => q.items.forEach(i => { ACT_CACHE[i.id] = { ...i, price: (i.price ?? 0), service_id: null }; }));
  const today = cairoDate();
  const apps = await adminRpc('admin_appointments', { p_from: today, p_to: today });
  apps.forEach(a => { ACT_CACHE[a.id] = a; });
  const setup = dash.setup; const todo = [];
  if (!setup.has_phone) todo.push('أضف رقم هاتف الصالون (الإعدادات)');
  if (!setup.services_priced) todo.push('فعّل خدمة واحدة على الأقل وحدد سعرها (الخدمات)');
  if (!setup.barbers_with_services) todo.push('حدد الخدمات التي يقدمها كل حلاق (الحلاقون)');
  if (!setup.barbers_with_hours) todo.push('حدد مواعيد عمل الحلاقين (الحلاقون)');
  const last = Number(localStorage.getItem('sb_last_backup') || 0); const stale = !todo.length && (!last || (Date.now() - last) > 7 * 864e5);
  const v = $('#view');
  v.innerHTML = `
  ${todo.length ? `<div class="note warn"><b>خطوات لتجهيز الحجز للعملاء:</b><ul style="margin:6px 0 0;padding-inline-start:20px">${todo.map(t => `<li>${t}</li>`).join('')}</ul></div>` : ''}
  ${stale ? `<div class="note">لم تحفظ نسخة احتياطية منذ أكثر من أسبوع. من الإعدادات ثم تصدير نسخة احتياطية.</div>` : ''}
  <div class="stats">
   ${[['حجوزات اليوم', dash.today_total], ['الحجوزات القادمة', dash.upcoming], ['وصلوا اليوم', dash.arrived_total], ['ينتظرون', dash.waiting], ['تحت الخدمة', dash.in_service], ['مكتملة اليوم', dash.completed], ['ملغاة اليوم', dash.cancelled], ['لم يحضروا اليوم', dash.no_show]].map(([l, n]) => `<div class="stat"><b>${num(n)}</b><span>${l}</span></div>`).join('')}
   <div class="stat"><b>${money(dash.revenue_today)}</b><span>إيراد اليوم</span></div><div class="stat"><b>${money(dash.revenue_total)}</b><span>إجمالي الإيرادات المسجلة</span></div></div>
  <div class="row" style="margin:14px 0"><button class="btn green" id="refreshSched">تحديث المواعيد</button><span class="muted">يعيد حساب أوقات العملاء بعد التأخير ويجهز رسائل للمتأثرين</span></div>
  <section class="sec" style="margin-top:8px"><h2>الطابور المباشر</h2>${queue.length ? queue.map(queueCard).join('') : '<div class="card muted">لا يوجد حلاقون.</div>'}</section>
  <button class="btn gold big-add" id="addWalk">+ إضافة عميل بدون حجز</button>${footHtml()}`;
  $('#addWalk').onclick = addWalkin;
  $('#refreshSched').onclick = e => guard(() => refreshSchedule(null), e.target);
  $$('[data-delay]').forEach(b => b.onclick = () => delayModal(b.dataset.delay));
  $$('[data-cleardelay]').forEach(b => b.onclick = ev => guard(async () => { if (!confirm('إنهاء التأخير؟')) return; await adminRpc('admin_clear_delay', { p_barber: b.dataset.cleardelay }); toast('تم إنهاء التأخير'); await viewHome(true); await refreshSchedule(b.dataset.cleardelay, true); }, ev.target));
  clearInterval(POLL); POLL = setInterval(() => { if (!document.hidden && !$('.modal') && ((location.hash || '#/home') === '#/home')) viewHome(true).catch(() => { }); }, 30000);
}
function queueCard(q) {
  const delayed = q.delay_until && new Date(q.delay_until) > new Date();
  return `<div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(q.barber_name)} ${q.is_featured ? '<span class="tag gold">الأكثر طلبا</span>' : ''}</h3>
   <div class="row">${delayed ? `<span class="tag amber">متأخر حتى ${fmtTime(q.delay_until)}</span><button class="btn line sm" data-cleardelay="${q.barber_id}">إنهاء التأخير</button>` : ''}<button class="btn line sm" data-delay="${q.barber_id}">تسجيل تأخير</button></div></div>
   ${q.items.length ? q.items.map(i => `<div class="q-item ${i.status === 'in_service' ? 'now' : ''}"><div><b>${esc(i.customer_name)}</b> ${statusTag(i.status)} ${i.kind === 'walkin' ? '<span class="tag">بدون حجز</span>' : ''}<div class="muted">${esc(i.service_name)}${i.phone ? ` - <span dir="ltr">${esc(i.phone)}</span>` : ''}</div>
     <div class="muted">${i.kind === 'booking' ? `موعده ${fmtTime(i.start_at)} - ` : ''}${i.status === 'in_service' ? `بدأ ${fmtTime(i.exp_start)}` : `<b>الوقت المتوقع للبدء (تقريبي): ${fmtTime(i.exp_start)}</b>`}${i.late_minutes > 0 ? ` <span class="tag amber">تأخير ${num(i.late_minutes)} د</span>` : ''}</div></div>
     <div class="row">${actionButtons(i)}</div></div>`).join('') : '<p class="muted">لا يوجد عملاء في الطابور الآن.</p>'}
   <div class="muted" style="margin-top:6px">الحجوزات المؤكدة لها الأولوية، والعميل بدون حجز يُدخل في أقرب فراغ لا يتعارض مع حجز مؤكد.</div></div>`;
}
function addWalkin() {
  const bars = activeBarbers().filter(b => servicesOf(b.id).length);
  if (!bars.length) return toast('حدد الخدمات للحلاقين أولا (الحلاقون)', true);
  const feat = bars.find(b => b.is_featured) || bars[0];
  const m = modal(`<h3>إضافة عميل بدون حجز</h3><form id="wf"><label class="f" style="margin-top:0">اسم العميل</label><input class="in" id="wn" required maxlength="60" autofocus>
   <label class="f">رقم الهاتف (اختياري)</label><input class="in" id="wp" type="tel" inputmode="tel" dir="ltr" placeholder="01012345678">
   <label class="f">الحلاق المطلوب</label><select class="in" id="wb">${bars.map(b => `<option value="${b.id}" ${b.id === feat.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
   <label class="f">الخدمة</label><select class="in" id="ws"></select><div class="muted" style="margin-top:6px">وقت الوصول يُسجل الآن تلقائيا.</div><div id="we"></div>
   <div class="row" style="margin-top:12px"><button class="btn gold" type="submit" id="wgo">إضافة للطابور</button><button class="btn line" type="button" id="wx">إلغاء</button></div></form>`);
  const fill = () => { $('#ws', m).innerHTML = servicesOf($('#wb', m).value).map(s => `<option value="${s.id}">${esc(s.name)} - ${money(s.price)} (${num(s.duration)} د)</option>`).join(''); };
  $('#wb', m).onchange = fill; fill(); $('#wx', m).onclick = () => m.remove();
  $('#wf', m).onsubmit = ev => { ev.preventDefault(); guard(async () => {
    try {
      const r = await adminRpc('admin_add_walkin', { p_name: $('#wn', m).value, p_phone: $('#wp', m).value, p_barber: $('#wb', m).value, p_service: $('#ws', m).value });
      m.remove(); toast(`تمت الإضافة. الوقت المتوقع للبدء حوالي ${fmtTime(r.expected_start_at)} (تقريبي)`); await viewHome(true);
    } catch (e) { $('#we', m).innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
  }, $('#wgo', m)); };
}
function delayModal(barberId) {
  const b = BARBERS.find(x => x.id === barberId);
  const m = modal(`<h3>تسجيل تأخير عند ${esc(b.name)}</h3><p class="muted">الحلاق لن يبدأ عميلا جديدا قبل انتهاء مدة التأخير. سيُعاد حساب الأوقات المتوقعة.</p>
   <div class="row">${[10, 15, 20, 30, 45, 60].map(x => `<button class="btn line sm" data-m="${x}">${num(x)} دقيقة</button>`).join('')}</div>
   <label class="f">أو اكتب المدة بالدقائق</label><input class="in" id="dm" type="number" min="1" max="600" inputmode="numeric">
   <label class="f">سبب (اختياري)</label><input class="in" id="dn" maxlength="100"><div id="de"></div>
   <div class="row" style="margin-top:12px"><button class="btn gold" id="dgo">تسجيل التأخير</button><button class="btn line" id="dx">إلغاء</button></div>`);
  $$('[data-m]', m).forEach(x => x.onclick = () => { $('#dm', m).value = x.dataset.m; });
  $('#dx', m).onclick = () => m.remove();
  $('#dgo', m).onclick = ev => guard(async () => {
    const mins = parseInt($('#dm', m).value, 10); if (!(mins >= 1)) return ($('#de', m).innerHTML = '<div class="err">اكتب مدة التأخير</div>');
    await adminRpc('admin_record_delay', { p_barber: barberId, p_minutes: mins, p_note: $('#dn', m).value || null }); m.remove(); toast('تم تسجيل التأخير'); await viewHome(true); await refreshSchedule(barberId, true);
  }, ev.target);
}
async function refreshSchedule(barberId, afterDelay) {
  const aff = await adminRpc('admin_refresh_schedule', { p_barber: barberId });
  if (!afterDelay) await viewHome(true);
  if (!aff.length) { if (!afterDelay) toast('تم تحديث المواعيد. لا يوجد عملاء تغير وقتهم.'); return; }
  const m = modal(`<h3>تم تحديث المواعيد</h3><p class="muted">هؤلاء العملاء تغير وقتهم المتوقع. اضغط لإرسال رسالة واتساب جاهزة لكل واحد.</p>
   ${aff.map(a => `<div class="q-item"><div><b>${esc(a.customer_name)}</b><div class="muted">${esc(a.barber_name)} - كان ${fmtTime(a.start_at)} والمتوقع حوالي ${fmtTime(a.expected_start_at)} ${a.delay_minutes ? `(تأخير ${num(a.delay_minutes)} د)` : '(رجع للموعد الأصلي)'}</div></div><button class="btn ok sm" data-n="${a.id}">رسالة واتساب</button></div>`).join('')}
   <div class="row" style="margin-top:12px"><button class="btn line" id="rx">إغلاق</button></div>`);
  $('#rx', m).onclick = () => m.remove();
  $$('[data-n]', m).forEach(btn => btn.onclick = () => { const a = aff.find(x => x.id === btn.dataset.n); notifyModal('delay', { id: a.id, customer_name: a.customer_name, phone: a.phone }, MSG.delay({ customer_name: a.customer_name, barber_name: a.barber_name, salon_name: SALON.name, start_at: a.start_at, code: a.code }, a.expected_start_at), a.expected_start_at); });
}

// ================= bookings =================
let BF = { from: null, to: null, barber: '', status: '', q: '' };
async function viewBookings(quiet) {
  if (!BF.from) { BF.from = cairoDate(); BF.to = addDays(cairoDate(), 7); }
  const v = $('#view');
  if (!quiet || !$('#bq')) {
    v.innerHTML = `<div class="card"><div class="row"><div><label class="f" style="margin:0">من</label><input class="in" type="date" id="bf" value="${BF.from}"></div><div><label class="f" style="margin:0">إلى</label><input class="in" type="date" id="bt" value="${BF.to}"></div>
     <div><label class="f" style="margin:0">الحلاق</label><select class="in" id="bb"><option value="">الكل</option>${BARBERS.map(b => `<option value="${b.id}" ${BF.barber === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
     <div><label class="f" style="margin:0">الحالة</label><select class="in" id="bs"><option value="">الكل</option>${Object.entries(STATUS).map(([k, [n]]) => `<option value="${k}" ${BF.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
     <div style="flex:1;min-width:180px"><label class="f" style="margin:0">بحث بالاسم أو الهاتف أو رقم الحجز</label><input class="in" id="bq" value="${esc(BF.q)}"></div></div>
     <div class="row" style="margin-top:10px"><button class="btn green sm" id="bgo">بحث</button><button class="btn line sm" id="btoday">اليوم</button><button class="btn line sm" id="bweek">7 أيام</button></div></div><div id="blist" style="margin-top:12px"></div><button class="btn gold big-add" id="addWalk">+ إضافة عميل بدون حجز</button>`;
    const read = () => { BF = { from: $('#bf').value, to: $('#bt').value, barber: $('#bb').value, status: $('#bs').value, q: $('#bq').value }; };
    $('#bgo').onclick = () => guard(async () => { read(); await viewBookings(true); });
    $('#bq').onkeydown = e => { if (e.key === 'Enter') $('#bgo').click(); };
    $('#btoday').onclick = () => { $('#bf').value = $('#bt').value = cairoDate(); $('#bgo').click(); };
    $('#bweek').onclick = () => { $('#bf').value = cairoDate(); $('#bt').value = addDays(cairoDate(), 7); $('#bgo').click(); };
    $('#addWalk').onclick = addWalkin;
  }
  const list = await adminRpc('admin_appointments', { p_from: BF.from, p_to: BF.to, p_barber: BF.barber || null, p_status: BF.status || null, p_q: BF.q || null });
  ACT_CACHE = {}; list.forEach(a => ACT_CACHE[a.id] = a);
  $('#blist').innerHTML = list.length ? `<div class="muted" style="margin:4px 0">${num(list.length)} نتيجة</div>` + list.map(a => `<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><div><b>${esc(a.customer_name)}</b> ${statusTag(a.status)} ${a.kind === 'walkin' ? '<span class="tag">بدون حجز</span>' : ''}
    <div class="muted">${a.phone ? `<span dir="ltr">${esc(a.phone)}</span> - ` : ''}${esc(a.service_name)} - ${esc(a.barber_name)} - ${money(a.price)}</div>
    <div class="muted">${a.start_at ? fmtDateTime(a.start_at) : 'وصل ' + fmtDateTime(a.arrived_at || a.created_at)}${a.expected_start_at && ['confirmed', 'arrived'].includes(a.status) && Math.abs(new Date(a.expected_start_at) - new Date(a.start_at || a.expected_start_at)) > 60000 ? ` <span class="tag amber">المتوقع ${fmtTime(a.expected_start_at)}</span>` : ''} - <span dir="ltr">${esc(a.code)}</span></div>
    ${a.cancel_reason ? `<div class="muted">سبب الإلغاء: ${esc(a.cancel_reason)}</div>` : ''}</div><div class="row">${actionButtons(a)}</div></div></div>`).join('') : '<div class="card muted">لا توجد حجوزات بهذه المعايير.</div>';
}

// ================= barbers =================
async function viewBarbers() {
  const v = $('#view');
  v.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0;color:var(--g)">الحلاقون</h2><button class="btn gold" id="nb">+ حلاق جديد</button></div>
   <div class="grid" style="margin-top:12px">${BARBERS.map(b => `<div class="card barber ${b.is_featured ? 'featured' : ''}">${b.photo_url ? `<img class="avatar" src="${esc(b.photo_url)}" alt="">` : `<div class="avatar">${esc(b.name.charAt(0))}</div>`}
     <div style="flex:1"><h3>${esc(b.name)}</h3><div>${b.is_active ? '' : '<span class="tag gray">موقوف</span> '}${b.accepting_bookings ? '<span class="tag ok">يستقبل حجوزات</span>' : '<span class="tag red">الحجز متوقف</span>'}</div>
     <div class="muted">${servicesOf(b.id).length} خدمات${b.max_daily_bookings ? ` - حد يومي ${num(b.max_daily_bookings)}` : ''}</div><div class="row" style="margin-top:8px"><button class="btn green sm" data-eb="${b.id}">تعديل</button><button class="btn line sm" data-tb="${b.id}">${b.accepting_bookings ? 'إيقاف الحجز مؤقتا' : 'تفعيل الحجز'}</button></div></div></div>`).join('')}</div>${footHtml()}`;
  $('#nb').onclick = () => barberModal(null);
  $$('[data-eb]').forEach(b => b.onclick = () => barberModal(b.dataset.eb));
  $$('[data-tb]').forEach(b => b.onclick = ev => guard(async () => { const x = BARBERS.find(y => y.id === b.dataset.tb); await tbl.patch('barbers', 'id=eq.' + x.id, { accepting_bookings: !x.accepting_bookings }); await loadAll(); toast(x.accepting_bookings ? 'تم إيقاف الحجز للحلاق مؤقتا' : 'تم تفعيل الحجز'); viewBarbers(); }, ev.target));
}
async function resizeImage(file, max = 480) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
}
async function barberModal(id) {
  let b = id ? BARBERS.find(x => x.id === id) : null;
  const hoursRows = id ? await tbl.get('working_hours', 'select=*&barber_id=eq.' + id + '&order=start_time') : [];
  const breaks = id ? await tbl.get('breaks', 'select=*&barber_id=eq.' + id + '&order=start_time') : [];
  const hol = id ? await tbl.get('holidays', 'select=*&barber_id=eq.' + id + '&order=date_from') : [];
  const m = modal(`<h3>${b ? 'تعديل ' + esc(b.name) : 'حلاق جديد'}</h3>
  <label class="f" style="margin-top:0">الاسم</label><input class="in" id="bn" value="${esc(b?.name || '')}" maxlength="60">
  <label class="f">نبذة (اختياري)</label><input class="in" id="bi" value="${esc(b?.bio || '')}" maxlength="140">
  <label class="f">الصورة الشخصية</label><div class="row">${b?.photo_url ? `<img class="avatar" id="bp" src="${esc(b.photo_url)}">` : `<div class="avatar" id="bp">${esc((b?.name || '').trim().charAt(0) || '؟')}</div>`}${fileBtn('bfile', 'image/*', 'اختيار صورة')}</div>
  <div class="switch" style="margin-top:10px"><input type="checkbox" id="bfeat" ${b?.is_featured ? 'checked' : ''}><label for="bfeat">الحلاق الأكثر طلبا (يظهر بشكل مميز، بدون تغيير ترتيب المواعيد)</label></div>
  <div class="switch"><input type="checkbox" id="bacc" ${b ? (b.accepting_bookings ? 'checked' : '') : 'checked'}><label for="bacc">يستقبل حجوزات</label></div>
  <div class="switch"><input type="checkbox" id="bact" ${b ? (b.is_active ? 'checked' : '') : 'checked'}><label for="bact">ظاهر للعملاء (نشط)</label></div>
  <label class="f">أقصى عدد حجوزات يوميا (اتركه فارغا لعدم التحديد)</label><input class="in" id="bmax" type="number" min="1" value="${b?.max_daily_bookings || ''}">
  <div id="be"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="bsave">${b ? 'حفظ' : 'إضافة الحلاق'}</button><button class="btn line" id="bx">إغلاق</button></div>
  <div id="more" class="${b ? '' : 'hidden'}">
   <hr><h3>الخدمات التي يقدمها</h3><div id="bsv"></div><button class="btn green sm" id="bsvsave">حفظ الخدمات</button>
   <hr><h3>مواعيد العمل</h3><div id="bh"></div><div class="row"><button class="btn green sm" id="bhsave">حفظ مواعيد العمل</button><button class="btn line sm" id="bhcopy">نسخ أول يوم لكل الأيام المفعلة</button></div>
   <hr><h3>فترات الراحة</h3><div id="bbr"></div><div class="row"><select class="in" id="brd" style="width:auto"><option value="">كل الأيام</option>${DAY_ORDER.map(d => `<option value="${d}">${WEEKDAYS[d]}</option>`).join('')}</select><input class="in" type="time" id="brs" style="width:auto"><input class="in" type="time" id="bre" style="width:auto"><input class="in" id="brl" placeholder="الاسم (صلاة، غداء)" style="width:auto"><button class="btn green sm" id="bradd">إضافة</button></div>
   <hr><h3>إجازات هذا الحلاق</h3><div id="bho"></div><div class="row"><input class="in" type="date" id="hf" style="width:auto"><input class="in" type="date" id="ht" style="width:auto"><input class="in" id="hr" placeholder="السبب" style="width:auto"><button class="btn green sm" id="hadd">إضافة إجازة</button></div></div>`);
  $('#bx', m).onclick = () => m.remove();
  let photoBlob = null;
  $('#bfile', m).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { photoBlob = await resizeImage(f); const url = URL.createObjectURL(photoBlob); $('#bp', m).outerHTML = `<img class="avatar" id="bp" src="${url}">`; } catch (x) { toast('تعذر قراءة الصورة', true); } };
  const refreshOuter = async () => { await loadAll(); if ((location.hash || '#/home') === '#/barbers') viewBarbers(); };
  $('#bsave', m).onclick = ev => guard(async () => {
    const name = $('#bn', m).value.trim(); if (name.length < 2) return ($('#be', m).innerHTML = '<div class="err">اكتب اسم الحلاق</div>');
    const row = { name, bio: $('#bi', m).value.trim() || null, is_featured: $('#bfeat', m).checked, accepting_bookings: $('#bacc', m).checked, is_active: $('#bact', m).checked, max_daily_bookings: parseInt($('#bmax', m).value, 10) || null };
    let rec;
    if (b) rec = (await tbl.patch('barbers', 'id=eq.' + b.id, row))[0]; else rec = (await tbl.insert('barbers', { ...row, salon_id: SALON.id, sort_order: BARBERS.length }))[0];
    if (photoBlob) {
      const path = `${SALON.id}/${rec.id}.jpg`;
      await authed(`/storage/v1/object/barber-photos/${path}`, { method: 'POST', body: photoBlob, headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' } });
      rec = (await tbl.patch('barbers', 'id=eq.' + rec.id, { photo_url: `${SB_URL}/storage/v1/object/public/barber-photos/${path}?v=${Date.now()}` }))[0];
    }
    toast(b ? 'تم الحفظ' : 'تمت إضافة الحلاق. حدد خدماته ومواعيده الآن.'); await loadAll(); b = BARBERS.find(x => x.id === rec.id); m.remove(); if ((location.hash || '#/home') === '#/barbers') viewBarbers(); if (!id) barberModal(rec.id);
  }, ev.target);
  if (!b) return;
  // services
  const mine = BS.filter(x => x.barber_id === b.id);
  $('#bsv', m).innerHTML = SERVICES.length ? SERVICES.map(s => { const x = mine.find(y => y.service_id === s.id); return `<div class="hours-row"><input type="checkbox" data-s="${s.id}" id="sv${s.id}" ${x ? 'checked' : ''}><label for="sv${s.id}" style="min-width:110px"><b>${esc(s.name)}</b> ${s.is_active ? '' : '<span class="tag gray">موقوفة</span>'}</label>
    <input class="in" style="width:100px" type="number" min="5" placeholder="${s.duration_min} د" data-d="${s.id}" value="${x?.duration_override_min || ''}" title="مدة خاصة بهذا الحلاق (اختياري)"><input class="in" style="width:110px" type="number" min="0" step="0.5" placeholder="${s.price} ج" data-p="${s.id}" value="${x?.price_override ?? ''}" title="سعر خاص (اختياري)"></div>`; }).join('') + '<div class="muted">الخانتان: مدة وسعر خاصان بهذا الحلاق (اختياري). اتركهما فارغتين لاستخدام الافتراضي.</div>' : '<div class="muted">أضف خدمات أولا من تبويب الخدمات.</div>';
  $('#bsvsave', m).onclick = ev => guard(async () => {
    const rows = $$('[data-s]', m).filter(c => c.checked).map(c => ({ barber_id: b.id, salon_id: SALON.id, service_id: c.dataset.s, duration_override_min: parseInt($(`[data-d="${c.dataset.s}"]`, m).value, 10) || null, price_override: $(`[data-p="${c.dataset.s}"]`, m).value === '' ? null : Number($(`[data-p="${c.dataset.s}"]`, m).value) }));
    await tbl.del('barber_services', 'barber_id=eq.' + b.id); if (rows.length) await tbl.insert('barber_services', rows); await loadAll(); toast('تم حفظ الخدمات');
  }, ev.target);
  // hours
  const hRender = () => {
    $('#bh', m).innerHTML = DAY_ORDER.map(d => { const rs = hoursRows.filter(h => h.weekday === d); return `<div class="hours-row" data-day="${d}"><input type="checkbox" class="hon" ${rs.length ? 'checked' : ''}><b style="min-width:70px">${WEEKDAYS[d]}</b><span class="rngs">${(rs.length ? rs : [{ start_time: '10:00', end_time: '22:00' }]).map(r => `<span class="rng"><input type="time" class="in" style="width:auto" value="${hm(r.start_time)}"> إلى <input type="time" class="in" style="width:auto" value="${hm(r.end_time)}"></span>`).join(' ')}</span><button class="btn line sm addr" type="button">+ فترة</button></div>`; }).join('');
    $$('.addr', m).forEach(a => a.onclick = () => a.parentElement.querySelector('.rngs').insertAdjacentHTML('beforeend', ' <span class="rng"><input type="time" class="in" style="width:auto" value="16:00"> إلى <input type="time" class="in" style="width:auto" value="22:00"></span>'));
  };
  hRender();
  $('#bhcopy', m).onclick = () => { const first = $$('.hours-row[data-day]', m).find(r => $('.hon', r).checked); if (!first) return toast('فعّل يوما أولا', true); const html = $('.rngs', first).innerHTML; $$('.hours-row[data-day]', m).forEach(r => { if ($('.hon', r).checked) $('.rngs', r).innerHTML = html; }); };
  $('#bhsave', m).onclick = ev => guard(async () => {
    const rows = [];
    for (const r of $$('.hours-row[data-day]', m)) { if (!$('.hon', r).checked) continue; for (const g of $$('.rng', r)) { const [s, e] = $$('input', g).map(i => i.value); if (!s || !e || e <= s) throw new Error('وقت النهاية يجب أن يكون بعد البداية في ' + WEEKDAYS[r.dataset.day]); rows.push({ barber_id: b.id, salon_id: SALON.id, weekday: Number(r.dataset.day), start_time: s, end_time: e }); } }
    await tbl.del('working_hours', 'barber_id=eq.' + b.id); if (rows.length) await tbl.insert('working_hours', rows); hoursRows.length = 0; rows.forEach(r => hoursRows.push(r)); toast('تم حفظ مواعيد العمل');
  }, ev.target);
  // breaks
  const brRender = () => { $('#bbr', m).innerHTML = breaks.length ? breaks.map(x => `<div class="hours-row">${x.weekday === null ? 'كل الأيام' : WEEKDAYS[x.weekday]} - ${hm(x.start_time)} إلى ${hm(x.end_time)} ${x.label ? '(' + esc(x.label) + ')' : ''} <button class="btn red sm" data-delbr="${x.id}">حذف</button></div>`).join('') : '<div class="muted">لا توجد فترات راحة.</div>'; $$('[data-delbr]', m).forEach(d => d.onclick = ev => guard(async () => { await tbl.del('breaks', 'id=eq.' + d.dataset.delbr); breaks.splice(breaks.findIndex(z => z.id === d.dataset.delbr), 1); brRender(); }, ev.target)); };
  brRender();
  $('#bradd', m).onclick = ev => guard(async () => { const s = $('#brs', m).value, e = $('#bre', m).value; if (!s || !e || e <= s) throw new Error('اختر وقت بداية ونهاية صحيحين'); const r = (await tbl.insert('breaks', { barber_id: b.id, salon_id: SALON.id, weekday: $('#brd', m).value === '' ? null : Number($('#brd', m).value), start_time: s, end_time: e, label: $('#brl', m).value || null }))[0]; breaks.push(r); brRender(); toast('تمت إضافة فترة الراحة'); }, ev.target);
  // holidays
  const hoRender = () => { $('#bho', m).innerHTML = hol.length ? hol.map(x => `<div class="hours-row">${x.date_from}${x.date_to !== x.date_from ? ' إلى ' + x.date_to : ''} ${x.reason ? '(' + esc(x.reason) + ')' : ''} <button class="btn red sm" data-delho="${x.id}">حذف</button></div>`).join('') : '<div class="muted">لا توجد إجازات.</div>'; $$('[data-delho]', m).forEach(d => d.onclick = ev => guard(async () => { await tbl.del('holidays', 'id=eq.' + d.dataset.delho); hol.splice(hol.findIndex(z => z.id === d.dataset.delho), 1); hoRender(); }, ev.target)); };
  hoRender();
  $('#hadd', m).onclick = ev => guard(async () => { const f = $('#hf', m).value, t = $('#ht', m).value || f; if (!f || t < f) throw new Error('اختر تاريخا صحيحا'); const r = (await tbl.insert('holidays', { salon_id: SALON.id, barber_id: b.id, date_from: f, date_to: t, reason: $('#hr', m).value || null }))[0]; hol.push(r); hoRender(); toast('تمت إضافة الإجازة'); }, ev.target);
}

// ================= services =================
async function viewServices() {
  const v = $('#view');
  v.innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0;color:var(--g)">الخدمات والأسعار</h2><button class="btn gold" id="ns">+ خدمة جديدة</button></div>
  <div class="card scroll" style="margin-top:12px"><table class="t"><thead><tr><th>الخدمة</th><th>السعر</th><th>المدة</th><th>الحالة</th><th></th></tr></thead><tbody>${SERVICES.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${money(s.price)}</td><td>${num(s.duration_min)} د</td><td>${s.is_active ? '<span class="tag ok">مفعلة</span>' : '<span class="tag gray">موقوفة</span>'}</td><td><button class="btn green sm" data-es="${s.id}">تعديل</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">لا توجد خدمات.</td></tr>'}</tbody></table></div>
  <p class="muted">بعد إضافة خدمة، ادخل على الحلاق (تبويب الحلاقون) وحدد من يقدمها.</p>${footHtml()}`;
  $('#ns').onclick = () => serviceModal(null);
  $$('[data-es]').forEach(b => b.onclick = () => serviceModal(b.dataset.es));
}
function serviceModal(id) {
  const s = id ? SERVICES.find(x => x.id === id) : null;
  const m = modal(`<h3>${s ? 'تعديل الخدمة' : 'خدمة جديدة'}</h3><label class="f" style="margin-top:0">اسم الخدمة</label><input class="in" id="sn" value="${esc(s?.name || '')}" maxlength="60">
  <label class="f">السعر (جنيه)</label><input class="in" id="sp" type="number" min="0" step="0.5" value="${s ? s.price : ''}" inputmode="decimal">
  <label class="f">المدة المتوقعة (دقائق)</label><input class="in" id="sd" type="number" min="5" max="480" value="${s ? s.duration_min : 30}" inputmode="numeric">
  <div class="switch" style="margin-top:10px"><input type="checkbox" id="sa" ${!s || s.is_active ? 'checked' : ''}><label for="sa">مفعلة (تظهر للعملاء)</label></div><div id="se"></div>
  <div class="row" style="margin-top:12px"><button class="btn gold" id="ssave">حفظ</button>${s ? '<button class="btn red" id="sdel">حذف</button>' : ''}<button class="btn line" id="sx">إغلاق</button></div>`);
  $('#sx', m).onclick = () => m.remove();
  $('#ssave', m).onclick = ev => guard(async () => {
    const row = { name: $('#sn', m).value.trim(), price: Number($('#sp', m).value), duration_min: parseInt($('#sd', m).value, 10), is_active: $('#sa', m).checked };
    if (row.name.length < 2) throw new Error('اكتب اسم الخدمة'); if (!(row.price >= 0) || $('#sp', m).value === '') throw new Error('اكتب السعر'); if (!(row.duration_min >= 5)) throw new Error('المدة لا تقل عن 5 دقائق');
    if (s) await tbl.patch('services', 'id=eq.' + s.id, row); else await tbl.insert('services', { ...row, salon_id: SALON.id, sort_order: SERVICES.length + 1 });
    await loadAll(); m.remove(); toast('تم الحفظ'); viewServices();
  }, ev.target);
  if (s) $('#sdel', m).onclick = ev => guard(async () => { if (!confirm('حذف الخدمة نهائيا؟')) return; try { await tbl.del('services', 'id=eq.' + s.id); await loadAll(); m.remove(); toast('تم الحذف'); viewServices(); } catch (e) { toast('لا يمكن حذف خدمة لها حجوزات سابقة. أوقفها بدلا من حذفها.', true); } }, ev.target);
}

// ================= customers =================
async function viewCustomers() {
  const v = $('#view');
  v.innerHTML = `<h2 style="color:var(--g)">العملاء</h2><div class="card"><div class="row"><input class="in" id="cq" placeholder="ابحث برقم الهاتف أو الاسم" style="flex:1"><button class="btn green" id="cgo">بحث</button></div></div><div id="cl" style="margin-top:12px"></div>`;
  const run = () => guard(async () => {
    const list = await adminRpc('admin_customers', { p_q: $('#cq').value });
    $('#cl').innerHTML = list.length ? `<div class="card scroll"><table class="t"><thead><tr><th>العميل</th><th>الهاتف</th><th>زيارات</th><th>لم يحضر</th><th>إلغاء</th><th>إجمالي الإنفاق</th><th>آخر زيارة</th></tr></thead><tbody>${list.map(c => `<tr data-c="${c.id}" style="cursor:pointer"><td><b>${esc(c.name)}</b></td><td dir="ltr">${esc(c.phone || '-')}</td><td>${num(c.visits)}</td><td>${num(c.no_shows)}</td><td>${num(c.cancels)}</td><td>${money(c.spent)}</td><td>${c.last_visit ? fmtDay(c.last_visit) : '-'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card muted">لا يوجد عملاء بهذه المعايير.</div>';
    $$('[data-c]').forEach(r => r.onclick = () => customerModal(list.find(c => c.id === r.dataset.c)));
  });
  $('#cgo').onclick = run; $('#cq').onkeydown = e => { if (e.key === 'Enter') run(); }; run();
}
async function customerModal(c) {
  const h = await adminRpc('admin_customer_history', { p_id: c.id });
  const m = modal(`<h3>${esc(c.name)}</h3><div class="muted" dir="ltr" style="text-align:right">${esc(c.phone || '')}</div>
  <label class="f">ملاحظات</label><textarea class="in" id="cn" rows="2">${esc(c.notes || '')}</textarea><div class="row" style="margin:8px 0"><button class="btn green sm" id="cns">حفظ الملاحظة</button>${c.phone ? `<a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(c.phone, '')}">واتساب</a>` : ''}</div>
  <h3>سجل الزيارات والحجوزات (${num(h.length)})</h3><div class="scroll"><table class="t"><tbody>${h.map(x => `<tr><td>${x.start_at ? fmtDateTime(x.start_at) : fmtDateTime(x.arrived_at)}</td><td>${esc(x.service_name)}<br><span class="muted">${esc(x.barber_name)}</span></td><td>${statusTag(x.status)}</td><td>${money(x.price)}</td></tr>`).join('')}</tbody></table></div><div class="row" style="margin-top:12px"><button class="btn line" id="cx">إغلاق</button></div>`);
  $('#cx', m).onclick = () => m.remove();
  $('#cns', m).onclick = ev => guard(async () => { await tbl.patch('customers', 'id=eq.' + c.id, { notes: $('#cn', m).value || null }); c.notes = $('#cn', m).value; toast('تم الحفظ'); }, ev.target);
}

// ================= reports =================
let RP = null;
async function viewReports() {
  if (!RP) RP = { from: addDays(cairoDate(), -6), to: cairoDate() };
  const v = $('#view');
  v.innerHTML = `<h2 style="color:var(--g)">التقارير</h2><div class="card"><div class="row"><div><label class="f" style="margin:0">من</label><input class="in" type="date" id="rf" value="${RP.from}"></div><div><label class="f" style="margin:0">إلى</label><input class="in" type="date" id="rt" value="${RP.to}"></div>
  <button class="btn green sm" id="rgo">عرض</button><button class="btn line sm" data-r="0">اليوم</button><button class="btn line sm" data-r="6">7 أيام</button><button class="btn line sm" data-r="29">30 يوم</button><button class="btn line sm" id="rprint">طباعة</button></div></div><div id="rout" style="margin-top:12px"></div>`;
  const run = () => guard(async () => {
    RP = { from: $('#rf').value, to: $('#rt').value };
    const r = await adminRpc('admin_reports', { p_from: RP.from, p_to: RP.to }); const t = r.totals;
    const maxB = Math.max(1, ...r.per_day.map(d => d.bookings + d.walkins));
    $('#rout').innerHTML = `<div class="stats"><div class="stat"><b>${num(t.bookings)}</b><span>حجوزات مسبقة</span></div><div class="stat"><b>${num(t.walkins)}</b><span>بدون حجز</span></div><div class="stat"><b>${num(t.completed)}</b><span>مكتملة</span></div><div class="stat"><b>${num(t.cancelled)}</b><span>إلغاءات</span></div><div class="stat"><b>${num(t.no_show)}</b><span>لم يحضروا</span></div><div class="stat"><b>${money(t.revenue)}</b><span>الإيرادات المسجلة</span></div></div>
    <div class="card" style="margin-top:12px"><h3>الحجوزات يوميا</h3><div class="scroll"><table class="t"><thead><tr><th>اليوم</th><th>حجوزات</th><th>بدون حجز</th><th>مكتملة</th><th>ملغاة</th><th>لم يحضر</th><th>الإيراد</th><th></th></tr></thead><tbody>${r.per_day.map(d => { const rv = (r.revenue_per_day.find(x => x.day === d.day) || {}).revenue || 0; return `<tr><td>${fmtDay(d.day + 'T12:00:00Z')}</td><td>${num(d.bookings)}</td><td>${num(d.walkins)}</td><td>${num(d.completed)}</td><td>${num(d.cancelled)}</td><td>${num(d.no_show)}</td><td>${money(rv)}</td><td style="width:90px"><div class="bar" style="width:${Math.round((d.bookings + d.walkins) / maxB * 100)}%"></div></td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">لا توجد بيانات.</td></tr>'}</tbody></table></div></div>
    <div class="card" style="margin-top:12px"><h3>الحجوزات شهريا</h3><table class="t"><thead><tr><th>الشهر</th><th>حجوزات</th><th>بدون حجز</th><th>مكتملة</th></tr></thead><tbody>${r.per_month.map(d => `<tr><td dir="ltr" style="text-align:right">${d.month}</td><td>${num(d.bookings)}</td><td>${num(d.walkins)}</td><td>${num(d.completed)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا توجد بيانات.</td></tr>'}</tbody></table></div>
    <div class="grid" style="margin-top:12px"><div class="card"><h3>العملاء لكل حلاق</h3><table class="t"><thead><tr><th>الحلاق</th><th>عملاء</th><th>خدمات</th><th>إيراد</th></tr></thead><tbody>${r.per_barber.map(b => `<tr><td>${esc(b.barber)}</td><td>${num(b.customers)}</td><td>${num(b.completed)}</td><td>${money(b.revenue)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">لا توجد بيانات.</td></tr>'}</tbody></table></div>
    <div class="card"><h3>أكثر الخدمات طلبا</h3><table class="t"><tbody>${r.top_services.map(s => `<tr><td>${esc(s.service)}</td><td>${num(s.count)}</td></tr>`).join('') || '<tr><td class="muted">لا توجد بيانات.</td></tr>'}</tbody></table></div></div>`;
  });
  $('#rgo').onclick = run; $$('[data-r]').forEach(b => b.onclick = () => { $('#rf').value = addDays(cairoDate(), -Number(b.dataset.r)); $('#rt').value = cairoDate(); run(); }); $('#rprint').onclick = () => window.print(); run();
}

// ================= settings =================
async function viewSettings() {
  const hol = await tbl.get('holidays', 'select=*&barber_id=is.null&order=date_from');
  const S = SALON, T = SETTINGS, v = $('#view');
  v.innerHTML = `<h2 style="color:var(--g)">الإعدادات</h2>
  <div class="card"><h3>بيانات الصالون</h3><label class="f" style="margin-top:0">اسم الصالون</label><input class="in" id="sn" value="${esc(S.name)}"><label class="f">المدينة</label><input class="in" id="sc" value="${esc(S.city || '')}"><label class="f">العنوان</label><input class="in" id="sa" value="${esc(S.address || '')}">
  <label class="f">رقم التواصل مع الصالون (يظهر للعملاء)</label><input class="in" id="sp" type="tel" dir="ltr" value="${esc(S.phone || '')}" placeholder="01012345678"><label class="f">رقم واتساب الصالون (لو مختلف)</label><input class="in" id="sw" type="tel" dir="ltr" value="${esc(S.whatsapp || '')}">
  <label class="f">وصف قصير</label><input class="in" id="sd" value="${esc(S.description || '')}"><label class="f">ملاحظة على مواعيد العمل (اختياري)</label><input class="in" id="sh" value="${esc(S.hours_text || '')}"><div class="row" style="margin-top:12px"><button class="btn gold" id="ssv">حفظ بيانات الصالون</button></div></div>
  <div class="card" style="margin-top:12px"><h3>إعدادات الحجز</h3>
  <div class="switch"><input type="checkbox" id="to" ${T.bookings_open ? 'checked' : ''}><label for="to">استقبال الحجوزات الإلكترونية مفتوح (أغلقه لإيقاف الحجز مؤقتا للجميع)</label></div>
  <div class="row"><div><label class="f">بداية استقبال الحجوزات يوميا</label><input class="in" type="time" id="tf" value="${hm(T.accept_from)}"></div><div><label class="f">نهاية استقبال الحجوزات يوميا</label><input class="in" type="time" id="tu" value="${hm(T.accept_until)}"></div></div>
  <div class="row"><div><label class="f">الحجز يفتح من تاريخ (اختياري)</label><input class="in" type="date" id="ts" value="${T.bookings_start_date || ''}"></div><div><label class="f">الحجز ينتهي في تاريخ (اختياري)</label><input class="in" type="date" id="te" value="${T.bookings_end_date || ''}"></div></div>
  <div class="row"><div><label class="f">أقل وقت قبل الموعد (دقيقة)</label><input class="in" type="number" min="0" id="tl" value="${T.min_lead_minutes}"></div><div><label class="f">أقصى عدد أيام للحجز مقدما</label><input class="in" type="number" min="1" max="120" id="tm" value="${T.max_days_ahead}"></div><div><label class="f">فاصل المواعيد (دقيقة)</label><input class="in" type="number" min="5" max="120" id="tstep" value="${T.slot_step_minutes}"></div></div>
  <div class="row"><div><label class="f">الإلغاء مسموح قبل الموعد بـ (ساعة)</label><input class="in" type="number" min="0" id="tc" value="${T.cancel_before_hours}"></div><div><label class="f">مهلة تأخر العميل قبل اعتبار حجزه غير فعال (دقيقة)</label><input class="in" type="number" min="0" id="tg" value="${T.late_grace_minutes}"></div></div>
  <label class="f">سياسة الإلغاء (تظهر للعميل)</label><textarea class="in" id="tp" rows="2">${esc(T.cancel_policy_text)}</textarea><div class="row" style="margin-top:12px"><button class="btn gold" id="tsv">حفظ إعدادات الحجز</button></div></div>
  <div class="card" style="margin-top:12px"><h3>إجازات الصالون كله</h3><div id="sho"></div><div class="row"><input class="in" type="date" id="hf" style="width:auto"><input class="in" type="date" id="ht" style="width:auto"><input class="in" id="hr" placeholder="السبب (عيد، إجازة)" style="width:auto"><button class="btn green sm" id="hadd">إضافة</button></div></div>
  <div class="card" style="margin-top:12px"><h3>النسخ الاحتياطي والاستعادة</h3><p class="muted">النسخة ملف يحتوي كل بيانات الصالون (حلاقين، خدمات، عملاء، حجوزات، مدفوعات). احفظها في مكان آمن بشكل دوري.</p>
  <div class="row"><button class="btn green" id="bk">تصدير نسخة احتياطية (JSON)</button><button class="btn line" id="bkc">تصدير الحجوزات (CSV)</button></div>
  <label class="f">استعادة من ملف نسخة احتياطية (يضيف المفقود فقط ولا يحذف أو يغيّر الموجود)</label>${fileBtn('rs', '.json,application/json', 'اختيار ملف')}<div class="row" style="margin-top:8px"><button class="btn line" id="rsgo">استعادة</button></div></div>
  <div class="card" style="margin-top:12px"><h3>تغيير كلمة المرور</h3><p class="muted">الحساب الحالي: <span dir="ltr">${esc(getSession()?.email || '')}</span></p><label class="f" style="margin-top:0">كلمة المرور الجديدة (8 أحرف على الأقل)</label><input class="in" type="password" dir="ltr" id="np" autocomplete="new-password"><div class="row" style="margin-top:12px"><button class="btn green" id="npg">تغيير كلمة المرور</button></div></div>${footHtml()}`;
  $('#ssv').onclick = ev => guard(async () => { if ($('#sn').value.trim().length < 2) throw new Error('اكتب اسم الصالون'); const ph = $('#sp').value.trim(); if (ph && !/^[0-9+\s-]{7,16}$/.test(ph)) throw new Error('رقم الهاتف غير صالح'); await tbl.patch('salons', 'id=eq.' + S.id, { name: $('#sn').value.trim(), city: $('#sc').value.trim() || null, address: $('#sa').value.trim() || null, phone: ph || null, whatsapp: $('#sw').value.trim() || null, description: $('#sd').value.trim() || null, hours_text: $('#sh').value.trim() || null }); await loadAll(); toast('تم حفظ بيانات الصالون'); }, ev.target);
  $('#tsv').onclick = ev => guard(async () => { await tbl.patch('settings', 'salon_id=eq.' + S.id, { bookings_open: $('#to').checked, accept_from: $('#tf').value || '00:00', accept_until: $('#tu').value || '23:59', bookings_start_date: $('#ts').value || null, bookings_end_date: $('#te').value || null, min_lead_minutes: parseInt($('#tl').value, 10) || 0, max_days_ahead: parseInt($('#tm').value, 10) || 14, slot_step_minutes: parseInt($('#tstep').value, 10) || 15, cancel_before_hours: parseInt($('#tc').value, 10) || 0, late_grace_minutes: parseInt($('#tg').value, 10) || 0, cancel_policy_text: $('#tp').value.trim() || T.cancel_policy_text, updated_at: new Date().toISOString() }); await loadAll(); toast('تم حفظ إعدادات الحجز'); }, ev.target);
  const hoR = () => { $('#sho').innerHTML = hol.length ? hol.map(x => `<div class="hours-row">${x.date_from}${x.date_to !== x.date_from ? ' إلى ' + x.date_to : ''} ${x.reason ? '(' + esc(x.reason) + ')' : ''} <button class="btn red sm" data-dh="${x.id}">حذف</button></div>`).join('') : '<div class="muted">لا توجد إجازات.</div>'; $$('[data-dh]').forEach(d => d.onclick = ev => guard(async () => { await tbl.del('holidays', 'id=eq.' + d.dataset.dh); hol.splice(hol.findIndex(z => z.id === d.dataset.dh), 1); hoR(); }, ev.target)); }; hoR();
  $('#hadd').onclick = ev => guard(async () => { const f = $('#hf').value, t = $('#ht').value || f; if (!f || t < f) throw new Error('اختر تاريخا صحيحا'); hol.push((await tbl.insert('holidays', { salon_id: S.id, barber_id: null, date_from: f, date_to: t, reason: $('#hr').value || null }))[0]); hoR(); toast('تمت إضافة الإجازة'); }, ev.target);
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  $('#bk').onclick = ev => guard(async () => { const x = await adminRpc('admin_export'); dl(`sofyan-barber-backup-${cairoDate()}.json`, JSON.stringify(x), 'application/json'); localStorage.setItem('sb_last_backup', Date.now()); toast('تم تنزيل النسخة الاحتياطية'); }, ev.target);
  $('#bkc').onclick = ev => guard(async () => { const x = await adminRpc('admin_export'); const cn = Object.fromEntries(x.customers.map(c => [c.id, c])); const rows = [['الكود', 'النوع', 'الحالة', 'العميل', 'الهاتف', 'الحلاق', 'الخدمة', 'الموعد', 'السعر']].concat(x.appointments.map(a => [a.code, a.kind, a.status, cn[a.customer_id]?.name || '', cn[a.customer_id]?.phone || '', a.barber_name, a.service_name, a.start_at || a.arrived_at || '', a.price])); dl(`sofyan-barber-bookings-${cairoDate()}.csv`, '\ufeff' + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n'), 'text/csv'); toast('تم تنزيل الملف'); }, ev.target);
  $('#rsgo').onclick = ev => guard(async () => { const f = $('#rs').files[0]; if (!f) throw new Error('اختر ملف النسخة الاحتياطية'); let p; try { p = JSON.parse(await f.text()); } catch (e) { throw new Error('الملف غير صالح'); } if (!confirm('سيتم إضافة البيانات المفقودة فقط. متابعة؟')) return; const r = await adminRpc('admin_restore', { p }); await loadAll(); toast('تمت الاستعادة: ' + Object.entries(r).filter(([, n]) => n > 0).map(([k, n]) => k + ' ' + n).join('، ') || 'لا شيء مفقود'); }, ev.target);
  $('#npg').onclick = ev => guard(async () => { const pw = $('#np').value; if (pw.length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل'); await authed('/auth/v1/user', { method: 'PUT', body: { password: pw } }); $('#np').value = ''; toast('تم تغيير كلمة المرور'); }, ev.target);
}

boot();
