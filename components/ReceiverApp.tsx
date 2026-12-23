"use client";
import { useEffect, useState, useCallback } from "react";
import { PackageCheck, UserCheck, Check, ClipboardList } from "lucide-react";
import type { Profile, Requisition, Receiver, ReqLine, Notification } from "@/lib/types";
import { fetchRequisitions, fetchReceivers, receiverCheckout, signOut, fetchNotifications, notificationsMarkSeen } from "@/lib/api";
import { num, fmtDate, Modal, Badge, Toast, NotifBell, InstallApp, itemLineMeta } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

export function ReceiverApp({ profile }: { profile: Profile }) {
  const branch = profile.branch ?? "";
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [receivers, setReceivers] = useState<Receiver[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [who, setWho] = useState("");            // the checked-in receiver name
  const [toast, setToast] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<Requisition | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };

  const refresh = useCallback(async () => {
    const [r, rc, n] = await Promise.all([fetchRequisitions(), fetchReceivers(branch), fetchNotifications()]);
    setReqs(r); setReceivers(rc); setNotifs(n);
  }, [branch]);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const toCollect = reqs.filter((r) => r.status === "Ready");
  const groups: NavGroup[] = [
    { group: branch + " receiving", items: [
      { key: "collect", label: "To collect", icon: <PackageCheck size={18} />, count: toCollect.length, warn: true },
    ] },
  ];

  return (
    <Shell brandSub={`${branch} · Receiver`} groups={groups} active="collect" onNav={() => {}}
      whoName={profile.full_name ?? `${branch} Receiver`} whoSub={profile.email ?? "Receiver"} onSignOut={() => signOut()}
      title="Warehouse check-in" topRight={<><div className="spacer-top" /><InstallApp /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} /><div className="wh-pill"><span className="d" /> {branch}</div></>}>
      {/* Check-in: pick who is receiving */}
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3><UserCheck size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />Check in</h3>
          {who && <Badge tone="green">Checked in · {who}</Badge>}</div>
        <div style={{ padding: 16, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span className="sub">Select your name to start:</span>
          <select value={who} onChange={(e) => setWho(e.target.value)}
            style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600, minWidth: 220 }}>
            <option value="">— choose your name —</option>
            {receivers.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
          </select>
          {receivers.length === 0 && <span className="sub" style={{ color: "var(--amber)" }}>No names set for {branch} yet — ask the admin to add them in Settings.</span>}
        </div>
      </div>

      {!who ? (
        <div className="panel"><div className="empty">Check in with your name above to see the orders waiting for collection.</div></div>
      ) : toCollect.length === 0 ? (
        <div className="panel"><div className="empty">No orders ready for collection for {branch} right now. (Approved orders appear here once Admin marks them Ready.)</div></div>
      ) : (
        toCollect.map((r) => (
          <div className="panel" key={r.id}>
            <div className="ph">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h3>{r.ref}</h3><span className="sub2"><ClipboardList size={13} style={{ verticalAlign: "-2px" }} /> {r.raised_by} · {fmtDate(r.created_at)}</span>
              </div>
              <Badge tone="indigo">Ready</Badge>
            </div>
            <div style={{ padding: "12px 18px" }}>
              {r.requisition_lines.map((l) => <div className="dnrow" key={l.id}><span>{l.items?.name}{itemLineMeta(l.items) && <div className="sub">{itemLineMeta(l.items)}</div>}</span><b>{num(l.qty)}</b></div>)}
              {r.note && <div className="hint" style={{ marginTop: 10, borderLeftColor: "var(--indigo, #6366f1)" }}>📝 Note / missing items: {r.note}</div>}
              <button className="btn" style={{ marginTop: 12 }} onClick={() => setCheckout(r)}><PackageCheck size={15} /> Confirm collection</button>
            </div>
          </div>
        ))
      )}

      {checkout && <CheckoutModal req={checkout} who={who} onClose={() => setCheckout(null)}
        onSaved={async (m) => { setCheckout(null); flash(m); await refresh(); }} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function CheckoutModal({ req, who, onClose, onSaved }: { req: Requisition; who: string; onClose: () => void; onSaved: (m: string) => void }) {
  const [rows, setRows] = useState(() => req.requisition_lines.map((l: ReqLine) => ({
    item_id: l.item_id, name: l.items?.name ?? "", asked: l.qty, checked: true, qty: String(l.qty),
  })));
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const toggle = (i: number) => setRows((s) => s.map((r, j) => j === i ? { ...r, checked: !r.checked } : r));
  const setQty = (i: number, v: string) => setRows((s) => s.map((r, j) => j === i ? { ...r, qty: v } : r));
  const any = rows.some((r) => r.checked && Number(r.qty) > 0);
  async function save() {
    const lines = rows.filter((r) => r.checked && Number(r.qty) > 0).map((r) => ({ item_id: r.item_id, qty: Number(r.qty) }));
    if (!lines.length) return;
    setBusy(true);
    try { await receiverCheckout(req.id, who, lines, remarks.trim() || null); onSaved(`Confirmed — ${req.ref} collected by ${who}`); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title={`Confirm collection — ${req.ref}`} onClose={onClose} wide
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button>
        <button className="btn" disabled={busy || !any} onClick={save}><Check size={15} /> Confirm collected</button></>}>
      <div className="sub">Confirming as <b>{who}</b>. Tick the items you collected. This only records that the items were picked up — it does <b>not</b> change any stock (the warehouse stock was already pulled when Admin marked the order Ready).</div>
      <div style={{ border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <div key={r.item_id} className="dnrow" style={{ padding: "9px 12px", opacity: r.checked ? 1 : .5 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", flex: 1 }}>
              <input type="checkbox" checked={r.checked} onChange={() => toggle(i)} style={{ width: 17, height: 17 }} />
              <span>{r.name}<div className="sub">asked {num(r.asked)}</div></span>
            </label>
            <input className="qtyinput" type="number" min="0" value={r.qty} disabled={!r.checked} onChange={(e) => setQty(i, e.target.value)} />
          </div>
        ))}
      </div>
      <div className="field" style={{ marginTop: 12 }}><label>Remarks (optional)</label><input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. 2 pcs short, damaged packing…" /></div>
    </Modal>
  );
}
