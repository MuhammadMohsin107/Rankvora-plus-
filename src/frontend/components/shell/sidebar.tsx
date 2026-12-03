"use client";

import Link from "next/link";
import { useId } from "react";

import { Icon } from "@/frontend/components/ui/icon";
import { cn } from "@/frontend/lib/cn";

import type { NavGroup, NavItem } from "./nav";

export type NavCounts = { pendingTasks: number; unreadAlerts: number };

type SidebarProps = {
  groups: NavGroup[];
  pathname: string;
  counts: NavCounts;
  /** Present in the mobile drawer: shows a search button. */
  onSearch?: () => void;
};

export function Logo() {
  return (
    <Link href="/stores" aria-label="Rankvora AI, websites" className="group flex items-center gap-2.5 rounded-control px-1 py-1">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-control bg-gradient-to-br from-accent to-accent-hover text-accent-fg shadow-[0_2px_8px_rgb(81_69_216/0.32)] transition-transform duration-[var(--dur-fast)] group-hover:scale-105">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19V5h7a4 4 0 0 1 0 8H5M12 13l6 6" />
        </svg>
      </span>
      <span className="text-card-title font-semibold tracking-tight text-sidebar-fg">Rankvora <span className="font-medium text-accent-text">AI</span></span>
    </Link>
  );
}

function NavLink({ item, pathname, count }: { item: NavItem; pathname: string; count: number }) {
  const active = item.isActive(pathname);
  const countLabel = count > 0 ? `${count} ${item.badge === "pendingTasks" ? "pending" : "unread"}` : undefined;
  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center rounded-control text-body-sm font-medium transition-all duration-[var(--dur-fast)] pointer-coarse:h-11",
        "gap-2.5 px-2.5",
        active
          ? "bg-surface text-sidebar-fg shadow-card ring-1 ring-line/90"
          : "text-sidebar-fg-muted hover:bg-surface/65 hover:text-sidebar-fg",
      )}
    >
      {active ? <span aria-hidden="true" className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" /> : null}
      <Icon name={item.icon} size={17} className={cn("shrink-0 transition-colors duration-[var(--dur-fast)]", active ? "text-accent-text" : "text-sidebar-fg-muted group-hover:text-sidebar-fg")} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {count > 0 ? (
        <span role="img" aria-label={countLabel} className="tnum rounded-full bg-accent-soft px-1.5 text-2xs font-semibold leading-5 text-accent-text">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
  return link;
}

/** Sidebar content, shared by the desktop rail and the mobile drawer. Landmark and heading wiring lives here. */
export function Sidebar({ groups, pathname, counts, onSearch }: SidebarProps) {
  const uid = useId();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-header shrink-0 items-center border-b border-line px-4">
        <Logo />
      </div>

      <nav aria-label="Primary" className="ui-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4">
        {onSearch ? (
          <button
            type="button"
            onClick={onSearch}
            className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-control border border-line-strong bg-surface px-2.5 text-body-sm text-sidebar-fg-muted hover:text-sidebar-fg"
          >
            <Icon name="search" size={18} /> Search
          </button>
        ) : null}
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`${uid}-${group.id}`} className="flex flex-col gap-0.5">
            <p id={`${uid}-${group.id}`} className="px-2.5 pb-1 text-2xs font-semibold uppercase tracking-wider text-sidebar-fg-muted">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.id} className="w-full">
                  <NavLink item={item} pathname={pathname} count={item.badge ? counts[item.badge] : 0} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>

      <div className="shrink-0 border-t border-line/80 px-3 py-3">
        <div className="flex items-center gap-2 rounded-control border border-line/80 bg-surface/80 px-2.5 py-2 text-helper text-sidebar-fg-muted">
          <span aria-hidden="true" className="rv-live-dot size-2 shrink-0 rounded-full bg-success text-success" />
          <span className="min-w-0 flex-1 truncate font-medium text-sidebar-fg">AI Visibility Engine</span>
          <span className="text-2xs font-medium text-success-text">Live</span>
        </div>
      </div>
    </div>
  );
}
