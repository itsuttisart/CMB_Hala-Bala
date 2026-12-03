-- check-login.sql : รันทั้งไฟล์ แล้วรันบรรทัด select ท้ายไฟล์ (แก้เบอร์/PIN เป็นของสมาชิกที่เข้าไม่ได้)
create or replace function cmb_selftest(p_phone text, p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare t_reg json; t_login json; v_real int; v_match int; v_adm boolean;
begin
  t_reg := register_user('ทดสอบระบบ','0990000001','123456','');
  t_login := login_user('0990000001','123456');
  delete from "ผู้ใช้งานระบบ" where norm_phone("เบอร์โทร")=norm_phone('0990000001');
  select count(*), count(*) filter (where "PIN" ~ '^\$2' and "PIN"=crypt(coalesce(p_pin,''),"PIN"))
    into v_real, v_match from "ผู้ใช้งานระบบ" where norm_phone("เบอร์โทร")=norm_phone(p_phone);
  select exists(select 1 from app_settings where key='admin_pin_hash') into v_adm;
  return json_build_object('1_register_works',t_reg->>'success','2_login_works',t_login->>'success',
    '3_phone_rows_found',v_real,'4_pin_matches',v_match,'5_master_admin_hash_exists',v_adm,
    '6_login_user_result',login_user(p_phone,p_pin)->>'message');
end $$;
revoke execute on function cmb_selftest(text,text) from public, anon;

select cmb_selftest('0812345678','1234');
