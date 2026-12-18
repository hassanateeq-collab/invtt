"use client";
import { useEffect, useMemo, useState, useCallback, Fragment } from "react";
import { Send, ClipboardList, Search, PackagePlus, Plus, Paperclip, X, Check, Coins, Boxes, Download, Trash2, ChevronRight, ChevronDown } from "lucide-react";
import type { Profile, Location, Item, OrderItem, Requisition, BranchInventory, Notification, DtbCostRow, DtbCostDetail } from "@/lib/types";
import { fetchLocations, fetchOrderItems, fetchRequisitions, requisitionCreate, signOut, fetchConfig, fetchBranchInventory, fetchNotifications, notificationsMarkSeen, fetchReqUnread, dtbItemAdd, dtbReceive, fileToBill, fetchDtbCosting, fetchDtbCostingDetail } from "@/lib/api";
import { num, money, fmtDate, Modal, Badge, Toast, windowOpen, localToday, ReqTimeline, fmt12, NotifBell, InstallApp, itemLineMeta, ChatButton, ReqChat, csvDownload, cx } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "order" | "requisitions" | "dtbitems" | "dtbreceive" | "dtbcost";
const TITLES: Record<Tab, string> = { order: "Order for a branch", requisitions: "Requisitions", dtbitems: "DTB items", dtbreceive: "Receive DTB stock", dtbcost: "DTB usage & cost" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "amber" : s === "Ready" ? "indigo" : s === "Collected" ? "green" : "red";

export function FnBApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("order");
  const [locations, setLocations] = useState<Location[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [inv, setInv] = useState<BranchInventory[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [chat, setChat] = useState<{ id: string; ref: string; canPost: boolean; lockedReason?: string } | null>(null);
  const openChat = (r: Requisition) => setChat({ id: r.id, ref: r.ref, canPost: r.status === "Pending", lockedReason: "This requisition is closed — messaging is read-only." });
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [l, it, r, c, bi, n, u] = await Promise.all([fetchLocations(), fetchOrderItems(), fetchRequisitions(), fetchConfig(), fetchBranchInventory(), fetchNotifications(), fetchReqUnread().catch(() => ({}))]);
    setLocations(l); setItems(it); setReqs(r); setCfg(c); setInv(bi); setNotifs(n); setUnread(u);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const branches = locations.filter((l) => !l.is_warehouse);
  const openReqs = reqs.filter((r) => r.status === "Pending" || r.status === "Accepted").length;
  const dtbItems = useMemo(() => items.filter((i) => i.is_dtb), [items]);
  const groups: NavGroup[] = [
    { group: "FnB", items: [
      { key: "order", label: "Order for a branch", icon: <Send size={18} /> },
      { key: "requisitions", label: "Requisitions", icon: <ClipboardList size={18} />, count: openReqs },
    ] },
    { group: "Direct-to-branch (DTB)", items: [
      { key: "dtbitems", label: "DTB items", icon: <Boxes size={18} /> },
      { key: "dtbreceive", label: "Receive DTB", icon: <PackagePlus size={18} /> },
      { key: "dtbcost", label: "Usage & cost", icon: <Coins size={18} /> },
    ] },
  ];

  return (
    <Shell brandSub="FnB · All branches" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "FnB"} whoSub={profile.email ?? "FnB manager"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<><div className="spacer-top" /><InstallApp /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("requisitions")} /><div className="wh-pill"><span className="d" /> FnB · all branches</div></>}>
      {tab === "order" && <OrderTab branches={branches} items={items} cfg={cfg} inv={inv} reqs={reqs} me={profile.full_name ?? ""} onChanged={refresh} flash={flash} />}
      {tab === "requisitions" && <ReqList reqs={reqs} unread={unread} onChat={openChat} />}
      {tab === "dtbitems" && <DtbItemsTab items={dtbItems} onChanged={refresh} flash={flash} />}
      {tab === "dtbreceive" && <DtbReceiveTab branches={branches} items={dtbItems} onChanged={refresh} flash={flash} />}
      {tab === "dtbcost" && <DtbCostTab />}
      {chat && <ReqChat reqId={chat.id} reqRef={chat.ref} role={profile.role} canPost={chat.canPost} lockedReason={chat.lockedReason} onClose={() => { setChat(null); refresh(); }} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function OrderTab({ branches, items, cfg, inv, reqs, me, onChanged, flash }: {
  branches: Location[]; items: OrderItem[]; cfg: Record<string, string>; inv: BranchInventory[]; reqs: Requisition[]; me: string; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [branch, setBranch] = useState("");
  const [q, setQ] = useState("");
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const noteOk = note.trim().length > 0;
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const tz = cfg.timezone || "Asia/Karachi";
  const today = localToday(tz);
  const needInv = cfg.require_inventory === "true";
  const submitted = inv.some((i) => i.branch === branch && i.for_date === today);
  const orderWindow = windowOpen(cfg, "req");
  const onePerDay = cfg.one_req_per_day === "true";
  const reqLimit = Math.max(1, Number(cfg.req_per_day_limit) || 1);
  // The "requisition day" resets at this local hour (default 1 AM), not midnight.
  const resetHour = Math.min(23, Math.max(0, Number(cfg.req_reset_hour ?? "1") || 0));
  const resetLabel = `${resetHour % 12 === 0 ? 12 : resetHour % 12}:00 ${resetHour < 12 ? "AM" : "PM"}`;
  const reqDayOf = (d: Date) => new Date(d.getTime() - resetHour * 3600000).toLocaleDateString("en-CA", { timeZone: tz });
  const windowDay = reqDayOf(new Date());
  const todaysReqCount = reqs.filter((r) => r.branch === branch && r.raised_by === me && r.status !== "Rejected" && reqDayOf(new Date(r.created_at)) === windowDay).length;
  const reachedLimit = onePerDay && todaysReqCount >= reqLimit;
  const canOrder = (!needInv || submitted) && orderWindow && !reachedLimit;
  const reason = reachedLimit ? `You've already placed today's order(s) for ${branch}. You can order for ${branch} again after ${resetLabel} (${tz}).`
    : (needInv && !submitted) ? `${branch} hasn't submitted today's inventory yet — ordering is blocked until they do.`
    : !orderWindow ? `Ordering opens ${fmt12(cfg.req_open, "11:00")}–${fmt12(cfg.req_close, "12:00")} (${tz}).` : "";
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? items.filter((i) => (i.name + " " + (i.category ?? "") + " " + (i.company ?? "") + " " + (i.vendor ?? "")).toLowerCase().includes(s)) : items).slice(0, 120);
  }, [items, q]);
  const picked = Object.values(qtys).filter((v) => Number(v) > 0).length;
  const availMap = useMemo(() => new Map(items.map((i) => [i.id, i.available])), [items]);
  async function send() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0 && availMap.get(l.item_id) !== false);
    if (!branch || !canOrder || !noteOk) return;
    setBusy(true);
    try {
      const ref = await requisitionCreate(lines, note.trim(), branch);
      flash(`Requisition sent for ${branch} — ${ref}`);
      setQtys({}); setNote("");
      await onChanged();
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="hint">Raise a requisition to the warehouse on behalf of any branch. Pick the branch, set quantities, and send.</div>
      {!canOrder && reason && <div className="hint" style={{ borderLeftColor: "var(--amber)" }}>⏳ {reason}</div>}
      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0 }}>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
        </div>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find items…" /></div>
        <div className="spacer" />
        <button className="btn" disabled={busy || !canOrder || !noteOk} title={canOrder ? (noteOk ? "" : "Niche wala box bharna zaroori hai") : reason} onClick={send}><Send size={15} /> Send requisition{picked ? ` (${picked})` : ""}</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "68vh" }}>
          {rows.length === 0 ? <div className="empty">No items.</div> : (
            <table>
              <thead><tr><th>Item</th><th>Company</th><th>Category</th><th>Packaging</th><th className="num">Order qty</th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id} style={{ opacity: i.available ? 1 : 0.6 }}>
                  <td className="strong">{i.name}<div className="sub">{i.sku}</div></td>
                  <td className="sub">{[i.company, i.vendor].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="sub">{i.category ?? "—"}</td>
                  <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                  <td className="num">{i.available
                    ? <input className="qtyinput" type="number" min="0" value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="0" />
                    : <Badge tone="red">Out of stock</Badge>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      <div className="field" style={{ marginTop: 14, marginBottom: 0 }}>
        <label>Agar is list mein koi esa item hai jo nahi hai aap use diye gaye text box mein likh dein: <span style={{ color: "var(--danger, #dc2626)" }}>*</span></label>
        <textarea required value={note} onChange={(e) => setNote(e.target.value)} rows={3}
          placeholder="Item ka naam aur quantity likhein… (agar koi missing item nahi to 'none' likh dein)"
          style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: `1px solid ${noteOk ? "var(--line)" : "var(--amber, #f59e0b)"}`, resize: "vertical", fontFamily: "inherit" }} />
        {!noteOk && <div className="sub" style={{ color: "var(--amber, #b45309)", marginTop: 4 }}>Yeh box bharna zaroori hai, warna none likh dein.</div>}
      </div>
    </>
  );
}

// ---- DTB items (add only) --------------------------------------------------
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
      <div className="hint">Items you add here are <b>direct-to-branch (DTB)</b> — bought and delivered straight to a branch, not stocked in the warehouse. You can add items and receive them with a bill; editing and deleting are done by Admin.</div>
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
        <div className="field"><label>Category</label><input value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Housekeeping" /></div>
        <div className="field"><label>Packaging</label><input value={f.packaging} onChange={(e) => set("packaging", e.target.value)} placeholder="Bag / PCS / KG" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Weight / pack size</label><input value={f.pack_size} onChange={(e) => set("pack_size", e.target.value)} placeholder="5 kg" /></div>
        <div className="field"><label>Unit price</label><input type="number" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value)} /></div>
      </div>
    </Modal>
  );
}

// ---- DTB receiving (goods-in for a branch, with bill) ----------------------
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

// ---- DTB usage & cost report -----------------------------------------------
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

function ReqList({ reqs, unread, onChat }: { reqs: Requisition[]; unread: Record<string, number>; onChat: (r: Requisition) => void }) {
  if (reqs.length === 0) return <div className="panel"><div className="empty">No requisitions yet.</div></div>;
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
