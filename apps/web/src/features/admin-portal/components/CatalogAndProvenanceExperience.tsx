"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BookCheck, Lock, PlusCircle, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { cn } from "@/lib/cn";
import { getServiceMode } from "@/services/service-provider";
import {
  adminProductDraftSchema,
  type AdminProductDraftInput,
} from "../model/adminPortalSchemas";
import type { AdminProvenanceTier, AdminPublicationState } from "../model/adminPortalTypes";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import {
  AdminHighRiskConfirmModal,
  type AdminHighRiskModalRequest,
} from "./AdminHighRiskConfirmModal";
import { AdminIllustrationStage } from "./AdminIllustrationStage";

const PROVENANCE_BADGE_MAP: Record<AdminProvenanceTier, { label: string; style: string }> = {
  officially_verified: {
    label: "officially_verified",
    style: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  },
  insurer_provided: {
    label: "insurer_provided",
    style: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200",
  },
  document_extracted: {
    label: "document_extracted",
    style: "bg-primary/15 text-primary dark:bg-accent/15 dark:text-accent",
  },
  indicative: {
    label: "indicative",
    style: "bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  unknown_not_verified: {
    label: "unknown_not_verified",
    style: "bg-rose-500/15 text-rose-800 dark:text-rose-200",
  },
  synthetic_demo: {
    label: "synthetic_demo",
    style: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  },
};

export function CatalogAndProvenanceExperience() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [modalRequest, setModalRequest] = useState<AdminHighRiskModalRequest | null>(null);

  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const products = useAdminPortalStore((s) => s.products);
  const createDraftProduct = useAdminPortalStore((s) => s.createDraftProduct);
  const setProductPublicationState = useAdminPortalStore((s) => s.setProductPublicationState);

  const access = resolveAdminPortalAccess({
    serviceMode: getServiceMode(),
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdminProductDraftInput>({
    resolver: zodResolver(adminProductDraftSchema),
    defaultValues: {
      productName: "",
      insurerName: "Synthetic Insurer A (Demo Only)",
      category: "pure_term",
      minEntryAge: 18,
      maxEntryAge: 65,
      minSumAssuredInr: 5_000_000,
      maxSumAssuredInr: 50_000_000,
      minTenureYears: 10,
      maxTenureYears: 35,
      indicativeAnnualPremiumInr: 18_500,
      provenanceTier: "synthetic_demo",
      publisher: "Synthetic Hackathon Fixture Registry",
      sourceUrl: "urn:navisure:synthetic:catalog",
      productVersion: "2026.2-synthetic",
      checksum: "syn-sha256-new",
    },
  });

  const handlePublishTransition = (
    productId: string,
    productName: string,
    nextState: AdminPublicationState,
  ) => {
    setModalRequest({
      title: `Change Publication -> ${nextState}`,
      targetLabel: `${productName} (${productId})`,
      impactSummary:
        "Enforces strict 6-field provenance validation before allowing catalog publication.",
      confirmButtonLabel: "Apply Publication Change",
      onConfirm: (reason) => setProductPublicationState({ productId, nextState, reason }),
    });
  };

  return (
    <div data-testid="admin-products-page" className="space-y-6">
      <AdminIllustrationStage
        variant="catalog"
        eyebrow="OPS-002 / PROD-003 · 14 Synthetic Products & 6-Tier Provenance"
        title="Product Catalog & Evidence Publication Controls"
        subtitle="Govern catalog plans, verify source checksums and URLs across all 6 provenance tiers, and enforce publication blocks on unverified (`unknown_not_verified`) products."
        actions={
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {!isAdmin && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showCreateForm ? "Close Draft Form" : "Draft New Synthetic Plan"}</span>
          </button>
        }
      />

      {showCreateForm && isAdmin && (
        <form
          onSubmit={handleSubmit((values) => {
            const res = createDraftProduct(values, "Created draft product via Admin catalog editor");
            if (res.ok) {
              reset();
              setShowCreateForm(false);
            }
          })}
          className="space-y-4 rounded-2xl border border-border/80 bg-card/95 p-6 shadow-xs"
          noValidate
        >
          <h2 className="font-display text-lg font-semibold text-foreground">
            Create Synthetic Catalog Draft
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-semibold">Product Name</span>
              <input
                type="text"
                {...register("productName")}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2"
              />
              {errors.productName && (
                <p className="text-rose-700 dark:text-rose-300">{errors.productName.message}</p>
              )}
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold">Insurer (Synthetic Label)</span>
              <input
                type="text"
                {...register("insurerName")}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold">Provenance Tier</span>
              <select
                {...register("provenanceTier")}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2"
              >
                <option value="synthetic_demo">synthetic_demo</option>
                <option value="unknown_not_verified">unknown_not_verified</option>
                <option value="indicative">indicative</option>
                <option value="document_extracted">document_extracted</option>
                <option value="insurer_provided">insurer_provided</option>
                <option value="officially_verified">officially_verified</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold">Min Entry Age</span>
              <input
                type="number"
                {...register("minEntryAge", { valueAsNumber: true })}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold">Max Entry Age</span>
              <input
                type="number"
                {...register("maxEntryAge", { valueAsNumber: true })}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2"
              />
              {errors.maxEntryAge && (
                <p className="text-rose-700 dark:text-rose-300">{errors.maxEntryAge.message}</p>
              )}
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold">Indicative Annual Premium (INR)</span>
              <input
                type="number"
                {...register("indicativeAnnualPremiumInr", { valueAsNumber: true })}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              Save Draft to Preview Catalog
            </button>
          </div>
        </form>
      )}

      {/* Managed Products & Provenance Controls */}
      <div className="grid gap-4 md:grid-cols-2">
        {products.map((prod) => {
          const prov = PROVENANCE_BADGE_MAP[prod.provenanceTier];
          return (
            <article
              key={prod.productId}
              data-testid={`admin-product-card-${prod.productId}`}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{prod.productName}</p>
                    <p className="text-xs text-muted-foreground">{prod.insurerName}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", prov.style)}>
                      {prov.label}
                    </span>
                    <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase text-foreground">
                      {prod.publicationState}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-surface/75 p-3 text-[11px] text-muted-foreground">
                  <p>
                    <strong className="text-foreground">Source:</strong> {prod.evidence.publisher} ·{" "}
                    <code>{prod.evidence.productVersion}</code>
                  </p>
                  <p className="mt-0.5 truncate">
                    <strong className="text-foreground">Checksum:</strong>{" "}
                    <code>{prod.evidence.checksum ?? "missing"}</code>
                  </p>
                </div>

                {prod.provenanceTier === "unknown_not_verified" && (
                  <p className="flex items-center gap-1 text-[11px] font-medium text-rose-800 dark:text-rose-200">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>Publication locked until verified provenance replaces `unknown_not_verified`.</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <button
                  type="button"
                  data-testid={`publish-product-${prod.productId}`}
                  disabled={!isAdmin || prod.publicationState === "published_demo"}
                  onClick={() =>
                    handlePublishTransition(prod.productId, prod.productName, "published_demo")
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {!isAdmin && <Lock className="h-3 w-3" aria-hidden="true" />}
                  <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Publish Demo</span>
                </button>
                <button
                  type="button"
                  disabled={!isAdmin || prod.publicationState === "unpublished"}
                  onClick={() =>
                    handlePublishTransition(prod.productId, prod.productName, "unpublished")
                  }
                  className="rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Unpublish
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <AdminHighRiskConfirmModal request={modalRequest} onClose={() => setModalRequest(null)} />
    </div>
  );
}
