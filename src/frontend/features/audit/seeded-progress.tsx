"use client";

import { useMemo } from "react";

import { Callout } from "@/frontend/components/ui/card";
import type { AuditDetail, AuditRow } from "@/frontend/types/audit";

import { InProgressOverview } from "./in-progress-overview";
import { useAudits } from "./use-audits";

/**
 * Progress of a seeded audit that is still running (a frozen snapshot of the demo). Pause and Cancel from the header
 * still change its state: cancelling shows what was kept, and no snapshot exists.
 */
export function SeededProgress({ storeId, row, audit, channelLabelText }: { storeId: string; row: AuditRow; audit: AuditDetail; channelLabelText: string }) {
  const seeds = useMemo(() => [row], [row]);
  const { live } = useAudits(storeId, seeds);
  const current = live.find((r) => r.id === row.id) ?? row;
  if (current.status === "cancelled") {
    const kept = audit.succeededJobs + audit.failedJobs;
    return (
      <Callout tone="neutral" title="Cancelled">
        Stopped after {kept} of {audit.plannedJobs} requests and {audit.pages?.n ?? 0} pages. Kept as a partial result.
      </Callout>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {current.paused ? <Callout tone="warning" title="Paused" /> : null}
      <InProgressOverview audit={audit} channelLabelText={channelLabelText} />
    </div>
  );
}
