/* SOFYAN Barber - shared code. The key below is the public (publishable) key; data is protected by RLS and server-side functions. */
const SB_URL = 'https://hcmubmndjjhjiepzqwrh.supabase.co';
const SB_KEY = 'sb_publishable_T5jZs8Ny_snsotBalhm7IQ_BaZ25iVf';
const SLUG = (new URLSearchParams(location.search).get('s')) || 'ahmed-youssef';
const TZ = 'Africa/Cairo';
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const LOGO_SVG = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="100" height="100" rx="24" fill="#0B3D2E"/><path d="M69 33 C69 22 31 20 31 37 C31 53 69 47 69 64 C69 80 31 78 31 67" fill="none" stroke="#F7F3E8" stroke-width="10" stroke-linecap="round"/><rect x="62" y="84" width="16" height="5" rx="2.5" fill="#C8A24A"/></svg>';
const brandHtml = (href = 'index.html') => `<a class="brand" href="${href}">${LOGO_SVG}<span><b>SOFYAN<i>BARBER</i></b></span></a>`;
const makerHtml = () => `<div class="maker"><small>صُنع بواسطة</small><b>سفيان</b></div>`;
const footHtml = () => `<div class="foot"><div class="row c" style="gap:8px"><span style="width:26px;height:26px;display:inline-block">${LOGO_SVG}</span><b>SOFYAN</b> <span style="color:#C8A24A;letter-spacing:2px;font-size:11px">BARBER</span></div><div>نظام ذكي لحجز وإدارة مواعيد صالونات الحلاقة</div>${makerHtml()}</div>`;

// ---------- formatting ----------
const fmtTime = d => new Date(d).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const fmtDay = d => new Date(d).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const fmtDateTime = d => `${fmtDay(d)} - ${fmtTime(d)}`;
const num = n => Number(n || 0).toLocaleString('ar-EG');
const money = n => `${Number(n || 0).toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ج.م`;
const cairoDate = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekdayOf = iso => new Date(iso + 'T12:00:00Z').getUTCDay();
const hm = t => String(t || '').slice(0, 5);
const toCairoISO = (dateIso, hmStr) => {
  // Egypt offset for that date (handles DST): compare UTC noon with Cairo noon
  const probe = new Date(dateIso + 'T12:00:00Z');
  const cairoHour = Number(probe.toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: TZ }));
  const off = cairoHour - 12;
  const sign = off >= 0 ? '+' : '-';
  return `${dateIso}T${hmStr}:00${sign}${String(Math.abs(off)).padStart(2, '0')}:00`;
};
const waNumber = p => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('0') ? '2' + d : d; };
const waLink = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

const STATUS = {
  confirmed: ['مؤكد', 'blue'], arrived: ['وصل - ينتظر', 'amber'], in_service: ['تحت الخدمة', 'gold'],
  completed: ['مكتمل', 'ok'], cancelled: ['ملغي', 'red'], no_show: ['لم يحضر', 'gray']
};
const statusTag = s => { const [t, c] = STATUS[s] || [s, '']; return `<span class="tag ${c}">${t}</span>`; };

// ---------- Arabic WhatsApp messages ----------
const MSG = {
  confirm: b => `السلام عليكم ${b.customer_name}\nتم تأكيد حجزك في ${b.salon_name}\n\nرقم الحجز: ${b.code}\nالحلاق: ${b.barber_name}\nالخدمة: ${b.service_name}\nالسعر: ${money(b.price)}\nالموعد: ${fmtDateTime(b.start_at)}\n\nالحجز مجاني، والدفع داخل الصالون بعد الخدمة.\nشكرا لاختيارك ${b.salon_name}`,
  reminder: b => `السلام عليكم ${b.customer_name}\nتذكير بموعدك في ${b.salon_name}\n\nالحلاق: ${b.barber_name}\nالخدمة: ${b.service_name}\nالموعد: ${fmtDateTime(b.start_at)}\nرقم الحجز: ${b.code}\n\nننتظرك، ولو عندك ظرف تواصل معنا لإلغاء أو تعديل الموعد.`,
  cancel: (b, by) => `السلام عليكم ${b.customer_name}\n${by === 'customer' ? 'تم إلغاء حجزك بناء على طلبك' : 'نعتذر، تم إلغاء حجزك'} في ${b.salon_name}\n\nرقم الحجز: ${b.code}\nكان الموعد: ${fmtDateTime(b.start_at)}\n\nيمكنك حجز موعد جديد في أي وقت.`,
  reschedule: (b, old) => `السلام عليكم ${b.customer_name}\nتم تعديل موعد حجزك في ${b.salon_name}\n\nرقم الحجز: ${b.code}\nالحلاق: ${b.barber_name}\nالموعد الجديد: ${fmtDateTime(b.start_at)}${old ? `\n(الموعد السابق: ${fmtDateTime(old)})` : ''}\n\nلو الموعد الجديد لا يناسبك تواصل معنا.`,
  delay: (b, exp) => `السلام عليكم ${b.customer_name}\nنعتذر، يوجد تأخير بسيط عند ${b.barber_name} في ${b.salon_name}.\n\nموعدك الأصلي: ${fmtTime(b.start_at)}\nالوقت المتوقع الجديد: حوالي ${fmtTime(exp)} (وقت تقديري وليس موعدا مضمونا، وقد يتغير)\nرقم الحجز: ${b.code}\n\nشكرا لتفهمك.`,
  toSalon: b => `السلام عليكم، أنا ${b.customer_name}\nحجزت موعدا في ${b.salon_name}\nرقم الحجز: ${b.code}\nالحلاق: ${b.barber_name}\nالخدمة: ${b.service_name}\nالموعد: ${fmtDateTime(b.start_at)}`
};

// ---------- API ----------
let _session = null;
try { _session = JSON.parse(localStorage.getItem('sb_admin_session') || 'null'); } catch (e) { }
const setSession = s => { _session = s; if (s) localStorage.setItem('sb_admin_session', JSON.stringify(s)); else localStorage.removeItem('sb_admin_session'); };
const getSession = () => _session;

async function rawFetch(path, { method = 'POST', body, token, headers = {} } = {}) {
  const h = { apikey: SB_KEY, ...headers };
  if (body !== undefined && !(body instanceof Blob)) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch(SB_URL + path, { method, headers: h, body: body === undefined ? undefined : (body instanceof Blob ? body : JSON.stringify(body)) });
  } catch (e) { throw new Error('لا يوجد اتصال بالإنترنت. حاول مرة أخرى.'); }
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (!res.ok) {
    const msg = (data && (data.message || data.msg || data.error_description || data.error)) || ('خطأ ' + res.status);
    const err = new Error(msg); err.status = res.status; err.data = data; throw err;
  }
  return data;
}
const pubRpc = (fn, args) => rawFetch('/rest/v1/rpc/' + fn, { body: args });

async function freshToken() {
  if (!_session) return null;
  if (_session.expires_at - Date.now() / 1000 < 90) {
    try {
      const r = await rawFetch('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: _session.refresh_token } });
      setSession({ access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at || (Date.now() / 1000 + r.expires_in), email: _session.email });
    } catch (e) { setSession(null); throw Object.assign(new Error('انتهت الجلسة، سجّل الدخول من جديد'), { status: 401 }); }
  }
  return _session.access_token;
}
async function authed(path, opts = {}) {
  const token = await freshToken();
  if (!token) throw Object.assign(new Error('سجّل الدخول'), { status: 401 });
  return rawFetch(path, { ...opts, token });
}
const adminRpc = (fn, args = {}) => authed('/rest/v1/rpc/' + fn, { body: args });
const tbl = {
  get: (t, q = '') => authed(`/rest/v1/${t}?${q}`, { method: 'GET' }),
  insert: (t, row) => authed(`/rest/v1/${t}`, { body: row, headers: { Prefer: 'return=representation' } }),
  upsert: (t, row, onConflict) => authed(`/rest/v1/${t}${onConflict ? '?on_conflict=' + onConflict : ''}`, { body: row, headers: { Prefer: 'return=representation,resolution=merge-duplicates' } }),
  patch: (t, q, row) => authed(`/rest/v1/${t}?${q}`, { method: 'PATCH', body: row, headers: { Prefer: 'return=representation' } }),
  del: (t, q) => authed(`/rest/v1/${t}?${q}`, { method: 'DELETE' })
};

// ---------- UI helpers ----------
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), bad ? 5000 : 2800);
}
function modal(html, onMount) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div role="dialog">${html}</div>`;
  m.addEventListener('click', e => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  if (onMount) onMount(m);
  return m;
}
const errMsg = e => (e && e.message) ? e.message : String(e);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}

// Arabic file picker (the native one shows English text)
const fileBtn = (id, accept, label) => `<label class="btn line sm filebtn">${label}<input type="file" id="${id}" accept="${accept}" hidden></label><span class="muted fname">لم يتم اختيار ملف</span>`;
document.addEventListener('change', e => { const t = e.target; if (t.type === 'file') { const n = t.closest('label')?.nextElementSibling; if (n && n.classList.contains('fname')) n.textContent = t.files[0] ? t.files[0].name : 'لم يتم اختيار ملف'; } });
