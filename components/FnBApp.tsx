"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Send, ClipboardList, Search } from "lucide-react";
import type { Profile, Location, OrderItem, Requisition, BranchInventory, Notification } from "@/lib/types";
import { fetchLocations, fetchOrderItems, fetchRequisitions, requisitionCreate, signOut, fetchConfig, fetchBranchInventory, fetchNotifications, notificationsMarkSeen, fetchReqUnread } from "@/lib/api";
import { num, fmtDate, Badge, Toast, windowOpen, reqWindowText, localToday, ReqTimeline, NotifBell, InstallApp, itemLineMeta, ChatButton, ReqChat } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "order" | "requisitions";
const TITLES: Record<Tab, string> = { order: "Order for a branch", requisitions: "Requisitions" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "amber" : s === "Prepared" ? "indigo" : s === "Ready" ? "indigo" : s === "Collected" ? "green" : "red";

export function FnBApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("order");
  const [locations, setLocations] = useState<Location[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [inv, setInv] = useState<BranchInventory[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [chat, setChat] = useState<{ id: string; ref: string; canPost: boolean; lockedReason?: string } | null>(null);
  const openChat = (r: Requisition) => setChat({ id: r.id, ref: r.ref, canPost: r.status === "Pending", lockedReason: "This requisition is closed — messaging is read-only." });
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [l, it, r, c, bi, n, u] = await Promise.all([fetchLocations(), fetchOrderItems(), fetchRequisitions(), fetchConfig(), fetchBranchInventory(), fetchNotifications(), fetchReqUnread().catch(() => ({}))]);
    setLocations(l); setItems(it); setReqs(r); setCfg(c); setInv(bi); setNotifs(n); setUnread(u);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const branches = locations.filter((l) => !l.is_warehouse);
  const openReqs = reqs.filter((r) => r.status === "Pending" || r.status === "Accepted").length;
  const groups: NavGroup[] = [
    { group: "FnB", items: [
      { key: "order", label: "Order for a branch", icon: <Send size={18} /> },
      { key: "requisitions", label: "Requisitions", icon: <ClipboardList size={18} />, count: openReqs },
    ] },
  ];

  return (
    <Shell brandSub="FnB · All branches" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "FnB"} whoSub={profile.email ?? "FnB manager"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<><div className="spacer-top" /><InstallApp /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("requisitions")} /><div className="wh-pill"><span className="d" /> FnB · all branches</div></>}>
      {tab === "order" && <OrderTab branches={branches} items={items} cfg={cfg} inv={inv} reqs={reqs} me={profile.full_name ?? ""} onChanged={refresh} flash={flash} />}
      {tab === "requisitions" && <ReqList reqs={reqs} unread={unread} onChat={openChat} />}
      {chat && <ReqChat reqId={chat.id} reqRef={chat.ref} role={profile.role} canPost={chat.canPost} lockedReason={chat.lockedReason} onClose={() => { setChat(null); refresh(); }} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function OrderTab({ branches, items, cfg, inv, reqs, me, onChanged, flash }: {
  branches: Location[]; items: OrderItem[]; cfg: Record<string, string>; inv: BranchInventory[]; reqs: Requisition[]; me: string; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [branch, setBranch] = useState("");
  const [q, setQ] = useState("");
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const noteOk = note.trim().length > 0;
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const tz = cfg.timezone || "Asia/Karachi";
  const today = localToday(tz);
  const needInv = cfg.require_inventory === "true";
  const submitted = inv.some((i) => i.branch === branch && i.for_date === today);
  const orderWindow = windowOpen(cfg, "req");
  const onePerDay = cfg.one_req_per_day === "true";
  const reqLimit = Math.max(1, Number(cfg.req_per_day_limit) || 1);
  // The "requisition day" resets at this local hour (default 1 AM), not midnight.
  const resetHour = Math.min(23, Math.max(0, Number(cfg.req_reset_hour ?? "1") || 0));
  const resetLabel = `${resetHour % 12 === 0 ? 12 : resetHour % 12}:00 ${resetHour < 12 ? "AM" : "PM"}`;
  const reqDayOf = (d: Date) => new Date(d.getTime() - resetHour * 3600000).toLocaleDateString("en-CA", { timeZone: tz });
  const windowDay = reqDayOf(new Date());
  const todaysReqCount = reqs.filter((r) => r.branch === branch && r.raised_by === me && r.status !== "Rejected" && reqDayOf(new Date(r.created_at)) === windowDay).length;
  const reachedLimit = onePerDay && todaysReqCount >= reqLimit;
  const canOrder = (!needInv || submitted) && orderWindow && !reachedLimit;
  const reason = reachedLimit ? `You've already placed today's order(s) for ${branch}. You can order for ${branch} again after ${resetLabel} (${tz}).`
    : (needInv && !submitted) ? `${branch} hasn't submitted today's inventory yet — ordering is blocked until they do.`
    : !orderWindow ? reqWindowText(cfg) : "";
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? items.filter((i) => (i.name + " " + (i.category ?? "") + " " + (i.company ?? "") + " " + (i.vendor ?? "")).toLowerCase().includes(s)) : items).slice(0, 120);
  }, [items, q]);
  const picked = Object.values(qtys).filter((v) => Number(v) > 0).length;
  const availMap = useMemo(() => new Map(items.map((i) => [i.id, i.available])), [items]);
  const whMap = useMemo(() => new Map(items.map((i) => [i.id, i.wh_qty])), [items]);
  const overNames = useMemo(() => Object.entries(qtys)
    .filter(([id, v]) => (Number(v) || 0) > (whMap.get(id) ?? 0) && availMap.get(id) !== false)
    .map(([id]) => items.find((x) => x.id === id)?.name ?? "").filter(Boolean), [qtys, whMap, availMap, items]);
  const anyOver = overNames.length > 0;
  async function send() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0 && availMap.get(l.item_id) !== false);
    if (!branch || !canOrder || !noteOk || anyOver) return;
    setBusy(true);
    try {
      const ref = await requisitionCreate(lines, note.trim(), branch);
      flash(`Requisition sent for ${branch} — ${ref}`);
      setQtys({}); setNote("");
      await onChanged();
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="hint">Raise a requisition to the warehouse on behalf of any branch. Pick the branch, set quantities, and send.</div>
      {!canOrder && reason && <div className="hint" style={{ borderLeftColor: "var(--amber)" }}>⏳ {reason}</div>}
      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0 }}>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
        </div>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find items…" /></div>
        <div className="spacer" />
        <button className="btn" disabled={busy || !canOrder || !noteOk || anyOver} title={anyOver ? "Lower quantities that exceed warehouse stock" : canOrder ? (noteOk ? "" : "Niche wala box bharna zaroori hai") : reason} onClick={send}><Send size={15} /> Send requisition{picked ? ` (${picked})` : ""}</button>
      </div>
      {anyOver && <div className="hint" style={{ borderLeftColor: "#dc2626", color: "#dc2626" }}>⚠ Ordering more than the warehouse has: {overNames.join(", ")}. Lower the quantity to what&apos;s available to send.</div>}
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "68vh" }}>
          {rows.length === 0 ? <div className="empty">No items.</div> : (
            <table>
              <thead><tr><th>Item</th><th>Company</th><th>Category</th><th>Packaging</th><th className="num">In warehouse</th><th className="num">Order qty</th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id} style={{ opacity: i.available ? 1 : 0.6 }}>
                  <td className="strong">{i.name}<div className="sub">{i.sku}</div></td>
                  <td className="sub">{[i.company, i.vendor].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="sub">{i.category ?? "—"}</td>
                  <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                  <td className="num">{i.wh_qty > 0 ? <>{num(i.wh_qty)} <span className="sub">{i.packaging ?? ""}</span></> : <span className="sub">0</span>}</td>
                  <td className="num">{i.available
                    ? (() => { const over = (Number(qtys[i.id]) || 0) > i.wh_qty; return (
                        <>
                          <input className="qtyinput" type="number" min="0" max={i.wh_qty} value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="0"
                            style={over ? { borderColor: "#dc2626", color: "#dc2626" } : undefined} />
                          {over && <div className="sub" style={{ color: "#dc2626", whiteSpace: "nowrap" }}>Only {num(i.wh_qty)} in warehouse</div>}
                        </>); })()
                    : <Badge tone="red">Out of stock</Badge>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      <div className="field" style={{ marginTop: 14, marginBottom: 0 }}>
        <label>Agar is list mein koi esa item hai jo nahi hai aap use diye gaye text box mein likh dein: <span style={{ color: "var(--danger, #dc2626)" }}>*</span></label>
        <textarea required value={note} onChange={(e) => setNote(e.target.value)} rows={3}
          placeholder="Item ka naam aur quantity likhein… (agar koi missing item nahi to 'none' likh dein)"
          style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1px solid ${noteOk ? "var(--line)" : "var(--amber, #f59e0b)"}`, resize: "vertical", fontFamily: "inherit" }} />
        {!noteOk && <div className="sub" style={{ color: "var(--amber, #b45309)", marginTop: 4 }}>Yeh box bharna zaroori hai, warna none likh dein.</div>}
      </div>
    </>
  );
}

function ReqList({ reqs, unread, onChat }: { reqs: Requisition[]; unread: Record<string, number>; onChat: (r: Requisition) => void }) {
  if (reqs.length === 0) return <div className="panel"><div className="empty">No requisitions yet.</div></div>;
  return (
    <>
      {reqs.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3>{r.ref}</h3><span className="sub2">{r.branch} · {r.raised_by} · {fmtDate(r.created_at)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><ChatButton n={unread[r.id] || 0} onClick={() => onChat(r)} /><Badge tone={statusTone(r.status) as "amber"}>{r.status}</Badge></div>
          </div>
          <div style={{ padding: "12px 18px" }}>
            {r.requisition_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}{itemLineMeta(l.items) && <div className="sub">{itemLineMeta(l.items)}</div>}</span><b>{num(l.qty)}</b></div>)}
            {r.note && <div className="hint" style={{ marginTop: 10, borderLeftColor: "var(--indigo, #6366f1)" }}>📝 Note / missing items: {r.note}</div>}
            {r.status === "Rejected" && r.reject_reason && <div className="sub" style={{ marginTop: 8 }}>Reason: {r.reject_reason}</div>}
            <ReqTimeline r={r} />
          </div>
        </div>
      ))}
    </>
  );
}
