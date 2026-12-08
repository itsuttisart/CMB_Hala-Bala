-- CMB HALA-BALA : setup-all.sql — รันทั้งไฟล์ไฟล์เดียวพอ (รันซ้ำได้) แทน supabase.sql + fix-auth + admin-upgrade + fix-admin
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



-- ===== คอลัมน์สิทธิ์/สถานะ =====
alter table "ผู้ใช้งานระบบ"
  add column if not exists "สิทธิ์" text default 'member',
  add column if not exists "เมนูที่เข้าได้" text default '',
  add column if not exists "สถานะ" text default 'active',
  add column if not exists pin_updated_at timestamptz;

-- ตรวจให้ pin_updated_at เป็น timestamptz เสมอ (กัน error timezone(unknown, text) ถ้าคอลัมน์ถูกสร้างผิดชนิด)
alter table "ผู้ใช้งานระบบ" alter column pin_updated_at type timestamptz using nullif(pin_updated_at::text,'')::timestamptz;

-- ===== ตาราง urgent_broadcasts =====
create table if not exists urgent_broadcasts(
  id bigserial primary key, level text default 'urgent', title text, message text not null, sender text, created_at timestamptz default now());

-- ===== ล้างฟังก์ชันเดิมทุกแบบ (กัน error 42P13) =====
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('register_user','login_user','is_admin','admin_list_members','admin_save_user','admin_set_status','admin_set_setting','get_public_settings',
      'admin_delete_row','admin_clear_logs','admin_send_broadcast','admin_list_broadcasts','admin_delete_broadcast','admin_reset_pin','admin_delete_user','admin_list_logs','admin_get_settings','admin_change_admin_pin')
  loop execute 'drop function if exists '||r.sig; end loop; end $$;

-- ===== RLS =====
alter table "ผู้ใช้งานระบบ" enable row level security;   -- ไม่มี policy = anon อ่าน/เขียนตรงไม่ได้
alter table app_settings enable row level security;
alter table "ประวัติการใช้งาน_Log" enable row level security;
alter table urgent_broadcasts enable row level security;
drop policy if exists "log_insert" on "ประวัติการใช้งาน_Log";
create policy "log_insert" on "ประวัติการใช้งาน_Log" for insert to anon with check (true);
drop policy if exists "bc_read" on urgent_broadcasts;
create policy "bc_read" on urgent_broadcasts for select to anon using (true);
do $$ declare t text; begin
  foreach t in array array['กระดานภารกิจทั่วไป','ภารกิจกู้ภัย','คิวทำกับข้าว','บัญชีรายรับรายจ่าย','สรุปผลการดำเนินงาน','รายชื่อเครือข่าย'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "anon_all" on %I', t);
    execute format('create policy "anon_all" on %I for all to anon using (true) with check (true)', t);
  end loop; end $$;

-- ===== ฟังก์ชัน (รุ่นล่าสุดรวมทุกไฟล์) =====

create or replace function norm_phone(p text) returns text language sql immutable as
$$ select ltrim(regexp_replace(coalesce(p,''),'\D','','g'),'0') $$;
-- ถ้ามีเบอร์ซ้ำอยู่แล้ว จะสร้าง index ไม่ได้ → ข้ามพร้อมแจ้งเตือน (ไม่ให้สคริปต์ล้มทั้งไฟล์) แล้วให้ลบเบอร์ซ้ำตามคำสั่งท้ายไฟล์
do $$ begin
  create unique index if not exists users_phone_uq on "ผู้ใช้งานระบบ"(norm_phone("เบอร์โทร"));
exception when unique_violation then
  raise notice 'ข้ามการสร้าง users_phone_uq: มีเบอร์โทรซ้ำในตารางผู้ใช้ — ดูรายการซ้ำด้วยคำสั่งท้ายไฟล์ แล้วลบแถวที่ซ้ำ';
end $$;

create or replace function register_user(p_name text,p_phone text,p_pin text,p_role text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text; v_role text;
begin
  if coalesce((select value from app_settings where key='registration_open'),'true')='false' then
    return json_build_object('success',false,'message','ขณะนี้ปิดรับสมัครสมาชิกใหม่'); end if;
  if coalesce(trim(p_name),'')='' or norm_phone(p_phone)='' then
    return json_build_object('success',false,'message','กรุณากรอกชื่อและเบอร์โทร'); end if;
  if coalesce(p_pin,'') !~ '^\d{4,6}$' then
    return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  if exists(select 1 from "ผู้ใช้งานระบบ" where norm_phone("เบอร์โทร")=norm_phone(p_phone)) then
    return json_build_object('success',false,'message','เบอร์โทรศัพท์นี้ลงทะเบียนในระบบแล้ว กรุณากดเข้าสู่ระบบ'); end if;
  v_id := 'USR-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);
  v_role := coalesce(nullif(trim(p_role),''),'อาสาสมัครเครือข่าย');
  insert into "ผู้ใช้งานระบบ"("รหัสผู้ใช้","ชื่อ-นามสกุล","เบอร์โทร","PIN","ตำแหน่ง/สังกัด","วันที่สมัคร","สถานะ")
  values (v_id, trim(p_name), trim(p_phone), crypt(p_pin, gen_salt('bf')), v_role, to_char(now() at time zone 'Asia/Bangkok','YYYY-MM-DD'), 'pending');
  return json_build_object('success',true,'user',json_build_object('id',v_id,'name',trim(p_name),'phone',trim(p_phone),'role',v_role,'level','member','menus',''));
end $$;

create or replace function login_user(p_phone text,p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  select * into r from "ผู้ใช้งานระบบ"
   where norm_phone("เบอร์โทร")=norm_phone(p_phone)
     and case when "PIN" ~ '^\$2' then "PIN" = crypt(coalesce(p_pin,''),"PIN") else false end limit 1;
  if not found then return json_build_object('success',false,'message','เบอร์โทรศัพท์หรือรหัส PIN ไม่ถูกต้อง'); end if;
  if coalesce(r."สถานะ",'active')='pending' then return json_build_object('success',false,'message','บัญชีของคุณรอแอดมินอนุมัติ กรุณารอการอนุมัติก่อนเข้าสู่ระบบ'); end if;
  if coalesce(r."สถานะ",'active')='suspended' then return json_build_object('success',false,'message','บัญชีนี้ถูกระงับ กรุณาติดต่อแอดมิน'); end if;
  return json_build_object('success',true,'user',json_build_object('id',r."รหัสผู้ใช้",'name',r."ชื่อ-นามสกุล",
    'phone',r."เบอร์โทร",'role',r."ตำแหน่ง/สังกัด",'level',coalesce(r."สิทธิ์",'member'),'menus',coalesce(r."เมนูที่เข้าได้",'')));
end $$;

create or replace function is_admin(p_pin text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare v_phone text; v_pin text; i int;
begin
  i := position('|' in coalesce(p_pin,''));
  if i > 0 then
    v_phone := substr(p_pin,1,i-1); v_pin := substr(p_pin,i+1);
    return exists(select 1 from "ผู้ใช้งานระบบ"
      where norm_phone("เบอร์โทร")=norm_phone(v_phone) and "สิทธิ์"='admin' and coalesce("สถานะ",'active')='active'
        and "PIN" ~ '^\$2' and "PIN" = crypt(v_pin,"PIN"));
  end if;
  return exists(select 1 from app_settings where key='admin_pin_hash' and value = crypt(coalesce(p_pin,''), value));
end $$;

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

create or replace function admin_save_user(p_admin_pin text,p_id text,p_name text,p_phone text,p_role text,p_level text,p_menus text,p_status text,p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if coalesce(trim(p_name),'')='' or norm_phone(p_phone)='' then return json_build_object('success',false,'message','กรุณากรอกชื่อและเบอร์โทร'); end if;
  if p_level not in ('member','viewer','admin') or p_status not in ('active','pending','suspended') then return json_build_object('success',false,'message','ค่าสิทธิ์/สถานะไม่ถูกต้อง'); end if;
  if coalesce(p_pin,'')<>'' and p_pin !~ '^\d{4,6}$' then return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  if exists(select 1 from "ผู้ใช้งานระบบ" where norm_phone("เบอร์โทร")=norm_phone(p_phone) and "รหัสผู้ใช้" is distinct from nullif(p_id,'')) then
    return json_build_object('success',false,'message','เบอร์โทรนี้มีในระบบแล้ว'); end if;
  if coalesce(p_id,'')='' then
    if coalesce(p_pin,'')='' then return json_build_object('success',false,'message','กรุณาตั้ง PIN'); end if;
    insert into "ผู้ใช้งานระบบ"("รหัสผู้ใช้","ชื่อ-นามสกุล","เบอร์โทร","PIN","ตำแหน่ง/สังกัด","วันที่สมัคร","สิทธิ์","เมนูที่เข้าได้","สถานะ",pin_updated_at)
    values ('USR-'||substr(replace(gen_random_uuid()::text,'-',''),1,8), trim(p_name), trim(p_phone), crypt(p_pin,gen_salt('bf')),
      coalesce(nullif(trim(p_role),''),'อาสาสมัครเครือข่าย'), to_char(now() at time zone 'Asia/Bangkok','YYYY-MM-DD'), p_level, coalesce(p_menus,''), p_status, now());
  else
    update "ผู้ใช้งานระบบ" set "ชื่อ-นามสกุล"=trim(p_name),"เบอร์โทร"=trim(p_phone),"ตำแหน่ง/สังกัด"=p_role,"สิทธิ์"=p_level,
      "เมนูที่เข้าได้"=coalesce(p_menus,''),"สถานะ"=p_status,
      "PIN"=case when coalesce(p_pin,'')<>'' then crypt(p_pin,gen_salt('bf')) else "PIN" end,
      pin_updated_at=case when coalesce(p_pin,'')<>'' then now() else pin_updated_at end
    where "รหัสผู้ใช้"=p_id;
    if not found then return json_build_object('success',false,'message','ไม่พบผู้ใช้'); end if;
  end if;
  return json_build_object('success',true);
end $$;

create or replace function admin_set_status(p_admin_pin text,p_id text,p_status text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if p_status not in ('active','pending','suspended') then return json_build_object('success',false,'message','สถานะไม่ถูกต้อง'); end if;
  update "ผู้ใช้งานระบบ" set "สถานะ"=p_status where "รหัสผู้ใช้"=p_id;
  return json_build_object('success',found);
end $$;

create or replace function admin_set_setting(p_admin_pin text,p_key text,p_value text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if p_key not in ('registration_open','announcement','app_name','cat_finance_income','cat_finance_expense','cat_directory') then
    return json_build_object('success',false,'message','ไม่อนุญาตให้แก้ค่านี้'); end if;
  insert into app_settings values (p_key,coalesce(p_value,'')) on conflict (key) do update set value=excluded.value;
  return json_build_object('success',true);
end $$;

create or replace function get_public_settings() returns json
language sql security definer set search_path = public as $$
  select json_build_object('announcement',coalesce((select value from app_settings where key='announcement'),''),
    'registration_open',coalesce((select value from app_settings where key='registration_open'),'true'),
    'cat_finance_income',(select value from app_settings where key='cat_finance_income'),
    'cat_finance_expense',(select value from app_settings where key='cat_finance_expense'),
    'cat_directory',(select value from app_settings where key='cat_directory'))
$$;

create or replace function admin_delete_row(p_admin_pin text,p_table text,p_id text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_t text; v_c text; n int;
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  case p_table
    when 'BOARD' then v_t:='กระดานภารกิจทั่วไป'; v_c:='รหัสงาน';
    when 'MISSIONS' then v_t:='ภารกิจกู้ภัย'; v_c:='รหัสภารกิจ';
    when 'COOKING' then v_t:='คิวทำกับข้าว'; v_c:='รหัสคิว';
    when 'FINANCE' then v_t:='บัญชีรายรับรายจ่าย'; v_c:='รหัสรายการ';
    when 'SUMMARY' then v_t:='สรุปผลการดำเนินงาน'; v_c:='รหัสสรุป';
    when 'DIRECTORY' then v_t:='รายชื่อเครือข่าย'; v_c:='รหัสรายชื่อ';
    else return json_build_object('success',false,'message','ไม่พบตาราง');
  end case;
  execute format('delete from %I where %I = $1', v_t, v_c) using p_id;
  get diagnostics n = row_count;
  if n=0 then return json_build_object('success',false,'message','ไม่พบรายการที่จะลบ'); end if;
  return json_build_object('success',true);
end $$;

create or replace function admin_clear_logs(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  delete from "ประวัติการใช้งาน_Log" where true;
  return json_build_object('success',true);
end $$;

create or replace function admin_send_broadcast(p_admin_pin text,p_level text,p_title text,p_message text,p_sender text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if p_level not in ('urgent','warning','info') or coalesce(trim(p_message),'')='' then return json_build_object('success',false,'message','ข้อมูลไม่ครบ'); end if;
  insert into urgent_broadcasts(level,title,message,sender) values (p_level,trim(p_title),trim(p_message),coalesce(nullif(trim(p_sender),''),'ศูนย์ประสานงาน'));
  return json_build_object('success',true);
end $$;

create or replace function admin_list_broadcasts(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'list',coalesce((select json_agg(b) from (select * from urgent_broadcasts order by id desc limit 50) b),'[]'::json));
end $$;

create or replace function admin_delete_broadcast(p_admin_pin text,p_id bigint) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  delete from urgent_broadcasts where id=p_id;
  return json_build_object('success',true);
end $$;

create or replace function admin_reset_pin(p_admin_pin text,p_id text,p_new_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if coalesce(p_new_pin,'') !~ '^\d{4,6}$' then return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  update "ผู้ใช้งานระบบ" set "PIN"=crypt(p_new_pin,gen_salt('bf')), pin_updated_at=now() where "รหัสผู้ใช้"=p_id;
  return json_build_object('success',found);
end $$;

create or replace function admin_delete_user(p_admin_pin text,p_id text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  delete from "ผู้ใช้งานระบบ" where "รหัสผู้ใช้"=p_id;
  return json_build_object('success',true);
end $$;

create or replace function admin_list_logs(p_admin_pin text,p_limit int default 200) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'logs',coalesce((select json_agg(x) from (select "วันเวลา" t,"ผู้ใช้งาน" u,"เมนู" m,"การกระทำ" a,"รายละเอียด" d
    from "ประวัติการใช้งาน_Log" order by id desc limit least(coalesce(p_limit,200),500)) x),'[]'::json));
end $$;

create or replace function admin_get_settings(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'settings',coalesce((select json_object_agg(key,value) from app_settings where key<>'admin_pin_hash'),'{}'::json));
end $$;

create or replace function admin_change_admin_pin(p_admin_pin text,p_new text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if length(coalesce(p_new,''))<8 then return json_build_object('success',false,'message','รหัสแอดมินใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร'); end if;
  if position('|' in p_new)>0 then return json_build_object('success',false,'message','รหัสแอดมินห้ามมีอักขระ |'); end if;
  update app_settings set value=crypt(p_new,gen_salt('bf')) where key='admin_pin_hash';
  return json_build_object('success',true);
end $$;



-- ลบรายการจากหน้าแอป (สมาชิก) ผ่านฟังก์ชัน — เลี่ยง error "column ภารกิจกู้ภัย.รห... does not exist" ที่เกิดจากการลบตรงผ่าน REST
create or replace function delete_record(p_table text,p_id text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_t text; v_c text; n int;
begin
  case p_table
    when 'BOARD' then v_t:='กระดานภารกิจทั่วไป'; v_c:='รหัสงาน';
    when 'MISSIONS' then v_t:='ภารกิจกู้ภัย'; v_c:='รหัสภารกิจ';
    when 'COOKING' then v_t:='คิวทำกับข้าว'; v_c:='รหัสคิว';
    when 'FINANCE' then v_t:='บัญชีรายรับรายจ่าย'; v_c:='รหัสรายการ';
    when 'SUMMARY' then v_t:='สรุปผลการดำเนินงาน'; v_c:='รหัสสรุป';
    when 'DIRECTORY' then v_t:='รายชื่อเครือข่าย'; v_c:='รหัสรายชื่อ';
    else return json_build_object('success',false,'message','ไม่พบตาราง');
  end case;
  execute format('delete from %I where %I = $1', v_t, v_c) using p_id;
  get diagnostics n = row_count;
  if n=0 then return json_build_object('success',false,'message','ไม่พบรายการที่จะลบ'); end if;
  return json_build_object('success',true);
end $$;
grant execute on function delete_record(text,text) to anon;

-- is_admin ใช้ภายในฟังก์ชันอื่นเท่านั้น: ไม่เปิดให้ anon เรียกตรง (กันเดารหัสแอดมิน)
revoke execute on function is_admin(text) from public, anon, authenticated;

-- รหัสแอดมินหลักเริ่มต้น = CHANGE_ME_123 ** เปลี่ยนทันทีที่หน้าแอดมิน > ตั้งค่า (หรือ SQL ด้านล่าง) **
-- update app_settings set value = extensions.crypt('รหัสใหม่ของคุณ', extensions.gen_salt('bf')) where key='admin_pin_hash';
insert into app_settings values ('admin_pin_hash', extensions.crypt('CHANGE_ME_123', extensions.gen_salt('bf'))) on conflict do nothing;

-- ถ้ามีผู้ใช้เก่าที่ PIN เป็นตัวเลขธรรมดา ให้รัน (ครั้งเดียว):
-- update "ผู้ใช้งานระบบ" set "PIN"=extensions.crypt("PIN", extensions.gen_salt('bf')) where "PIN" !~ '^\$2';

-- ===== Realtime: เปิดให้ทุกตารางที่แอปฟัง (เดิมเปิดแค่ urgent_broadcasts จึงไม่มีแจ้งเตือนภารกิจใหม่/รีเฟรชสด) =====
do $$ declare t text; begin
  foreach t in array array['กระดานภารกิจทั่วไป','ภารกิจกู้ภัย','คิวทำกับข้าว','บัญชีรายรับรายจ่าย','สรุปผลการดำเนินงาน','รายชื่อเครือข่าย','urgent_broadcasts'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop; end $$;

-- ===== Storage: bucket photos (public) =====
insert into storage.buckets(id,name,public) values('photos','photos',true) on conflict (id) do update set public=true;
drop policy if exists "photos_upload" on storage.objects;
create policy "photos_upload" on storage.objects for insert to anon with check (bucket_id='photos');
drop policy if exists "photos_read" on storage.objects;
create policy "photos_read" on storage.objects for select to anon using (bucket_id='photos');

-- ตรวจเบอร์โทรซ้ำ (ถ้ามีผลลัพธ์ ให้ลบแถวที่ไม่ใช้ที่หน้าแอดมิน > ผู้ใช้ แล้วรันไฟล์นี้ใหม่)
-- select norm_phone("เบอร์โทร") as เบอร์, count(*) as จำนวน, string_agg("รหัสผู้ใช้"||' '||"ชื่อ-นามสกุล", ' | ') as ผู้ใช้
--   from "ผู้ใช้งานระบบ" group by 1 having count(*)>1;
