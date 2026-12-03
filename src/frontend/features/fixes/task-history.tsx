import { Card, CardBody } from "@/frontend/components/ui/card";
import type { IconName } from "@/frontend/components/ui/icon";
import { Timeline } from "@/frontend/components/ui/misc";
import { formatDateTime } from "@/frontend/lib/format";
import type { Tone } from "@/frontend/lib/status";
import type { HistoryEvent, HistoryKind } from "@/frontend/types/fixes";

export const HISTORY_VIEW: Record<HistoryKind, { icon: IconName; tone: Tone }> = {
  created: { icon: "circle-dot", tone: "accent" },
  draft: { icon: "file-text", tone: "info" },
  approval: { icon: "check-circle", tone: "success" },
  execution: { icon: "bolt", tone: "accent" },
  verification: { icon: "shield-check", tone: "success" },
  rollback: { icon: "undo", tone: "warning" },
  status: { icon: "circle", tone: "neutral" },
};

/** Drafts, approvals, executions, verifications and rollbacks in order, newest first. */
export function TaskHistoryTab({ events }: { events: HistoryEvent[] }) {
  const ordered = [...events].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <Card>
      <CardBody>
        <Timeline
          items={ordered.map((event) => ({
            id: event.id,
            icon: HISTORY_VIEW[event.kind].icon,
            tone: HISTORY_VIEW[event.kind].tone,
            title: event.title,
            time: formatDateTime(event.at),
            meta: (
              <>
                {event.actor}
                {event.detail ? <span> · {event.detail}</span> : null}
              </>
            ),
          }))}
        />
      </CardBody>
    </Card>
  );
}
