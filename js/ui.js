/**
 * =====================================================
 * ui.js
 * -----------------------------------------------------
 * จัดการ UI ทั่วไป: Loader, Toast, Modal, การสลับหน้าจอ
 * =====================================================
 */

/**
 * แสดง Loader กลางจอ
 * @param {string} text 
 */
export function showLoader(text = "กำลังประมวลผล...") {
  const el = document.getElementById("globalLoader");
  const txt = document.getElementById("loaderText");
  if (txt) txt.innerText = text;
  if (el) {
    el.classList.remove("hidden");
    el.classList.add("flex");
  }
}

/**
 * ซ่อน Loader
 */
export function hideLoader() {
  const el = document.getElementById("globalLoader");
  if (el) {
    el.classList.add("hidden");
    el.classList.remove("flex");
  }
}

const BRAND = "#15803d";
const base = { confirmButtonColor: BRAND, cancelButtonColor: "#94a3b8", customClass: { popup: "rounded-3xl", confirmButton: "rounded-xl", cancelButton: "rounded-xl" }, heightAuto: false };

/** Toast แจ้งเตือนสั้น ๆ (SweetAlert2) — icon: success | error | info | warning */
export function showToast(message, duration = 2500, icon) {
  if (!icon) icon = /ไม่สำเร็จ|ผิดพลาด|ล้มเหลว/.test(message) ? "error" : "success";
  Swal.fire({ toast: true, position: "top", icon, title: message, showConfirmButton: false, timer: duration, timerProgressBar: true });
}

/** กล่องแจ้งเตือน */
export function alertBox(text, title = "แจ้งเตือน", icon = "error") {
  return Swal.fire({ ...base, icon, title, text, confirmButtonText: "ตกลง" });
}

/** กล่องยืนยัน → คืน true/false */
export async function confirmBox(text, title = "ยืนยัน", confirmText = "ยืนยัน") {
  const r = await Swal.fire({ ...base, icon: "question", title, text, showCancelButton: true, confirmButtonText: confirmText, cancelButtonText: "ยกเลิก", reverseButtons: true });
  return r.isConfirmed;
}

/** กล่องกรอกข้อมูล → คืนข้อความ หรือ null ถ้ายกเลิก */
export async function promptBox(title, { type = "text", placeholder = "", inputmode } = {}) {
  const r = await Swal.fire({ ...base, title, input: type, inputPlaceholder: placeholder, inputAttributes: inputmode ? { inputmode, autocomplete: "off" } : { autocomplete: "off" },
    showCancelButton: true, confirmButtonText: "ตกลง", cancelButtonText: "ยกเลิก", reverseButtons: true,
    inputValidator: v => (!v ? "กรุณากรอกข้อมูล" : undefined) });
  return r.isConfirmed ? r.value : null;
}

/**
 * เปิด Modal ตาม id
 * @param {string} modalId 
 */
export function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.remove("hidden");
}

/**
 * ปิด Modal
 * @param {string} modalId 
 */
export function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.add("hidden");
}

/**
 * สลับแท็บ Login / Register
 * @param {string} tab - 'login' | 'register'
 */
export function switchAuthTab(tab) {
  const loginForm = document.getElementById("loginForm");
  const regForm = document.getElementById("registerForm");
  const tabLogin = document.getElementById("tabLoginBtn");
  const tabReg = document.getElementById("tabRegBtn");

  if (tab === "login") {
    loginForm?.classList.remove("hidden");
    regForm?.classList.add("hidden");
    tabLogin?.classList.add("bg-emerald-700", "text-white");
    tabLogin?.classList.remove("text-emerald-800");
    tabReg?.classList.remove("bg-emerald-700", "text-white");
    tabReg?.classList.add("text-emerald-800");
  } else {
    loginForm?.classList.add("hidden");
    regForm?.classList.remove("hidden");
    tabReg?.classList.add("bg-emerald-700", "text-white");
    tabReg?.classList.remove("text-emerald-800");
    tabLogin?.classList.remove("bg-emerald-700", "text-white");
    tabLogin?.classList.add("text-emerald-800");
  }
}

/**
 * แสดงหน้าหลักหลัง Login สำเร็จ
 */
export function showMainApp() {
  document.getElementById("authScreen")?.classList.add("hidden");
  document.getElementById("mainApp")?.classList.remove("hidden");
}

/**
 * แสดงหน้า Login
 */
export function showAuthScreen() {
  document.getElementById("mainApp")?.classList.add("hidden");
  document.getElementById("authScreen")?.classList.remove("hidden");
}

/**
 * เปิด Section ย่อย (เมนูต่าง ๆ)
 * @param {string} sectionId 
 * @param {string} title 
 */
export function openSection(sectionId, title) {
  // ซ่อนหน้า Home
  document.getElementById("viewHome")?.classList.add("hidden");
  document.getElementById("subViewContainer")?.classList.remove("hidden");

  // ซ่อน section ทั้งหมดก่อน
  document.querySelectorAll("[id^='sec-']").forEach(el => el.classList.add("hidden"));

  // แสดง section ที่เลือก
  const target = document.getElementById(`sec-${sectionId}`);
  if (target) target.classList.remove("hidden");

  // ตั้งชื่อหัวข้อ
  const titleEl = document.getElementById("subViewTitle");
  if (titleEl) titleEl.innerText = title || sectionId;
}

/**
 * กลับไปหน้าหลัก
 */
export function goHome() {
  document.getElementById("subViewContainer")?.classList.add("hidden");
  document.getElementById("viewHome")?.classList.remove("hidden");
}
