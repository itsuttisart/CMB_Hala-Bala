-- รันใน Supabase SQL Editor (ต่อจาก supabase.sql / fix-auth.sql)
alter table "ผู้ใช้งานระบบ"
  add column if not exists "สิทธิ์" text default 'member',      -- member | viewer(ดูอย่างเดียว)
  add column if not exists "เมนูที่เข้าได้" text default '',      -- เช่น board,finance (ว่าง = ทุกเมนู)
  add column if not exists "สถานะ" text default 'active';        -- active | suspended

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
  insert into "ผู้ใช้งานระบบ"("รหัสผู้ใช้","ชื่อ-นามสกุล","เบอร์โทร","PIN","ตำแหน่ง/สังกัด","วันที่สมัคร")
  values (v_id, trim(p_name), trim(p_phone), crypt(p_pin, gen_salt('bf')), v_role, to_char(now() at time zone 'Asia/Bangkok','YYYY-MM-DD'));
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
  if coalesce(r."สถานะ",'active')='suspended' then return json_build_object('success',false,'message','บัญชีนี้ถูกระงับ กรุณาติดต่อแอดมิน'); end if;
  return json_build_object('success',true,'user',json_build_object('id',r."รหัสผู้ใช้",'name',r."ชื่อ-นามสกุล",
    'phone',r."เบอร์โทร",'role',r."ตำแหน่ง/สังกัด",'level',coalesce(r."สิทธิ์",'member'),'menus',coalesce(r."เมนูที่เข้าได้",'')));
end $$;

create or replace function admin_list_members(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'members',coalesce((select json_agg(json_build_object(
    'id',"รหัสผู้ใช้",'name',"ชื่อ-นามสกุล",'phone',"เบอร์โทร",'role',"ตำแหน่ง/สังกัด",'level',coalesce("สิทธิ์",'member'),
    'menus',coalesce("เมนูที่เข้าได้",''),'status',coalesce("สถานะ",'active'),'registeredAt',"วันที่สมัคร") order by created_at desc) from "ผู้ใช้งานระบบ"),'[]'::json));
end $$;

create or replace function admin_save_user(p_admin_pin text,p_id text,p_name text,p_phone text,p_role text,p_level text,p_menus text,p_status text,p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if coalesce(trim(p_name),'')='' or norm_phone(p_phone)='' then return json_build_object('success',false,'message','กรุณากรอกชื่อและเบอร์โทร'); end if;
  if p_level not in ('member','viewer') or p_status not in ('active','suspended') then return json_build_object('success',false,'message','ค่าสิทธิ์/สถานะไม่ถูกต้อง'); end if;
  if coalesce(p_pin,'')<>'' and p_pin !~ '^\d{4,6}$' then return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  if exists(select 1 from "ผู้ใช้งานระบบ" where norm_phone("เบอร์โทร")=norm_phone(p_phone) and "รหัสผู้ใช้" is distinct from nullif(p_id,'')) then
    return json_build_object('success',false,'message','เบอร์โทรนี้มีในระบบแล้ว'); end if;
  if coalesce(p_id,'')='' then
    if coalesce(p_pin,'')='' then return json_build_object('success',false,'message','กรุณาตั้ง PIN'); end if;
    insert into "ผู้ใช้งานระบบ"("รหัสผู้ใช้","ชื่อ-นามสกุล","เบอร์โทร","PIN","ตำแหน่ง/สังกัด","วันที่สมัคร","สิทธิ์","เมนูที่เข้าได้","สถานะ")
    values ('USR-'||substr(replace(gen_random_uuid()::text,'-',''),1,8), trim(p_name), trim(p_phone), crypt(p_pin,gen_salt('bf')),
      coalesce(nullif(trim(p_role),''),'อาสาสมัครเครือข่าย'), to_char(now() at time zone 'Asia/Bangkok','YYYY-MM-DD'), p_level, coalesce(p_menus,''), p_status);
  else
    update "ผู้ใช้งานระบบ" set "ชื่อ-นามสกุล"=trim(p_name),"เบอร์โทร"=trim(p_phone),"ตำแหน่ง/สังกัด"=p_role,"สิทธิ์"=p_level,
      "เมนูที่เข้าได้"=coalesce(p_menus,''),"สถานะ"=p_status,"PIN"=case when coalesce(p_pin,'')<>'' then crypt(p_pin,gen_salt('bf')) else "PIN" end
    where "รหัสผู้ใช้"=p_id;
    if not found then return json_build_object('success',false,'message','ไม่พบผู้ใช้'); end if;
  end if;
  return json_build_object('success',true);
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

create or replace function admin_set_setting(p_admin_pin text,p_key text,p_value text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if p_key not in ('registration_open','announcement','app_name') then return json_build_object('success',false,'message','ไม่อนุญาตให้แก้ค่านี้'); end if;
  insert into app_settings values (p_key,coalesce(p_value,'')) on conflict (key) do update set value=excluded.value;
  return json_build_object('success',true);
end $$;

create or replace function admin_change_admin_pin(p_admin_pin text,p_new text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if length(coalesce(p_new,''))<8 then return json_build_object('success',false,'message','รหัสแอดมินใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร'); end if;
  update app_settings set value=crypt(p_new,gen_salt('bf')) where key='admin_pin_hash';
  return json_build_object('success',true);
end $$;

create or replace function get_public_settings() returns json
language sql security definer set search_path = public as $$
  select json_build_object('announcement',coalesce((select value from app_settings where key='announcement'),''),
    'registration_open',coalesce((select value from app_settings where key='registration_open'),'true'))
$$;
