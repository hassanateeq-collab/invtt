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
// A single bell "strike": a fundamental plus inharmonic partials with a long exponential decay.
function strike(ctx: AudioContext, t: number, fundamental: number, gainScale = 1) {
  // bell-like inharmonic partials (ratio, relative loudness)
  const partials: [number, number][] = [[1, 1], [2.0, 0.6], [2.76, 0.45], [5.4, 0.25], [8.1, 0.12]];
  partials.forEach(([ratio, amp]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(fundamental * ratio, t);
    const peak = 0.9 * amp * gainScale;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.006); // fast attack
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);                   // long ring-out
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t); osc.stop(t + 1.7);
  });
}
export function ring(times = 2) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ac) ac = new Ctx();
    if (ac.state === "suspended") ac.resume();
    const ctx = ac;
    const now = ctx.currentTime;
    for (let r = 0; r < times; r++) strike(ctx, now + r * 0.6, 880, 1); // "ding-dong" double chime
  } catch { /* ignore */ }
  try { if ("vibrate" in navigator) navigator.vibrate([250, 150, 250]); } catch { /* ignore */ }
}
