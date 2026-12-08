/**
 * realtime.js — อัปเดตข้อมูลสด + แจ้งเตือนภารกิจใหม่ + Broadcast เร่งด่วน
 */
import { supabase } from "./supabase-client.js";
import { TABLES } from "./config.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let channel = null, refreshTimer = null, pollTimer = null, opts = null, wasDown = false;
const BC_KEY = "cmb_last_bc_id";
const BC_TIME_KEY = "cmb_last_bc_at";

// ---------- เสียงเตือน (Web Audio API + WAV fallback) ----------
let audioCtx = null;

function makeBeepWavUrl(freq = 960, durSec = 0.22) {
  const sr = 22050, len = Math.floor(sr * durSec);
  const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + len * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / 200) * Math.min(1, (len - i) / 400);
    v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * freq * (i / sr)) * 0.45 * env * 32767, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return "data:audio/wav;base64," + btoa(bin);
}
const BEEP_WAV = makeBeepWavUrl(980, 0.25);

export async function unlockSound(playTest = false) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state !== "running") await audioCtx.resume();
    }
    if (playTest) await playTones([[0, 880, 0.12], [0.14, 1175, 0.16]]);
  } catch { /* ข้ามถ้าเบราว์เซอร์บล็อก */ }
}

const onGesture = () => { if (!audioCtx || audioCtx.state !== "running") unlockSound(false); };
["pointerdown", "touchstart", "click", "keydown"].forEach(ev =>
  document.addEventListener(ev, onGesture, { passive: true })
);

async function playTones(pattern) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state !== "running") await audioCtx.resume();
      if (audioCtx.state === "running") {
        const t = audioCtx.currentTime;
        pattern.forEach(([delay, freq, dur]) => {
          const o = audioCtx.createOscillator(), g = audioCtx.createGain();
          o.type = "sine"; o.frequency.value = freq;
          g.gain.setValueAtTime(0.0001, t + delay);
          g.gain.exponentialRampToValueAtTime(0.45, t + delay + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
          o.connect(g).connect(audioCtx.destination);
          o.start(t + delay); o.stop(t + delay + dur + 0.02);
        });
        return;
      }
    }
  } catch { /* fallback ด้านล่าง */ }
  try {
    const a = new Audio(BEEP_WAV);
    a.volume = 0.85;
    await a.play();
  } catch { /* ยังไม่ถูกปลดล็อกด้วย gesture */ }
}

const beep = () => playTones([[0, 880, 0.22], [0.28, 880, 0.22]]);
const urgentBeep = () => playTones([
  [0, 960, 0.18], [0.2, 1280, 0.18], [0.4, 960, 0.18],
  [0.7, 960, 0.18], [0.9, 1280, 0.18], [1.1, 960, 0.25]
]);

// ---------- ไซเรนต่อเนื่อง (วนซ้ำจนกดรับทราบ) ----------
let sirenNodes = null;       // { osc, gain, intervalId } หรือ null
let sirenWavTimer = null;    // fallback WAV loop

function stopSiren() {
  if (sirenNodes) {
    try {
      clearInterval(sirenNodes.intervalId);
      sirenNodes.osc.stop();
      sirenNodes.osc.disconnect();
      sirenNodes.gain.disconnect();
    } catch { /* ignore */ }
    sirenNodes = null;
  }
  if (sirenWavTimer) {
    clearInterval(sirenWavTimer);
    sirenWavTimer = null;
  }
}

async function startSiren() {
  stopSiren(); // กันซ้อน
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state !== "running") await audioCtx.resume();
      if (audioCtx.state === "running") {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sawtooth";
        osc.frequency.value = 700;
        gain.gain.value = 0.22;
        osc.connect(gain).connect(audioCtx.destination);
        osc.start();

        // สวิงความถี่ขึ้น-ลงเหมือนไซเรน
        let up = true;
        const intervalId = setInterval(() => {
          if (!sirenNodes) return;
          const now = audioCtx.currentTime;
          const target = up ? 1400 : 600;
          osc.frequency.cancelScheduledValues(now);
          osc.frequency.setValueAtTime(osc.frequency.value, now);
          osc.frequency.linearRampToValueAtTime(target, now + 0.45);
          up = !up;
        }, 480);

        sirenNodes = { osc, gain, intervalId };
        return;
      }
    }
  } catch { /* fallback ด้านล่าง */ }

  // Fallback: เล่นเสียง beep วนซ้ำด้วย Audio element
  const playOnce = () => {
    try {
      const a = new Audio(BEEP_WAV);
      a.volume = 0.9;
      a.play().catch(() => {});
    } catch { /* ignore */ }
  };
  playOnce();
  sirenWavTimer = setInterval(playOnce, 700);
}

// ---------- การแจ้งเตือนของระบบ (แถบแจ้งเตือนของมือถือ) ----------
export const notifyState = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

export async function enableNotifications() {
  await unlockSound(false);
  if (notifyState() === "unsupported") return "unsupported";
  if (Notification.permission === "default") await Notification.requestPermission();
  return notifyState();
}

export async function showSystemNotification(title, body, data = {}) {
  if (notifyState() !== "granted") return false;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body, data, tag: data.tag || "cmb-alert", renotify: true,
        requireInteraction: Boolean(data.requireInteraction),
        icon: "icons/icon-192.png", badge: "icons/icon-192.png", vibrate: [200, 100, 200]
      });
      return true;
    }
    new Notification(title, { body, icon: "icons/icon-192.png", tag: data.tag || "cmb-alert" });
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

  if (document.hidden || !document.hasFocus()) {
    showSystemNotification(title, body, { section: "accept", tag: "mission-" + m["รหัสภารกิจ"] });
  }
  if (!document.hidden && window.Swal) {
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
  const createdAt = b.created_at ? new Date(b.created_at).getTime() : 0;
  const lastId = Number(localStorage.getItem(BC_KEY) || 0);
  const lastAt = Number(localStorage.getItem(BC_TIME_KEY) || 0);

  if (id && id === lastId) return;
  if (id && id < lastId && createdAt <= lastAt) return;
  if (id) localStorage.setItem(BC_KEY, String(id));
  if (createdAt) localStorage.setItem(BC_TIME_KEY, String(createdAt));

  const lvlMap = {
    urgent:  { badge: "🚨 แจ้งเตือนสถานการณ์เร่งด่วน!", icon: "error",   btn: "#dc2626" },
    warning: { badge: "⚠️ แจ้งเตือนเฝ้าระวัง",          icon: "warning", btn: "#d97706" },
    info:    { badge: "📢 ประกาศด่วนจากศูนย์ปฏิบัติการ",   icon: "info",    btn: "#15803d" }
  };
  const cfg = lvlMap[b.level] || lvlMap.urgent;
  const timeStr = b.created_at ? new Date(b.created_at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) : "";

  // เล่นไซเรนต่อเนื่องจนกดรับทราบ
  startSiren();
  navigator.vibrate?.([400, 150, 400, 150, 400, 150, 400]);

  if (document.hidden || !document.hasFocus()) {
    showSystemNotification(`${b.level === "urgent" ? "🚨" : "📢"} ${b.title || "แจ้งเตือนเร่งด่วน"}`, b.message, {
      tag: "urgent-" + (id || Date.now()),
      requireInteraction: true
    });
  }

  if (window.Swal) {
    Swal.fire({
      icon: cfg.icon,
      title: esc(cfg.badge),
      html: `<div class="text-left space-y-2 text-sm">
        <p class="font-bold text-base text-slate-800">${esc(b.title)}</p>
        <p class="text-slate-700 whitespace-pre-line">${esc(b.message)}</p>
        <p class="text-xs text-slate-400 pt-1">จาก: ${esc(b.sender || "ศูนย์ปฏิบัติการ")}${timeStr ? " • เวลา " + esc(timeStr) + " น." : ""}</p>
      </div>`,
      confirmButtonText: "รับทราบ",
      confirmButtonColor: cfg.btn,
      allowOutsideClick: false,
      allowEscapeKey: false,
      heightAuto: false,
      customClass: { popup: "rounded-3xl", confirmButton: "rounded-xl" },
      didClose: () => { stopSiren(); },   // หยุดเสียงเมื่อปิด popup
      willClose: () => { stopSiren(); }   // สำรองอีกชั้น
    }).then(() => {
      stopSiren(); // หยุดแน่นอนหลังกดรับทราบ
    });
  } else {
    // ถ้าไม่มี Swal ให้หยุดเสียงหลัง 30 วินาที (กันดังค้าง)
    setTimeout(stopSiren, 30000);
  }
}

/** ตรวจสอบ Broadcast เร่งด่วนล่าสุด (ย้อนหลัง 12 ชม.) */
export async function checkLatestBroadcast() {
  try {
    const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from("urgent_broadcasts")
      .select("*")
      .gte("created_at", since)
      .order("id", { ascending: false })
      .limit(1);
    if (!error && data?.[0]) alertBroadcast(data[0]);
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
  pollTimer = setInterval(() => { if (!document.hidden) checkLatestBroadcast(); }, 25000);
  document.addEventListener("visibilitychange", onVisible);
  navigator.serviceWorker?.addEventListener("message", onSwMessage);
}

export function stopRealtime() {
  clearTimeout(refreshTimer);
  clearInterval(pollTimer);
  pollTimer = null;
  stopSiren();
  document.removeEventListener("visibilitychange", onVisible);
  navigator.serviceWorker?.removeEventListener("message", onSwMessage);
  if (channel) supabase.removeChannel(channel);
  channel = null; opts = null; wasDown = false;
}
