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
export const SUPABASE_URL = "https://ubaplihmudmrnzjeeicb.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_7E5p1cE92gC5Vqp64Rz62w_47-YqrD6";

// ====================== ชื่อตารางใน Supabase ======================
// ตรงกับตารางที่เราสร้างไว้ก่อนหน้า (ใช้ชื่อภาษาไทย)
export const TABLES = {
  USERS: "ผู้ใช้งานระบบ",
  MISSIONS: "ภารกิจกู้ภัย",
  BOARD: "กระดานภารกิจทั่วไป",
  COOKING: "คิวทักับข้าว",
  FINANCE: "บัญชีรายรับรายจ่าย",
  SUMMARY: "สรุปผลการดำเนินงาน",
  DIRECTORY: "รายชื่อเครือข่าย",
  LOGS: "ประวัติการใช้งาน_Log"
};

// ====================== Storage Bucket ======================
// สร้าง Bucket ชื่อ "photos" ใน Supabase Storage และตั้งเป็น Public
export const STORAGE_BUCKET = "photos";

// ====================== Admin ======================
// รหัสผ่านหลักสำหรับแอดมิน (ใช้ดู PIN และรีเซ็ต)
export const ADMIN_MASTER_PIN = "999999";

// ====================== อื่น ๆ ======================
export const APP_NAME = "CMB HALA-BALA";
export const APP_VERSION = "2.0.0";

// โลโก้ (ใส่ URL ของโลโก้ที่อัปโหลดไว้ หรือใช้จาก Google Drive ชั่วคราว)
export const LOGO_URL = "https://drive.google.com/thumbnail?id=1LW6xnX8vwRXF_K8qpE9MNfwZ3dZ8C9ef&sz=w512";
