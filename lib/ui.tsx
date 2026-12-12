"use client";
import { X, Bell, BellRing } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { enablePush, ring, primeAudio, pushPermission, registerSW } from "@/lib/push";

export const money = (n: number | null | undefined) => "Rs " + Math.round(Number(n) || 0).toLocaleString();
export const num = (n: number | null | undefined) => (Number(n) || 0).toLocaleString();
export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + ", " +
    d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
}

// Local date (YYYY-MM-DD) and HH:MM in the configured timezone
export function localToday(tz: string) {
  try { return new Date().toLocaleDateString("en-CA", { timeZone: tz }); } catch { return new Date().toISOString().slice(0, 10); }
}
export function localHM(tz: string) {
  try { return new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour12: false }).slice(0, 5); }
  catch { return new Date().toTimeString().slice(0, 5); }
}
// "11:00" -> "11:00 am", "13:00" -> "1:00 pm"
export function fmt12(hhmm: string | undefined, fallback = "") {
  const s = hhmm || fallback; const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return s;
  let h = Number(m[1]); const mm = m[2]; const ap = h >= 12 ? "pm" : "am";
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${mm} ${ap}`;
}
// kind: 'req' | 'dispatch'
export function windowOpen(cfg: Record<string, string>, kind: "req" | "dispatch") {
  if (cfg.enforce_windows !== "true") return true;
  const tz = cfg.timezone || "Asia/Karachi";
  const hm = localHM(tz);
  const open = kind === "req" ? cfg.req_open : cfg.dispatch_open;
  const close = kind === "req" ? cfg.req_close : cfg.dispatch_close;
  return !!open && !!close && hm >= open && hm < close;
}

// Requisition lifecycle tracker — shown to everyone
export function ReqTimeline({ r }: { r: {
  status: string; raised_by: string | null; created_at: string;
  decided_at: string | null; ready_at: string | null; ready_by: string | null; collected_at: string | null;
  received_by?: string | null; remarks?: string | null; dn?: string | null;
} }) {
  const rejected = r.status === "Rejected";
  const steps: { label: string; at: string | null; done: boolean; bad?: boolean }[] = [
    { label: `Requisition placed${r.raised_by ? ` · ${r.raised_by}` : ""}`, at: r.created_at, done: true },
    rejected
      ? { label: "Rejected by Preha", at: r.decided_at, done: true, bad: true }
      : { label: "Approved by Preha", at: r.decided_at, done: !!r.decided_at },
    { label: `Ready for collection${r.ready_by ? ` · ${r.ready_by}` : ""}`, at: r.ready_at, done: !!r.ready_at },
    { label: `Collected${r.received_by ? ` · ${r.received_by}` : ""}${r.dn ? ` · ${r.dn}` : ""}`, at: r.collected_at, done: !!r.collected_at },
  ];
  const shown = rejected ? steps.slice(0, 2) : steps;
  return (
    <div className="track">
      {shown.map((s, i) => (
        <div className={cx("track-step", s.done && "done", s.bad && "bad")} key={i}>
          <span className="track-dot" />
          <span className="track-lab">{s.label}{s.at ? <span className="track-at"> · {fmtDate(s.at)}</span> : null}</span>
        </div>
      ))}
      {r.remarks ? <div className="track-step"><span className="track-dot" /><span className="track-lab">Remarks: {r.remarks}</span></div> : null}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className={cx("modal", wide && "wide")} onClick={(e) => e.stopPropagation()}>
        <div className="mh">{title}<button onClick={onClose}><X size={18} /></button></div>
        <div className="mb">{children}</div>
        {footer && <div className="mf">{footer}</div>}
      </div>
    </div>
  );
}

// "Install app" button — uses the browser's install prompt when available,
// otherwise shows short instructions (covers iOS Safari / already-installed).
export function InstallApp() {
  const [deferred, setDeferred] = useState<{ prompt: () => void } | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as unknown as { prompt: () => void }); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    try { if (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone) setInstalled(true); } catch { /* ignore */ }
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  if (installed) return null;
  function click() {
    if (deferred) { deferred.prompt(); return; }
    const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    alert(iOS
      ? "To install: tap the Share button, then “Add to Home Screen”."
      : "To install: open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.");
  }
  return <button type="button" className="btn sec" style={{ justifyContent: "center" }} onClick={click}>⬇ Install app</button>;
}

type NotifItem = { id: string; title: string | null; body: string | null; created_at: string; seen: boolean };
export function NotifBell({ items, onOpen, onItemClick }: {
  items: NotifItem[];
  onOpen: () => void | Promise<void>;
  onItemClick?: (n: NotifItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState<string>("default");
  const [busy, setBusy] = useState(false);
  const topId = useRef<string | null>(null);
  const primed = useRef(false);

  useEffect(() => { setPerm(pushPermission()); registerSW(); }, []);

  // Ring loudly when a brand-new unseen notification arrives (not on first load)
  useEffect(() => {
    const top = items[0];
    if (topId.current === null) { topId.current = top ? top.id : ""; return; }
    if (top && top.id !== topId.current && !top.seen) ring(2);
    topId.current = top ? top.id : "";
  }, [items]);

  const unseen = items.filter((n) => !n.seen).length;
  async function toggle() {
    const next = !open; setOpen(next);
    if (!primed.current) { primeAudio(); primed.current = true; }
    if (next && unseen > 0) { try { await onOpen(); } catch { /* ignore */ } }
  }
  async function turnOn() {
    setBusy(true); primeAudio(); primed.current = true;
    const r = await enablePush();
    setPerm(pushPermission()); setBusy(false);
    if (!r.ok) alert(r.reason || "Could not enable alerts.");
    else { ring(1); alert("Phone alerts are on. You'll be notified even when the app or browser is closed."); }
  }

  return (
    <div style={{ position: "relative" }}>
      <button className="bellbtn" onClick={toggle} title="Notifications">
        {perm === "granted" ? <BellRing size={18} /> : <Bell size={18} />}
        {unseen > 0 && <span className="belldot">{unseen}</span>}
      </button>
      {open && (
        <div className="bellpop">
          <div className="bellpop-h">Notifications</div>
          {perm !== "granted" && (
            <button className="bellenable" disabled={busy} onClick={turnOn}>
              <BellRing size={14} /> {busy ? "Enabling…" : "Enable phone alerts"}
              <span>Get notified even when the app is closed</span>
            </button>
          )}
          {items.length === 0 ? <div className="empty">Nothing yet.</div> : items.slice(0, 25).map((n) => (
            <button key={n.id} className={cx("bellitem", !n.seen && "unseen")} onClick={() => { onItemClick?.(n); setOpen(false); }}>
              <div className="t">{n.title}<span>{n.body} · {fmtDate(n.created_at)}</span></div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type BadgeTone = "green" | "amber" | "red" | "gray" | "indigo";
export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className={`badge b-${tone}`}><span className="d" />{children}</span>;
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <div className="toast">{msg}</div>;
}

export function csvDownload(filename: string, rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// Minimal CSV parser that respects quotes, escaped quotes, commas and newlines.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", inQ = false;
  const t = text.replace(/\r\n?/g, "\n");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQ) {
      if (c === '"') { if (t[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}
