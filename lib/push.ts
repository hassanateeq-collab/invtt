import { pushSubscribe, pushUnsubscribe } from "@/lib/api";

const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC ?? "";

export function pushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
export function pushPermission(): NotificationPermission | "unsupported" {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

function urlB64ToUint8Array(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const base64 = (b64 + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  try { return await navigator.serviceWorker.register("/sw.js"); }
  catch { return null; }
}

// Request permission + subscribe + store on the server. Must be called from a user gesture.
export async function enablePush(): Promise<{ ok: boolean; reason?: string }> {
  if (!pushSupported()) return { ok: false, reason: "This browser does not support notifications." };
  if (!VAPID_PUBLIC) return { ok: false, reason: "Push not configured." };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, reason: "Notifications were blocked. Allow them in your browser/site settings." };
  const reg = (await navigator.serviceWorker.getRegistration()) || (await registerSW());
  if (!reg) return { ok: false, reason: "Could not start the notification service." };
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC) });
  }
  const j = sub.toJSON();
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return { ok: false, reason: "Subscription failed." };
  await pushSubscribe({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent });
  return { ok: true };
}

export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) { try { await pushUnsubscribe(sub.endpoint); } catch { /* ignore */ } await sub.unsubscribe(); }
}

// ---- Loud in-app alert sound ----------------------------------------------
let ac: AudioContext | null = null;
export function primeAudio() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ac) ac = new Ctx();
    if (ac.state === "suspended") ac.resume();
  } catch { /* ignore */ }
}
export function ring(times = 3) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ac) ac = new Ctx();
    if (ac.state === "suspended") ac.resume();
    const ctx = ac;
    const now = ctx.currentTime;
    const notes = [880, 1320, 1760]; // A5, E6, A6 — bright + attention-grabbing
    for (let r = 0; r < times; r++) {
      const base = now + r * 0.55;
      notes.forEach((f, i) => {
        const t = base + i * 0.1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.9, t + 0.02); // loud
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.24);
      });
    }
  } catch { /* ignore */ }
  try { if ("vibrate" in navigator) navigator.vibrate([300, 120, 300, 120, 300]); } catch { /* ignore */ }
}
