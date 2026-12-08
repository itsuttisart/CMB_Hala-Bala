/** sections.js — UI ของเมนูทั้ง 7 + แอดมิน (สร้างจาก config ของแต่ละเมนู) */
import * as api from "./api.js";
import { getCurrentUser, getAdminMemberList, adminResetMemberPin } from "./auth.js";
import { showLoader, hideLoader, showToast, alertBox, confirmBox, promptBox } from "./ui.js";
import { compressImage, formatMoney, formatThaiDate, getTodayISO } from "./utils.js";
import { DEFAULT_CATEGORIES } from "./config.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const viewer = () => getCurrentUser()?.level === "viewer";
const nowTime = () => new Date().toTimeString().slice(0, 5);
let ctx = { getData: () => ({}), reload: async () => {} };

// ---------- หมวดหมู่ (แอดมินแก้ได้ที่ admin.html — เก็บใน app_settings) ----------
let CATS = { ...DEFAULT_CATEGORIES };
/** รับค่าจาก get_public_settings: ค่าที่ไม่มี/ไม่ใช่ array ของข้อความ → ใช้ค่าเริ่มต้นแทน */
export function setCategories(settings) {
  const next = { ...DEFAULT_CATEGORIES };
  for (const k of Object.keys(DEFAULT_CATEGORIES)) {
    try {
      const v = typeof settings?.[k] === "string" ? JSON.parse(settings[k]) : settings?.[k];
      const list = Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : [];
      if (list.length) next[k] = list;
    } catch { /* ใช้ค่าเริ่มต้น */ }
  }
  CATS = next;
}

const T = (k, col, label, o = {}) => ({ k, col, label, ...o });
const sel = (k, col, label, options, o = {}) => T(k, col, label, { type: "select", options, ...o });

const SECTIONS = {
  board: {
    list: "board", tableKey: "BOARD", idCol: "รหัสงาน", save: api.saveBoardTask, menu: "กระดานภารกิจ", addText: "เพิ่มงาน",
    fields: [T("date", "วันที่", "วันที่", { type: "date", req: 1, def: getTodayISO }), T("time", "เวลา", "เวลา", { type: "time", def: nowTime }),
      T("title", "หัวข้อภารกิจ", "หัวข้อภารกิจ", { req: 1 }), T("location", "สถานที่", "สถานที่"), T("assignee", "ผู้รับผิดชอบ", "ผู้รับผิดชอบ"),
      sel("status", "สถานะ", "สถานะ", ["รอดำเนินการ", "กำลังดำเนินการ", "เสร็จสิ้น"]), T("note", "หมายเหตุ", "หมายเหตุ", { type: "textarea" })],
    card: r => ({ t: "📌 " + r["หัวข้อภารกิจ"], l: [`${formatThaiDate(r["วันที่"])} ${r["เวลา"] || ""} • ${r["สถานที่"] || "-"}`, "ผู้รับผิดชอบ: " + (r["ผู้รับผิดชอบ"] || "-"), r["หมายเหตุ"]], b: r["สถานะ"] })
  },
  report: {
    list: "missions", tableKey: "MISSIONS", idCol: "รหัสภารกิจ", save: api.saveMission, menu: "แจ้งภารกิจ", addText: "แจ้งเหตุใหม่",
    fields: [sel("flag", "ระดับวง", "ระดับวง", ["🔴 วงแดง", "🟡 วงเหลือง", "🟢 วงเขียว"], { req: 1 }), T("village", "พื้นที่/หมู่บ้าน", "พื้นที่ / หมู่บ้าน", { req: 1 }),
      T("maps", "พิกัดMaps", "ลิงก์พิกัด Google Maps"), T("affected", "จำนวนคน/ครัวเรือน", "จำนวนคน/ครัวเรือน"), T("vulnerable", "กลุ่มเปราะบาง", "กลุ่มเปราะบาง (เด็ก/ผู้สูงอายุ/ผู้ป่วย)"),
      T("contact", "ผู้ติดต่อ/เบอร์โทร", "ผู้ติดต่อ / เบอร์โทร"), T("details", "รายละเอียด", "รายละเอียด", { type: "textarea" })],
    card: r => ({ t: `${r["ระดับวง"] || ""} ${r["พื้นที่/หมู่บ้าน"]}`, l: [`ติดต่อ: ${r["ผู้ติดต่อ/เบอร์โทร"] || "-"} • ${r["จำนวนคน/ครัวเรือน"] || "-"}`, r["กลุ่มเปราะบาง"] && "เปราะบาง: " + r["กลุ่มเปราะบาง"], r["รายละเอียด"]], b: r["สถานะ"], link: r["พิกัดMaps"] })
  },
  cooking: {
    list: "cooking", tableKey: "COOKING", idCol: "รหัสคิว", save: api.saveCookingQueue, menu: "คิวทำกับข้าว", addText: "เพิ่มคิว", existing: ["existingPhoto", "รูปภาพส่งมอบ"],
    fields: [T("kitchenVillage", "หมู่บ้าน/ครัวเรือน", "ครัว (หมู่บ้าน/ครัวเรือน)", { req: 1 }), T("date", "วันที่ส่ง", "วันที่ส่ง", { type: "date", def: getTodayISO }),
      sel("meal", "มื้ออาหาร", "มื้ออาหาร", ["เช้า", "กลางวัน", "เย็น"]), T("boxes", "จำนวนกล่อง", "จำนวนกล่อง", { type: "number", req: 1 }),
      T("targetVillage", "พื้นที่เป้าหมาย", "พื้นที่เป้าหมาย"), T("coordinator", "ผู้ประสานงาน", "ผู้ประสานงาน"),
      sel("status", "สถานะ", "สถานะ", ["กำลังทำ", "รอจัดส่ง", "ส่งมอบแล้ว"]), T("photoFile", "รูปภาพส่งมอบ", "รูปส่งมอบ", { type: "file" })],
    card: r => ({ t: `🍱 ${r["หมู่บ้าน/ครัวเรือน"]} • ${r["จำนวนกล่อง"] || 0} กล่อง`, l: [`${formatThaiDate(r["วันที่ส่ง"])} ${r["มื้ออาหาร"] || ""} → ${r["พื้นที่เป้าหมาย"] || "-"}`, "ผู้ประสานงาน: " + (r["ผู้ประสานงาน"] || "-")], b: r["สถานะ"], img: r["รูปภาพส่งมอบ"] })
  },
  finance: {
    list: "finance", tableKey: "FINANCE", idCol: "รหัสรายการ", save: api.saveFinanceRecord, menu: "บัญชี", addText: "บันทึกรายการ", existing: ["existingSlip", "รูปสลิป"],
    fields: [sel("type", "ประเภท", "ประเภท", ["รายรับ", "รายจ่าย"], { req: 1 }), T("date", "วันที่", "วันที่", { type: "date", def: getTodayISO }),
      sel("category", "หมวดหมู่", "หมวดหมู่", cur => (cur.type === "รายจ่าย" ? CATS.cat_finance_expense : CATS.cat_finance_income)), T("title", "รายการ", "รายการ", { req: 1 }),
      T("amount", "จำนวนเงิน", "จำนวนเงิน (บาท)", { type: "number", req: 1 }), T("photoFile", "รูปสลิป", "รูปสลิป", { type: "file" })],
    card: r => ({ t: `${r["ประเภท"] === "รายรับ" ? "🟢 +" : "🔴 -"}${formatMoney(r["จำนวนเงิน"])} • ${r["รายการ"]}`, l: [`${formatThaiDate(r["วันที่"])} ${r["เวลา"] || ""} • ${r["หมวดหมู่"] || ""}`], img: r["รูปสลิป"] }),
    head: d => { let i = 0, o = 0; d.finance.forEach(f => (f["ประเภท"] === "รายรับ" ? (i += +f["จำนวนเงิน"] || 0) : (o += +f["จำนวนเงิน"] || 0)));
      return `<div class="grid grid-cols-3 gap-2 text-center text-xs"><div class="bg-emerald-50 rounded-xl p-2">รับ<br><b class="text-emerald-700">${formatMoney(i)}</b></div><div class="bg-rose-50 rounded-xl p-2">จ่าย<br><b class="text-rose-600">${formatMoney(o)}</b></div><div class="bg-slate-50 rounded-xl p-2">คงเหลือ<br><b>${formatMoney(i - o)}</b></div></div>`; }
  },
  summary: {
    list: "summary", tableKey: "SUMMARY", idCol: "รหัสสรุป", save: api.saveOperationSummary, menu: "สรุปผล", addText: "บันทึกสรุปวันนี้", noEdit: 1,
    fields: [T("date", "วันที่สรุป", "วันที่", { type: "date", def: getTodayISO }), T("totalCases", "เคสทั้งหมด", "เคสทั้งหมด", { type: "number" }), T("doneCases", "เคสเสร็จสิ้น", "เคสเสร็จสิ้น", { type: "number" }),
      T("activeCases", "กำลังดำเนินการ", "กำลังดำเนินการ", { type: "number" }), T("deliveredBoxes", "ข้าวกล่องส่งมอบ(กล่อง)", "ข้าวกล่องส่งมอบ", { type: "number" }),
      T("totalDonate", "ยอดบริจาคสะสม(บาท)", "ยอดบริจาคสะสม", { type: "number" }), T("totalExpense", "รายจ่ายสะสม(บาท)", "รายจ่ายสะสม", { type: "number" }),
      T("netBalance", "คงเหลือสุทธิ(บาท)", "คงเหลือสุทธิ", { type: "number" }), T("highlight", "หมายเหตุ/ไฮไลต์ภารกิจ", "ไฮไลต์ภารกิจ", { type: "textarea" })],
    prefill: d => { let i = 0, o = 0; d.finance.forEach(f => (f["ประเภท"] === "รายรับ" ? (i += +f["จำนวนเงิน"] || 0) : (o += +f["จำนวนเงิน"] || 0)));
      return { totalCases: d.missions.length, doneCases: d.missions.filter(m => m["สถานะ"] === "เสร็จสิ้น").length, activeCases: d.missions.filter(m => m["สถานะ"] === "กำลังดำเนินการ").length,
        deliveredBoxes: d.cooking.filter(c => c["สถานะ"] === "ส่งมอบแล้ว").reduce((s, c) => s + (+c["จำนวนกล่อง"] || 0), 0), totalDonate: i, totalExpense: o, netBalance: i - o }; },
    card: r => ({ t: "📊 สรุป " + formatThaiDate(r["วันที่สรุป"]), l: [`เคส ${r["เคสทั้งหมด"]} (เสร็จ ${r["เคสเสร็จสิ้น"]} / ทำอยู่ ${r["กำลังดำเนินการ"]}) • ข้าวกล่อง ${r["ข้าวกล่องส่งมอบ(กล่อง)"]}`,
      `บริจาค ${formatMoney(r["ยอดบริจาคสะสม(บาท)"])} • จ่าย ${formatMoney(r["รายจ่ายสะสม(บาท)"])} • เหลือ ${formatMoney(r["คงเหลือสุทธิ(บาท)"])}`, r["หมายเหตุ/ไฮไลต์ภารกิจ"]] })
  },
  directory: {
    list: "directory", tableKey: "DIRECTORY", idCol: "รหัสรายชื่อ", save: api.saveDirectoryItem, menu: "รายชื่อ", addText: "เพิ่มรายชื่อ",
    fields: [sel("category", "หมวดหมู่", "หมวดหมู่", () => CATS.cat_directory, { req: 1 }), T("name", "ชื่อ-สกุล/ชื่อหมู่บ้าน", "ชื่อ-สกุล / ชื่อหมู่บ้าน", { req: 1 }),
      T("phone", "เบอร์โทร", "เบอร์โทร", { type: "tel" }), T("area", "พื้นที่/ตำบล", "พื้นที่ / ตำบล"), T("note", "ศักยภาพ/หมายเหตุ", "ศักยภาพ / หมายเหตุ", { type: "textarea" })],
    card: r => ({ t: `📋 ${r["ชื่อ-สกุล/ชื่อหมู่บ้าน"]}`, l: [`${r["หมวดหมู่"] || ""} • ${r["พื้นที่/ตำบล"] || "-"}`, r["เบอร์โทร"] && `<a class="text-emerald-700 underline" href="tel:${esc(r["เบอร์โทร"])}">${esc(r["เบอร์โทร"])}</a>`, r["ศักยภาพ/หมายเหตุ"]], raw: 1 })
  }
};

// ---------- Modal / Form ----------
function ensureModal() {
  if (document.getElementById("formModal")) return;
  document.body.insertAdjacentHTML("beforeend", `<div id="formModal" class="fixed inset-0 z-40 hidden items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
    <div class="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5"><div id="formModalBody"></div></div></div>`);
  document.getElementById("formModal").addEventListener("click", e => { if (e.target.id === "formModal") closeM(); });
}
const openM = html => { const m = document.getElementById("formModal"); document.getElementById("formModalBody").innerHTML = html; m.classList.remove("hidden"); m.classList.add("flex"); };
const closeM = () => { const m = document.getElementById("formModal"); m.classList.add("hidden"); m.classList.remove("flex"); };
const IN = "w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-600 focus:outline-none text-sm bg-white";

function openForm({ title, fields, values = {}, submit = "บันทึก", onSubmit }) {
  const cur = {};
  fields.forEach(x => (cur[x.k] = values[x.k] ?? (typeof x.def === "function" ? x.def() : x.def ?? "")));
  // options เป็น array หรือฟังก์ชัน (cur) => array ; ถ้าค่าเดิมของแถวไม่อยู่ในลิสต์ (เช่นหมวดที่ถูกลบไปแล้ว) ให้คงไว้ ไม่เปลี่ยนเงียบ ๆ ตอนแก้ไข
  const optsOf = (x, c) => { const o = typeof x.options === "function" ? x.options(c) : x.options; return c[x.k] && !o.includes(c[x.k]) ? [...o, c[x.k]] : o; };
  const optHtml = (o, v) => o.map(t => `<option ${t === v ? "selected" : ""}>${esc(t)}</option>`).join("");
  const f = fields.map(x => {
    const v = cur[x.k];
    const base = `id="f_${x.k}" ${x.req ? "required" : ""} class="${IN}"`;
    let c;
    if (x.type === "textarea") c = `<textarea ${base} rows="3">${esc(v)}</textarea>`;
    else if (x.type === "select") c = `<select ${base}>${optHtml(optsOf(x, cur), v)}</select>`;
    else if (x.type === "file") c = `<input ${base} type="file" accept="image/*" />`;
    else c = `<input ${base} type="${x.type || "text"}" ${x.type === "number" ? 'step="any" inputmode="decimal"' : ""} value="${esc(v)}" />`;
    return `<div><label class="block text-xs font-semibold text-slate-600 mb-1">${esc(x.label)}${x.req ? " *" : ""}</label>${c}</div>`;
  }).join("");
  openM(`<h3 class="font-bold text-slate-800 mb-3">${esc(title)}</h3><form id="genForm" class="space-y-3">${f}
    <div class="flex gap-2 pt-1"><button type="button" id="genCancel" class="flex-1 py-2.5 rounded-xl bg-slate-100 text-sm font-semibold">ยกเลิก</button>
    <button class="flex-1 py-2.5 rounded-xl brand-gradient text-white text-sm font-semibold">${esc(submit)}</button></div></form>`);
  document.getElementById("genCancel").onclick = closeM;
  const dyn = fields.filter(x => typeof x.options === "function");
  if (dyn.length) document.getElementById("genForm").addEventListener("change", ev => {
    if (ev.target.tagName !== "SELECT") return;
    const c = {};
    fields.forEach(x => { const el = document.getElementById("f_" + x.k); if (el && x.type !== "file") c[x.k] = el.value; });
    dyn.forEach(x => {
      const el = document.getElementById("f_" + x.k), prev = el.value, o = x.options({ ...c, [x.k]: undefined });
      el.innerHTML = optHtml(o, prev);
      el.value = o.includes(prev) ? prev : (o[0] ?? "");
    });
  });
  document.getElementById("genForm").onsubmit = async e => {
    e.preventDefault();
    const d = {};
    for (const x of fields) {
      const el = document.getElementById("f_" + x.k);
      d[x.k] = x.type === "file" ? (el.files[0] ? await compressImage(el.files[0]) : null) : x.type === "number" && el.value !== "" ? Number(el.value) : el.value.trim();
    }
    await run(() => onSubmit(d), "บันทึกแล้ว");
  };
}

async function run(fn, okMsg) {
  showLoader("กำลังบันทึก...");
  try { const r = await fn(); hideLoader(); if (r && r.success === false) return alertBox(r.message || "ไม่สำเร็จ"); closeM(); showToast(okMsg); await ctx.reload(); }
  catch (err) { hideLoader(); alertBox(err.message, "เกิดข้อผิดพลาด"); }
}

// ---------- Render ----------
const BADGE = { "เสร็จสิ้น": "bg-emerald-100 text-emerald-700", "ส่งมอบแล้ว": "bg-emerald-100 text-emerald-700", "กำลังดำเนินการ": "bg-amber-100 text-amber-700", "รอรับภารกิจ": "bg-rose-100 text-rose-700" };
const btn = (act, sec, id, text, cls = "bg-slate-100") => `<button data-act="${act}" data-sec="${sec}" data-id="${esc(id)}" class="${cls} px-3 py-1.5 rounded-lg text-xs font-semibold active:scale-95">${text}</button>`;

function cardHtml(key, S, r) {
  const c = S.card(r), id = r[S.idCol];
  const lines = c.l.filter(Boolean).map(x => `<p class="text-xs text-slate-600 mt-0.5">${c.raw ? x : esc(x)}</p>`).join("");
  let acts = "";
  if (key === "accept") {
    if (r["สถานะ"] === "รอรับภารกิจ") acts += btn("accept", key, id, "🚤 รับภารกิจ", "bg-amber-500 text-white");
    else if (r["สถานะ"] === "กำลังดำเนินการ") acts += btn("close", key, id, "✅ ปิดงาน", "bg-emerald-600 text-white");
  } else {
    if (!S.noEdit) acts += btn("edit", key, id, "แก้ไข");
    acts += btn("del", key, id, "ลบ", "bg-rose-50 text-rose-600");
  }
  return `<div class="bg-white rounded-2xl p-3.5 card-shadow border border-emerald-100">
    <div class="flex justify-between gap-2"><h4 class="font-semibold text-sm text-slate-800">${esc(c.t)}</h4>${c.b ? `<span class="shrink-0 h-fit text-[10px] px-2 py-0.5 rounded-full font-semibold ${BADGE[c.b] || "bg-slate-100 text-slate-600"}">${esc(c.b)}</span>` : ""}</div>
    ${lines}${c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener" class="text-xs text-emerald-700 underline">เปิดแผนที่</a>` : ""}
    ${c.img ? `<img src="${esc(c.img)}" loading="lazy" class="mt-2 rounded-xl max-h-40 object-cover" />` : ""}
    <div class="flex gap-2 mt-2.5">${viewer() ? "" : acts}</div></div>`;
}


/** สรุปภารกิจกู้ภัยทั้งหมดบนกระดาน: ภารกิจไหน สถานะอะไร ใครรับ */
function missionSummary(d) {
  const ms = d.missions || [];
  if (!ms.length) return "";
  const order = { "รอรับภารกิจ": 0, "กำลังดำเนินการ": 1, "เสร็จสิ้น": 2 };
  const n = st => ms.filter(m => m["สถานะ"] === st).length;
  const sorted = [...ms].sort((a, b) => (order[a["สถานะ"]] ?? 3) - (order[b["สถานะ"]] ?? 3));
  const done = sorted.filter(m => m["สถานะ"] === "เสร็จสิ้น");
  const shown = [...sorted.filter(m => m["สถานะ"] !== "เสร็จสิ้น"), ...done.slice(0, 5)];
  const row = m => {
    const st = m["สถานะ"] || "-", leader = m["หัวหน้าชุดรับงาน"];
    const who = leader
      ? `🚤 <b>${esc(leader)}</b>${m["จำนวนกำลังพล"] ? ` (${esc(m["จำนวนกำลังพล"])} คน)` : ""}${m["วันที่ลงพื้นที่"] ? ` • ลงพื้นที่ ${esc(formatThaiDate(m["วันที่ลงพื้นที่"]))} ${esc(m["เวลาลงพื้นที่"] || "")}` : ""}`
      : `<span class="text-rose-600">ยังไม่มีผู้รับภารกิจ</span>`;
    return `<div class="py-2 border-t border-slate-100 first:border-0"><div class="flex justify-between gap-2"><span class="text-sm font-semibold">${esc(m["ระดับวง"] || "")} ${esc(m["พื้นที่/หมู่บ้าน"] || "")}</span><span class="shrink-0 h-fit text-[10px] px-2 py-0.5 rounded-full font-semibold ${BADGE[st] || "bg-slate-100 text-slate-600"}">${esc(st)}</span></div><p class="text-xs text-slate-600 mt-0.5">${who}</p></div>`;
  };
  return `<div class="bg-white rounded-2xl p-3.5 card-shadow border border-emerald-100"><h4 class="font-semibold text-sm mb-2">🚨 สรุปภารกิจกู้ภัย (ใครรับภารกิจไหน)</h4>
    <div class="grid grid-cols-3 gap-2 text-center text-xs mb-2"><div class="bg-rose-50 rounded-xl p-2">รอรับ<br><b class="text-rose-600">${n("รอรับภารกิจ")}</b></div><div class="bg-amber-50 rounded-xl p-2">กำลังทำ<br><b class="text-amber-700">${n("กำลังดำเนินการ")}</b></div><div class="bg-emerald-50 rounded-xl p-2">เสร็จสิ้น<br><b class="text-emerald-700">${n("เสร็จสิ้น")}</b></div></div>
    ${shown.map(row).join("")}${done.length > 5 ? `<p class="text-[11px] text-slate-400 text-center pt-1">แสดงงานที่เสร็จสิ้นล่าสุด 5 จาก ${done.length} รายการ</p>` : ""}</div>`;
}

export function renderAll() {
  const d = ctx.getData();
  for (const key of [...Object.keys(SECTIONS), "accept"]) {
    const el = document.getElementById("sec-" + key);
    if (!el) continue;
    const S = key === "accept" ? { ...SECTIONS.report, card: SECTIONS.report.card, noEdit: 1 } : SECTIONS[key];
    let rows = d[S.list] || [];
    if (key === "accept") rows = rows.filter(r => r["สถานะ"] !== "เสร็จสิ้น");
    const add = key === "accept" || viewer() ? "" : `<button data-act="add" data-sec="${key}" class="w-full py-3 rounded-xl brand-gradient text-white text-sm font-semibold shadow-md active:scale-98">＋ ${S.addText}</button>`;
    el.innerHTML = `<div class="space-y-3">${add}${key === "board" ? missionSummary(d) : ""}${S.head ? S.head(d) : ""}${rows.length ? rows.map(r => cardHtml(key, S, r)).join("") : '<p class="text-center text-sm text-slate-400 py-6">ยังไม่มีข้อมูล</p>'}</div>`;
  }
}

// ---------- Actions ----------
const findRow = (S, id) => (ctx.getData()[S.list] || []).find(r => r[S.idCol] === id);

async function onAction(e) {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const { act, sec, id } = b.dataset, user = getCurrentUser();
  const S = SECTIONS[sec] || SECTIONS.report;
  if (act === "add") {
    const values = S.prefill ? S.prefill(ctx.getData()) : {};
    openForm({ title: S.addText, fields: S.fields, values, onSubmit: d => S.save(d, user) });
  } else if (act === "edit") {
    const row = findRow(S, id), values = {};
    S.fields.forEach(f => (values[f.k] = row[f.col]));
    openForm({ title: "แก้ไขรายการ", fields: S.fields, values, onSubmit: d => { d.id = id; if (S.existing) d[S.existing[0]] = row[S.existing[1]]; return S.save(d, user); } });
  } else if (act === "del") {
    if (await confirmBox("ลบแล้วกู้คืนไม่ได้", "ลบรายการนี้?", "ลบ")) await run(() => api.deleteRecord(S.tableKey, id, user, S.menu), "ลบแล้ว");
  } else if (act === "accept") {
    openForm({ title: "รับภารกิจ", submit: "ยืนยันรับภารกิจ", values: { leader: user.name }, fields: [
      T("leader", "", "หัวหน้าชุด", { req: 1 }), T("teamCount", "", "จำนวนกำลังพล", { type: "number" }), T("deployDate", "", "วันที่ลงพื้นที่", { type: "date", def: getTodayISO }),
      T("deployTime", "", "เวลาลงพื้นที่", { type: "time", def: nowTime }), T("teamNote", "", "หมายเหตุทีม", { type: "textarea" })],
      onSubmit: d => api.acceptMission({ ...d, id }, user) });
  } else if (act === "close") {
    openForm({ title: "ปิดภารกิจ", submit: "ปิดงาน", fields: [T("closeNote", "", "สรุปผล/หมายเหตุปิดงาน", { type: "textarea" }), T("photoFile", "", "รูปภาพปิดงาน", { type: "file" })],
      onSubmit: d => api.completeMission({ ...d, id }, user) });
  } else if (act === "reset") {
    const pin = await promptBox("ตั้ง PIN ใหม่ (ตัวเลข 4-6 หลัก)", { type: "password", inputmode: "numeric" });
    if (!pin) return;
    await run(() => adminResetMemberPin(b.dataset.admin, id, pin, user), "รีเซ็ต PIN แล้ว");
  }
}

export async function openAdmin() {
  const user = getCurrentUser(), pin = await promptBox("รหัสผ่านแอดมิน", { type: "password" });
  if (!pin) return;
  showLoader("กำลังโหลด...");
  const res = await getAdminMemberList(pin, user);
  hideLoader();
  if (!res.success) return alertBox(res.message, "เข้าไม่ได้");
  openM(`<h3 class="font-bold mb-3">สมาชิก (${res.members.length})</h3><div class="space-y-2">${res.members.map(m => `<div class="border border-slate-100 rounded-xl p-2.5 flex justify-between items-center gap-2">
    <div class="text-xs"><b class="text-sm">${esc(m.name)}</b><br>${esc(m.phone)} • ${esc(m.role)}</div>
    <button data-act="reset" data-id="${esc(m.id)}" data-admin="${esc(pin)}" class="bg-amber-100 text-amber-700 px-3 py-1.5 rounded-lg text-xs font-semibold">รีเซ็ต PIN</button></div>`).join("")}</div>
    <button id="admClose" class="w-full mt-3 py-2.5 rounded-xl bg-slate-100 text-sm font-semibold">ปิด</button>`);
  document.getElementById("admClose").onclick = closeM;
}

export function initSections(c) {
  ctx = c;
  ensureModal();
  document.addEventListener("click", onAction);
}
