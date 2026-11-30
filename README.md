# CMB HALA-BALA
Web App (GitHub Pages + Supabase)

## ติดตั้ง
1. Supabase > SQL Editor: รัน `supabase.sql` ทั้งไฟล์ (สร้างตาราง, RLS, ฟังก์ชัน login แบบ hash, bucket `photos`)
2. **เปลี่ยนรหัสแอดมิน** ตามคำสั่งที่คอมเมนต์ไว้ท้ายหัวข้อ Auth ใน `supabase.sql` (ค่าเริ่มต้น `CHANGE_ME_123`)
3. แก้ `js/config.js`: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (Project Settings > API)
4. อัปขึ้น GitHub Pages (ห้ามเปิด index.html ตรง ๆ แบบ file:// — ทดสอบในเครื่องใช้ `python -m http.server`)

## หมายเหตุความปลอดภัย
- PIN เก็บ hash, แอดมินไม่สามารถ "ดู" PIN ได้อีก (รีเซ็ตได้อย่างเดียว)
- ตารางข้อมูลเมนูต่าง ๆ ยังเปิดให้ anon key อ่าน/เขียนได้ (ไม่มี Supabase Auth) — เหมาะกับใช้ภายในเครือข่าย
  ถ้าต้องการล็อกจริง ให้ย้ายไปใช้ Supabase Auth แล้วแก้ policy เป็น `to authenticated`
