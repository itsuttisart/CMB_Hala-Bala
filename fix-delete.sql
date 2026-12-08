-- รันไฟล์นี้ไฟล์เดียวใน Supabase SQL Editor (ถ้าไม่อยากรัน setup-all.sql ใหม่)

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
