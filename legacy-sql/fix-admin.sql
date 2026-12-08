-- fix-admin.sql : รันทั้งไฟล์ 1 ครั้งใน Supabase SQL Editor (หลัง supabase.sql / fix-auth.sql / admin-upgrade.sql) รันซ้ำได้
alter table "ผู้ใช้งานระบบ"
  add column if not exists "สิทธิ์" text default 'member',
  add column if not exists "เมนูที่เข้าได้" text default '',
  add column if not exists "สถานะ" text default 'active',
  add column if not exists pin_updated_at timestamptz;


-- 0) ลบฟังก์ชันเดิมชื่อเดียวกันทุกแบบก่อน (กัน error 42P13 จากชื่อพารามิเตอร์ไม่ตรงของเก่า)
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('admin_list_members','admin_save_user','admin_set_status','admin_set_setting','get_public_settings',
      'admin_delete_row','admin_clear_logs','admin_send_broadcast','admin_list_broadcasts','admin_delete_broadcast','admin_reset_pin')
  loop execute 'drop function if exists '||r.sig; end loop; end $$;

-- 1) RLS: สร้าง policy ใหม่ให้ครบทุกตาราง (รวม DELETE) -> แก้ลบภารกิจไม่ได้
do $$ declare t text; begin
  foreach t in array array['กระดานภารกิจทั่วไป','ภารกิจกู้ภัย','คิวทำกับข้าว','บัญชีรายรับรายจ่าย','สรุปผลการดำเนินงาน','รายชื่อเครือข่าย'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "anon_all" on %I', t);
    execute format('create policy "anon_all" on %I for all to anon using (true) with check (true)', t);
  end loop; end $$;

-- 2) is_admin: รองรับทั้งรหัสหลัก และ "เบอร์|PIN" ของผู้ใช้สิทธิ์ admin (เดิมรองรับแค่รหัสหลัก -> เข้าแอดมินด้วยเบอร์ไม่ได้)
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

-- 3) รายชื่อสมาชิก (เพิ่ม status/has_pin/pin_updated_at ตามที่ admin.js ใช้)
create or replace function admin_list_members(p_admin_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  return json_build_object('success',true,'members',coalesce((select json_agg(json_build_object(
    'id',"รหัสผู้ใช้",'name',"ชื่อ-นามสกุล",'phone',"เบอร์โทร",'role',"ตำแหน่ง/สังกัด",'level',coalesce("สิทธิ์",'member'),
    'menus',coalesce("เมนูที่เข้าได้",''),'status',coalesce("สถานะ",'active'),'registeredAt',"วันที่สมัคร",
    'has_pin',("PIN" is not null and "PIN"<>''),'pin_updated_at',to_char(pin_updated_at at time zone 'Asia/Bangkok','YYYY-MM-DD HH24:MI'))
    order by created_at desc) from "ผู้ใช้งานระบบ"),'[]'::json));
end $$;

-- 4) บันทึกผู้ใช้ (รองรับสิทธิ์ admin และสถานะ pending)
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

-- 5) ตั้งค่า: อนุญาตคีย์หมวดหมู่ (cat_*) และส่งค่าหมวดหมู่ให้หน้าแอป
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

-- 6) ลบข้อมูลจากหน้าแอดมิน (ทุกตาราง) + ล้าง Log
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

-- 7) Broadcast เร่งด่วน (ตารางนี้ไม่เคยถูกสร้าง ทั้งที่ realtime.js / admin.js เรียกใช้)
create table if not exists urgent_broadcasts(
  id bigserial primary key, level text default 'urgent', title text, message text not null, sender text, created_at timestamptz default now());
alter table urgent_broadcasts add column if not exists level text default 'urgent', add column if not exists title text,
  add column if not exists message text, add column if not exists sender text, add column if not exists created_at timestamptz default now();
alter table urgent_broadcasts enable row level security;
drop policy if exists "bc_read" on urgent_broadcasts;
create policy "bc_read" on urgent_broadcasts for select to anon using (true);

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

do $$ begin alter publication supabase_realtime add table urgent_broadcasts; exception when others then null; end $$;

-- 8) รีเซ็ต PIN โดยแอดมิน (บันทึกเวลาเปลี่ยน PIN ด้วย) — PIN เก็บแบบ hash ดูย้อนหลังไม่ได้ ใช้การรีเซ็ตแทน
create or replace function admin_reset_pin(p_admin_pin text,p_id text,p_new_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin(p_admin_pin) then return json_build_object('success',false,'message','รหัสผ่านแอดมินไม่ถูกต้อง'); end if;
  if coalesce(p_new_pin,'') !~ '^\d{4,6}$' then return json_build_object('success',false,'message','PIN ต้องเป็นตัวเลข 4-6 หลัก'); end if;
  update "ผู้ใช้งานระบบ" set "PIN"=crypt(p_new_pin,gen_salt('bf')), pin_updated_at=now() where "รหัสผู้ใช้"=p_id;
  return json_build_object('success',found);
end $$;
