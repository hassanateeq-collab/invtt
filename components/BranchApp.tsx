"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Package, ClipboardList, Inbox, Search, Send, Check, ClipboardCheck, Printer } from "lucide-react";
import type { Profile, StockRow, Requisition, Dispatch, Item, OrderItem, BranchInventory, Notification } from "@/lib/types";
import {
  fetchStock, fetchOrderItems, fetchRequisitions, fetchDispatches,
  requisitionCreate, dispatchReceive, signOut,
  fetchConfig, fetchBranchInventory, branchInventorySubmit,
  fetchNotifications, notificationsMarkSeen, fetchReqUnread,
} from "@/lib/api";
import { num, money, fmtDate, Modal, Badge, Toast, windowOpen, reqWindowText, localToday, ReqTimeline, NotifBell, InstallApp, itemLineMeta, ChatButton, ReqChat } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";
import { DNDocument } from "@/components/AdminApp";

type Tab = "inventory" | "stock" | "requisitions" | "incoming";
const TITLES: Record<Tab, string> = { inventory: "Daily inventory", stock: "My stock", requisitions: "My requisitions", incoming: "Incoming" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "amber" : s === "Ready" ? "indigo" : s === "Collected" ? "green" : "red";
const dispTone = (s: string) => s === "In transit" ? "indigo" : s === "Received" ? "green" : "amber";

export function BranchApp({ profile }: { profile: Profile }) {
  const branch = profile.branch!;
  const [tab, setTab] = useState<Tab>("stock");
  const [stock, setStock] = useState<StockRow[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [inv, setInv] = useState<BranchInventory[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [chat, setChat] = useState<{ id: string; ref: string; canPost: boolean; lockedReason?: string } | null>(null);
  const openChat = (r: Requisition) => setChat({ id: r.id, ref: r.ref, canPost: r.status === "Pending", lockedReason: "This requisition is closed — messaging is read-only." });
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [s, it, r, d, c, bi, n, u] = await Promise.all([fetchStock(branch), fetchOrderItems(), fetchRequisitions(), fetchDispatches(), fetchConfig(), fetchBranchInventory(), fetchNotifications(), fetchReqUnread().catch(() => ({}))]);
    setStock(s); setItems(it); setReqs(r); setDispatches(d); setCfg(c); setInv(bi); setNotifs(n); setUnread(u);
  }, [branch]);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const incoming = dispatches.filter((d) => d.status === "In transit").length;
  const openReqs = reqs.filter((r) => r.status === "Pending" || r.status === "Accepted").length;
  const tz = cfg.timezone || "Asia/Karachi";
  const today = localToday(tz);
  const receivedToday = useMemo(() => {
    const m = new Map<string, number>();
    dispatches.forEach((d) => {
      if (d.received_at && d.received_at.slice(0, 10) === today)
        d.dispatch_lines.forEach((l) => m.set(l.item_id, (m.get(l.item_id) ?? 0) + l.qty));
    });
    return m;
  }, [dispatches, today]);
  const needInv = cfg.require_inventory === "true";
  const submittedToday = inv.some((i) => i.branch === branch && i.for_date === today);
  const orderWindow = windowOpen(cfg, "req");
  const onePerDay = cfg.one_req_per_day === "true";
  const reqLimit = Math.max(1, Number(cfg.req_per_day_limit) || 1);
  // The "requisition day" resets at this local hour (default 1 AM), not midnight.
  const resetHour = Math.min(23, Math.max(0, Number(cfg.req_reset_hour ?? "1") || 0));
  const resetLabel = `${resetHour % 12 === 0 ? 12 : resetHour % 12}:00 ${resetHour < 12 ? "AM" : "PM"}`;
  const reqDayOf = (d: Date) => new Date(d.getTime() - resetHour * 3600000).toLocaleDateString("en-CA", { timeZone: tz });
  const windowDay = reqDayOf(new Date());
  const todaysReqCount = reqs.filter((r) => r.branch === branch && r.raised_by === profile.full_name && r.status !== "Rejected" && reqDayOf(new Date(r.created_at)) === windowDay).length;
  const reachedLimit = onePerDay && todaysReqCount >= reqLimit;
  const canOrder = (!needInv || submittedToday) && orderWindow && !reachedLimit;
  const orderReason = reachedLimit
    ? `You've reached today's order limit (${reqLimit}). You can place the next order after ${resetLabel} (${tz}) — the daily count resets at ${resetLabel}.`
    : (needInv && !submittedToday)
    ? "Submit today's inventory first, then you can place a requisition."
    : !orderWindow
      ? reqWindowText(cfg)
      : "";
  const groups: NavGroup[] = [
    { group: branch + " branch", items: [
      // Daily inventory is hidden for now — re-add this nav item to show it again.
      { key: "stock", label: "My stock", icon: <Package size={18} /> },
      { key: "requisitions", label: "Requisitions", icon: <ClipboardList size={18} />, count: openReqs },
      { key: "incoming", label: "Incoming", icon: <Inbox size={18} />, count: incoming, warn: true },
    ] },
  ];

  return (
    <Shell brandSub={`${branch} branch`} groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? branch} whoSub={profile.email ?? `${branch} manager`} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<><div className="spacer-top" /><InstallApp /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("requisitions")} /><div className="wh-pill"><span className="d" /> {branch}</div></>}>
      {tab === "inventory" && <DailyInventory stock={stock} items={items} received={receivedToday} inv={inv} branch={branch} today={today} onChanged={refresh} flash={flash} onGoOrder={() => setTab("stock")} canOrder={canOrder} orderReason={orderReason} />}
      {tab === "stock" && <MyStock stock={stock} items={items} dispatches={dispatches} reqs={reqs} canOrder={canOrder} orderReason={orderReason} onChanged={refresh} flash={flash} />}
      {tab === "requisitions" && <MyRequisitions reqs={reqs} unread={unread} onChat={openChat} />}
      {tab === "incoming" && <Incoming dispatches={dispatches} reqs={reqs} onChanged={refresh} flash={flash} />}
      {chat && <ReqChat reqId={chat.id} reqRef={chat.ref} role={profile.role} canPost={chat.canPost} lockedReason={chat.lockedReason} onClose={() => { setChat(null); refresh(); }} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function DailyInventory({ stock, items, received, inv, branch, today, onChanged, flash, onGoOrder, canOrder, orderReason }: {
  stock: StockRow[]; items: Item[]; received: Map<string, number>; inv: BranchInventory[]; branch: string; today: string;
  onChanged: () => Promise<void>; flash: (m: string) => void; onGoOrder: () => void; canOrder: boolean; orderReason: string;
}) {
  const todays = inv.find((i) => i.branch === branch && i.for_date === today);
  const onHand = useMemo(() => { const m = new Map<string, number>(); stock.forEach((s) => m.set(s.item_id, s.qty)); return m; }, [stock]);
  const [q, setQ] = useState("");
  const all = useMemo(() => [...items].sort((a, b) => {
    const ca = a.category ?? "￿", cb = b.category ?? "￿";
    return ca === cb ? a.name.localeCompare(b.name) : ca.localeCompare(cb);
  }), [items]);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return s ? all.filter((i) => (i.name + " " + i.sku + " " + (i.category ?? "")).toLowerCase().includes(s)) : all; }, [all, q]);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const val = (id: string) => counts[id] ?? String(onHand.get(id) ?? 0);
  const set = (id: string, v: string) => setCounts((s) => ({ ...s, [id]: v }));
  async function submit() {
    const lines = all.map((i) => ({ item_id: i.id, qty: Number(val(i.id)) || 0 }));
    setBusy(true);
    try { const d = await branchInventorySubmit(lines, null); flash(`Inventory submitted for ${d}`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="hint">Count every item (same list as the main warehouse) and submit. Required before you can place today&apos;s requisition — Head office can see it.</div>
      {todays && <div className="panel" style={{ marginBottom: 14 }}><div className="ph"><h3>Submitted for {today}</h3><Badge tone="green">Done · {todays.submitted_by ?? ""}</Badge></div>
        <div style={{ padding: "12px 18px" }}>
          <div className="sub" style={{ marginBottom: 8 }}>You can re-submit to correct it. {canOrder ? "You can now place a requisition." : orderReason}</div>
          {canOrder && <button className="btn" onClick={onGoOrder}><Send size={15} /> Go to Request stock</button>}
        </div></div>}
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <div className="spacer" />
        <button className="btn" disabled={busy} onClick={submit}><ClipboardCheck size={15} /> {todays ? "Re-submit inventory" : "Submit inventory"}</button>
      </div>
      <div className="panel">
        <div className="ph"><h3>Branch stock count</h3><span className="sub2">{all.length} items</span></div>
        <div className="tablewrap" style={{ maxHeight: "68vh" }}>
          <table>
            <thead><tr><th>SKU</th><th>Item</th><th>Category</th><th>Packaging</th><th className="num">Current stock</th><th className="num">Received</th><th className="num">Counted</th></tr></thead>
            <tbody>{rows.map((i) => (
              <tr key={i.id}>
                <td className="mono sub">{i.sku}</td>
                <td className="strong">{i.name}{i.company ? <div className="sub">{i.company}</div> : null}</td>
                <td className="sub">{i.category ?? "—"}</td>
                <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                <td className="num sub">{num(onHand.get(i.id) ?? 0)}</td>
                <td className="num sub">{num(received.get(i.id) ?? 0)}</td>
                <td className="num"><input className="qtyinput" type="number" min="0" value={val(i.id)} onChange={(e) => set(i.id, e.target.value)} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function MyStock({ stock, items, dispatches, reqs, canOrder, orderReason, onChanged, flash }: { stock: StockRow[]; items: OrderItem[]; dispatches: Dispatch[]; reqs: Requisition[]; canOrder: boolean; orderReason: string; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState(""); const [request, setRequest] = useState(false); const [picking, setPicking] = useState(false); const [printDN, setPrintDN] = useState<Dispatch | null>(null);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return (s ? stock.filter((i) => i.name.toLowerCase().includes(s)) : stock).sort((a, b) => a.name.localeCompare(b.name)); }, [stock, q]);
  const notes = useMemo(() => dispatches.filter((d) => d.status !== "Requested")
    .sort((a, b) => (b.dispatched_at ?? b.created_at).localeCompare(a.dispatched_at ?? a.created_at)), [dispatches]);

  if (printDN) return <DNDocument d={printDN} req={reqs.find((r) => r.id === printDN.requisition_id) ?? null} onBack={() => setPrintDN(null)} />;

  return (
    <>
      {!canOrder && orderReason && <div className="hint" style={{ borderLeftColor: "var(--amber)" }}>⏳ {orderReason}</div>}
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search my stock…" /></div>
        <div className="spacer" />
        <button className="btn sec" onClick={() => setPicking(true)}><Printer size={15} /> Print dispatch note</button>{" "}
        <button className="btn" disabled={!canOrder} title={canOrder ? "" : orderReason} onClick={() => setRequest(true)}><Send size={15} /> Request stock</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ overflow: "auto" }}>
          {rows.length === 0 ? <div className="empty">No stock yet — raise a requisition to pull from the warehouse.</div> : (
            <table style={{ minWidth: 860, whiteSpace: "nowrap" }}>
              <thead><tr><th>Item</th><th>Company</th><th>Vendor</th><th>Category</th><th>Packaging</th><th className="num">Price</th><th className="num">On hand</th><th>Status</th></tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={s.item_id}>
                  <td className="strong">{s.name}<div className="sub">{s.sku}</div></td>
                  <td className="sub">{s.company ?? "—"}</td>
                  <td className="sub">{s.vendor ?? "—"}</td>
                  <td className="sub">{s.category ?? "—"}</td>
                  <td className="sub">{s.packaging ?? "—"} {s.pack_size ?? ""}</td>
                  <td className="num sub">{money(s.unit_price)}</td>
                  <td className="num"><span className={"stockcell" + (s.low ? " low" : s.qty === 0 ? " zero" : "")}>{num(s.qty)}</span></td>
                  <td>{s.low ? <Badge tone="red">Low</Badge> : <Badge tone="green">OK</Badge>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      {request && <RequestBuilder items={items} onClose={() => setRequest(false)} onSaved={async (m) => { setRequest(false); flash(m); await onChanged(); }} />}
      {picking && (
        <Modal title="Print dispatch note" onClose={() => setPicking(false)}>
          <div className="sub">Pick a delivery to print its dispatch note.</div>
          {notes.length === 0 ? <div className="empty">No deliveries yet.</div> : (
            <div style={{ maxHeight: 340, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8, marginTop: 10 }}>
              {notes.map((d) => (
                <button key={d.id} type="button" onClick={() => { setPrintDN(d); setPicking(false); }}
                  style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", gap: 10, textAlign: "left", padding: "10px 12px", background: "none", border: "none", borderBottom: "1px solid var(--line)", cursor: "pointer" }}>
                  <span><b>{d.dn ?? d.ref}</b><div className="sub">{fmtDate(d.dispatched_at ?? d.created_at)} · {d.dispatch_lines.length} item{d.dispatch_lines.length === 1 ? "" : "s"}</div></span>
                  <Badge tone={dispTone(d.status) as "indigo"}>{d.status}</Badge>
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

function RequestBuilder({ items, onClose, onSaved }: { items: OrderItem[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [q, setQ] = useState(""); const [qtys, setQtys] = useState<Record<string, string>>({}); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return (s ? items.filter((i) => i.name.toLowerCase().includes(s)) : items).slice(0, 120); }, [items, q]);
  const avail = useMemo(() => new Map(items.map((i) => [i.id, i.available])), [items]);
  const whMap = useMemo(() => new Map(items.map((i) => [i.id, i.wh_qty])), [items]);
  const overNames = useMemo(() => Object.entries(qtys)
    .filter(([id, v]) => (Number(v) || 0) > (whMap.get(id) ?? 0) && avail.get(id) !== false)
    .map(([id]) => items.find((x) => x.id === id)?.name ?? "").filter(Boolean), [qtys, whMap, avail, items]);
  const anyOver = overNames.length > 0;
  const noteOk = note.trim().length > 0;
  async function save() {
    if (anyOver) return;
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0 && avail.get(l.item_id) !== false);
    if (!noteOk) return; setBusy(true);
    try { const ref = await requisitionCreate(lines, note.trim()); onSaved(`Requisition sent — ${ref}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Raise a requisition" onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !noteOk || anyOver} title={anyOver ? "Lower quantities that exceed warehouse stock" : ""} onClick={save}>Send requisition</button></>}>
      <div className="sub">Type a quantity next to any item you need (optional), and fill the note box below. Out-of-stock items can&apos;t be ordered — mention them in the note if needed.</div>
      <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find items…" /></div>
      <div style={{ maxHeight: 320, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
        {rows.map((i) => (
          <div className="dnrow" key={i.id} style={{ padding: "8px 12px", opacity: i.available ? 1 : 0.6 }}>
            <span>{i.name}<div className="sub">{[i.company, i.vendor, [i.packaging, i.pack_size].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}{(i.company || i.vendor || i.packaging) ? " · " : ""}In warehouse: {num(i.wh_qty)} {i.packaging ?? ""}</div></span>
            {i.available
              ? (() => { const over = (Number(qtys[i.id]) || 0) > i.wh_qty; return (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3 }}>
                    <input className="qtyinput" type="number" min="0" max={i.wh_qty} value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="qty"
                      style={over ? { borderColor: "#dc2626", color: "#dc2626" } : undefined} />
                    {over && <span className="sub" style={{ color: "#dc2626", whiteSpace: "nowrap" }}>Only {num(i.wh_qty)} in warehouse</span>}
                  </div>); })()
              : <Badge tone="red">Out of stock</Badge>}
          </div>
        ))}
      </div>
      {anyOver && <div className="hint" style={{ marginTop: 10, marginBottom: 0, borderLeftColor: "#dc2626", color: "#dc2626" }}>⚠ You&apos;re ordering more than the warehouse has: {overNames.join(", ")}. Lower the quantity to what&apos;s available to send.</div>}
      <div className="field" style={{ marginTop: 14, marginBottom: 0 }}>
        <label>Agar is list mein koi esa item hai jo nahi hai aap use diye gaye text box mein likh dein: <span style={{ color: "var(--danger, #dc2626)" }}>*</span></label>
        <textarea required value={note} onChange={(e) => setNote(e.target.value)} rows={3}
          placeholder="Item ka naam aur quantity likhein… (agar koi missing item nahi to 'nahi' likh dein)"
          style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1px solid ${noteOk ? "var(--line)" : "var(--amber, #f59e0b)"}`, resize: "vertical", fontFamily: "inherit" }} />
        {!noteOk && <div className="sub" style={{ color: "var(--amber, #b45309)", marginTop: 4 }}>Yeh box bharna zaroori hai, warna none likh dein.</div>}
      </div>
    </Modal>
  );
}

function MyRequisitions({ reqs, unread, onChat }: { reqs: Requisition[]; unread: Record<string, number>; onChat: (r: Requisition) => void }) {
  if (reqs.length === 0) return <div className="panel"><div className="empty">No requisitions yet.</div></div>;
  return (
    <>
      {reqs.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph"><div style={{ display: "flex", alignItems: "center", gap: 10 }}><h3>{r.ref}</h3><span className="sub2">{fmtDate(r.created_at)}</span></div><div style={{ display: "flex", alignItems: "center", gap: 8 }}><ChatButton n={unread[r.id] || 0} onClick={() => onChat(r)} /><Badge tone={statusTone(r.status) as "amber"}>{r.status}</Badge></div></div>
          <div style={{ padding: "12px 18px" }}>
            {r.requisition_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}{itemLineMeta(l.items) && <div className="sub">{itemLineMeta(l.items)}</div>}</span><b>{num(l.qty)}</b></div>)}
            {r.note && <div className="hint" style={{ marginTop: 10, borderLeftColor: "var(--indigo, #6366f1)" }}>📝 Note / missing items: {r.note}</div>}
            {r.status === "Rejected" && r.reject_reason && <div className="sub" style={{ marginTop: 8 }}>Reason: {r.reject_reason}</div>}
            {r.status === "Ready" && <div className="sub" style={{ marginTop: 8 }}>📦 Ready at the warehouse — your receiver can collect it.</div>}
            <ReqTimeline r={r} />
          </div>
        </div>
      ))}
    </>
  );
}

function Incoming({ dispatches, reqs, onChanged, flash }: { dispatches: Dispatch[]; reqs: Requisition[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [printDN, setPrintDN] = useState<Dispatch | null>(null);
  const rows = dispatches.filter((d) => d.status !== "Requested");
  async function recv(id: string) { setBusy(true); try { await dispatchReceive(id); flash("Received into stock"); await onChanged(); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); } }
  if (printDN) return <DNDocument d={printDN} req={reqs.find((r) => r.id === printDN.requisition_id) ?? null} onBack={() => setPrintDN(null)} />;
  if (rows.length === 0) return <div className="panel"><div className="empty">Nothing incoming.</div></div>;
  return (
    <>
      {rows.map((d) => (
        <div className="panel" key={d.id}>
          <div className="ph">
            <h3>{d.dn ?? d.ref}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button className="btn sm sec" title="Print this dispatch note" onClick={() => setPrintDN(d)}><Printer size={13} /> Print</button>
              <Badge tone={dispTone(d.status) as "indigo"}>{d.status}</Badge>
            </div>
          </div>
          <div style={{ padding: "12px 18px" }}>
            {d.dispatch_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}</span><b>{num(l.qty)}</b></div>)}
            {d.status === "In transit" && <button className="btn" style={{ marginTop: 12 }} disabled={busy} onClick={() => recv(d.id)}><Check size={15} /> Receive into stock</button>}
          </div>
        </div>
      ))}
    </>
  );
}
