import { Suspense } from "react";

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageFallback } from "@/frontend/components/shell/page-fallback";
import { NoSchedules } from "@/frontend/features/monitoring/no-schedules";
import { UsageView } from "@/frontend/features/monitoring/usage-view";
import { getStore, storeIds } from "@/frontend/services/core";
import { getUsage } from "@/frontend/services/monitoring";

export const metadata: Metadata = { title: "Usage" };

export async function generateStaticParams() {
  return storeIds();
}

async function UsagePageContent(props: PageProps<"/stores/[storeId]/monitoring/usage">) {
  const { storeId } = await props.params;
  const store = await getStore(storeId);
  if (!store) notFound();
  const usage = await getUsage(storeId);
  if (!usage) return <NoSchedules />;
  return <UsageView usage={usage} />;
}

export default function UsagePage(props: PageProps<"/stores/[storeId]/monitoring/usage">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <UsagePageContent {...props} />
    </Suspense>
  );
}
