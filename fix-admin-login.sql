-- รันไฟล์นี้ไฟล์เดียวใน Supabase SQL Editor: แก้ error timezone(unknown, text) ตอนเข้าแอดมิน
-- ตรวจให้ pin_updated_at เป็น timestamptz เสมอ (กัน error timezone(unknown, text) ถ้าคอลัมน์ถูกสร้างผิดชนิด)
alter table "ผู้ใช้งานระบบ" alter column pin_updated_at type timestamptz using nullif(pin_updated_at::text,'')::timestamptz;

create or replace function admin_list_members(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'members',coalesce((select json_agg(json_build_object(
    'id',"รหัสผู้ใช้",'name',"ชื่อ-นามสกุล",'phone',"เบอร์โทร",'role',"ตำแหน่ง/สังกัด",'level',coalesce("สิทธิ์",'member'),
    'menus',coalesce("เมนูที่เข้าได้",''),'status',coalesce("สถานะ",'active'),'registeredAt',"วันที่สมัคร",
    'has_pin',("PIN" is not null and "PIN"<>''),'pin_updated_at',to_char((pin_updated_at::text)::timestamptz at time zone 'Asia/Bangkok','YYYY-MM-DD HH24:MI'))
    order by created_at desc) from "ผู้ใช้งานระบบ"),'[]'::json));
end $$;
