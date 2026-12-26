"use client";
import { LogOut, PanelLeft, ChevronDown, Menu } from "lucide-react";
import { useState, useEffect, type ReactNode } from "react";
import { cx } from "@/lib/ui";
import { fetchWarehouseState } from "@/lib/api";
import type { WhState } from "@/lib/types";

const WH_CLOSED_MSG = "⚠ Warehouse is closed — your order will proceed tomorrow after 1 PM.";
function closedMessage(s: WhState): string {
  if (s.auto && s.next_open_label) {
    const who = s.next_open_names ? ` · ${s.next_open_names}` : "";
    return `⚠ Warehouse is closed — opens ${s.next_open_label} at ${s.open_time ?? "1:00 PM"}${who}`;
  }
  return WH_CLOSED_MSG;
}

export interface NavItem { key: string; label: string; icon: ReactNode; count?: number; warn?: boolean; }
export interface NavGroup { group: string; items: NavItem[]; }

export function Shell({ brandSub, groups, active, onNav, whoName, whoSub, onSignOut, title, topRight, children }: {
  brandSub: string;
  groups: NavGroup[];
  active: string;
  onNav: (key: string) => void;
  whoName: string;
  whoSub: string;
  onSignOut: () => void;
  title: string;
  topRight?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [wh, setWh] = useState<WhState | null>(null);
  useEffect(() => {
    let on = true;
    const load = () => fetchWarehouseState().then((v) => { if (on) setWh(v); }).catch(() => {});
    load();
    const t = setInterval(load, 8000);
    return () => { on = false; clearInterval(t); };
  }, []);
  const whOpen = wh ? wh.open : null;
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const toggleGroup = (g: string) => setClosedGroups((s) => ({ ...s, [g]: !s[g] }));
  const initials = whoName.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase() || "U";
  return (
    <div className={cx("app", collapsed && "collapsed", mobileOpen && "navopen")}>
      {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}
      <aside className="side">
        <div className="brand">
          <button className="sidetoggle" onClick={() => setCollapsed((c) => !c)} title={collapsed ? "Expand menu" : "Collapse menu"}>
            <PanelLeft size={18} />
          </button>
          <div className="mark">H</div>
          <div className="name">Hamsun Supply<span>{brandSub}</span></div>
        </div>
        <nav id="navHost">
          {groups.map((g) => {
            const closed = !!closedGroups[g.group];
            const hasActive = g.items.some((it) => it.key === active);
            return (
              <div key={g.group} className={cx("navsec", closed && "closed")}>
                <button type="button" className="navgrp" onClick={() => toggleGroup(g.group)} aria-expanded={!closed}>
                  <span>{g.group}</span>
                  {hasActive && closed && <span className="navgrp-dot" />}
                  <ChevronDown size={14} className="navgrp-chev" />
                </button>
                {(!closed || collapsed) && g.items.map((it) => (
                  <button key={it.key} className={cx("navitem", active === it.key && "active")} onClick={() => { onNav(it.key); setMobileOpen(false); }} title={it.label}>
                    {it.icon}<span>{it.label}</span>
                    {typeof it.count === "number" && it.count > 0 && <span className={cx("count", it.warn && "warn")}>{it.count}</span>}
                  </button>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="foot">
          <div className="avatar">{initials}</div>
          <div className="who">{whoName}<span>{whoSub}</span></div>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <button className="mobnav" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <h1>{title}</h1>
          {whOpen !== null && (
            <span className={cx("whpellet", whOpen ? "open" : "closed")}
              title={whOpen
                ? (wh?.auto && wh.close_time ? `Open until ${wh.close_time}${wh.served_today ? ` · ${wh.served_today}` : ""}` : "Warehouse is open")
                : (wh?.auto && wh.next_open_label ? `Closed · opens ${wh.next_open_label} at ${wh.open_time ?? ""}` : "Warehouse is closed")}>
              <span className="whdot" />{whOpen ? "Open" : "Closed"}
            </span>
          )}
          {topRight}
          <button className="topLogout" onClick={onSignOut} title="Sign out">
            <LogOut size={15} /><span>Sign out</span>
          </button>
        </div>
        {whOpen === false && wh && (
          <div className="whbar" role="status"><div className="whbar-track"><span>{closedMessage(wh)}</span><span>{closedMessage(wh)}</span></div></div>
        )}
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
