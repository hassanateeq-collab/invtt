"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Warehouse, ShoppingCart, Search, Download, Printer, FileText, Coins, PackageCheck, Check, X, ExternalLink } from "lucide-react";
import type { Profile, ItemWH, PurchaseRow, PurchaseOrder, Notification, ReceiveBatch } from "@/lib/types";
import { fetchItemsWH, fetchPurchaseOrder, fetchPurchaseOrders, signOut, fetchNotifications, notificationsMarkSeen, fetchReceiveBatches, billDecide, billContent } from "@/lib/api";
import { money, num, fmtDate, Toast, csvDownload, NotifBell, Badge } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";
import { PODocument, CostingTab } from "@/components/AdminApp";

type Tab = "receiving" | "stock" | "purchase" | "pos" | "costing";
const TITLES: Record<Tab, string> = { receiving: "Receiving · approve bills", stock: "Warehouse stock", purchase: "Purchase order", pos: "Purchase orders", costing: "Costing · per-item spend" };

export function AccountsApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("receiving");
  const [items, setItems] = useState<ItemWH[]>([]);
  const [purchase, setPurchase] = useState<PurchaseRow[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [batches, setBatches] = useState<ReceiveBatch[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [i, po, pol, rb, n] = await Promise.all([fetchItemsWH(), fetchPurchaseOrder(), fetchPurchaseOrders(), fetchReceiveBatches(), fetchNotifications()]);
    setItems(i); setPurchase(po); setPos(pol); setBatches(rb); setNotifs(n);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const pendingBills = batches.filter((b) => b.bill_id && b.bill_status === "Pending").length;
  const groups: NavGroup[] = [
    { group: "Accounts", items: [
      { key: "receiving", label: "Receiving & bills", icon: <PackageCheck size={18} />, count: pendingBills, warn: true },
      { key: "pos", label: "Purchase orders", icon: <FileText size={18} />, count: pos.length },
      { key: "purchase", label: "Reorder needs", icon: <ShoppingCart size={18} />, count: purchase.length, warn: true },
      { key: "costing", label: "Costing", icon: <Coins size={18} /> },
      { key: "stock", label: "Warehouse stock", icon: <Warehouse size={18} /> },
    ] },
  ];

  return (
    <Shell brandSub="Accounts" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Accounts"} whoSub={profile.email ?? "Accounts"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<><div className="spacer-top" /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("pos")} /><div className="wh-pill"><span className="d" /> Accounts</div></>}>
      {tab === "receiving" && <ReceivingView batches={batches} onChanged={refresh} flash={flash} />}
      {tab === "stock" && <StockView items={items} />}
      {tab === "purchase" && <PurchaseView rows={purchase} />}
      {tab === "pos" && <POsView pos={pos} />}
      {tab === "costing" && <CostingTab />}
      <Toast msg={toast} />
    </Shell>
  );
}

async function openBill(id: string) {
  try {
    const b = await billContent(id);
    if (b?.content_b64) {
      const bin = atob(b.content_b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      window.open(URL.createObjectURL(new Blob([bytes], { type: b.mime || "application/octet-stream" })), "_blank");
    } else if (b?.drive_link) { window.open(b.drive_link, "_blank"); }
    else alert("No bill file found for this receipt.");
  } catch (e) { alert(e instanceof Error ? e.message : "Failed to open bill"); }
}
const billTone = (s: string | null) => s === "Approved" ? "green" : s === "Rejected" ? "red" : "amber";

function ReceivingView({ batches, onChanged, flash }: { batches: ReceiveBatch[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  async function decide(id: string, action: "approve" | "reject") {
    let reason: string | null = null;
    if (action === "reject") { reason = window.prompt("Reason for rejecting this bill?") || ""; if (!reason.trim()) return; }
    setBusy(id);
    try { await billDecide(id, action, reason); flash(action === "approve" ? "Bill approved" : "Bill rejected"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(null); }
  }
  if (batches.length === 0) return <div className="panel"><div className="empty">No stock received yet. Receipts with their bills will appear here for approval.</div></div>;
  return (
    <>
      <div className="hint">Each warehouse receipt (GRN) is listed with its items and the uploaded bill. Review the bill and <b>Approve</b> or <b>Reject</b> it — Altamash and Preha are notified of your decision.</div>
      {batches.map((b) => (
        <div className="panel" key={b.grn}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3>{b.grn}</h3>
              {b.location && b.location !== "WH" ? <Badge tone="indigo">{b.location} branch</Badge> : <Badge tone="gray">Warehouse</Badge>}
              <span className="sub2">{b.vendor ?? "—"} · {fmtDate(b.created_at)}{b.received_by ? ` · by ${b.received_by}` : ""} · {money(b.total)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {b.bill_id ? <Badge tone={billTone(b.bill_status) as "amber"}>{b.bill_status}</Badge> : <Badge tone="gray">No bill</Badge>}
              {b.bill_id && <button className="btn sm sec" onClick={() => openBill(b.bill_id!)}><ExternalLink size={12} /> View bill</button>}
            </div>
          </div>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th><th>MFG</th><th>EXP</th></tr></thead>
              <tbody>{b.items.map((it, i) => (
                <tr key={i}>
                  <td className="strong">{it.name}<div className="sub">{it.sku}</div></td>
                  <td className="num">{num(it.qty)}</td>
                  <td className="num sub">{it.unit_price != null ? money(it.unit_price) : "—"}</td>
                  <td className="num strong">{money(it.total)}</td>
                  <td className="sub">{it.mfg ?? "—"}</td>
                  <td className="sub">{it.exp ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div style={{ padding: "12px 18px", display: "flex", alignItems: "center", gap: 10 }}>
            {b.bill_status === "Rejected" && b.bill_reason && <span className="sub" style={{ color: "var(--red)" }}>Rejected: {b.bill_reason}</span>}
            <div className="spacer" />
            {b.bill_id && b.bill_status !== "Approved" && <button className="btn" disabled={busy === b.bill_id} onClick={() => decide(b.bill_id!, "approve")}><Check size={15} /> Approve bill</button>}
            {b.bill_id && b.bill_status !== "Rejected" && <button className="btn sec danger" disabled={busy === b.bill_id} onClick={() => decide(b.bill_id!, "reject")}><X size={15} /> Reject</button>}
            {!b.bill_id && <span className="sub">No bill was attached to this receipt.</span>}
          </div>
        </div>
      ))}
    </>
  );
}

function StockView({ items }: { items: ItemWH[] }) {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? items.filter((i) => (i.name + " " + i.sku + " " + (i.category ?? "")).toLowerCase().includes(s)) : items;
    return [...list].sort((a, b) => { const ca = a.category ?? "￿", cb = b.category ?? "￿"; return ca === cb ? a.name.localeCompare(b.name) : ca.localeCompare(cb); });
  }, [items, q]);
  const value = rows.reduce((s, i) => s + i.wh_value, 0);
  return (
    <>
      <div className="toolbar"><div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <div className="spacer" /><div className="wh-pill"><span className="d" /> Value {money(value)}</div></div>
      <div className="panel"><div className="tablewrap" style={{ maxHeight: "74vh" }}>
        <table>
          <thead><tr><th>SKU</th><th>Item</th><th>Category</th><th className="num">Unit price</th><th className="num">In WH</th><th className="num">Value</th></tr></thead>
          <tbody>{rows.map((i) => (
            <tr key={i.id}>
              <td className="mono sub">{i.sku}</td>
              <td className="strong">{i.name}</td>
              <td className="sub">{i.category ?? "—"}</td>
              <td className="num">{money(i.unit_price)}</td>
              <td className="num"><span className={"stockcell" + (i.low ? " low" : i.wh_qty === 0 ? " zero" : "")}>{num(i.wh_qty)}</span></td>
              <td className="num">{money(i.wh_value)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div></div>
    </>
  );
}

function POsView({ pos }: { pos: PurchaseOrder[] }) {
  const [open, setOpen] = useState<PurchaseOrder | null>(null);
  if (open) return <PODocument po={open} onBack={() => setOpen(null)} />;
  if (pos.length === 0) return <div className="panel"><div className="empty">No purchase orders yet. Admin creates these from the reorder list.</div></div>;
  return (
    <div className="panel"><div className="tablewrap">
      <table>
        <thead><tr><th>PO #</th><th>Vendor</th><th>Date</th><th className="num">Items</th><th className="num">Total</th><th className="num"></th></tr></thead>
        <tbody>{pos.map((p) => (
          <tr key={p.id}>
            <td className="strong">{p.po_no}</td><td className="sub">{p.vendor ?? "—"}</td><td className="sub">{fmtDate(p.created_at)}</td>
            <td className="num">{p.purchase_order_lines.length}</td><td className="num strong">{money(p.total)}</td>
            <td className="act"><button className="btn sm sec" onClick={() => setOpen(p)}><Printer size={13} /> View / Print</button></td>
          </tr>
        ))}</tbody>
      </table>
    </div></div>
  );
}

function PurchaseView({ rows }: { rows: PurchaseRow[] }) {
  const totalValue = rows.reduce((s, r) => s + r.suggested_order * r.unit_price, 0);
  function exportCsv() {
    const out: (string | number | null)[][] = [["SKU", "Item", "Category", "In WH", "Reorder at", "Monthly need", "Suggested order", "Est. cost"]];
    rows.forEach((r) => out.push([r.sku, r.name, r.category, r.in_wh, r.reorder_at, r.monthly_qty, r.suggested_order, Math.round(r.suggested_order * r.unit_price)]));
    csvDownload(`purchase-order-${new Date().toISOString().slice(0, 10)}.csv`, out);
  }
  return (
    <div className="usage-report">
      <div className="print-head"><h2>Hamsun Supply — Purchase Order</h2><div className="sub">{new Date().toLocaleDateString()}</div></div>
      <div className="toolbar no-print"><div className="spacer" />
        <button className="btn sec" onClick={exportCsv}><Download size={14} /> CSV</button>
        <button className="btn" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button></div>
      <div className="kpis" style={{ gridTemplateColumns: "repeat(2,1fr)", marginBottom: 14 }}>
        <div className="kpi"><div className="lab">Items to order</div><div className="val">{rows.length}</div></div>
        <div className="kpi"><div className="lab">Estimated cost</div><div className="val">{money(totalValue)}</div></div>
      </div>
      <div className="panel"><div className="tablewrap">
        {rows.length === 0 ? <div className="empty">Nothing needs ordering right now.</div> : (
          <table>
            <thead><tr><th>SKU</th><th>Item</th><th>Category</th><th className="num">In WH</th><th className="num">Reorder at</th><th className="num">Monthly</th><th className="num">Order qty</th><th className="num">Est. cost</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.item_id}>
                <td className="mono sub">{r.sku}</td>
                <td className="strong">{r.name}</td>
                <td className="sub">{r.category ?? "—"}</td>
                <td className="num"><span className="stockcell low">{num(r.in_wh)}</span></td>
                <td className="num sub">{num(r.reorder_at)}</td>
                <td className="num sub">{num(r.monthly_qty)}</td>
                <td className="num strong">{num(r.suggested_order)}</td>
                <td className="num">{money(r.suggested_order * r.unit_price)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div></div>
    </div>
  );
}
