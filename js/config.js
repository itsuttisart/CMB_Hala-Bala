/**
 * =====================================================
 * config.js
 * -----------------------------------------------------
 * ไฟล์ตั้งค่าหลักของระบบ CMB HALA-BALA
 * เก็บค่าคงที่, ชื่อตาราง, และค่าที่ต้องแก้เมื่อ Deploy
 * =====================================================
 */

// ====================== SUPABASE CONFIG ======================
// ** สำคัญ: แก้ค่าสองตัวนี้ก่อนใช้งาน **
// ไปที่ Supabase Dashboard > Project Settings > API
export const SUPABASE_URL = "sb_publishable_7E5p1cE92gC5Vqp64Rz62w_47-YqrD6";
export const SUPABASE_ANON_KEY = "sb_secret_Cw-MUqsH3OauANnI3wkbFg_6En5v2fK";

// ====================== ชื่อตารางใน Supabase ======================
// ตรงกับตารางที่เราสร้างไว้ก่อนหน้า (ใช้ชื่อภาษาไทย)
export const TABLES = {
  USERS: "ผู้ใช้งานระบบ",
  MISSIONS: "ภารกิจกู้ภัย",
  BOARD: "กระดานภารกิจทั่วไป",
  COOKING: "คิวทำกับข้าว",
  FINANCE: "บัญชีรายรับรายจ่าย",
  SUMMARY: "สรุปผลการดำเนินงาน",
  DIRECTORY: "รายชื่อเครือข่าย",
  LOGS: "ประวัติการใช้งาน_Log"
};

// ====================== Storage Bucket ======================
// สร้าง Bucket ชื่อ "photos" ใน Supabase Storage และตั้งเป็น Public
export const STORAGE_BUCKET = "photos";


// ====================== อื่น ๆ ======================
export const APP_NAME = "CMB HALA-BALA";
export const APP_VERSION = "2.0.0";

// เดิม:
// export const LOGO_URL = "https://drive.google.com/thumbnail?id=1LW6xnX8vwRXF_K8qpE9MNfwZ3dZ8C9ef&sz=w512";

// แก้เป็น (ใช้ไฟล์รูปใน GitHub ของเราเอง):
export const LOGO_URL = "./icons/icon-512.png";

// ====================== หมวดหมู่เริ่มต้น ======================
// ใช้ร่วมกันทั้งฟอร์มในแอป (sections.js) และหน้าแอดมิน (admin.js)
// แอดมินแก้ไขได้ที่ admin.html > หมวดหมู่ (เก็บใน app_settings ด้วยคีย์เดียวกับชื่อด้านล่าง)
export const DEFAULT_CATEGORIES = {
  cat_finance_income:  ["เงินบริจาค", "อื่น ๆ"],
  cat_finance_expense: ["อาหาร/วัตถุดิบ", "เชื้อเพลิง", "อุปกรณ์", "อื่น ๆ"],
  cat_directory:       ["Harimau Rescue", "อาสาสมัคร", "ครัวหมู่บ้าน"]
};
