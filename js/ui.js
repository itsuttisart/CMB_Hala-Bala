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

/**
 * แสดง Toast แจ้งเตือนสั้น ๆ
 * @param {string} message 
 * @param {number} duration 
 */
export function showToast(message, duration = 2500) {
  const box = document.getElementById("toastBox");
  if (!box) return;

  box.innerText = message;
  box.classList.remove("hidden");
  box.classList.add("opacity-100");

  setTimeout(() => {
    box.classList.add("hidden");
  }, duration);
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
