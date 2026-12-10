"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Boxes, LogOut, Package, ClipboardList, Inbox, Search, Minus, ClipboardCheck, Send,
  Check, RefreshCw, PackageCheck,
} from "lucide-react";
import type { Profile, StockRow, Requisition, Dispatch, Item } from "@/lib/types";
import {
  fetchStock, fetchItems, fetchRequisitions, fetchDispatches, issue, branchCount, requisitionCreate,
  requisitionCollect, dispatchReceive, signOut,
} from "@/lib/api";
import { num, cx, fmtDate, Modal, Pill, inputCls, btnPrimary, btnGhost } from "@/lib/ui";

type Tab = "stock" | "requisitions" | "incoming";

export function BranchApp({ profile }: { profile: Profile }) {
  const branch = profile.branch!;
  const [tab, setTab] = useState<Tab>("stock");
  const [stock, setStock] = useState<StockRow[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [dispatches, setDispatches] = useState<Dispatch[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [s, it, r, d] = await Promise.all([fetchStock(branch), fetchItems(), fetchRequisitions(), fetchDispatches()]);
    setStock(s); setItems(it); setReqs(r); setDispatches(d);
  }, [branch]);
  useEffect(() => { refresh().catch((e) => flash(e.message)); }, [refresh]);

  const incoming = dispatches.filter((d) => d.status === "In transit").length;
  const openReqs = reqs.filter((r) => r.status === "Pending" || r.status === "Accepted").length;
  const tabs: [Tab, string, React.ReactNode, number][] = [
    ["stock", "My stock", <Package size={16} key="p" />, 0],
    ["requisitions", "Requisitions", <ClipboardList size={16} key="c" />, openReqs],
    ["incoming", "Incoming", <Inbox size={16} key="i" />, incoming],
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white"><Boxes size={17} /></div>
            <div><p className="text-sm font-bold text-stone-900">Hamsun Supply</p><p className="text-[11px] text-stone-500">{branch} branch</p></div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => refresh().catch((e) => flash(e.message))} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100"><RefreshCw size={15} /></button>
            <button onClick={() => signOut()} className={btnGhost}><LogOut size={14} /> Sign out</button>
          </div>
        </div>
        <div className="mx-auto flex max-w-4xl gap-1 px-3 pb-2">
          {tabs.map(([t, label, icon, count]) => (
            <button key={t} onClick={() => setTab(t)} className={cx("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
              tab === t ? "bg-teal-700 text-white" : "text-stone-600 hover:bg-stone-100")}>
              {icon} {label}{count > 0 && <span className={cx("rounded-full px-1.5 text-[10px] font-bold", tab === t ? "bg-white/25" : "bg-amber-100 text-amber-700")}>{count}</span>}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-5">
        {tab === "stock" && <MyStock stock={stock} items={items} onChanged={refresh} flash={flash} />}
        {tab === "requisitions" && <MyRequisitions reqs={reqs} onChanged={refresh} flash={flash} />}
        {tab === "incoming" && <Incoming dispatches={dispatches} onChanged={refresh} flash={flash} />}
      </main>
      {toast && <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm text-white shadow-lg">{toast}</div>}
    </div>
  );
}

function MyStock({ stock, items, onChanged, flash }: { stock: StockRow[]; items: Item[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [issuing, setIssuing] = useState<StockRow | null>(null);
  const [counting, setCounting] = useState<StockRow | null>(null);
  const [request, setRequest] = useState(false);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? stock.filter((i) => i.name.toLowerCase().includes(s)) : stock).sort((a, b) => a.name.localeCompare(b.name));
  }, [stock, q]);
  return (
    <div>
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search my stock…" className={inputCls + " pl-9"} />
        </div>
        <button onClick={() => setRequest(true)} className={btnPrimary}><Send size={15} /> Request</button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {rows.length === 0 ? <Empty label="No stock yet — raise a requisition to pull from the warehouse." /> :
          rows.map((s) => (
            <div key={s.item_id} className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-4 py-3 last:border-0">
              <div className="min-w-0">
                <span className="flex items-center gap-1.5 font-medium text-stone-900">{s.name}{s.low && <Pill tone="red">low</Pill>}</span>
                <span className="text-xs text-stone-400">{s.sku} · {s.packaging ?? ""}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="tnum text-lg font-semibold text-stone-900">{num(s.qty)}</span>
                <button onClick={() => setIssuing(s)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50">Issue</button>
                <button onClick={() => setCounting(s)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-300 hover:bg-stone-50">Count</button>
              </div>
            </div>
          ))}
      </div>
      {issuing && <IssueModal row={issuing} onClose={() => setIssuing(null)} onSaved={async (m) => { setIssuing(null); flash(m); await onChanged(); }} />}
      {counting && <CountModal row={counting} onClose={() => setCounting(null)} onSaved={async (m) => { setCounting(null); flash(m); await onChanged(); }} />}
      {request && <RequestBuilder items={items} onClose={() => setRequest(false)} onSaved={async (m) => { setRequest(false); flash(m); await onChanged(); }} />}
    </div>
  );
}

function IssueModal({ row, onClose, onSaved }: { row: StockRow; onClose: () => void; onSaved: (m: string) => void }) {
  const [qty, setQty] = useState(""); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { const ref = await issue(row.item_id, Number(qty) || 0, note.trim() || null); onSaved(`Issued — ${ref}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); } }
  return (
    <Modal title={`Issue — ${row.name}`} onClose={onClose}>
      <p className="mb-2 text-xs text-stone-500">On hand {num(row.qty)}. Record what you used.</p>
      <div className="space-y-2.5">
        <input autoFocus type="number" min="0" max={row.qty} placeholder="Quantity used" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} />
        <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        <button onClick={save} disabled={busy || !(Number(qty) > 0)} className={btnPrimary + " w-full"}><Minus size={15} /> Record issue</button>
      </div>
    </Modal>
  );
}

function CountModal({ row, onClose, onSaved }: { row: StockRow; onClose: () => void; onSaved: (m: string) => void }) {
  const [qty, setQty] = useState(String(row.qty)); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { await branchCount(row.item_id, Number(qty) || 0); onSaved("Stock count saved"); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); } }
  return (
    <Modal title={`Count — ${row.name}`} onClose={onClose}>
      <p className="mb-2 text-xs text-stone-500">System shows {num(row.qty)}. Enter the real counted quantity.</p>
      <div className="space-y-2.5">
        <input autoFocus type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} />
        <button onClick={save} disabled={busy} className={btnPrimary + " w-full"}><ClipboardCheck size={15} /> Save count</button>
      </div>
    </Modal>
  );
}

function RequestBuilder({ items, onClose, onSaved }: { items: Item[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [q, setQ] = useState(""); const [qtys, setQtys] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return (s ? items.filter((i) => i.name.toLowerCase().includes(s)) : items).slice(0, 80); }, [items, q]);
  async function save() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    if (!lines.length) return;
    setBusy(true);
    try { const ref = await requisitionCreate(lines, null); onSaved(`Requisition sent — ${ref}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Raise a requisition" onClose={onClose} wide>
      <p className="mb-2 text-xs text-stone-500">Type a quantity next to each item you need from the warehouse.</p>
      <div className="relative mb-2">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find items…" className={inputCls + " pl-9"} />
      </div>
      <div className="max-h-80 overflow-y-auto rounded-xl border border-stone-200">
        {rows.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-2 border-b border-stone-50 px-3 py-2 text-sm last:border-0">
            <span className="min-w-0"><span className="block truncate text-stone-700">{i.name}</span><span className="text-[11px] text-stone-400">{i.packaging ?? ""} {i.pack_size ?? ""}</span></span>
            <input type="number" min="0" value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="qty" className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-right text-sm" />
          </div>
        ))}
      </div>
      <button onClick={save} disabled={busy} className={btnPrimary + " mt-3 w-full"}>Send requisition</button>
    </Modal>
  );
}

function MyRequisitions({ reqs, onChanged, flash }: { reqs: Requisition[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [collect, setCollect] = useState<Requisition | null>(null);
  if (reqs.length === 0) return <Empty label="No requisitions yet." />;
  return (
    <div className="space-y-2.5">
      {reqs.map((r) => (
        <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2"><span className="rounded-lg bg-stone-100 px-2 py-0.5 text-sm font-bold text-stone-700">{r.ref}</span><span className="text-xs text-stone-400">{fmtDate(r.created_at)}</span></span>
            <StatusPill status={r.status} />
          </div>
          <div className="mt-2 rounded-xl bg-stone-50 px-3 py-2">
            {r.requisition_lines.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-0.5 text-sm"><span className="text-stone-700">{l.items?.name}</span><span className="tnum text-stone-900">{num(l.qty)}</span></div>
            ))}
          </div>
          {r.status === "Rejected" && r.reject_reason && <p className="mt-1.5 text-xs text-stone-500">Reason: {r.reject_reason}</p>}
          {r.status === "Accepted" && <button onClick={() => setCollect(r)} className={btnPrimary + " mt-3"}><PackageCheck size={15} /> Collect</button>}
        </div>
      ))}
      {collect && <CollectModal req={collect} onClose={() => setCollect(null)} onSaved={async (m) => { setCollect(null); flash(m); await onChanged(); }} />}
    </div>
  );
}

function CollectModal({ req, onClose, onSaved }: { req: Requisition; onClose: () => void; onSaved: (m: string) => void }) {
  const [qtys, setQtys] = useState<Record<string, string>>(
    Object.fromEntries(req.requisition_lines.map((l) => [l.item_id, String(Math.max(0, l.qty - l.collected))])));
  const [busy, setBusy] = useState(false);
  async function save() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    setBusy(true);
    try { const dn = await requisitionCollect(req.id, lines); onSaved(`Collected — ${dn}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Collect ${req.ref}`} onClose={onClose}>
      <p className="mb-2 text-xs text-stone-500">Tick the quantities you&apos;re collecting. Anything short stays with the warehouse.</p>
      <div className="space-y-2">
        {req.requisition_lines.map((l) => (
          <div key={l.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-stone-700">{l.items?.name} <span className="text-xs text-stone-400">· asked {num(l.qty)}</span></span>
            <input type="number" min="0" value={qtys[l.item_id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [l.item_id]: e.target.value }))} className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-right text-sm" />
          </div>
        ))}
      </div>
      <button onClick={save} disabled={busy} className={btnPrimary + " mt-3 w-full"}><Check size={15} /> Confirm collection</button>
    </Modal>
  );
}

function Incoming({ dispatches, onChanged, flash }: { dispatches: Dispatch[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const rows = dispatches.filter((d) => d.status !== "Requested");
  async function recv(id: string) { setBusy(true); try { await dispatchReceive(id); flash("Received into stock"); await onChanged(); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); } }
  if (rows.length === 0) return <Empty label="Nothing incoming." />;
  return (
    <div className="space-y-2.5">
      {rows.map((d) => (
        <div key={d.id} className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2"><span className="rounded-lg bg-stone-100 px-2 py-0.5 text-sm font-bold text-stone-700">{d.dn ?? d.ref}</span></span>
            <DispatchPill status={d.status} />
          </div>
          <div className="mt-2 rounded-xl bg-stone-50 px-3 py-2">
            {d.dispatch_lines.map((l) => (<div key={l.id} className="flex items-center justify-between py-0.5 text-sm"><span className="text-stone-700">{l.items?.name}</span><span className="tnum text-stone-900">{num(l.qty)}</span></div>))}
          </div>
          {d.status === "In transit" && <button onClick={() => recv(d.id)} disabled={busy} className={btnPrimary + " mt-3"}><PackageCheck size={15} /> Receive into stock</button>}
        </div>
      ))}
    </div>
  );
}

function Empty({ label }: { label: string }) { return <div className="rounded-2xl border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-400">{label}</div>; }
function StatusPill({ status }: { status: string }) { const t = status === "Pending" ? "amber" : status === "Accepted" ? "blue" : status === "Collected" ? "green" : "red"; return <Pill tone={t as "amber" | "blue" | "green" | "red"}>{status}</Pill>; }
function DispatchPill({ status }: { status: string }) { const t = status === "Requested" ? "amber" : status === "In transit" ? "blue" : "green"; return <Pill tone={t as "amber" | "blue" | "green"}>{status}</Pill>; }
