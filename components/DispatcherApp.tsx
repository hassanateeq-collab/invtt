"use client";
import { useEffect, useState, useCallback, useMemo } from "react";
import { PackageCheck, Check, ClipboardList, CalendarClock, Boxes } from "lucide-react";
import type { Profile, Requisition, Notification, Batch } from "@/lib/types";
import { fetchRequisitions, fetchNotifications, notificationsMarkSeen, fetchBatches, requisitionPrepare, signOut } from "@/lib/api";
import { num, fmtDate, fmtYMD, expiryStatus, Badge, Toast, NotifBell, InstallApp, itemLineMeta } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type LotPick = { mfg: string | null; exp: string | null; qty: number; short?: boolean };
// Allocate `qty` across an item's WH lots, nearest-expiry first (FEFO).
function suggestLots(batches: Batch[], itemId: string, qty: number): LotPick[] {
  const lots = batches.filter((b) => b.item_id === itemId && b.qty_remaining > 0)
    .sort((a, b) => (a.exp_date ?? "9999").localeCompare(b.exp_date ?? "9999") || (a.mfg_date ?? "9999").localeCompare(b.mfg_date ?? "9999") || a.created_at.localeCompare(b.created_at));
  const out: LotPick[] = []; let left = qty;
  for (const l of lots) {
    if (left <= 0) break;
    const take = Math.min(Number(l.qty_remaining), left);
    out.push({ mfg: l.mfg_date, exp: l.exp_date, qty: take }); left -= take;
  }
  if (left > 0) out.push({ mfg: null, exp: null, qty: left, short: true }); // not enough dated stock
  return out;
}

export function DispatcherApp({ profile }: { profile: Profile }) {
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [tab, setTab] = useState<"align" | "waiting">("align");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };

  const refresh = useCallback(async () => {
    const [r, n, b] = await Promise.all([fetchRequisitions(), fetchNotifications(), fetchBatches("WH").catch(() => [])]);
    setReqs(r); setNotifs(n); setBatches(b);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const toAlign = useMemo(() => reqs.filter((r) => r.status === "Accepted"), [reqs]);
  const waiting = useMemo(() => reqs.filter((r) => r.status === "Prepared"), [reqs]);
  const list = tab === "align" ? toAlign : waiting;

  async function markAligned(id: string) {
    setBusy(id);
    try { await requisitionPrepare(id); flash("Marked aligned — Admin will confirm and release it"); await refresh(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(null); }
  }

  const groups: NavGroup[] = [
    { group: "Dispatcher", items: [
      { key: "align", label: "To align", icon: <Boxes size={18} />, count: toAlign.length, warn: true },
      { key: "waiting", label: "Aligned · waiting for Admin", icon: <CalendarClock size={18} />, count: waiting.length },
    ] },
  ];

  return (
    <Shell brandSub="Dispatcher · Warehouse" groups={groups} active={tab} onNav={(k) => setTab(k as "align" | "waiting")}
      whoName={profile.full_name ?? "Dispatcher"} whoSub={profile.email ?? "Dispatcher"} onSignOut={() => signOut()}
      title={tab === "align" ? "Align stock for approved orders" : "Aligned — waiting for Admin"}
      topRight={<><div className="spacer-top" /><InstallApp /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("align")} /><div className="wh-pill"><span className="d" /> Main Warehouse</div></>}>
      {tab === "align" && <div className="hint">Preha approved these orders. Pull the stock, following the <b>lots to pull</b> below (nearest expiry first), then tap <b>Done — stock aligned</b>. Admin then confirms and it becomes ready for the branch to collect.</div>}

      {list.length === 0 ? (
        <div className="panel"><div className="empty">{tab === "align" ? "Nothing to align right now. Approved orders appear here." : "Nothing waiting. Orders you align sit here until Admin confirms."}</div></div>
      ) : list.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3>{r.ref}</h3><span className="sub2"><ClipboardList size={13} style={{ verticalAlign: "-2px" }} /> {r.branch} · {r.raised_by} · {fmtDate(r.created_at)}</span>
            </div>
            <Badge tone={tab === "align" ? "amber" : "indigo"}>{tab === "align" ? "To align" : "Aligned"}</Badge>
          </div>
          <div style={{ padding: "12px 18px" }}>
            {r.requisition_lines.map((l) => {
              const picks = suggestLots(batches, l.item_id, l.qty);
              return (
                <div key={l.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                  <div className="dnrow" style={{ padding: 0 }}>
                    <span>{l.items?.name}{itemLineMeta(l.items) && <div className="sub">{itemLineMeta(l.items)}</div>}</span>
                    <b>{num(l.qty)}</b>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                    {picks.map((p, i) => p.short ? (
                      <Badge key={i} tone="red">⚠ {num(p.qty)} not in dated stock</Badge>
                    ) : (
                      <Badge key={i} tone={expiryStatus(p.exp).tone}>Pull {num(p.qty)} · {p.exp ? `EXP ${fmtYMD(p.exp)}` : p.mfg ? `MFG ${fmtYMD(p.mfg)}` : "undated"}</Badge>
                    ))}
                  </div>
                </div>
              );
            })}
            {r.note && <div className="hint" style={{ marginTop: 10, borderLeftColor: "var(--indigo, #6366f1)" }}>📝 Note / missing items: {r.note}</div>}
            {tab === "align"
              ? <button className="btn" style={{ marginTop: 12 }} disabled={busy === r.id} onClick={() => markAligned(r.id)}><PackageCheck size={15} /> {busy === r.id ? "Saving…" : "Done — stock aligned"}</button>
              : <div className="sub" style={{ marginTop: 10 }}><Check size={14} style={{ verticalAlign: "-2px" }} /> Aligned{r.prepared_by ? ` by ${r.prepared_by}` : ""} — waiting for Admin to confirm & release.</div>}
          </div>
        </div>
      ))}
      <Toast msg={toast} />
    </Shell>
  );
}
