"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { buildWebsiteLookup, rowWebsite } from "@/frontend/components/shell/row-website";
import { ButtonLink } from "@/frontend/components/ui/button";
import { EmptyState } from "@/frontend/components/ui/feedback";
import { Icon } from "@/frontend/components/ui/icon";
import { FilterBar } from "@/frontend/components/ui/filter-bar";
import { isAlertUnread, useDemoAlerts, useDemoCollection, useDemoEvents } from "@/frontend/demo-state";
import { SITE_TYPE_ORDER, siteTypeLabel } from "@/frontend/lib/labels";
import { OPEN_TASK_STATUSES } from "@/frontend/lib/record-status";
import { STATUS } from "@/frontend/lib/status";
import type { WebsiteTask } from "@/frontend/services/dashboard";
import type { AlertHeadline, Store, StoreStatus } from "@/frontend/types/core";

import { DeleteWebsiteDialog, useDeleteWebsite } from "./delete-website";
import { WebsiteCard } from "./website-card";

const STATUS_ORDER = Object.keys(STATUS.store);

export function WebsitesView({ stores, alerts, tasks }: { stores: Store[]; alerts: AlertHeadline[]; tasks: WebsiteTask[] }) {
  const { rows: websites } = useDemoCollection<Store>("websites", stores);
  const { rows: alertRows } = useDemoAlerts(alerts);
  const { rows: taskRows } = useDemoCollection<WebsiteTask>("tasks", tasks);
  const events = useDemoEvents();

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [siteType, setSiteType] = useState("");
  const [market, setMarket] = useState("");
  const [deleting, setDeleting] = useState<Store | null>(null);
  const deleteWebsite = useDeleteWebsite();

  const counts = useMemo(() => {
    const out = new Map<string, { unreadAlerts: number; pendingTasks: number }>();
    const entry = (id: string) => out.get(id) ?? out.set(id, { unreadAlerts: 0, pendingTasks: 0 }).get(id)!;
    for (const a of alertRows) if (isAlertUnread(a)) entry(a.storeId).unreadAlerts += 1;
    const lookup = buildWebsiteLookup(events);
    for (const t of taskRows) {
      const id = rowWebsite(t, lookup);
      if (id && OPEN_TASK_STATUSES.has(t.status)) entry(id).pendingTasks += 1;
    }
    return out;
  }, [alertRows, taskRows, events]);

  const statusOptions = STATUS_ORDER.filter((value) => websites.some((s) => s.status === value)).map((value) => ({ value, label: STATUS.store[value as StoreStatus].label }));
  const typeOptions = SITE_TYPE_ORDER.filter((value) => websites.some((s) => s.platform === value)).map((value) => ({ value, label: siteTypeLabel(value) }));
  const marketOptions = [...new Map(websites.map((s) => [s.market, s.marketName])).entries()].map(([value, label]) => ({ value, label: `${value} · ${label}` }));

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return websites.filter((site) => {
      if (needle && !`${site.name} ${site.domain} ${site.brandName} ${site.marketName}`.toLowerCase().includes(needle)) return false;
      if (status && site.status !== status) return false;
      if (siteType && site.platform !== siteType) return false;
      if (market && site.market !== market) return false;
      return true;
    });
  }, [websites, query, status, siteType, market]);

  const clearFilters = () => {
    setQuery("");
    setStatus("");
    setSiteType("");
    setMarket("");
  };

  const activeCount = websites.filter((w) => w.status === "active").length;
  const totalAlerts = [...counts.values()].reduce((sum, c) => sum + c.unreadAlerts, 0);
  const totalTasks = [...counts.values()].reduce((sum, c) => sum + c.pendingTasks, 0);
  const trackedSites = websites.filter((w) => w.summary);
  const avgMention = trackedSites.length > 0
    ? Math.round(
        trackedSites.reduce((sum, w) => sum + (w.summary!.mention.d > 0 ? (w.summary!.mention.n / w.summary!.mention.d) * 100 : 0), 0) /
          trackedSites.length,
      )
    : null;

  const emptyAll = <EmptyState icon="globe" title="No websites yet" action={<ButtonLink href="/stores/new" variant="primary" icon="plus">Add website</ButtonLink>} />;
  const emptyMatch = <EmptyState icon="filter" title="No matching websites" action={<button type="button" onClick={clearFilters} className="cursor-pointer rounded text-body-sm font-medium text-accent-text hover:underline">Reset filters</button>} />;

  if (websites.length === 0) return emptyAll;

  return (
    <div className="flex flex-col gap-4">
      {/* Modern Portfolio Overview Hero */}
      <section aria-label="Portfolio overview" className="rv-hero-surface rounded-card border border-line/90 p-4 shadow-card sm:p-5">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-0.5 text-2xs font-semibold text-success-text">
                <span aria-hidden="true" className="rv-live-dot size-1.5 rounded-full bg-success text-success" />
                Live Monitoring
              </span>
              <span className="text-helper text-fg-muted">AI Search &amp; Brand Intelligence</span>
            </div>
            <p className="text-body-sm text-fg-muted">
              Track how AI platforms mention, cite, and recommend your brands across markets.
            </p>
          </div>
          <ButtonLink href="/stores/new" variant="primary" size="md" icon="plus">
            Add website
          </ButtonLink>
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-control border border-line/80 bg-surface/85 px-3.5 py-2.5 backdrop-blur-xs">
            <p className="text-2xs font-medium uppercase tracking-wider text-fg-subtle">Active Websites</p>
            <p className="tnum mt-1 text-metric font-semibold text-fg">
              {activeCount} <span className="text-helper font-normal text-fg-muted">/ {websites.length}</span>
            </p>
          </div>
          <div className="rounded-control border border-line/80 bg-surface/85 px-3.5 py-2.5 backdrop-blur-xs">
            <p className="text-2xs font-medium uppercase tracking-wider text-fg-subtle">Avg Mention Rate</p>
            <p className="tnum mt-1 text-metric font-semibold text-fg">
              {avgMention !== null ? `${avgMention}%` : "N/A"}
            </p>
          </div>
          <div className="rounded-control border border-line/80 bg-surface/85 px-3.5 py-2.5 backdrop-blur-xs">
            <p className="text-2xs font-medium uppercase tracking-wider text-fg-subtle">Pending Tasks</p>
            <p className="tnum mt-1 text-metric font-semibold text-fg">{totalTasks}</p>
          </div>
          <div className="rounded-control border border-line/80 bg-surface/85 px-3.5 py-2.5 backdrop-blur-xs">
            <p className="text-2xs font-medium uppercase tracking-wider text-fg-subtle">Unread Alerts</p>
            <p className="tnum mt-1 text-metric font-semibold text-fg">{totalAlerts}</p>
          </div>
        </div>
      </section>

      <FilterBar
        label="Website filters"
        search={{ value: query, onChange: setQuery, placeholder: "Search websites", label: "Search websites" }}
        filters={[
          { id: "status", label: "Status", value: status, onChange: setStatus, options: statusOptions },
          { id: "type", label: "Site type", value: siteType, onChange: setSiteType, options: typeOptions },
          { id: "market", label: "Market", value: market, onChange: setMarket, options: marketOptions },
        ]}
        onClearAll={clearFilters}
        resultCount={{ shown: filtered.length, total: websites.length, noun: "websites" }}
      />

      {filtered.length === 0 ? (
        emptyMatch
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((site) => (
            <WebsiteCard key={site.id} store={site} counts={counts.get(site.id)} onDelete={site.status === "archived" ? () => setDeleting(site) : undefined} />
          ))}
          <Link
            href="/stores/new"
            className="group relative flex min-h-40 flex-col items-center justify-center gap-2.5 overflow-hidden rounded-card border border-dashed border-line-strong bg-surface/65 p-5 text-fg-muted transition-all duration-[var(--dur-fast)] hover:-translate-y-0.5 hover:border-accent/60 hover:bg-accent-soft/50 hover:text-accent-text hover:shadow-pop focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-fg-muted shadow-card transition-all duration-[var(--dur-fast)] group-hover:scale-105 group-hover:border-accent group-hover:bg-accent-soft group-hover:text-accent-text">
              <Icon name="plus" size={22} />
            </span>
            <span className="text-card-title font-semibold">Add website</span>
            <span className="text-helper text-fg-subtle">Connect a brand or domain</span>
          </Link>
        </div>
      )}
      <DeleteWebsiteDialog
        key={deleting?.id ?? "none"}
        website={deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteWebsite(deleting);
          setDeleting(null);
        }}
      />
    </div>
  );
}
