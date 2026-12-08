/**
 * =====================================================
 * utils.js
 * -----------------------------------------------------
 * ฟังก์ชันช่วยเหลือทั่วไปที่ใช้ทั่วทั้งแอป
 * =====================================================
 */

/**
 * คืนค่าวันที่ปัจจุบันในรูปแบบ YYYY-MM-DD (เวลาไทย)
 * @returns {string}
 */
export function getTodayISO() {
  const now = new Date();
  // ปรับเป็นเวลาไทย (UTC+7)
  const thai = new Date(now.getTime() + (7 * 60 * 60 * 1000));
  return thai.toISOString().slice(0, 10);
}

/**
 * แปลงวันที่ YYYY-MM-DD เป็นรูปแบบไทยอ่านง่าย
 * @param {string} isoDate 
 * @returns {string}
 */
export function formatThaiDate(isoDate) {
  if (!isoDate) return "-";
  try {
    const d = new Date(isoDate + "T00:00:00");
    return d.toLocaleDateString("th-TH", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  } catch {
    return isoDate;
  }
}

/**
 * แปลงตัวเลขเป็นรูปแบบเงินไทย
 * @param {number|string} num 
 * @returns {string}
 */
export function formatMoney(num) {
  const n = parseFloat(num) || 0;
  return n.toLocaleString("th-TH") + " ฿";
}

/**
 * บีบอัดรูปภาพก่อนอัปโหลด (ลดขนาดไฟล์)
 * @param {File} file 
 * @param {number} maxWidth 
 * @param {number} quality 
 * @returns {Promise<File>}
 */
export function compressImage(file, maxWidth = 1200, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      resolve(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = (height * maxWidth) / width;
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const compressed = new File([blob], file.name, {
              type: "image/jpeg",
              lastModified: Date.now()
            });
            resolve(compressed);
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * สร้างรหัสอัตโนมัติ เช่น USR-123456, MSN-654321
 * @param {string} prefix 
 * @returns {string}
 */
export function generateId(prefix) {
  // เดิมใช้ 6 หลักท้ายของเวลา (ซ้ำได้ทุก ~16 นาที → รหัสชนกันเมื่อข้อมูลมาก) เปลี่ยนเป็นเวลา + เลขสุ่ม
  const rnd = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(6, "0").slice(-4);
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${rnd}`;
}

/**
 * ทำความสะอาดเบอร์โทร (ตัด 0 นำหน้าสำหรับเปรียบเทียบ)
 * @param {string} phone 
 * @returns {string}
 */
export function normalizePhone(phone) {
  return String(phone || "").trim().replace(/^0+/, "");
}

/**
 * แสดงเบอร์โทรให้ขึ้นต้นด้วย 0
 * @param {string} phone 
 * @returns {string}
 */
export function displayPhone(phone) {
  const p = String(phone || "").trim().replace(/^'/, "");
  if (!p) return "";
  return p.startsWith("0") ? p : "0" + p;
}
