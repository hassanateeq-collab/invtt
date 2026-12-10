"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Package, ClipboardList, Inbox, Search, Send, Check } from "lucide-react";
import type { Profile, StockRow, Requisition, Dispatch, Item } from "@/lib/types";
import {
  fetchStock, fetchItems, fetchRequisitions, fetchDispatches, issue, branchCount,
  requisitionCreate, requisitionCollect, dispatchReceive, signOut,
} from "@/lib/api";
import { num, fmtDate, Modal, Badge, Toast } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "stock" | "requisitions" | "incoming";
const TITLES: Record<Tab, string> = { stock: "My stock", requisitions: "My requisitions", incoming: "Incoming" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "indigo" : s === "Collected" ? "green" : "red";
const dispTone = (s: string) => s === "In transit" ? "indigo" : s === "Received" ? "green" : "amber";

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
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  const incoming = dispatches.filter((d) => d.status === "In transit").length;
  const openReqs = reqs.filter((r) => r.status === "Pending" || r.status === "Accepted").length;
  const groups: NavGroup[] = [
    { group: branch + " branch", items: [
      { key: "stock", label: "My stock", icon: <Package size={18} /> },
      { key: "requisitions", label: "Requisitions", icon: <ClipboardList size={18} />, count: openReqs },
      { key: "incoming", label: "Incoming", icon: <Inbox size={18} />, count: incoming, warn: true },
    ] },
  ];

  return (
    <Shell brandSub={`${branch} branch`} groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? branch} whoSub={profile.email ?? `${branch} manager`} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<div className="spacer-top wh-pill"><span className="d" /> {branch}</div>}>
      {tab === "stock" && <MyStock stock={stock} items={items} onChanged={refresh} flash={flash} />}
      {tab === "requisitions" && <MyRequisitions reqs={reqs} onChanged={refresh} flash={flash} />}
      {tab === "incoming" && <Incoming dispatches={dispatches} onChanged={refresh} flash={flash} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function MyStock({ stock, items, onChanged, flash }: { stock: StockRow[]; items: Item[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState(""); const [issuing, setIssuing] = useState<StockRow | null>(null); const [counting, setCounting] = useState<StockRow | null>(null); const [request, setRequest] = useState(false);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return (s ? stock.filter((i) => i.name.toLowerCase().includes(s)) : stock).sort((a, b) => a.name.localeCompare(b.name)); }, [stock, q]);
  return (
    <>
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search my stock…" /></div>
        <div className="spacer" /><button className="btn" onClick={() => setRequest(true)}><Send size={15} /> Request stock</button>
      </div>
      <div className="panel">
        <div className="tablewrap">
          {rows.length === 0 ? <div className="empty">No stock yet — raise a requisition to pull from the warehouse.</div> : (
            <table>
              <thead><tr><th>Item</th><th>Packaging</th><th className="num">On hand</th><th>Status</th><th className="num">Actions</th></tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={s.item_id}>
                  <td className="strong">{s.name}<div className="sub">{s.sku}</div></td>
                  <td className="sub">{s.packaging ?? "—"}</td>
                  <td className="num"><span className={"stockcell" + (s.low ? " low" : s.qty === 0 ? " zero" : "")}>{num(s.qty)}</span></td>
                  <td>{s.low ? <Badge tone="red">Low</Badge> : <Badge tone="green">OK</Badge>}</td>
                  <td className="act"><button className="btn sm sec" onClick={() => setIssuing(s)}>Issue</button>{" "}<button className="btn sm sec" onClick={() => setCounting(s)}>Count</button></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      {issuing && <IssueModal row={issuing} onClose={() => setIssuing(null)} onSaved={async (m) => { setIssuing(null); flash(m); await onChanged(); }} />}
      {counting && <CountModal row={counting} onClose={() => setCounting(null)} onSaved={async (m) => { setCounting(null); flash(m); await onChanged(); }} />}
      {request && <RequestBuilder items={items} onClose={() => setRequest(false)} onSaved={async (m) => { setRequest(false); flash(m); await onChanged(); }} />}
    </>
  );
}

function IssueModal({ row, onClose, onSaved }: { row: StockRow; onClose: () => void; onSaved: (m: string) => void }) {
  const [qty, setQty] = useState(""); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { const ref = await issue(row.item_id, Number(qty) || 0, note.trim() || null); onSaved(`Issued — ${ref}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); } }
  return (
    <Modal title={`Issue — ${row.name}`} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !(Number(qty) > 0)} onClick={save}>Record issue</button></>}>
      <div className="sub">On hand {num(row.qty)}. Record what you used.</div>
      <div className="field"><label>Quantity used</label><input autoFocus type="number" min="0" max={row.qty} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
      <div className="field"><label>Note (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
    </Modal>
  );
}

function CountModal({ row, onClose, onSaved }: { row: StockRow; onClose: () => void; onSaved: (m: string) => void }) {
  const [qty, setQty] = useState(String(row.qty)); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { await branchCount(row.item_id, Number(qty) || 0); onSaved("Stock count saved"); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); } }
  return (
    <Modal title={`Count — ${row.name}`} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}>Save count</button></>}>
      <div className="sub">System shows {num(row.qty)}. Enter the real counted quantity.</div>
      <div className="field"><label>Counted quantity</label><input autoFocus type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
    </Modal>
  );
}

function RequestBuilder({ items, onClose, onSaved }: { items: Item[]; onClose: () => void; onSaved: (m: string) => void }) {
  const [q, setQ] = useState(""); const [qtys, setQtys] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => { const s = q.trim().toLowerCase(); return (s ? items.filter((i) => i.name.toLowerCase().includes(s)) : items).slice(0, 80); }, [items, q]);
  async function save() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    if (!lines.length) return; setBusy(true);
    try { const ref = await requisitionCreate(lines, null); onSaved(`Requisition sent — ${ref}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Raise a requisition" onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}>Send requisition</button></>}>
      <div className="sub">Type a quantity next to each item you need from the warehouse.</div>
      <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find items…" /></div>
      <div style={{ maxHeight: 320, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
        {rows.map((i) => (
          <div className="dnrow" key={i.id} style={{ padding: "8px 12px" }}>
            <span>{i.name}<div className="sub">{i.packaging ?? ""} {i.pack_size ?? ""}</div></span>
            <input className="qtyinput" type="number" min="0" value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="qty" />
          </div>
        ))}
      </div>
    </Modal>
  );
}

function MyRequisitions({ reqs, onChanged, flash }: { reqs: Requisition[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [collect, setCollect] = useState<Requisition | null>(null);
  if (reqs.length === 0) return <div className="panel"><div className="empty">No requisitions yet.</div></div>;
  return (
    <>
      {reqs.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph"><div style={{ display: "flex", alignItems: "center", gap: 10 }}><h3>{r.ref}</h3><span className="sub2">{fmtDate(r.created_at)}</span></div><Badge tone={statusTone(r.status) as "amber"}>{r.status}</Badge></div>
          <div style={{ padding: "12px 18px" }}>
            {r.requisition_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}</span><b>{num(l.qty)}</b></div>)}
            {r.status === "Rejected" && r.reject_reason && <div className="sub" style={{ marginTop: 8 }}>Reason: {r.reject_reason}</div>}
            {r.status === "Accepted" && <button className="btn" style={{ marginTop: 12 }} onClick={() => setCollect(r)}><Check size={15} /> Collect</button>}
          </div>
        </div>
      ))}
      {collect && <CollectModal req={collect} onClose={() => setCollect(null)} onSaved={async (m) => { setCollect(null); flash(m); await onChanged(); }} />}
    </>
  );
}

function CollectModal({ req, onClose, onSaved }: { req: Requisition; onClose: () => void; onSaved: (m: string) => void }) {
  const [qtys, setQtys] = useState<Record<string, string>>(Object.fromEntries(req.requisition_lines.map((l) => [l.item_id, String(Math.max(0, l.qty - l.collected))])));
  const [busy, setBusy] = useState(false);
  async function save() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    setBusy(true); try { const dn = await requisitionCollect(req.id, lines); onSaved(`Collected — ${dn}`); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Collect ${req.ref}`} onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy} onClick={save}><Check size={15} /> Confirm collection</button></>}>
      <div className="sub">Enter the quantities you&apos;re collecting. Anything short stays with the warehouse.</div>
      {req.requisition_lines.map((l) => (
        <div className="dnrow" key={l.id}>
          <span>{l.items?.name}<div className="sub">asked {num(l.qty)}</div></span>
          <input className="qtyinput" type="number" min="0" value={qtys[l.item_id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [l.item_id]: e.target.value }))} />
        </div>
      ))}
    </Modal>
  );
}

function Incoming({ dispatches, onChanged, flash }: { dispatches: Dispatch[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const rows = dispatches.filter((d) => d.status !== "Requested");
  async function recv(id: string) { setBusy(true); try { await dispatchReceive(id); flash("Received into stock"); await onChanged(); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); } }
  if (rows.length === 0) return <div className="panel"><div className="empty">Nothing incoming.</div></div>;
  return (
    <>
      {rows.map((d) => (
        <div className="panel" key={d.id}>
          <div className="ph"><h3>{d.dn ?? d.ref}</h3><Badge tone={dispTone(d.status) as "indigo"}>{d.status}</Badge></div>
          <div style={{ padding: "12px 18px" }}>
            {d.dispatch_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}</span><b>{num(l.qty)}</b></div>)}
            {d.status === "In transit" && <button className="btn" style={{ marginTop: 12 }} disabled={busy} onClick={() => recv(d.id)}><Check size={15} /> Receive into stock</button>}
          </div>
        </div>
      ))}
    </>
  );
}
