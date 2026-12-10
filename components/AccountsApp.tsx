"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Warehouse, ShoppingCart, Search, Download, Printer } from "lucide-react";
import type { Profile, ItemWH, PurchaseRow } from "@/lib/types";
import { fetchItemsWH, fetchPurchaseOrder, signOut } from "@/lib/api";
import { money, num, Toast, csvDownload } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "stock" | "purchase";
const TITLES: Record<Tab, string> = { stock: "Warehouse stock", purchase: "Purchase order" };

export function AccountsApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("purchase");
  const [items, setItems] = useState<ItemWH[]>([]);
  const [purchase, setPurchase] = useState<PurchaseRow[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [i, po] = await Promise.all([fetchItemsWH(), fetchPurchaseOrder()]);
    setItems(i); setPurchase(po);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  const groups: NavGroup[] = [
    { group: "Accounts", items: [
      { key: "purchase", label: "Purchase order", icon: <ShoppingCart size={18} />, count: purchase.length, warn: true },
      { key: "stock", label: "Warehouse stock", icon: <Warehouse size={18} /> },
    ] },
  ];

  return (
    <Shell brandSub="Accounts" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Accounts"} whoSub={profile.email ?? "Accounts"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<div className="spacer-top wh-pill"><span className="d" /> Accounts</div>}>
      {tab === "stock" && <StockView items={items} />}
      {tab === "purchase" && <PurchaseView rows={purchase} />}
      <Toast msg={toast} />
    </Shell>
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
