import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductCatalogExperience } from "@/features/insurance-discovery/components/ProductCatalogExperience";
import { getServiceMode } from "@/services/service-provider";
import { getServerNaviSureService } from "@/services/server-service-provider";

export const metadata: Metadata = {
  title: "Insurance Product Catalogue | NaviSuRe",
  description:
    "Browse life protection plans, compare categories, inspect transparent exclusions and provenance, and build a shortlist.",
};

export default async function ProductsPage() {
  const service = getServerNaviSureService();
  const serviceMode = getServiceMode();
  const session = await service.getCurrentSession().catch(() => null);

  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-xs text-muted-foreground">
          Loading NaviSuRe insurance catalogue...
        </div>
      }
    >
      <ProductCatalogExperience
        serviceMode={serviceMode}
        hasLiveAuthSession={Boolean(session)}
      />
    </Suspense>
  );
}
