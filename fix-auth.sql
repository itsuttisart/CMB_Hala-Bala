-- 1) ตรวจตารางผู้ใช้ (ดูว่ามีคอลัมน์ครบ และ PIN ขึ้นต้นด้วย $2 = hash แล้ว)
-- select "ชื่อ-นามสกุล","เบอร์โทร",left("PIN",4) as pin_prefix from "ผู้ใช้งานระบบ";

-- 2) แก้ฟังก์ชัน (รันทั้งหมดนี้)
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
  insert into "ผู้ใช้งานระบบ"("รหัสผู้ใช้","ชื่อ-นามสกุล","เบอร์โทร","PIN","ตำแหน่ง/สังกัด","วันที่สมัคร")
  values (v_id, trim(p_name), trim(p_phone), crypt(p_pin, gen_salt('bf')), v_role, to_char(now() at time zone 'Asia/Bangkok','YYYY-MM-DD'));
  return json_build_object('success',true,'user',json_build_object('id',v_id,'name',trim(p_name),'phone',trim(p_phone),'role',v_role));
end $$;

create or replace function login_user(p_phone text,p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  select * into r from "ผู้ใช้งานระบบ"
   where norm_phone("เบอร์โทร")=norm_phone(p_phone)
     and case when "PIN" ~ '^\$2' then "PIN" = crypt(coalesce(p_pin,''),"PIN") else false end limit 1;
  if not found then return json_build_object('success',false,'message','เบอร์โทรศัพท์หรือรหัส PIN ไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'user',json_build_object('id',r."รหัสผู้ใช้",'name',r."ชื่อ-นามสกุล",
    'phone',r."เบอร์โทร",'role',r."ตำแหน่ง/สังกัด"));
end $$;

-- 3) ถ้ามีผู้ใช้เก่า PIN ยังเป็นตัวเลขธรรมดา ให้แปลงเป็น hash (รันครั้งเดียว)
update "ผู้ใช้งานระบบ" set "PIN"=extensions.crypt("PIN", extensions.gen_salt('bf')) where "PIN" !~ '^\$2';
