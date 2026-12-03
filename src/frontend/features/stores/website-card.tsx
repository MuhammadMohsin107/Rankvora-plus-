import Link from "next/link";

import { Status } from "@/frontend/components/ui/badge";
import { Button, ButtonLink } from "@/frontend/components/ui/button";
import { Card, Metric } from "@/frontend/components/ui/card";
import { WebsiteAvatar } from "@/frontend/components/ui/avatar";
import { siteTypeLabel } from "@/frontend/lib/labels";
import { pointChange } from "@/frontend/lib/stats";
import type { Store } from "@/frontend/types/core";

import { nextWebsiteAction, untrackedReason } from "./website-model";

export type WebsiteCounts = { unreadAlerts?: number; pendingTasks?: number };

/** One website: identity, status, its own key rates with counts, and ONE next action. */
export function WebsiteCard({ store, counts, onDelete }: { store: Store; counts?: WebsiteCounts; onDelete?: () => void }) {
  const summary = store.summary;
  const action = nextWebsiteAction(store, counts);
  return (
    <Card
      as="article"
      className="group relative flex h-full flex-col gap-3.5 p-4 transition-[border-color,box-shadow,transform] duration-[var(--dur-fast)] ease-[var(--ease)] hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-pop has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <WebsiteAvatar name={store.name} size="md" />
          <div className="min-w-0">
            <h2 className="truncate text-card-title font-semibold text-fg" title={store.name}>
              <Link href={`/stores/${store.id}`} className="rounded after:absolute after:inset-0 after:rounded-card after:content-[''] group-hover:text-accent-text hover:underline">{store.name}</Link>
            </h2>
            <p className="truncate text-helper text-fg-muted" title={store.domain}>{store.domain}</p>
          </div>
        </div>
        <Status kind="store" value={store.status} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-2xs font-medium text-fg-muted">
        <span className="rounded-md border border-line bg-surface-2 px-2 py-0.5">{store.marketName}</span>
        <span className="rounded-md border border-line bg-surface-2 px-2 py-0.5">{store.language.toUpperCase()}</span>
        <span className="rounded-md border border-line bg-surface-2 px-2 py-0.5">{siteTypeLabel(store.platform)}</span>
      </div>

      {summary ? (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-control border border-line/70 bg-surface-2/75 p-2.5">
            <Metric label="Mention rate" numerator={summary.mention.n} denominator={summary.mention.d} delta={{ points: pointChange(summary.mentionPrevious, summary.mention) }} />
          </div>
          <div className="rounded-control border border-line/70 bg-surface-2/75 p-2.5">
            <Metric label="Recommendation" numerator={summary.recommendation.n} denominator={summary.recommendation.d} delta={{ points: pointChange(summary.recommendationPrevious, summary.recommendation) }} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-control border border-line/70 bg-surface-2/50 p-2.5">
            <Metric label="Mention rate" naReason={untrackedReason(store)} />
          </div>
          <div className="rounded-control border border-line/70 bg-surface-2/50 p-2.5">
            <Metric label="Recommendation" naReason="Not tracked yet" />
          </div>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line/80 pt-3">
        <p className="min-w-0 truncate text-helper text-fg-muted" title={action.reason}>{action.reason}</p>
        <div className="flex shrink-0 items-center gap-1.5">
          {onDelete ? (
            <Button variant="danger-ghost" size="sm" icon="trash" onClick={onDelete} className="relative z-10">
              Delete
            </Button>
          ) : null}
          <ButtonLink href={action.href} variant="secondary" size="sm" trailingIcon="arrow-right" className="relative z-10">{action.label}</ButtonLink>
        </div>
      </div>
    </Card>
  );
}
