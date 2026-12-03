import type { Metadata } from "next";

import { PageHeader } from "@/frontend/components/shell/page-header";
import { DemoBadge } from "@/frontend/components/ui/demo";
import { ProvidersView } from "@/frontend/features/settings/providers-view";
import { listProviderConnections } from "@/frontend/services/settings";

export const metadata: Metadata = { title: "Integrations" };

export default async function IntegrationsPage() {
  const providers = await listProviderConnections();
  return (
    <>
      <PageHeader title="Integrations" meta={<DemoBadge />} />
      <ProvidersView providers={providers} />
    </>
  );
}
