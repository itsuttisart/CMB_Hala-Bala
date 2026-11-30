/**
 * =====================================================
 * auth.js
 * -----------------------------------------------------
 * จัดการระบบสมาชิก: ลงทะเบียน, เข้าสู่ระบบ, ออกจากระบบ
 * และระบบแอดมินจัดการรหัส PIN
 * =====================================================
 */

import { supabase } from "./supabase-client.js";
import { TABLES, ADMIN_MASTER_PIN } from "./config.js";
import { generateId, normalizePhone, displayPhone, getTodayISO } from "./utils.js";
import { logAction } from "./api.js";

// เก็บข้อมูลผู้ใช้ปัจจุบัน
let currentUser = null;

/**
 * ดึงข้อมูลผู้ใช้ปัจจุบันจาก memory
 * @returns {object|null}
 */
export function getCurrentUser() {
  return currentUser;
}

/**
 * ตั้งค่าผู้ใช้ปัจจุบัน + บันทึกลง localStorage
 * @param {object|null} user 
 */
export function setCurrentUser(user) {
  currentUser = user;
  if (user) {
    localStorage.setItem("cmb_user", JSON.stringify(user));
  } else {
    localStorage.removeItem("cmb_user");
  }
}

/**
 * โหลดผู้ใช้จาก localStorage (ใช้ตอนเปิดแอปใหม่)
 * @returns {object|null}
 */
export function loadUserFromStorage() {
  try {
    const raw = localStorage.getItem("cmb_user");
    if (raw) {
      currentUser = JSON.parse(raw);
      return currentUser;
    }
  } catch (e) {}
  return null;
}

/**
 * ลงทะเบียนผู้ใช้ใหม่
 * @param {object} data - { name, phone, pin, role }
 * @returns {Promise<{success: boolean, message?: string, user?: object}>}
 */
export async function registerUser(data) {
  const cleanPhone = String(data.phone).trim();
  const normPhone = normalizePhone(cleanPhone);

  // ตรวจสอบเบอร์ซ้ำ
  const { data: existing, error: checkError } = await supabase
    .from(TABLES.USERS)
    .select("id")
    .ilike("เบอร์โทร", `%${normPhone}%`);

  if (checkError) {
    console.error(checkError);
    return { success: false, message: "เกิดข้อผิดพลาดในการตรวจสอบข้อมูล" };
  }

  // ตรวจซ้ำแบบละเอียด
  const isDuplicate = (existing || []).some(row => {
    // เนื่องจากเราเก็บเบอร์พร้อม '0' นำหน้า เราต้องเปรียบเทียบแบบ normalize
    return true; // จะเช็คจริงใน loop ด้านล่าง
  });

  // ดึงทั้งหมดแล้วเช็คเอง (ปลอดภัยกว่า)
  const { data: allUsers } = await supabase.from(TABLES.USERS).select("*");
  const found = (allUsers || []).find(u => normalizePhone(u["เบอร์โทร"]) === normPhone);
  if (found) {
    return { success: false, message: "เบอร์โทรศัพท์นี้ลงทะเบียนในระบบแล้ว กรุณากดเข้าสู่ระบบ" };
  }

  const id = generateId("USR");
  const now = getTodayISO();

  const { error } = await supabase.from(TABLES.USERS).insert({
    "รหัสผู้ใช้": id,
    "ชื่อ-นามสกุล": data.name.trim(),
    "เบอร์โทร": cleanPhone,
    "PIN": String(data.pin).trim(),
    "ตำแหน่ง/สังกัด": data.role || "อาสาสมัครเครือข่าย",
    "วันที่สมัคร": now
  });

  if (error) {
    console.error(error);
    return { success: false, message: "บันทึกข้อมูลไม่สำเร็จ: " + error.message };
  }

  const user = {
    id,
    name: data.name.trim(),
    phone: cleanPhone,
    role: data.role || "อาสาสมัครเครือข่าย"
  };

  await logAction(user.name, user.phone, "ระบบสมาชิก", "ลงทะเบียนใหม่", data.role || "");

  return { success: true, user };
}

/**
 * เข้าสู่ระบบด้วยเบอร์โทร + PIN
 * @param {string} phone 
 * @param {string} pin 
 * @returns {Promise<{success: boolean, message?: string, user?: object}>}
 */
export async function loginUser(phone, pin) {
  const normPhone = normalizePhone(phone);
  const cleanPin = String(pin).trim();

  const { data: users, error } = await supabase
    .from(TABLES.USERS)
    .select("*");

  if (error) {
    return { success: false, message: "ไม่สามารถเชื่อมต่อฐานข้อมูลได้" };
  }

  const found = (users || []).find(u => {
    const dbPhone = normalizePhone(u["เบอร์โทร"]);
    const dbPin = String(u["PIN"] || "").trim();
    return dbPhone === normPhone && dbPin === cleanPin;
  });

  if (!found) {
    return { success: false, message: "เบอร์โทรศัพท์หรือรหัส PIN ไม่ถูกต้อง" };
  }

  const user = {
    id: found["รหัสผู้ใช้"],
    name: found["ชื่อ-นามสกุล"],
    phone: displayPhone(found["เบอร์โทร"]),
    role: found["ตำแหน่ง/สังกัด"]
  };

  await logAction(user.name, user.phone, "ระบบสมาชิก", "เข้าสู่ระบบ", "สำเร็จ");

  return { success: true, user };
}

/**
 * ดึงรายชื่อสมาชิกทั้งหมด (เฉพาะแอดมิน)
 * @param {string} adminPin 
 * @param {object} user - ผู้ใช้ที่กำลังเรียก
 * @returns {Promise<{success: boolean, members?: array, message?: string}>}
 */
export async function getAdminMemberList(adminPin, user) {
  if (String(adminPin).trim() !== ADMIN_MASTER_PIN) {
    return { success: false, message: "รหัสผ่านแอดมินไม่ถูกต้อง" };
  }

  const { data, error } = await supabase
    .from(TABLES.USERS)
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return { success: false, message: error.message };
  }

  const members = (data || []).map(row => ({
    id: row["รหัสผู้ใช้"],
    name: row["ชื่อ-นามสกุล"],
    phone: displayPhone(row["เบอร์โทร"]),
    pin: String(row["PIN"] || "").trim(),
    role: row["ตำแหน่ง/สังกัด"],
    registeredAt: row["วันที่สมัคร"] || "-"
  }));

  await logAction(user.name, user.phone, "จัดการสมาชิก(Admin)", "เปิดดูรายชื่อและรหัส PIN", `จำนวน ${members.length} คน`);

  return { success: true, members };
}

/**
 * รีเซ็ตรหัส PIN ของสมาชิก (เฉพาะแอดมิน)
 * @param {string} adminPin 
 * @param {string} memberId 
 * @param {string} newPin 
 * @param {object} user 
 */
export async function adminResetMemberPin(adminPin, memberId, newPin, user) {
  if (String(adminPin).trim() !== ADMIN_MASTER_PIN) {
    return { success: false, message: "รหัสผ่านแอดมินไม่ถูกต้อง" };
  }

  const { data: rows } = await supabase
    .from(TABLES.USERS)
    .select("*")
    .eq("รหัสผู้ใช้", memberId)
    .limit(1);

  if (!rows || rows.length === 0) {
    return { success: false, message: "ไม่พบข้อมูลสมาชิก" };
  }

  const { error } = await supabase
    .from(TABLES.USERS)
    .update({ "PIN": String(newPin).trim() })
    .eq("รหัสผู้ใช้", memberId);

  if (error) {
    return { success: false, message: error.message };
  }

  await logAction(user.name, user.phone, "จัดการสมาชิก(Admin)", "รีเซ็ตรหัส PIN", `${rows[0]["ชื่อ-นามสกุล"]}`);

  return { success: true };
}

/**
 * ออกจากระบบ
 */
export function logout() {
  setCurrentUser(null);
}
