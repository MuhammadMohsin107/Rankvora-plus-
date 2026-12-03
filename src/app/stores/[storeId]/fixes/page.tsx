import { Suspense } from "react";

import { PageFallback } from "@/frontend/components/shell/page-fallback";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/frontend/components/shell/page-header";
import { FindingsInbox } from "@/frontend/features/fixes/findings-inbox";
import { FixesEmpty } from "@/frontend/features/fixes/fixes-empty";
import { FixesTabs } from "@/frontend/features/fixes/fixes-tabs";
import { getStore, storeIds } from "@/frontend/services/core";
import { getActor, getFixesSetup, listFindingRows, listTaskSummaries } from "@/frontend/services/fixes";

export const metadata: Metadata = { title: "Fixes" };

export async function generateStaticParams() {
  return storeIds();
}

async function FixesInboxPageContent(props: PageProps<"/stores/[storeId]/fixes">) {
  const { storeId } = await props.params;
  const store = await getStore(storeId);
  if (!store) notFound();

  const [rows, tasks, setup, actor] = await Promise.all([listFindingRows(storeId), listTaskSummaries(storeId), getFixesSetup(storeId), getActor()]);
  const tabs = <FixesTabs storeId={storeId} findings={rows.length} tasks={tasks} />;

  if (rows.length === 0) {
    return (
      <>
        <PageHeader title="Fixes" tabs={tabs} />
        <FixesEmpty storeId={storeId} kind="findings" hasAiPlatform={setup.hasAiPlatform} hasFindings={false} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Fixes" tabs={tabs} />
      <FindingsInbox storeId={storeId} rows={rows} tasks={tasks} actorName={actor.name} />
    </>
  );
}

export default function FixesInboxPage(props: PageProps<"/stores/[storeId]/fixes">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <FixesInboxPageContent {...props} />
    </Suspense>
  );
}
