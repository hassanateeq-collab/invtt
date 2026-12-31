"use client";
import { useEffect, useMemo, useState, useCallback, useRef, Fragment } from "react";
import {
  LayoutDashboard, Warehouse, FileText, ClipboardList, Building2, Truck, Users, Power,
  Search, Plus, Pencil, X, Check, Send, Download, UserPlus, KeyRound, Trash2, Upload, PackagePlus, SlidersHorizontal, Store, TrendingUp, Printer, Clock, CalendarDays, Target, ShoppingCart, BellRing, PackageCheck, Coins, ChevronDown, ChevronRight, Paperclip, ExternalLink, CalendarClock, Boxes,
} from "lucide-react";
import type { Profile, Location, Item, ItemWH, StockRow, Requisition, Dispatch, ReportRow, UserRow, Option, Vendor, Receiver, UsageRow, WhLedgerRow, Benchmark, BranchBenchmark, PurchaseRow, Batch, BatchAlloc, DtbCostRow, DtbCostDetail, GrnRow, GrnLine, POReorderRow } from "@/lib/types";
import {
  fetchLocations, fetchItemsWH, fetchStock, fetchRequisitions, fetchDispatches, fetchReports, fetchUsers, fetchOptions, fetchVendors, fetchReceivers, fetchDispatchUsage, fetchConfig, configSet, warehouseSetOpen, fetchWhLedger, whClosingSave, fetchBenchmarks, benchmarkSave, fetchBranchBenchmarks, branchBenchmarkSave, fetchPurchaseOrder,
  fetchNotifications, notificationsMarkSeen, notifyTest, requisitionReady, requisitionAdminEdit, poCreate, poDelete, fetchPurchaseOrders, fetchPurchaseRows, fetchCosting, fetchCostingDetail, receiptDelete, fetchBranchSpend, fetchBranchSpendDetail, fetchBranchConsumption, fetchReqMsgCounts,
  dtbItemAdd, dtbReceive, fetchDtbCosting, fetchDtbCostingDetail,
  itemUpsert, itemDelete, itemsImport, stockAdjust, whDirectIssue, receiveBatch, billAttach, fileToBill, dispatchCreate, dispatchSend, signOut,
  fetchGrns, grnLineEdit, grnMarkPaid,
  userCreate, userUpdate, userSetPassword, optionAdd, optionUpdate, optionDelete, vendorUpsert, vendorDelete, receiverAdd, receiverDelete,
  fetchBatches, batchAdd, batchDelete, fetchItemImage,
} from "@/lib/api";
import { money, num, fmtDate, fmtYMD, expiryStatus, Modal, Badge, Toast, csvDownload, parseCsv, ReqTimeline, localToday, NotifBell, cx, BillViewer, InstallApp, itemLineMeta, ChatButton, ReqChat } from "@/lib/ui";
import type { Notification, PurchaseOrder, CostingRow, CostingDetail, BranchSpendRow, BranchSpendDetail, BranchConsumptionRow } from "@/lib/types";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "dashboard" | "warehouse" | "whdaily" | "fifo" | "receive" | "reports" | "requisitions" | "branches" | "dispatches" | "usage" | "consumption" | "benchmark" | "purchase" | "costing" | "dtbitems" | "dtbreceive" | "dtbcost" | "users" | "vendors" | "settings";
const TITLES: Record<Tab, string> = {
  dashboard: "Dashboard", warehouse: "Warehouse stock", whdaily: "Warehouse daily inventory", fifo: "FIFO · dated stock & expiry", receive: "Receive stock", reports: "Reports",
  requisitions: "Requisitions", branches: "Branch stock", dispatches: "Dispatches", usage: "Branch usage report", consumption: "Branch consumption · items & cost",
  benchmark: "Benchmark · monthly needs", purchase: "Purchase order", costing: "Costing · per-item spend",
  dtbitems: "DTB items", dtbreceive: "Receive DTB stock", dtbcost: "DTB usage & cost",
  users: "Users", vendors: "Vendors", settings: "Settings · Categories & Packaging",
};

export function AdminApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [locations, setLocations] = useState<Location[]>([]);
  const [items, setItems] = useState<ItemWH[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [receivers, setReceivers] = useState<Receiver[]>([]);
  const [usage, setUsage] = useState<UsageRow[]>([]);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [benchmarks, setBenchmarks] = useState<Benchmark[]>([]);
  const [branchBm, setBranchBm] = useState<BranchBenchmark[]>([]);
  const [purchase, setPurchase] = useState<PurchaseRow[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [chat, setChat] = useState<{ id: string; ref: string; canPost: boolean; lockedReason?: string } | null>(null);
  const openChat = (r: Requisition) => setChat({ id: r.id, ref: r.ref, canPost: r.status === "Pending", lockedReason: "This requisition is closed — messaging is read-only." });
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [l, i, s, r, d, rp, u, o, v, rc, ug, c, bm, po, n, pol, un, bt, bbm] = await Promise.all([
      fetchLocations(), fetchItemsWH(), fetchStock(), fetchRequisitions(), fetchDispatches(), fetchReports(), fetchUsers(), fetchOptions(), fetchVendors(), fetchReceivers(), fetchDispatchUsage(), fetchConfig(), fetchBenchmarks(), fetchPurchaseOrder(), fetchNotifications(), fetchPurchaseOrders(), fetchReqMsgCounts().catch(() => ({})), fetchBatches("WH").catch(() => []), fetchBranchBenchmarks().catch(() => []),
    ]);
    setLocations(l); setItems(i); setStock(s); setReqs(r); setDispatches(d); setReports(rp); setUsers(u); setOptions(o); setVendors(v); setReceivers(rc); setUsage(ug); setCfg(c); setBenchmarks(bm); setPurchase(po); setNotifs(n); setPos(pol); setUnread(un); setBatches(bt); setBranchBm(bbm);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const pending = reqs.filter((r) => r.status === "Pending").length;
  const requested = dispatches.filter((d) => d.status === "Requested").length;
  const toOrder = purchase.length;
  const expiryAlerts = batches.filter((b) => b.qty_remaining > 0 && b.exp_date && (expiryStatus(b.exp_date).days ?? 99) <= 30).length;
  const dtbItems = useMemo(() => items.filter((i) => i.is_dtb), [items]);
  const whOpen = (cfg.warehouse_open ?? "true") !== "false";
  async function toggleWarehouse() {
    try {
      await warehouseSetOpen(!whOpen);
      flash(whOpen ? "Warehouse closed — everyone is notified" : "Warehouse opened");
      await refresh();
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }
  const groups: NavGroup[] = [
    { group: "Overview", items: [{ key: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> }] },
    { group: "Warehouse", items: [
      { key: "warehouse", label: "Warehouse stock", icon: <Warehouse size={18} /> },
      { key: "whdaily", label: "Daily inventory", icon: <CalendarDays size={18} /> },
      { key: "fifo", label: "FIFO / expiry", icon: <CalendarClock size={18} />, count: expiryAlerts, warn: true },
      { key: "receive", label: "Receive", icon: <PackagePlus size={18} /> },
      { key: "reports", label: "Reports", icon: <FileText size={18} /> },
    ] },
    { group: "Purchasing", items: [
      { key: "benchmark", label: "Benchmark", icon: <Target size={18} /> },
      { key: "purchase", label: "Purchase order", icon: <ShoppingCart size={18} />, count: toOrder, warn: true },
      { key: "costing", label: "Costing", icon: <Coins size={18} /> },
    ] },
    { group: "Direct-to-branch (DTB)", items: [
      { key: "dtbitems", label: "DTB items", icon: <Boxes size={18} /> },
      { key: "dtbreceive", label: "Receive DTB", icon: <PackagePlus size={18} /> },
      { key: "dtbcost", label: "DTB usage & cost", icon: <Coins size={18} /> },
    ] },
    { group: "Branches", items: [
      { key: "requisitions", label: "Requisitions", icon: <ClipboardList size={18} />, count: pending, warn: true },
      { key: "branches", label: "Branch stock", icon: <Building2 size={18} /> },
      { key: "dispatches", label: "Dispatches", icon: <Truck size={18} />, count: requested },
      { key: "usage", label: "Usage", icon: <TrendingUp size={18} /> },
      { key: "consumption", label: "Consumption", icon: <Coins size={18} /> },
    ] },
    { group: "Settings", items: [
      { key: "users", label: "Users", icon: <Users size={18} /> },
      { key: "vendors", label: "Vendors", icon: <Store size={18} /> },
      { key: "settings", label: "Settings", icon: <SlidersHorizontal size={18} /> },
    ] },
  ];

  const bell = (
    <NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }}
      onItemClick={() => setTab("requisitions")} />
  );

  return (
    <Shell brandSub="Admin · Warehouse" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Admin"} whoSub={profile.email ?? "Administrator"} onSignOut={() => signOut()}
      title={TITLES[tab]}
      topRight={<><div className="spacer-top" /><button className="btn sec" onClick={toggleWarehouse} title={whOpen ? "Close the warehouse — notify everyone" : "Open the warehouse"} style={{ fontWeight: 700, borderColor: whOpen ? "#b91c1c" : "var(--green)", color: whOpen ? "#b91c1c" : "var(--green)" }}><Power size={15} /> {whOpen ? "Close warehouse" : "Open warehouse"}</button><InstallApp />{bell}<div className="wh-pill"><span className="d" /> Main Warehouse</div></>}>
      {tab === "dashboard" && <Dashboard items={items} reqs={reqs} dispatches={dispatches} reports={reports} profile={profile} />}
      {tab === "warehouse" && <WarehouseTab items={items} options={options} locations={locations} onChanged={refresh} flash={flash} />}
      {tab === "whdaily" && <WhDailyTab flash={flash} tz={cfg.timezone || "Asia/Karachi"} />}
      {tab === "fifo" && <FifoTab batches={batches} items={items} onChanged={refresh} flash={flash} />}
      {tab === "receive" && <ReceiveTab items={items} vendors={vendors} locations={locations} onChanged={refresh} flash={flash} />}
      {tab === "reports" && <ReportsTab reports={reports} />}
      {tab === "requisitions" && <RequisitionsTab reqs={reqs} dispatches={dispatches} items={items} unread={unread} onChat={openChat} onChanged={refresh} flash={flash} />}
      {tab === "branches" && <BranchStockTab stock={stock} locations={locations} items={items} onChanged={refresh} flash={flash} />}
      {tab === "dispatches" && <DispatchesTab dispatches={dispatches} reqs={reqs} onChanged={refresh} flash={flash} />}
      {tab === "usage" && <UsageTab usage={usage} locations={locations} />}
      {tab === "consumption" && <BranchConsumptionTab />}
      {tab === "benchmark" && <BenchmarkTab items={items} benchmarks={benchmarks} branchBm={branchBm} locations={locations} onChanged={refresh} flash={flash} />}
      {tab === "purchase" && <PurchaseTab rows={purchase} items={items} vendors={vendors} pos={pos} onChanged={refresh} flash={flash} />}
      {tab === "costing" && <CostingTab canDelete />}
      {tab === "dtbitems" && <DtbItemsTab items={dtbItems} onChanged={refresh} flash={flash} />}
      {tab === "dtbreceive" && <DtbReceiveTab branches={locations.filter((l) => !l.is_warehouse)} items={dtbItems} onChanged={refresh} flash={flash} />}
      {tab === "dtbcost" && <DtbCostTab />}
      {tab === "users" && <UsersTab users={users} locations={locations} onChanged={refresh} flash={flash} />}
      {tab === "vendors" && <VendorsTab vendors={vendors} onChanged={refresh} flash={flash} />}
      {tab === "settings" && <SettingsTab options={options} locations={locations} receivers={receivers} cfg={cfg} onChanged={refresh} flash={flash} />}
      {chat && <ReqChat reqId={chat.id} reqRef={chat.ref} role={profile.role} canPost={chat.canPost} lockedReason={chat.lockedReason} onClose={() => { setChat(null); refresh(); }} />}
      <Toast msg={toast} />
    </Shell>
  );
}

const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "amber" : s === "Prepared" ? "indigo" : s === "Ready" ? "indigo" : s === "Collected" ? "green" : "red";
const dispTone = (s: string) => s === "Requested" ? "amber" : s === "In transit" ? "indigo" : "green";
function batchText(alloc: BatchAlloc[] | null | undefined): string {
  if (!alloc || alloc.length === 0) return "";
  return alloc.map((a) => `${a.exp ? "EXP " + fmtYMD(a.exp) : a.mfg ? "MFG " + fmtYMD(a.mfg) : "undated"} ×${num(a.qty)}`).join(", ");
}

const RCV_RANGES: { key: string; label: string; days: number | "month" | "all" }[] = [
  { key: "today", label: "Today", days: 0 },
  { key: "7", label: "Last 7 days", days: 7 },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "month", label: "This month", days: "month" },
  { key: "all", label: "All time", days: "all" },
];
function rangeStart(days: number | "month" | "all"): Date | null {
  if (days === "all") return null;
  const d = new Date();
  if (days === "month") { d.setDate(1); d.setHours(0, 0, 0, 0); return d; }
  if (days === 0) { d.setHours(0, 0, 0, 0); return d; }
  d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days); return d;
}

function Dashboard({ items, reqs, dispatches, reports, profile }: { items: ItemWH[]; reqs: Requisition[]; dispatches: Dispatch[]; reports: ReportRow[]; profile: Profile }) {
  const TZ = "Asia/Karachi";
  const whValue = items.reduce((s, i) => s + i.wh_value, 0);
  const [rcvKey, setRcvKey] = useState("30");
  const [rFrom, setRFrom] = useState(localToday(TZ));
  const [rTo, setRTo] = useState(localToday(TZ));
  const [showRep, setShowRep] = useState(false);

  const rcv = useMemo(() => {
    const r = RCV_RANGES.find((x) => x.key === rcvKey)!;
    const start = rangeStart(r.days);
    const rows = reports.filter((x) => x.type === "Receipt" && (x.location ?? "WH") === "WH" && (!start || new Date(x.ts) >= start));
    const total = rows.reduce((s, x) => s + (x.total ?? 0), 0);
    const grns = new Set(rows.map((x) => x.ref).filter(Boolean));
    return { total, lines: rows.length, grns: grns.size };
  }, [reports, rcvKey]);

  // Shared report data for both the on-screen report and the printable version.
  const rep = useMemo(() => {
    const from = rFrom <= rTo ? rFrom : rTo;
    const to = rFrom <= rTo ? rTo : rFrom;
    const label = from === to ? from : `${from} → ${to}`;
    const inRange = (ts: string | null | undefined) => { if (!ts) return false; const d = new Date(ts).toLocaleDateString("en-CA", { timeZone: TZ }); return d >= from && d <= to; };
    const receipts = reports.filter((r) => r.type === "Receipt" && (r.location ?? "WH") === "WH" && inRange(r.ts));
    const rcvTotal = receipts.reduce((s, r) => s + (r.total ?? 0), 0);
    const disp = dispatches.filter((d) => inRange(d.dispatched_at ?? d.created_at));
    const rqs = reqs.filter((r) => inRange(r.created_at) || inRange(r.decided_at) || inRange(r.ready_at) || inRange(r.collected_at));
    const inv = [...items].sort((a, b) => a.name.localeCompare(b.name));
    const oos = inv.filter((i) => i.wh_qty <= 0);
    const invValue = inv.reduce((s, i) => s + i.wh_value, 0);
    const priceMap = new Map(items.map((i) => [i.id, i.unit_price ?? 0]));
    const dispBranches = [...new Set(disp.map((d) => d.to_branch))].sort();
    let dispTotal = 0;
    const dispGroups = dispBranches.map((br) => {
      const ds = disp.filter((d) => d.to_branch === br);
      let brTotal = 0;
      const lines = ds.flatMap((d) => d.dispatch_lines.map((l) => {
        const price = priceMap.get(l.item_id) ?? 0; const val = price * l.qty; brTotal += val;
        return { dn: d.dn || d.ref, name: l.items?.name ?? "", qty: l.qty, price, val };
      }));
      dispTotal += brTotal;
      const heads = ds.map((d) => `${d.dn || d.ref} (${d.received_by || "—"}, ${d.status})`).join("; ");
      return { br, heads, lines, brTotal };
    });
    return { from, to, label, receipts, rcvTotal, disp, rqs, inv, oos, invValue, dispGroups, dispTotal };
  }, [rFrom, rTo, reports, dispatches, reqs, items]);

  const tiles = [
    ["Warehouse stock value", money(whValue)],
    ["Items to order", String(items.filter((i) => i.low).length)],
    ["Pending requisitions", String(reqs.filter((r) => r.status === "Pending").length)],
    ["Dispatches in transit", String(dispatches.filter((d) => d.status === "In transit").length)],
  ];

  function printDayReport() {
    const { label, receipts, rcvTotal, disp, rqs, inv, oos, invValue, dispGroups, dispTotal } = rep;
    const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
    const rs = (n: number) => "Rs " + Math.round(n).toLocaleString();

    const rcvRows = receipts.length
      ? receipts.map((r) => `<tr><td>${esc(r.ref)}</td><td>${esc(r.items?.name)}</td><td class="n">${num(r.qty ?? 0)}</td><td class="n">${r.unit_price != null ? rs(r.unit_price) : "—"}</td><td class="n">${r.total != null ? rs(r.total) : "—"}</td><td>${esc(r.vendor || r.supplier || "—")}</td><td>${esc(r.by_user || "—")}</td></tr>`).join("")
      : `<tr><td colspan="7" class="empty">No warehouse receivings in this range.</td></tr>`;
    const dispRows = dispGroups.length
      ? dispGroups.map((g) => {
          const lines = g.lines.map((l) => `<tr><td>${esc(l.dn)}</td><td>${esc(l.name)}</td><td class="n">${num(l.qty)}</td><td class="n">${rs(l.price)}</td><td class="n">${rs(l.val)}</td></tr>`).join("");
          return `<tr class="grp"><td colspan="5">${esc(g.br)} · ${esc(g.heads)}</td></tr>${lines}<tr class="sub"><td colspan="4">${esc(g.br)} subtotal</td><td class="n">${rs(g.brTotal)}</td></tr>`;
        }).join("")
      : `<tr><td colspan="5" class="empty">No dispatches in this range.</td></tr>`;
    const rqRows = rqs.length
      ? rqs.map((r) => `<tr><td>${esc(r.ref)}</td><td>${esc(r.branch)}</td><td>${esc(r.raised_by || "—")}</td><td>${esc(r.decided_by || "—")}</td><td>${esc(r.prepared_by || "—")}</td><td>${esc(r.ready_by || "—")}</td><td>${esc(r.status)}</td></tr>`).join("")
      : `<tr><td colspan="7" class="empty">No requisition activity in this range.</td></tr>`;
    const invRows = inv.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.sku)}</td><td class="n">${num(i.wh_qty)} ${esc(i.packaging || "")}</td><td class="n">${rs(i.wh_value)}</td></tr>`).join("");
    const oosRows = oos.length
      ? oos.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.sku)}</td><td>${esc(i.company || "—")}</td></tr>`).join("")
      : `<tr><td colspan="3" class="empty">Nothing out of stock.</td></tr>`;

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Report ${esc(label)}</title>
<style>
*{box-sizing:border-box} body{font:13px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;margin:28px}
h1{font-size:20px;margin:0 0 2px} h2{font-size:14px;margin:22px 0 8px;border-bottom:2px solid #111;padding-bottom:4px}
.meta{color:#555;font-size:12px;margin-bottom:6px}
table{width:100%;border-collapse:collapse;margin-top:6px} th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#f3f4f6;font-size:11px;text-transform:uppercase;letter-spacing:.03em} td.n,th.n{text-align:right;white-space:nowrap}
.empty{color:#888;text-align:center;font-style:italic} tfoot td{font-weight:700;background:#fafafa}
tr.grp td{background:#eef2ff;font-weight:700} tr.sub td{background:#fafafa;font-weight:700}
.sum{display:flex;gap:26px;margin:10px 0 2px;flex-wrap:wrap} .sum div{font-size:12px;color:#555} .sum b{display:block;font-size:17px;color:#111}
@media print{body{margin:12mm} h2{page-break-after:avoid} tr{page-break-inside:avoid}}
</style></head><body>
<h1>Warehouse Report</h1>
<div class="meta">${esc(label)} · Main Warehouse · generated by ${esc(profile.full_name || "Admin")} on ${esc(new Date().toLocaleString())}</div>
<div class="sum">
  <div>Warehouse receiving<b>${rs(rcvTotal)}</b></div>
  <div>Receiving lines<b>${receipts.length}</b></div>
  <div>Dispatches<b>${disp.length}</b></div>
  <div>Requisition activity<b>${rqs.length}</b></div>
  <div>Inventory value (now)<b>${rs(invValue)}</b></div>
  <div>Out of stock<b>${oos.length}</b></div>
</div>
<h2>Warehouse receivings &amp; expenses</h2>
<table><thead><tr><th>GRN</th><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Total</th><th>Vendor</th><th>Received by</th></tr></thead>
<tbody>${rcvRows}</tbody><tfoot><tr><td colspan="4">Total received</td><td class="n">${rs(rcvTotal)}</td><td colspan="2"></td></tr></tfoot></table>
<h2>Branch-wise dispatch</h2>
<table><thead><tr><th>DN</th><th>Item</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">Value</th></tr></thead>
<tbody>${dispRows}</tbody><tfoot><tr><td colspan="4">Total dispatched (value)</td><td class="n">${rs(dispTotal)}</td></tr></tfoot></table>
<h2>Requisitions</h2>
<table><thead><tr><th>Ref</th><th>Branch</th><th>Requester</th><th>Approved by</th><th>Dispatcher</th><th>Readied by (admin)</th><th>Status</th></tr></thead><tbody>${rqRows}</tbody></table>
<h2>Warehouse inventory (as of now)</h2>
<table><thead><tr><th>Item</th><th>SKU</th><th class="n">In warehouse</th><th class="n">Value</th></tr></thead>
<tbody>${invRows}</tbody><tfoot><tr><td colspan="3">Total inventory value</td><td class="n">${rs(invValue)}</td></tr></tfoot></table>
<h2>Out of stock</h2>
<table><thead><tr><th>Item</th><th>SKU</th><th>Supplier / brand</th></tr></thead><tbody>${oosRows}</tbody></table>
<script>window.onload=function(){setTimeout(function(){window.print()},250)}</script>
</body></html>`;

    const w = window.open("", "_blank");
    if (!w) { alert("Please allow pop-ups to print the report."); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }

  return (
    <>
      <div className="kpis">
        {tiles.map(([l, v]) => <div className="kpi" key={l}><div className="lab">{l}</div><div className="val">{v}</div></div>)}
        <div className="kpi">
          <div className="lab" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span>Warehouse receiving</span>
            <select value={rcvKey} onChange={(e) => setRcvKey(e.target.value)}
              style={{ fontSize: 11, padding: "2px 6px", borderRadius: 6, border: "1px solid var(--line)", fontWeight: 600 }}>
              {RCV_RANGES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </div>
          <div className="val">{money(rcv.total)}</div>
          <div className="sub">{rcv.lines} lines · {rcv.grns} receipts</div>
        </div>
      </div>
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="ph" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <h3>Report</h3>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="sub">From</span>
            <input type="date" value={rFrom} max={localToday(TZ)} onChange={(e) => setRFrom(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }} />
            <span className="sub">to</span>
            <input type="date" value={rTo} max={localToday(TZ)} onChange={(e) => setRTo(e.target.value)}
              style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }} />
            <button className="btn sec" onClick={() => setShowRep((v) => !v)}><FileText size={15} /> {showRep ? "Hide report" : "View report"}</button>
            <button className="btn" onClick={printDayReport}><Printer size={15} /> Print report</button>
          </div>
        </div>
        <div style={{ padding: "12px 18px" }} className="sub">View or print everything for the chosen day or date range — warehouse receivings &amp; expenses, branch-wise dispatches with prices, requisitions (requester, approver, dispatcher, admin), plus current warehouse inventory and out-of-stock items. Leave both dates the same for a single day.</div>
      </div>

      {showRep && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div className="ph" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <h3>Report · {rep.label}</h3>
            <button className="btn sm sec" onClick={printDayReport}><Printer size={13} /> Print</button>
          </div>
          <div className="kpis" style={{ padding: "12px 16px 4px" }}>
            {([
              ["Warehouse receiving", money(rep.rcvTotal)],
              ["Receiving lines", String(rep.receipts.length)],
              ["Dispatches", String(rep.disp.length)],
              ["Dispatched value", money(rep.dispTotal)],
              ["Inventory value (now)", money(rep.invValue)],
              ["Out of stock", String(rep.oos.length)],
            ] as [string, string][]).map(([l, v]) => <div className="kpi" key={l}><div className="lab">{l}</div><div className="val" style={{ fontSize: 18 }}>{v}</div></div>)}
          </div>

          <div style={{ padding: "6px 16px 2px" }}><h4 style={{ margin: "10px 0 4px" }}>Warehouse receivings &amp; expenses</h4></div>
          <div className="tablewrap" style={{ maxHeight: "40vh" }}>
            <table>
              <thead><tr><th>GRN</th><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Total</th><th>Vendor</th><th>Received by</th></tr></thead>
              <tbody>
                {rep.receipts.length === 0 ? <tr><td colSpan={7}><div className="empty">No warehouse receivings in this range.</div></td></tr> :
                  rep.receipts.map((r, i) => (
                    <tr key={i}><td className="mono sub">{r.ref}</td><td className="strong">{r.items?.name}</td><td className="num">{num(r.qty ?? 0)}</td><td className="num">{r.unit_price != null ? money(r.unit_price) : "—"}</td><td className="num">{r.total != null ? money(r.total) : "—"}</td><td className="sub">{r.vendor || r.supplier || "—"}</td><td className="sub">{r.by_user || "—"}</td></tr>
                  ))}
              </tbody>
              {rep.receipts.length > 0 && <tfoot><tr><td colSpan={4} className="num strong">Total received</td><td className="num strong">{money(rep.rcvTotal)}</td><td colSpan={2} /></tr></tfoot>}
            </table>
          </div>

          <div style={{ padding: "6px 16px 2px" }}><h4 style={{ margin: "14px 0 4px" }}>Branch-wise dispatch</h4></div>
          <div className="tablewrap" style={{ maxHeight: "40vh" }}>
            <table>
              <thead><tr><th>DN</th><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Value</th></tr></thead>
              <tbody>
                {rep.dispGroups.length === 0 ? <tr><td colSpan={5}><div className="empty">No dispatches in this range.</div></td></tr> :
                  rep.dispGroups.map((g) => (
                    <Fragment key={g.br}>
                      <tr><td colSpan={5} className="strong" style={{ background: "var(--chip, #eef2ff)" }}>{g.br} · {g.heads}</td></tr>
                      {g.lines.map((l, i) => (
                        <tr key={i}><td className="sub">{l.dn}</td><td>{l.name}</td><td className="num">{num(l.qty)}</td><td className="num">{money(l.price)}</td><td className="num">{money(l.val)}</td></tr>
                      ))}
                      <tr><td colSpan={4} className="num strong">{g.br} subtotal</td><td className="num strong">{money(g.brTotal)}</td></tr>
                    </Fragment>
                  ))}
              </tbody>
              {rep.dispGroups.length > 0 && <tfoot><tr><td colSpan={4} className="num strong">Total dispatched (value)</td><td className="num strong">{money(rep.dispTotal)}</td></tr></tfoot>}
            </table>
          </div>

          <div style={{ padding: "6px 16px 2px" }}><h4 style={{ margin: "14px 0 4px" }}>Requisitions</h4></div>
          <div className="tablewrap" style={{ maxHeight: "40vh" }}>
            <table>
              <thead><tr><th>Ref</th><th>Branch</th><th>Requester</th><th>Approved by</th><th>Dispatcher</th><th>Readied by</th><th>Status</th></tr></thead>
              <tbody>
                {rep.rqs.length === 0 ? <tr><td colSpan={7}><div className="empty">No requisition activity in this range.</div></td></tr> :
                  rep.rqs.map((r) => (
                    <tr key={r.id}><td className="mono sub">{r.ref}</td><td>{r.branch}</td><td className="sub">{r.raised_by || "—"}</td><td className="sub">{r.decided_by || "—"}</td><td className="sub">{r.prepared_by || "—"}</td><td className="sub">{r.ready_by || "—"}</td><td><Badge tone={statusTone(r.status) as "amber"}>{r.status}</Badge></td></tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div style={{ padding: "6px 16px 2px" }}><h4 style={{ margin: "14px 0 4px" }}>Warehouse inventory (as of now)</h4></div>
          <div className="tablewrap" style={{ maxHeight: "44vh" }}>
            <table>
              <thead><tr><th>Item</th><th>SKU</th><th className="num">In warehouse</th><th className="num">Value</th></tr></thead>
              <tbody>
                {rep.inv.map((i) => (
                  <tr key={i.id}><td className="strong">{i.name}</td><td className="mono sub">{i.sku}</td><td className="num">{num(i.wh_qty)} {i.packaging ?? ""}</td><td className="num">{money(i.wh_value)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={3} className="num strong">Total inventory value</td><td className="num strong">{money(rep.invValue)}</td></tr></tfoot>
            </table>
          </div>

          <div style={{ padding: "6px 16px 2px" }}><h4 style={{ margin: "14px 0 4px" }}>Out of stock</h4></div>
          <div className="tablewrap" style={{ maxHeight: "36vh", marginBottom: 6 }}>
            <table>
              <thead><tr><th>Item</th><th>SKU</th><th>Supplier / brand</th></tr></thead>
              <tbody>
                {rep.oos.length === 0 ? <tr><td colSpan={3}><div className="empty">Nothing out of stock.</div></td></tr> :
                  rep.oos.map((i) => <tr key={i.id}><td className="strong">{i.name}</td><td className="mono sub">{i.sku}</td><td className="sub">{i.company || "—"}</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="grid2">
        <div className="panel">
          <div className="ph"><h3>Items to re-order</h3></div>
          <div className="tablewrap">
            {items.filter((i) => i.low).length === 0 ? <div className="empty">Nothing below buffer.</div> : (
              <table><tbody>
                {items.filter((i) => i.low).slice(0, 12).map((i) => (
                  <tr key={i.id}><td className="strong">{i.name}<div className="sub">{i.sku}</div></td>
                    <td className="num"><span className="stockcell low">{num(i.wh_qty)}</span></td></tr>
                ))}
              </tbody></table>
            )}
          </div>
        </div>
        <div className="panel">
          <div className="ph"><h3>Pending requisitions</h3></div>
          <div className="list">
            {reqs.filter((r) => r.status === "Pending").length === 0 ? <div className="empty">None waiting.</div> :
              reqs.filter((r) => r.status === "Pending").slice(0, 8).map((r) => (
                <div className="li" key={r.id}>
                  <div className="t">{r.ref}<span>{r.branch} · {r.raised_by}</span></div>
                  <div className="r"><Badge tone="amber">{r.requisition_lines.length} items</Badge></div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </>
  );
}

// ---- Warehouse -------------------------------------------------------------
function ItemPhoto({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    let on = true;
    fetchItemImage(id).then((d) => { if (on && d?.image_b64) setSrc(`data:${d.image_mime || "image/jpeg"};base64,${d.image_b64}`); }).catch(() => {});
    return () => { on = false; };
  }, [id]);
  if (!src) return <span className="sub">—</span>;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onClick={() => setBig(true)} style={{ width: 36, height: 36, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)", cursor: "zoom-in", display: "block" }} />
      {big && (
        <div onClick={() => setBig(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.72)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, cursor: "zoom-out", padding: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" style={{ maxWidth: "92vw", maxHeight: "88vh", borderRadius: 10 }} />
        </div>
      )}
    </>
  );
}
function WarehouseTab({ items, options, locations, onChanged, flash }: { items: ItemWH[]; options: Option[]; locations: Location[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<ItemWH | null>(null);
  const [adjust, setAdjust] = useState<ItemWH | null>(null);
  const [issue, setIssue] = useState<ItemWH | null>(null);
  const branches = useMemo(() => locations.filter((l) => !l.is_warehouse), [locations]);
  const [addNew, setAddNew] = useState(false);
  const [importing, setImporting] = useState(false);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? items.filter((i) => (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)) : items.slice();
    return list.sort((a, b) => {
      const ca = a.category ?? "￿", cb = b.category ?? "￿"; // uncategorised last
      return ca === cb ? a.name.localeCompare(b.name) : ca.localeCompare(cb);
    });
  }, [items, q]);
  async function del(i: ItemWH) {
    if (!confirm(`Delete "${i.name}"? If it has stock history it will be archived (hidden) instead of erased.`)) return;
    try { const r = await itemDelete(i.id); flash(r === "archived" ? "Item archived" : "Item deleted"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }
  function exportCsv() {
    const out: (string | number | null)[][] = [["SKU", "Item", "Company", "Category", "Packaging", "Weight", "Unit price", "In WH", "Stock value"]];
    rows.forEach((i) => out.push([i.sku, i.name, i.company, i.category, i.packaging, i.pack_size, i.unit_price, i.wh_qty, i.wh_value]));
    csvDownload(`warehouse-stock-${new Date().toISOString().slice(0, 10)}.csv`, out);
  }
  return (
    <>
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <div className="spacer" />
        <button className="btn sec" onClick={() => setImporting(true)}><Upload size={15} /> Import data</button>
        <button className="btn sec" onClick={exportCsv}><Download size={15} /> Download CSV</button>
        <button className="btn" onClick={() => setAddNew(true)}><Plus size={15} /> Add item</button>
      </div>
      <div className="panel">
        <div className="tablewrap">
          <table>
            <thead><tr>
              <th>Photo</th><th>SKU</th><th>Item</th><th>Category</th><th>Market</th><th>Packaging</th><th className="num">Unit price</th>
              <th className="num">In WH</th><th className="num">Value</th><th>Status</th><th className="num">Actions</th>
            </tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={11}><div className="empty">No items.</div></td></tr> :
                rows.map((i) => (
                  <tr key={i.id}>
                    <td>{i.has_image ? <ItemPhoto id={i.id} /> : <span className="sub">—</span>}</td>
                    <td className="mono sub">{i.sku}</td>
                    <td className="strong">{i.name}{i.company ? <div className="sub">{i.company}</div> : null}</td>
                    <td className="sub">{i.category ?? "—"}</td>
                    <td className="sub">{i.market ?? "—"}</td>
                    <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                    <td className="num">{money(i.unit_price)}</td>
                    <td className="num">{i.is_dtb ? <span className="sub">—</span> : <span className={"stockcell" + (i.low ? " low" : i.wh_qty === 0 ? " zero" : "")}>{num(i.wh_qty)}</span>}</td>
                    <td className="num">{i.is_dtb ? <span className="sub">—</span> : money(i.wh_value)}</td>
                    <td>{i.is_dtb ? <Badge tone="indigo">DTB</Badge> : i.low ? <Badge tone="red">Low</Badge> : <Badge tone="green">OK</Badge>}</td>
                    <td className="act">
                      {!i.is_dtb && <><button className="btn sm sec" title="Issue to a branch (direct expense)" onClick={() => setIssue(i)}><Truck size={13} /></button>{" "}</>}
                      <button className="btn sm sec" title="Adjust quantity" onClick={() => setAdjust(i)}><SlidersHorizontal size={13} /></button>{" "}
                      <button className="btn sm sec" title="Edit item" onClick={() => setEdit(i)}><Pencil size={13} /></button>{" "}
                      <button className="btn sm danger" title="Delete / archive" onClick={() => del(i)}><Trash2 size={13} /></button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      {(addNew || edit) && <ItemModal item={edit} options={options} onClose={() => { setAddNew(false); setEdit(null); }} onSaved={async (m) => { setAddNew(false); setEdit(null); flash(m); await onChanged(); }} />}
      {adjust && <AdjustModal item={adjust} onClose={() => setAdjust(null)} onSaved={async (m) => { setAdjust(null); flash(m); await onChanged(); }} />}
      {issue && <DirectIssueModal item={issue} branches={branches} onClose={() => setIssue(null)} onSaved={async (m) => { setIssue(null); flash(m); await onChanged(); }} />}
      {importing && <ImportModal onClose={() => setImporting(false)} onSaved={async (m) => { setImporting(false); flash(m); await onChanged(); }} />}
    </>
  );
}

function AdjustModal({ item, onClose, onSaved }: { item: ItemWH; onClose: () => void; onSaved: (m: string) => void }) {
  const [qty, setQty] = useState(String(item.wh_qty));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const newQty = qty === "" ? item.wh_qty : Number(qty);
  const delta = newQty - item.wh_qty;
  async function save() {
    if (qty === "" || Number(qty) < 0 || Number.isNaN(Number(qty))) { alert("Enter a valid quantity."); return; }
    setBusy(true);
    try { await stockAdjust(item.id, Number(qty), reason.trim() || null); onSaved(`${item.name} set to ${num(Number(qty))}`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Adjust warehouse quantity" onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || delta === 0} onClick={save}><Check size={15} /> Save adjustment</button></>}>
      <div className="sub" style={{ marginBottom: 14 }}><b style={{ color: "var(--ink)" }}>{item.name}</b> · {item.sku}{item.company ? ` · ${item.company}` : ""}</div>
      <div className="row2">
        <div className="field"><label>Current in warehouse</label><input value={num(item.wh_qty)} disabled /></div>
        <div className="field"><label>New quantity</label><input autoFocus type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
      </div>
      {delta !== 0 && <div className="hint" style={{ marginTop: 0 }}>Change of <b style={{ color: delta > 0 ? "var(--green)" : "var(--red)" }}>{delta > 0 ? "+" : ""}{num(delta)}</b> will be logged as an adjustment in Reports.</div>}
      <div className="field"><label>Reason (optional)</label><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. stock count correction, damage, wastage" /></div>
    </Modal>
  );
}

// Issue goods straight out of the warehouse to a branch as a direct expense.
// Deducts warehouse stock AND books the branch expense — no requisition needed.
function DirectIssueModal({ item, branches, onClose, onSaved }: { item: ItemWH; branches: Location[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [branch, setBranch] = useState(branches[0]?.code ?? "");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const n = qty === "" ? 0 : Number(qty);
  const over = n > item.wh_qty;
  const value = (Number.isFinite(n) ? n : 0) * (item.unit_price ?? 0);
  async function save() {
    if (!branch) { alert("Pick a branch to issue to."); return; }
    if (qty === "" || n <= 0 || Number.isNaN(n)) { alert("Enter a valid quantity."); return; }
    if (over) { alert(`Only ${num(item.wh_qty)} in warehouse.`); return; }
    setBusy(true);
    try {
      await whDirectIssue(item.id, branch, n, note.trim() || null);
      const bn = branches.find((b) => b.code === branch)?.name ?? branch;
      onSaved(`Issued ${num(n)} ${item.name} to ${bn} — warehouse reduced & expense recorded`);
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Issue to a branch (direct expense)" onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || over || qty === "" || n <= 0} onClick={save}><Truck size={15} /> Issue & record expense</button></>}>
      <div className="sub" style={{ marginBottom: 14 }}><b style={{ color: "var(--ink)" }}>{item.name}</b> · {item.sku}{item.company ? ` · ${item.company}` : ""}</div>
      <div className="row2">
        <div className="field"><label>Issue to branch</label>
          <select value={branch} onChange={(e) => setBranch(e.target.value)}>{branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select>
        </div>
        <div className="field"><label>Quantity</label>
          <input autoFocus type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} style={over ? { borderColor: "#dc2626", color: "#dc2626" } : undefined} />
        </div>
      </div>
      <div className="hint" style={{ marginTop: 0 }}>In warehouse now: <b>{num(item.wh_qty)}</b>{n > 0 && !over ? <> · after issue: <b>{num(item.wh_qty - n)}</b> · expense: <b>{money(value)}</b></> : null}</div>
      {over && <div className="hint" style={{ color: "var(--red)" }}>Only {num(item.wh_qty)} in warehouse — reduce the quantity.</div>}
      <div className="field"><label>Note (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. room freshener for FSL, cleaning use" /></div>
      <div className="hint" style={{ marginTop: 6 }}>This removes the stock from the warehouse and records it as that branch&apos;s expense (shown in Branch consumption). It does <b>not</b> add to the branch&apos;s own stock.</div>
    </Modal>
  );
}

function ImportModal({ onClose, onSaved }: { onClose: () => void; onSaved: (m: string) => void }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pick(key: string, header: string[], r: string[]): string {
    const aliases: Record<string, string[]> = {
      name: ["item", "name", "items", "item name"],
      company: ["company", "brand", "company names"],
      category: ["category"],
      packaging: ["packaging", "unit", "units"],
      pack_size: ["weight", "pack size", "pack_size", "size"],
      unit_price: ["unit price", "price", "rate", "rates", "unit_price"],
      wh_qty: ["in wh", "stock", "qty", "opening", "warehouse", "wh"],
    };
    const idx = header.findIndex((h) => (aliases[key] ?? []).includes(h.trim().toLowerCase()));
    return idx >= 0 ? (r[idx] ?? "").trim() : "";
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setFileName(f.name); setErr(null);
    try {
      const text = await f.text();
      const grid = parseCsv(text);
      if (grid.length < 2) { setErr("No data rows found."); setRows([]); return; }
      const header = grid[0].map((h) => h.trim().toLowerCase());
      const parsed: Record<string, unknown>[] = [];
      for (const r of grid.slice(1)) {
        const name = pick("name", header, r);
        if (!name) continue;
        const priceRaw = pick("unit_price", header, r).replace(/[^0-9.\-]/g, "");
        const qtyRaw = pick("wh_qty", header, r).replace(/[^0-9.\-]/g, "");
        parsed.push({
          name, company: pick("company", header, r) || null, category: pick("category", header, r) || null,
          packaging: pick("packaging", header, r) || null, pack_size: pick("pack_size", header, r) || null,
          unit_price: priceRaw ? Number(priceRaw) : 0, wh_qty: qtyRaw ? Number(qtyRaw) : 0,
        });
      }
      if (!parsed.length) setErr("Couldn't find an 'Item' column with names.");
      setRows(parsed);
    } catch { setErr("Could not read the file."); }
  }

  async function run() {
    setBusy(true);
    try { const n = await itemsImport(rows); onSaved(`Imported ${n} item${n === 1 ? "" : "s"}`); }
    catch (e) { setErr(e instanceof Error ? e.message : "Import failed"); setBusy(false); }
  }

  return (
    <Modal title="Import items from CSV" onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !rows.length} onClick={run}>Import {rows.length || ""} items</button></>}>
      <div className="sub">
        Upload a CSV. Recognised columns (any order, case-insensitive): <b>Item</b> (required), Company, Category,
        Packaging, Weight, Unit price, In WH. Tip: use <b>Download CSV</b> as the template.
      </div>
      <div className="field">
        <label>CSV file</label>
        <input type="file" accept=".csv,text/csv" onChange={onFile} />
      </div>
      {fileName && <div className="sub">{fileName} · {rows.length} row{rows.length === 1 ? "" : "s"} ready</div>}
      {err && <div className="ferr">{err}</div>}
      {rows.length > 0 && (
        <div style={{ maxHeight: 220, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
          {rows.slice(0, 20).map((r, i) => (
            <div className="dnrow" key={i} style={{ padding: "6px 12px" }}>
              <span>{String(r.name)}<div className="sub">{[r.company, r.packaging, r.pack_size].filter(Boolean).join(" · ")}</div></span>
              <b>{Number(r.unit_price) ? money(Number(r.unit_price)) : ""}{Number(r.wh_qty) ? ` · ${num(Number(r.wh_qty))} WH` : ""}</b>
            </div>
          ))}
          {rows.length > 20 && <div className="sub" style={{ padding: "6px 12px" }}>+ {rows.length - 20} more…</div>}
        </div>
      )}
    </Modal>
  );
}

function ItemModal({ item, options, onClose, onSaved }: { item: ItemWH | null; options: Option[]; onClose: () => void; onSaved: (m: string) => void }) {
  const cats = options.filter((o) => o.kind === "category").map((o) => o.value);
  const pkgs = options.filter((o) => o.kind === "packaging").map((o) => o.value);
  const [f, setF] = useState({
    name: item?.name ?? "", company: item?.company ?? "", vendor: item?.vendor ?? "", market: item?.market ?? "", category: item?.category ?? "",
    packaging: item?.packaging ?? "", pack_size: item?.pack_size ?? "", unit_price: String(item?.unit_price ?? ""),
    wh_qty: String(item?.wh_qty ?? ""),
  });
  const [isDtb, setIsDtb] = useState(item?.is_dtb ?? false);
  const [isHk, setIsHk] = useState(item?.is_housekeeping ?? false);
  const [photo, setPhoto] = useState<{ b64: string; mime: string } | null>(null);
  const [photoTouched, setPhotoTouched] = useState(false);
  const [existingPhoto, setExistingPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  useEffect(() => {
    let on = true;
    if (item?.has_image) fetchItemImage(item.id).then((d) => { if (on && d?.image_b64) setExistingPhoto(`data:${d.image_mime || "image/jpeg"};base64,${d.image_b64}`); }).catch(() => {});
    return () => { on = false; };
  }, [item]);
  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    try { const up = await fileToBill(file); setPhoto({ b64: up.b64, mime: up.mime }); setPhotoTouched(true); }
    catch { alert("Could not read the photo."); }
  }
  async function save() {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = { id: item?.id, name: f.name.trim(), company: f.company.trim() || null, vendor: f.vendor.trim() || null, market: f.market.trim() || null, category: f.category.trim() || null,
        packaging: f.packaging.trim() || null, pack_size: f.pack_size.trim() || null, unit_price: Number(f.unit_price) || 0,
        is_dtb: isDtb, is_housekeeping: isHk, wh_qty: f.wh_qty === "" ? null : Number(f.wh_qty) || 0 };
      if (photoTouched) { payload.image_b64 = photo?.b64 ?? ""; payload.image_mime = photo?.mime ?? ""; }
      await itemUpsert(payload);
      onSaved(item ? "Item updated" : "Item added");
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={item ? `Edit ${item.sku}` : "Add item"} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.name.trim()} onClick={save}>{item ? "Save" : "Add item"}</button></>}>
      <div className="field"><label>Item name</label><input value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label>Company / brand</label><input value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
        <div className="field"><label>Vendor / supplier</label><input value={f.vendor} onChange={(e) => set("vendor", e.target.value)} placeholder="Supplier name" /></div>
      </div>
      <div className="field"><label>Market</label><input value={f.market} onChange={(e) => set("market", e.target.value)} placeholder="Market / shop where it's bought" /></div>
      <div className="row2">
        <div className="field"><label>Category</label>
          <input list="opt-categories" value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="Pick or type…" />
          <datalist id="opt-categories">{cats.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div className="field"><label>Packaging</label>
          <input list="opt-packaging" placeholder="BOX / PCS / KG" value={f.packaging} onChange={(e) => set("packaging", e.target.value)} />
          <datalist id="opt-packaging">{pkgs.map((p) => <option key={p} value={p} />)}</datalist>
        </div>
      </div>
      <div className="field"><label>Weight / pack size</label><input placeholder="1 KG" value={f.pack_size} onChange={(e) => set("pack_size", e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label>Unit price</label><input type="number" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value)} /></div>
        <div className="field"><label>Warehouse stock</label><input type="number" value={f.wh_qty} onChange={(e) => set("wh_qty", e.target.value)} placeholder="0" disabled={isDtb} /></div>
      </div>
      <div className="field">
        <label>Photo (optional)</label>
        {(photo || existingPhoto) ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo ? `data:${photo.mime};base64,${photo.b64}` : existingPhoto!} alt="item" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />
            <label className="btn sec" style={{ cursor: "pointer" }}><Upload size={14} /> Change
              <input type="file" accept="image/*" style={{ display: "none" }} onChange={onPhoto} /></label>
            <button className="btn sm sec" onClick={() => { setPhoto(null); setExistingPhoto(null); setPhotoTouched(true); }}><X size={13} /> Remove</button>
          </div>
        ) : (
          <label className="btn sec" style={{ cursor: "pointer" }}><Upload size={14} /> Upload photo
            <input type="file" accept="image/*" style={{ display: "none" }} onChange={onPhoto} /></label>
        )}
      </div>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 9, cursor: "pointer", marginTop: 4 }}>
        <input type="checkbox" checked={isDtb} onChange={(e) => setIsDtb(e.target.checked)} style={{ marginTop: 3 }} />
        <span><span className="strong" style={{ fontSize: 13 }}>Direct-to-branch (DTB)</span>
          <div className="sub" style={{ fontSize: 12 }}>Bought and delivered straight to a branch — not stocked in the warehouse. Receive it via &quot;Receive for: branch&quot;. It won&apos;t show a warehouse out-of-stock warning.</div></span>
      </label>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 9, cursor: "pointer", marginTop: 8 }}>
        <input type="checkbox" checked={isHk} onChange={(e) => setIsHk(e.target.checked)} style={{ marginTop: 3 }} />
        <span><span className="strong" style={{ fontSize: 13 }}>Housekeeping / cleaning item</span>
          <div className="sub" style={{ fontSize: 12 }}>The housekeeping manager (Kamran) can request this item.</div></span>
      </label>
    </Modal>
  );
}

// ---- Receive (goods-in) ----------------------------------------------------
type RcvLine = { item_id: string; name: string; sku: string; company: string | null; vendor: string | null; in_wh: number; qty: string; price: string; mfg: string; exp: string };
// The in-progress receiving draft is kept in the browser so it survives tab
// switches and closing the tab, until the goods are actually received.
const RCV_DRAFT_KEY = "rcv-draft-v1";
function readRcvDraft(): { vendor: string; dest: string; lines: RcvLine[] } {
  try { const r = JSON.parse(localStorage.getItem(RCV_DRAFT_KEY) || "null"); if (r && Array.isArray(r.lines)) return { vendor: r.vendor ?? "", dest: r.dest ?? "WH", lines: r.lines }; } catch { /* ignore */ }
  return { vendor: "", dest: "WH", lines: [] };
}
function ReceiveTab({ items, vendors, locations, onChanged, flash }: {
  items: ItemWH[]; vendors: Vendor[]; locations: Location[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [vendor, setVendor] = useState(() => readRcvDraft().vendor);
  const [dest, setDest] = useState(() => readRcvDraft().dest);
  const [lines, setLines] = useState<RcvLine[]>(() => readRcvDraft().lines);
  const [addQ, setAddQ] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [bills, setBills] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [grnKey, setGrnKey] = useState(0);

  // Persist the draft (items, quantities, prices, dates, vendor, destination)
  // so it is restored on return; cleared once the receipt is submitted.
  useEffect(() => {
    try {
      if (lines.length === 0 && !vendor.trim()) localStorage.removeItem(RCV_DRAFT_KEY);
      else localStorage.setItem(RCV_DRAFT_KEY, JSON.stringify({ vendor, dest, lines }));
    } catch { /* ignore */ }
  }, [vendor, dest, lines]);

  const addable = useMemo(() => {
    const v = vendor.trim().toLowerCase();
    // When a company is chosen, only show that company's items.
    const base = v ? items.filter((i) => (i.company ?? "").toLowerCase() === v) : items;
    const s = addQ.trim().toLowerCase();
    const list = s ? base.filter((i) => (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)) : base;
    return list.slice(0, 50);
  }, [items, addQ, vendor]);
  function addItem(i: ItemWH) {
    if (lines.some((l) => l.item_id === i.id)) return;
    setLines((s) => [...s, { item_id: i.id, name: i.name, sku: i.sku, company: i.company, vendor: i.vendor, in_wh: i.wh_qty, qty: "1", price: String(i.unit_price || ""), mfg: "", exp: "" }]);
    if (!vendor && i.company) setVendor(i.company);
    setShowAdd(false); setAddQ("");
  }
  function addAllForVendor() {
    const v = vendor.trim().toLowerCase(); if (!v) return;
    const toAdd = items.filter((i) => (i.company ?? "").toLowerCase() === v && !lines.some((l) => l.item_id === i.id));
    setLines((s) => [...s, ...toAdd.map((i) => ({ item_id: i.id, name: i.name, sku: i.sku, company: i.company, vendor: i.vendor, in_wh: i.wh_qty, qty: "1", price: String(i.unit_price || ""), mfg: "", exp: "" }))]);
  }
  const set = (id: string, k: keyof RcvLine, v: string) => setLines((s) => s.map((l) => l.item_id === id ? { ...l, [k]: v } : l));
  const remove = (id: string) => setLines((s) => s.filter((l) => l.item_id !== id));

  const valid = lines.filter((l) => Number(l.qty) > 0);
  const total = valid.reduce((s, l) => s + Number(l.qty) * (Number(l.price) || 0), 0);

  async function submit() {
    if (valid.length === 0) { alert("Add at least one item with a quantity."); return; }
    setBusy(true);
    try {
      let b64: string | null = null, mime: string | null = null, fileName: string | null = null;
      const extras = bills.slice();
      const first = extras.shift() ?? null;   // first bill rides with the receipt; rest attach to the GRN
      if (first) {
        const up = await fileToBill(first);
        b64 = up.b64; mime = up.mime; fileName = up.name;
      }
      const grn = await receiveBatch(vendor.trim() || null, b64, mime, fileName, dest,
        valid.map((l) => ({ item_id: l.item_id, qty: Number(l.qty), unit_price: l.price === "" ? null : Number(l.price), mfg: l.mfg || null, exp: l.exp || null })));
      for (const f of extras) {
        const up = await fileToBill(f);
        await billAttach(grn, up.b64, up.mime, up.name);
      }
      const nb = bills.length;
      flash(`Received at ${dest === "WH" ? "Main Warehouse" : dest} — ${grn}${nb ? ` (${nb} bill${nb === 1 ? "" : "s"} attached)` : ""}`);
      setLines([]); setVendor(""); setBills([]); setDest("WH");
      await onChanged();
      setGrnKey((k) => k + 1);
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="hint">Receive stock. Choose <b>Receive for</b> — the Main Warehouse, or a <b>branch</b> (for items bought directly for that branch). Pick the <b>company (vendor)</b>, add the items with quantity, invoice price and (where it matters) <b>MFG / EXP</b> dates, attach the <b>bill</b>, and submit. If the <b>unit price</b> you enter differs from the item&apos;s saved price, it updates that item&apos;s price (the change is logged in Reports). The receipt and bill are logged for Accounts to approve.</div>

      <div className="toolbar">
        <div className="field" style={{ minWidth: 220, margin: 0 }}>
          <label>Company / vendor</label>
          <input list="rcv-vendors" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Pick or type company…" />
          <datalist id="rcv-vendors">{vendors.map((v) => <option key={v.id} value={v.name} />)}</datalist>
        </div>
        <div className="field" style={{ minWidth: 180, margin: 0 }}>
          <label>Receive for</label>
          <select value={dest} onChange={(e) => setDest(e.target.value)}>
            <option value="WH">Main Warehouse</option>
            {locations.filter((l) => !l.is_warehouse).map((l) => <option key={l.code} value={l.code}>{l.name} branch</option>)}
          </select>
        </div>
        <button className="btn sec" style={{ alignSelf: "end" }} disabled={!vendor.trim()} onClick={addAllForVendor}><Plus size={14} /> Add all this company&apos;s items</button>
        <div style={{ position: "relative", alignSelf: "end" }}>
          <button className="btn sec" onClick={() => setShowAdd((v) => !v)}><Plus size={14} /> Add item</button>
          {showAdd && (
            <div className="bellpop" style={{ left: 0, width: 340 }}>
              <div style={{ padding: 10 }}><div className="search" style={{ width: "100%" }}><Search size={14} /><input autoFocus value={addQ} onChange={(e) => setAddQ(e.target.value)} placeholder="Find item…" /></div></div>
              <div style={{ maxHeight: 300, overflow: "auto" }}>
                {addable.map((i) => <button key={i.id} className="bellitem" onClick={() => addItem(i)}><div className="t">{i.name}<span>{i.sku}{i.company ? ` · ${i.company}` : ""} · {num(i.wh_qty)} in WH</span></div></button>)}
                {addable.length === 0 && <div className="empty">{vendor.trim() ? `No items for “${vendor.trim()}”. Clear the company to search all items.` : "No match."}</div>}
              </div>
            </div>
          )}
        </div>
        <div className="spacer" />
        <div className="wh-pill" style={{ alignSelf: "end" }}><span className="d" /> {valid.length} items · {money(total)}</div>
      </div>

      <div className="panel">
        <div className="ph">
          <h3>Items received</h3>
          <span className="sub2">{lines.length} in list</span>
        </div>
        <div className="tablewrap" style={{ maxHeight: "48vh" }}>
          {lines.length === 0 ? <div className="empty">No items yet. Use “Add item”, or pick a company and “Add all this company’s items”.</div> : (
            <table>
              <thead><tr><th>Item</th><th className="num" style={{ width: 90 }}>Qty</th><th className="num" style={{ width: 110 }}>Unit price</th><th style={{ width: 140 }}>MFG date</th><th style={{ width: 140 }}>EXP date</th><th className="num" style={{ width: 90 }}>Amount</th><th></th></tr></thead>
              <tbody>{lines.map((l) => (
                <tr key={l.item_id}>
                  <td className="strong">{l.name}<div className="sub">{[l.sku, l.company, l.vendor].filter(Boolean).join(" · ")}</div></td>
                  <td className="num"><input className="qtyinput" type="number" min="0" value={l.qty} onChange={(e) => set(l.item_id, "qty", e.target.value)} /></td>
                  <td className="num"><input className="qtyinput" style={{ width: 90 }} type="number" min="0" value={l.price} onChange={(e) => set(l.item_id, "price", e.target.value)} /></td>
                  <td><input type="date" value={l.mfg} onChange={(e) => set(l.item_id, "mfg", e.target.value)} style={{ width: 130 }} /></td>
                  <td><input type="date" value={l.exp} onChange={(e) => set(l.item_id, "exp", e.target.value)} style={{ width: 130 }} /></td>
                  <td className="num strong">{money(Number(l.qty) * (Number(l.price) || 0))}</td>
                  <td className="act"><button className="btn sm danger" title="Remove" onClick={() => remove(l.item_id)}><Trash2 size={13} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
        <label className="btn sec" style={{ cursor: "pointer" }}>
          <Paperclip size={14} /> {bills.length ? "Add more bills" : "Attach bill(s)"}
          <input type="file" accept="image/*,application/pdf" multiple style={{ display: "none" }}
            onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) setBills((b) => [...b, ...fs]); e.currentTarget.value = ""; }} />
        </label>
        {bills.map((f, idx) => (
          <span key={idx} className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid var(--line)", borderRadius: 999, padding: "3px 10px" }}>
            {f.name}
            <button onClick={() => setBills((b) => b.filter((_, i) => i !== idx))} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--mut2)", display: "inline-flex" }}><X size={13} /></button>
          </span>
        ))}
        {bills.length > 1 && <span className="sub2">{bills.length} bills</span>}
        <div className="spacer" />
        <button className="btn" disabled={busy || valid.length === 0} onClick={submit}><PackagePlus size={15} /> {busy ? "Receiving…" : "Receive into warehouse"}</button>
      </div>

      <GrnReceipts canEdit canUpload canPay flash={flash} refreshKey={grnKey} />
    </>
  );
}

// ---- GRN receiving view (grouped goods-in; shared by Admin & Payments) ------
// One row per GRN (number + date). Expand to see items received; admins can
// edit amounts (price + qty) and upload a bill later; Umair (payments) can view
// bills & items and mark a GRN "Paid", which stamps the GRN print and alerts the admin.
export function GrnReceipts({ canEdit, canUpload, canPay, flash, refreshKey }: {
  canEdit: boolean; canUpload: boolean; canPay: boolean; flash: (m: string) => void; refreshKey?: number;
}) {
  const [grns, setGrns] = useState<GrnRow[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [print, setPrint] = useState<GrnRow | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setGrns(await fetchGrns()); } catch (e) { flash(e instanceof Error ? e.message : "Failed to load GRNs"); }
  }, [flash]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? grns.filter((g) => (g.grn + " " + (g.vendor ?? "")).toLowerCase().includes(s)) : grns;
  }, [grns, q]);

  async function markPaid(g: GrnRow, on: boolean) {
    setBusy(true);
    try { await grnMarkPaid(g.grn, on); flash(on ? `${g.grn} marked paid` : `${g.grn} set unpaid`); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }

  if (print) return <GrnDocument g={print} onBack={() => setPrint(null)} />;

  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div className="ph"><h3>Goods received (GRNs)</h3><span className="sub2">{grns.length} GRN{grns.length === 1 ? "" : "s"}</span></div>
      <div className="toolbar"><div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GRN or vendor…" /></div></div>
      <div className="tablewrap" style={{ maxHeight: "68vh", overflow: "auto" }}>
        {rows.length === 0 ? <div className="empty">No GRNs yet.</div> : (
          <table style={{ minWidth: 780 }}>
            <thead><tr><th style={{ width: 26 }}></th><th>GRN</th><th>Date</th><th>Vendor</th><th className="num">Total</th><th>Bills</th><th>Payment</th><th></th></tr></thead>
            <tbody>{rows.map((g) => (
              <Fragment key={g.grn}>
                <tr style={{ cursor: "pointer" }} onClick={() => setOpen(open === g.grn ? null : g.grn)}>
                  <td className="sub">{open === g.grn ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                  <td className="strong">{g.grn}</td>
                  <td className="sub">{fmtDate(g.created_at)}</td>
                  <td className="sub">{g.vendor ?? "—"}{g.location && g.location !== "WH" ? ` · ${g.location}` : ""}</td>
                  <td className="num strong">{money(g.total)}</td>
                  <td className="sub">{g.bills.length ? `${g.bills.length} bill${g.bills.length === 1 ? "" : "s"}` : <span style={{ color: "var(--amber, #b45309)" }}>none</span>}</td>
                  <td>{g.paid ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">Unpaid</Badge>}</td>
                  <td className="act" onClick={(e) => e.stopPropagation()}>
                    <button className="btn sm sec" title="Print GRN" onClick={() => setPrint(g)}><Printer size={13} /></button>
                  </td>
                </tr>
                {open === g.grn && (
                  <tr><td colSpan={8} style={{ padding: 0 }}>
                    <GrnDetail g={g} canEdit={canEdit} canUpload={canUpload} canPay={canPay} busy={busy} onPaid={markPaid} onChanged={load} flash={flash} />
                  </td></tr>
                )}
              </Fragment>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function GrnDetail({ g, canEdit, canUpload, canPay, busy, onPaid, onChanged, flash }: {
  g: GrnRow; canEdit: boolean; canUpload: boolean; canPay: boolean; busy: boolean;
  onPaid: (g: GrnRow, on: boolean) => Promise<void>; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [edits, setEdits] = useState<Record<string, { qty: string; price: string }>>({});
  const [saving, setSaving] = useState(false);
  const [viewBill, setViewBill] = useState<string | null>(null);
  const [upl, setUpl] = useState(false);
  const eq = (l: GrnLine) => edits[l.item_id]?.qty ?? String(l.qty);
  const ep = (l: GrnLine) => edits[l.item_id]?.price ?? String(l.unit_price ?? 0);
  const setE = (l: GrnLine, k: "qty" | "price", v: string) => setEdits((s) => ({
    ...s, [l.item_id]: {
      qty: k === "qty" ? v : (s[l.item_id]?.qty ?? String(l.qty)),
      price: k === "price" ? v : (s[l.item_id]?.price ?? String(l.unit_price ?? 0)),
    },
  }));
  const dirty = (l: GrnLine) => Number(eq(l)) !== Number(l.qty) || Number(ep(l)) !== Number(l.unit_price ?? 0);

  async function saveLine(l: GrnLine) {
    const qty = Number(eq(l)), price = Number(ep(l));
    if (Number.isNaN(qty) || qty < 0) { alert("Enter a valid quantity (0 removes the item)."); return; }
    if (qty === 0 && !confirm(`Remove ${l.name} from ${g.grn}? This reduces warehouse stock by ${l.qty}.`)) return;
    setSaving(true);
    try { await grnLineEdit(g.grn, l.item_id, qty, price); flash(qty === 0 ? `Removed ${l.name}` : `Updated ${l.name}`); setEdits((s) => { const n = { ...s }; delete n[l.item_id]; return n; }); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setSaving(false); }
  }
  async function uploadBill(file: File) {
    setUpl(true);
    try { const up = await fileToBill(file); await billAttach(g.grn, up.b64, up.mime, up.name); flash(`Bill added to ${g.grn}`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setUpl(false); }
  }

  return (
    <div style={{ padding: "12px 16px", background: "var(--panel2, #f8fafc)", borderTop: "1px solid var(--line)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <span className="sub">Received by <b>{g.received_by ?? "—"}</b> · {fmtDate(g.created_at)}</span>
        <div className="spacer" />
        {g.paid ? <Badge tone="green">Paid{g.paid_by ? ` · ${g.paid_by}` : ""}{g.paid_at ? ` · ${fmtDate(g.paid_at)}` : ""}</Badge> : <Badge tone="amber">Unpaid</Badge>}
        {canPay && (g.paid
          ? <button className="btn sm sec" disabled={busy} onClick={() => onPaid(g, false)}>Undo paid</button>
          : <button className="btn sm" disabled={busy} onClick={() => onPaid(g, true)}><Coins size={13} /> Mark paid</button>)}
      </div>

      <div className="tablewrap">
        <table>
          <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th>{canEdit && <th></th>}</tr></thead>
          <tbody>{g.items.map((l) => (
            <tr key={l.item_id}>
              <td className="strong">{l.name}<div className="sub">{l.sku}{l.exp ? ` · exp ${l.exp}` : ""}</div></td>
              {canEdit ? <>
                <td className="num"><input className="qtyinput" type="number" min="0" value={eq(l)} onChange={(e) => setE(l, "qty", e.target.value)} /></td>
                <td className="num"><input className="qtyinput" style={{ width: 90 }} type="number" min="0" value={ep(l)} onChange={(e) => setE(l, "price", e.target.value)} /></td>
                <td className="num strong">{money(Number(eq(l)) * (Number(ep(l)) || 0))}</td>
                <td className="act"><button className="btn sm" disabled={saving || !dirty(l)} onClick={() => saveLine(l)}>{Number(eq(l)) === 0 ? "Remove" : "Save"}</button></td>
              </> : <>
                <td className="num">{num(l.qty)}</td>
                <td className="num sub">{money(l.unit_price)}</td>
                <td className="num strong">{money(l.total)}</td>
              </>}
            </tr>
          ))}</tbody>
          <tfoot><tr><td className="strong" colSpan={canEdit ? 3 : 3} style={{ textAlign: "right" }}>Total</td><td className="num strong">{money(g.total)}</td>{canEdit && <td></td>}</tr></tfoot>
        </table>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        <span className="sub">Bills:</span>
        {g.bills.length === 0 && <span className="sub" style={{ color: "var(--amber, #b45309)" }}>none attached</span>}
        {g.bills.map((b) => (
          <span key={b.id} className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid var(--line)", borderRadius: 999, padding: "3px 10px" }}>
            {b.file_name || "bill"}
            <button className="btn sm sec" onClick={() => setViewBill(b.id)}><ExternalLink size={12} /> View</button>
          </span>
        ))}
        {canUpload && (
          <label className="btn sm sec" style={{ cursor: "pointer" }}>
            <Paperclip size={13} /> {upl ? "Uploading…" : "Upload bill"}
            <input type="file" accept="image/*,application/pdf" style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadBill(f); e.currentTarget.value = ""; }} />
          </label>
        )}
      </div>
      {viewBill && <BillViewer id={viewBill} onClose={() => setViewBill(null)} />}
    </div>
  );
}

// Printable Goods Received Note, with a PAID stamp once Umair (payments) marks it paid.
export function GrnDocument({ g, onBack }: { g: GrnRow; onBack: () => void }) {
  return (
    <div className="usage-report">
      <div className="toolbar no-print">
        <button className="btn sec" onClick={onBack}><X size={15} /> Back</button>
        <div className="spacer" />
        <button className="btn" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
      </div>
      <div className="po-doc" style={{ position: "relative" }}>
        {g.paid && (
          <div style={{ position: "absolute", top: 34, right: 34, transform: "rotate(-14deg)", border: "3px solid #16a34a", color: "#16a34a", borderRadius: 8, padding: "6px 18px", fontWeight: 900, fontSize: 30, letterSpacing: 2, textAlign: "center", lineHeight: 1.05 }}>
            PAID
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0 }}>{g.paid_by ?? ""}{g.paid_at ? ` · ${fmtDate(g.paid_at)}` : ""}</div>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 800 }}>Hamsun Supply</h2><div className="sub">Goods Received Note</div></div>
          <div style={{ textAlign: "right" }}><div className="strong" style={{ fontSize: 16 }}>{g.grn}</div><div className="sub">{fmtDate(g.created_at)}</div></div>
        </div>
        <div className="row2" style={{ marginBottom: 14 }}>
          <div><div className="sub">Vendor / company</div><div className="strong">{g.vendor ?? "—"}</div></div>
          <div><div className="sub">Received at</div><div className="strong">{!g.location || g.location === "WH" ? "Main Warehouse" : g.location}</div></div>
        </div>
        <div className="row2" style={{ marginBottom: 14 }}>
          <div><div className="sub">Received by</div><div className="strong">{g.received_by ?? "—"}</div></div>
          <div><div className="sub">Payment</div><div className="strong">{g.paid ? `Paid${g.paid_by ? ` · ${g.paid_by}` : ""}` : "Unpaid"}</div></div>
        </div>
        <table>
          <thead><tr><th>#</th><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Amount</th></tr></thead>
          <tbody>{g.items.map((l, i) => (
            <tr key={l.item_id}><td className="sub">{i + 1}</td><td className="strong">{l.name}<div className="sub">{l.sku}{l.exp ? ` · exp ${l.exp}` : ""}</div></td>
              <td className="num">{num(l.qty)}</td><td className="num sub">{money(l.unit_price)}</td><td className="num strong">{money(l.total)}</td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={4} className="num strong">Total</td><td className="num strong">{money(g.total)}</td></tr></tfoot>
        </table>
        <div className="sub" style={{ marginTop: 12 }}>Bills: {g.bills.length ? g.bills.map((b) => b.file_name || "bill").join(", ") : "none attached"}</div>
      </div>
    </div>
  );
}

// ---- Requisitions ----------------------------------------------------------
function RequisitionsTab({ reqs, dispatches, items, unread, onChat, onChanged, flash }: { reqs: Requisition[]; dispatches: Dispatch[]; items: ItemWH[]; unread: Record<string, number>; onChat: (r: Requisition) => void; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Requisition | null>(null);
  const dispFor = (reqId: string) => dispatches.find((d) => d.requisition_id === reqId) ?? null;
  function printReq(r: Requisition, d: Dispatch | null) {
    const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
    const reqTotal = r.requisition_lines.reduce((t, l) => t + (l.items?.unit_price ?? 0) * l.qty, 0);
    const rowsHtml = r.requisition_lines.length
      ? r.requisition_lines.map((l) => `<tr><td>${esc(l.items?.name)}</td><td>${esc([l.items?.company, [l.items?.packaging, l.items?.pack_size].filter(Boolean).join(" ")].filter(Boolean).join(" · "))}</td><td class="n">${num(l.qty)}</td><td class="n">${esc(money(l.items?.unit_price))}</td><td class="n">${esc(money((l.items?.unit_price ?? 0) * l.qty))}</td></tr>`).join("")
        + `<tr><td colspan="4" class="n"><b>Total</b></td><td class="n"><b>${esc(money(reqTotal))}</b></td></tr>`
      : `<tr><td colspan="5" class="empty">No items — note only.</td></tr>`;
    const info = (lab: string, val: string | null | undefined) => val ? `<div class="kv"><span>${esc(lab)}</span><b>${esc(val)}</b></div>` : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.ref)}</title>
<style>
*{box-sizing:border-box} body{font:13px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;margin:28px}
h1{font-size:22px;margin:0 0 2px} .meta{color:#555;font-size:12px;margin-bottom:14px}
.grid{display:flex;flex-wrap:wrap;gap:10px 28px;margin-bottom:16px} .kv span{display:block;font-size:11px;color:#777;text-transform:uppercase;letter-spacing:.03em} .kv b{font-size:14px}
table{width:100%;border-collapse:collapse;margin-top:6px} th,td{border:1px solid #ccc;padding:7px 10px;text-align:left;vertical-align:top}
th{background:#f3f4f6;font-size:11px;text-transform:uppercase;letter-spacing:.03em} td.n,th.n{text-align:right;white-space:nowrap}
.empty{color:#888;text-align:center;font-style:italic} .note{margin-top:14px;border:1px solid #ccc;border-left:3px solid #6366f1;border-radius:6px;padding:10px 12px;font-size:12.5px}
@media print{body{margin:14mm}}
</style></head><body>
<h1>Requisition ${esc(r.ref)}</h1>
<div class="meta">${esc(r.branch)} · raised by ${esc(r.raised_by || "—")} · ${esc(new Date(r.created_at).toLocaleString())} · Status: ${esc(r.status)}</div>
<div class="grid">
  ${info("Branch", r.branch)}
  ${info("Requester", r.raised_by)}
  ${info("Approved by", r.decided_by)}
  ${info("Aligned by (dispatcher)", r.prepared_by)}
  ${info("Readied by (admin)", r.ready_by)}
  ${info("Collected / received by", d?.received_by)}
  ${info("DN", d?.dn)}
</div>
<table><thead><tr><th>Item</th><th>Details</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table>
${r.note ? `<div class="note"><b>Note / missing items:</b> ${esc(r.note)}</div>` : ""}
${r.status === "Rejected" && r.reject_reason ? `<div class="note" style="border-left-color:#dc2626"><b>Rejected:</b> ${esc(r.reject_reason)}</div>` : ""}
<script>window.onload=function(){setTimeout(function(){window.print()},200)}</script>
</body></html>`;
    const w = window.open("", "_blank");
    if (!w) { alert("Please allow pop-ups to print."); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }
  async function markReady(id: string) {
    setBusy(true);
    try { await requisitionReady(id); flash("Stock pulled from warehouse & dispatched to the branch"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  const STATUS_TABS = ["All", "Pending", "Accepted", "Prepared", "Ready", "Collected", "Rejected"];
  const [statusF, setStatusF] = useState("All");
  const [branchF, setBranchF] = useState("All");
  const branches = useMemo(() => Array.from(new Set(reqs.map((r) => r.branch))).sort(), [reqs]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of reqs) if (branchF === "All" || r.branch === branchF) c[r.status] = (c[r.status] || 0) + 1;
    c.All = Object.values(c).reduce((a, b) => a + b, 0);
    return c;
  }, [reqs, branchF]);
  const shown = useMemo(() => reqs.filter((r) => (branchF === "All" || r.branch === branchF) && (statusF === "All" || r.status === statusF)), [reqs, statusF, branchF]);
  if (reqs.length === 0) return <div className="panel"><div className="empty">No requisitions yet.</div></div>;
  return (
    <>
      <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {STATUS_TABS.map((s) => (
            <button key={s} className={`btn sm ${statusF === s ? "" : "sec"}`} onClick={() => setStatusF(s)}>
              {s} ({counts[s] || 0})
            </button>
          ))}
        </div>
        <div className="spacer" />
        <select value={branchF} onChange={(e) => setBranchF(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
          <option value="All">All branches</option>
          {branches.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </div>
      {shown.length === 0 ? <div className="panel"><div className="empty">No requisitions match this filter.</div></div> : shown.map((r) => {
        const d = dispFor(r.id);
        return (
          <div className="panel" key={r.id}>
            <div className="ph">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h3>{r.ref}</h3><span className="sub2">{r.branch} · {r.raised_by} · {fmtDate(r.created_at)}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button className="btn sm sec" title="Print this request" onClick={() => printReq(r, d)}><Printer size={13} /> Print</button>
                {r.status !== "Collected" && r.status !== "Rejected" && <button className="btn sm sec" title="Add items / edit note" onClick={() => setEdit(r)}><Pencil size={13} /> Edit</button>}
                <ChatButton n={unread[r.id] || 0} onClick={() => onChat(r)} /><Badge tone={statusTone(r.status) as "amber"}>{r.status}</Badge>
              </div>
            </div>
            <div style={{ padding: "12px 18px" }}>
              {r.requisition_lines.map((l) => (
                <div className="dnrow" key={l.id}><span>{l.items?.name}{itemLineMeta(l.items) && <div className="sub">{itemLineMeta(l.items)}</div>}</span><b>{num(l.qty)}{l.collected > 0 && l.collected < l.qty ? ` · got ${num(l.collected)}` : ""}</b></div>
              ))}
              {r.note && <div className="hint" style={{ marginTop: 10, borderLeftColor: "var(--indigo, #6366f1)" }}>📝 Note / missing items: {r.note}</div>}
              {r.status === "Rejected" && r.reject_reason && <div className="sub" style={{ marginTop: 8 }}>Reason: {r.reject_reason}</div>}
              <ReqTimeline r={{ ...r, received_by: d?.received_by ?? null, remarks: d?.remarks ?? null, dn: d?.dn ?? null }} />
              {r.status === "Pending" && <div className="sub" style={{ marginTop: 10 }}>⏳ Awaiting approval from Preha (Approver).</div>}
              {r.status === "Accepted" && (
                <div style={{ marginTop: 10 }}>
                  <div className="sub">🧰 Approved — waiting for the dispatcher (Rizwan) to align the stock. Marking ready pulls the stock from the warehouse and dispatches it.</div>
                  <button className="btn sec" style={{ marginTop: 10 }} disabled={busy} onClick={() => markReady(r.id)}><PackageCheck size={15} /> Ready & dispatch now (skip dispatcher)</button>
                </div>
              )}
              {r.status === "Prepared" && (
                <div style={{ marginTop: 10 }}>
                  <div className="sub">✅ Stock aligned{r.prepared_by ? ` by ${r.prepared_by}` : ""} — confirm to pull the stock from the warehouse and dispatch it to the branch.</div>
                  <button className="btn" style={{ marginTop: 10 }} disabled={busy} onClick={() => markReady(r.id)}><PackageCheck size={15} /> Confirm done — pull stock & dispatch</button>
                </div>
              )}
              {r.status === "Ready" && <div className="sub" style={{ marginTop: 10 }}>📦 Ready — waiting for {r.branch} to collect.</div>}
            </div>
          </div>
        );
      })}
      {edit && <RequisitionEditModal req={edit} items={items} onClose={() => setEdit(null)} onSaved={async (m) => { setEdit(null); flash(m); await onChanged(); }} />}
    </>
  );
}

function RequisitionEditModal({ req, items, onClose, onSaved }: { req: Requisition; items: ItemWH[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [note, setNote] = useState(req.note ?? "");
  const [adds, setAdds] = useState<{ item_id: string; name: string; sku: string; qty: string }[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const onReq = useMemo(() => new Set(req.requisition_lines.map((l) => l.item_id)), [req]);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase(); if (!s) return [];
    return items.filter((i) => !onReq.has(i.id) && !adds.some((a) => a.item_id === i.id) && (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)).slice(0, 8);
  }, [items, q, onReq, adds]);
  function add(i: ItemWH) { setAdds((s) => [...s, { item_id: i.id, name: i.name, sku: i.sku, qty: "1" }]); setQ(""); }
  const setQty = (id: string, v: string) => setAdds((s) => s.map((a) => a.item_id === id ? { ...a, qty: v } : a));
  const remove = (id: string) => setAdds((s) => s.filter((a) => a.item_id !== id));
  async function save() {
    const lines = adds.map((a) => ({ item_id: a.item_id, qty: Number(a.qty) || 0 })).filter((l) => l.qty > 0);
    setBusy(true);
    try { await requisitionAdminEdit(req.id, lines, note.trim() || null); onSaved(`${req.ref} updated`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Edit ${req.ref} — ${req.branch}`} onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}><Check size={15} /> Save</button></>}>
      <div className="sub" style={{ marginBottom: 10 }}>Add more items to this requisition and edit the note. Existing items:</div>
      <div style={{ border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden", marginBottom: 12 }}>
        {req.requisition_lines.map((l) => (
          <div className="dnrow" key={l.id} style={{ padding: "6px 12px" }}><span>{l.items?.name}</span><b>{num(l.qty)}</b></div>
        ))}
        {req.requisition_lines.length === 0 && <div className="sub" style={{ padding: "8px 12px" }}>No items yet.</div>}
      </div>
      <div className="field">
        <label>Add item</label>
        <div className="search" style={{ width: "100%" }}><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find item to add…" /></div>
        {matches.length > 0 && (
          <div style={{ border: "1px solid var(--line)", borderRadius: 8, marginTop: 6, overflow: "hidden" }}>
            {matches.map((i) => <button key={i.id} className="bellitem" onClick={() => add(i)}><div className="t">{i.name}<span>{i.sku}{i.company ? ` · ${i.company}` : ""}</span></div></button>)}
          </div>
        )}
      </div>
      {adds.length > 0 && (
        <div style={{ border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden", marginBottom: 12 }}>
          {adds.map((a) => (
            <div className="dnrow" key={a.item_id} style={{ padding: "7px 12px" }}>
              <span>{a.name}<div className="sub">{a.sku}</div></span>
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input className="qtyinput" type="number" min="0" value={a.qty} onChange={(e) => setQty(a.item_id, e.target.value)} />
                <button className="btn sm danger" onClick={() => remove(a.item_id)}><Trash2 size={13} /></button>
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="field"><label>Note / missing items</label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", resize: "vertical", fontFamily: "inherit" }} />
      </div>
    </Modal>
  );
}

// ---- Branch stock + dispatch ----------------------------------------------
function BranchStockTab({ stock, locations, items, onChanged, flash }: {
  stock: StockRow[]; locations: Location[]; items: ItemWH[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const branches = locations.filter((l) => !l.is_warehouse);
  const [branch, setBranch] = useState(branches[0]?.code ?? "");
  const [newDisp, setNewDisp] = useState(false);
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const rows = stock.filter((s) => s.location === branch).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0 }}>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
        </div>
        <div className="spacer" />
        <button className="btn" onClick={() => setNewDisp(true)}><Send size={15} /> New dispatch</button>
      </div>
      <div className="panel">
        <div className="tablewrap">
          {rows.length === 0 ? <div className="empty">No stock recorded for this branch yet.</div> : (
            <table>
              <thead><tr><th>Item</th><th>Packaging</th><th className="num">On hand</th><th>Status</th></tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={s.item_id}><td className="strong">{s.name}<div className="sub">{s.sku}</div></td><td className="sub">{s.packaging ?? "—"}</td>
                  <td className="num"><span className={"stockcell" + (s.low ? " low" : s.qty === 0 ? " zero" : "")}>{num(s.qty)}</span></td>
                  <td>{s.low ? <Badge tone="red">Low</Badge> : <Badge tone="green">OK</Badge>}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      {newDisp && <DispatchBuilder branch={branch} branches={branches} items={items} onClose={() => setNewDisp(false)} onSaved={async (m) => { setNewDisp(false); flash(m); await onChanged(); }} />}
    </>
  );
}

function DispatchBuilder({ branch, branches, items, onClose, onSaved }: { branch: string; branches: Location[]; items: ItemWH[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [to, setTo] = useState(branch); const [qtys, setQtys] = useState<Record<string, string>>({}); const [q, setQ] = useState(""); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return items.filter((i) => i.wh_qty > 0 && (s ? i.name.toLowerCase().includes(s) : true)).slice(0, 60); }, [items, q]);
  async function save() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    if (!lines.length) return; setBusy(true);
    try { const ref = await dispatchCreate(to, lines, null); onSaved(`Dispatch created — ${ref} (send from Dispatches)`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="New dispatch" onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}>Create dispatch</button></>}>
      <div className="field"><label>To branch</label><select value={to} onChange={(e) => setTo(e.target.value)}>{branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></div>
      <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find warehouse items…" /></div>
      <div style={{ maxHeight: 280, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
        {rows.map((i) => (
          <div className="dnrow" key={i.id} style={{ padding: "8px 12px" }}>
            <span>{i.name}<div className="sub">{num(i.wh_qty)} in WH</div></span>
            <input className="qtyinput" type="number" min="0" max={i.wh_qty} value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="qty" />
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---- Dispatches ------------------------------------------------------------
function DispatchesTab({ dispatches, reqs, onChanged, flash }: { dispatches: Dispatch[]; reqs: Requisition[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [printDN, setPrintDN] = useState<Dispatch | null>(null);
  async function send(id: string) { setBusy(true); try { const dn = await dispatchSend(id, null); flash(`Dispatched — ${dn}`); await onChanged(); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); } }
  if (printDN) return <DNDocument d={printDN} req={reqs.find((r) => r.id === printDN.requisition_id) ?? null} onBack={() => setPrintDN(null)} />;
  if (dispatches.length === 0) return <div className="panel"><div className="empty">No dispatches yet.</div></div>;
  return (
    <>
      {dispatches.map((d) => (
        <div className="panel" key={d.id}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}><h3>{d.dn ?? d.ref}</h3><span className="sub2">→ {d.to_branch}{d.received_by ? ` · collected by ${d.received_by}` : ""}</span></div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Badge tone={dispTone(d.status) as "amber"}>{d.status}</Badge>
              <button className="btn sm sec" onClick={() => setPrintDN(d)}><Printer size={13} /> Print DN</button>
            </div>
          </div>
          <div style={{ padding: "12px 18px" }}>
            {d.dispatch_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}{batchText(l.batch_alloc) && <div className="sub">🏷 {batchText(l.batch_alloc)}</div>}</span><b>{num(l.qty)}</b></div>)}
            {d.status === "Requested" && <button className="btn" style={{ marginTop: 12 }} disabled={busy} onClick={() => send(d.id)}><Truck size={15} /> Dispatch (stock leaves WH)</button>}
          </div>
        </div>
      ))}
    </>
  );
}

export function DNDocument({ d, req, onBack }: { d: Dispatch; req: Requisition | null; onBack: () => void }) {
  const sig = (role: string, name: string | null, when: string | null) => (
    <div style={{ width: "48%", marginBottom: 26 }}>
      <div style={{ borderBottom: "1px solid var(--ink)", height: 34, marginBottom: 4 }}>{name ? <span className="strong" style={{ fontSize: 13 }}>{name}</span> : ""}</div>
      <div className="sub" style={{ fontSize: 11.5 }}>{role}{when ? ` · ${fmtDate(when)}` : ""}</div>
    </div>
  );
  return (
    <div className="usage-report">
      <div className="toolbar no-print">
        <button className="btn sec" onClick={onBack}><X size={15} /> Back</button>
        <div className="spacer" />
        <button className="btn" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
      </div>
      <div className="po-doc">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 800 }}>Hamsun Supply</h2><div className="sub">Dispatch Note</div></div>
          <div style={{ textAlign: "right" }}><div className="strong" style={{ fontSize: 16 }}>{d.dn ?? d.ref}</div><div className="sub">{fmtDate(d.dispatched_at ?? d.created_at)}</div></div>
        </div>
        <div className="row2" style={{ marginBottom: 14 }}>
          <div><div className="sub">To branch</div><div className="strong">{d.to_branch}</div></div>
          <div><div className="sub">Requisition</div><div className="strong">{req?.ref ?? "—"}</div></div>
        </div>
        <div className="row2" style={{ marginBottom: 14 }}>
          <div><div className="sub">Status</div><div className="strong">{d.status}</div></div>
          <div><div className="sub">Collected by</div><div className="strong">{d.received_by ?? "—"}</div></div>
        </div>
        <table>
          <thead><tr><th>#</th><th>Item</th><th>Packaging</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Amount</th></tr></thead>
          <tbody>{d.dispatch_lines.map((l, i) => (
            <tr key={l.id}><td className="sub">{i + 1}</td><td className="strong">{l.items?.name}<div className="sub">{l.items?.sku}{batchText(l.batch_alloc) ? ` · 🏷 ${batchText(l.batch_alloc)}` : ""}</div></td>
              <td className="sub">{l.items?.packaging ?? "—"}</td><td className="num strong">{num(l.qty)}</td>
              <td className="num sub">{money(l.items?.unit_price)}</td><td className="num strong">{money((l.items?.unit_price ?? 0) * l.qty)}</td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={5} className="num strong">Total</td><td className="num strong">{money(d.dispatch_lines.reduce((t, l) => t + (l.items?.unit_price ?? 0) * l.qty, 0))}</td></tr></tfoot>
        </table>
        {d.remarks && <div className="sub" style={{ marginTop: 12 }}>Remarks: {d.remarks}</div>}
        <div style={{ marginTop: 34, fontWeight: 700, fontSize: 13 }}>Signatures</div>
        <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", justifyContent: "space-between" }}>
          {sig("Requested by (branch)", req?.raised_by ?? null, req?.created_at ?? null)}
          {sig("Approved by (Preha · Approver)", req?.decided_by ?? null, req?.decided_at ?? null)}
          {sig("Prepared / ready by (Warehouse)", req?.ready_by ?? null, req?.ready_at ?? null)}
          {sig("Received by", d.received_by ?? null, d.received_at ?? d.dispatched_at ?? null)}
        </div>
      </div>
    </div>
  );
}

// ---- Reports ---------------------------------------------------------------
function ReportsTab({ reports }: { reports: ReportRow[] }) {
  function exportCsv() {
    const rows: (string | number | null)[][] = [["Date", "Type", "Item", "SKU", "Qty", "Unit price", "Total", "Prev price", "Ref", "Supplier", "By"]];
    reports.forEach((r) => rows.push([fmtDate(r.ts), r.type, r.items?.name ?? "", r.items?.sku ?? "", r.qty, r.unit_price, r.total, r.prev_price, r.ref, r.supplier, r.by_user]));
    csvDownload(`supply-reports-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }
  return (
    <>
      <div className="toolbar"><div className="spacer" /><button className="btn sec" onClick={exportCsv}><Download size={14} /> Export CSV</button></div>
      <div className="panel">
        <div className="tablewrap">
          {reports.length === 0 ? <div className="empty">No receipts or price changes yet.</div> : (
            <table>
              <thead><tr><th>Date</th><th>Item</th><th>Type</th><th className="num">Detail</th><th>Ref</th><th>By</th></tr></thead>
              <tbody>{reports.map((r) => (
                <tr key={r.id}>
                  <td className="sub">{fmtDate(r.ts)}</td>
                  <td className="strong">{r.items?.name}</td>
                  <td>{r.type === "Receipt" ? <Badge tone="green">Receipt</Badge> : <Badge tone="amber">Price</Badge>}</td>
                  <td className="num">{r.type === "Receipt" ? `${num(r.qty)} × ${money(r.unit_price)} = ${money(r.total)}` : `${money(r.prev_price)} → ${money(r.unit_price)}`}</td>
                  <td className="sub">{r.ref ?? ""} {r.supplier ? `· ${r.supplier}` : ""}</td>
                  <td className="sub">{r.by_user ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

// ---- Warehouse daily inventory (ledger) ------------------------------------
function WhDailyTab({ flash, tz }: { flash: (m: string) => void; tz: string }) {
  const today = localToday(tz);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<WhLedgerRow[]>([]);
  const [q, setQ] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const single = from === to;

  const load = useCallback(async () => {
    try { const r = await fetchWhLedger(from, to); setRows(r); setCounts({}); }
    catch (e) { flash(e instanceof Error ? e.message : "Failed"); }
  }, [from, to, flash]);
  useEffect(() => { load(); }, [load]);

  const view = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? rows.filter((r) => (r.name + " " + r.sku + " " + (r.category ?? "")).toLowerCase().includes(s)) : rows;
    return [...list].sort((a, b) => {
      const ca = a.category ?? "￿", cb = b.category ?? "￿";
      return ca === cb ? a.name.localeCompare(b.name) : ca.localeCompare(cb);
    });
  }, [rows, q]);
  const cval = (r: WhLedgerRow) => counts[r.item_id] ?? String(r.closing_entered ?? r.closing_sys);
  const setC = (id: string, v: string) => setCounts((s) => ({ ...s, [id]: v }));

  async function save() {
    const lines = view.map((r) => ({ item_id: r.item_id, qty: Number(cval(r)) || 0 }));
    setBusy(true);
    try { await whClosingSave(from, lines); flash(`Closing saved for ${from}`); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  function exportCsv() {
    const out: (string | number | null)[][] = [["SKU", "Item", "Category", "Opening", "Received", "Sent", "Closing", "Usage"]];
    view.forEach((r) => out.push([r.sku, r.name, r.category, r.opening, r.received, r.sent, r.closing_entered ?? r.closing_sys, r.usage]));
    csvDownload(`warehouse-ledger-${from}_to_${to}.csv`, out);
  }

  return (
    <div className="usage-report">
      <div className="print-head">
        <h2>Hamsun Supply — Warehouse Daily Inventory</h2>
        <div className="sub">{single ? `Day: ${from}` : `${from} to ${to}`}</div>
      </div>
      <div className="hint no-print">Opening carries from the previous day&apos;s closing. <b>Received</b> and <b>Sent</b> are that period&apos;s receipts and dispatches. On a single day you can type the physical <b>Closing</b> count; <b>Usage</b> = Opening + Received − Closing.</div>
      <div className="toolbar no-print">
        <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--line)" }} /></div>
        <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--line)" }} /></div>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <div className="spacer" />
        <button className="btn sec" onClick={exportCsv}><Download size={14} /> CSV</button>
        <button className="btn sec" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
        {single && <button className="btn" disabled={busy} onClick={save}><Check size={15} /> Save closing</button>}
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "70vh" }}>
          <table>
            <thead><tr>
              <th>SKU</th><th>Item</th><th>Category</th>
              <th className="num">Opening</th><th className="num">Received</th><th className="num">Sent</th>
              <th className="num">{single ? "Closing (count)" : "Closing"}</th><th className="num">Usage</th>
            </tr></thead>
            <tbody>{view.map((r) => {
              const usageLive = single ? (r.opening + r.received - (Number(cval(r)) || 0)) : r.usage;
              return (
                <tr key={r.item_id}>
                  <td className="mono sub">{r.sku}</td>
                  <td className="strong">{r.name}</td>
                  <td className="sub">{r.category ?? "—"}</td>
                  <td className="num sub">{num(r.opening)}</td>
                  <td className="num">{num(r.received)}</td>
                  <td className="num">{num(r.sent)}</td>
                  <td className="num">{single
                    ? <input className="qtyinput no-print" type="number" value={cval(r)} onChange={(e) => setC(r.item_id, e.target.value)} />
                    : num(r.closing_entered ?? r.closing_sys)}</td>
                  <td className="num strong">{num(usageLive)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---- FIFO · dated stock & expiry -------------------------------------------
type ItemGroup = { item_id: string; name: string; sku: string; company: string | null; packaging: string | null; lots: Batch[] };
function FifoTab({ batches, items, onChanged, flash }: { batches: Batch[]; items: ItemWH[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [add, setAdd] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const whQty = useMemo(() => { const m = new Map(items.map((i) => [i.id, i.wh_qty])); return (id: string) => m.get(id) ?? 0; }, [items]);

  const groups = useMemo(() => {
    const m = new Map<string, ItemGroup>();
    batches.forEach((b) => {
      const g = m.get(b.item_id) ?? { item_id: b.item_id, name: b.items?.name ?? "?", sku: b.items?.sku ?? "", company: b.items?.company ?? null, packaging: b.items?.packaging ?? null, lots: [] };
      g.lots.push(b); m.set(b.item_id, g);
    });
    const s = q.trim().toLowerCase();
    let list = [...m.values()];
    if (s) list = list.filter((g) => (g.name + " " + g.sku + " " + (g.company ?? "")).toLowerCase().includes(s));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [batches, q]);

  // flat live lots for the alert strip
  const liveLots = batches.filter((b) => b.qty_remaining > 0 && b.exp_date);
  const expired = liveLots.filter((b) => (expiryStatus(b.exp_date).days ?? 99) < 0);
  const soon = liveLots.filter((b) => { const d = expiryStatus(b.exp_date).days ?? 99; return d >= 0 && d <= 30; });
  const datedOf = (g: ItemGroup) => g.lots.reduce((s, b) => s + Number(b.qty_remaining), 0);

  async function removeLot(b: Batch) {
    if (!confirm(`Stop tracking this lot (MFG ${b.mfg_date ?? "—"} · EXP ${b.exp_date ?? "—"})?\n\nThe ${num(b.qty_remaining)} unit(s) stay in the warehouse but become "undated". This does not reduce stock.`)) return;
    try { await batchDelete(b.id); flash("Lot removed from FIFO tracking"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }

  return (
    <>
      <div className="hint">Log each lot&apos;s <b>MFG / EXP</b> dates. Adding a lot here books that quantity into the warehouse as dated stock. On dispatch the <b>nearest-expiry</b> lot always goes out first (FEFO). Goods received on the Receive tab are dated automatically.</div>

      <div className="kpis" style={{ gridTemplateColumns: "repeat(3,1fr)", marginBottom: 14 }}>
        <div className="kpi"><div className="lab">Dated lots in stock</div><div className="val">{liveLots.length + batches.filter((b) => b.qty_remaining > 0 && !b.exp_date).length}</div></div>
        <div className="kpi"><div className="lab">Expiring ≤ 30 days</div><div className="val" style={{ color: soon.length ? "var(--amber)" : undefined }}>{soon.length}</div></div>
        <div className="kpi"><div className="lab">Expired</div><div className="val" style={{ color: expired.length ? "var(--red)" : undefined }}>{expired.length}</div></div>
      </div>

      {(expired.length > 0 || soon.length > 0) && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div className="ph"><h3>Expiring & expired lots</h3><span className="sub2">{expired.length + soon.length}</span></div>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Item</th><th>MFG</th><th>EXP</th><th className="num">Remaining</th><th>Status</th></tr></thead>
              <tbody>{[...expired, ...soon].sort((a, b) => (a.exp_date ?? "").localeCompare(b.exp_date ?? "")).map((b) => {
                const st = expiryStatus(b.exp_date);
                return (
                  <tr key={b.id}>
                    <td className="strong">{b.items?.name}<div className="sub">{[b.items?.sku, b.items?.company].filter(Boolean).join(" · ")}</div></td>
                    <td className="sub">{fmtYMD(b.mfg_date)}</td>
                    <td className="sub">{fmtYMD(b.exp_date)}</td>
                    <td className="num strong">{num(b.qty_remaining)}</td>
                    <td><Badge tone={st.tone}>{st.label}</Badge></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </div>
      )}

      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <div className="spacer" />
        <button className="btn" onClick={() => setAdd(true)}><Plus size={15} /> Add dated stock</button>
      </div>

      <div className="panel">
        <div className="ph"><h3>Dated stock by item</h3><span className="sub2">{groups.length} item(s)</span></div>
        <div className="tablewrap" style={{ maxHeight: "60vh" }}>
          {groups.length === 0 ? <div className="empty">No dated lots yet. Use “Add dated stock”, or receive goods with MFG/EXP dates on the Receive tab.</div> : (
            <table>
              <thead><tr><th style={{ width: 30 }}></th><th>Item</th><th className="num">In WH</th><th className="num">Dated</th><th className="num">Undated</th><th>Earliest expiry</th></tr></thead>
              <tbody>{groups.map((g) => {
                const dated = datedOf(g);
                const undated = Math.max(0, whQty(g.item_id) - dated);
                const liveSorted = g.lots.filter((b) => b.qty_remaining > 0)
                  .sort((a, b) => (a.exp_date ?? "9999").localeCompare(b.exp_date ?? "9999") || (a.mfg_date ?? "9999").localeCompare(b.mfg_date ?? "9999"));
                const next = liveSorted[0];
                const st = next ? expiryStatus(next.exp_date) : null;
                return (
                  <Fragment key={g.item_id}>
                    <tr onClick={() => setOpen(open === g.item_id ? null : g.item_id)} style={{ cursor: "pointer", background: open === g.item_id ? "var(--line2)" : undefined }}>
                      <td>{open === g.item_id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="strong">{g.name}<div className="sub">{[g.sku, g.company].filter(Boolean).join(" · ")}</div></td>
                      <td className="num">{num(whQty(g.item_id))}</td>
                      <td className="num strong">{num(dated)}</td>
                      <td className="num sub">{undated > 0 ? num(undated) : "—"}</td>
                      <td>{st ? <Badge tone={st.tone}>{fmtYMD(next.exp_date)} · {st.label}</Badge> : <span className="sub">—</span>}</td>
                    </tr>
                    {open === g.item_id && (
                      <tr>
                        <td colSpan={6} style={{ padding: 0, background: "var(--bg)" }}>
                          <table style={{ margin: 0 }}>
                            <thead><tr><th>MFG</th><th>EXP</th><th className="num">Received</th><th className="num">Remaining</th><th>Status</th><th>Ref</th><th></th></tr></thead>
                            <tbody>{liveSorted.length === 0 ? <tr><td colSpan={7}><div className="empty">All lots used up.</div></td></tr> : liveSorted.map((b) => {
                              const bs = expiryStatus(b.exp_date);
                              return (
                                <tr key={b.id}>
                                  <td className="sub">{fmtYMD(b.mfg_date)}</td>
                                  <td className="sub">{fmtYMD(b.exp_date)}</td>
                                  <td className="num sub">{num(b.qty_in)}</td>
                                  <td className="num strong">{num(b.qty_remaining)}</td>
                                  <td><Badge tone={bs.tone}>{bs.label}</Badge></td>
                                  <td className="sub mono">{b.ref ?? "—"}</td>
                                  <td className="act"><button className="btn sm danger" title="Stop tracking this lot" onClick={(e) => { e.stopPropagation(); removeLot(b); }}><Trash2 size={13} /></button></td>
                                </tr>
                              );
                            })}</tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}</tbody>
            </table>
          )}
        </div>
      </div>

      {add && <AddBatchModal items={items} onClose={() => setAdd(false)} onSaved={async (m) => { setAdd(false); flash(m); await onChanged(); }} />}
    </>
  );
}

function AddBatchModal({ items, onClose, onSaved }: { items: ItemWH[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [sel, setSel] = useState<ItemWH | null>(null);
  const [q, setQ] = useState("");
  const [qty, setQty] = useState("");
  const [mfg, setMfg] = useState("");
  const [exp, setExp] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase(); if (!s) return [];
    return items.filter((i) => !i.is_dtb && (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)).slice(0, 8);
  }, [items, q]);
  const valid = !!sel && Number(qty) > 0;
  async function save() {
    if (!valid) return;
    setBusy(true);
    try { await batchAdd({ item_id: sel!.id, mfg: mfg || null, exp: exp || null, qty: Number(qty), note: note.trim() || null }); onSaved(`Added ${num(Number(qty))} ${sel!.name} to warehouse (dated)`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Add dated stock (batch)" onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !valid} onClick={save}><Check size={15} /> Add lot</button></>}>
      <div className="sub" style={{ marginBottom: 12 }}>This adds the quantity into the Main Warehouse as a dated lot. On dispatch, the nearest-expiry lot ships first.</div>
      {!sel ? (
        <div className="field">
          <label>Item</label>
          <div className="search" style={{ width: "100%" }}><Search size={14} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find item by name / SKU / company…" /></div>
          {matches.length > 0 && (
            <div style={{ border: "1px solid var(--line)", borderRadius: 8, marginTop: 6, overflow: "hidden" }}>
              {matches.map((i) => <button key={i.id} className="bellitem" onClick={() => { setSel(i); setQty(""); }}><div className="t">{i.name}<span>{i.sku}{i.company ? ` · ${i.company}` : ""} · {num(i.wh_qty)} in WH</span></div></button>)}
            </div>
          )}
          {q.trim() && matches.length === 0 && <div className="sub" style={{ marginTop: 6 }}>No match.</div>}
        </div>
      ) : (
        <>
          <div className="dnrow" style={{ padding: "8px 0", marginBottom: 6 }}>
            <span className="strong">{sel.name}<div className="sub">{[sel.sku, sel.company].filter(Boolean).join(" · ")} · {num(sel.wh_qty)} in WH</div></span>
            <button className="btn sm sec" onClick={() => setSel(null)}><X size={13} /> Change</button>
          </div>
          <div className="field"><label>Quantity coming in</label><input autoFocus type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 20" /></div>
          <div className="row2">
            <div className="field"><label>MFG date</label><input type="date" value={mfg} onChange={(e) => setMfg(e.target.value)} /></div>
            <div className="field"><label>EXP date</label><input type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></div>
          </div>
          <div className="field"><label>Note (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. batch #, supplier lot" /></div>
        </>
      )}
    </Modal>
  );
}

// ---- Benchmark (monthly needs) ---------------------------------------------
function BenchmarkTab({ items, benchmarks, branchBm, locations, onChanged, flash }: {
  items: ItemWH[]; benchmarks: Benchmark[]; branchBm: BranchBenchmark[]; locations: Location[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const bm = useMemo(() => new Map(benchmarks.map((b) => [b.item_id, b])), [benchmarks]);
  const branches = useMemo(() => locations.filter((l) => !l.is_warehouse), [locations]);
  const bb = useMemo(() => { const m = new Map<string, number>(); branchBm.forEach((b) => m.set(b.item_id + "|" + b.branch, b.qty)); return m; }, [branchBm]);
  const hasStd = useMemo(() => { const s = new Set<string>(); branchBm.forEach((b) => s.add(b.item_id)); return s; }, [branchBm]);
  const [q, setQ] = useState("");
  const [onlySet, setOnlySet] = useState(true);
  const [onlyShort, setOnlyShort] = useState(false);
  const [edits, setEdits] = useState<Record<string, { m?: string; r?: string }>>({});
  const [bEdits, setBEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [groupBy, setGroupBy] = useState<"company" | "vendor" | "market">("vendor");
  const [openG, setOpenG] = useState<Set<string>>(new Set());

  const mVal = (id: string) => edits[id]?.m ?? (bm.get(id) ? String(bm.get(id)!.monthly_qty) : "");
  const rVal = (id: string) => edits[id]?.r ?? (bm.get(id)?.reorder_at != null ? String(bm.get(id)!.reorder_at) : "");
  const setM = (id: string, v: string) => setEdits((s) => ({ ...s, [id]: { ...s[id], m: v } }));
  const setR = (id: string, v: string) => setEdits((s) => ({ ...s, [id]: { ...s[id], r: v } }));
  const bKey = (id: string, br: string) => id + "|" + br;
  const bVal = (id: string, br: string) => bEdits[bKey(id, br)] ?? (bb.has(bKey(id, br)) ? String(bb.get(bKey(id, br))) : "");
  const setB = (id: string, br: string, v: string) => setBEdits((s) => ({ ...s, [bKey(id, br)]: v }));
  const totalNeeded = (i: ItemWH) => i.is_dtb ? 0 : branches.reduce((s, b) => s + (Number(bVal(i.id, b.code)) || 0), 0);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    let list = items.filter((i) => (s ? (i.name + " " + i.sku + " " + (i.category ?? "") + " " + (i.company ?? "")).toLowerCase().includes(s) : true));
    if (onlySet && !s) list = list.filter((i) => bm.has(i.id) || hasStd.has(i.id));
    if (onlyShort) list = list.filter((i) => !i.is_dtb && totalNeeded(i) > i.wh_qty);
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, q, onlySet, onlyShort, bm, hasStd, bEdits, bb, branches]);

  const grouped = useMemo(() => {
    const m = new Map<string, ItemWH[]>();
    rows.forEach((i) => {
      const k = ((groupBy === "company" ? i.company : groupBy === "vendor" ? i.vendor : i.market) || "").trim() || "— (none)";
      (m.get(k) ?? m.set(k, []).get(k)!).push(i);
    });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows, groupBy]);
  const colCount = branches.length + 6;

  async function save() {
    const lines = items.map((i) => {
      const m = mVal(i.id), r = rVal(i.id);
      if (m === "" && !bm.has(i.id)) return null;
      return { item_id: i.id, monthly_qty: Number(m) || 0, reorder_at: r === "" ? null : Number(r) };
    }).filter(Boolean) as { item_id: string; monthly_qty: number; reorder_at: number | null }[];
    const bLines = Object.entries(bEdits).map(([k, v]) => { const [item_id, branch] = k.split("|"); return { item_id, branch, qty: Number(v) || 0 }; });
    setBusy(true);
    try {
      if (lines.length) await benchmarkSave(lines);
      if (bLines.length) await branchBenchmarkSave(bLines);
      setEdits({}); setBEdits({}); flash("Benchmarks saved"); await onChanged();
    }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="hint">Set each branch&apos;s standard need per item. Their <b>total</b> is compared to <b>In WH</b> — if the branches together need more than the warehouse has, the item is flagged <b style={{ color: "#b91c1c" }}>Order N</b>. <b>Monthly need</b> / <b>Reorder at</b> still drive the Purchase order. Direct-to-branch (DTB) items are not included.</div>
      <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <label className="sub" style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={onlySet} onChange={(e) => setOnlySet(e.target.checked)} /> Only items with a standard</label>
        <label className="sub" style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={onlyShort} onChange={(e) => setOnlyShort(e.target.checked)} /> Only shortfalls</label>
        <div className="field" style={{ margin: 0, minWidth: 150 }}>
          <label>Group by</label>
          <select value={groupBy} onChange={(e) => { setGroupBy(e.target.value as "company" | "vendor" | "market"); setOpenG(new Set()); }}>
            <option value="vendor">Vendor / supplier</option>
            <option value="company">Company / brand</option>
            <option value="market">Market</option>
          </select>
        </div>
        <div className="spacer" />
        <button className="btn" disabled={busy} onClick={save}><Check size={15} /> Save</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "72vh", overflow: "auto" }}>
          <table style={{ minWidth: 1100, whiteSpace: "nowrap" }}>
            <thead><tr>
              <th>Item</th><th className="num">In WH</th>
              {branches.map((b) => <th key={b.code} className="num" title={b.name}>{b.name}</th>)}
              <th className="num">Total need</th><th>Status</th>
              <th className="num">Monthly</th><th className="num">Reorder</th>
            </tr></thead>
            <tbody>{(() => {
              const renderRow = (i: ItemWH) => {
                const total = totalNeeded(i);
                const short = total - i.wh_qty;
                return (
                <tr key={i.id}>
                  <td className="strong">{i.name}<div className="sub">{i.sku}{i.company ? ` · ${i.company}` : ""}{i.vendor ? ` · ${i.vendor}` : ""}</div></td>
                  <td className="num sub">{i.is_dtb ? "—" : num(i.wh_qty)}</td>
                  {branches.map((b) => (
                    <td key={b.code} className="num">
                      {i.is_dtb ? <span className="sub">—</span> :
                        <input className="qtyinput" style={{ width: 54 }} type="number" min="0" value={bVal(i.id, b.code)} onChange={(e) => setB(i.id, b.code, e.target.value)} placeholder="—" />}
                    </td>
                  ))}
                  <td className="num strong" style={short > 0 ? { color: "#b91c1c" } : undefined}>{i.is_dtb ? "—" : num(total)}</td>
                  <td>{i.is_dtb ? <Badge tone="indigo">DTB</Badge> : total <= 0 ? <span className="sub">—</span> : short > 0 ? <Badge tone="red">Order {num(short)}</Badge> : <Badge tone="green">OK</Badge>}</td>
                  <td className="num"><input className="qtyinput" style={{ width: 64 }} type="number" min="0" value={mVal(i.id)} onChange={(e) => setM(i.id, e.target.value)} placeholder="—" /></td>
                  <td className="num"><input className="qtyinput" style={{ width: 64 }} type="number" min="0" value={rVal(i.id)} onChange={(e) => setR(i.id, e.target.value)} placeholder="half" /></td>
                </tr>
              ); };
              return grouped.map(([label, its]) => {
                const isO = openG.has(label);
                return (
                  <Fragment key={label}>
                    <tr style={{ cursor: "pointer", background: "var(--panel2, #f8fafc)" }} onClick={() => setOpenG((s) => { const n = new Set(s); n.has(label) ? n.delete(label) : n.add(label); return n; })}>
                      <td colSpan={colCount} className="strong">{isO ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {label} <span className="sub2">· {its.length} item{its.length === 1 ? "" : "s"}</span></td>
                    </tr>
                    {isO && its.map(renderRow)}
                  </Fragment>
                );
              });
            })()}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}

// ---- Purchase order builder ------------------------------------------------
type POline = { item_id: string; name: string; sku: string; company: string | null; in_wh: number; unit_price: number; qty: string };
// Reorder list grouped by Vendor / Company / Market — each group a collapsible
// row that prints its own Purchase Order. Shared by Admin and Umair (payments).
type PoDim = "vendor" | "company" | "market";
export function PurchaseByVendor({ flash, canCreate, onCreated }: { flash: (m: string) => void; canCreate?: boolean; onCreated?: () => void | Promise<void> }) {
  const [rows, setRows] = useState<POReorderRow[]>([]);
  const [dim, setDim] = useState<PoDim>("vendor");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [qty, setQty] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const [print, setPrint] = useState<{ label: string; lines: { name: string; sku: string; qty: number; unit_price: number }[] } | null>(null);

  const load = useCallback(async () => {
    try { const r = await fetchPurchaseRows(); setRows(r); setSel(new Set(r.map((x) => x.item_id))); }
    catch (e) { flash(e instanceof Error ? e.message : "Failed to load purchase list"); }
  }, [flash]);
  useEffect(() => { load(); }, [load]);

  const keyOf = useCallback((r: POReorderRow) => ((dim === "vendor" ? r.vendor : dim === "company" ? r.company : r.market) || "").trim() || "— (none)", [dim]);
  const qtyOf = (r: POReorderRow) => qty[r.item_id] ?? String(r.suggested_order);
  const toggleSel = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? rows.filter((r) => (r.name + " " + r.sku + " " + keyOf(r)).toLowerCase().includes(s)) : rows;
    const m = new Map<string, POReorderRow[]>();
    list.forEach((r) => { const k = keyOf(r); (m.get(k) ?? m.set(k, []).get(k)!).push(r); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows, q, keyOf]);

  // which items in a group are actually going on the PO (ticked + qty > 0)
  const chosenOf = (items: POReorderRow[]) => items.filter((r) => sel.has(r.item_id) && (Number(qtyOf(r)) || 0) > 0);

  function printGroup(label: string, items: POReorderRow[]) {
    const lines = chosenOf(items).map((r) => ({ name: r.name, sku: r.sku, qty: Number(qtyOf(r)) || 0, unit_price: r.unit_price }));
    if (lines.length === 0) { flash("Select at least one item with a quantity."); return; }
    setPrint({ label, lines });
  }
  async function createPO(label: string, items: POReorderRow[]) {
    const lines = chosenOf(items).map((r) => ({ item_id: r.item_id, qty: Number(qtyOf(r)) || 0, unit_price: r.unit_price }));
    if (lines.length === 0) { flash("Select at least one item with a quantity."); return; }
    setCreating(true);
    try { const no = await poCreate({ vendor: label === "— (none)" ? null : label, note: null, lines }); flash(`Purchase order ${no} created — Umair notified`); await onCreated?.(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed to create PO"); } finally { setCreating(false); }
  }

  if (print) return <PurchaseGroupDoc label={print.label} dim={dim} lines={print.lines} onBack={() => setPrint(null)} />;

  return (
    <div className="panel">
      <div className="ph"><h3>Purchase order by {dim}</h3><span className="sub2">{rows.length} item{rows.length === 1 ? "" : "s"} to reorder</span></div>
      <div className="toolbar">
        <div className="field" style={{ margin: 0, minWidth: 180 }}>
          <label>Group by</label>
          <select value={dim} onChange={(e) => { setDim(e.target.value as PoDim); setOpen(new Set()); }}>
            <option value="vendor">Vendor / supplier</option>
            <option value="company">Company / brand</option>
            <option value="market">Market</option>
          </select>
        </div>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search item or group…" /></div>
      </div>
      <div className="tablewrap" style={{ maxHeight: "68vh", overflow: "auto" }}>
        {groups.length === 0 ? <div className="empty">Nothing below reorder level right now.</div> : (
          <table style={{ minWidth: 640 }}>
            <thead><tr><th style={{ width: 26 }}></th><th>{dim[0].toUpperCase() + dim.slice(1)}</th><th className="num">Items</th><th className="num">Est. amount</th><th></th></tr></thead>
            <tbody>{groups.map(([label, its]) => {
              const est = its.reduce((s, r) => s + (Number(qtyOf(r)) || 0) * r.unit_price, 0);
              const isOpen = open.has(label);
              return (
                <Fragment key={label}>
                  <tr style={{ cursor: "pointer" }} onClick={() => setOpen((s) => { const n = new Set(s); n.has(label) ? n.delete(label) : n.add(label); return n; })}>
                    <td className="sub">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                    <td className="strong">{label}</td>
                    <td className="num">{its.length}</td>
                    <td className="num strong">{money(est)}</td>
                    <td className="act" onClick={(e) => e.stopPropagation()}>
                      {canCreate && <button className="btn sm" title="Create a purchase order (notifies Umair)" disabled={creating} onClick={() => createPO(label, its)}><ShoppingCart size={13} /> Create PO</button>}{" "}
                      <button className="btn sm sec" title="Print this purchase order" onClick={() => printGroup(label, its)}><Printer size={13} /> Print PO</button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr><td colSpan={5} style={{ padding: 0 }}>
                      <div style={{ padding: "10px 16px", background: "var(--panel2, #f8fafc)", borderTop: "1px solid var(--line)" }}>
                        <table>
                          <thead><tr>{canCreate && <th style={{ width: 30 }}></th>}<th>Item</th><th className="num">In WH</th><th className="num">Order qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr></thead>
                          <tbody>{its.map((r) => {
                            const on = sel.has(r.item_id);
                            return (
                            <tr key={r.item_id} style={canCreate && !on ? { opacity: 0.45 } : undefined}>
                              {canCreate && <td><input type="checkbox" checked={on} onChange={() => toggleSel(r.item_id)} style={{ width: 16, height: 16 }} /></td>}
                              <td className="strong">{r.name}<div className="sub">{r.sku}{r.packaging ? ` · ${r.packaging}` : ""}</div></td>
                              <td className="num"><span className="stockcell low">{num(r.in_wh)}</span></td>
                              <td className="num"><input className="qtyinput" type="number" min="0" value={qtyOf(r)} onChange={(e) => setQty((s) => ({ ...s, [r.item_id]: e.target.value }))} /></td>
                              <td className="num sub">{money(r.unit_price)}</td>
                              <td className="num strong">{money((Number(qtyOf(r)) || 0) * r.unit_price)}</td>
                            </tr>
                          ); })}</tbody>
                        </table>
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function PurchaseGroupDoc({ label, dim, lines, onBack }: { label: string; dim: PoDim; lines: { name: string; sku: string; qty: number; unit_price: number }[]; onBack: () => void }) {
  const total = lines.reduce((s, l) => s + l.qty * l.unit_price, 0);
  const dimLabel = dim === "vendor" ? "Vendor / supplier" : dim === "company" ? "Company / brand" : "Market";
  return (
    <div className="usage-report">
      <div className="toolbar no-print">
        <button className="btn sec" onClick={onBack}><X size={15} /> Back</button>
        <div className="spacer" />
        <button className="btn" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
      </div>
      <div className="po-doc">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 800 }}>Hamsun Supply</h2><div className="sub">Purchase Order</div></div>
          <div style={{ textAlign: "right" }}><div className="strong" style={{ fontSize: 16 }}>{label}</div><div className="sub">{fmtDate(new Date().toISOString())}</div></div>
        </div>
        <div className="row2" style={{ marginBottom: 14 }}>
          <div><div className="sub">{dimLabel}</div><div className="strong">{label}</div></div>
          <div><div className="sub">Items</div><div className="strong">{lines.length}</div></div>
        </div>
        <table>
          <thead><tr><th>#</th><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr></thead>
          <tbody>{lines.map((l, i) => (
            <tr key={i}><td className="sub">{i + 1}</td><td className="strong">{l.name}<div className="sub">{l.sku}</div></td>
              <td className="num">{num(l.qty)}</td><td className="num sub">{money(l.unit_price)}</td><td className="num strong">{money(l.qty * l.unit_price)}</td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={4} className="num strong">Total</td><td className="num strong">{money(total)}</td></tr></tfoot>
        </table>
      </div>
    </div>
  );
}

function PurchaseTab({ rows, items, vendors, pos, onChanged, flash }: {
  rows: PurchaseRow[]; items: ItemWH[]; vendors: Vendor[]; pos: PurchaseOrder[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const companyOf = useMemo(() => { const m = new Map(items.map((i) => [i.id, i.company])); return (id: string) => m.get(id) ?? null; }, [items]);
  const [lines, setLines] = useState<POline[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [addQ, setAddQ] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [makePO, setMakePO] = useState(false);
  const [printPO, setPrintPO] = useState<PurchaseOrder | null>(null);
  const [delBusy, setDelBusy] = useState<string | null>(null);
  const seeded = useRef(false);

  async function removePO(p: PurchaseOrder) {
    if (!confirm(`Delete purchase order ${p.po_no}? This cannot be undone.`)) return;
    setDelBusy(p.id);
    try { await poDelete(p.id); flash(`Purchase order ${p.po_no} deleted`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed to delete"); }
    finally { setDelBusy(null); }
  }

  // seed the builder from the reorder suggestions ONCE (don't clobber edits on auto-refresh)
  useEffect(() => {
    if (seeded.current || rows.length === 0) return;
    seeded.current = true;
    setLines(rows.map((r) => ({ item_id: r.item_id, name: r.name, sku: r.sku, company: companyOf(r.item_id), in_wh: r.in_wh, unit_price: r.unit_price, qty: String(r.suggested_order) })));
    setSel(new Set(rows.map((r) => r.item_id)));
  }, [rows, companyOf]);

  const setQty = (id: string, v: string) => setLines((s) => s.map((l) => l.item_id === id ? { ...l, qty: v } : l));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const removeLine = (id: string) => { setLines((s) => s.filter((l) => l.item_id !== id)); setSel((s) => { const n = new Set(s); n.delete(id); return n; }); };
  function addItem(i: ItemWH) {
    if (lines.some((l) => l.item_id === i.id)) return;
    setLines((s) => [...s, { item_id: i.id, name: i.name, sku: i.sku, company: i.company, in_wh: i.wh_qty, unit_price: i.unit_price, qty: "1" }]);
    setSel((s) => new Set(s).add(i.id));
    setShowAdd(false); setAddQ("");
  }
  const addable = useMemo(() => {
    const s = addQ.trim().toLowerCase(); if (!s) return [];
    return items.filter((i) => !lines.some((l) => l.item_id === i.id) && (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)).slice(0, 8);
  }, [items, lines, addQ]);
  const chosen = lines.filter((l) => sel.has(l.item_id) && Number(l.qty) > 0);
  const total = chosen.reduce((s, l) => s + Number(l.qty) * l.unit_price, 0);

  if (printPO) return <PODocument po={printPO} onBack={() => setPrintPO(null)} />;

  return (
    <>
      <PurchaseByVendor flash={flash} canCreate onCreated={onChanged} />
      <div className="hint" style={{ marginTop: 14 }}>Or build a custom PO below: tick the items to buy (the reorder list is pre‑selected), adjust quantities, add any other item, then <b>Create PO</b> to generate a printable purchase order with amounts.</div>
      <div className="toolbar">
        <div style={{ position: "relative" }}>
          <button className="btn sec" onClick={() => setShowAdd((v) => !v)}><Plus size={15} /> Add item</button>
          {showAdd && (
            <div className="bellpop" style={{ left: 0, width: 320 }}>
              <div style={{ padding: 10 }}><div className="search" style={{ width: "100%" }}><Search size={14} /><input autoFocus value={addQ} onChange={(e) => setAddQ(e.target.value)} placeholder="Find item to add…" /></div></div>
              <div style={{ maxHeight: 260, overflow: "auto" }}>
                {addable.map((i) => <button key={i.id} className="bellitem" onClick={() => addItem(i)}><div className="t">{i.name}<span>{i.sku} · {money(i.unit_price)}</span></div></button>)}
                {addQ && addable.length === 0 && <div className="empty">No match.</div>}
              </div>
            </div>
          )}
        </div>
        <button className="btn sec" onClick={() => { seeded.current = false; setLines(rows.map((r) => ({ item_id: r.item_id, name: r.name, sku: r.sku, company: companyOf(r.item_id), in_wh: r.in_wh, unit_price: r.unit_price, qty: String(r.suggested_order) }))); setSel(new Set(rows.map((r) => r.item_id))); seeded.current = true; }}>Reset to reorder list</button>
        <div className="spacer" />
        <div className="wh-pill"><span className="d" /> {chosen.length} items · {money(total)}</div>
        <button className="btn" disabled={chosen.length === 0} onClick={() => setMakePO(true)}><ShoppingCart size={15} /> Create PO</button>
      </div>
      <div className="panel">
        <div className="ph"><h3>Items to order</h3><span className="sub2">{lines.length} in list</span></div>
        <div className="tablewrap" style={{ maxHeight: "60vh" }}>
          {lines.length === 0 ? <div className="empty">Nothing below reorder level. Use “Add item” to order anything manually.</div> : (
            <table>
              <thead><tr><th style={{ width: 34 }}></th><th>Item</th><th>Company</th><th className="num">In WH</th><th className="num">Order qty</th><th className="num">Unit price</th><th className="num">Amount</th><th></th></tr></thead>
              <tbody>{lines.map((l) => (
                <tr key={l.item_id} style={{ opacity: sel.has(l.item_id) ? 1 : .5 }}>
                  <td><input type="checkbox" checked={sel.has(l.item_id)} onChange={() => toggle(l.item_id)} style={{ width: 16, height: 16 }} /></td>
                  <td className="strong">{l.name}<div className="sub">{l.sku}</div></td>
                  <td className="sub">{l.company ?? "—"}</td>
                  <td className="num"><span className="stockcell low">{num(l.in_wh)}</span></td>
                  <td className="num"><input className="qtyinput" type="number" min="0" value={l.qty} onChange={(e) => setQty(l.item_id, e.target.value)} /></td>
                  <td className="num sub">{money(l.unit_price)}</td>
                  <td className="num strong">{money(Number(l.qty) * l.unit_price)}</td>
                  <td className="act"><button className="btn sm danger" title="Remove from list" onClick={() => removeLine(l.item_id)}><Trash2 size={13} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="ph"><h3>Created purchase orders</h3><span className="sub2">{pos.length}</span></div>
        <div className="tablewrap">
          {pos.length === 0 ? <div className="empty">No purchase orders yet.</div> : (
            <table>
              <thead><tr><th>PO #</th><th>Vendor</th><th>Date</th><th className="num">Items</th><th className="num">Total</th><th className="num"></th></tr></thead>
              <tbody>{pos.map((p) => (
                <tr key={p.id}>
                  <td className="strong">{p.po_no}</td>
                  <td className="sub">{p.vendor ?? "—"}</td>
                  <td className="sub">{fmtDate(p.created_at)}</td>
                  <td className="num">{p.purchase_order_lines.length}</td>
                  <td className="num strong">{money(p.total)}</td>
                  <td className="act">
                    <button className="btn sm sec" onClick={() => setPrintPO(p)}><Printer size={13} /> View / Print</button>
                    <button className="btn sm danger" title="Delete purchase order" disabled={delBusy === p.id} onClick={() => removePO(p)}><Trash2 size={13} /></button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      {makePO && <POModal lines={chosen} total={total} vendors={vendors} onClose={() => setMakePO(false)}
        onSaved={async (m) => { setMakePO(false); flash(m); await onChanged(); }} />}
    </>
  );
}

type CostDisplay = { item_id: string; name: string; sku: string; category: string | null; times: number; total_qty: number; total_spent: number; avg_price?: number | null; last_price?: number | null; last: string | null };
export function CostingTab({ canDelete = false }: { canDelete?: boolean }) {
  const TZ = "Asia/Karachi";
  const daysAgo = (n: number) => { try { return new Date(Date.now() - n * 86400000).toLocaleDateString("en-CA", { timeZone: TZ }); } catch { return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10); } };
  const monthStart = () => localToday(TZ).slice(0, 8) + "01";
  type Preset = "all" | "7" | "30" | "90" | "month" | "custom";
  const [scope, setScope] = useState("WH"); // "WH" = warehouse purchases, else a branch code
  const [branches, setBranches] = useState<{ code: string; name: string }[]>([]);
  const [preset, setPreset] = useState<Preset>("30");
  const [from, setFrom] = useState<string>(daysAgo(30));
  const [to, setTo] = useState<string>(localToday(TZ));
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<CostDisplay[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [wdetails, setWDetails] = useState<Record<string, CostingDetail[]>>({});
  const [bdetails, setBDetails] = useState<Record<string, BranchSpendDetail[]>>({});
  const isWH = scope === "WH";

  useEffect(() => { fetchLocations().then((ls) => setBranches(ls.filter((l) => !l.is_warehouse).map((l) => ({ code: l.code, name: l.name })))).catch(() => {}); }, []);

  function applyPreset(p: Preset) {
    setPreset(p); setOpen(null);
    const today = localToday(TZ);
    if (p === "all") { setFrom(""); setTo(""); }
    else if (p === "month") { setFrom(monthStart()); setTo(today); }
    else if (p !== "custom") { setFrom(daysAgo(Number(p))); setTo(today); }
  }
  const load = useCallback(async () => {
    setLoading(true); setOpen(null); setWDetails({}); setBDetails({});
    try {
      if (scope === "WH") {
        const d: CostingRow[] = await fetchCosting(from || null, to || null);
        setRows(d.map((r) => ({ item_id: r.item_id, name: r.name, sku: r.sku, category: r.category, times: r.times, total_qty: r.total_qty, total_spent: r.total_spent, avg_price: r.avg_price, last_price: r.last_price, last: r.last_purchase })));
      } else {
        const d: BranchSpendRow[] = await fetchBranchSpend(scope, from || null, to || null);
        setRows(d.map((r) => ({ item_id: r.item_id, name: r.name, sku: r.sku, category: r.category, times: r.times, total_qty: r.total_qty, total_spent: r.total_spent, last: r.last_ts })));
      }
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [from, to, scope]);
  useEffect(() => { load(); }, [load]);

  async function toggle(id: string) {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    if (isWH) { if (!wdetails[id]) { try { const d = await fetchCostingDetail(id, from || null, to || null); setWDetails((s) => ({ ...s, [id]: d })); } catch { setWDetails((s) => ({ ...s, [id]: [] })); } } }
    else { if (!bdetails[id]) { try { const d = await fetchBranchSpendDetail(scope, id, from || null, to || null); setBDetails((s) => ({ ...s, [id]: d })); } catch { setBDetails((s) => ({ ...s, [id]: [] })); } } }
  }
  async function removeReceipt(itemId: string, d: CostingDetail) {
    if (!d.ref) return;
    if (!confirm(`Delete received order ${d.ref}? This removes ${num(d.qty)} unit(s) from warehouse stock and cannot be undone.`)) return;
    try { await receiptDelete(d.ref); const nd = await fetchCostingDetail(itemId, from || null, to || null); setWDetails((s) => ({ ...s, [itemId]: nd })); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed to delete"); }
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => (r.name + " " + r.sku + " " + (r.category ?? "")).toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  const grandSpent = shown.reduce((s, r) => s + Number(r.total_spent || 0), 0);
  const grandTimes = shown.reduce((s, r) => s + Number(r.times || 0), 0);
  const rangeLabel = (!from && !to) ? "all time" : `${from || "start"} → ${to || "today"}`;

  const presets: { v: Preset; label: string }[] = [
    { v: "7", label: "Last 7 days" }, { v: "30", label: "Last 30 days" }, { v: "90", label: "Last 90 days" },
    { v: "month", label: "This month" }, { v: "all", label: "All time" }, { v: "custom", label: "Custom" },
  ];

  return (
    <>
      <div className="hint">{isWH
        ? <>Per-item <b>purchasing cost</b> — money spent buying stock into the warehouse (GRN receipts). Click a row for each buy with its price.</>
        : <>Per-item <b>spend for this branch</b> — the value sent to it from the warehouse plus anything bought directly for it. Click a row to see each event.</>}</div>
      <div className="toolbar">
        <div className="field" style={{ margin: 0, minWidth: 220 }}>
          <label>Show spend for</label>
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="WH">Warehouse purchasing</option>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name} branch</option>)}
          </select>
        </div>
        <div className="segbtns" style={{ alignSelf: "end" }}>
          {presets.map((p) => <button key={p.v} className={cx("segbtn", preset === p.v && "on")} onClick={() => applyPreset(p.v)}>{p.label}</button>)}
        </div>
      </div>
      {preset === "custom" && (
        <div className="toolbar">
          <div className="field" style={{ margin: 0 }}><label>From</label><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); }} /></div>
          <div className="field" style={{ margin: 0 }}><label>To</label><input type="date" value={to} onChange={(e) => { setTo(e.target.value); }} /></div>
        </div>
      )}
      <div className="toolbar">
        <div className="search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an item…" /></div>
        <div className="spacer" />
        <div className="wh-pill"><span className="d" /> {grandTimes} {isWH ? "purchases" : "events"} · {money(grandSpent)} {isWH ? "spent" : (scope + " spend")} · {rangeLabel}</div>
        <button className="btn sec" onClick={load}><Clock size={15} /> Refresh</button>
      </div>
      <div className="panel">
        <div className="ph"><h3>{isWH ? "Items" : scope + " branch · spend by item"}</h3><span className="sub2">{shown.length}</span></div>
        <div className="tablewrap" style={{ maxHeight: "66vh" }}>
          {loading ? <div className="empty">Loading…</div> : shown.length === 0 ? <div className="empty">{isWH ? "No items." : "No spend for this branch in this period."}</div> : (
            <table>
              <thead><tr>
                <th style={{ width: 30 }}></th><th>Item</th>
                <th className="num">{isWH ? "Times bought" : "Events"}</th><th className="num">Total qty</th>
                <th className="num">Total {isWH ? "spent" : "cost"}</th>
                {isWH && <th className="num">Avg price</th>}
                {isWH && <th className="num">Last price</th>}
                <th>{isWH ? "Last purchase" : "Last activity"}</th>
              </tr></thead>
              <tbody>{shown.map((r) => (
                <Fragment key={r.item_id}>
                  <tr onClick={() => toggle(r.item_id)} style={{ cursor: "pointer", background: open === r.item_id ? "var(--line2)" : undefined }}>
                    <td>{open === r.item_id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                    <td className="strong">{r.name}<div className="sub">{r.sku}{r.category ? ` · ${r.category}` : ""}</div></td>
                    <td className="num">{r.times > 0 ? <Badge tone="indigo">{r.times}×</Badge> : <span className="sub">—</span>}</td>
                    <td className="num">{r.times > 0 ? num(r.total_qty) : <span className="sub">—</span>}</td>
                    <td className="num strong">{r.times > 0 ? money(r.total_spent) : <span className="sub">—</span>}</td>
                    {isWH && <td className="num sub">{r.avg_price != null ? money(r.avg_price) : "—"}</td>}
                    {isWH && <td className="num sub">{r.last_price != null ? money(r.last_price) : "—"}</td>}
                    <td className="sub">{r.last ? fmtDate(r.last) : "Never"}</td>
                  </tr>
                  {open === r.item_id && (
                    <tr>
                      <td colSpan={isWH ? 8 : 6} style={{ padding: 0, background: "var(--bg)" }}>
                        {isWH ? (
                          !wdetails[r.item_id] ? <div className="empty">Loading…</div>
                            : wdetails[r.item_id].length === 0 ? <div className="empty">No purchases in this period.</div> : (
                            <table style={{ margin: 0 }}>
                              <thead><tr><th>Date</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th><th>Supplier</th><th>GRN</th><th>Received by</th>{canDelete && <th></th>}</tr></thead>
                              <tbody>{wdetails[r.item_id].map((d, i) => (
                                <tr key={i}>
                                  <td className="strong">{fmtDate(d.ts)}</td>
                                  <td className="num">{num(d.qty)}</td>
                                  <td className="num">{d.unit_price != null ? money(d.unit_price) : "—"}</td>
                                  <td className="num strong">{money(d.total)}</td>
                                  <td className="sub">{d.supplier || "—"}</td>
                                  <td className="sub">{d.ref || "—"}</td>
                                  <td className="sub">{d.by_user || "—"}</td>
                                  {canDelete && <td className="act"><button className="btn sm danger" title="Delete this received order" onClick={(e) => { e.stopPropagation(); removeReceipt(r.item_id, d); }}><Trash2 size={13} /></button></td>}
                                </tr>
                              ))}</tbody>
                            </table>
                          )
                        ) : (
                          !bdetails[r.item_id] ? <div className="empty">Loading…</div>
                            : bdetails[r.item_id].length === 0 ? <div className="empty">No spend in this period.</div> : (
                            <table style={{ margin: 0 }}>
                              <thead><tr><th>Date</th><th>Source</th><th>Ref</th><th className="num">Qty</th><th className="num">Unit cost</th><th className="num">Amount</th></tr></thead>
                              <tbody>{bdetails[r.item_id].map((d, i) => (
                                <tr key={i}>
                                  <td className="strong">{fmtDate(d.ts)}</td>
                                  <td className="sub">{d.source}</td>
                                  <td className="sub">{d.ref || "—"}</td>
                                  <td className="num">{num(d.qty)}</td>
                                  <td className="num">{d.unit_cost != null ? money(d.unit_cost) : "—"}</td>
                                  <td className="num strong">{money(d.value)}</td>
                                </tr>
                              ))}</tbody>
                            </table>
                          )
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

function POModal({ lines, total, vendors, onClose, onSaved }: {
  lines: POline[]; total: number; vendors: Vendor[]; onClose: () => void; onSaved: (m: string) => void;
}) {
  const [vendor, setVendor] = useState(""); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const no = await poCreate({ vendor: vendor.trim() || null, note: note.trim() || null,
        lines: lines.map((l) => ({ item_id: l.item_id, qty: Number(l.qty) || 0, unit_price: l.unit_price })) });
      onSaved(`Purchase order ${no} created`);
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Create purchase order" onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}><Check size={15} /> Create PO</button></>}>
      <div className="row2">
        <div className="field"><label>Vendor</label>
          <input list="po-vendors" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Pick or type…" />
          <datalist id="po-vendors">{vendors.map((v) => <option key={v.id} value={v.name} />)}</datalist>
        </div>
        <div className="field"><label>Note (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      <div style={{ border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden", maxHeight: 280, overflowY: "auto" }}>
        {lines.map((l) => (
          <div className="dnrow" key={l.item_id} style={{ padding: "7px 12px" }}>
            <span>{l.name}<div className="sub">{num(Number(l.qty))} × {money(l.unit_price)}</div></span>
            <b>{money(Number(l.qty) * l.unit_price)}</b>
          </div>
        ))}
      </div>
      <div className="dnrow" style={{ fontWeight: 700 }}><span>Total</span><b>{money(total)}</b></div>
    </Modal>
  );
}

export function PODocument({ po, onBack }: { po: PurchaseOrder; onBack: () => void }) {
  return (
    <div className="usage-report">
      <div className="toolbar no-print">
        <button className="btn sec" onClick={onBack}><X size={15} /> Back</button>
        <div className="spacer" />
        <button className="btn" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
      </div>
      <div className="po-doc">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 800 }}>Hamsun Supply</h2><div className="sub">Purchase Order</div></div>
          <div style={{ textAlign: "right" }}><div className="strong" style={{ fontSize: 16 }}>{po.po_no}</div><div className="sub">{fmtDate(po.created_at)}</div></div>
        </div>
        <div className="row2" style={{ marginBottom: 14 }}>
          <div><div className="sub">Vendor</div><div className="strong">{po.vendor ?? "—"}</div></div>
          <div><div className="sub">Raised by</div><div className="strong">{po.created_by ?? "—"}</div></div>
        </div>
        {po.note && <div className="sub" style={{ marginBottom: 12 }}>Note: {po.note}</div>}
        <table>
          <thead><tr><th>#</th><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr></thead>
          <tbody>{po.purchase_order_lines.map((l, i) => (
            <tr key={l.id}><td className="sub">{i + 1}</td><td className="strong">{l.items?.name}<div className="sub">{l.items?.sku}</div></td>
              <td className="num">{num(l.qty)}</td><td className="num">{money(l.unit_price)}</td><td className="num strong">{money(l.amount)}</td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={4} className="num strong" style={{ borderTop: "2px solid var(--ink)" }}>Total</td><td className="num strong" style={{ borderTop: "2px solid var(--ink)" }}>{money(po.total)}</td></tr></tfoot>
        </table>
        <div style={{ marginTop: 40, display: "flex", justifyContent: "space-between" }}>
          <div className="sub">Authorised by ______________________</div>
          <div className="sub">Received by ______________________</div>
        </div>
      </div>
    </div>
  );
}

// ---- Branch usage report ---------------------------------------------------
function UsageTab({ usage, locations }: { usage: UsageRow[]; locations: Location[] }) {
  const branches = locations.filter((l) => !l.is_warehouse);
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [branch, setBranch] = useState("ALL");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState(false);
  const [q, setQ] = useState("");

  const items = useMemo(() => {
    const m = new Map<string, string>();
    usage.forEach((u) => m.set(u.item_id, u.item_name));
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [usage]);

  const rows = useMemo(() => usage.filter((r) => {
    const d = r.ts.slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    if (branch !== "ALL" && r.branch !== branch) return false;
    if (sel.size > 0 && !sel.has(r.item_id)) return false;
    return true;
  }), [usage, from, to, branch, sel]);

  const orders = new Set(rows.map((r) => r.dispatch_id)).size;
  const totalQty = rows.reduce((s, r) => s + r.qty, 0);
  const totalValue = rows.reduce((s, r) => s + r.value, 0);
  const byItem = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; value: number }>();
    rows.forEach((r) => {
      const e = m.get(r.item_id) ?? { name: r.item_name, qty: 0, value: 0 };
      e.qty += r.qty; e.value += r.value; m.set(r.item_id, e);
    });
    return [...m.values()].sort((a, b) => b.value - a.value);
  }, [rows]);

  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const picked = items.filter((i) => q.trim() ? i.name.toLowerCase().includes(q.trim().toLowerCase()) : true);

  function exportCsv() {
    const out: (string | number | null)[][] = [["Date", "Branch", "DN", "Item", "SKU", "Qty", "Unit price", "Value"]];
    rows.forEach((r) => out.push([fmtDate(r.ts), r.branch, r.dn ?? r.ref, r.item_name, r.sku, r.qty, r.unit_price, r.value]));
    csvDownload(`branch-usage-${from}_to_${to}.csv`, out);
  }

  return (
    <div className="usage-report">
      <div className="print-head">
        <h2>Hamsun Supply — Branch Usage Report</h2>
        <div className="sub">{branch === "ALL" ? "All branches" : branch} · {from} to {to}{sel.size > 0 ? ` · ${sel.size} item(s)` : " · all items"}</div>
      </div>

      <div className="toolbar no-print">
        <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--line)" }} /></div>
        <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid var(--line)" }} /></div>
        <div className="field" style={{ marginBottom: 0 }}><label style={{ fontSize: 11 }}>Branch</label>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
            <option value="ALL">All branches</option>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select></div>
        <div className="field" style={{ marginBottom: 0, position: "relative" }}><label style={{ fontSize: 11 }}>Items</label>
          <button className="btn sec" onClick={() => setPick((p) => !p)}>{sel.size === 0 ? "All items" : `${sel.size} selected`}</button>
          {pick && (
            <div className="bellpop" style={{ top: 64, left: 0, width: 300 }}>
              <div style={{ padding: 10 }}><div className="search" style={{ width: "100%" }}><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find item…" /></div></div>
              <div style={{ maxHeight: 240, overflow: "auto" }}>
                {sel.size > 0 && <button className="bellitem" onClick={() => setSel(new Set())}><div className="t">Clear selection (show all)</div></button>}
                {picked.map((i) => (
                  <label key={i.id} className="bellitem" style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
                    <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} />
                    <span className="t" style={{ fontWeight: 500 }}>{i.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="spacer" />
        <button className="btn sec no-print" onClick={exportCsv}><Download size={14} /> CSV</button>
        <button className="btn no-print" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
      </div>

      <div className="kpis" style={{ gridTemplateColumns: "repeat(3,1fr)", marginBottom: 14 }}>
        <div className="kpi"><div className="lab">Total orders</div><div className="val">{orders}</div></div>
        <div className="kpi"><div className="lab">Total quantity</div><div className="val">{num(totalQty)}</div></div>
        <div className="kpi"><div className="lab">Amount used</div><div className="val">{money(totalValue)}</div></div>
      </div>

      <div className="panel">
        <div className="ph"><h3>By item</h3><span className="sub2">{byItem.length} item(s)</span></div>
        <div className="tablewrap">
          {byItem.length === 0 ? <div className="empty">No dispatches match these filters.</div> : (
            <table>
              <thead><tr><th>Item</th><th className="num">Qty dispatched</th><th className="num">Amount</th></tr></thead>
              <tbody>{byItem.map((b) => (
                <tr key={b.name}><td className="strong">{b.name}</td><td className="num">{num(b.qty)}</td><td className="num">{money(b.value)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="ph"><h3>Dispatch detail</h3><span className="sub2">{rows.length} line(s)</span></div>
        <div className="tablewrap">
          {rows.length === 0 ? <div className="empty">Nothing in range.</div> : (
            <table>
              <thead><tr><th>Date</th><th>Branch</th><th>DN</th><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Value</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={r.dispatch_id + r.item_id + i}>
                  <td className="sub">{fmtDate(r.ts)}</td>
                  <td>{r.branch}</td>
                  <td className="sub">{r.dn ?? r.ref}</td>
                  <td className="strong">{r.item_name}</td>
                  <td className="num">{num(r.qty)}</td>
                  <td className="num">{money(r.unit_price)}</td>
                  <td className="num">{money(r.value)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Users -----------------------------------------------------------------
function UsersTab({ users, locations, onChanged, flash }: { users: UserRow[]; locations: Location[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const branches = locations.filter((l) => !l.is_warehouse);
  const [add, setAdd] = useState(false); const [edit, setEdit] = useState<UserRow | null>(null); const [pwFor, setPwFor] = useState<UserRow | null>(null);
  return (
    <>
      <div className="toolbar"><div className="spacer" /><button className="btn" onClick={() => setAdd(true)}><UserPlus size={15} /> Add user</button></div>
      <div className="panel">
        <div className="tablewrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th className="num">Actions</th></tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id}>
                <td className="strong">{u.full_name ?? "—"}</td>
                <td className="sub">{u.email}</td>
                <td>{
                  u.role === "admin" ? <Badge tone="indigo">Admin</Badge> :
                  u.role === "approver" ? <Badge tone="indigo">Approver</Badge> :
                  u.role === "accounts" ? <Badge tone="indigo">Accounts</Badge> :
                  u.role === "fnb" ? <Badge tone="amber">FnB · all branches</Badge> :
                  u.role === "housekeeping" ? <Badge tone="amber">Housekeeping · all branches</Badge> :
                  u.role === "dispatcher" ? <Badge tone="indigo">Dispatcher · Warehouse</Badge> :
                  u.role === "receiver" ? <Badge tone="green">Receiver · {u.branch ?? "—"}</Badge> :
                  <Badge tone="gray">Branch · {u.branch ?? "—"}</Badge>
                }</td>
                <td className="act">
                  <button className="btn sm sec" onClick={() => setEdit(u)}><Pencil size={13} /></button>{" "}
                  <button className="btn sm sec" onClick={() => setPwFor(u)}><KeyRound size={13} /> Password</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      {add && <UserModal branches={branches} onClose={() => setAdd(false)} onSaved={async (m) => { setAdd(false); flash(m); await onChanged(); }} />}
      {edit && <UserModal user={edit} branches={branches} onClose={() => setEdit(null)} onSaved={async (m) => { setEdit(null); flash(m); await onChanged(); }} />}
      {pwFor && <PasswordModal user={pwFor} onClose={() => setPwFor(null)} onSaved={async (m) => { setPwFor(null); flash(m); await onChanged(); }} />}
    </>
  );
}

function UserModal({ user, branches, onClose, onSaved }: { user?: UserRow; branches: Location[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({ full_name: user?.full_name ?? "", email: user?.email ?? "", password: "", role: user?.role ?? "branch", branch: user?.branch ?? branches[0]?.code ?? "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  async function save() {
    setBusy(true);
    try {
      const needsBranch = f.role === "branch" || f.role === "receiver";
      if (user) { await userUpdate(user.id, { full_name: f.full_name.trim(), role: f.role, branch: needsBranch ? f.branch : null }); onSaved("User updated"); }
      else { await userCreate({ email: f.email.trim(), password: f.password, full_name: f.full_name.trim(), role: f.role, branch: needsBranch ? f.branch : null }); onSaved("User created"); }
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  const needsBranch = f.role === "branch" || f.role === "receiver";
  const disabled = busy || (!user && (!f.email.trim() || f.password.length < 6)) || (needsBranch && !f.branch);
  return (
    <Modal title={user ? "Edit user" : "Add user"} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={disabled} onClick={save}>{user ? "Save" : "Create user"}</button></>}>
      <div className="field"><label>Full name</label><input value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></div>
      {!user && <>
        <div className="field"><label>Email</label><input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
        <div className="field"><label>Password (min 6)</label><input type="text" value={f.password} onChange={(e) => set("password", e.target.value)} /></div>
      </>}
      {user && <div className="sub">{f.email}</div>}
      <div className="row2">
        <div className="field"><label>Role</label><select value={f.role} onChange={(e) => set("role", e.target.value)}>
          <option value="branch">Branch manager</option>
          <option value="fnb">FnB manager (all branches)</option>
          <option value="housekeeping">Housekeeping manager (all branches)</option>
          <option value="receiver">Receiver (branch collector)</option>
          <option value="dispatcher">Dispatcher (warehouse)</option>
          <option value="approver">Admin (Approver)</option>
          <option value="accounts">Accounts</option>
          <option value="rider">Rider (purchasing)</option>
          <option value="payments">Payments (receiving & bills)</option>
          <option value="admin">Admin</option>
        </select></div>
        {needsBranch && <div className="field"><label>Branch</label><select value={f.branch} onChange={(e) => set("branch", e.target.value)}>{branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></div>}
      </div>
    </Modal>
  );
}

function PasswordModal({ user, onClose, onSaved }: { user: UserRow; onClose: () => void; onSaved: (m: string) => void }) {
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { await userSetPassword(user.id, pw); onSaved("Password updated"); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); } }
  return (
    <Modal title={`Reset password — ${user.full_name ?? user.email}`} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || pw.length < 6} onClick={save}><KeyRound size={15} /> Set password</button></>}>
      <div className="field"><label>New password (min 6)</label><input type="text" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
    </Modal>
  );
}

// ---- Settings: categories & packaging + receiver names ---------------------
function SettingsTab({ options, locations, receivers, cfg, onChanged, flash }: {
  options: Option[]; locations: Location[]; receivers: Receiver[]; cfg: Record<string, string>; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  return (
    <>
      <SchedulingPanel cfg={cfg} onChanged={onChanged} flash={flash} />
      <TestNotifPanel flash={flash} />
      <div className="hint" style={{ marginTop: 14 }}>These lists feed the <b>Category</b> and <b>Packaging</b> dropdowns on the item form. Removing one here doesn&apos;t change items that already use it.</div>
      <div className="grid2">
        <OptionPanel kind="category" title="Item categories" placeholder="e.g. Dry Spices & Powders" options={options} onChanged={onChanged} flash={flash} />
        <OptionPanel kind="packaging" title="Packaging / units" placeholder="e.g. BOX, PCS, KG" options={options} onChanged={onChanged} flash={flash} />
      </div>
      <div className="hint" style={{ marginTop: 14 }}>Receiver names per branch — these appear in the dropdown when a branch receiver checks in at the warehouse.</div>
      <ReceiverNamesPanel locations={locations} receivers={receivers} onChanged={onChanged} flash={flash} />
    </>
  );
}

function TestNotifPanel({ flash }: { flash: (m: string) => void }) {
  const [target, setTarget] = useState("me");
  const [busy, setBusy] = useState(false);
  const opts: { v: string; label: string }[] = [
    { v: "me", label: "Just me (Admin)" },
    { v: "all", label: "Everyone (all roles & branches)" },
    { v: "approver", label: "Approver (Preha)" },
    { v: "accounts", label: "Accounts (Umair)" },
    { v: "fnb", label: "F&B Manager" },
    { v: "branch", label: "All branch managers" },
    { v: "receiver", label: "All branch receivers" },
  ];
  async function send() {
    setBusy(true);
    try { const n = await notifyTest(target); flash(`Test notification sent to ${n} recipient${n === 1 ? "" : "s"}`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  }
  return (
    <div className="panel" style={{ marginTop: 14 }}>
      <div className="ph"><h3><BellRing size={15} style={{ verticalAlign: -2 }} /> Test notifications</h3><span className="sub2">Admin only</span></div>
      <div style={{ padding: 14 }}>
        <div className="hint" style={{ marginTop: 0 }}>Send a test alert to check it rings and shows on phones. Each person must tap <b>Enable phone alerts</b> in their notification bell once, on each device, to get alerts when the app is closed.</div>
        <div className="toolbar" style={{ marginTop: 10 }}>
          <div className="field" style={{ minWidth: 280, margin: 0 }}>
            <label>Send test to</label>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {opts.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
            </select>
          </div>
          <div className="spacer" />
          <button className="btn" disabled={busy} onClick={send}><Send size={15} /> {busy ? "Sending…" : "Send test"}</button>
        </div>
      </div>
    </div>
  );
}

function SchedulingPanel({ cfg, onChanged, flash }: { cfg: Record<string, string>; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [f, setF] = useState({
    timezone: cfg.timezone ?? "Asia/Karachi",
    req_open: cfg.req_open ?? "11:00", req_close: cfg.req_close ?? "12:00",
    dispatch_open: cfg.dispatch_open ?? "13:00", dispatch_close: cfg.dispatch_close ?? "16:00",
    enforce_req_window: cfg.enforce_req_window ?? cfg.enforce_windows ?? "true",
    enforce_dispatch_window: cfg.enforce_dispatch_window ?? "false", require_inventory: cfg.require_inventory ?? "true",
    one_req_per_day: cfg.one_req_per_day ?? "false", req_per_day_limit: cfg.req_per_day_limit ?? "1",
    req_reset_hour: cfg.req_reset_hour ?? "1",
  });
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Re-seed from the live config only when the user isn't mid-edit (the app refreshes cfg every 2s).
  useEffect(() => { if (dirty) return; setF({
    timezone: cfg.timezone ?? "Asia/Karachi", req_open: cfg.req_open ?? "11:00", req_close: cfg.req_close ?? "12:00",
    dispatch_open: cfg.dispatch_open ?? "13:00", dispatch_close: cfg.dispatch_close ?? "16:00",
    enforce_req_window: cfg.enforce_req_window ?? cfg.enforce_windows ?? "true",
    enforce_dispatch_window: cfg.enforce_dispatch_window ?? "false", require_inventory: cfg.require_inventory ?? "true",
    one_req_per_day: cfg.one_req_per_day ?? "false", req_per_day_limit: cfg.req_per_day_limit ?? "1",
    req_reset_hour: cfg.req_reset_hour ?? "1",
  }); }, [cfg, dirty]);
  const resetLabel = (() => { const h = Number(f.req_reset_hour) || 0; const ap = h < 12 ? "AM" : "PM"; const h12 = h % 12 === 0 ? 12 : h % 12; return `${h12}:00 ${ap}`; })();
  const set = (k: keyof typeof f, v: string) => { setDirty(true); setF((s) => ({ ...s, [k]: v })); };
  async function save() {
    setBusy(true);
    try { for (const [k, v] of Object.entries(f)) await configSet(k, v); flash("Scheduling saved"); setDirty(false); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <div className="panel">
      <div className="ph"><h3><Clock size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />Ordering & dispatch timings</h3></div>
      <div style={{ padding: 16 }}>
        <div className="row2">
          <div className="field"><label>Timezone</label><input value={f.timezone} onChange={(e) => set("timezone", e.target.value)} placeholder="Asia/Karachi" /></div>
          <div className="field"><label>Enforce the ordering window?</label>
            <select value={f.enforce_req_window} onChange={(e) => set("enforce_req_window", e.target.value)}><option value="true">Yes — block outside the window</option><option value="false">No — allow anytime</option></select></div>
        </div>
        <div className="row2">
          <div className="field"><label>Requisitions open</label><input type="time" value={f.req_open} onChange={(e) => set("req_open", e.target.value)} /></div>
          <div className="field"><label>Requisitions close</label><input type="time" value={f.req_close} onChange={(e) => set("req_close", e.target.value)} /></div>
        </div>
        <div className="sub" style={{ marginTop: -4, marginBottom: 10 }}>Set <b>open later than close</b> for an overnight window — e.g. open <b>19:00</b>, close <b>12:00</b> means ordering is open 7 PM → noon and <b>closed noon → 7 PM</b>.</div>
        <div className="field"><label>Enforce the dispatch / collection window?</label>
          <select value={f.enforce_dispatch_window} onChange={(e) => set("enforce_dispatch_window", e.target.value)}><option value="false">No — allow anytime</option><option value="true">Yes — block outside the window</option></select></div>
        <div className="row2">
          <div className="field"><label>Dispatch / collection open</label><input type="time" value={f.dispatch_open} onChange={(e) => set("dispatch_open", e.target.value)} /></div>
          <div className="field"><label>Dispatch / collection close</label><input type="time" value={f.dispatch_close} onChange={(e) => set("dispatch_close", e.target.value)} /></div>
        </div>
        <div className="field"><label>Require branch inventory before ordering?</label>
          <select value={f.require_inventory} onChange={(e) => set("require_inventory", e.target.value)}><option value="true">Yes — must submit inventory first</option><option value="false">No</option></select></div>
        <div className="row2">
          <div className="field"><label>Limit requisitions per branch per day?</label>
            <select value={f.one_req_per_day} onChange={(e) => set("one_req_per_day", e.target.value)}><option value="true">Yes — apply a daily limit</option><option value="false">No — unlimited</option></select></div>
          <div className="field"><label>Max per branch per day</label>
            <input type="number" min="1" value={f.req_per_day_limit} onChange={(e) => set("req_per_day_limit", e.target.value)} disabled={f.one_req_per_day !== "true"} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>Day resets at (hour, 0–23)</label>
            <input type="number" min="0" max="23" value={f.req_reset_hour} onChange={(e) => set("req_reset_hour", e.target.value)} disabled={f.one_req_per_day !== "true"} /></div>
          <div className="field"><label>&nbsp;</label><div className="sub" style={{ paddingTop: 9 }}>Count resets at <b>{resetLabel}</b> {f.timezone || "Asia/Karachi"} time.</div></div>
        </div>
        <div className="sub" style={{ marginTop: -4, marginBottom: 10 }}>Counts per branch, whoever raises it (the branch manager or FnB). A rejected requisition doesn&apos;t use up the day. After a branch hits its limit it can order again at the next <b>{resetLabel}</b> — e.g. with reset at {resetLabel}, an order before {resetLabel} blocks the branch until the next {resetLabel}.</div>
        <button className="btn" disabled={busy} onClick={save}><Check size={15} /> Save timings</button>
      </div>
    </div>
  );
}

function ReceiverNamesPanel({ locations, receivers, onChanged, flash }: {
  locations: Location[]; receivers: Receiver[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const branches = locations.filter((l) => !l.is_warehouse);
  const [branch, setBranch] = useState(branches[0]?.code ?? "");
  const [name, setName] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const rows = receivers.filter((r) => r.branch === branch);
  async function add() {
    const v = name.trim(); if (!v || !branch) return;
    setBusy(true);
    try { await receiverAdd(branch, v); setName(""); flash(`Added ${v} to ${branch}`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  async function del(r: Receiver) {
    if (!confirm(`Remove receiver "${r.name}" from ${r.branch}?`)) return;
    try { await receiverDelete(r.id); flash("Removed"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }
  return (
    <div className="panel">
      <div className="ph"><h3>Receiver names</h3><span className="sub2">{receivers.length} total</span></div>
      <div style={{ display: "flex", gap: 8, padding: "12px 14px", flexWrap: "wrap" }}>
        <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
          {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
        <input className="qtyinput" style={{ flex: 1, width: "auto", minWidth: 180, textAlign: "left" }} value={name} placeholder="Receiver full name"
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
        <button className="btn" disabled={busy || !name.trim()} onClick={add}><Plus size={15} /> Add</button>
      </div>
      <div className="tablewrap" style={{ maxHeight: 320 }}>
        {rows.length === 0 ? <div className="empty">No receivers for {branch} yet.</div> : (
          <table><tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="strong">{r.name}</td>
              <td className="act"><button className="btn sm danger" onClick={() => del(r)}><Trash2 size={13} /></button></td>
            </tr>
          ))}</tbody></table>
        )}
      </div>
    </div>
  );
}

function OptionPanel({ kind, title, placeholder, options, onChanged, flash }: {
  kind: "category" | "packaging"; title: string; placeholder: string; options: Option[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [val, setVal] = useState(""); const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null); const [editVal, setEditVal] = useState("");
  const rows = options.filter((o) => o.kind === kind);
  const noun = kind === "category" ? "category" : "packaging option";
  async function add() {
    const v = val.trim(); if (!v) return;
    setBusy(true);
    try { await optionAdd(kind, v); setVal(""); flash(`Added "${v}"`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  async function saveEdit(o: Option) {
    const v = editVal.trim(); if (!v || v === o.value) { setEditId(null); return; }
    setBusy(true);
    try { await optionUpdate(o.id, v); setEditId(null); flash(`Renamed to "${v}" — items updated`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  async function del(o: Option) {
    if (!confirm(`Remove the ${noun} "${o.value}"? Items already using it keep the value.`)) return;
    try { await optionDelete(o.id); flash("Removed"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }
  return (
    <div className="panel">
      <div className="ph"><h3>{title}</h3><span className="sub2">{rows.length} option{rows.length === 1 ? "" : "s"}</span></div>
      <div style={{ display: "flex", gap: 8, padding: "12px 14px" }}>
        <input className="qtyinput" style={{ flex: 1, width: "auto", textAlign: "left" }} value={val} placeholder={placeholder}
          onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
        <button className="btn" disabled={busy || !val.trim()} onClick={add}><Plus size={15} /> Add</button>
      </div>
      <div className="tablewrap" style={{ maxHeight: 420 }}>
        {rows.length === 0 ? <div className="empty">Nothing yet.</div> : (
          <table>
            <tbody>{rows.map((o) => (
              <tr key={o.id}>
                {editId === o.id ? (
                  <td colSpan={2}>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input className="qtyinput" style={{ flex: 1, width: "auto", textAlign: "left" }} autoFocus value={editVal}
                        onChange={(e) => setEditVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveEdit(o); if (e.key === "Escape") setEditId(null); }} />
                      <button className="btn sm" disabled={busy} onClick={() => saveEdit(o)}><Check size={13} /></button>
                      <button className="btn sm sec" onClick={() => setEditId(null)}><X size={13} /></button>
                    </div>
                  </td>
                ) : (
                  <>
                    <td className="strong">{o.value}</td>
                    <td className="act">
                      <button className="btn sm sec" onClick={() => { setEditId(o.id); setEditVal(o.value); }}><Pencil size={13} /></button>{" "}
                      <button className="btn sm danger" onClick={() => del(o)}><Trash2 size={13} /></button>
                    </td>
                  </>
                )}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---- Vendors ---------------------------------------------------------------
function VendorsTab({ vendors, onChanged, flash }: { vendors: Vendor[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState<Vendor | null>(null);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? vendors.filter((v) => (v.name + " " + (v.contact ?? "") + " " + (v.phone ?? "") + " " + (v.email ?? "")).toLowerCase().includes(s)) : vendors;
  }, [vendors, q]);
  async function del(v: Vendor) {
    if (!confirm(`Delete vendor "${v.name}"?`)) return;
    try { await vendorDelete(v.id); flash("Vendor deleted"); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }
  return (
    <>
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search vendors…" /></div>
        <div className="spacer" />
        <button className="btn" onClick={() => setAdd(true)}><Plus size={15} /> Add vendor</button>
      </div>
      <div className="panel">
        <div className="tablewrap">
          <table>
            <thead><tr><th>Vendor</th><th>Contact</th><th>Phone</th><th>Email</th><th className="num">Actions</th></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={5}><div className="empty">No vendors yet.</div></td></tr> :
                rows.map((v) => (
                  <tr key={v.id}>
                    <td className="strong">{v.name}{v.address ? <div className="sub">{v.address}</div> : null}</td>
                    <td className="sub">{v.contact ?? "—"}</td>
                    <td className="sub">{v.phone ?? "—"}</td>
                    <td className="sub">{v.email ?? "—"}</td>
                    <td className="act">
                      <button className="btn sm sec" onClick={() => setEdit(v)}><Pencil size={13} /></button>{" "}
                      <button className="btn sm danger" onClick={() => del(v)}><Trash2 size={13} /></button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      {(add || edit) && <VendorModal vendor={edit} onClose={() => { setAdd(false); setEdit(null); }} onSaved={async (m) => { setAdd(false); setEdit(null); flash(m); await onChanged(); }} />}
    </>
  );
}

function VendorModal({ vendor, onClose, onSaved }: { vendor: Vendor | null; onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({
    name: vendor?.name ?? "", contact: vendor?.contact ?? "", phone: vendor?.phone ?? "",
    email: vendor?.email ?? "", address: vendor?.address ?? "", notes: vendor?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  async function save() {
    setBusy(true);
    try { await vendorUpsert({ id: vendor?.id, ...f, name: f.name.trim() }); onSaved(vendor ? "Vendor updated" : "Vendor added"); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={vendor ? "Edit vendor" : "Add vendor"} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.name.trim()} onClick={save}>{vendor ? "Save" : "Add vendor"}</button></>}>
      <div className="field"><label>Vendor name</label><input autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label>Contact person</label><input value={f.contact} onChange={(e) => set("contact", e.target.value)} /></div>
        <div className="field"><label>Phone</label><input value={f.phone} onChange={(e) => set("phone", e.target.value)} /></div>
      </div>
      <div className="field"><label>Email</label><input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
      <div className="field"><label>Address</label><input value={f.address} onChange={(e) => set("address", e.target.value)} /></div>
      <div className="field"><label>Notes</label><textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></div>
    </Modal>
  );
}

// ===== Direct-to-branch (DTB) — Admin-managed ==============================
function DtbItemsTab({ items, onChanged, flash }: { items: Item[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [add, setAdd] = useState(false);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? items.filter((i) => (i.name + " " + i.sku + " " + (i.company ?? "") + " " + (i.vendor ?? "") + " " + (i.category ?? "")).toLowerCase().includes(s)) : items;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [items, q]);
  return (
    <>
      <div className="hint">Items here are <b>direct-to-branch (DTB)</b> — bought and delivered straight to a branch, not stocked in the warehouse. Add them here and receive them (with a bill) from “Receive DTB”.</div>
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search DTB items…" /></div>
        <div className="spacer" />
        <button className="btn" onClick={() => setAdd(true)}><Plus size={15} /> Add DTB item</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "68vh" }}>
          {rows.length === 0 ? <div className="empty">No DTB items yet. Use “Add DTB item”.</div> : (
            <table>
              <thead><tr><th>SKU</th><th>Item</th><th>Company</th><th>Vendor</th><th>Category</th><th>Packaging</th><th className="num">Unit price</th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id}>
                  <td className="mono sub">{i.sku}</td>
                  <td className="strong">{i.name}</td>
                  <td className="sub">{i.company ?? "—"}</td>
                  <td className="sub">{i.vendor ?? "—"}</td>
                  <td className="sub">{i.category ?? "—"}</td>
                  <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                  <td className="num">{money(i.unit_price)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      {add && <AddDtbItemModal onClose={() => setAdd(false)} onSaved={async (m) => { setAdd(false); flash(m); await onChanged(); }} />}
    </>
  );
}

function AddDtbItemModal({ onClose, onSaved }: { onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({ name: "", company: "", vendor: "", category: "", packaging: "", pack_size: "", unit_price: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  async function save() {
    setBusy(true);
    try {
      await dtbItemAdd({ name: f.name.trim(), company: f.company.trim() || null, vendor: f.vendor.trim() || null, category: f.category.trim() || null,
        packaging: f.packaging.trim() || null, pack_size: f.pack_size.trim() || null, unit_price: Number(f.unit_price) || 0 });
      onSaved(`Added DTB item “${f.name.trim()}”`);
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Add DTB item" onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.name.trim()} onClick={save}><Check size={15} /> Add item</button></>}>
      <div className="sub" style={{ marginBottom: 12 }}>This item is saved as <b>direct-to-branch</b> automatically. Receive it (with a bill) from “Receive DTB”.</div>
      <div className="field"><label>Item name</label><input autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label>Company / brand</label><input value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
        <div className="field"><label>Vendor / supplier</label><input value={f.vendor} onChange={(e) => set("vendor", e.target.value)} /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Category</label><input value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Breakfast" /></div>
        <div className="field"><label>Packaging</label><input value={f.packaging} onChange={(e) => set("packaging", e.target.value)} placeholder="Bag / PCS / KG" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Weight / pack size</label><input value={f.pack_size} onChange={(e) => set("pack_size", e.target.value)} placeholder="5 kg" /></div>
        <div className="field"><label>Unit price</label><input type="number" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value)} /></div>
      </div>
    </Modal>
  );
}

type DtbLine = { item_id: string; name: string; sku: string; company: string | null; qty: string; price: string; mfg: string; exp: string };
function DtbReceiveTab({ branches, items, onChanged, flash }: { branches: Location[]; items: Item[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [vendor, setVendor] = useState("");
  const [branch, setBranch] = useState("");
  const [lines, setLines] = useState<DtbLine[]>([]);
  const [addQ, setAddQ] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [bill, setBill] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);

  const addable = useMemo(() => {
    const s = addQ.trim().toLowerCase();
    const base = s ? items.filter((i) => (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)) : items;
    return base.filter((i) => !lines.some((l) => l.item_id === i.id)).slice(0, 50);
  }, [items, addQ, lines]);
  function addItem(i: Item) {
    setLines((s) => [...s, { item_id: i.id, name: i.name, sku: i.sku, company: i.company, qty: "1", price: String(i.unit_price || ""), mfg: "", exp: "" }]);
    setShowAdd(false); setAddQ("");
  }
  const set = (id: string, k: keyof DtbLine, v: string) => setLines((s) => s.map((l) => l.item_id === id ? { ...l, [k]: v } : l));
  const remove = (id: string) => setLines((s) => s.filter((l) => l.item_id !== id));
  const valid = lines.filter((l) => Number(l.qty) > 0);
  const total = valid.reduce((s, l) => s + Number(l.qty) * (Number(l.price) || 0), 0);

  async function submit() {
    if (!branch) { alert("Pick a branch."); return; }
    if (valid.length === 0) { alert("Add at least one item with a quantity."); return; }
    setBusy(true);
    try {
      let b64: string | null = null, mime: string | null = null, fileName: string | null = null;
      if (bill) { const up = await fileToBill(bill); b64 = up.b64; mime = up.mime; fileName = up.name; }
      const grn = await dtbReceive(vendor.trim() || null, b64, mime, fileName, branch,
        valid.map((l) => ({ item_id: l.item_id, qty: Number(l.qty), unit_price: l.price === "" ? null : Number(l.price), mfg: l.mfg || null, exp: l.exp || null })));
      flash(`Received for ${branch} — ${grn}${b64 ? " (bill attached)" : ""}`);
      setLines([]); setVendor(""); setBill(null);
      await onChanged();
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }

  if (items.length === 0) return <div className="panel"><div className="empty">No DTB items yet — add one in “DTB items” first.</div></div>;
  return (
    <>
      <div className="hint">Receive <b>DTB</b> stock delivered straight to a branch. Pick the branch and vendor, add the items with quantity, price and (where it matters) MFG / EXP, attach the <b>bill</b>, and submit.</div>
      <div className="toolbar">
        <div className="field" style={{ minWidth: 180, margin: 0 }}>
          <label>Branch</label>
          <select value={branch} onChange={(e) => setBranch(e.target.value)}>{branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select>
        </div>
        <div className="field" style={{ minWidth: 200, margin: 0 }}>
          <label>Vendor / supplier</label>
          <input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Who you bought from" />
        </div>
        <div style={{ position: "relative", alignSelf: "end" }}>
          <button className="btn sec" onClick={() => setShowAdd((v) => !v)}><Plus size={14} /> Add item</button>
          {showAdd && (
            <div className="bellpop" style={{ left: 0, width: 340 }}>
              <div style={{ padding: 10 }}><div className="search" style={{ width: "100%" }}><Search size={14} /><input autoFocus value={addQ} onChange={(e) => setAddQ(e.target.value)} placeholder="Find DTB item…" /></div></div>
              <div style={{ maxHeight: 300, overflow: "auto" }}>
                {addable.map((i) => <button key={i.id} className="bellitem" onClick={() => addItem(i)}><div className="t">{i.name}<span>{i.sku}{i.company ? ` · ${i.company}` : ""}</span></div></button>)}
                {addable.length === 0 && <div className="empty">No match.</div>}
              </div>
            </div>
          )}
        </div>
        <div className="spacer" />
        <div className="wh-pill" style={{ alignSelf: "end" }}><span className="d" /> {valid.length} items · {money(total)}</div>
      </div>
      <div className="panel">
        <div className="ph"><h3>Items received</h3><span className="sub2">{lines.length} in list</span></div>
        <div className="tablewrap" style={{ maxHeight: "46vh" }}>
          {lines.length === 0 ? <div className="empty">No items yet. Use “Add item”.</div> : (
            <table>
              <thead><tr><th>Item</th><th className="num" style={{ width: 90 }}>Qty</th><th className="num" style={{ width: 110 }}>Unit price</th><th style={{ width: 140 }}>MFG</th><th style={{ width: 140 }}>EXP</th><th className="num" style={{ width: 90 }}>Amount</th><th></th></tr></thead>
              <tbody>{lines.map((l) => (
                <tr key={l.item_id}>
                  <td className="strong">{l.name}<div className="sub">{[l.sku, l.company].filter(Boolean).join(" · ")}</div></td>
                  <td className="num"><input className="qtyinput" type="number" min="0" value={l.qty} onChange={(e) => set(l.item_id, "qty", e.target.value)} /></td>
                  <td className="num"><input className="qtyinput" style={{ width: 90 }} type="number" min="0" value={l.price} onChange={(e) => set(l.item_id, "price", e.target.value)} /></td>
                  <td><input type="date" value={l.mfg} onChange={(e) => set(l.item_id, "mfg", e.target.value)} style={{ width: 130 }} /></td>
                  <td><input type="date" value={l.exp} onChange={(e) => set(l.item_id, "exp", e.target.value)} style={{ width: 130 }} /></td>
                  <td className="num strong">{money(Number(l.qty) * (Number(l.price) || 0))}</td>
                  <td className="act"><button className="btn sm danger" title="Remove" onClick={() => remove(l.item_id)}><Trash2 size={13} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      <div className="toolbar">
        <label className="btn sec" style={{ cursor: "pointer" }}>
          <Paperclip size={14} /> {bill ? "Change bill" : "Attach bill"}
          <input type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={(e) => setBill(e.target.files?.[0] ?? null)} />
        </label>
        {bill && <span className="sub" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{bill.name} <button onClick={() => setBill(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--mut2)", display: "inline-flex" }}><X size={13} /></button></span>}
        <div className="spacer" />
        <button className="btn" disabled={busy || valid.length === 0} onClick={submit}><PackagePlus size={15} /> {busy ? "Receiving…" : `Receive for ${branch}`}</button>
      </div>
    </>
  );
}

function DtbCostTab() {
  const TZ = "Asia/Karachi";
  const daysAgo = (n: number) => { try { return new Date(Date.now() - n * 86400000).toLocaleDateString("en-CA", { timeZone: TZ }); } catch { return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10); } };
  type Preset = "all" | "7" | "30" | "90" | "custom";
  const [preset, setPreset] = useState<Preset>("30");
  const [from, setFrom] = useState<string>(daysAgo(30));
  const [to, setTo] = useState<string>(localToday(TZ));
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<DtbCostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, DtbCostDetail[]>>({});

  function applyPreset(p: Preset) {
    setPreset(p); setOpen(null);
    const today = localToday(TZ);
    if (p === "all") { setFrom(""); setTo(""); }
    else if (p !== "custom") { setFrom(daysAgo(Number(p))); setTo(today); }
  }
  const load = useCallback(async () => {
    setLoading(true); setOpen(null); setDetails({});
    try { setRows(await fetchDtbCosting(from || null, to || null)); } catch { /* ignore */ } finally { setLoading(false); }
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  async function toggle(id: string) {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    if (!details[id]) { try { const d = await fetchDtbCostingDetail(id, from || null, to || null); setDetails((s) => ({ ...s, [id]: d })); } catch { setDetails((s) => ({ ...s, [id]: [] })); } }
  }
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => (r.name + " " + r.sku + " " + (r.company ?? "")).toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  const grandSpent = shown.reduce((s, r) => s + Number(r.total_spent || 0), 0);
  const rangeLabel = (!from && !to) ? "all time" : `${from || "start"} → ${to || "today"}`;
  const presets: { v: Preset; label: string }[] = [
    { v: "7", label: "Last 7 days" }, { v: "30", label: "Last 30 days" }, { v: "90", label: "Last 90 days" }, { v: "all", label: "All time" }, { v: "custom", label: "Custom" },
  ];
  function exportCsv() {
    const out: (string | number | null)[][] = [["SKU", "Item", "Company", "Times", "Total qty", "Total cost"]];
    shown.forEach((r) => out.push([r.sku, r.name, r.company, r.times, r.total_qty, r.total_spent]));
    csvDownload(`dtb-cost-${from || "all"}_to_${to || "all"}.csv`, out);
  }

  return (
    <>
      <div className="hint">How much of each <b>DTB</b> item was bought (usage) and the <b>cost</b> over a date range. Click a row to see each purchase with branch and price.</div>
      <div className="toolbar">
        <div className="segbtns">{presets.map((p) => <button key={p.v} className={cx("segbtn", preset === p.v && "on")} onClick={() => applyPreset(p.v)}>{p.label}</button>)}</div>
      </div>
      {preset === "custom" && (
        <div className="toolbar">
          <div className="field" style={{ margin: 0 }}><label>From</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field" style={{ margin: 0 }}><label>To</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
      )}
      <div className="toolbar">
        <div className="search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a DTB item…" /></div>
        <div className="spacer" />
        <div className="wh-pill"><span className="d" /> {money(grandSpent)} spent · {rangeLabel}</div>
        <button className="btn sec" onClick={exportCsv}><Download size={14} /> CSV</button>
      </div>
      <div className="panel">
        <div className="ph"><h3>DTB items · usage & cost</h3><span className="sub2">{shown.length}</span></div>
        <div className="tablewrap" style={{ maxHeight: "64vh" }}>
          {loading ? <div className="empty">Loading…</div> : shown.length === 0 ? <div className="empty">No DTB items.</div> : (
            <table>
              <thead><tr><th style={{ width: 30 }}></th><th>Item</th><th className="num">Times bought</th><th className="num">Total qty</th><th className="num">Total cost</th><th>Last purchase</th></tr></thead>
              <tbody>{shown.map((r) => (
                <Fragment key={r.item_id}>
                  <tr onClick={() => toggle(r.item_id)} style={{ cursor: "pointer", background: open === r.item_id ? "var(--line2)" : undefined }}>
                    <td>{open === r.item_id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                    <td className="strong">{r.name}<div className="sub">{r.sku}{r.company ? ` · ${r.company}` : ""}</div></td>
                    <td className="num">{r.times > 0 ? <Badge tone="indigo">{r.times}×</Badge> : <span className="sub">—</span>}</td>
                    <td className="num">{r.times > 0 ? num(r.total_qty) : <span className="sub">—</span>}</td>
                    <td className="num strong">{r.times > 0 ? money(r.total_spent) : <span className="sub">—</span>}</td>
                    <td className="sub">{r.last_ts ? fmtDate(r.last_ts) : "Never"}</td>
                  </tr>
                  {open === r.item_id && (
                    <tr>
                      <td colSpan={6} style={{ padding: 0, background: "var(--bg)" }}>
                        {!details[r.item_id] ? <div className="empty">Loading…</div> : details[r.item_id].length === 0 ? <div className="empty">No purchases in this period.</div> : (
                          <table style={{ margin: 0 }}>
                            <thead><tr><th>Date</th><th>Branch</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th><th>Supplier</th><th>GRN</th></tr></thead>
                            <tbody>{details[r.item_id].map((d, i) => (
                              <tr key={i}>
                                <td className="strong">{fmtDate(d.ts)}</td>
                                <td className="sub">{d.branch ?? "—"}</td>
                                <td className="num">{num(d.qty)}</td>
                                <td className="num">{d.unit_price != null ? money(d.unit_price) : "—"}</td>
                                <td className="num strong">{money(d.total)}</td>
                                <td className="sub">{d.supplier || "—"}</td>
                                <td className="sub">{d.ref || "—"}</td>
                              </tr>
                            ))}</tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

// ===== Branch consumption — branches as rows, items (qty + price) below ====
function BranchConsumptionTab() {
  const TZ = "Asia/Karachi";
  const daysAgo = (n: number) => { try { return new Date(Date.now() - n * 86400000).toLocaleDateString("en-CA", { timeZone: TZ }); } catch { return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10); } };
  type Preset = "all" | "7" | "30" | "90" | "custom";
  const [preset, setPreset] = useState<Preset>("30");
  const [from, setFrom] = useState<string>(daysAgo(30));
  const [to, setTo] = useState<string>(localToday(TZ));
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<BranchConsumptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [items, setItems] = useState<Record<string, BranchSpendRow[]>>({});
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [idetails, setIDetails] = useState<Record<string, BranchSpendDetail[]>>({});

  function applyPreset(p: Preset) {
    setPreset(p); setOpen(null);
    const today = localToday(TZ);
    if (p === "all") { setFrom(""); setTo(""); }
    else if (p !== "custom") { setFrom(daysAgo(Number(p))); setTo(today); }
  }
  const load = useCallback(async () => {
    setLoading(true); setOpen(null); setItems({}); setOpenItem(null); setIDetails({});
    try { setRows(await fetchBranchConsumption(from || null, to || null)); } catch { /* ignore */ } finally { setLoading(false); }
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  async function toggle(branch: string) {
    if (open === branch) { setOpen(null); return; }
    setOpen(branch);
    if (!items[branch]) { try { const d = await fetchBranchSpend(branch, from || null, to || null); setItems((s) => ({ ...s, [branch]: d })); } catch { setItems((s) => ({ ...s, [branch]: [] })); } }
  }
  async function toggleItem(branch: string, itemId: string) {
    const key = `${branch}|${itemId}`;
    if (openItem === key) { setOpenItem(null); return; }
    setOpenItem(key);
    if (!idetails[key]) { try { const d = await fetchBranchSpendDetail(branch, itemId, from || null, to || null); setIDetails((s) => ({ ...s, [key]: d })); } catch { setIDetails((s) => ({ ...s, [key]: [] })); } }
  }
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => (r.branch_name + " " + r.branch).toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  const grandSpent = shown.reduce((s, r) => s + Number(r.total_spent || 0), 0);
  const rangeLabel = (!from && !to) ? "all time" : `${from || "start"} → ${to || "today"}`;
  const presets: { v: Preset; label: string }[] = [
    { v: "7", label: "Last 7 days" }, { v: "30", label: "Last 30 days" }, { v: "90", label: "Last 90 days" }, { v: "all", label: "All time" }, { v: "custom", label: "Custom" },
  ];
  function exportCsv() {
    const out: (string | number | null)[][] = [["Branch", "Item SKU", "Item", "Category", "Qty consumed", "Avg unit price", "Total cost"]];
    shown.forEach((b) => {
      const its = items[b.branch];
      if (its && its.length) its.forEach((i) => out.push([b.branch_name, i.sku, i.name, i.category, i.total_qty, i.total_qty ? i.total_spent / i.total_qty : 0, i.total_spent]));
      else out.push([b.branch_name, "", "(expand to load items)", "", b.total_qty, "", b.total_spent]);
    });
    csvDownload(`branch-consumption-${from || "all"}_to_${to || "all"}.csv`, out);
  }

  return (
    <>
      <div className="hint">What each <b>branch</b> consumed over a date range — stock dispatched to it plus direct-to-branch purchases. Click a branch to see its items, then an item to see its <b>dispatch dates</b> and quantities.</div>
      <div className="toolbar">
        <div className="segbtns">{presets.map((p) => <button key={p.v} className={cx("segbtn", preset === p.v && "on")} onClick={() => applyPreset(p.v)}>{p.label}</button>)}</div>
      </div>
      {preset === "custom" && (
        <div className="toolbar">
          <div className="field" style={{ margin: 0 }}><label>From</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field" style={{ margin: 0 }}><label>To</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        </div>
      )}
      <div className="toolbar">
        <div className="search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a branch…" /></div>
        <div className="spacer" />
        <div className="wh-pill"><span className="d" /> {money(grandSpent)} total · {rangeLabel}</div>
        <button className="btn sec" onClick={exportCsv}><Download size={14} /> CSV</button>
      </div>
      <div className="panel">
        <div className="ph"><h3>Consumption by branch</h3><span className="sub2">{shown.length} branches</span></div>
        <div className="tablewrap" style={{ maxHeight: "66vh" }}>
          {loading ? <div className="empty">Loading…</div> : shown.length === 0 ? <div className="empty">No consumption in this period.</div> : (
            <table>
              <thead><tr><th style={{ width: 30 }}></th><th>Branch</th><th className="num">Items</th><th className="num">Total qty</th><th className="num">Total cost</th><th>Last activity</th></tr></thead>
              <tbody>{shown.map((b) => (
                <Fragment key={b.branch}>
                  <tr onClick={() => toggle(b.branch)} style={{ cursor: "pointer", background: open === b.branch ? "var(--line2)" : undefined }}>
                    <td>{open === b.branch ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                    <td className="strong">{b.branch_name}<div className="sub">{b.branch}</div></td>
                    <td className="num">{num(b.items)}</td>
                    <td className="num">{num(b.total_qty)}</td>
                    <td className="num strong">{money(b.total_spent)}</td>
                    <td className="sub">{b.last_ts ? fmtDate(b.last_ts) : "—"}</td>
                  </tr>
                  {open === b.branch && (
                    <tr>
                      <td colSpan={6} style={{ padding: 0, background: "var(--bg)" }}>
                        {!items[b.branch] ? <div className="empty">Loading…</div> : items[b.branch].length === 0 ? <div className="empty">No items in this period.</div> : (
                          <table style={{ margin: 0 }}>
                            <thead><tr><th>Item</th><th>Category</th><th className="num">Qty consumed</th><th className="num">Avg unit price</th><th className="num">Total cost</th><th>Last</th></tr></thead>
                            <tbody>{items[b.branch].map((i) => {
                              const ikey = `${b.branch}|${i.item_id}`;
                              const iopen = openItem === ikey;
                              return (
                              <Fragment key={i.item_id}>
                                <tr onClick={() => toggleItem(b.branch, i.item_id)} style={{ cursor: "pointer", background: iopen ? "var(--line2)" : undefined }}>
                                  <td className="strong"><span style={{ display: "inline-flex", verticalAlign: "-2px", marginRight: 5, color: "var(--muted)" }}>{iopen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</span>{i.name}<div className="sub">{i.sku}{i.company ? ` · ${i.company}` : ""}{i.vendor ? ` · ${i.vendor}` : ""}</div></td>
                                  <td className="sub">{i.category ?? "—"}</td>
                                  <td className="num">{num(i.total_qty)}</td>
                                  <td className="num">{money(i.total_qty ? i.total_spent / i.total_qty : 0)}</td>
                                  <td className="num strong">{money(i.total_spent)}</td>
                                  <td className="sub">{i.last_ts ? fmtDate(i.last_ts) : "—"}</td>
                                </tr>
                                {iopen && (
                                  <tr>
                                    <td colSpan={6} style={{ padding: 0, background: "var(--bg)" }}>
                                      <div style={{ padding: "9px 12px 3px", fontWeight: 600 }}>{i.name}<span className="sub" style={{ fontWeight: 400, marginLeft: 6 }}>{i.sku} · dispatch history</span></div>
                                      {!idetails[ikey] ? <div className="empty">Loading…</div> : idetails[ikey].length === 0 ? <div className="empty">No movements in this period.</div> : (
                                        <table style={{ margin: 0 }}>
                                          <thead><tr><th>Date</th><th>Source</th><th>Ref</th><th className="num">Qty</th><th className="num">Unit cost</th><th className="num">Value</th></tr></thead>
                                          <tbody>{idetails[ikey].map((e, idx) => (
                                            <tr key={idx}>
                                              <td className="strong">{fmtDate(e.ts)}</td>
                                              <td className="sub">{e.source}</td>
                                              <td className="sub">{e.ref ?? "—"}</td>
                                              <td className="num">{num(e.qty ?? 0)}</td>
                                              <td className="num">{e.unit_cost != null ? money(e.unit_cost) : "—"}</td>
                                              <td className="num strong">{e.value != null ? money(e.value) : "—"}</td>
                                            </tr>
                                          ))}</tbody>
                                        </table>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                              );
                            })}</tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
