/**
 * =====================================================
 * supabase-client.js
 * -----------------------------------------------------
 * จัดการการเชื่อมต่อกับ Supabase
 * และฟังก์ชันช่วยเหลือพื้นฐาน
 * =====================================================
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, STORAGE_BUCKET } from "./config.js";

// สร้าง Supabase client
export const supabase = createClient(https://ubaplihmudmrnzjeeicb.supabase.co, sb_publishable_7E5p1cE92gC5Vqp64Rz62w_47-YqrD6);

/**
 * อัปโหลดรูปภาพ (File object) ไปยัง Supabase Storage
 * @param {File} file - ไฟล์รูปภาพ
 * @param {string} prefix - คำนำหน้าชื่อไฟล์ (เช่น MISSION, COOKING, SLIP)
 * @returns {Promise<string>} URL ของรูปที่อัปโหลดสำเร็จ
 */
export async function uploadImage(file, prefix = "IMG") {
  if (!file) return "";

  try {
    const ext = file.name.split(".").pop() || "jpg";
    const fileName = `${prefix}_${Date.now()}.${ext}`;
    const filePath = `${prefix}/${fileName}`;

    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false
      });

    if (error) throw error;

    // ดึง Public URL
    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(filePath);

    return urlData.publicUrl;
  } catch (err) {
    console.error("Upload image error:", err);
    throw new Error("อัปโหลดรูปภาพไม่สำเร็จ: " + err.message);
  }
}

/**
 * แปลง Base64 เป็น File object (ใช้กรณีที่เดิมส่ง base64 มา)
 * @param {string} base64Data 
 * @param {string} filename 
 * @returns {File|null}
 */
export function base64ToFile(base64Data, filename = "image.jpg") {
  if (!base64Data || !base64Data.startsWith("data:image")) return null;

  const arr = base64Data.split(",");
  const mime = arr[0].match(/:(.*?);/)?.[1] || "image/jpeg";
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);

  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }

  return new File([u8arr], filename, { type: mime });
}
