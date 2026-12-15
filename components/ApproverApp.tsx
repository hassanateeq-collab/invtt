"use client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { ClipboardList, CheckCircle2, Check, X, ClipboardCheck, Coins } from "lucide-react";
import type { Profile, Requisition, Notification, BranchInventory } from "@/lib/types";
import { fetchRequisitions, fetchNotifications, requisitionDecide, notificationsMarkSeen, signOut, fetchBranchInventory, fetchReqUnread } from "@/lib/api";
import { num, fmtDate, Badge, Toast, ReqTimeline, NotifBell, InstallApp, itemLineMeta, ChatButton, ReqChat } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";
import { CostingTab } from "@/components/AdminApp";

type Tab = "pending" | "history" | "inventory" | "costing";
const TITLES: Record<Tab, string> = { pending: "Approvals", history: "Requisition history", inventory: "Branch inventory", costing: "Costing · per-item spend" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "amber" : s === "Ready" ? "indigo" : s === "Collected" ? "green" : "red";

export function ApproverApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("pending");
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [inv, setInv] = useState<BranchInventory[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [chat, setChat] = useState<{ id: string; ref: string; canPost: boolean; lockedReason?: string } | null>(null);
  const openChat = (r: Requisition) => setChat({ id: r.id, ref: r.ref, canPost: r.status === "Pending", lockedReason: "This requisition is closed — messaging is read-only." });
  const [toast, setToast] = useState<string | null>(null);
  const lastUnseen = useRef<number>(0);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };

  const refresh = useCallback(async () => {
    const [r, n, bi, u] = await Promise.all([fetchRequisitions(), fetchNotifications(), fetchBranchInventory(), fetchReqUnread().catch(() => ({}))]);
    setReqs(r); setNotifs(n); setInv(bi); setUnread(u);
    const unseen = n.filter((x) => !x.seen).length;
    if (unseen > lastUnseen.current && lastUnseen.current !== 0) {
      const latest = n.find((x) => !x.seen);
      if (latest) flash(`🔔 ${latest.title}`);
    }
    lastUnseen.current = unseen;
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 20000);
    return () => clearInterval(t);
  }, [refresh]);

  const pending = reqs.filter((r) => r.status === "Pending");
  const groups: NavGroup[] = [
    { group: "Approvals", items: [
      { key: "pending", label: "Pending approvals", icon: <ClipboardList size={18} />, count: pending.length, warn: true },
      { key: "inventory", label: "Branch inventory", icon: <ClipboardCheck size={18} /> },
      { key: "history", label: "History", icon: <CheckCircle2 size={18} /> },
      { key: "costing", label: "Costing", icon: <Coins size={18} /> },
    ] },
  ];

  const bell = (
    <div className="spacer-top" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <InstallApp />
      <NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }}
        onItemClick={() => setTab("pending")} />
    </div>
  );

  return (
    <Shell brandSub="Approver" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Approver"} whoSub={profile.email ?? "Admin · Approver"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={bell}>
      {tab === "pending" && <Inbox reqs={pending} unread={unread} onChat={openChat} onChanged={refresh} flash={flash} />}
      {tab === "inventory" && <InventoryView inv={inv} />}
      {tab === "history" && <History reqs={reqs.filter((r) => r.status !== "Pending")} unread={unread} onChat={openChat} />}
      {tab === "costing" && <CostingTab />}
      {chat && <ReqChat reqId={chat.id} reqRef={chat.ref} role={profile.role} canPost={chat.canPost} lockedReason={chat.lockedReason} onClose={() => { setChat(null); refresh(); }} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function Inbox({ reqs, unread, onChat, onChanged, flash }: { reqs: Requisition[]; unread: Record<string, number>; onChat: (r: Requisition) => void; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);
  async function act(id: string, action: "accept" | "reject", r?: string) {
    setBusy(true);
    try { await requisitionDecide(id, action, r ?? null); flash(action === "accept" ? "Requisition approved" : "Requisition rejected"); setRejecting(null); setReason(""); await onChanged(); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  if (reqs.length === 0) return <div className="panel"><div className="empty">Nothing waiting for approval. 🎉</div></div>;
  return (
    <>
      {reqs.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3>{r.ref}</h3><span className="sub2">{r.branch} · {r.raised_by} · {fmtDate(r.created_at)}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><ChatButton n={unread[r.id] || 0} onClick={() => onChat(r)} /><Badge tone="amber">Pending</Badge></div>
          </div>
          <div style={{ padding: "12px 18px" }}>
            {r.requisition_lines.map((l) => (
              <div className="dnrow" key={l.id}><span>{l.items?.name}{itemLineMeta(l.items) && <div className="sub">{itemLineMeta(l.items)}</div>}</span><b>{num(l.qty)}</b></div>
            ))}
            {r.note && <div className="hint" style={{ marginTop: 10, borderLeftColor: "var(--indigo, #6366f1)" }}>📝 Note / missing items: {r.note}</div>}
            {rejecting === r.id ? (
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <input className="qtyinput" style={{ flex: 1, width: "auto", textAlign: "left" }} autoFocus placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <button className="btn danger" disabled={busy || !reason.trim()} onClick={() => act(r.id, "reject", reason.trim())}>Confirm reject</button>
                <button className="btn sec" onClick={() => setRejecting(null)}>Cancel</button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <button className="btn" disabled={busy} onClick={() => act(r.id, "accept")}><Check size={15} /> Approve</button>
                <button className="btn danger" disabled={busy} onClick={() => { setRejecting(r.id); setReason(""); }}><X size={15} /> Reject</button>
              </div>
            )}
          </div>
        </div>
      ))}
    </>
  );
}

function InventoryView({ inv }: { inv: BranchInventory[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (inv.length === 0) return <div className="panel"><div className="empty">No branch inventories submitted yet.</div></div>;
  return (
    <>
      {inv.map((r) => (
        <div className="panel" key={r.id}>
          <div className="ph">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h3>{r.branch}</h3><span className="sub2">{r.for_date} · {r.submitted_by ?? ""} · {fmtDate(r.submitted_at)}</span>
            </div>
            <button className="btn sm sec" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Hide" : `${r.branch_inventory_lines.length} items`}</button>
          </div>
          {open === r.id && (
            <div className="tablewrap" style={{ maxHeight: "60vh" }}>
              <table><thead><tr><th>Item</th><th className="num">Counted</th></tr></thead>
                <tbody>{r.branch_inventory_lines.map((l, i) => (
                  <tr key={i}><td className="strong">{l.items?.name}<div className="sub">{l.items?.sku}</div></td><td className="num">{num(l.qty)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

function History({ reqs, unread, onChat }: { reqs: Requisition[]; unread: Record<string, number>; onChat: (r: Requisition) => void }) {
  if (reqs.length === 0) return <div className="panel"><div className="empty">No decided requisitions yet.</div></div>;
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
