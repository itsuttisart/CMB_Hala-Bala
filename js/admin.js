/** admin.js — หน้าแอดมิน: ผู้ใช้/สิทธิ์, ข้อมูล, หมวดหมู่, ตั้งค่า, Log (ตรวจสิทธิ์ที่ฝั่งฐานข้อมูลทุกครั้ง) */
import { supabase } from "./supabase-client.js";
import { TABLES, DEFAULT_CATEGORIES as DC } from "./config.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const G = "#15803d", SW = { confirmButtonColor: G, cancelButtonColor: "#94a3b8", heightAuto: false, customClass: { popup: "rounded-3xl" } };
const toast = (t, icon = "success") => Swal.fire({ toast: true, position: "top", icon, title: t, showConfirmButton: false, timer: 2200 });
const fail = e => Swal.fire({ ...SW, icon: "error", title: "ไม่สำเร็จ", text: e.message || String(e) });
const ask = async (title, text, ok = "ยืนยัน") => (await Swal.fire({ ...SW, icon: "warning", title, text, showCancelButton: true, confirmButtonText: ok, cancelButtonText: "ยกเลิก", reverseButtons: true })).isConfirmed;

let PIN = "";   // เก็บในหน่วยความจำเท่านั้น (รีเฟรชหน้า = ต้องล็อกอินใหม่)
async function rpc(fn, a = {}) {
  const { data, error } = await supabase.rpc(fn, { p_admin_pin: PIN, ...a });
  if (error) throw new Error(error.message);
  if (data && data.success === false) throw new Error(data.message);
  return data;
}

const MENUS = { board: "กระดานภารกิจ", report: "แจ้งภารกิจ", accept: "รับภารกิจ", cooking: "คิวทำกับข้าว", finance: "บัญชี", summary: "สรุปผล", directory: "รายชื่อเครือข่าย" };
const ROLES = ["ทีมกู้ภัย Harimau Rescue", "เครือข่ายเยาวชนฮาลา-บาลา", "อาสาสมัครหมู่บ้าน / ครัวกลาง", "ศูนย์ประสานงานส่วนกลาง"];
const DATA = { BOARD: "รหัสงาน", MISSIONS: "รหัสภารกิจ", COOKING: "รหัสคิว", FINANCE: "รหัสรายการ", SUMMARY: "รหัสสรุป", DIRECTORY: "รหัสรายชื่อ" };
const TABS = { users: "👥 ผู้ใช้", broadcast: "🚨 ด่วน", data: "🗂️ ข้อมูล", cats: "🏷️ หมวดหมู่", settings: "⚙️ ตั้งค่า", logs: "📜 Log" };
const IN = "w-full px-3 py-2 rounded-xl border border-slate-200 text-sm";
const card = "bg-white rounded-2xl p-3.5 border border-emerald-100 shadow-sm";
const ST = { active: ["ใช้งาน", "bg-emerald-100 text-emerald-700"], pending: ["รออนุมัติ", "bg-amber-100 text-amber-700"], suspended: ["ระงับ", "bg-rose-100 text-rose-700"] };
let tab = "users", dataTable = "BOARD";

// ---------- Login ----------
$("admForm").onsubmit = async e => {
  e.preventDefault();
  const ph = $("admPhone").value.trim();
  PIN = ph ? ph + "|" + $("admPin").value : $("admPin").value;
  try { await rpc("admin_list_members"); $("admLogin").classList.add("hidden"); $("admApp").classList.remove("hidden"); $("admPin").value = ""; go("users"); }
  catch (err) { PIN = ""; fail(err); }
};
$("admOut").onclick = () => { PIN = ""; sessionStorage.removeItem("cmb_adm"); location.reload(); };

const pre = sessionStorage.getItem("cmb_adm");   // ส่งต่อจากการล็อกอินแอดมินที่หน้าแอป
if (pre) { PIN = pre; rpc("admin_list_members").then(() => { $("admLogin").classList.add("hidden"); $("admApp").classList.remove("hidden"); go("users"); }).catch(() => { PIN = ""; sessionStorage.removeItem("cmb_adm"); }); }

function go(t) {
  tab = t;
  $("admTabs").innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-tab="${k}" class="flex-1 py-2 rounded-lg ${k === t ? "bg-emerald-700 text-white" : "text-emerald-800"}">${v}</button>`).join("");
  ({ users: viewUsers, broadcast: viewBroadcast, data: viewData, cats: viewCats, settings: viewSettings, logs: viewLogs })[t]().catch(fail);
}

// ---------- Users ----------
let MEMBERS = [];
async function viewUsers() {
  MEMBERS = (await rpc("admin_list_members")).members.sort((a, b) => (b.status === "pending") - (a.status === "pending"));
  const pend = MEMBERS.filter(m => m.status === "pending").length;
  $("admBody").innerHTML = `<div class="space-y-3"><button data-a="uadd" class="w-full py-3 rounded-xl brand-gradient text-white font-semibold">＋ เพิ่มผู้ใช้</button>
  <p class="text-xs text-slate-500">ทั้งหมด ${MEMBERS.length} คน${pend ? ` • <b class="text-amber-600">รออนุมัติ ${pend} คน</b>` : ""}</p>${MEMBERS.map(m => `<div class="${card}"><div class="flex justify-between gap-2"><div class="text-sm"><b>${esc(m.name)}</b><br><span class="text-xs text-slate-500">${esc(m.phone)} • ${esc(m.role)}</span></div>
  <div class="text-right text-[10px] space-y-1"><span class="px-2 py-0.5 rounded-full ${(ST[m.status] || ST.active)[1]}">${(ST[m.status] || ST.active)[0]}</span><br><span class="px-2 py-0.5 rounded-full bg-slate-100">${{ viewer: "ดูอย่างเดียว", admin: "ผู้ดูแล" }[m.level] || "สมาชิก"}</span></div></div>
  <p class="text-[11px] text-slate-500 mt-1">เมนู: ${m.menus ? m.menus.split(",").map(k => MENUS[k] || k).join(", ") : "ทุกเมนู"}</p>
  <p class="text-[11px] text-slate-500">🔑 ${m.has_pin ? "ตั้ง PIN แล้ว" : "<b class='text-rose-600'>ยังไม่ได้ตั้ง PIN</b>"}${m.pin_updated_at ? ` • เปลี่ยนล่าสุด ${esc(m.pin_updated_at)}` : ""}</p>
  <div class="flex gap-2 mt-2 text-xs font-semibold">${m.status === "pending" ? `<button data-a="uok" data-id="${esc(m.id)}" class="bg-emerald-600 text-white px-3 py-1.5 rounded-lg">✔ อนุมัติ</button><button data-a="urej" data-id="${esc(m.id)}" class="bg-amber-100 text-amber-800 px-3 py-1.5 rounded-lg">✖ ปฏิเสธ</button>` : ""}<button data-a="upin" data-id="${esc(m.id)}" class="bg-amber-100 text-amber-800 px-3 py-1.5 rounded-lg">🔑 รีเซ็ต PIN</button><button data-a="uedit" data-id="${esc(m.id)}" class="bg-slate-100 px-3 py-1.5 rounded-lg">แก้ไข</button><button data-a="udel" data-id="${esc(m.id)}" class="bg-rose-50 text-rose-600 px-3 py-1.5 rounded-lg">ลบ</button></div></div>`).join("")}</div>`;
}
async function userForm(u = {}) {
  const menus = (u.menus || "").split(",").filter(Boolean);
  const { value: v } = await Swal.fire({ ...SW, title: u.id ? "แก้ไขผู้ใช้" : "เพิ่มผู้ใช้", showCancelButton: true, confirmButtonText: "บันทึก", cancelButtonText: "ยกเลิก", width: 420,
    html: `<div class="text-left space-y-2 text-sm"><input id="u_name" class="${IN}" placeholder="ชื่อ-นามสกุล" value="${esc(u.name)}"><input id="u_phone" class="${IN}" placeholder="เบอร์โทร" value="${esc(u.phone)}">
    <select id="u_role" class="${IN}">${ROLES.map(r => `<option ${r === u.role ? "selected" : ""}>${r}</option>`).join("")}</select>
    <select id="u_level" class="${IN}"><option value="member" ${u.level !== "viewer" && u.level !== "admin" ? "selected" : ""}>สมาชิก (เพิ่ม/แก้ไข/ลบได้)</option><option value="viewer" ${u.level === "viewer" ? "selected" : ""}>ดูอย่างเดียว</option><option value="admin" ${u.level === "admin" ? "selected" : ""}>ผู้ดูแลระบบ (เข้าหน้าแอดมินได้)</option></select>
    <select id="u_status" class="${IN}"><option value="active" ${!u.status || u.status === "active" ? "selected" : ""}>ใช้งานได้</option><option value="pending" ${u.status === "pending" ? "selected" : ""}>รออนุมัติ</option><option value="suspended" ${u.status === "suspended" ? "selected" : ""}>ระงับบัญชี</option></select>
    <input id="u_pin" type="password" inputmode="numeric" maxlength="6" class="${IN}" placeholder="${u.id ? "PIN ใหม่ (เว้นว่าง = ไม่เปลี่ยน)" : "PIN 4-6 หลัก"}" autocomplete="new-password">
    <p class="text-xs font-semibold pt-1">เมนูที่เข้าได้ (ไม่เลือก = ทุกเมนู)</p><div class="grid grid-cols-2 gap-1">${Object.entries(MENUS).map(([k, l]) => `<label class="flex items-center gap-1.5"><input type="checkbox" class="u_menu" value="${k}" ${menus.includes(k) ? "checked" : ""}>${l}</label>`).join("")}</div></div>`,
    preConfirm: () => ({ p_id: u.id || "", p_name: $("u_name").value, p_phone: $("u_phone").value, p_role: $("u_role").value, p_level: $("u_level").value, p_status: $("u_status").value,
      p_pin: $("u_pin").value, p_menus: [...document.querySelectorAll(".u_menu:checked")].map(x => x.value).join(",") }) });
  if (!v) return;
  await rpc("admin_save_user", v); toast("บันทึกแล้ว"); viewUsers();
}

// ---------- Data ----------
async function viewData() {
  const { data, error } = await supabase.from(TABLES[dataTable]).select("*").order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  const idc = DATA[dataTable];
  $("admBody").innerHTML = `<div class="space-y-3"><select id="dtSel" class="${IN} bg-white">${Object.keys(DATA).map(k => `<option value="${k}" ${k === dataTable ? "selected" : ""}>${TABLES[k]}</option>`).join("")}</select>
  <p class="text-xs text-slate-500">${data.length} แถวล่าสุด (เพิ่ม/แก้ไขทำที่หน้าแอป)</p>${data.map(r => `<div class="${card} text-xs"><div class="space-y-0.5">${Object.entries(r).filter(([k, v]) => k !== "created_at" && v !== null && v !== "").slice(0, 6)
    .map(([k, v]) => `<p><span class="text-slate-400">${esc(k)}:</span> ${esc(String(v).slice(0, 80))}</p>`).join("")}</div>
  <button data-a="ddel" data-id="${esc(r[idc])}" class="mt-2 bg-rose-50 text-rose-600 px-3 py-1.5 rounded-lg font-semibold">ลบแถวนี้</button></div>`).join("")}</div>`;
  $("dtSel").onchange = e => { dataTable = e.target.value; viewData().catch(fail); };
}

// ---------- Settings ----------
async function viewSettings() {
  const s = (await rpc("admin_get_settings")).settings;
  $("admBody").innerHTML = `<div class="${card} space-y-3"><div><label class="text-xs font-semibold">รับสมัครสมาชิกใหม่</label><select id="s_reg" class="${IN} bg-white mt-1"><option value="true" ${s.registration_open !== "false" ? "selected" : ""}>เปิด</option><option value="false" ${s.registration_open === "false" ? "selected" : ""}>ปิด</option></select></div>
  <div><label class="text-xs font-semibold">ประกาศบนหน้าแอป (เว้นว่าง = ไม่แสดง)</label><textarea id="s_ann" rows="3" class="${IN} mt-1">${esc(s.announcement)}</textarea></div>
  <button data-a="ssave" class="w-full py-2.5 rounded-xl brand-gradient text-white font-semibold text-sm">บันทึกการตั้งค่า</button>
  <button data-a="spin" class="w-full py-2.5 rounded-xl bg-amber-100 text-amber-800 font-semibold text-sm">เปลี่ยนรหัสผ่านแอดมิน</button></div>`;
}

// ---------- Categories ----------
// ค่า def ดึงจาก config.js (DEFAULT_CATEGORIES) ซึ่งเป็นชุดเดียวกับที่ฟอร์มในแอปใช้ จึงไม่ต้องแก้ให้ตรงกันเอง
const CATS = {
  cat_finance_income:  { label: "💰 หมวดรายรับ",          def: DC.cat_finance_income },
  cat_finance_expense: { label: "💸 หมวดรายจ่าย",         def: DC.cat_finance_expense },
  cat_directory:       { label: "📇 หมวดรายชื่อเครือข่าย", def: DC.cat_directory },
};
let CATDATA = {};

async function loadCats() {
  const s = (await rpc("admin_get_settings")).settings;
  CATDATA = {};
  for (const [k, c] of Object.entries(CATS)) {
    try { const v = JSON.parse(s[k]); CATDATA[k] = Array.isArray(v) ? v : [...c.def]; }
    catch { CATDATA[k] = [...c.def]; }
  }
}
// บันทึกลงฐานข้อมูลก่อน แล้วค่อยอัปเดตในหน้าจอ (ถ้าบันทึกไม่สำเร็จ รายการจะไม่ค้างอยู่ในหน้าจอ)
async function saveCat(k, list) {
  await rpc("admin_set_setting", { p_key: k, p_value: JSON.stringify(list) });
  CATDATA[k] = list;
}

async function viewCats() {
  await loadCats();
  $("admBody").innerHTML = `<div class="space-y-3">${Object.entries(CATS).map(([k, c]) => `
    <div class="${card}">
      <p class="font-semibold text-sm mb-2">${c.label}</p>
      <div class="space-y-1.5">${CATDATA[k].map((name, i) => `
        <div class="flex items-center gap-2 text-sm">
          <span class="flex-1 px-3 py-1.5 bg-slate-50 rounded-lg">${esc(name)}</span>
          <button data-a="cedit" data-k="${k}" data-i="${i}" class="bg-slate-100 px-2.5 py-1.5 rounded-lg text-xs">แก้ไข</button>
          <button data-a="cdel" data-k="${k}" data-i="${i}" class="bg-rose-50 text-rose-600 px-2.5 py-1.5 rounded-lg text-xs">ลบ</button>
        </div>`).join("") || "<p class='text-xs text-slate-400'>ยังไม่มีหมวดหมู่</p>"}
      </div>
      <button data-a="cadd" data-k="${k}" class="mt-2 w-full py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold">＋ เพิ่มหมวดหมู่</button>
    </div>`).join("")}</div>`;
}

async function catPrompt(title, value = "") {
  const { value: v } = await Swal.fire({ ...SW, title, input: "text", inputValue: value, inputPlaceholder: "ชื่อหมวดหมู่",
    showCancelButton: true, confirmButtonText: "บันทึก", cancelButtonText: "ยกเลิก",
    inputValidator: x => !x.trim() ? "กรุณากรอกชื่อ" : null });
  return v ? v.trim() : null;
}

// ---------- Logs ----------
async function viewLogs() {
  const L = (await rpc("admin_list_logs", { p_limit: 200 })).logs;
  $("admBody").innerHTML = `<div class="space-y-2">${L.length ? `<button data-a="lclear" class="w-full py-2.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold">🗑️ ล้าง Log ทดสอบทั้งหมด</button>` : ""}${L.map(x => `<div class="${card} text-xs"><b>${esc(x.u)}</b> • ${esc(x.m)} • ${esc(x.a)}<br><span class="text-slate-500">${esc(x.d)}</span><br><span class="text-slate-400">${esc(x.t)}</span></div>`).join("") || "<p class='text-center text-slate-400'>ไม่มี Log</p>"}</div>`;
}

// ---------- Broadcast ----------
async function viewBroadcast() {
  const list = (await rpc("admin_list_broadcasts")).list || [];
  const lvlBadge = { urgent: ["ด่วนมาก", "bg-rose-100 text-rose-700"], warning: ["เฝ้าระวัง", "bg-amber-100 text-amber-700"], info: ["ประกาศ", "bg-emerald-100 text-emerald-700"] };
  $("admBody").innerHTML = `<div class="space-y-3"><div class="${card} space-y-2">
    <select id="b_level" class="${IN} bg-white"><option value="urgent">🚨 เร่งด่วน</option><option value="warning">⚠️ เฝ้าระวัง</option><option value="info">📢 ประกาศ</option></select>
    <input id="b_title" class="${IN}" placeholder="หัวข้อ"><textarea id="b_msg" rows="3" class="${IN}" placeholder="ข้อความแจ้งเตือน"></textarea>
    <input id="b_sender" class="${IN}" placeholder="ผู้ส่ง (เว้นว่าง = ศูนย์ประสานงาน)">
    <button data-a="bsend" class="w-full py-2.5 rounded-xl bg-rose-600 text-white font-semibold text-sm">ส่ง Broadcast</button></div>
  <div class="space-y-2">
  ${list.map(b => {
      const st = lvlBadge[b.level] || lvlBadge.urgent;
      return `<div class="${card} text-xs space-y-1">
        <div class="flex justify-between items-center gap-2"><b class="text-sm">${esc(b.title)}</b><span class="px-2 py-0.5 rounded-full font-semibold ${st[1]}">${st[0]}</span></div>
        <p class="text-slate-600 whitespace-pre-line">${esc(b.message)}</p>
        <div class="flex items-center justify-between pt-1">
          <p class="text-slate-400">${esc(b.sender)} • ${new Date(b.created_at).toLocaleString("th-TH")}</p>
          <button data-a="bdel" data-id="${esc(b.id)}" class="bg-rose-50 text-rose-600 px-2.5 py-1 rounded-lg font-semibold">ลบ</button>
        </div>
      </div>`;
    }).join("") || "<p class='text-center text-xs text-slate-400'>ยังไม่มีประวัติ Broadcast</p>"}</div></div>`;
}

// ---------- Events ----------
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-tab],[data-a]");
  if (!t) return;
  try {
    if (t.dataset.tab) return go(t.dataset.tab);
    const { a, id, k, i } = t.dataset;
    if (a === "uadd") await userForm();
    else if (a === "uedit") await userForm(MEMBERS.find(m => m.id === id));
    else if (a === "upin") {
      const m = MEMBERS.find(x => x.id === id);
      if (await ask("รีเซ็ต PIN ของ " + (m?.name || "") + "?", "ระบบจะสุ่ม PIN ใหม่ 6 หลักและแสดงให้เห็นครั้งเดียว", "รีเซ็ต")) {
        const np = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
        await rpc("admin_reset_pin", { p_id: id, p_new_pin: np });
        await Swal.fire({ ...SW, icon: "success", title: "PIN ใหม่", html: `<div class="text-3xl font-bold tracking-widest">${np}</div><p class="text-xs text-slate-500 mt-2">แจ้งสมาชิก แล้วให้เปลี่ยนเอง — ปิดหน้านี้แล้วจะดูอีกไม่ได้</p>` });
        viewUsers();
      }
    }
    else if (a === "uok") { await rpc("admin_set_status", { p_id: id, p_status: "active" }); toast("อนุมัติแล้ว"); viewUsers(); }
    else if (a === "urej") { if (await ask("ปฏิเสธคำขอนี้?", "ระบบจะลบบัญชี ผู้สมัครต้องสมัครใหม่", "ปฏิเสธ")) { await rpc("admin_delete_user", { p_id: id }); toast("ปฏิเสธแล้ว"); viewUsers(); } }
    else if (a === "udel") { if (await ask("ลบผู้ใช้นี้?", "ลบแล้วกู้คืนไม่ได้", "ลบ")) { await rpc("admin_delete_user", { p_id: id }); toast("ลบแล้ว"); viewUsers(); } }
    else if (a === "ddel") {
      if (await ask("ลบแถวนี้?", "ลบแล้วกู้คืนไม่ได้", "ลบ")) { await rpc("admin_delete_row", { p_table: dataTable, p_id: id }); toast("ลบแล้ว"); viewData(); }
    }
    else if (a === "bdel") {
      if (await ask("ลบ Broadcast นี้?", "ลบแล้วกู้คืนไม่ได้", "ลบ")) {
        await rpc("admin_delete_broadcast", { p_id: Number(id) });
        toast("ลบ Broadcast แล้ว"); viewBroadcast();
      }
    }
    else if (a === "lclear") {
      if (await ask("ล้าง Log ทั้งหมด?", "ลบประวัติการใช้งานทั้งหมด", "ล้าง Log")) {
        await rpc("admin_clear_logs");
        toast("ล้าง Log แล้ว"); viewLogs();
      }
    }
    else if (a === "ssave") { await rpc("admin_set_setting", { p_key: "registration_open", p_value: $("s_reg").value }); await rpc("admin_set_setting", { p_key: "announcement", p_value: $("s_ann").value.trim() }); toast("บันทึกแล้ว"); }
    else if (a === "spin") {
      const { value } = await Swal.fire({ ...SW, title: "รหัสแอดมินใหม่", input: "password", inputPlaceholder: "อย่างน้อย 8 ตัวอักษร", showCancelButton: true, confirmButtonText: "เปลี่ยน", cancelButtonText: "ยกเลิก" });
      if (value) { await rpc("admin_change_admin_pin", { p_new: value }); if (!PIN.includes("|")) PIN = value; toast("เปลี่ยนรหัสแล้ว"); }
    }
    else if (a === "cadd") {
      const n = await catPrompt("เพิ่มหมวดหมู่");
      if (n) {
        if (CATDATA[k].includes(n)) throw new Error("มีหมวดหมู่นี้อยู่แล้ว");
        await saveCat(k, [...CATDATA[k], n]); toast("เพิ่มแล้ว"); viewCats();
      }
    }
    else if (a === "cedit") {
      const old = CATDATA[k][+i];
      const n = await catPrompt("แก้ไขหมวดหมู่", old);
      if (n && n !== old) {
        if (CATDATA[k].includes(n)) throw new Error("มีหมวดหมู่นี้อยู่แล้ว");
        await saveCat(k, CATDATA[k].map((x, j) => (j === +i ? n : x))); toast("แก้ไขแล้ว"); viewCats();
      }
    }
    else if (a === "cdel") {
      if (await ask("ลบหมวดหมู่นี้?", "รายการเก่าที่ใช้หมวดนี้จะไม่ถูกลบ", "ลบ")) {
        await saveCat(k, CATDATA[k].filter((_, j) => j !== +i)); toast("ลบแล้ว"); viewCats();
      }
    }
    else if (a === "bsend") {
      const p_level = $("b_level").value, p_title = $("b_title").value.trim(), p_message = $("b_msg").value.trim(), p_sender = $("b_sender").value.trim();
      if (!p_title || !p_message) throw new Error("กรุณากรอกหัวข้อและข้อความแจ้งเตือน");
      if (await ask("ส่ง Broadcast เร่งด่วนทันที?", "ข้อความจะเด้งแจ้งเตือนพร้อมเสียงไปยังทุกเครื่องที่เปิดระบบอยู่", "ส่งทันที")) {
        await rpc("admin_send_broadcast", { p_level, p_title, p_message, p_sender });
        toast("ส่ง Broadcast เรียบร้อยแล้ว");
        viewBroadcast();
      }
    }
  } catch (err) { fail(err); }
});
