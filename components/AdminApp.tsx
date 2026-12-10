"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Boxes, LogOut, LayoutDashboard, Warehouse, ClipboardList, Building2, FileText,
  Search, Plus, PackagePlus, Pencil, SlidersHorizontal, Check, X, Send, Truck, Download, RefreshCw,
  Users, KeyRound, UserPlus,
} from "lucide-react";
import type { Profile, Location, ItemWH, StockRow, Requisition, Dispatch, ReportRow, UserRow } from "@/lib/types";
import {
  fetchLocations, fetchItemsWH, fetchStock, fetchRequisitions, fetchDispatches, fetchReports, fetchUsers,
  itemUpsert, receive, whAdjust, requisitionDecide, dispatchCreate, dispatchSend, signOut,
  userCreate, userUpdate, userSetPassword,
} from "@/lib/api";
import { money, num, cx, fmtDate, Modal, Pill, inputCls, btnPrimary, btnGhost, csvDownload } from "@/lib/ui";

type Tab = "dashboard" | "warehouse" | "requisitions" | "branches" | "dispatches" | "reports" | "users";

export function AdminApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("warehouse");
  const [locations, setLocations] = useState<Location[]>([]);
  const [items, setItems] = useState<ItemWH[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [l, i, s, r, d, rp, u] = await Promise.all([
      fetchLocations(), fetchItemsWH(), fetchStock(), fetchRequisitions(), fetchDispatches(), fetchReports(), fetchUsers(),
    ]);
    setLocations(l); setItems(i); setStock(s); setReqs(r); setDispatches(d); setReports(rp); setUsers(u);
  }, []);
  useEffect(() => { refresh().catch((e) => flash(e.message)); }, [refresh]);

  const tabs: [Tab, string, React.ReactNode][] = [
    ["dashboard", "Dashboard", <LayoutDashboard size={16} key="d" />],
    ["warehouse", "Warehouse", <Warehouse size={16} key="w" />],
    ["requisitions", "Requisitions", <ClipboardList size={16} key="r" />],
    ["branches", "Branch stock", <Building2 size={16} key="b" />],
    ["dispatches", "Dispatches", <Truck size={16} key="t" />],
    ["reports", "Reports", <FileText size={16} key="f" />],
    ["users", "Users", <Users size={16} key="u" />],
  ];
  const pendingReqs = reqs.filter((r) => r.status === "Pending").length;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white"><Boxes size={17} /></div>
            <div>
              <p className="text-sm font-bold text-stone-900">Hamsun Supply</p>
              <p className="text-[11px] text-stone-500">Admin · Main Warehouse</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => refresh().catch((e) => flash(e.message))} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100" title="Refresh"><RefreshCw size={15} /></button>
            <button onClick={() => signOut()} className={btnGhost}><LogOut size={14} /> Sign out</button>
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 no-scrollbar">
          {tabs.map(([t, label, icon]) => (
            <button key={t} onClick={() => setTab(t)}
              className={cx("inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
                tab === t ? "bg-teal-700 text-white" : "text-stone-600 hover:bg-stone-100")}>
              {icon} {label}
              {t === "requisitions" && pendingReqs > 0 && (
                <span className={cx("rounded-full px-1.5 text-[10px] font-bold", tab === t ? "bg-white/25" : "bg-amber-100 text-amber-700")}>{pendingReqs}</span>
              )}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        {tab === "dashboard" && <Dashboard items={items} reqs={reqs} dispatches={dispatches} />}
        {tab === "warehouse" && <WarehouseTab items={items} onChanged={refresh} flash={flash} />}
        {tab === "requisitions" && <RequisitionsTab reqs={reqs} onChanged={refresh} flash={flash} />}
        {tab === "branches" && <BranchStockTab stock={stock} locations={locations} items={items} onChanged={refresh} flash={flash} />}
        {tab === "dispatches" && <DispatchesTab dispatches={dispatches} onChanged={refresh} flash={flash} />}
        {tab === "reports" && <ReportsTab reports={reports} />}
        {tab === "users" && <UsersTab users={users} locations={locations} onChanged={refresh} flash={flash} />}
      </main>

      {toast && <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm text-white shadow-lg">{toast}</div>}
    </div>
  );
}

// ---- Dashboard -------------------------------------------------------------
function Dashboard({ items, reqs, dispatches }: { items: ItemWH[]; reqs: Requisition[]; dispatches: Dispatch[] }) {
  const whValue = items.reduce((s, i) => s + i.wh_value, 0);
  const toOrder = items.filter((i) => i.low).length;
  const pending = reqs.filter((r) => r.status === "Pending").length;
  const inTransit = dispatches.filter((d) => d.status === "In transit").length;
  const tiles = [
    ["Warehouse stock value", money(whValue)],
    ["Items to order", String(toOrder)],
    ["Pending requisitions", String(pending)],
    ["Dispatches in transit", String(inTransit)],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map(([label, v]) => (
        <div key={label} className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{v}</p>
        </div>
      ))}
    </div>
  );
}

// ---- Warehouse -------------------------------------------------------------
function WarehouseTab({ items, onChanged, flash }: { items: ItemWH[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<ItemWH | null>(null);
  const [addNew, setAddNew] = useState(false);
  const [rec, setRec] = useState<ItemWH | null>(null);
  const [adj, setAdj] = useState<ItemWH | null>(null);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((i) => (i.name + " " + i.sku + " " + (i.company ?? "")).toLowerCase().includes(s)) : items;
  }, [items, q]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" className={inputCls + " pl-9"} />
        </div>
        <button onClick={() => setAddNew(true)} className={btnPrimary}><Plus size={15} /> Add item</button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="hidden grid-cols-12 gap-2 border-b border-stone-100 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wide text-stone-400 md:grid">
          <div className="col-span-4">Item</div>
          <div className="col-span-2 text-right">Unit price</div>
          <div className="col-span-1 text-right">In WH</div>
          <div className="col-span-2 text-right">Value</div>
          <div className="col-span-3 text-right">Actions</div>
        </div>
        <div className="max-h-[66vh] overflow-y-auto">
          {rows.length === 0 ? <p className="px-4 py-10 text-center text-sm text-stone-400">No items.</p> :
            rows.map((i) => (
              <div key={i.id} className="grid grid-cols-1 gap-2 border-b border-stone-100 px-4 py-3 last:border-0 md:grid-cols-12 md:items-center">
                <div className="md:col-span-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-stone-900">{i.name}</span>
                    {i.company && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-500">{i.company}</span>}
                    {i.low && <Pill tone="red">low</Pill>}
                  </div>
                  <p className="mt-0.5 text-xs text-stone-400">{i.sku} · {i.packaging ?? "—"} {i.pack_size ? `· ${i.pack_size}` : ""} · buffer {i.wh_buffer || "—"}</p>
                </div>
                <div className="tnum md:col-span-2 md:text-right text-sm text-stone-700">{money(i.unit_price)}</div>
                <div className="tnum md:col-span-1 md:text-right text-sm font-semibold text-stone-900">{num(i.wh_qty)}</div>
                <div className="tnum md:col-span-2 md:text-right text-sm text-stone-700">{money(i.wh_value)}</div>
                <div className="flex flex-wrap gap-1.5 md:col-span-3 md:justify-end">
                  <button onClick={() => setRec(i)} className="rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">Receive</button>
                  <button onClick={() => setAdj(i)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50">Adjust</button>
                  <button onClick={() => setEdit(i)} className="inline-flex items-center rounded-lg px-2 py-1.5 text-stone-400 ring-1 ring-stone-300 hover:bg-stone-50"><Pencil size={13} /></button>
                </div>
              </div>
            ))}
        </div>
      </div>

      {(addNew || edit) && <ItemModal item={edit} onClose={() => { setAddNew(false); setEdit(null); }} onSaved={async (m) => { setAddNew(false); setEdit(null); flash(m); await onChanged(); }} />}
      {rec && <ReceiveModal item={rec} onClose={() => setRec(null)} onSaved={async (m) => { setRec(null); flash(m); await onChanged(); }} />}
      {adj && <AdjustModal item={adj} onClose={() => setAdj(null)} onSaved={async (m) => { setAdj(null); flash(m); await onChanged(); }} />}
    </div>
  );
}

function ItemModal({ item, onClose, onSaved }: { item: ItemWH | null; onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({
    name: item?.name ?? "", company: item?.company ?? "", category: item?.category ?? "",
    packaging: item?.packaging ?? "", pack_size: item?.pack_size ?? "",
    unit_price: String(item?.unit_price ?? ""), branch_reorder: String(item?.branch_reorder ?? ""), wh_buffer: String(item?.wh_buffer ?? ""),
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  async function save() {
    setBusy(true);
    try {
      await itemUpsert({
        id: item?.id, name: f.name.trim(), company: f.company.trim() || null, category: f.category.trim() || null,
        packaging: f.packaging.trim() || null, pack_size: f.pack_size.trim() || null,
        unit_price: Number(f.unit_price) || 0, branch_reorder: Number(f.branch_reorder) || 0, wh_buffer: Number(f.wh_buffer) || 0,
      });
      onSaved(item ? "Item updated" : "Item added");
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={item ? `Edit ${item.sku}` : "Add item"} onClose={onClose}>
      <div className="space-y-2.5">
        <input placeholder="Item name" value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls} />
        <div className="flex gap-2">
          <input placeholder="Company / brand" value={f.company} onChange={(e) => set("company", e.target.value)} className={inputCls} />
          <input placeholder="Category" value={f.category} onChange={(e) => set("category", e.target.value)} className={inputCls} />
        </div>
        <div className="flex gap-2">
          <input placeholder="Packaging (BOX/PCS/KG)" value={f.packaging} onChange={(e) => set("packaging", e.target.value)} className={inputCls} />
          <input placeholder="Pack size (1 KG)" value={f.pack_size} onChange={(e) => set("pack_size", e.target.value)} className={inputCls} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-xs text-stone-500">Unit price<input type="number" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value)} className={inputCls} /></label>
          <label className="text-xs text-stone-500">Branch reorder<input type="number" value={f.branch_reorder} onChange={(e) => set("branch_reorder", e.target.value)} className={inputCls} /></label>
          <label className="text-xs text-stone-500">WH buffer<input type="number" value={f.wh_buffer} onChange={(e) => set("wh_buffer", e.target.value)} className={inputCls} /></label>
        </div>
        <button onClick={save} disabled={busy || !f.name.trim()} className={btnPrimary + " w-full"}><PackagePlus size={15} /> {item ? "Save changes" : "Add item"}</button>
      </div>
    </Modal>
  );
}

function ReceiveModal({ item, onClose, onSaved }: { item: ItemWH; onClose: () => void; onSaved: (m: string) => void }) {
  const [qty, setQty] = useState(""); const [price, setPrice] = useState(String(item.unit_price || ""));
  const [supplier, setSupplier] = useState(""); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const ref = await receive(item.id, Number(qty) || 0, price === "" ? null : Number(price), supplier.trim() || null);
      onSaved(`Received into WH — ${ref}`);
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Receive — ${item.name}`} onClose={onClose}>
      <p className="mb-2 text-xs text-stone-500">{item.sku} · current {num(item.wh_qty)} in WH · last price {money(item.unit_price)}</p>
      <div className="space-y-2.5">
        <label className="block text-xs text-stone-500">Quantity received<input autoFocus type="number" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} /></label>
        <label className="block text-xs text-stone-500">Invoice price (per pack)<input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} /></label>
        <label className="block text-xs text-stone-500">Supplier (optional)<input value={supplier} onChange={(e) => setSupplier(e.target.value)} className={inputCls} /></label>
        {Number(price) !== item.unit_price && price !== "" && <p className="text-[11px] text-amber-600">Price change — rate updates to {money(Number(price))} and logs to Reports.</p>}
        <button onClick={save} disabled={busy || !(Number(qty) > 0)} className={btnPrimary + " w-full"}>Receive into warehouse</button>
      </div>
    </Modal>
  );
}

function AdjustModal({ item, onClose, onSaved }: { item: ItemWH; onClose: () => void; onSaved: (m: string) => void }) {
  const [delta, setDelta] = useState(""); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { const ref = await whAdjust(item.id, Number(delta) || 0, note.trim() || null); onSaved(`Adjusted — ${ref}`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Adjust WH — ${item.name}`} onClose={onClose}>
      <p className="mb-2 text-xs text-stone-500">Current {num(item.wh_qty)}. Enter a +/- correction (e.g. -2 for breakage).</p>
      <div className="space-y-2.5">
        <input type="number" placeholder="+/- quantity" value={delta} onChange={(e) => setDelta(e.target.value)} className={inputCls} />
        <input placeholder="Reason (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        <button onClick={save} disabled={busy || !delta || Number(delta) === 0} className={btnPrimary + " w-full"}><SlidersHorizontal size={15} /> Save adjustment</button>
      </div>
    </Modal>
  );
}

// ---- Requisitions ----------------------------------------------------------
function RequisitionsTab({ reqs, onChanged, flash }: { reqs: Requisition[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  async function act(id: string, action: "accept" | "reject", r?: string) {
    setBusy(true);
    try { await requisitionDecide(id, action, r ?? null); flash(action === "accept" ? "Requisition accepted" : "Requisition rejected"); setRejecting(null); setReason(""); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  if (reqs.length === 0) return <Empty label="No requisitions yet." />;
  return (
    <div className="space-y-2.5">
      {reqs.map((r) => (
        <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-stone-100 px-2 py-0.5 text-sm font-bold text-stone-700">{r.ref}</span>
              <span className="text-sm font-medium text-stone-800">{r.branch}</span>
              <span className="text-xs text-stone-400">{r.raised_by} · {fmtDate(r.created_at)}</span>
            </div>
            <StatusPill status={r.status} />
          </div>
          <div className="mt-2 rounded-xl bg-stone-50 px-3 py-2">
            {r.requisition_lines.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-0.5 text-sm">
                <span className="text-stone-700">{l.items?.name ?? "item"}</span>
                <span className="tnum text-stone-900">{num(l.qty)}{l.collected > 0 && l.collected < l.qty ? ` · got ${num(l.collected)}` : ""}</span>
              </div>
            ))}
          </div>
          {r.status === "Rejected" && r.reject_reason && <p className="mt-1.5 text-xs text-stone-500">Reason: {r.reject_reason}</p>}
          {r.status === "Pending" && (
            rejecting === r.id ? (
              <div className="mt-3 flex items-center gap-2">
                <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" className={inputCls} />
                <button onClick={() => act(r.id, "reject", reason.trim())} disabled={busy || !reason.trim()} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">Confirm</button>
                <button onClick={() => setRejecting(null)} className={btnGhost}>Cancel</button>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <button onClick={() => act(r.id, "accept")} disabled={busy} className={btnPrimary + " flex-1"}><Check size={15} /> Accept</button>
                <button onClick={() => { setRejecting(r.id); setReason(""); }} disabled={busy} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-red-600 ring-1 ring-red-200 hover:bg-red-50"><X size={15} /> Reject</button>
              </div>
            )
          )}
        </div>
      ))}
    </div>
  );
}

// ---- Branch stock + new dispatch ------------------------------------------
function BranchStockTab({ stock, locations, items, onChanged, flash }: {
  stock: StockRow[]; locations: Location[]; items: ItemWH[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const branches = locations.filter((l) => !l.is_warehouse);
  const [branch, setBranch] = useState(branches[0]?.code ?? "");
  const [newDisp, setNewDisp] = useState(false);
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const rows = stock.filter((s) => s.location === branch).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={branch} onChange={(e) => setBranch(e.target.value)} className={inputCls + " max-w-xs"}>
          {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
        <button onClick={() => setNewDisp(true)} className={btnPrimary}><Send size={15} /> New dispatch</button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {rows.length === 0 ? <Empty label="No stock recorded for this branch yet." /> :
          rows.map((s) => (
            <div key={s.item_id} className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5 last:border-0 text-sm">
              <span className="flex items-center gap-2 text-stone-700">{s.name}{s.low && <Pill tone="red">low</Pill>}</span>
              <span className="tnum font-semibold text-stone-900">{num(s.qty)} <span className="text-xs font-normal text-stone-400">{s.packaging ?? ""}</span></span>
            </div>
          ))}
      </div>
      {newDisp && <DispatchBuilder branch={branch} branches={branches} items={items} onClose={() => setNewDisp(false)} onSaved={async (m) => { setNewDisp(false); flash(m); await onChanged(); }} />}
    </div>
  );
}

function DispatchBuilder({ branch, branches, items, onClose, onSaved }: {
  branch: string; branches: Location[]; items: ItemWH[]; onClose: () => void; onSaved: (m: string) => void;
}) {
  const [to, setTo] = useState(branch);
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i) => i.wh_qty > 0 && (s ? i.name.toLowerCase().includes(s) : true)).slice(0, 60);
  }, [items, q]);
  async function save() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    if (!lines.length) return;
    setBusy(true);
    try { const ref = await dispatchCreate(to, lines, null); onSaved(`Dispatch created — ${ref} (send it from Dispatches)`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="New dispatch" onClose={onClose} wide>
      <label className="block text-xs text-stone-500">To branch
        <select value={to} onChange={(e) => setTo(e.target.value)} className={inputCls}>
          {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
      </label>
      <div className="relative my-2">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find warehouse items…" className={inputCls + " pl-9"} />
      </div>
      <div className="max-h-72 overflow-y-auto rounded-xl border border-stone-200">
        {rows.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-2 border-b border-stone-50 px-3 py-2 text-sm last:border-0">
            <span className="min-w-0"><span className="block truncate text-stone-700">{i.name}</span><span className="text-[11px] text-stone-400">{num(i.wh_qty)} in WH</span></span>
            <input type="number" min="0" max={i.wh_qty} value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="qty" className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-right text-sm" />
          </div>
        ))}
      </div>
      <button onClick={save} disabled={busy} className={btnPrimary + " mt-3 w-full"}>Create dispatch</button>
    </Modal>
  );
}

// ---- Dispatches ------------------------------------------------------------
function DispatchesTab({ dispatches, onChanged, flash }: { dispatches: Dispatch[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  async function send(id: string) {
    setBusy(true);
    try { const dn = await dispatchSend(id, null); flash(`Dispatched — ${dn}`); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  if (dispatches.length === 0) return <Empty label="No dispatches yet." />;
  return (
    <div className="space-y-2.5">
      {dispatches.map((d) => (
        <div key={d.id} className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-stone-100 px-2 py-0.5 text-sm font-bold text-stone-700">{d.ref}</span>
              <span className="text-sm font-medium text-stone-800">→ {d.to_branch}</span>
              {d.dn && <span className="text-xs text-stone-400">{d.dn}</span>}
            </div>
            <DispatchPill status={d.status} />
          </div>
          <div className="mt-2 rounded-xl bg-stone-50 px-3 py-2">
            {d.dispatch_lines.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-0.5 text-sm"><span className="text-stone-700">{l.items?.name}</span><span className="tnum text-stone-900">{num(l.qty)}</span></div>
            ))}
          </div>
          {d.status === "Requested" && <button onClick={() => send(d.id)} disabled={busy} className={btnPrimary + " mt-3"}><Truck size={15} /> Dispatch (stock leaves WH)</button>}
        </div>
      ))}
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
  if (reports.length === 0) return <Empty label="No receipts or price changes yet." />;
  return (
    <div>
      <div className="mb-3 flex justify-end"><button onClick={exportCsv} className={btnGhost}><Download size={14} /> Export CSV</button></div>
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {reports.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-2.5 last:border-0 text-sm">
            <div className="min-w-0">
              <span className="font-medium text-stone-800">{r.items?.name}</span>
              <span className="ml-2 text-xs text-stone-400">{fmtDate(r.ts)} · {r.ref ?? ""} {r.supplier ? `· ${r.supplier}` : ""}</span>
            </div>
            <div className="flex items-center gap-2">
              {r.type === "Receipt" ? (
                <><Pill tone="green">Receipt</Pill><span className="tnum text-stone-700">{num(r.qty)} × {money(r.unit_price)} = {money(r.total)}</span></>
              ) : (
                <><Pill tone="amber">Price</Pill><span className="tnum text-stone-700">{money(r.prev_price)} → {money(r.unit_price)}</span></>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- Users -----------------------------------------------------------------
function UsersTab({ users, locations, onChanged, flash }: {
  users: UserRow[]; locations: Location[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const branches = locations.filter((l) => !l.is_warehouse);
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState<UserRow | null>(null);
  const [pwFor, setPwFor] = useState<UserRow | null>(null);
  const branchName = (c: string | null) => c ?? "—";
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-stone-500">{users.length} user{users.length === 1 ? "" : "s"}</p>
        <button onClick={() => setAdd(true)} className={btnPrimary}><UserPlus size={15} /> Add user</button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3 last:border-0">
            <div className="min-w-0">
              <span className="font-medium text-stone-900">{u.full_name ?? u.email}</span>
              <span className="ml-2 text-xs text-stone-400">{u.email}</span>
            </div>
            <div className="flex items-center gap-2">
              {u.role === "admin" ? <Pill tone="blue">Admin</Pill> : <Pill tone="stone">Branch · {branchName(u.branch)}</Pill>}
              <button onClick={() => setEdit(u)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50"><Pencil size={13} /></button>
              <button onClick={() => setPwFor(u)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50"><KeyRound size={13} /> Password</button>
            </div>
          </div>
        ))}
      </div>
      {add && <UserModal branches={branches} onClose={() => setAdd(false)} onSaved={async (m) => { setAdd(false); flash(m); await onChanged(); }} />}
      {edit && <UserModal user={edit} branches={branches} onClose={() => setEdit(null)} onSaved={async (m) => { setEdit(null); flash(m); await onChanged(); }} />}
      {pwFor && <PasswordModal user={pwFor} onClose={() => setPwFor(null)} onSaved={async (m) => { setPwFor(null); flash(m); await onChanged(); }} />}
    </div>
  );
}

function UserModal({ user, branches, onClose, onSaved }: {
  user?: UserRow; branches: Location[]; onClose: () => void; onSaved: (m: string) => void;
}) {
  const [f, setF] = useState({
    full_name: user?.full_name ?? "", email: user?.email ?? "", password: "",
    role: user?.role ?? "branch", branch: user?.branch ?? branches[0]?.code ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  async function save() {
    setBusy(true);
    try {
      if (user) {
        await userUpdate(user.id, { full_name: f.full_name.trim(), role: f.role, branch: f.role === "branch" ? f.branch : null });
        onSaved("User updated");
      } else {
        await userCreate({ email: f.email.trim(), password: f.password, full_name: f.full_name.trim(), role: f.role, branch: f.role === "branch" ? f.branch : null });
        onSaved("User created");
      }
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={user ? "Edit user" : "Add user"} onClose={onClose}>
      <div className="space-y-2.5">
        <input placeholder="Full name" value={f.full_name} onChange={(e) => set("full_name", e.target.value)} className={inputCls} />
        {!user && <>
          <input type="email" placeholder="Email" value={f.email} onChange={(e) => set("email", e.target.value)} className={inputCls} />
          <input type="text" placeholder="Password (min 6)" value={f.password} onChange={(e) => set("password", e.target.value)} className={inputCls} />
        </>}
        {user && <p className="text-xs text-stone-400">{f.email}</p>}
        <div className="flex gap-2">
          <select value={f.role} onChange={(e) => set("role", e.target.value)} className={inputCls}>
            <option value="branch">Branch manager</option>
            <option value="admin">Admin</option>
          </select>
          {f.role === "branch" && (
            <select value={f.branch} onChange={(e) => set("branch", e.target.value)} className={inputCls}>
              {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
          )}
        </div>
        <button onClick={save} disabled={busy || (!user && (!f.email.trim() || f.password.length < 6)) || (f.role === "branch" && !f.branch)} className={btnPrimary + " w-full"}>
          {user ? "Save changes" : "Create user"}
        </button>
      </div>
    </Modal>
  );
}

function PasswordModal({ user, onClose, onSaved }: { user: UserRow; onClose: () => void; onSaved: (m: string) => void }) {
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await userSetPassword(user.id, pw); onSaved("Password updated"); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Reset password — ${user.full_name ?? user.email}`} onClose={onClose}>
      <div className="space-y-2.5">
        <input type="text" placeholder="New password (min 6)" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} />
        <button onClick={save} disabled={busy || pw.length < 6} className={btnPrimary + " w-full"}><KeyRound size={15} /> Set password</button>
      </div>
    </Modal>
  );
}

// ---- small shared ----------------------------------------------------------
function Empty({ label }: { label: string }) {
  return <div className="rounded-2xl border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-400">{label}</div>;
}
function StatusPill({ status }: { status: string }) {
  const t = status === "Pending" ? "amber" : status === "Accepted" ? "blue" : status === "Collected" ? "green" : "red";
  return <Pill tone={t as "amber" | "blue" | "green" | "red"}>{status}</Pill>;
}
function DispatchPill({ status }: { status: string }) {
  const t = status === "Requested" ? "amber" : status === "In transit" ? "blue" : "green";
  return <Pill tone={t as "amber" | "blue" | "green"}>{status}</Pill>;
}
