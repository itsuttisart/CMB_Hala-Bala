/**
 * realtime.js — อัปเดตข้อมูลสด + แจ้งเตือนภารกิจใหม่ + Broadcast เร่งด่วน
 */
import { supabase } from "./supabase-client.js";
import { TABLES } from "./config.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let channel = null, refreshTimer = null, opts = null, wasDown = false;
const BC_KEY = "cmb_last_bc_id";

// ---------- เสียงเตือน ----------
let audioCtx = null;
const unlockAudio = () => {
  try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch { /* ไม่รองรับ */ }
};
["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, unlockAudio, { once: true, passive: true }));

function playTones(pattern) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume?.();
    if (audioCtx.state !== "running") return;
    const t = audioCtx.currentTime;
    pattern.forEach(([delay, freq, dur]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.exponentialRampToValueAtTime(0.35, t + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t + delay); o.stop(t + delay + dur + 0.02);
    });
  } catch { /* เล่นเสียงไม่ได้ ข้ามไป */ }
}

const beep = () => playTones([[0, 880, 0.22], [0.28, 880, 0.22]]);
const urgentBeep = () => playTones([
  [0, 960, 0.18], [0.2, 1280, 0.18], [0.4, 960, 0.18],
  [0.7, 960, 0.18], [0.9, 1280, 0.18], [1.1, 960, 0.25]
]);

// ---------- การแจ้งเตือนของระบบ (แถบแจ้งเตือนของมือถือ) ----------
export const notifyState = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

export async function enableNotifications() {
  if (notifyState() === "unsupported") return "unsupported";
  if (Notification.permission === "default") await Notification.requestPermission();
  return notifyState();
}

export async function showSystemNotification(title, body, data = {}) {
  if (notifyState() !== "granted" || !("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body, data, tag: data.tag || "cmb-alert", renotify: true,
      requireInteraction: Boolean(data.requireInteraction),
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
  const user = opts?.getUser?.();
  if (!user || !canSeeMissions(user)) return;
  if (m["ผู้บันทึก"] && m["ผู้บันทึก"] === user.name) return;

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

// ---------- Broadcast แจ้งเตือนสถานการณ์เร่งด่วน ----------
function alertBroadcast(b) {
  const user = opts?.getUser?.();
  if (!user || !b?.message) return;
  const id = Number(b.id || 0);
  if (id && id <= Number(localStorage.getItem(BC_KEY) || 0)) return;
  if (id) localStorage.setItem(BC_KEY, String(id));

  const lvlMap = {
    urgent:  { badge: "🚨 แจ้งเตือนสถานการณ์เร่งด่วน!", icon: "error",   btn: "#dc2626" },
    warning: { badge: "⚠️ แจ้งเตือนเฝ้าระวัง",          icon: "warning", btn: "#d97706" },
    info:    { badge: "📢 ประกาศด่วนจากศูนย์ปฏิบัติการ",   icon: "info",    btn: "#15803d" }
  };
  const cfg = lvlMap[b.level] || lvlMap.urgent;
  const title = `${cfg.badge}`;
  const timeStr = b.created_at ? new Date(b.created_at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) : "";
  const fullBody = `${b.title || ""}\n${b.message}`;

  urgentBeep();
  navigator.vibrate?.([400, 150, 400, 150, 400]);

  if (document.hidden) {
    showSystemNotification(`${b.level === "urgent" ? "🚨" : "📢"} ${b.title || "แจ้งเตือนเร่งด่วน"}`, b.message, {
      tag: "urgent-" + (id || Date.now()),
      requireInteraction: true
    });
  }

  if (window.Swal) {
    Swal.fire({
      icon: cfg.icon,
      title: esc(title),
      html: `<div class="text-left space-y-2 text-sm">
        <p class="font-bold text-base text-slate-800">${esc(b.title)}</p>
        <p class="text-slate-700 whitespace-pre-line">${esc(b.message)}</p>
        <p class="text-xs text-slate-400 pt-1">จาก: ${esc(b.sender || "ศูนย์ปฏิบัติการ")}${timeStr ? " • เวลา " + esc(timeStr) + " น." : ""}</p>
      </div>`,
      confirmButtonText: "รับทราบ",
      confirmButtonColor: cfg.btn,
      allowOutsideClick: false,
      heightAuto: false,
      customClass: { popup: "rounded-3xl", confirmButton: "rounded-xl" }
    });
  }
}

/** ตรวจสอบ Broadcast เร่งด่วนล่าสุด (ย้อนหลัง 12 ชม.) เผื่อผู้ใช้เพิ่งเปิดแอปหลังส่งประกาศ */
export async function checkLatestBroadcast() {
  try {
    const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
    const { data } = await supabase
      .from("urgent_broadcasts")
      .select("*")
      .gte("created_at", since)
      .order("id", { ascending: false })
      .limit(1);
    if (data?.[0]) alertBroadcast(data[0]);
  } catch (e) {
    console.warn("Broadcast check error:", e);
  }
}

// ---------- ช่องทางสด ----------
function setLive(ok) {
  const el = document.getElementById("liveDot");
  if (!el) return;
  el.classList.toggle("bg-emerald-300", ok);
  el.classList.toggle("bg-amber-400", !ok);
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => opts?.onChange?.(), 700);
}

const onVisible = () => {
  if (!document.hidden && opts) {
    scheduleRefresh();
    checkLatestBroadcast();
  }
};
const onSwMessage = e => { if (e.data?.type === "open-section" && e.data.section) opts?.onOpenSection?.(e.data.section); };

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
  channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "urgent_broadcasts" }, p => {
    alertBroadcast(p.new || {});
  });
  channel.subscribe(status => {
    if (status === "SUBSCRIBED") { setLive(true); if (wasDown) { wasDown = false; scheduleRefresh(); checkLatestBroadcast(); } }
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
