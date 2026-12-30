"use strict";
/* ============================================================
   ترياق العود · برنامج الأوردرات والشحن
   ملف واحد، يشتغل على الموبايل والكمبيوتر، ويشتغل من غير نت.
   البيانات على الجهاز، والمزامنة اختيارية بحساب واحد.
   ============================================================ */
const APP_VERSION = "1.0";
const DKEY = "tq_orders_device_v1";
const SKEY = "tq_orders_state_v1";

/* ---------- أدوات صغيرة ---------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = p => p + "-" + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-3);
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.\-]/g, "")); return isFinite(n) ? n : 0; };
const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const money = n => nf.format(r2(n));
const pad = (n, w) => String(n).padStart(w, "0");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1, 2) + "-" + pad(d.getDate(), 2); };
const dkey = x => { const d = new Date(x); if (isNaN(d)) return ""; return d.getFullYear() + "-" + pad(d.getMonth() + 1, 2) + "-" + pad(d.getDate(), 2); };
const d2 = x => { const d = new Date(x); if (isNaN(d)) return "—"; return pad(d.getDate(), 2) + "/" + pad(d.getMonth() + 1, 2) + "/" + d.getFullYear(); };
const dt = x => { const d = new Date(x); if (isNaN(d)) return "—"; return d2(d) + " · " + pad(d.getHours(), 2) + ":" + pad(d.getMinutes(), 2); };
const daysSince = x => Math.max(0, Math.floor((Date.now() - new Date(x).getTime()) / 86400000));
const norm = s => String(s == null ? "" : s).trim().toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ");
let toastH;
function toast(msg, isErr) {
  const t = $("#toast"); if (!t) return;
  t.textContent = msg; t.className = "on" + (isErr ? " err" : "");
  clearTimeout(toastH); toastH = setTimeout(() => (t.className = ""), 2600);
}

/* ---------- الحالات ---------- */
const ST = [
  { k: "new",       ar: "جديد",           c: "",   open: 1, ico: "✎" },
  { k: "prep",      ar: "قيد التجهيز",     c: "a",  open: 1, ico: "◐" },
  { k: "ready",     ar: "جاهز للشحن",      c: "gold", open: 1, ico: "◧" },
  { k: "picked",    ar: "استلمها الشريك",  c: "b",  open: 1, ico: "⇢" },
  { k: "transit",   ar: "في الطريق",       c: "b",  open: 1, ico: "➜" },
  { k: "delivered", ar: "تم التسليم",      c: "g",  open: 0, ico: "✓" },
  { k: "returned",  ar: "مرتجع",           c: "r",  open: 0, ico: "↩" },
  { k: "canceled",  ar: "ملغي",            c: "",   open: 0, ico: "✕" }
];
const STMAP = {}; ST.forEach(s => (STMAP[s.k] = s));
const stOf = k => STMAP[k] || ST[0];
const PAY = { cod: "دفع عند الاستلام", prepaid: "مدفوع مقدمًا", transfer: "تحويل", other: "أخرى" };
const SRC = { site: "من الموقع", direct: "مباشر", whatsapp: "واتساب", other: "أخرى" };

/* ---------- الإعدادات الافتراضية ---------- */
function defSettings() {
  return {
    brand: "ترياق العود",
    phone: "01270553838",
    phone2: "",
    address: "",
    web: "",
    numPrefix: "TR",
    numDigits: 4,
    numYear: true,
    couriers: ["بوسطة", "أرامكس", "مصر للبريد", "J&T", "مرسول", "فيكس"],
    wb: { size: "A5", logo: true, prices: true, barcode: true, copies: 1,
          terms: "البضاعة المباعة لا ترد ولا تستبدل بعد فتحها. يرجى مراجعة الطلب أمام المندوب قبل الاستلام.",
          footer: "" }
  };
}
function defState() {
  return { orders: [], settings: defSettings(), seq: {}, log: [], _tomb: {}, v: 1 };
}
let S = defState();

/* ---------- تخزين ---------- */
function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(SKEY); } catch (e) {}
  if (!raw) { S = defState(); return; }
  try {
    const p = JSON.parse(raw);
    S = Object.assign(defState(), p || {});
    S.settings = Object.assign(defSettings(), S.settings || {});
    S.settings.wb = Object.assign(defSettings().wb, (S.settings && S.settings.wb) || {});
    if (!Array.isArray(S.orders)) S.orders = [];
    if (!Array.isArray(S.settings.couriers)) S.settings.couriers = defSettings().couriers;
    if (!S.seq || typeof S.seq !== "object") S.seq = {};
  } catch (e) { S = defState(); }
}
function save() {
  try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) { toast("الذاكرة اتملت — اعمل نسخة احتياطية", true); }
}
function logIt(text) {
  S.log.unshift({ ts: Date.now(), text: String(text) });
  S.log = S.log.slice(0, 80);
}

/* ---------- الترقيم ---------- */
function yearOf(d) { return String(new Date(d).getFullYear()); }
function makeNo(seq, year) {
  const s = S.settings;
  const n = Number(seq);
  const safe = isFinite(n) && n > 0 ? Math.floor(n) : 1;
  const parts = [];
  if (s.numPrefix) parts.push(s.numPrefix);
  if (s.numYear) parts.push(String(Number(year) || new Date().getFullYear()).slice(2));
  parts.push(pad(safe, Math.max(1, Math.min(8, Number(s.numDigits) || 4))));
  return parts.join("-");
}
function nextSeq(year) {
  let max = Number(S.seq[year]) || 0;
  if (!isFinite(max)) max = 0;
  S.orders.forEach(o => {
    if (String(o.year) === String(year)) { const q = Number(o.seq); if (isFinite(q) && q > max) max = q; }
  });
  return Math.floor(max) + 1;
}

/* ---------- حسابات الأوردر ---------- */
function subTotal(o) { return r2((o.items || []).reduce((a, it) => a + num(it.q) * num(it.p), 0)); }
function shipOn(o) { return (o.ship && o.ship.on) === "us" ? 0 : num(o.ship && o.ship.cost); }
function totalOf(o) { return r2(subTotal(o) + shipOn(o)); }
function codOf(o) {
  const sh = o.ship || {};
  if (sh.cod !== undefined && sh.cod !== null && String(sh.cod) !== "") return r2(num(sh.cod));
  return o.pay === "cod" ? totalOf(o) : 0;
}
function itemCount(o) { return (o.items || []).reduce((a, it) => a + num(it.q), 0); }
function findOrder(id) { return S.orders.find(o => o.id === id) || null; }
function sortedOrders() {
  return S.orders.slice().sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0) || String(b.at).localeCompare(String(a.at)));
}
function blankOrder() {
  return {
    id: uid("ord"), at: new Date().toISOString(), src: "direct", siteNo: "",
    cust: { name: "", phone: "", phone2: "", gov: "", addr: "" },
    items: [{ n: "", q: 1, p: 0 }],
    ship: { courier: (S.settings.couriers || [])[0] || "", wb: "", pkgs: 1, weight: "", cost: 0, on: "customer", cod: "" },
    pay: "cod", status: "new", track: [], notes: "", no: "", seq: 0, year: yearOf(new Date())
  };
}
function saveOrder(o, isNew) {
  o.at = o.at || new Date().toISOString();
  o.year = o.year || yearOf(o.at);
  o.items = (o.items || []).filter(it => String(it.n || "").trim() !== "" || num(it.q) || num(it.p));
  if (!o.items.length) o.items = [{ n: "", q: 1, p: 0 }];
  o.cust = o.cust || {};
  o.cust.name = String(o.cust.name || "").trim();
  if (!o.cust.name) throw new Error("اكتب اسم العميل");
  if (isNew) {
    const y = yearOf(o.at);
    o.year = y;
    o.seq = nextSeq(y);
    S.seq[y] = o.seq;
    o.no = makeNo(o.seq, y);
    o.track = [{ s: o.status || "new", at: o.at, note: "اتعمل الأوردر" }];
    S.orders.push(o);
    logIt("أوردر جديد " + o.no + " · " + o.cust.name);
  } else {
    const i = S.orders.findIndex(x => x.id === o.id);
    if (i < 0) S.orders.push(o); else S.orders[i] = o;
    if (!o.track || !o.track.length) o.track = [{ s: o.status || "new", at: o.at, note: "" }];
  }
  o.u = Date.now();
  save(); scheduleSync();
  return o;
}
function setStatus(id, st, note) {
  const o = findOrder(id); if (!o) return;
  o.status = st;
  o.track = o.track || [];
  o.track.push({ s: st, at: new Date().toISOString(), note: String(note || "") });
  o.u = Date.now();
  logIt("أوردر " + o.no + " بقى " + stOf(st).ar);
  save(); scheduleSync();
}
function deleteOrder(id) {
  const o = findOrder(id); if (!o) return;
  S.orders = S.orders.filter(x => x.id !== id);
  S._tomb["orders:" + id] = Date.now();
  logIt("اتمسح أوردر " + o.no);
  save(); scheduleSync();
}

/* ---------- العملاء من الأوردرات ---------- */
function customers() {
  const m = new Map();
  sortedOrders().forEach(o => {
    const key = norm(o.cust && o.cust.phone) || norm(o.cust && o.cust.name);
    if (!key) return;
    let c = m.get(key);
    if (!c) { c = { key, name: (o.cust && o.cust.name) || "", phone: (o.cust && o.cust.phone) || "", gov: (o.cust && o.cust.gov) || "", addr: (o.cust && o.cust.addr) || "", count: 0, total: 0, last: o.at, lastNo: o.no }; m.set(key, c); }
    c.count++; c.total = r2(c.total + totalOf(o));
    if (new Date(o.at) > new Date(c.last)) { c.last = o.at; c.lastNo = o.no; c.name = o.cust.name || c.name; }
  });
  return Array.from(m.values()).sort((a, b) => new Date(b.last) - new Date(a.last));
}

/* ============================================================
   المزامنة السحابية (اختيارية) — نفس حساب برنامج ترياق العود
   نفس قاعدة البيانات، وكل برنامج له مساحة لوحده (app).
   ============================================================ */
const CLOUD = { url: "https://hcyvbiddbugqkohosznm.supabase.co",
  key: "sb_publishable_6xQmz3UVqG9XN4RKBH-kOg_WdKVaq5m",
  app: "brand_orders", ver: "1" };
let D = null;
const SYNC = { busy: false, state: "local", lastError: "", timer: null, pull: null };
function guessDeviceName() { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "") ? "الموبايل" : "الكمبيوتر"; }
function saveDevice() { try { localStorage.setItem(DKEY, JSON.stringify(D)); } catch (e) {} }
function bootDevice() {
  try { D = JSON.parse(localStorage.getItem(DKEY) || "null"); } catch (e) { D = null; }
  if (!D || !D.deviceId) D = { deviceId: uid("dev"), deviceName: guessDeviceName(), session: null, email: "", lastPull: "", lastSyncAt: 0 };
  if (D.cloudVer !== CLOUD.ver) { D.session = null; D.lastPull = ""; D.cloudVer = CLOUD.ver; saveDevice(); }
  SYNC.state = D.session ? "idle" : "local";
}
function hdrs(extra) {
  const h = Object.assign({ "apikey": CLOUD.key, "Content-Type": "application/json" }, extra || {});
  if (D && D.session && D.session.access_token) h["Authorization"] = "Bearer " + D.session.access_token;
  return h;
}
async function sb(path, opts, noRetry) {
  let r;
  try { r = await fetch(CLOUD.url + path, Object.assign({ cache: "no-store", headers: hdrs() }, opts || {})); }
  catch (e) { throw new Error("مش قادر أوصل للسيرفر — اتأكد من النت"); }
  let body = null; try { body = await r.json(); } catch (e) { body = null; }
  if ((r.status === 401 || r.status === 403) && !noRetry && D.session && D.session.refresh_token && path.indexOf("/auth/v1/token") < 0) {
    if (await refreshSession()) return sb(path, opts, true);
  }
  return { status: r.status, body };
}
async function refreshSession() {
  try {
    const r = await fetch(CLOUD.url + "/auth/v1/token?grant_type=refresh_token",
      { method: "POST", cache: "no-store", headers: { "apikey": CLOUD.key, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: D.session.refresh_token }) });
    const b = await r.json();
    if (r.status >= 400 || !b || !b.access_token) return false;
    D.session = { access_token: b.access_token, refresh_token: b.refresh_token || D.session.refresh_token, user_id: (b.user && b.user.id) || D.session.user_id, email: D.session.email };
    saveDevice(); return true;
  } catch (e) { return false; }
}
async function signIn(email, pass, signUp) {
  const path = "/auth/v1/" + (signUp ? "signup" : "token?grant_type=password");
  const r = await sb(path, { method: "POST", body: JSON.stringify({ email, password: pass }) });
  if (r.status >= 400) {
    const m = (r.body && (r.body.msg || r.body.error_description || r.body.error || r.body.message)) || "";
    if (/already/i.test(m)) throw new Error("الإيميل ده مسجّل — اعمل دخول بدل تسجيل جديد");
    if (/Invalid login/i.test(m)) throw new Error("الإيميل أو الباسورد غلط");
    if (/Signups not allowed|signup.*disabled/i.test(m)) throw new Error("التسجيل مقفول على السيرفر — استخدم حساب البرنامج التاني");
    throw new Error(m || ("السيرفر رد " + r.status));
  }
  const b = r.body || {}; const user = b.user || b;
  if (!b.access_token) throw new Error("تأكيد الإيميل مطلوب — افتح الرسالة اللي وصلتك وبعدين اعمل دخول");
  D.session = { access_token: b.access_token, refresh_token: b.refresh_token || "", user_id: user.id, email: user.email || email };
  D.email = user.email || email; saveDevice(); return D.session;
}
async function pullRows(since) {
  const q = "/rest/v1/alsamir_rows?select=coll,rec_id,payload,updated_at,deleted&app=eq." + encodeURIComponent(CLOUD.app) +
    "&updated_at=gt." + encodeURIComponent(since) + "&order=updated_at.asc&limit=2000";
  const r = await sb(q);
  if (r.status === 401 || r.status === 403) throw new Error("الجلسة انتهت — اعمل دخول تاني");
  if (r.status >= 400) throw new Error("السيرفر رد " + r.status);
  return Array.isArray(r.body) ? r.body : [];
}
async function pushRows(rows) {
  if (!rows.length) return;
  const r = await sb("/rest/v1/alsamir_rows?on_conflict=user_id,app,coll,rec_id", {
    method: "POST", headers: hdrs({ "Prefer": "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify(rows) });
  if (r.status === 401 || r.status === 403) throw new Error("الجلسة انتهت — اعمل دخول تاني");
  if (r.status >= 400) throw new Error("مش قادر أرفع (" + r.status + ")");
}
async function syncNow(quiet) {
  if (SYNC.busy) return;
  if (!D || !D.session) { if (!quiet) toast("سجّل دخول الأول من شاشة المزامنة", true); return; }
  SYNC.busy = true; SYNC.state = "syncing"; paintSyncDot();
  try {
    const since = D.lastPull || "1970-01-01T00:00:00.000Z";
    const rows = await pullRows(since);
    const now = new Date().toISOString();
    rows.forEach(row => {
      if (row.coll === "settings") {
        if (row.deleted) return;
        const rem = row.payload || {};
        if (new Date(row.updated_at).getTime() > Number(S.settings.u || 0)) {
          S.settings = Object.assign(defSettings(), rem); S.settings.u = new Date(row.updated_at).getTime();
        }
        return;
      }
      if (row.coll !== "orders") return;
      const i = S.orders.findIndex(o => o.id === row.rec_id);
      const loc = i >= 0 ? S.orders[i] : null;
      const remU = new Date(row.updated_at).getTime();
      if (row.deleted) { if (loc && Number(loc.u || 0) <= remU) S.orders.splice(i, 1); return; }
      if (!loc) { S.orders.push(row.payload); return; }
      if (Number(loc.u || 0) < remU) S.orders[i] = row.payload;
    });
    S.orders.forEach(o => { if (!o.u) o.u = Date.now(); });
    const pushed = S.orders.filter(o => !D.lastPull || Number(o.u || 0) > new Date(D.lastPull).getTime());
    const rowsOut = pushed.map(o => orderRow(o, now));
    if (!D.lastPull || (S.settings.u || 0) > new Date(D.lastPull).getTime()) {
      rowsOut.push({ user_id: D.session.user_id, app: CLOUD.app, coll: "settings", rec_id: "main", payload: S.settings, deleted: false, client_t: now });
    }
    Object.keys(S._tomb || {}).forEach(k => {
      const [coll, id] = k.split(":");
      if (coll === "orders" && S._tomb[k] > new Date(D.lastPull || 0).getTime()) {
        rowsOut.push({ user_id: D.session.user_id, app: CLOUD.app, coll: "orders", rec_id: id, payload: null, deleted: true, client_t: now });
      }
    });
    await pushRows(rowsOut);
    D.lastPull = new Date(Date.now() - 60000).toISOString();
    D.lastSyncAt = Date.now(); SYNC.state = "ok"; SYNC.lastError = "";
    save(); saveDevice();
  } catch (e) {
    SYNC.state = "error"; SYNC.lastError = (e && e.message) || "فشل الاتصال";
    if (!quiet) toast(SYNC.lastError, true);
  } finally {
    SYNC.busy = false; saveDevice(); paintSyncDot();
    if (route === "sync") render();
  }
}
function orderRow(o, now) {
  return { user_id: D.session.user_id, app: CLOUD.app, coll: "orders", rec_id: o.id, payload: o, deleted: false, client_t: now };
}
function scheduleSync() {
  if (!D || !D.session) return;
  clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => syncNow(true), 1600);
}
function startPull() {
  if (SYNC.pull) clearInterval(SYNC.pull);
  SYNC.pull = setInterval(() => { if (D && D.session && !document.hidden && !SYNC.busy) syncNow(true); }, 25000);
}
function paintSyncDot() {
  const el = document.getElementById("syncDot"); if (!el) return;
  const on = D && D.session;
  const map = { ok: ["●", "متزامن", "ok"], syncing: ["◌", "بيزامن", "busy"], error: ["▲", "مشكلة", "err"], idle: ["○", "مستني", "off"] };
  const [dot, label, cls] = on ? (map[SYNC.state] || map.idle) : ["○", "على الجهاز", "off"];
  el.textContent = dot + " " + label;
  el.className = "syncdot " + cls;
}

/* ============================================================
   التنقل والرسم
   ============================================================ */
const PAGES = { home: "الرئيسية", orders: "الأوردرات", ship: "الشحن", customers: "العملاء", settings: "الإعدادات", sync: "المزامنة", order: "أوردر" };
let route = "home";
let curOrder = null;
let q = "";
let filter = "all";
let shipFilter = "open";
let custQ = "";

function go(r, id) {
  if (r === "order") { curOrder = id; }
  route = PAGES[r] ? r : "home";
  if (r === "orders") { /* keep filters */ }
  try { history.replaceState(null, "", "#/" + route + (r === "order" && id ? "/" + id : "")); } catch (e) {}
  render(); window.scrollTo(0, 0);
}
function paintTabs() {
  const openShip = S.orders.filter(o => ["ready", "picked", "transit"].includes(o.status)).length;
  const items = [
    ["home", "الرئيسية"], ["orders", "الأوردرات"], ["ship", "الشحن" + (openShip ? " " : "")],
    ["customers", "العملاء"], ["settings", "الإعدادات"]
  ];
  $("#tabs").innerHTML = items.map(([k, l]) =>
    `<div class="tab ${route === k || (k === "orders" && route === "order") ? "on" : ""}" data-act="go" data-id="${k}">${l}${k === "ship" && openShip ? `<b>${openShip}</b>` : ""}</div>`
  ).join("");
}
function render() {
  paintTabs(); paintSyncDot();
  const app = $("#app");
  if (route === "home") app.innerHTML = vHome();
  else if (route === "orders") app.innerHTML = vOrders();
  else if (route === "order") app.innerHTML = vOrder(curOrder);
  else if (route === "ship") app.innerHTML = vShip();
  else if (route === "customers") app.innerHTML = vCustomers();
  else if (route === "settings") app.innerHTML = vSettings();
  else if (route === "sync") app.innerHTML = vSync();
  else app.innerHTML = vHome();
}

/* ---------- حالة الأوردر ---------- */
function stPill(st) { const s = stOf(st); return `<span class="pill ${s.c}">${s.ico} ${s.ar}</span>`; }
function lastMove(o) { const t = (o.track || []).slice(-1)[0]; return t ? t.at : o.at; }

/* ---------- الرئيسية ---------- */
function vHome() {
  const all = sortedOrders();
  const todayS = dkey(new Date());
  const tOrders = all.filter(o => dkey(o.at) === todayS);
  const month = new Date().getMonth();
  const yr = new Date().getFullYear();
  const inMonth = o => { const d = new Date(o.at); return d.getMonth() === month && d.getFullYear() === yr; };
  const shipping = all.filter(o => ["picked", "transit"].includes(o.status));
  const delivered = all.filter(o => o.status === "delivered" && inMonth(o));
  const returned = all.filter(o => o.status === "returned" && inMonth(o));
  const need = all.filter(o => {
    if (["picked", "transit"].includes(o.status) && daysSince(lastMove(o)) >= 3) return true;
    if (o.status === "ready" && daysSince(lastMove(o)) >= 2) return true;
    return false;
  }).slice(0, 6);
  const recent = all.slice(0, 5);
  const lastB = Number(S.settings.lastBackup || 0);
  const needBackup = all.length > 0 && (!lastB || Date.now() - lastB > 7 * 864e5);
  const codSum = all.filter(o => ["ready", "picked", "transit"].includes(o.status) && o.pay === "cod").reduce((a, o) => a + codOf(o), 0);
  return `
  <div class="phead">
    <div class="t"><h2>الرئيسية</h2><p class="muted">${d2(new Date())} · ${all.length} أوردر</p></div>
    <button class="btn primary" data-act="new">＋ أوردر جديد</button>
  </div>
  <div class="kpis">
    <div class="kpi gold" data-act="filter" data-f="today"><div class="lab">✎ أوردرات النهارده</div><div class="val">${tOrders.length}</div><div class="sub">${money(tOrders.reduce((a, o) => a + totalOf(o), 0))} ج.م</div></div>
    <div class="kpi blue" data-act="ship"><div class="lab">➜ قيد الشحن</div><div class="val">${shipping.length}</div><div class="sub">${money(codSum)} ج.م تحصيل</div></div>
    <div class="kpi green" data-act="filter" data-f="delivered"><div class="lab">✓ تم التسليم</div><div class="val">${delivered.length}</div><div class="sub">الشهر ده</div></div>
    <div class="kpi red" data-act="filter" data-f="returned"><div class="lab">↩ مرتجعات</div><div class="val">${returned.length}</div><div class="sub">الشهر ده</div></div>
  </div>
  ${needBackup ? `<div class="notice warn" style="margin-top:12px;align-items:center">
    <span style="flex:1">عدّى أسبوع من غير نسخة احتياطية. نزّل نسخة من بياناتك عشان متضيعش لو حصل حاجة للموبايل.</span>
    <button class="btn sm" data-act="export">⤓ نسخة</button>
  </div>` : ""}
  ${need.length ? `<div class="card" style="margin-top:12px">
    <div class="card-h"><h3>محتاج متابعة</h3><span class="pill a">${need.length}</span></div>
    <div class="rows">${need.map(o => rowOrder(o, true)).join("")}</div>
  </div>` : ""}
  <div class="card" style="margin-top:12px">
    <div class="card-h"><h3>آخر الأوردرات</h3><button class="btn sm ghost" data-act="go" data-id="orders">الكل</button></div>
    ${recent.length ? `<div class="rows">${recent.map(o => rowOrder(o)).join("")}</div>` : `<div class="empty">مفيش أوردرات لسه.<br><button class="btn primary sm" style="margin-top:10px" data-act="new">＋ اعمل أول أوردر</button></div>`}
  </div>
  <div class="footer-note">ترياق العود · الأوردرات والشحن · نسخة ${APP_VERSION}</div>`;
}
function rowOrder(o, showDays) {
  const c = o.cust || {};
  const t = showDays ? `من ${daysSince(lastMove(o))} يوم` : `${d2(o.at)} · ${money(totalOf(o))} ج.م`;
  return `<div class="row" data-act="order" data-id="${o.id}">
    <div class="thumb">${stOf(o.status).ico}</div>
    <div class="main"><b>${esc(c.name || "بدون اسم")}</b>
      <span class="mini">${esc(o.no)} · ${esc(c.gov || "")} ${showDays ? "· " + t : ""}</span>
    </div>
    <div class="side">${stPill(o.status)}<div class="mini mono" style="margin-top:3px">${money(totalOf(o))} ج.م</div></div>
  </div>`;
}

/* ---------- الأوردرات ---------- */
function matchOrder(o) {
  if (filter === "today" && dkey(o.at) !== dkey(new Date())) return false;
  if (filter === "open" && !stOf(o.status).open) return false;
  if (["delivered", "returned", "canceled", "new", "prep", "ready", "picked", "transit"].includes(filter) && o.status !== filter) return false;
  const s = norm(q);
  if (!s) return true;
  const hay = norm([o.no, o.cust && o.cust.name, o.cust && o.cust.phone, o.cust && o.cust.phone2, o.cust && o.cust.gov, o.ship && o.ship.wb, o.siteNo].join(" "));
  return hay.indexOf(s) >= 0;
}
function vOrders() {
  const list = sortedOrders().filter(matchOrder);
  const chips = [["all", "الكل"], ["open", "قيد التنفيذ"], ["new", "جديد"], ["prep", "قيد التجهيز"], ["ready", "جاهز للشحن"], ["picked", "استلمها الشريك"], ["transit", "في الطريق"], ["delivered", "تم التسليم"], ["returned", "مرتجع"], ["canceled", "ملغي"]];
  return `
  <div class="phead">
    <div class="t"><h2>الأوردرات</h2><p class="muted">${list.length} أوردر · ${money(list.reduce((a, o) => a + totalOf(o), 0))} ج.م</p></div>
    <button class="btn primary" data-act="new">＋ جديد</button>
  </div>
  <div class="search"><input id="q" type="text" inputmode="search" placeholder="دور برقم الأوردر أو اسم العميل أو الموبايل" value="${esc(q)}"></div>
  <div class="chips">${chips.map(([k, l]) => `<div class="chip ${filter === k ? "on" : ""}" data-act="filter" data-f="${k}">${l}</div>`).join("")}</div>
  <div class="card">
    ${list.length ? `<div class="rows">${list.map(o => rowOrder(o)).join("")}</div>` : `<div class="empty">مفيش نتايج</div>`}
  </div>`;
}

/* ---------- الشحن ---------- */
function vShip() {
  const chips = [["open", "الكل المفتوح"], ["ready", "جاهز للشحن"], ["picked", "استلمها الشريك"], ["transit", "في الطريق"], ["delivered", "تم التسليم"], ["returned", "مرتجع"]];
  let list = sortedOrders().filter(o => shipFilter === "open" ? ["ready", "picked", "transit"].includes(o.status) : o.status === shipFilter);
  const s = norm(q);
  if (s) list = list.filter(o => norm([o.no, o.cust && o.cust.name, o.cust && o.cust.phone, o.ship && o.ship.wb].join(" ")).indexOf(s) >= 0);
  return `
  <div class="phead"><div class="t"><h2>حركة الشحن</h2><p class="muted">${list.length} شيبمنت · ${money(list.reduce((a, o) => a + codOf(o), 0))} ج.م تحصيل</p></div>
    <button class="btn sm" data-act="go" data-id="settings">إعدادات البوليصه</button></div>
  <div class="search"><input id="q" type="text" inputmode="search" placeholder="دور بالعميل أو رقم البوليصه" value="${esc(q)}"></div>
  <div class="chips">${chips.map(([k, l]) => `<div class="chip ${shipFilter === k ? "on" : ""}" data-act="shipfilter" data-f="${k}">${l}</div>`).join("")}</div>
  ${list.length ? list.map(o => {
    const d = daysSince(lastMove(o));
    const late = d >= 3 && ["picked", "transit"].includes(o.status);
    return `<div class="card" style="margin-bottom:10px">
      <div class="card-h">
        <h3 style="cursor:pointer" data-act="order" data-id="${o.id}">${esc(o.cust.name)}</h3>
        ${stPill(o.status)}
      </div>
      <div class="kv"><span>رقم الأوردر</span><b>${esc(o.no)}</b></div>
      <div class="kv"><span>الشريك / البوليصه</span><b>${esc((o.ship && o.ship.courier) || "—")} · ${esc((o.ship && o.ship.wb) || "—")}</b></div>
      <div class="kv"><span>المكان</span><b>${esc((o.cust.gov || "") + " " + (o.cust.addr || ""))}</b></div>
      <div class="kv"><span>تحصيل</span><b>${codOf(o) ? money(codOf(o)) + " ج.م" : "مدفوع"}</b></div>
      <div class="kv"><span>آخر حركة</span><b class="${late ? "pill a" : ""}">${d === 0 ? "النهارده" : "من " + d + " يوم"}</b></div>
      <div class="tagline">
        <button class="btn sm ok" data-act="st" data-id="${o.id}" data-st="delivered">✓ تم التسليم</button>
        <button class="btn sm danger" data-act="st" data-id="${o.id}" data-st="returned">↩ مرتجع</button>
        <button class="btn sm" data-act="st" data-id="${o.id}" data-st="transit">➜ في الطريق</button>
        <button class="btn sm ghost" data-act="print" data-id="${o.id}">🖨 بوليصه</button>
      </div>
    </div>`;
  }).join("") : `<div class="card"><div class="empty">مفيش شيبمنتات في الحالة دي</div></div>`}`;
}

/* ---------- العملاء ---------- */
function vCustomers() {
  let list = customers();
  const s = norm(custQ);
  if (s) list = list.filter(c => norm(c.name + " " + c.phone).indexOf(s) >= 0);
  return `
  <div class="phead"><div class="t"><h2>العملاء</h2><p class="muted">${list.length} عميل</p></div></div>
  <div class="search"><input id="cq" type="text" inputmode="search" placeholder="دور بالاسم أو الموبايل" value="${esc(custQ)}"></div>
  <div class="card">
    ${list.length ? `<div class="rows">${list.map(c => `<div class="row" data-act="cust" data-key="${esc(c.key)}">
      <div class="thumb">${esc((c.name || "؟").slice(0, 1))}</div>
      <div class="main"><b>${esc(c.name || "بدون اسم")}</b><span class="mini">${esc(c.phone || "")} · ${c.count} أوردر</span></div>
      <div class="side"><b>${money(c.total)}</b><div class="mini">ج.م</div></div>
    </div>`).join("")}</div>` : `<div class="empty">مفيش عملاء لسه</div>`}
  </div>`;
}

/* ---------- تفاصيل الأوردر ---------- */
function vOrder(id) {
  const o = findOrder(id);
  if (!o) return `<div class="card"><div class="empty">الأوردر مش موجود</div><button class="btn wide" data-act="go" data-id="orders">رجوع للأوردرات</button></div>`;
  const c = o.cust || {}, sh = o.ship || {};
  const tl = (o.track || []).slice().reverse();
  const ph = String(c.phone || "").replace(/[^\d+]/g, "");
  const ph2 = String(c.phone2 || "").replace(/[^\d+]/g, "");
  return `
  <div class="phead">
    <div class="t"><h2>${esc(o.no)}</h2><p class="muted">${d2(o.at)} · ${esc(SRC[o.src] || "—")}${o.siteNo ? " · أوردر الموقع " + esc(o.siteNo) : ""}</p></div>
    <button class="btn sm ghost" data-act="go" data-id="orders">رجوع</button>
  </div>
  <div class="card">
    <div class="card-h"><h3>${esc(c.name || "بدون اسم")}</h3>${stPill(o.status)}</div>
    <div class="kv"><span>الموبايل</span><b>${ph ? `<a href="tel:${esc(ph)}">${esc(c.phone)}</a>` : "—"}</b></div>
    ${ph2 ? `<div class="kv"><span>موبايل تاني</span><b><a href="tel:${esc(ph2)}">${esc(c.phone2)}</a></b></div>` : ""}
    <div class="kv"><span>المحافظة</span><b>${esc(c.gov || "—")}</b></div>
    <div class="kv"><span>العنوان</span><b style="text-align:left;max-width:65%">${esc(c.addr || "—")}</b></div>
    ${o.notes ? `<div class="kv"><span>ملاحظات</span><b style="text-align:left;max-width:65%">${esc(o.notes)}</b></div>` : ""}
    <div class="tagline">
      <button class="btn sm primary" data-act="print" data-id="${o.id}">🖨 البوليصه</button>
      <button class="btn sm" data-act="status" data-id="${o.id}">تحديث الحالة</button>
      <button class="btn sm ghost" data-act="edit" data-id="${o.id}">تعديل</button>
      ${ph ? `<button class="btn sm ok" data-act="wa" data-id="${o.id}">واتساب</button>` : ""}
    </div>
  </div>

  <div class="card">
    <div class="card-h"><h3>الأصناف</h3><span class="pill">${itemCount(o)} قطعة</span></div>
    <div class="rows">
      ${(o.items || []).map(it => `<div class="row" style="cursor:default">
        <div class="main"><b>${esc(it.n || "—")}</b><span class="mini">${money(it.q)} × ${money(it.p)} ج.م</span></div>
        <div class="side"><b>${money(num(it.q) * num(it.p))}</b><div class="mini">ج.م</div></div>
      </div>`).join("")}
    </div>
    <div class="sep"></div>
    <div class="kv"><span>إجمالي الأصناف</span><b>${money(subTotal(o))} ج.م</b></div>
    <div class="kv"><span>الشحن ${sh.on === "us" ? "(علينا)" : "(على العميل)"}</span><b>${money(sh.cost)} ج.م</b></div>
    <div class="totalbar" style="margin-top:10px"><span>الإجمالي</span><b>${money(totalOf(o))} ج.م</b></div>
    <div class="kv"><span>طريقة الدفع</span><b>${esc(PAY[o.pay] || "—")}</b></div>
    <div class="kv"><span>تحصيل عند الاستلام</span><b>${codOf(o) ? money(codOf(o)) + " ج.م" : "لا يوجد"}</b></div>
  </div>

  <div class="card">
    <div class="card-h"><h3>الشحن</h3></div>
    <div class="kv"><span>الشريك</span><b>${esc(sh.courier || "—")}</b></div>
    <div class="kv"><span>رقم البوليصه</span><b>${esc(sh.wb || "—")}</b></div>
    <div class="kv"><span>عدد الطرود</span><b>${esc(sh.pkgs || 1)}</b></div>
    <div class="kv"><span>الوزن</span><b>${esc(sh.weight || "—")}</b></div>
  </div>

  <div class="card">
    <div class="card-h"><h3>حركة الأوردر</h3><span class="pill">${(o.track || []).length}</span></div>
    <div class="tl">
      ${tl.map((t, i) => `<div class="ev ${i === 0 ? "on" : ""}"><b>${esc(stOf(t.s).ar)}</b><span class="mini">${dt(t.at)}${t.note ? " · " + esc(t.note) : ""}</span></div>`).join("")}
    </div>
    <div class="sep"></div>
    <button class="btn sm wide" data-act="status" data-id="${o.id}">＋ سجّل حركة جديدة</button>
  </div>

  <div class="card">
    <button class="btn sm danger wide" data-act="del" data-id="${o.id}">حذف الأوردر</button>
  </div>`;
}

/* ---------- فورم الأوردر ---------- */
function itemNames() {
  const set = new Set();
  S.orders.forEach(o => (o.items || []).forEach(it => { if (it.n) set.add(it.n); }));
  return Array.from(set).slice(0, 60);
}
function openForm(id) {
  const isNew = !id;
  const o = isNew ? blankOrder() : JSON.parse(JSON.stringify(findOrder(id)));
  if (!o) return;
  const c = o.cust || {}, sh = o.ship || {};
  const dl = itemNames().map(n => `<option value="${esc(n)}">`).join("");
  $("#modal").innerHTML = `<div class="sheet">
    <div class="sheet-h"><h3>${isNew ? "أوردر جديد" : "تعديل " + esc(o.no)}</h3><button class="xbtn" data-act="close">✕</button></div>
    <input type="hidden" id="f-id" value="${esc(o.id)}">
    <div class="grid2">
      <label class="f"><span>اسم العميل <i>*</i></span><input type="text" id="f-name" value="${esc(c.name || "")}" placeholder="اسم العميل"></label>
      <label class="f"><span>الموبايل</span><input type="tel" id="f-phone" inputmode="tel" value="${esc(c.phone || "")}" placeholder="01xxxxxxxxx"></label>
    </div>
    <div class="grid2">
      <label class="f"><span>موبايل تاني</span><input type="tel" id="f-phone2" inputmode="tel" value="${esc(c.phone2 || "")}"></label>
      <label class="f"><span>المحافظة</span><input type="text" id="f-gov" value="${esc(c.gov || "")}" placeholder="الإسكندرية"></label>
    </div>
    <label class="f"><span>العنوان بالتفصيل</span><textarea id="f-addr" placeholder="الحي، الشارع، رقم العمارة، علامة مميزة">${esc(c.addr || "")}</textarea></label>
    <div class="grid2">
      <label class="f"><span>مصدر الأوردر</span><select id="f-src">${Object.keys(SRC).map(k => `<option value="${k}" ${o.src === k ? "selected" : ""}>${SRC[k]}</option>`).join("")}</select></label>
      <label class="f"><span>رقم الأوردر في الموقع</span><input type="text" id="f-siteNo" value="${esc(o.siteNo || "")}" placeholder="اختياري"></label>
    </div>
    <div class="sep"></div>
    <div class="card-h"><h3>الأصناف</h3><button class="btn sm ghost" data-act="addrow">＋ صنف</button></div>
    <div id="f-items">
      ${(o.items && o.items.length ? o.items : [{ n: "", q: 1, p: 0 }]).map(it => `<div class="line-item" data-row>
        <input class="it-n" type="text" list="itnames" value="${esc(it.n || "")}" placeholder="اسم الصنف">
        <input class="it-q" type="number" inputmode="decimal" value="${esc(it.q)}" placeholder="كمية">
        <input class="it-p" type="number" inputmode="decimal" value="${esc(it.p)}" placeholder="سعر">
        <button class="xbtn" data-act="delrow">✕</button>
      </div>`).join("")}
    </div>
    <datalist id="itnames">${dl}</datalist>
    <div class="totalbar"><span>إجمالي الأصناف</span><b id="f-sub">0</b></div>
    <div class="sep"></div>
    <div class="grid3">
      <label class="f"><span>الشريك</span><select id="f-courier">${(S.settings.couriers || []).map(x => `<option value="${esc(x)}" ${sh.courier === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
      <label class="f"><span>رقم البوليصه</span><input type="text" id="f-wb" value="${esc(sh.wb || "")}"></label>
      <label class="f"><span>عدد الطرود</span><input type="number" id="f-pkgs" inputmode="numeric" value="${esc(sh.pkgs || 1)}"></label>
    </div>
    <div class="grid3">
      <label class="f"><span>مصاريف الشحن</span><input type="number" id="f-shipcost" inputmode="decimal" value="${esc(sh.cost || 0)}"></label>
      <label class="f"><span>الشحن على مين</span><select id="f-shipon"><option value="customer" ${sh.on !== "us" ? "selected" : ""}>على العميل</option><option value="us" ${sh.on === "us" ? "selected" : ""}>علينا</option></select></label>
      <label class="f"><span>الوزن</span><input type="text" id="f-weight" value="${esc(sh.weight || "")}" placeholder="اختياري"></label>
    </div>
    <div class="grid2">
      <label class="f"><span>طريقة الدفع</span><select id="f-pay">${Object.keys(PAY).map(k => `<option value="${k}" ${o.pay === k ? "selected" : ""}>${PAY[k]}</option>`).join("")}</select></label>
      <label class="f"><span>تحصيل عند الاستلام</span><input type="number" id="f-cod" inputmode="decimal" value="${sh.cod === "" || sh.cod === undefined || sh.cod === null ? "" : esc(sh.cod)}" placeholder="سيبها فاضية = الإجمالي"></label>
    </div>
    <div class="grid2">
      <label class="f"><span>حالة الأوردر</span><select id="f-status">${ST.map(s => `<option value="${s.k}" ${o.status === s.k ? "selected" : ""}>${s.ar}</option>`).join("")}</select></label>
      <label class="f"><span>تاريخ الأوردر</span><input type="date" id="f-date" value="${dkey(o.at)}"></label>
    </div>
    <label class="f"><span>ملاحظات</span><textarea id="f-notes" placeholder="أي تفاصيل تخص الأوردر">${esc(o.notes || "")}</textarea></label>
    <div class="sheet-f">
      <button class="btn ghost" data-act="close">إلغاء</button>
      <button class="btn primary" data-act="saveorder" data-new="${isNew ? 1 : 0}">${isNew ? "حفظ الأوردر" : "حفظ التعديل"}</button>
    </div>
  </div>`;
  $("#modal").classList.remove("hidden");
  recalcForm();
  setTimeout(() => { const el = $("#f-name"); if (el && isNew) el.focus(); }, 120);
}
function formItems() {
  return $$("#f-items [data-row]").map(r => ({
    n: r.querySelector(".it-n").value.trim(),
    q: num(r.querySelector(".it-q").value),
    p: num(r.querySelector(".it-p").value)
  }));
}
function recalcForm() {
  const el = $("#f-sub"); if (!el) return;
  el.textContent = money(formItems().reduce((a, it) => a + it.q * it.p, 0)) + " ج.م";
}
function collectForm() {
  const id = $("#f-id").value;
  const o = findOrder(id) ? JSON.parse(JSON.stringify(findOrder(id))) : blankOrder();
  o.id = id;
  o.cust = { name: $("#f-name").value.trim(), phone: $("#f-phone").value.trim(), phone2: $("#f-phone2").value.trim(), gov: $("#f-gov").value.trim(), addr: $("#f-addr").value.trim() };
  o.src = $("#f-src").value; o.siteNo = $("#f-siteNo").value.trim();
  o.items = formItems();
  o.ship = { courier: $("#f-courier").value, wb: $("#f-wb").value.trim(), pkgs: num($("#f-pkgs").value) || 1,
             weight: $("#f-weight").value.trim(), cost: num($("#f-shipcost").value), on: $("#f-shipon").value,
             cod: $("#f-cod").value === "" ? "" : num($("#f-cod").value) };
  o.pay = $("#f-pay").value;
  o.status = $("#f-status").value;
  o.notes = $("#f-notes").value.trim();
  const d = $("#f-date").value;
  if (d && d !== dkey(o.at)) {
    const old = new Date(o.at);
    const nd = new Date(d + "T" + pad(old.getHours(), 2) + ":" + pad(old.getMinutes(), 2) + ":00");
    if (!isNaN(nd)) o.at = nd.toISOString();
  }
  return o;
}
function doSave(isNew) {
  let o;
  try { o = collectForm(); } catch (e) { toast(e.message, true); return; }
  try { saveOrder(o, isNew); } catch (e) { toast(e.message, true); return; }
  closeModal(); toast(isNew ? "اتحفظ الأوردر " + o.no : "اتحفظ التعديل");
  if (isNew) go("order", o.id); else { if (route === "order") render(); else render(); }
}

/* ---------- تحديث الحالة ---------- */
function openStatus(id) {
  const o = findOrder(id); if (!o) return;
  $("#modal").innerHTML = `<div class="sheet">
    <div class="sheet-h"><h3>حركة الأوردر ${esc(o.no)}</h3><button class="xbtn" data-act="close">✕</button></div>
    <p class="muted" style="margin-bottom:12px">اختار الحالة الجديدة، ولو فيه ملاحظة اكتبها (اختياري).</p>
    <label class="f"><span>ملاحظة</span><input type="text" id="st-note" placeholder="مثال: اتسلمت للعميل / العميل رفض الاستلام"></label>
    <div class="rows">
      ${ST.map(s => `<div class="row" data-act="setst" data-id="${o.id}" data-st="${s.k}">
        <div class="thumb">${s.ico}</div>
        <div class="main"><b>${s.ar}</b><span class="mini">${o.status === s.k ? "الحالة الحالية" : "تحويل لـ " + s.ar}</span></div>
        ${o.status === s.k ? stPill(s.k) : `<div class="side mini">›</div>`}
      </div>`).join("")}
    </div>
  </div>`;
  $("#modal").classList.remove("hidden");
}
function closeModal() { const m = $("#modal"); m.classList.add("hidden"); m.innerHTML = ""; }

/* ---------- الإعدادات ---------- */
function vSettings() {
  const s = S.settings;
  const y = String(new Date().getFullYear());
  const nextNo = makeNo(nextSeq(y), y);
  return `
  <div class="phead"><div class="t"><h2>الإعدادات</h2><p class="muted">بياناتك اللي تظهر في البوليصه وطريقة الترقيم</p></div>
    <button class="btn primary sm" data-act="savesettings">حفظ</button></div>

  <div class="card">
    <div class="card-h"><h3>بيانات البراند</h3></div>
    <label class="f"><span>الاسم</span><input type="text" id="s-brand" value="${esc(s.brand || "")}"></label>
    <div class="grid2">
      <label class="f"><span>موبايل</span><input type="tel" id="s-phone" value="${esc(s.phone || "")}" placeholder="01000000000"></label>
      <label class="f"><span>موبايل تاني</span><input type="tel" id="s-phone2" value="${esc(s.phone2 || "")}"></label>
    </div>
    <label class="f"><span>العنوان</span><input type="text" id="s-address" value="${esc(s.address || "")}" placeholder="المحافظة والعنوان اللي يظهر في البوليصه"></label>
    <label class="f"><span>الموقع / صفحة التواصل</span><input type="text" id="s-web" value="${esc(s.web || "")}" placeholder="اختياري"></label>
  </div>

  <div class="card">
    <div class="card-h"><h3>ترقيم الأوردرات</h3></div>
    <div class="grid3">
      <label class="f"><span>بادئة الرقم</span><input type="text" id="s-prefix" value="${esc(s.numPrefix || "")}" placeholder="TR"></label>
      <label class="f"><span>عدد الخانات</span><input type="number" id="s-digits" min="1" max="8" value="${esc(s.numDigits)}"></label>
      <label class="f"><span>السنة في الرقم</span><select id="s-year"><option value="1" ${s.numYear ? "selected" : ""}>نعم</option><option value="0" ${!s.numYear ? "selected" : ""}>لا</option></select></label>
    </div>
    <div class="notice info">الأوردر الجاي هيكون رقمه <b>${esc(nextNo)}</b>. الترقيم بيكمل لوحده ومش بيتكرر.</div>
  </div>

  <div class="card">
    <div class="card-h"><h3>شركاء الشحن</h3><button class="btn sm ghost" data-act="addcourier">＋ أضف</button></div>
    <div class="rows">${(s.couriers || []).map((c, i) => `<div class="row" style="cursor:default"><div class="thumb">⇢</div><div class="main"><b>${esc(c)}</b></div><button class="xbtn" data-act="delcourier" data-i="${i}">✕</button></div>`).join("")}</div>
  </div>

  <div class="card">
    <div class="card-h"><h3>شكل البوليصه</h3><button class="btn sm ghost" data-act="preview">معاينة</button></div>
    <div class="grid2">
      <label class="f"><span>مقاس الورق</span><select id="s-size"><option value="A5" ${s.wb.size === "A5" ? "selected" : ""}>A5 (نص ورقة)</option><option value="A4" ${s.wb.size === "A4" ? "selected" : ""}>A4 (ورقة كاملة)</option></select></label>
      <label class="f"><span>عدد النسخ</span><select id="s-copies"><option value="1" ${String(s.wb.copies) === "1" ? "selected" : ""}>نسخة واحدة</option><option value="2" ${String(s.wb.copies) === "2" ? "selected" : ""}>نسختين (عميل + شريك)</option></select></label>
    </div>
    <label class="switch"><input type="checkbox" id="s-logo" ${s.wb.logo ? "checked" : ""}> الشعار على البوليصه</label>
    <label class="switch"><input type="checkbox" id="s-prices" ${s.wb.prices ? "checked" : ""}> أسعار الأصناف على البوليصه</label>
    <label class="switch"><input type="checkbox" id="s-barcode" ${s.wb.barcode ? "checked" : ""}> باركود رقم الأوردر</label>
    <div class="hint">من الموبايل: لما تدوس «البوليصه» هيطلعلك خيار الطبع، أو «حفظ PDF» وتبعتها واتساب.</div>
    <label class="f" style="margin-top:10px"><span>كلام أسفل البوليصه (الشروط)</span><textarea id="s-terms">${esc(s.wb.terms || "")}</textarea></label>
    <label class="f"><span>سطر إضافي في آخر البوليصه</span><input type="text" id="s-footer" value="${esc(s.wb.footer || "")}" placeholder="اختياري"></label>
  </div>

  <div class="card">
    <div class="card-h"><h3>النسخ الاحتياطي</h3></div>
    <p class="muted" style="margin-bottom:10px">نزّل نسخة من كل بياناتك على الجهاز، وارجعها في أي وقت.</p>
    <div class="tagline">
      <button class="btn sm" data-act="export">⤓ تنزيل نسخة</button>
      <button class="btn sm ghost" data-act="import">⤒ استرجاع نسخة</button>
    </div>
    <input type="file" id="file-import" accept="application/json,.json" class="hidden">
  </div>

  <div class="card">
    <div class="card-h"><h3>المزامنة بين الموبايل والكمبيوتر</h3></div>
    <p class="muted" style="margin-bottom:10px">${D && D.session ? "متصل بحساب " + esc(D.email || "") : "البرنامج شغال على الجهاز لوحده. سجّل دخول عشان الأوردرات تتزامن."}</p>
    <button class="btn wide" data-act="go" data-id="sync">${D && D.session ? "إدارة المزامنة" : "تسجيل الدخول / حساب جديد"}</button>
  </div>

  <div class="footer-note">ترياق العود · الأوردرات والشحن · نسخة ${APP_VERSION}<br>البيانات محفوظة على الجهاز، وبتتزامن لما تسجل دخول.</div>`;
}
function saveSettings() {
  const s = S.settings;
  s.brand = $("#s-brand").value.trim(); s.phone = $("#s-phone").value.trim(); s.phone2 = $("#s-phone2").value.trim();
  s.address = $("#s-address").value.trim(); s.web = $("#s-web").value.trim();
  s.numPrefix = $("#s-prefix").value.trim(); s.numDigits = Math.max(1, Math.min(8, num($("#s-digits").value) || 4));
  s.numYear = $("#s-year").value === "1";
  s.wb.size = $("#s-size").value; s.wb.copies = num($("#s-copies").value) || 1;
  s.wb.logo = $("#s-logo").checked; s.wb.prices = $("#s-prices").checked; s.wb.barcode = $("#s-barcode").checked;
  s.wb.terms = $("#s-terms").value.trim(); s.wb.footer = $("#s-footer").value.trim();
  s.u = Date.now();
  save(); scheduleSync(); toast("اتحفظت الإعدادات");
  render();
}

/* ---------- شاشة المزامنة ---------- */
function vSync() {
  const on = D && D.session;
  return `
  <div class="phead"><div class="t"><h2>المزامنة</h2><p class="muted">نفس الحساب اللي بتستخدمه في برنامج ترياق العود</p></div>
    <button class="btn sm ghost" data-act="go" data-id="settings">رجوع</button></div>
  <div class="card">
    <div class="card-h"><h3>${on ? "متصل" : "مش متصل"}</h3><span class="pill ${on ? "g" : ""}">${on ? "● " + esc(D.email || "") : "على الجهاز"}</span></div>
    ${on ? `
      <div class="kv"><span>الجهاز</span><b>${esc(D.deviceName || "")}</b></div>
      <div class="kv"><span>آخر مزامنة</span><b>${D.lastSyncAt ? dt(D.lastSyncAt) : "لسه"}</b></div>
      <div class="kv"><span>الحالة</span><b>${esc(SYNC.state === "ok" ? "تمام" : SYNC.state === "syncing" ? "بيزامن" : SYNC.state === "error" ? (SYNC.lastError || "مشكلة") : "مستني")}</b></div>
      <div class="tagline" style="margin-top:12px">
        <button class="btn primary sm" data-act="syncnow">مزامنة دلوقتي</button>
        <button class="btn sm danger" data-act="signout">خروج</button>
      </div>`
    : `
      <p class="muted" style="margin-bottom:12px">سجّل دخول بنفس إيميل وباسورد برنامج ترياق العود، وهتلاقي أوردراتك على الموبايل والكمبيوتر. لو أول مرة، اعمل حساب جديد.</p>
      <label class="f"><span>الإيميل</span><input type="email" id="sy-email" inputmode="email" value="${esc((D && D.email) || "")}" placeholder="you@gmail.com"></label>
      <label class="f"><span>الباسورد</span><input type="password" id="sy-pass" placeholder="••••••••"></label>
      <div class="sheet-f">
        <button class="btn primary" data-act="signin">دخول</button>
        <button class="btn ghost" data-act="signup">حساب جديد</button>
      </div>`}
  </div>
  <div class="notice info" style="margin-top:12px">الأوردرات بتتحفظ على الجهاز أول بأول، والمزامنة بترفعها للسحابة لما يكون فيه نت. لو عدلت نفس الأوردر على جهازين، الأحدث هو اللي بيفضل.</div>`;
}
async function doSign(signUp) {
  const email = $("#sy-email").value.trim(), pass = $("#sy-pass").value;
  if (!email || !pass) { toast("اكتب الإيميل والباسورد", true); return; }
  try {
    await signIn(email, pass, signUp);
    toast(signUp ? "اتعمل الحساب" : "اتسجل الدخول");
    D.lastPull = ""; saveDevice();
    render(); await syncNow(true);
  } catch (e) { toast(e.message || "مشكلة في الدخول", true); }
}

/* ============================================================
   البوليصه
   ============================================================ */
const C39 = { "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw",
  "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn", "9": "nnwwnnwnn",
  "A": "wnnnnwnnw", "B": "nnwnnwnnw", "C": "wnwnnwnnn", "D": "nnnnwwnnw", "E": "wnnnwwnnn", "F": "nnwnwwnnn",
  "G": "nnnnnwwnw", "H": "wnnnnwwnn", "I": "nnwnnwwnn", "J": "nnnnwwwnn", "K": "wnnnnnnww", "L": "nnwnnnnww",
  "M": "wnwnnnnwn", "N": "nnnnwnnww", "O": "wnnnwnnwn", "P": "nnwnwnnwn", "Q": "nnnnnnwww", "R": "wnnnnnwwn",
  "S": "nnwnnnwwn", "T": "nnnnwnwwn", "U": "wwnnnnnnw", "V": "nwwnnnnnw", "W": "wwwnnnnnn", "X": "nwnnwnnnw",
  "Y": "wwnnwnnnn", "Z": "nwwnwnnnn", "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn",
  "$": "nwnwnwnnn", "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn", "*": "nwnnwnwnn" };
function barcode39(txt, maxW, h) {
  const clean = "*" + String(txt || "").toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, "-") + "*";
  const bars = [];
  let units = 0;
  for (const ch of clean) {
    const pat = C39[ch]; if (!pat) continue;
    const el = [];
    for (let i = 0; i < 9; i++) { const w = pat[i] === "w" ? 3 : 1; el.push({ bar: i % 2 === 0, w }); units += w; }
    units += 1;
    bars.push(el);
  }
  const u = Math.max(1, Math.min(3, Math.floor((maxW || 300) / Math.max(1, units))));
  let x = 0; const rects = [];
  bars.forEach(el => { el.forEach(e => { if (e.bar) rects.push(`<rect x="${r2(x)}" y="0" width="${r2(e.w * u)}" height="${h || 44}" fill="#000"/>`); x += e.w * u; }); x += u; });
  return `<svg width="${Math.ceil(x)}" height="${h || 44}" viewBox="0 0 ${Math.ceil(x)} ${h || 44}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${rects.join("")}</svg>`;
}
function wbHTML(o, opt) {
  const s = S.settings, c = o.cust || {}, sh = o.ship || {};
  const showPrices = opt && opt.prices !== undefined ? opt.prices : s.wb.prices;
  const copyLabel = (opt && opt.label) || "";
  const items = (o.items || []).filter(it => String(it.n || "").trim() !== "" || num(it.q));
  const rows = items.map((it, i) => `<tr>
      <td>${i + 1}</td><td>${esc(it.n || "—")}</td>
      <td class="num">${money(it.q)}</td>
      ${showPrices ? `<td class="num">${money(it.p)}</td><td class="num">${money(num(it.q) * num(it.p))}</td>` : ""}
    </tr>`).join("");
  const cod = codOf(o);
  return `<div class="wb">
    <div class="wb-head">
      ${s.wb.logo ? `<img class="wb-logo" src="logo.jpg" alt="">` : ""}
      <div class="wb-brand">
        <b>${esc(s.brand || "ترياق العود")}</b>
        <span>${esc(s.phone || "")}${s.phone2 ? " · " + esc(s.phone2) : ""}</span>
        ${s.address ? `<span>${esc(s.address)}</span>` : ""}
      </div>
      <div class="wb-kind">بوليصه شحن<br>${esc(copyLabel || "الشحن والتسليم")}</div>
    </div>
    <div class="wb-num">
      <div style="flex:1;min-width:0">
        <div class="lbl">رقم الأوردر · التاريخ</div>
        <div><span class="big">${esc(o.no)}</span> <span style="font-size:12px;font-weight:700">· ${d2(o.at)}</span></div>
      </div>
      ${s.wb.barcode ? `<div class="bc">${barcode39(o.no, 230, 40)}<small>${esc(o.no)}</small></div>` : ""}
    </div>
    <div class="wb-sec">
      <div class="wb-line"><span class="k">المستلم:</span><span class="v"><b>${esc(c.name || "")}</b></span></div>
      <div class="wb-line"><span class="k">الموبايل:</span><span class="v">${esc(c.phone || "—")}${c.phone2 ? " / " + esc(c.phone2) : ""}</span></div>
      <div class="wb-line"><span class="k">العنوان:</span><span class="v">${esc((c.gov ? c.gov + " · " : "") + (c.addr || "—"))}</span></div>
    </div>
    <div class="wb-sec tight wb-grid2">
      <div class="wb-line"><span class="k">الشريك:</span><span class="v">${esc(sh.courier || "—")}</span></div>
      <div class="wb-line"><span class="k">الطرود:</span><span class="v">${esc(sh.pkgs || 1)}${sh.weight ? " · " + esc(sh.weight) : ""}</span></div>
    </div>
    <div class="wb-cod">
      <span class="k">المطلوب تحصيله<br>عند الاستلام</span>
      <span class="v">${cod ? money(cod) : "0"} <small style="font-size:13px;font-weight:700;vertical-align:middle">ج.م</small></span>
    </div>
    <table class="wb-items">
      <thead><tr><th class="num">#</th><th>الصنف</th><th class="num">الكمية</th>${showPrices ? `<th class="num">السعر</th><th class="num">الإجمالي</th>` : ""}</tr></thead>
      <tbody>${rows || `<tr><td colspan="${showPrices ? 5 : 3}" style="text-align:center">—</td></tr>`}</tbody>
      ${showPrices ? `<tfoot><tr><td colspan="4">إجمالي الأصناف</td><td class="num">${money(subTotal(o))}</td></tr>
        ${num(sh.cost) ? `<tr><td colspan="4">الشحن ${sh.on === "us" ? "(علينا)" : ""}</td><td class="num">${money(sh.cost)}</td></tr>` : ""}
        <tr><td colspan="4">الإجمالي</td><td class="num">${money(totalOf(o))}</td></tr></tfoot>` : ""}
    </table>
    ${o.notes ? `<div class="wb-notes"><b>ملاحظات:</b> ${esc(o.notes)}</div>` : ""}
    <div class="wb-foot">
      <div>توقيع المستلم:<div class="wb-sign">الاسم والتوقيع</div></div>
      <div>توقيع المندوب:<div class="wb-sign">الاسم والتوقيع</div></div>
    </div>
    ${s.wb.terms ? `<div class="wb-terms">${esc(s.wb.terms)}</div>` : ""}
    ${s.wb.footer ? `<div class="wb-terms" style="border-top:0">${esc(s.wb.footer)}</div>` : ""}
  </div>`;
}
function printOrder(id) {
  const o = findOrder(id); if (!o) return;
  const s = S.settings;
  const copies = Math.max(1, Math.min(3, Number(s.wb.copies) || 1));
  const labels = copies === 1 ? [""] : copies === 2 ? ["نسخة العميل", "نسخة الشريك"] : ["نسخة العميل", "نسخة الشريك", "نسخة المكتب"];
  const pages = [];
  for (let i = 0; i < copies; i++) {
    const isCourier = labels[i] === "نسخة الشريك";
    pages.push(`<div class="pg sheet-paper ${s.wb.size === "A4" ? "a4" : "a5"}">${wbHTML(o, { prices: isCourier ? false : s.wb.prices, label: labels[i] })}</div>`);
  }
  const style = `<style>@page{size:${s.wb.size};margin:6mm}body{margin:0;background:#fff;width:auto}
    .a5{width:136mm} .a4{width:198mm} .sheet-paper{padding:0}
    ${s.wb.size === "A4" ? ".wb-items{font-size:13px}" : ""}</style>`;
  $("#printArea").innerHTML = style + pages.join("");
  setTimeout(() => window.print(), 120);
}

/* ---------- معاينة ---------- */
function previewWB() {
  const s = S.settings;
  const sample = S.orders[0] || Object.assign(blankOrder(), {
    no: makeNo(nextSeq(String(new Date().getFullYear())), new Date().getFullYear()),
    cust: { name: "عميل تجريبي", phone: "01000000000", gov: "الإسكندرية", addr: "سموحة · شارع فوزي معاذ · عمارة 12" },
    items: [{ n: "عود ملكي 50 مل", q: 1, p: 450 }, { n: "بخور ترياق", q: 2, p: 120 }],
    ship: { courier: (s.couriers || [])[0] || "بوسطة", wb: "", pkgs: 1, weight: "", cost: 60, on: "customer", cod: "" },
    notes: "يتصل قبل التوصيل"
  });
  $("#modal").innerHTML = `<div class="sheet">
    <div class="sheet-h"><h3>معاينة البوليصه</h3><button class="xbtn" data-act="close">✕</button></div>
    <div class="pv sheet-paper" style="padding:0;background:#fff">${wbHTML(sample, {})}</div>
    <div class="sheet-f" style="margin-top:12px">
      <button class="btn ghost" data-act="close">إغلاق</button>
      <button class="btn primary" data-act="print" data-id="${sample.id}">🖨 طبع</button>
    </div>
  </div>`;
  $("#modal").classList.remove("hidden");
}

/* ---------- نسخة احتياطية ---------- */
function exportBackup() {
  const data = { app: "tq-orders", v: 1, at: new Date().toISOString(), state: S };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "نسخة-أوردرات-" + today() + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  S.settings.lastBackup = Date.now(); save();
  if (route === "home") render();
  toast("اتنزلت النسخة");
}
function importBackup(file) {
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const p = JSON.parse(String(fr.result));
      const st = p.state || p;
      if (!st || !Array.isArray(st.orders)) throw new Error("الملف مش نسخة من البرنامج");
      if (!confirm("هيتم استبدال كل الأوردرات الحالية بـ " + st.orders.length + " أوردر من النسخة. تكمل؟")) return;
      S = Object.assign(defState(), st);
      S.settings = Object.assign(defSettings(), st.settings || {});
      S.settings.wb = Object.assign(defSettings().wb, (st.settings && st.settings.wb) || {});
      save(); toast("اترجعت النسخة"); render();
    } catch (e) { toast(e.message || "الملف مش مقروء", true); }
  };
  fr.readAsText(file);
}

/* ---------- واتساب ---------- */
function waPhone(p) {
  let d = String(p || "").replace(/[^\d]/g, "");
  if (!d) return "";
  if (d.indexOf("00") === 0) d = d.slice(2);
  if (d.length === 10 && d[0] === "1") d = "20" + d;
  else if (d.length === 11 && d[0] === "0") d = "20" + d.slice(1);
  return d;
}
function waMessage(o) {
  const c = o.cust || {}, sh = o.ship || {};
  const lines = [];
  lines.push("أوردر رقم " + o.no + " · " + (S.settings.brand || "ترياق العود"));
  lines.push("أهلاً " + (c.name || "") + "، بنأكد أوردرك:");
  (o.items || []).forEach(it => { if (it.n) lines.push("• " + it.n + " × " + money(it.q)); });
  lines.push("الإجمالي: " + money(totalOf(o)) + " ج.م");
  if (codOf(o)) lines.push("المطلوب عند الاستلام: " + money(codOf(o)) + " ج.م");
  if (sh.courier) lines.push("الشحن: " + sh.courier);
  if (sh.wb) lines.push("رقم البوليصه: " + sh.wb);
  if (S.settings.phone) lines.push("للاستفسار: " + S.settings.phone);
  return lines.join("\n");
}
function openWhatsApp(id) {
  const o = findOrder(id); if (!o) return;
  const ph = waPhone(o.cust && o.cust.phone);
  const txt = encodeURIComponent(waMessage(o));
  const url = ph ? "https://wa.me/" + ph + "?text=" + txt : "https://wa.me/?text=" + txt;
  window.open(url, "_blank");
}

/* ---------- الأحداث ---------- */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act, id = el.dataset.id, f = el.dataset.f;
  if (act === "go") { go(id); return; }
  if (act === "order") { go("order", id); return; }
  if (act === "new") { openForm(null); return; }
  if (act === "edit") { openForm(id); return; }
  if (act === "close") { closeModal(); return; }
  if (act === "filter") { filter = f || "all"; go("orders"); return; }
  if (act === "ship") { shipFilter = "open"; go("ship"); return; }
  if (act === "shipfilter") { shipFilter = f || "open"; q = ""; render(); return; }
  if (act === "cust") { const c = customers().find(x => x.key === el.dataset.key); q = c ? (c.phone || c.name) : ""; filter = "all"; go("orders"); return; }
  if (act === "status") { openStatus(id); return; }
  if (act === "st") {
    setStatus(id, el.dataset.st, "");
    toast("أوردر " + (findOrder(id) ? findOrder(id).no : "") + " بقى " + stOf(el.dataset.st).ar);
    render(); return;
  }
  if (act === "setst") {
    const note = $("#st-note") ? $("#st-note").value.trim() : "";
    setStatus(id, el.dataset.st, note); closeModal(); toast("اتسجلت الحركة");
    render(); return;
  }
  if (act === "print") { closeModal(); printOrder(id); return; }
  if (act === "preview") { previewWB(); return; }
  if (act === "wa") { openWhatsApp(id); return; }
  if (act === "del") {
    const o = findOrder(id);
    if (o && confirm("حذف الأوردر " + o.no + " نهائي؟")) { deleteOrder(id); go("orders"); toast("اتمسح"); }
    return;
  }
  if (act === "addrow") {
    const box = $("#f-items");
    const div = document.createElement("div");
    div.className = "line-item"; div.setAttribute("data-row", "");
    div.innerHTML = `<input class="it-n" type="text" list="itnames" placeholder="اسم الصنف"><input class="it-q" type="number" inputmode="decimal" value="1" placeholder="كمية"><input class="it-p" type="number" inputmode="decimal" value="0" placeholder="سعر"><button class="xbtn" data-act="delrow">✕</button>`;
    box.appendChild(div); recalcForm(); return;
  }
  if (act === "delrow") {
    const row = el.closest("[data-row]");
    if (row) row.remove();
    recalcForm(); return;
  }
  if (act === "saveorder") { doSave(el.dataset.new === "1"); return; }
  if (act === "savesettings") { saveSettings(); return; }
  if (act === "addcourier") {
    const name = prompt("اسم شريك الشحن");
    if (name && name.trim()) { S.settings.couriers.push(name.trim()); S.settings.u = Date.now(); save(); scheduleSync(); render(); }
    return;
  }
  if (act === "delcourier") { S.settings.couriers.splice(Number(el.dataset.i), 1); S.settings.u = Date.now(); save(); scheduleSync(); render(); return; }
  if (act === "export") { exportBackup(); return; }
  if (act === "import") { const f2 = $("#file-import"); if (f2) f2.click(); return; }
  if (act === "signin") { doSign(false); return; }
  if (act === "signup") { doSign(true); return; }
  if (act === "signout") { if (D) { D.session = null; saveDevice(); } SYNC.state = "local"; paintSyncDot(); render(); toast("اتسجل الخروج"); return; }
  if (act === "syncnow") { syncNow(false); return; }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "q") { q = t.value; const pos = t.selectionStart; render(); const el = $("#q"); if (el) { el.focus(); el.setSelectionRange(pos, pos); } return; }
  if (t.id === "cq") { custQ = t.value; const pos = t.selectionStart; render(); const el = $("#cq"); if (el) { el.focus(); el.setSelectionRange(pos, pos); } return; }
  if (t.closest && t.closest("#f-items")) { recalcForm(); return; }
});
document.addEventListener("change", e => {
  if (e.target.id === "file-import" && e.target.files && e.target.files[0]) importBackup(e.target.files[0]);
});
document.addEventListener("click", e => {
  const m = $("#modal");
  if (e.target === m) closeModal();
});
$("#btnNew") && $("#btnNew").addEventListener("click", () => openForm(null));
$("#btnSettings") && $("#btnSettings").addEventListener("click", () => go("settings"));
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

/* ---------- التشغيل ---------- */
function boot() {
  loadState(); bootDevice();
  const h = String(location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  if (h[0] && PAGES[h[0]]) { route = h[0]; if (route === "order") curOrder = h[1] || null; }
  if (!S.settings.u) S.settings.u = Date.now();
  save();
  render(); startPull();
  if (D.session) syncNow(true);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  document.addEventListener("visibilitychange", () => { if (!document.hidden && D && D.session && !SYNC.busy) syncNow(true); });
}
boot();
