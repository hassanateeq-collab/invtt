"use client";
import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/lib/ui";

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
  const initials = whoName.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase() || "U";
  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <div className="mark">H</div>
          <div className="name">Hamsun Supply<span>{brandSub}</span></div>
        </div>
        <nav id="navHost">
          {groups.map((g) => (
            <div key={g.group}>
              <div className="navgrp">{g.group}</div>
              {g.items.map((it) => (
                <button key={it.key} className={cx("navitem", active === it.key && "active")} onClick={() => onNav(it.key)}>
                  {it.icon}<span>{it.label}</span>
                  {typeof it.count === "number" && it.count > 0 && <span className={cx("count", it.warn && "warn")}>{it.count}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="foot">
          <div className="avatar">{initials}</div>
          <div className="who">{whoName}<span>{whoSub}</span></div>
          <button className="logout" onClick={onSignOut} title="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <h1>{title}</h1>
          {topRight}
        </div>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
