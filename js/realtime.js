/**
 * realtime.js — อัปเดตข้อมูลสด + แจ้งเตือนเมื่อมีคนแจ้งภารกิจใหม่
 * -----------------------------------------------------
 * ใช้ Supabase Realtime (postgres_changes) ซึ่งต้องรัน upgrade-v3.sql ข้อ 5 ก่อน
 * ทำงานตราบที่แอปเปิดอยู่ (รวมถึงอยู่เบื้องหลังชั่วคราว) — ถ้าปิดแอป/ล็อกจอนาน ๆ
 * ระบบปฏิบัติการจะตัดการเชื่อมต่อ ต้องใช้ Web Push ซึ่งต้องมีเซิร์ฟเวอร์ส่งเพิ่ม
 */
import { supabase } from "./supabase-client.js";
import { TABLES } from "./config.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let channel = null, refreshTimer = null, opts = null, wasDown = false;

// ---------- เสียงเตือน (ต้องมีการแตะหน้าจอครั้งแรกก่อน เบราว์เซอร์จึงอนุญาตให้เล่นเสียง) ----------
let audioCtx = null;
const unlockAudio = () => {
  try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch { /* ไม่รองรับ */ }
};
["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, unlockAudio, { once: true, passive: true }));

function beep() {
  try {
    if (!audioCtx || audioCtx.state !== "running") return;
    const t = audioCtx.currentTime;
    [0, 0.28].forEach(d => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.3, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22);
      o.connect(g).connect(audioCtx.destination);
      o.start(t + d); o.stop(t + d + 0.24);
    });
  } catch { /* เล่นเสียงไม่ได้ ข้ามไป */ }
}

// ---------- การแจ้งเตือนของระบบ (แถบแจ้งเตือนของมือถือ) ----------
export const notifyState = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

export async function enableNotifications() {
  if (notifyState() === "unsupported") return "unsupported";
  if (Notification.permission === "default") await Notification.requestPermission();
  return notifyState();
}

/** แสดงแจ้งเตือนผ่าน service worker (ใช้ new Notification() ตรง ๆ ไม่ได้บน Android) */
export async function showSystemNotification(title, body, data = {}) {
  if (notifyState() !== "granted" || !("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body, data, tag: data.tag || "cmb-alert", renotify: true,
      icon: "icons/icon-192.png", badge: "icons/icon-192.png", vibrate: [200, 100, 200]
    });
    return true;
  } catch (e) { console.warn("Notification error:", e); return false; }
}

// ---------- แจ้งเหตุใหม่ ----------
function canSeeMissions(user) {
  const menus = (user?.menus || "").split(",").filter(Boolean);
  return !menus.length || menus.includes("report") || menus.includes("accept");
}

function alertNewMission(m) {
  const user = opts.getUser();
  if (!user || !canSeeMissions(user)) return;
  if (m["ผู้บันทึก"] && m["ผู้บันทึก"] === user.name) return;   // ไม่แจ้งเตือนคนที่เป็นคนแจ้งเอง

  const flag = m["ระดับวง"] || "🚨", village = m["พื้นที่/หมู่บ้าน"] || "-";
  const detail = String(m["รายละเอียด"] || "").trim().slice(0, 90);
  const title = `${flag} แจ้งภารกิจใหม่`;
  const body = detail ? `${village} • ${detail}` : village;

  beep();
  navigator.vibrate?.([200, 100, 200]);

  if (document.hidden) {
    showSystemNotification(title, body, { section: "accept", tag: "mission-" + m["รหัสภารกิจ"] });
  } else if (window.Swal) {
    Swal.fire({
      toast: true, position: "top", icon: "warning", title: esc(title), text: body,
      showConfirmButton: false, timer: 12000, timerProgressBar: true, heightAuto: false,
      didOpen: el => { el.style.cursor = "pointer"; el.addEventListener("click", () => { Swal.close(); opts.onOpenSection?.("accept"); }); }
    });
  }
}

// ---------- ช่องทางสด ----------
/** จุดสถานะข้างชื่อแอป: เขียว = เชื่อมต่อสด, เหลือง = หลุดการเชื่อมต่อ */
function setLive(ok) {
  const el = document.getElementById("liveDot");
  if (!el) return;
  el.classList.toggle("bg-emerald-300", ok);
  el.classList.toggle("bg-amber-400", !ok);
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => opts?.onChange?.(), 700);   // รวมหลายเหตุการณ์ที่มาติดกันให้โหลดครั้งเดียว
}

const onVisible = () => { if (!document.hidden && opts) scheduleRefresh(); };
const onSwMessage = e => { if (e.data?.type === "open-section" && e.data.section) opts?.onOpenSection?.(e.data.section); };

/**
 * เริ่มรับข้อมูลสด
 * @param {{getUser:()=>object, onChange:()=>void, onOpenSection?:(id:string)=>void}} o
 */
export function startRealtime(o) {
  if (channel) return;
  opts = o;
  channel = supabase.channel("cmb-live");
  const watched = [TABLES.MISSIONS, TABLES.BOARD, TABLES.COOKING, TABLES.FINANCE, TABLES.SUMMARY, TABLES.DIRECTORY];
  for (const table of watched) {
    channel.on("postgres_changes", { event: "*", schema: "public", table }, p => {
      if (table === TABLES.MISSIONS && p.eventType === "INSERT") alertNewMission(p.new || {});
      scheduleRefresh();
    });
  }
  channel.subscribe(status => {
    if (status === "SUBSCRIBED") { setLive(true); if (wasDown) { wasDown = false; scheduleRefresh(); } }
    else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) { wasDown = true; setLive(false); }
  });
  document.addEventListener("visibilitychange", onVisible);
  navigator.serviceWorker?.addEventListener("message", onSwMessage);
}

export function stopRealtime() {
  clearTimeout(refreshTimer);
  document.removeEventListener("visibilitychange", onVisible);
  navigator.serviceWorker?.removeEventListener("message", onSwMessage);
  if (channel) supabase.removeChannel(channel);
  channel = null; opts = null; wasDown = false;
}
