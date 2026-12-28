"use client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Store, Boxes, Target, Check, ShoppingCart, CheckCircle2, ChevronDown, ChevronRight } from "lucide-react";
import type { Profile, Notification, RiderMarketRow, RiderDtbRow } from "@/lib/types";
import { fetchRiderMarket, fetchRiderDtb, riderTargetSet, riderMarkBought, fetchNotifications, notificationsMarkSeen, signOut } from "@/lib/api";
import { num, money, fmtDate, Badge, Toast, NotifBell, InstallApp } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";

type Tab = "market" | "dtb";
const TITLES: Record<Tab, string> = { market: "Market · items to buy", dtb: "Direct-to-branch requests" };

export function RiderApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("market");
  const [market, setMarket] = useState<RiderMarketRow[]>([]);
  const [dtb, setDtb] = useState<RiderDtbRow[]>([]);
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const lastUnseen = useRef<number>(0);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };

  const refresh = useCallback(async () => {
    const [m, d, n] = await Promise.all([
      fetchRiderMarket().catch(() => []),
      fetchRiderDtb().catch(() => []),
      fetchNotifications().catch(() => []),
    ]);
    setMarket(m); setDtb(d); setNotifs(n);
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

  async function toggleTarget(r: RiderMarketRow) {
    setMarket((s) => s.map((x) => x.item_id === r.item_id ? { ...x, targeted: !x.targeted } : x));
    try { await riderTargetSet(r.item_id, !r.targeted); } catch (e) { alert(e instanceof Error ? e.message : "Failed"); await refresh(); }
  }
  async function toggleBought(r: RiderMarketRow) {
    const on = !r.bought;
    setMarket((s) => s.map((x) => x.item_id === r.item_id ? { ...x, bought: on, targeted: x.targeted || on } : x));
    try { await riderMarkBought(r.item_id, on); if (on) flash("Marked bought — admin notified"); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); await refresh(); }
  }

  const groups: NavGroup[] = [
    { group: "Buying", items: [
      { key: "market", label: "Market", icon: <Store size={18} />, count: market.length, warn: true },
      { key: "dtb", label: "DTB requests", icon: <Boxes size={18} />, count: dtb.length },
    ] },
  ];
  const bell = (
    <div className="spacer-top" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <InstallApp />
      <NotifBell items={notifs} onOpen={async () => { await notificationsMarkSeen(); await refresh(); }} onItemClick={() => setTab("market")} />
    </div>
  );

  return (
    <Shell brandSub="Rider" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Rider"} whoSub={profile.email ?? "Purchasing"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={bell}>
      {tab === "market" && <MarketView rows={market} onToggle={toggleTarget} onBought={toggleBought} />}
      {tab === "dtb" && <DtbView rows={dtb} />}
      <Toast msg={toast} />
    </Shell>
  );
}

function MarketView({ rows, onToggle, onBought }: { rows: RiderMarketRow[]; onToggle: (r: RiderMarketRow) => void; onBought: (r: RiderMarketRow) => void }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggleOpen = (mkt: string) => setOpen((s) => { const n = new Set(s); if (n.has(mkt)) n.delete(mkt); else n.add(mkt); return n; });
  const byMarket = useMemo(() => {
    const m = new Map<string, RiderMarketRow[]>();
    rows.forEach((r) => { const a = m.get(r.market) ?? []; a.push(r); m.set(r.market, a); });
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);
  if (rows.length === 0) return <div className="panel"><div className="empty">Nothing to buy right now. Items appear here when they drop to their reorder point (and have a market set).</div></div>;
  return (
    <>
      <div className="hint">Items that have hit their benchmark, grouped by <b>market</b>. Tap <b>Target</b> on the ones you&apos;ll pick up, then <b>Done</b> once you&apos;ve bought it — the admin is notified. Buying does <b>not</b> change stock; the admin receives it into the warehouse, which clears it from here.</div>
      {byMarket.map(([mkt, items]) => {
        const total = items.reduce((s, r) => s + r.amount, 0);
        const targeted = items.filter((r) => r.targeted).length;
        const isOpen = open.has(mkt);
        return (
          <div className="panel" key={mkt} style={{ marginBottom: 14 }}>
            <button type="button" onClick={() => toggleOpen(mkt)} className="ph"
              style={{ width: "100%", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                <ShoppingCart size={18} /><h3>{mkt}</h3>
                <span className="sub2">{items.length} item{items.length === 1 ? "" : "s"}{targeted ? ` · ${targeted} targeted` : ""}</span>
              </div>
              <Badge tone="indigo">≈ {money(total)}</Badge>
            </button>
            {isOpen && <div className="tablewrap">
              <table>
                <thead><tr><th>Item</th><th className="num">In WH</th><th className="num">Buy qty</th><th className="num">Approx cost</th><th className="num">Actions</th></tr></thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.item_id} style={r.bought ? { background: "var(--green-50, #ecfdf5)" } : r.targeted ? { background: "var(--chip, #eef2ff)" } : undefined}>
                      <td className="strong">{r.name}<div className="sub">{[r.company, [r.packaging, r.pack_size].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</div></td>
                      <td className="num sub">{num(r.in_wh)}</td>
                      <td className="num strong">{num(r.buy_qty)} {r.packaging ?? ""}</td>
                      <td className="num">{money(r.amount)}</td>
                      <td className="num">
                        <div style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end" }}>
                          {!r.bought && (
                            <button className={"btn sm " + (r.targeted ? "" : "sec")} onClick={() => onToggle(r)}
                              style={r.targeted ? { background: "var(--brand, #4f46e5)", borderColor: "var(--brand, #4f46e5)", color: "#fff" } : undefined}>
                              {r.targeted ? <><Check size={13} /> Targeted</> : <><Target size={13} /> Target</>}
                            </button>
                          )}
                          <button className={"btn sm " + (r.bought ? "" : "sec")} onClick={() => onBought(r)}
                            title={r.bought ? "Bought — admin notified. Tap to undo." : "Mark as bought — notifies admin"}
                            style={r.bought ? { background: "var(--green)", borderColor: "var(--green)", color: "#fff" } : undefined}>
                            {r.bought ? <><CheckCircle2 size={13} /> Bought</> : <><Check size={13} /> Done</>}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
          </div>
        );
      })}
    </>
  );
}

function DtbView({ rows }: { rows: RiderDtbRow[] }) {
  if (rows.length === 0) return <div className="panel"><div className="empty">No direct-to-branch requests from managers right now.</div></div>;
  return (
    <>
      <div className="hint">Direct-to-branch (DTB) items requested by branch / FnB managers — buy and deliver straight to the branch.</div>
      <div className="panel">
        <div className="tablewrap" style={{ maxHeight: "74vh" }}>
          <table>
            <thead><tr><th>Item</th><th>Market</th><th>Branch</th><th className="num">Qty</th><th className="num">Approx cost</th><th>Requested by</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.ref + r.item_id + i}>
                  <td className="strong">{r.name}<div className="sub">{r.company ?? ""} · {r.ref} · {fmtDate(r.created_at)}</div></td>
                  <td className="sub">{r.market ?? "—"}</td>
                  <td><Badge tone="indigo">{r.branch}</Badge></td>
                  <td className="num strong">{num(r.qty)}</td>
                  <td className="num">{money(r.qty * r.unit_price)}</td>
                  <td className="sub">{r.raised_by ?? "—"}</td>
                  <td><Badge tone={r.status === "Ready" ? "green" : "amber"}>{r.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
