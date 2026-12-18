"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Send, ClipboardList, Search, Boxes, Plus, Check, X, Camera } from "lucide-react";
import type { Profile, Location, ItemWH, Requisition, Notification } from "@/lib/types";
import { fetchLocations, fetchItemsWH, fetchRequisitions, requisitionCreate, signOut, fetchConfig, fetchNotifications, notificationsMarkSeen, housekeepingItemAdd, fileToBill, fetchItemImage } from "@/lib/api";
import { num, money, fmtDate, Modal, Badge, Toast, windowOpen, localToday, ReqTimeline, fmt12, NotifBell, InstallApp, itemLineMeta } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "order" | "requisitions" | "items";
const TITLES: Record<Tab, string> = { order: "Request cleaning supplies", requisitions: "My requisitions", items: "Housekeeping items" };
const statusTone = (s: string) => s === "Pending" ? "amber" : s === "Accepted" ? "amber" : s === "Prepared" ? "indigo" : s === "Ready" ? "indigo" : s === "Collected" ? "green" : "red";

export function HousekeepingApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("order");
  const [locations, setLocations] = useState<Location[]>([]);
  const [items, setItems] = useState<ItemWH[]>([]);
  const [reqs, setReqs] = useState<Requisition[]>([]);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const refresh = useCallback(async () => {
    const [l, it, r, c, n] = await Promise.all([fetchLocations(), fetchItemsWH(), fetchRequisitions(), fetchConfig(), fetchNotifications()]);
    setLocations(l); setItems(it); setReqs(r); setCfg(c); setNotifs(n);
  }, []);
  useEffect(() => {
    refresh().catch((e) => flash(e.message));
    const t = setInterval(() => { refresh().catch(() => {}); }, 2000);
    return () => clearInterval(t);
  }, [refresh]);

  const branches = locations.filter((l) => !l.is_warehouse);
  const hkItems = useMemo(() => items.filter((i) => i.is_housekeeping || ["cleaning", "supplies"].includes((i.category ?? "").trim().toLowerCase())), [items]);
  const openReqs = reqs.filter((r) => r.status === "Pending" || r.status === "Accepted").length;
  const groups: NavGroup[] = [
    { group: "Housekeeping", items: [
      { key: "order", label: "Request supplies", icon: <Send size={18} /> },
      { key: "requisitions", label: "My requisitions", icon: <ClipboardList size={18} />, count: openReqs },
      { key: "items", label: "Housekeeping items", icon: <Boxes size={18} /> },
    ] },
  ];

  return (
    <Shell brandSub="Housekeeping · All branches" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Housekeeping"} whoSub={profile.email ?? "Housekeeping manager"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<><div className="spacer-top" /><InstallApp /><NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("requisitions")} /><div className="wh-pill"><span className="d" /> Housekeeping</div></>}>
      {tab === "order" && <HkOrderTab branches={branches} items={hkItems} cfg={cfg} reqs={reqs} me={profile.full_name ?? ""} onChanged={refresh} flash={flash} />}
      {tab === "requisitions" && <ReqList reqs={reqs} />}
      {tab === "items" && <HkItemsTab items={hkItems} onChanged={refresh} flash={flash} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function ItemPhoto({ id, has }: { id: string; has: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!has) return;
    let on = true;
    fetchItemImage(id).then((d) => { if (on && d?.image_b64) setSrc(`data:${d.image_mime || "image/jpeg"};base64,${d.image_b64}`); }).catch(() => {});
    return () => { on = false; };
  }, [id, has]);
  if (!src) return <span className="sub">—</span>;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onClick={() => setBig(true)} style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)", cursor: "zoom-in", display: "block" }} />
      {big && (
        <div onClick={() => setBig(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.72)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, cursor: "zoom-out", padding: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" style={{ maxWidth: "92vw", maxHeight: "88vh", borderRadius: 10 }} />
        </div>
      )}
    </>
  );
}

function HkOrderTab({ branches, items, cfg, reqs, me, onChanged, flash }: {
  branches: Location[]; items: ItemWH[]; cfg: Record<string, string>; reqs: Requisition[]; me: string; onChanged: () => Promise<void>; flash: (m: string) => void;
}) {
  const [branch, setBranch] = useState("");
  const [q, setQ] = useState("");
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const noteOk = note.trim().length > 0;
  useEffect(() => { if (!branch && branches[0]) setBranch(branches[0].code); }, [branches, branch]);
  const tz = cfg.timezone || "Asia/Karachi";
  const orderWindow = windowOpen(cfg, "req");
  const onePerDay = cfg.one_req_per_day === "true";
  const reqLimit = Math.max(1, Number(cfg.req_per_day_limit) || 1);
  const resetHour = Math.min(23, Math.max(0, Number(cfg.req_reset_hour ?? "1") || 0));
  const resetLabel = `${resetHour % 12 === 0 ? 12 : resetHour % 12}:00 ${resetHour < 12 ? "AM" : "PM"}`;
  const reqDayOf = (d: Date) => new Date(d.getTime() - resetHour * 3600000).toLocaleDateString("en-CA", { timeZone: tz });
  const windowDay = reqDayOf(new Date());
  const todaysReqCount = reqs.filter((r) => r.branch === branch && r.raised_by === me && r.status !== "Rejected" && reqDayOf(new Date(r.created_at)) === windowDay).length;
  const reachedLimit = onePerDay && todaysReqCount >= reqLimit;
  const canOrder = orderWindow && !reachedLimit;
  const reason = reachedLimit ? `You've already placed today's order(s) for ${branch}. You can order for ${branch} again after ${resetLabel} (${tz}).`
    : !orderWindow ? `Ordering opens ${fmt12(cfg.req_open, "11:00")}–${fmt12(cfg.req_close, "12:00")} (${tz}).` : "";
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? items.filter((i) => (i.name + " " + (i.category ?? "") + " " + (i.company ?? "")).toLowerCase().includes(s)) : items).slice(0, 120);
  }, [items, q]);
  const picked = Object.values(qtys).filter((v) => Number(v) > 0).length;
  async function send() {
    const lines = Object.entries(qtys).map(([item_id, v]) => ({ item_id, qty: Number(v) || 0 })).filter((l) => l.qty > 0);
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
      <div className="hint">Request <b>cleaning items &amp; supplies</b> for any branch — all cleaning &amp; supplies items are shown here. Pick the branch, set quantities, and send.</div>
      {!canOrder && reason && <div className="hint" style={{ borderLeftColor: "var(--amber)" }}>⏳ {reason}</div>}
      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0 }}>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--line)", fontWeight: 600 }}>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
          </select>
        </div>
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find cleaning items…" /></div>
        <div className="spacer" />
        <button className="btn" disabled={busy || !canOrder || !noteOk} title={canOrder ? (noteOk ? "" : "Niche wala box bharna zaroori hai") : reason} onClick={send}><Send size={15} /> Send requisition{picked ? ` (${picked})` : ""}</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "64vh" }}>
          {rows.length === 0 ? <div className="empty">No housekeeping items yet. Add them in “Housekeeping items”.</div> : (
            <table>
              <thead><tr><th>Photo</th><th>Item</th><th>Company</th><th>Category</th><th>Packaging</th><th className="num">In stock</th><th className="num">Qty</th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id}>
                  <td><ItemPhoto id={i.id} has={i.has_image} /></td>
                  <td className="strong">{i.name}<div className="sub">{i.sku}</div></td>
                  <td className="sub">{i.company ?? "—"}</td>
                  <td className="sub">{i.category ?? "—"}</td>
                  <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                  <td className="num">{i.wh_qty > 0 ? num(i.wh_qty) : <span className="sub">0</span>}</td>
                  <td className="num"><input className="qtyinput" type="number" min="0" value={qtys[i.id] ?? ""} onChange={(e) => setQtys((s) => ({ ...s, [i.id]: e.target.value }))} placeholder="0" /></td>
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

function HkItemsTab({ items, onChanged, flash }: { items: ItemWH[]; onChanged: () => Promise<void>; flash: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [add, setAdd] = useState(false);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? items.filter((i) => (i.name + " " + i.sku + " " + (i.company ?? "") + " " + (i.category ?? "")).toLowerCase().includes(s)) : items;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [items, q]);
  return (
    <>
      <div className="hint">All <b>cleaning items &amp; supplies</b> are listed here with their photo and current stock. Add a new one with “Add item” (a <b>photo is required</b>); editing and deleting are done by Admin.</div>
      <div className="toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" /></div>
        <div className="spacer" />
        <button className="btn" onClick={() => setAdd(true)}><Plus size={15} /> Add item</button>
      </div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "68vh" }}>
          {rows.length === 0 ? <div className="empty">No items yet. Use “Add item”.</div> : (
            <table>
              <thead><tr><th>Photo</th><th>SKU</th><th>Item</th><th>Company</th><th>Category</th><th>Packaging</th><th className="num">In stock</th><th className="num">Unit price</th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id}>
                  <td><ItemPhoto id={i.id} has={i.has_image} /></td>
                  <td className="mono sub">{i.sku}</td>
                  <td className="strong">{i.name}</td>
                  <td className="sub">{i.company ?? "—"}</td>
                  <td className="sub">{i.category ?? "—"}</td>
                  <td className="sub">{i.packaging ?? "—"} {i.pack_size ?? ""}</td>
                  <td className="num">{num(i.wh_qty)}</td>
                  <td className="num">{money(i.unit_price)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      {add && <AddHkItemModal onClose={() => setAdd(false)} onSaved={async (m) => { setAdd(false); flash(m); await onChanged(); }} />}
    </>
  );
}

function AddHkItemModal({ onClose, onSaved }: { onClose: () => void; onSaved: (m: string) => void }) {
  const [f, setF] = useState({ name: "", company: "", category: "", packaging: "", pack_size: "", unit_price: "" });
  const [photo, setPhoto] = useState<{ b64: string; mime: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    try { const up = await fileToBill(file); setPhoto({ b64: up.b64, mime: up.mime }); }
    catch { alert("Could not read the photo."); }
  }
  async function save() {
    if (!f.name.trim() || !photo) return;
    setBusy(true);
    try {
      await housekeepingItemAdd({ name: f.name.trim(), company: f.company.trim() || null, category: f.category.trim() || null,
        packaging: f.packaging.trim() || null, pack_size: f.pack_size.trim() || null, unit_price: Number(f.unit_price) || 0,
        image_b64: photo.b64, image_mime: photo.mime });
      onSaved(`Added “${f.name.trim()}”`);
    } catch (e) { alert(e instanceof Error ? e.message : "Failed"); setBusy(false); }
  }
  return (
    <Modal title="Add housekeeping item" onClose={onClose}
      footer={<><button className="btn sec" onClick={onClose}>Cancel</button><button className="btn" disabled={busy || !f.name.trim() || !photo} onClick={save}><Check size={15} /> Add item</button></>}>
      <div className="field"><label>Item name</label><input autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
      <div className="field">
        <label>Photo <span style={{ color: "var(--danger, #dc2626)" }}>*</span></label>
        {photo ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:${photo.mime};base64,${photo.b64}`} alt="item" style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />
            <label className="btn sec" style={{ cursor: "pointer" }}><Camera size={14} /> Change photo
              <input type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={onFile} /></label>
            <button className="btn sm sec" onClick={() => setPhoto(null)}><X size={13} /></button>
          </div>
        ) : (
          <label className="btn sec" style={{ cursor: "pointer" }}><Camera size={14} /> Take / choose photo
            <input type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={onFile} /></label>
        )}
      </div>
      <div className="row2">
        <div className="field"><label>Company / brand</label><input value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
        <div className="field"><label>Category</label><input value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="Housekeeping" /></div>
      </div>
      <div className="row2">
        <div className="field"><label>Packaging</label><input value={f.packaging} onChange={(e) => set("packaging", e.target.value)} placeholder="PCS / Bag / Bottle" /></div>
        <div className="field"><label>Weight / pack size</label><input value={f.pack_size} onChange={(e) => set("pack_size", e.target.value)} /></div>
      </div>
      <div className="field"><label>Unit price (optional)</label><input type="number" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value)} /></div>
    </Modal>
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
