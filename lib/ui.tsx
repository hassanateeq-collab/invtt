"use client";
import { X, Bell, BellRing, MessageSquare, Send } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ZoomIn, ZoomOut, Download, ExternalLink } from "lucide-react";
import { enablePush, ring, primeAudio, pushPermission, registerSW } from "@/lib/push";
import { billContent, fetchReqMessages, reqMessagePost, reqMessagesSeen } from "@/lib/api";
import type { ReqMessage } from "@/lib/types";

export const money = (n: number | null | undefined) => "Rs " + Math.round(Number(n) || 0).toLocaleString();
export const num = (n: number | null | undefined) => (Number(n) || 0).toLocaleString();
export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

// One-line item detail for requisition rows: company · vendor · packaging size · category (no price)
export function itemLineMeta(it?: { company?: string | null; vendor?: string | null; packaging?: string | null; pack_size?: string | null; category?: string | null } | null): string {
  if (!it) return "";
  const pack = `${it.packaging ?? ""} ${it.pack_size ?? ""}`.trim();
  return [it.company, it.vendor, pack, it.category].filter(Boolean).join(" · ");
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + ", " +
    d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
}

// A plain date (YYYY-MM-DD) shown as "12 Oct 2026"
export function fmtYMD(ymd: string | null | undefined) {
  if (!ymd) return "—";
  const d = new Date(ymd + "T00:00:00");
  if (isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// Expiry status for a lot: days left + a tone/label for a Badge
export function expiryStatus(exp: string | null | undefined, soonDays = 30): { label: string; tone: BadgeTone; days: number | null } {
  if (!exp) return { label: "No expiry", tone: "gray", days: null };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(exp + "T00:00:00");
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { label: `Expired ${-days}d ago`, tone: "red", days };
  if (days === 0) return { label: "Expires today", tone: "red", days };
  if (days <= soonDays) return { label: `${days}d left`, tone: "amber", days };
  return { label: `${days}d left`, tone: "green", days };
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
  const enf = cfg[`enforce_${kind}_window`] ?? cfg.enforce_windows;
  if (enf !== "true") return true;
  const tz = cfg.timezone || "Asia/Karachi";
  const hm = localHM(tz);
  const open = kind === "req" ? cfg.req_open : cfg.dispatch_open;
  const close = kind === "req" ? cfg.req_close : cfg.dispatch_close;
  if (!open || !close) return true;
  // open <= close: same-day window; open > close: overnight wrap-around
  return open <= close ? (hm >= open && hm < close) : (hm >= open || hm < close);
}
// Human text for the ordering window (handles overnight wrap-around)
export function reqWindowText(cfg: Record<string, string>) {
  const tz = cfg.timezone || "Asia/Karachi";
  const o = cfg.req_open, c = cfg.req_close;
  if (o && c && o > c) return `Ordering is closed between ${fmt12(c)} and ${fmt12(o)} (${tz}).`;
  return `Ordering is open ${fmt12(o, "11:00")}–${fmt12(c, "12:00")} (${tz}).`;
}

// Requisition lifecycle tracker — shown to everyone
export function ReqTimeline({ r }: { r: {
  status: string; raised_by: string | null; created_at: string;
  decided_at: string | null; prepared_at?: string | null; prepared_by?: string | null;
  ready_at: string | null; ready_by: string | null; collected_at: string | null;
  received_by?: string | null; remarks?: string | null; dn?: string | null;
} }) {
  const rejected = r.status === "Rejected";
  const steps: { label: string; at: string | null; done: boolean; bad?: boolean }[] = [
    { label: `Requisition placed${r.raised_by ? ` · ${r.raised_by}` : ""}`, at: r.created_at, done: true },
    rejected
      ? { label: "Rejected by Preha", at: r.decided_at, done: true, bad: true }
      : { label: "Approved by Preha", at: r.decided_at, done: !!r.decided_at },
    { label: `Aligned by dispatcher${r.prepared_by ? ` · ${r.prepared_by}` : ""}`, at: r.prepared_at ?? null, done: !!r.prepared_at },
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

// Zoomable, downloadable bill viewer (pop-up over the app).
export function BillViewer({ id, onClose }: { id: string; onClose: () => void }) {
  const [data, setData] = useState<{ content_b64: string | null; mime: string | null; file_name: string | null; drive_link: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => { let on = true; billContent(id).then((d) => { if (on) setData(d); }).catch((e) => { if (on) setErr(e instanceof Error ? e.message : "Failed to load bill"); }); return () => { on = false; }; }, [id]);
  const url = useMemo(() => {
    if (!data?.content_b64) return null;
    try { const bin = atob(data.content_b64); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([b], { type: data.mime || "application/octet-stream" })); }
    catch { return null; }
  }, [data]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const isPdf = (data?.mime || "").includes("pdf");
  function download() {
    if (url) { const a = document.createElement("a"); a.href = url; a.download = data?.file_name || "bill"; document.body.appendChild(a); a.click(); a.remove(); }
    else if (data?.drive_link) window.open(data.drive_link, "_blank");
  }
  return (
    <div className="overlay" onClick={onClose} style={{ alignItems: "stretch" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ margin: "auto", width: "min(960px, 96vw)", height: "min(92vh, 900px)", background: "var(--panel)", borderRadius: 12, overflow: "hidden", display: "flex", flexDirection: "column", border: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: "1px solid var(--line2)" }}>
          <b style={{ fontSize: 14, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{data?.file_name || "Bill"}</b>
          {!isPdf && url && <>
            <button className="btn sm sec" title="Zoom out" onClick={() => setScale((s) => Math.max(0.25, +(s - 0.25).toFixed(2)))}><ZoomOut size={14} /></button>
            <span className="sub" style={{ minWidth: 44, textAlign: "center" }}>{Math.round(scale * 100)}%</span>
            <button className="btn sm sec" title="Zoom in" onClick={() => setScale((s) => Math.min(6, +(s + 0.25).toFixed(2)))}><ZoomIn size={14} /></button>
            <button className="btn sm sec" onClick={() => setScale(1)}>Reset</button>
          </>}
          <button className="btn sm sec" onClick={download}><Download size={14} /> Download</button>
          <button className="btn sm sec" onClick={onClose}><X size={15} /></button>
        </div>
        <div style={{ flex: 1, overflow: "auto", background: "#111", display: "flex" }}>
          {err ? <div className="empty" style={{ margin: "auto", color: "#fff" }}>{err}</div>
            : !data ? <div className="empty" style={{ margin: "auto", color: "#fff" }}>Loading…</div>
            : isPdf && url ? <iframe src={url} title="bill" style={{ width: "100%", height: "100%", border: 0, background: "#fff" }} />
            : url ? (
              <div style={{ margin: "auto", padding: 16 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={data.file_name || "bill"} style={{ transform: `scale(${scale})`, transformOrigin: "center top", display: "block", maxWidth: "100%" }} />
              </div>
            )
            : data.drive_link ? <button className="btn" style={{ margin: "auto" }} onClick={() => window.open(data.drive_link!, "_blank")}><ExternalLink size={15} /> Open bill in Google Drive</button>
            : <div className="empty" style={{ margin: "auto", color: "#fff" }}>No bill file found.</div>}
        </div>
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
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setPerm(pushPermission()); registerSW(); }, []);

  // Close the dropdown when clicking anywhere outside it
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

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
    <div style={{ position: "relative" }} ref={rootRef}>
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
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {items.length === 0 ? <div className="empty">Nothing yet.</div> : items.slice(0, 25).map((n) => (
              <button key={n.id} className={cx("bellitem", !n.seen && "unseen")} onClick={() => { onItemClick?.(n); setOpen(false); }}>
                <div className="t">{n.title}<span>{n.body} · {fmtDate(n.created_at)}</span></div>
              </button>
            ))}
          </div>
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

// ---- Requisition chat (approver <-> requester) -----------------------------
const APPROVER_ROLES = ["admin", "approver"];
export function ChatButton({ n, onClick }: { n: number; onClick: () => void }) {
  return (
    <button className="bellbtn" style={{ width: 34, height: 34, position: "relative" }} title="Messages" onClick={onClick}>
      <MessageSquare size={16} />
      {n > 0 && <span className="belldot">{n}</span>}
    </button>
  );
}

export function ReqChat({ reqId, reqRef, role, canPost, lockedReason, onClose }: { reqId: string; reqRef: string; role: string; canPost: boolean; lockedReason?: string; onClose: () => void }) {
  const [msgs, setMsgs] = useState<ReqMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const mySide = APPROVER_ROLES.includes(role) ? "approver" : "requester";
  const sideOf = (r: string) => (APPROVER_ROLES.includes(r) ? "approver" : "requester");

  const load = useRef(async () => {});
  load.current = async () => {
    try { const m = await fetchReqMessages(reqId); setMsgs(m); await reqMessagesSeen(reqId).catch(() => {}); }
    catch { /* ignore */ }
  };
  useEffect(() => {
    load.current();
    const t = setInterval(() => { load.current(); }, 3000);
    return () => clearInterval(t);
  }, [reqId]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  async function send() {
    const b = text.trim(); if (!b) return;
    setBusy(true);
    try { await reqMessagePost(reqId, b); setText(""); await load.current(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }

  return (
    <Modal title={`Messages · ${reqRef}`} onClose={onClose}
      footer={
        canPost ? (
          <div style={{ display: "flex", gap: 8, width: "100%" }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              style={{ flex: 1, border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px", fontSize: 13.5, outline: "none", fontFamily: "inherit" }} />
            <button className="btn" disabled={busy || !text.trim()} onClick={send}><Send size={15} /> Send</button>
          </div>
        ) : (
          <div className="sub" style={{ width: "100%", textAlign: "center", padding: "4px 0" }}>🔒 {lockedReason ?? "Read-only"}</div>
        )
      }>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: "52vh", overflow: "auto", paddingRight: 2 }}>
        {msgs.length === 0 ? <div className="empty">{canPost ? "No messages yet. Ask the requester about this requisition." : "No messages yet."}</div> : msgs.map((m) => {
          const mine = sideOf(m.from_role) === mySide;
          return (
            <div key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%" }}>
              <div style={{ background: mine ? "var(--brand-soft)" : "var(--line2)", border: "1px solid var(--line)",
                borderRadius: 12, padding: "8px 12px", fontSize: 13.5, color: "var(--ink)", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{m.body}</div>
              <div className="sub" style={{ fontSize: 11, marginTop: 2, textAlign: mine ? "right" : "left" }}>
                {m.from_user ?? m.from_role}{APPROVER_ROLES.includes(m.from_role) ? "" : ""} · {fmtDate(m.created_at)}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
    </Modal>
  );
}
