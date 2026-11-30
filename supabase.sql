-- CMB HALA-BALA : รันทั้งไฟล์ใน Supabase > SQL Editor
create extension if not exists pgcrypto with schema extensions;

create table if not exists "ผู้ใช้งานระบบ"(
  "รหัสผู้ใช้" text primary key, "ชื่อ-นามสกุล" text not null, "เบอร์โทร" text not null,
  "PIN" text not null, "ตำแหน่ง/สังกัด" text, "วันที่สมัคร" text, created_at timestamptz default now());
create table if not exists app_settings(key text primary key, value text not null);
create table if not exists "กระดานภารกิจทั่วไป"(
  "รหัสงาน" text primary key, "วันที่" text, "เวลา" text, "หัวข้อภารกิจ" text, "สถานที่" text,
  "ผู้รับผิดชอบ" text, "สถานะ" text, "หมายเหตุ" text, "ผู้บันทึก" text, created_at timestamptz default now());
create table if not exists "ภารกิจกู้ภัย"(
  "รหัสภารกิจ" text primary key, "ระดับวง" text, "พื้นที่/หมู่บ้าน" text, "พิกัดMaps" text,
  "จำนวนคน/ครัวเรือน" text, "กลุ่มเปราะบาง" text, "ผู้ติดต่อ/เบอร์โทร" text, "รายละเอียด" text,
  "สถานะ" text, "ผู้บันทึก" text, "เวลาอัปเดต" text, "หัวหน้าชุดรับงาน" text, "จำนวนกำลังพล" text,
  "วันที่ลงพื้นที่" text, "เวลาลงพื้นที่" text, "หมายเหตุทีม" text, "รูปภาพปิดงาน" text,
  created_at timestamptz default now());
create table if not exists "คิวทำกับข้าว"(
  "รหัสคิว" text primary key, "หมู่บ้าน/ครัวเรือน" text, "วันที่ส่ง" text, "มื้ออาหาร" text,
  "จำนวนกล่อง" integer, "พื้นที่เป้าหมาย" text, "ผู้ประสานงาน" text, "สถานะ" text,
  "รูปภาพส่งมอบ" text, "ผู้บันทึก" text, created_at timestamptz default now());
create table if not exists "บัญชีรายรับรายจ่าย"(
  "รหัสรายการ" text primary key, "วันที่" text, "เวลา" text, "ประเภท" text, "หมวดหมู่" text,
  "รายการ" text, "จำนวนเงิน" numeric, "รูปสลิป" text, "ผู้บันทึก" text, created_at timestamptz default now());
create table if not exists "สรุปผลการดำเนินงาน"(
  "รหัสสรุป" text primary key, "วันที่สรุป" text, "เวลา" text, "เคสทั้งหมด" integer, "เคสเสร็จสิ้น" integer,
  "กำลังดำเนินการ" integer, "ข้าวกล่องส่งมอบ(กล่อง)" integer, "ยอดบริจาคสะสม(บาท)" numeric,
  "รายจ่ายสะสม(บาท)" numeric, "คงเหลือสุทธิ(บาท)" numeric, "หมายเหตุ/ไฮไลต์ภารกิจ" text,
  "ผู้บันทึก" text, created_at timestamptz default now());
create table if not exists "รายชื่อเครือข่าย"(
  "รหัสรายชื่อ" text primary key, "หมวดหมู่" text, "ชื่อ-สกุล/ชื่อหมู่บ้าน" text, "เบอร์โทร" text,
  "พื้นที่/ตำบล" text, "ศักยภาพ/หมายเหตุ" text, "ผู้บันทึก" text, created_at timestamptz default now());
create table if not exists "ประวัติการใช้งาน_Log"(
  id bigserial primary key, "วันเวลา" text, "ผู้ใช้งาน" text, "เบอร์โทร" text, "เมนู" text,
  "การกระทำ" text, "รายละเอียด" text, created_at timestamptz default now());

-- ===== RLS =====
alter table "ผู้ใช้งานระบบ" enable row level security;   -- ไม่มี policy = anon อ่าน/เขียนตรงไม่ได้
alter table app_settings enable row level security;
alter table "ประวัติการใช้งาน_Log" enable row level security;
create policy "log_insert" on "ประวัติการใช้งาน_Log" for insert to anon with check (true);
do $$ declare t text; begin
  foreach t in array array['กระดานภารกิจทั่วไป','ภารกิจกู้ภัย','คิวทำกับข้าว','บัญชีรายรับรายจ่าย','สรุปผลการดำเนินงาน','รายชื่อเครือข่าย'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "anon_all" on %I for all to anon using (true) with check (true)', t);
  end loop; end $$;

-- ===== Auth functions (PIN เก็บแบบ hash) =====
create or replace function norm_phone(p text) returns text language sql immutable as
$$ select ltrim(regexp_replace(coalesce(p,''),'\D','','g'),'0') $$;
create unique index if not exists users_phone_uq on "ผู้ใช้งานระบบ"(norm_phone("เบอร์โทร"));

create or replace function register_user(p_name text,p_phone text,p_pin text,p_role text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text; v_role text;
begin
  if coalesce(trim(p_name),'')='' or norm_phone(p_phone)='' then
    return json_build_object('success',false,'message','กรุณากรอกชื่อและเบอร์โทร'); end if;
  if coalesce(p_pin,'') !~ '^\d{4,6}$' then
    return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  if exists(select 1 from "ผู้ใช้งานระบบ" where norm_phone("เบอร์โทร")=norm_phone(p_phone)) then
    return json_build_object('success',false,'message','เบอร์โทรศัพท์นี้ลงทะเบียนในระบบแล้ว กรุณากดเข้าสู่ระบบ'); end if;
  v_id := 'USR-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);
  v_role := coalesce(nullif(trim(p_role),''),'อาสาสมัครเครือข่าย');
  insert into "ผู้ใช้งานระบบ"("รหัสผู้ใช้","ชื่อ-นามสกุล","เบอร์โทร","PIN","ตำแหน่ง/สังกัด","วันที่สมัคร",created_at) values (v_id, trim(p_name), trim(p_phone), crypt(p_pin, gen_salt('bf')), v_role,
    to_char(now() at time zone 'Asia/Bangkok','YYYY-MM-DD'), now());
  return json_build_object('success',true,'user',json_build_object('id',v_id,'name',trim(p_name),'phone',trim(p_phone),'role',v_role));
end $$;

create or replace function login_user(p_phone text,p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  select * into r from "ผู้ใช้งานระบบ"
   where norm_phone("เบอร์โทร")=norm_phone(p_phone) and case when "PIN" ~ '^\$2' then "PIN" = crypt(coalesce(p_pin,''),"PIN") else false end limit 1;
  if not found then return json_build_object('success',false,'message','เบอร์โทรศัพท์หรือรหัส PIN ไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'user',json_build_object('id',r."รหัสผู้ใช้",'name',r."ชื่อ-นามสกุล",
    'phone',r."เบอร์โทร",'role',r."ตำแหน่ง/สังกัด"));
end $$;

create or replace function is_admin(p_pin text) returns boolean
language sql security definer set search_path = public, extensions as
$$ select exists(select 1 from app_settings where key='admin_pin_hash' and value = crypt(coalesce(p_pin,''), value)) $$;

create or replace function admin_list_members(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'members',coalesce((select json_agg(json_build_object(
    'id',"รหัสผู้ใช้",'name',"ชื่อ-นามสกุล",'phone',"เบอร์โทร",'role',"ตำแหน่ง/สังกัด",'registeredAt',"วันที่สมัคร")
    order by created_at desc) from "ผู้ใช้งานระบบ"),'[]'::json));
end $$;

create or replace function admin_reset_pin(p_admin_pin text,p_id text,p_new_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if coalesce(p_new_pin,'') !~ '^\d{4,6}$' then return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  update "ผู้ใช้งานระบบ" set "PIN"=crypt(p_new_pin,gen_salt('bf')) where "รหัสผู้ใช้"=p_id;
  return json_build_object('success',found);
end $$;

-- รหัสแอดมินเริ่มต้น = CHANGE_ME_123 ** เปลี่ยนทันที: **
-- update app_settings set value = extensions.crypt('รหัสใหม่ของคุณ', extensions.gen_salt('bf')) where key='admin_pin_hash';
insert into app_settings values ('admin_pin_hash', extensions.crypt('CHANGE_ME_123', extensions.gen_salt('bf'))) on conflict do nothing;

-- ถ้าย้ายผู้ใช้เดิมที่ PIN เป็น plaintext เข้ามา ให้รัน:
-- update "ผู้ใช้งานระบบ" set "PIN"=extensions.crypt("PIN", extensions.gen_salt('bf')) where "PIN" !~ '^\$2';

-- ===== Storage: bucket photos (public) =====
insert into storage.buckets(id,name,public) values('photos','photos',true) on conflict (id) do update set public=true;
create policy "photos_upload" on storage.objects for insert to anon with check (bucket_id='photos');
create policy "photos_read" on storage.objects for select to anon using (bucket_id='photos');
