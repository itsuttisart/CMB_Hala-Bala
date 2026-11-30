# CMB HALA-BALA

ระบบปฏิบัติการช่วยเหลือภัยพิบัติของเครือข่ายเยาวชนฮาลา-บาลา  
แปลงจาก Google Apps Script มาเป็น Web App ที่ Deploy บน GitHub Pages + ใช้ Supabase เป็นฐานข้อมูล

## โครงสร้างโปรเจกต์

```text
cmb-hala-bala/
├── index.html          ← หน้าหลัก
├── css/
│   └── style.css       ← สไตล์เพิ่มเติม
├── js/
│   ├── config.js       ← ตั้งค่า Supabase + ค่าคงที่
│   ├── supabase-client.js
│   ├── auth.js         ← Login / Register / Admin
│   ├── api.js          ← CRUD ทั้งหมด
│   ├── ui.js           ← Loader, Toast, Modal
│   ├── utils.js        ← ฟังก์ชันช่วยเหลือ
│   └── app.js          ← จุดเริ่มต้นแอป
└── README.md
```

## ขั้นตอนการใช้งาน

### 1. สร้างโปรเจกต์ใน Supabase
1. ไปที่ [supabase.com](https://supabase.com) สร้างโปรเจกต์ใหม่
2. รัน SQL สร้างตารางทั้งหมด (ใช้ชุด SQL ที่ให้ไว้ก่อนหน้า)
3. สร้าง **Storage Bucket** ชื่อ `photos` และตั้งเป็น **Public**

### 2. แก้ค่าใน config.js
เปิดไฟล์ `js/config.js` แล้วใส่ค่า:

```js
export const SUPABASE_URL = "https://xxxx.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...";
```

### 3. Deploy บน GitHub Pages
1. สร้าง Repository ใหม่บน GitHub
2. อัปโหลดทั้งโฟลเดอร์นี้ขึ้นไป
3. ไปที่ **Settings → Pages**
4. เลือก Branch `main` และโฟลเดอร์ `/ (root)`
5. รอสักครู่ แล้วเข้าใช้งานได้เลย

## ฟีเจอร์ที่มี

- ระบบสมาชิก (ลงทะเบียน / เข้าสู่ระบบด้วยเบอร์ + PIN)
- ระบบแอดมินดูรหัส PIN และรีเซ็ตได้
- กระดานภารกิจทั่วไป
- แจ้งภารกิจกู้ภัย
- รับภารกิจ + ปิดงานพร้อมแนบรูป
- คิวทำกับข้าว
- บัญชีรายรับ-รายจ่าย
- สรุปผลการดำเนินงาน
- รายชื่อเครือข่าย
- Log การใช้งาน

## หมายเหตุสำคัญ

- ตอนนี้โครงสร้างหลักและระบบ Auth + API ทำเสร็จแล้ว
- ส่วน UI ของแต่ละเมนู (ฟอร์ม, รายการ, Modal) ยังเป็น Placeholder  
  สามารถคัดลอก HTML เดิมจาก Google Apps Script มาใส่ใน `<section id="sec-...">` ได้เลย  
  แล้วเชื่อมกับฟังก์ชันใน `api.js` และ `auth.js`

## การพัฒนาต่อ

แนะนำให้แยกไฟล์เพิ่มถ้าโปรเจกต์ใหญ่ขึ้น เช่น:
- `js/modules/board.js`
- `js/modules/mission.js`
- `js/modules/finance.js`

---

พัฒนาโดยทีม CMB HALA-BALA  
แปลงโครงสร้างโดย Grok
