import { Suspense } from "react";

import type { Metadata } from "next";

import { PageFallback } from "@/frontend/components/shell/page-fallback";
import { SchedulesTable } from "@/frontend/features/monitoring/schedules-table";
import { storeIds } from "@/frontend/services/core";

export const metadata: Metadata = { title: "Schedules" };

export async function generateStaticParams() {
  return storeIds();
}

export default function SchedulesPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <SchedulesTable />
    </Suspense>
  );
}
