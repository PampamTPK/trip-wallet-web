"use strict";
/* กระเป๋าเงินทริป — เว็บแอป PWA ใช้ออฟไลน์ ข้อมูลเก็บใน localStorage ของเครื่อง
   รูปแบบข้อมูลและไฟล์สำรองตรงกับแอป Android (trip-wallet) */
(() => {
const COLORS = ["#0b4f6c", "#e8590c", "#1971c2", "#c2255c", "#2b8a3e", "#7048e8", "#d9480f", "#495057"];
const KEY = "tripwallet:data";
const FIRST_TRIP = "ทริปแรก", IMPORTED_TRIP = "ทริปที่นำเข้า";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const baht = n => "฿" + Math.round(n).toLocaleString("en-US");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byId = (arr, id) => arr.find(x => x.id === id);
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const thDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? `${+m[3]} ${TH_MONTHS[+m[2] - 1]} ${+m[1] + 543}` : (s || ""); };
const sum = (arr, f = t => +t.amount || 0) => arr.reduce((s, t) => s + f(t), 0);

/* ---------------- ข้อมูล ---------------- */

let S = { trips: [], pockets: [], members: [], txns: [], current: null };
let filter = null;

function defaultPockets(tripId) {
  const now = Date.now();
  return [
    { id: uid(), name: "ค่ารถ", color: "#e8590c", order: now, tripId },
    { id: uid(), name: "กองกลาง / ที่พัก", color: "#0b4f6c", order: now + 1, tripId },
  ];
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw); S = { trips: d.trips || [], pockets: d.pockets || [], members: d.members || [], txns: d.txns || [], current: d.current || null }; }
  } catch (e) { /* ข้อมูลเสีย เริ่มใหม่ */ }
  if (!S.trips.length) {
    const t = { id: uid(), name: FIRST_TRIP, created: Date.now() };
    S.trips.push(t); S.pockets.push(...defaultPockets(t.id)); S.current = t.id; save();
  }
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม"); throw e; }
}

const trip = () => byId(S.trips, S.current) || [...S.trips].sort((a, b) => a.created - b.created)[0];
const tid = () => trip()?.id;
const P = () => S.pockets.filter(p => p.tripId === tid()).sort((a, b) => (a.order || 0) - (b.order || 0));
const M = () => S.members.filter(m => m.tripId === tid()).sort((a, b) => (a.created || 0) - (b.created || 0));
const T = () => S.txns.filter(t => t.tripId === tid());

function put(col, obj) {
  const a = S[col], i = a.findIndex(x => x.id === obj.id);
  i < 0 ? a.push(obj) : (a[i] = obj);
  save(); render();
}
function del(col, id) { S[col] = S[col].filter(x => x.id !== id); save(); render(); }

/* ---------------- สูตรคำนวณ ---------------- */

function balance(pid, txns) {
  let b = 0;
  for (const t of txns) {
    const a = +t.amount || 0;
    if (t.type === "in" && t.pocket === pid) b += a;
    if (t.type === "out" && t.pocket === pid && (t.payer || "pocket") === "pocket") b -= a;
    if (t.type === "move") { if (t.pocket === pid) b -= a; if (t.toPocket === pid) b += a; }
  }
  return b;
}

/* ---------------- แสดงผล ---------------- */

function render() {
  const pk = P(), txns = T();
  $("tripName").textContent = trip()?.name || "ทริป";
  if (filter && !byId(pk, filter)) filter = null;
  $("total").textContent = baht(sum(pk, p => balance(p.id, txns)));
  $("totalSub").textContent = pk.length + " กระเป๋า · ใช้ไปแล้ว " + baht(sum(txns.filter(t => t.type === "out")));
  $("pockets").innerHTML = pk.map(p => {
    const ins = sum(txns.filter(t => t.type === "in" && t.pocket === p.id));
    return `<button class="pk${filter === p.id ? " on" : ""}" data-pk="${esc(p.id)}" style="background:${esc(p.color || COLORS[0])}"><b>${esc(p.name)}</b><span><span class="bal num">${baht(balance(p.id, txns))}</span><br><small>เข้ามาทั้งหมด ${baht(ins)}</small></span><span class="gear" data-edit-pk="${esc(p.id)}" aria-label="ตั้งค่ากระเป๋า">⋯</span></button>`;
  }).join("") + `<button class="pk add" id="addPk">＋<br>กระเป๋าใหม่</button>`;
  renderFeed(); renderSum();
}

function renderFeed() {
  const pockets = P(), members = M();
  const p = filter && byId(pockets, filter);
  $("fLabel").textContent = p ? "กระเป๋า: " + p.name : "ทุกกระเป๋า";
  $("fClear").hidden = !p;
  const list = T().filter(t => !filter || t.pocket === filter || t.toPocket === filter);
  list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.created || 0) - (a.created || 0));
  if (!list.length) {
    $("feed").innerHTML = `<div class="empty">${pockets.length ? "ยังไม่มีรายการ กด “เงินเข้า” เมื่อเพื่อนโอนมา หรือ “จ่ายออก” เมื่อจ่ายค่าอะไรไป" : "เริ่มจากสร้างกระเป๋า เช่น ค่ารถ, ที่พัก แล้วเพิ่มชื่อคนในทริปที่แท็บสรุป"}</div>`;
    return;
  }
  const pill = x => x ? `<span class="tag" style="background:${esc(x.color || COLORS[0])}">${esc(x.name)}</span>` : "";
  let html = "", last = null;
  for (const t of list) {
    if (t.date !== last) { html += `<div class="day">${esc(thDate(t.date))}</div>`; last = t.date; }
    const pk = byId(pockets, t.pocket), to = byId(pockets, t.toPocket), m = byId(members, t.member), py = byId(members, t.payer);
    let title, meta;
    if (t.type === "in") { title = (m ? esc(m.name) : "มีคน") + " โอนเข้า"; meta = pill(pk); }
    else if (t.type === "out") { title = esc(t.note || "ค่าใช้จ่าย"); meta = py ? `${esc(py.name)} สำรองจ่ายไปก่อน` : pill(pk); if (t.deposit) meta += " · มัดจำ"; }
    else { title = "ย้ายเงิน"; meta = pill(pk) + "→ " + pill(to); }
    const note = t.type !== "out" && t.note ? `<div class="meta">${esc(t.note)}</div>` : "";
    html += `<div class="msg ${t.type}"><button class="bub" data-tx="${esc(t.id)}"><div class="meta">${title}</div><div class="amt num">${t.type === "in" ? "+" : t.type === "out" ? "−" : ""}${baht(+t.amount || 0)}</div><div class="meta">${meta}</div>${note}</button></div>`;
  }
  $("feed").innerHTML = html;
}

function renderSum() {
  const txns = T(), outs = txns.filter(t => t.type === "out");
  const spent = sum(outs), mem = M(), share = mem.length ? spent / mem.length : 0;
  $("kSpent").textContent = baht(spent);
  $("kShare").textContent = baht(share);
  $("kIn").textContent = baht(sum(txns.filter(t => t.type === "in")));
  $("kDep").textContent = baht(sum(outs.filter(t => t.deposit)));
  $("mems").innerHTML = mem.length ? mem.map(m => {
    const tin = sum(txns.filter(t => t.type === "in" && t.member === m.id));
    const self = sum(outs.filter(t => t.payer === m.id));
    const net = tin + self - share;
    const b = net >= 0.5 ? `<span class="badge get">รับคืน ${baht(net)}</span>` : net <= -0.5 ? `<span class="badge pay">จ่ายเพิ่ม ${baht(-net)}</span>` : `<span class="badge ok">เคลียร์แล้ว</span>`;
    return `<div class="mem"><div class="nm">${esc(m.name)}<button data-edit-m="${esc(m.id)}" aria-label="แก้ชื่อ">แก้</button></div>${b}<div class="det num">โอนเข้า ${baht(tin)} · สำรองจ่าย ${baht(self)} · ส่วนที่ต้องจ่าย ${baht(share)}</div></div>`;
  }).join("") : `<div class="empty">ยังไม่มีรายชื่อ เพิ่มชื่อทุกคนในทริป (รวมตัวเองด้วย) ด้านล่าง</div>`;
}

/* ---------------- แผ่นฟอร์ม ---------------- */

const ov = $("ov"), sheet = $("sheet");
function open(html) { sheet.innerHTML = html; ov.classList.add("show"); sheet.scrollTop = 0; }
function close() { ov.classList.remove("show"); sheet.innerHTML = ""; }
ov.addEventListener("click", e => { if (e.target === ov) close(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });

const opts = (arr, sel, extra = "") => extra + arr.map(x => `<option value="${esc(x.id)}"${x.id === sel ? " selected" : ""}>${esc(x.name)}</option>`).join("");

function txForm(type, t) {
  const pockets = P(), members = M();
  if (!pockets.length) { pkForm(); return; }
  t = t || { type, date: today(), pocket: filter || pockets[0].id, payer: "pocket" };
  type = t.type;
  const head = { in: "เงินเข้ากระเป๋า", out: "จ่ายออก", move: "ย้ายเงินระหว่างกระเป๋า" }[type];
  let f = `<h2>${t.id ? "แก้ไข: " : ""}${head}</h2><form id="txf" novalidate>
  <label for="fAmt">จำนวนเงิน (บาท)</label><input id="fAmt" class="big num" inputmode="decimal" value="${esc(t.amount ?? "")}" placeholder="0" autocomplete="off">`;
  if (type === "in") f += `<label for="fMem">ใครโอนมา</label><select id="fMem">${opts(members, t.member, '<option value="">— เลือก —</option>')}</select>
    <label for="fPk">เข้ากระเป๋า</label><select id="fPk">${opts(pockets, t.pocket)}</select>`;
  if (type === "out") f += `<label for="fNote">จ่ายค่าอะไร</label><input id="fNote" value="${esc(t.note || "")}" placeholder="เช่น มัดจำรถตู้" maxlength="60">
    <label for="fPay">จ่ายจาก</label><select id="fPay"><option value="pocket">เงินในกระเป๋า</option>${members.map(m => `<option value="${esc(m.id)}"${t.payer === m.id ? " selected" : ""}>${esc(m.name)} สำรองจ่ายเอง</option>`).join("")}</select>
    <label for="fPk">กระเป๋า</label><select id="fPk">${opts(pockets, t.pocket)}</select>
    <label style="display:flex;align-items:center;gap:10px;color:var(--ink);font-size:16px;margin-top:12px"><input type="checkbox" id="fDep" style="width:22px;height:22px;min-height:0"${t.deposit ? " checked" : ""}> เป็นเงินมัดจำ</label>`;
  if (type === "move") f += `<div class="row2"><div><label for="fPk">จากกระเป๋า</label><select id="fPk">${opts(pockets, t.pocket)}</select></div><div><label for="fTo">ไปกระเป๋า</label><select id="fTo">${opts(pockets, t.toPocket || (pockets[1] || pockets[0]).id)}</select></div></div>`;
  if (type !== "out") f += `<label for="fNote">โน้ต (ไม่ใส่ก็ได้)</label><input id="fNote" value="${esc(t.note || "")}" maxlength="60">`;
  f += `<label for="fDate">วันที่</label><input id="fDate" type="date" value="${esc(t.date || today())}">
  <div class="err" id="fErr"></div>
  <div class="btns">${t.id ? '<button type="button" class="del" id="fDel">ลบ</button>' : ""}<button type="button" class="ghost" id="fCancel">ยกเลิก</button><button class="btn">บันทึก</button></div></form>`;
  open(f);
  if (type === "out") { const sync = () => { $("fPk").disabled = $("fPay").value !== "pocket"; }; $("fPay").value = t.payer || "pocket"; $("fPay").onchange = sync; sync(); }
  $("fCancel").onclick = close;
  if (t.id) $("fDel").onclick = () => {
    if ($("fDel").dataset.sure) { del("txns", t.id); close(); }
    else { $("fDel").dataset.sure = 1; $("fDel").textContent = "กดอีกครั้งเพื่อลบ"; }
  };
  $("txf").onsubmit = e => {
    e.preventDefault();
    const amt = parseFloat($("fAmt").value.replace(/,/g, ""));
    if (!(amt > 0) || !isFinite(amt)) { $("fErr").textContent = "ใส่จำนวนเงินก่อนนะ"; return; }
    const d = { id: t.id || uid(), tripId: t.tripId || tid(), type, amount: amt, date: $("fDate").value || today(), note: $("fNote").value.trim(), pocket: $("fPk").value, created: t.created || Date.now() };
    if (type === "in") { d.member = $("fMem").value; if (!d.member && members.length) { $("fErr").textContent = "เลือกว่าใครโอนมา"; return; } }
    if (type === "out") { d.payer = $("fPay").value; d.deposit = $("fDep").checked; if (!d.note) { $("fErr").textContent = "ใส่ว่าจ่ายค่าอะไร"; return; } }
    if (type === "move") { d.toPocket = $("fTo").value; if (d.toPocket === d.pocket) { $("fErr").textContent = "เลือกกระเป๋าคนละใบ"; return; } }
    try { put("txns", d); close(); } catch (err) { $("fErr").textContent = "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง"; }
  };
}

function pkForm(p) {
  p = p || { name: "", color: COLORS[P().length % COLORS.length] };
  open(`<h2>${p.id ? "ตั้งค่ากระเป๋า" : "กระเป๋าใหม่"}</h2><form id="pkf" novalidate><label for="pName">ชื่อกระเป๋า</label><input id="pName" value="${esc(p.name)}" placeholder="เช่น ค่ารถ, ที่พัก, ค่ากิน" maxlength="24">
  <label>สี</label><div class="colors" id="pCol">${COLORS.map(c => `<button type="button" data-c="${c}" style="background:${c}" class="${c === p.color ? "on" : ""}" aria-label="สี"></button>`).join("")}</div>
  <div class="err" id="pErr"></div>
  <div class="btns">${p.id ? '<button type="button" class="del" id="pDel">ลบ</button>' : ""}<button type="button" class="ghost" id="pCancel">ยกเลิก</button><button class="btn">บันทึก</button></div></form>`);
  let col = p.color;
  $("pCol").onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; col = b.dataset.c; $("pCol").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); };
  $("pCancel").onclick = close;
  if (p.id) $("pDel").onclick = () => {
    if (S.txns.some(t => t.pocket === p.id || t.toPocket === p.id)) { $("pErr").textContent = "กระเป๋านี้มีรายการอยู่ ลบรายการหรือย้ายเงินออกก่อน"; return; }
    if (filter === p.id) filter = null;
    del("pockets", p.id); close();
  };
  $("pkf").onsubmit = e => {
    e.preventDefault();
    const name = $("pName").value.trim();
    if (!name) { $("pErr").textContent = "ใส่ชื่อกระเป๋าก่อนนะ"; return; }
    put("pockets", { id: p.id || uid(), tripId: p.tripId || tid(), name, color: col, order: p.order ?? Date.now() }); close();
  };
}

function memForm(m) {
  open(`<h2>แก้ชื่อ</h2><form id="mf" novalidate><label for="mName">ชื่อ</label><input id="mName" value="${esc(m.name)}" maxlength="30"><div class="err" id="mErr"></div>
  <div class="btns"><button type="button" class="del" id="mDel">ลบ</button><button type="button" class="ghost" id="mCancel">ยกเลิก</button><button class="btn">บันทึก</button></div></form>`);
  $("mCancel").onclick = close;
  $("mDel").onclick = () => {
    if (S.txns.some(t => t.member === m.id || t.payer === m.id)) { $("mErr").textContent = "คนนี้มีรายการอยู่ แก้หรือลบรายการก่อน"; return; }
    del("members", m.id); close();
  };
  $("mf").onsubmit = e => {
    e.preventDefault();
    const name = $("mName").value.trim();
    if (!name) { $("mErr").textContent = "ใส่ชื่อก่อนนะ"; return; }
    put("members", { ...m, name }); close();
  };
}

/* ---------------- ทริป ---------------- */

function tripList() {
  const cur = tid();
  const trips = [...S.trips].sort((a, b) => (a.created || 0) - (b.created || 0));
  open(`<h2>ทริปทั้งหมด</h2><p class="hint">แต่ละทริปแยกกระเป๋า รายชื่อคน และรายการเงินออกจากกัน</p>
  <div class="trips">${trips.map(t => `<button type="button" class="tr${t.id === cur ? " on" : ""}" data-trip="${esc(t.id)}"><span class="tn">${t.id === cur ? "✓  " : ""}${esc(t.name)}</span><span class="ed" data-edit-trip="${esc(t.id)}">แก้</span></button>`).join("")}</div>
  <button type="button" class="btn" id="newTrip" style="width:100%;margin-top:8px">＋ ทริปใหม่</button>`);
  $("newTrip").onclick = () => tripForm();
  sheet.querySelector(".trips").onclick = e => {
    const ed = e.target.closest("[data-edit-trip]");
    if (ed) { tripForm(byId(S.trips, ed.dataset.editTrip)); return; }
    const b = e.target.closest("[data-trip]");
    if (b) switchTrip(b.dataset.trip);
  };
}

function switchTrip(id) {
  S.current = id; filter = null; save(); showTab("hist"); render(); close();
  window.scrollTo(0, 0);
}

function tripForm(t) {
  open(`<h2>${t ? "แก้ไขทริป" : "ทริปใหม่"}</h2><form id="tf" novalidate><label for="tName">ชื่อทริป</label><input id="tName" value="${esc(t?.name || "")}" placeholder="เช่น เชียงใหม่ ม.ค. 70" maxlength="40">
  ${t ? "" : `<p class="hint" style="margin-top:8px">ทริปใหม่จะมีกระเป๋า "ค่ารถ" และ "กองกลาง / ที่พัก" ให้เริ่มต้น</p>`}
  <div class="err" id="tErr"></div>
  <div class="btns">${t ? '<button type="button" class="del" id="tDel">ลบทริป</button>' : ""}<button type="button" class="ghost" id="tCancel">ยกเลิก</button><button class="btn">บันทึก</button></div></form>`);
  $("tCancel").onclick = () => t ? tripList() : close();
  if (t) $("tDel").onclick = () => {
    if (S.trips.length <= 1) { $("tErr").textContent = "ต้องมีอย่างน้อย 1 ทริป สร้างทริปใหม่ก่อนแล้วค่อยลบทริปนี้"; return; }
    if (!$("tDel").dataset.sure) {
      $("tDel").dataset.sure = 1; $("tDel").textContent = "กดอีกครั้งเพื่อลบ";
      $("tErr").textContent = "ลบทริปนี้แล้ว กระเป๋า รายชื่อ และรายการทั้งหมดในทริปจะหายไปด้วย";
      return;
    }
    S.txns = S.txns.filter(x => x.tripId !== t.id);
    S.members = S.members.filter(x => x.tripId !== t.id);
    S.pockets = S.pockets.filter(x => x.tripId !== t.id);
    S.trips = S.trips.filter(x => x.id !== t.id);
    if (S.current === t.id) { S.current = null; filter = null; }
    save(); render(); tripList();
  };
  $("tf").onsubmit = e => {
    e.preventDefault();
    const name = $("tName").value.trim();
    if (!name) { $("tErr").textContent = "ใส่ชื่อทริปก่อนนะ"; return; }
    if (t) { t.name = name; save(); render(); tripList(); }
    else {
      const nt = { id: uid(), name, created: Date.now() };
      S.trips.push(nt); S.pockets.push(...defaultPockets(nt.id));
      switchTrip(nt.id);
    }
  };
}

/* ---------------- สำรองและนำเข้า ---------------- */

let toastTimer;
function toast(msg) {
  const el = $("toast"); el.textContent = msg; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
}

function backupJson() {
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
  return JSON.stringify({
    app: "trip-wallet", version: 2, exported: Date.now(),
    trips: S.trips.map(t => pick(t, ["id", "name", "created"])),
    pockets: S.pockets.map(p => pick(p, ["id", "name", "color", "order", "tripId"])),
    members: S.members.map(m => pick(m, ["id", "name", "created", "tripId"])),
    txns: S.txns.map(t => {
      const o = pick(t, ["id", "type", "amount", "date", "note", "pocket", "created", "tripId", "toPocket"]);
      if (t.member) o.member = t.member;
      if (t.type === "out") { o.payer = t.payer || "pocket"; o.deposit = !!t.deposit; }
      return o;
    }),
  }, null, 2);
}

async function exportBackup() {
  const name = `trip-wallet-${today()}.json`;
  const blob = new Blob([backupJson()], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  // บน iPhone ใช้เมนูแชร์ เพื่อบันทึกลงแอปไฟล์หรือส่งต่อได้
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); toast(`สำรองข้อมูลเรียบร้อย (${S.trips.length} ทริป)`); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`สำรองข้อมูลเรียบร้อย (${S.trips.length} ทริป)`);
}

/** อ่านไฟล์สำรอง (แบบเดียวกับแอป Android) */
function parseBackup(text) {
  const root = JSON.parse(text);
  const arr = k => Array.isArray(root[k]) ? root[k].filter(o => o && typeof o === "object" && o.id) : [];
  const fullBackup = arr("trips").length > 0;
  let trips = arr("trips").map((o, i) => ({ id: String(o.id), name: String(o.name || "ทริป"), created: +o.created || i }));
  if (!trips.length) trips = [{ id: uid(), name: IMPORTED_TRIP, created: Date.now() }];
  const ids = new Set(trips.map(t => t.id));
  const tripOf = o => ids.has(o.tripId) ? o.tripId : trips[0].id;
  const str = v => (v === undefined || v === null || v === "") ? undefined : String(v);
  const pockets = arr("pockets").map((o, i) => ({ id: String(o.id), name: String(o.name || "กระเป๋า"), color: String(o.color || COLORS[0]), order: +o.order || i, tripId: tripOf(o) }));
  const members = arr("members").map((o, i) => ({ id: String(o.id), name: String(o.name || "?"), created: +o.created || i, tripId: tripOf(o) }));
  const txns = arr("txns").filter(o => ["in", "out", "move"].includes(o.type) && +o.amount > 0).map((o, i) => {
    const t = { id: String(o.id), type: o.type, amount: +o.amount, date: String(o.date || ""), note: String(o.note || ""), pocket: String(o.pocket || ""), created: +o.created || i, tripId: tripOf(o) };
    if (str(o.member)) t.member = str(o.member);
    if (o.type === "out") { t.payer = str(o.payer) || "pocket"; t.deposit = !!o.deposit; }
    if (str(o.toPocket)) t.toPocket = str(o.toPocket);
    return t;
  });
  return { trips, pockets, members, txns, fullBackup };
}

function importBackup(text) {
  let s;
  try { s = parseBackup(text); } catch (e) { toast("ไฟล์นี้ใช้ไม่ได้ เลือกไฟล์สำรองของแอปนี้"); return; }
  const appEmpty = !S.txns.length && !S.members.length;
  if (s.fullBackup || appEmpty) {
    S = { trips: s.trips, pockets: s.pockets, members: s.members, txns: s.txns, current: s.trips[0].id };
  } else {
    // ไฟล์แบบเก่า (ทริปเดียว): เพิ่มเป็นทริปใหม่ ไม่ลบของเดิม
    const merge = (col, list) => { const keep = new Set(list.map(x => x.id)); S[col] = S[col].filter(x => !keep.has(x.id)).concat(list); };
    merge("trips", s.trips); merge("pockets", s.pockets); merge("members", s.members); merge("txns", s.txns);
    S.current = s.trips[0].id;
  }
  filter = null; save(); showTab("hist"); render();
  toast(`นำเข้าแล้ว: ${s.trips.length} ทริป · ${s.pockets.length} กระเป๋า · ${s.members.length} คน · ${s.txns.length} รายการ`);
}

function confirmImport() {
  open(`<h2>นำเข้าข้อมูล</h2><p>ไฟล์สำรองทั้งแอปจะแทนที่ข้อมูลทั้งหมดในเครื่องนี้ ถ้ายังไม่ได้สำรองไว้ ให้สำรองก่อน</p>
  <p class="hint">ไฟล์จากแอปเวอร์ชันแรก (ทริปเดียว) จะถูกเพิ่มเป็นทริปใหม่ชื่อ "${IMPORTED_TRIP}"</p>
  <div class="btns"><button type="button" class="ghost" id="iCancel">ยกเลิก</button><button type="button" class="btn" id="iPick">เลือกไฟล์</button></div>`);
  $("iCancel").onclick = close;
  $("iPick").onclick = () => { close(); $("importFile").value = ""; $("importFile").click(); };
}

$("importFile").onchange = async e => {
  const f = e.target.files && e.target.files[0];
  if (f) importBackup(await f.text());
};

/* ---------------- เหตุการณ์ ---------------- */

const drop = $("drop");
$("menuBtn").onclick = e => { e.stopPropagation(); drop.classList.toggle("show"); };
drop.onclick = e => {
  e.stopPropagation();
  const b = e.target.closest("[data-menu]"); if (!b) return;
  drop.classList.remove("show");
  if (b.dataset.menu === "export") exportBackup(); else confirmImport();
};
document.addEventListener("click", () => drop.classList.remove("show"));
$("tripBtn").onclick = tripList;

document.addEventListener("click", e => {
  if (ov.contains(e.target)) return;
  const g = e.target.closest("[data-edit-pk]"); if (g) { e.stopPropagation(); pkForm(byId(S.pockets, g.dataset.editPk)); return; }
  const pk = e.target.closest("[data-pk]"); if (pk) { filter = filter === pk.dataset.pk ? null : pk.dataset.pk; showTab("hist"); render(); return; }
  if (e.target.closest("#addPk")) { pkForm(); return; }
  const n = e.target.closest("[data-new]"); if (n) { txForm(n.dataset.new); return; }
  const tx = e.target.closest("[data-tx]"); if (tx) { const t = byId(S.txns, tx.dataset.tx); t && txForm(t.type, t); return; }
  const em = e.target.closest("[data-edit-m]"); if (em) { memForm(byId(S.members, em.dataset.editM)); return; }
  const tb = e.target.closest("[data-tab]"); if (tb) showTab(tb.dataset.tab);
});
$("fClear").onclick = () => { filter = null; render(); };
function showTab(k) {
  document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === k));
  $("hist").style.display = k === "hist" ? "block" : "none";
  $("sum").style.display = k === "sum" ? "block" : "none";
}
$("addMem").onsubmit = e => {
  e.preventDefault();
  const name = $("memName").value.trim(); if (!name) return;
  $("memName").value = "";
  put("members", { id: uid(), tripId: tid(), name, created: Date.now() });
};

// ขอให้เบราว์เซอร์เก็บข้อมูลถาวร ไม่ลบเองเมื่อพื้นที่เหลือน้อย
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

load();
render();

// สำหรับทดสอบ
window.__tw = { balance, parseBackup, backupJson, state: () => S };
})();
