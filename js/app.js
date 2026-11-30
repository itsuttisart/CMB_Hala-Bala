/**
 * =====================================================
 * app.js
 * -----------------------------------------------------
 * จุดเริ่มต้นของแอป + การผูก Event ทั้งหมด
 * =====================================================
 */

import { LOGO_URL, APP_NAME } from "./config.js";
import {
  getCurrentUser,
  setCurrentUser,
  loadUserFromStorage,
  registerUser,
  loginUser,
  logout,
  getAdminMemberList,
  adminResetMemberPin
} from "./auth.js";
import { getAllAppData } from "./api.js";
import { supabase } from "./supabase-client.js";
import {
  showLoader,
  hideLoader,
  showToast,
  alertBox,
  confirmBox,
  switchAuthTab,
  showMainApp,
  showAuthScreen,
  openSection,
  goHome,
  openModal,
  closeModal
} from "./ui.js";
import { formatMoney } from "./utils.js";
import { initSections, renderAll, openAdmin } from "./sections.js";

// ข้อมูลทั้งหมดของแอป
let appData = {
  missions: [],
  board: [],
  cooking: [],
  finance: [],
  summary: [],
  directory: []
};

// ====================== INITIALIZATION ======================
document.addEventListener("DOMContentLoaded", async () => {
  // ใส่โลโก้
  document.querySelectorAll("img[data-logo]").forEach(img => {
    img.src = LOGO_URL;
  });

  // โหลดผู้ใช้จาก localStorage
  initSections({ getData: () => appData, reload: () => refreshAllData() });
  bindAuthForms();
  bindGlobalEvents();

  const savedUser = loadUserFromStorage();
  if (savedUser) {
    setCurrentUser(savedUser);
    showMainApp();
    updateHeaderUser();
    await refreshAllData();
  } else {
    showAuthScreen();
  }
});

// ====================== AUTH FORMS ======================
function bindAuthForms() {
  // Login
  document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const phone = document.getElementById("loginPhone").value;
    const pin = document.getElementById("loginPin").value;

    showLoader("กำลังเข้าสู่ระบบ...");
    try {
      const res = await loginUser(phone, pin);
      hideLoader();
      if (res.success) {
        setCurrentUser(res.user);
        showMainApp();
        updateHeaderUser();
        await refreshAllData();
        showToast("เข้าสู่ระบบสำเร็จ");
        if (res.user.level === "admin") sessionStorage.setItem("cmb_adm", String(phone).trim() + "|" + String(pin).trim());
        else sessionStorage.removeItem("cmb_adm");
      } else {
        alertBox(res.message, "เข้าสู่ระบบไม่สำเร็จ");
      }
    } catch (err) {
      hideLoader();
      alertBox(err.message, "เกิดข้อผิดพลาด");
    }
  });

  // Register
  document.getElementById("registerForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {
      name: document.getElementById("regName").value,
      phone: document.getElementById("regPhone").value,
      pin: document.getElementById("regPin").value,
      role: document.getElementById("regRole").value
    };

    showLoader("กำลังลงทะเบียน...");
    try {
      const res = await registerUser(data);
      hideLoader();
      if (res.success) {
        document.getElementById("registerForm").reset();
        switchAuthTab("login");
        alertBox("บัญชีของคุณอยู่ระหว่างรอแอดมินอนุมัติ เมื่ออนุมัติแล้วจึงเข้าสู่ระบบได้", "ลงทะเบียนสำเร็จ", "success");
      } else {
        alertBox(res.message, "ลงทะเบียนไม่สำเร็จ");
      }
    } catch (err) {
      hideLoader();
      alertBox(err.message, "เกิดข้อผิดพลาด");
    }
  });
}

function bindGlobalEvents() {
  // ปุ่ม Logout
  window.handleLogout = async () => {
    if (await confirmBox("ต้องการออกจากระบบใช่หรือไม่?", "ออกจากระบบ", "ออกจากระบบ")) {
      logout();
      sessionStorage.removeItem("cmb_adm");
      showAuthScreen();
      showToast("ออกจากระบบแล้ว");
    }
  };

  // สลับแท็บ Auth
  window.switchAuthTab = switchAuthTab;

  // เปิดเมนู
  window.openSection = (id) => {
    const titles = {
      board: "กระดานภารกิจประจำวัน",
      report: "แจ้งภารกิจ",
      accept: "รับภารกิจ",
      cooking: "คิวทำกับข้าว",
      finance: "บัญชีรายรับ-รายจ่าย",
      summary: "สรุปแผนดำเนินงาน",
      directory: "รายชื่อเครือข่าย"
    };
    openSection(id, titles[id] || id);
  };

  window.openAdmin = openAdmin;
  window.goHome = goHome;
  window.refreshAllData = refreshAllData;
}

// ====================== DATA ======================
/**
 * โหลดข้อมูลทั้งหมดจาก Supabase แล้วอัปเดต UI
 * @param {boolean} showLoading 
 */
async function refreshAllData(showLoading = false) {
  if (showLoading) showLoader("กำลังโหลดข้อมูล...");
  try {
    appData = await getAllAppData();
    updateKPIs();
    loadAnnouncement();
    renderAll();
  } catch (err) {
    console.error(err);
    showToast("โหลดข้อมูลไม่สำเร็จ: " + err.message, 6000);
  } finally {
    if (showLoading) hideLoader();
  }
}

/**
 * อัปเดตตัวเลข KPI บนหน้า Home
 */
function updateKPIs() {
  let totalIn = 0, totalOut = 0;
  appData.finance.forEach(f => {
    const amt = parseFloat(f["จำนวนเงิน"]) || 0;
    if (f["ประเภท"] === "รายรับ") totalIn += amt;
    else totalOut += amt;
  });

  const redFlags = appData.missions.filter(m => m["ระดับวง"]?.includes("แดง") && m["สถานะ"] !== "เสร็จสิ้น").length;
  const active = appData.missions.filter(m => m["สถานะ"] === "กำลังดำเนินการ").length;
  const boxes = appData.cooking
    .filter(c => c["สถานะ"] === "ส่งมอบแล้ว")
    .reduce((s, c) => s + (parseInt(c["จำนวนกล่อง"]) || 0), 0);

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.innerText = val;
  };

  setText("kpiTotalDonate", formatMoney(totalIn));
  setText("kpiNetBalance", formatMoney(totalIn - totalOut));
  setText("kpiRedFlags", redFlags);
  setText("kpiActiveMissions", active);
  setText("kpiTotalBoxes", boxes);
}

/**
 * อัปเดตชื่อผู้ใช้บน Header
 */
async function loadAnnouncement() {
  const { data } = await supabase.rpc("get_public_settings");
  const el = document.getElementById("announceBox");
  if (el && data) { el.innerText = data.announcement || ""; el.classList.toggle("hidden", !data.announcement); }
}

/** ซ่อนเมนูที่ผู้ใช้ไม่มีสิทธิ์ (ว่าง = ทุกเมนู) */
function applyPermissions() {
  document.getElementById("adminBtn")?.classList.toggle("hidden", getCurrentUser()?.level !== "admin");
  const menus = (getCurrentUser()?.menus || "").split(",").filter(Boolean);
  document.querySelectorAll('#viewHome [onclick^="openSection("]').forEach(b => {
    const k = b.getAttribute("onclick").match(/'(\w+)'/)?.[1];
    b.classList.toggle("hidden", menus.length > 0 && !menus.includes(k));
  });
}

function updateHeaderUser() {
  applyPermissions();
  const user = getCurrentUser();
  const el = document.getElementById("headerUserInfo");
  if (el && user) {
    el.innerText = `${user.name} • ${user.role}`;
  }
}

// Export สำหรับใช้ใน HTML (onclick)
window.getCurrentUser = getCurrentUser;
