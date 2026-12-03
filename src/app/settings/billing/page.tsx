import type { Metadata } from "next";

import { DemoBadge } from "@/frontend/components/ui/demo";
import { BillingView } from "@/frontend/features/settings/billing-view";
import { PageHeader } from "@/frontend/components/shell/page-header";
import { getOrganization, listStores } from "@/frontend/services/core";
import { getBillingBase, listPromptCountRows } from "@/frontend/services/settings";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  const [base, stores, promptRows, org] = await Promise.all([getBillingBase(), listStores(), listPromptCountRows(), getOrganization()]);
  return (
    <>
      <PageHeader
        title="Billing"
        meta={
          <>
            <DemoBadge>Demo</DemoBadge>
            <DemoBadge>No real payments</DemoBadge>
          </>
        }
      />
      <BillingView base={base} stores={stores} promptRows={promptRows} organization={org.name} />
    </>
  );
}
