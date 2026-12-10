"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Send, ClipboardList, Search } from "lucide-react";
import type { Profile, Location, Item, Requisition } from "@/lib/types";
import { fetchLocations, fetchItems, fetchRequisitions, requisitionCreate, signOut } from "@/lib/api";
import { num, fmtDate, Modal, Badge, Toast } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "order" | "requisitions";
const TITLES: Record<Tab, string> = { order: "Order for a branch", requisitions: "Requisitions" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "indigo" : s === "Collected" ? "green" : "red";

export function FnBApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("order");
  const [locations, setLocations] = useState<Location[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [l, it, r] = await Promise.all([fetchLocations(), fetchItems(), fetchRequisitions()]);
    setLocations(l); setItems(it); setReqs(r);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 15000);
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
      title={TITLES[tab]} topRight={<div className="spacer-top wh-pill"><span className="d" /> FnB · all branches</div>}>
      {tab === "order" && <OrderTab branches={branches} items={items} onChanged={refresh} flash={flash} />}
      {tab === "requisitions" && <ReqList reqs={reqs} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function OrderTab({ branches, items, onChanged, flash }: {
  branches: Location[]; items: Item[]; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [branch, setBranch] = useState("");
  const [q, setQ] = useState("");
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? items.filter((i) => (i.name + " " + (i.category ?? "")).toLowerCase().includes(s)) : items).slice(0, 120);
  }, [items, q]);
  const picked = Object.values(qtys).filter((v) => Number(v) > 0).length;
  async function send() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
    if (!lines.length || !branch) return;
    setBusy(true);
    try {
      const ref = await requisitionCreate(lines, null, branch);
      flash(`Requisition sent for ${branch} — ${ref}`);
      setQtys({});
      await onChanged();
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="hint">Raise a requisition to the warehouse on behalf of any branch. Pick the branch, set quantities, and send.</div>
      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0 }}>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
        </div>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find items…" /></div>
        <div className="spacer" />
        <button className="btn" disabled={busy || !picked} onClick={send}><Send size={15} /> Send requisition{picked ? ` (${picked})` : ""}</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "68vh" }}>
          {rows.length === 0 ? <div className="empty">No items.</div> : (
            <table>
              <thead><tr><th>Item</th><th>Category</th><th>Packaging</th><th className="num">Order qty</th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id}>
                  <td className="strong">{i.name}<div className="sub">{i.sku}</div></td>
                  <td className="sub">{i.category ?? "—"}</td>
                  <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                  <td className="num"><input className="qtyinput" type="number" min="0" value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="0" /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

function ReqList({ reqs }: { reqs: Requisition[] }) {
  if (reqs.length === 0) return <div className="panel"><div className="empty">No requisitions yet.</div></div>;
  return (
    <>
      {reqs.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3>{r.ref}</h3><span className="sub2">{r.branch} · {r.raised_by} · {fmtDate(r.created_at)}</span>
            </div>
            <Badge tone={statusTone(r.status) as "amber"}>{r.status}</Badge>
          </div>
          <div style={{ padding: "12px 18px" }}>
            {r.requisition_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}</span><b>{num(l.qty)}</b></div>)}
            {r.status === "Rejected" && r.reject_reason && <div className="sub" style={{ marginTop: 8 }}>Reason: {r.reject_reason}</div>}
          </div>
        </div>
      ))}
    </>
  );
}
