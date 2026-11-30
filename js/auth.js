/** auth.js — สมาชิก/แอดมิน ผ่าน Supabase RPC (PIN เก็บ hash ฝั่งฐานข้อมูล) */
import { supabase } from "./supabase-client.js";
import { displayPhone } from "./utils.js";
import { logAction } from "./api.js";

let currentUser = null;
export const getCurrentUser = () => currentUser;

export function setCurrentUser(user) {
  currentUser = user;
  if (user) localStorage.setItem("cmb_user", JSON.stringify(user));
  else localStorage.removeItem("cmb_user");
}

export function loadUserFromStorage() {
  try {
    const raw = localStorage.getItem("cmb_user");
    if (raw) currentUser = JSON.parse(raw);
  } catch (e) {}
  return currentUser;
}

async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { success: false, message: error.message };
  return data;
}

function finish(res, action) {
  if (!res.success) return res;
  const user = { ...res.user, phone: displayPhone(res.user.phone) };
  logAction(user.name, user.phone, "ระบบสมาชิก", action, user.role || "");
  return { success: true, user };
}

export async function registerUser(d) {
  const res = await rpc("register_user", {
    p_name: d.name.trim(), p_phone: String(d.phone).trim(),
    p_pin: String(d.pin).trim(), p_role: d.role || ""
  });
  return finish(res, "ลงทะเบียนใหม่");
}

export async function loginUser(phone, pin) {
  const res = await rpc("login_user", { p_phone: String(phone).trim(), p_pin: String(pin).trim() });
  return finish(res, "เข้าสู่ระบบ");
}

export async function getAdminMemberList(adminPin, user) {
  const res = await rpc("admin_list_members", { p_admin_pin: adminPin });
  if (!res.success) return res;
  res.members.forEach(m => (m.phone = displayPhone(m.phone)));
  logAction(user.name, user.phone, "จัดการสมาชิก(Admin)", "เปิดดูรายชื่อ", `จำนวน ${res.members.length} คน`);
  return res;
}

export async function adminResetMemberPin(adminPin, memberId, newPin, user) {
  const res = await rpc("admin_reset_pin", { p_admin_pin: adminPin, p_id: memberId, p_new_pin: newPin });
  if (res.success) logAction(user.name, user.phone, "จัดการสมาชิก(Admin)", "รีเซ็ตรหัส PIN", memberId);
  return res;
}

export function logout() { setCurrentUser(null); }
