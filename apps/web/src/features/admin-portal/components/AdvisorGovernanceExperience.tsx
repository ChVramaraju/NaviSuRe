"use client";

import { BadgeCheck, CheckSquare, Lock, Search, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { getServiceMode } from "@/services/service-provider";
import type { AdminAdvisorLifecycleStage } from "../model/adminPortalTypes";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import {
  AdminHighRiskConfirmModal,
  type AdminHighRiskModalRequest,
} from "./AdminHighRiskConfirmModal";
import { AdminIllustrationStage } from "./AdminIllustrationStage";
import { AdvisorVerificationPipelineDiagram } from "./AdminSystemDiagrams";

export function AdvisorGovernanceExperience() {
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | AdminAdvisorLifecycleStage>("all");
  const [selectedAdvisorId, setSelectedAdvisorId] = useState("syn-adv-14");
  const [modalRequest, setModalRequest] = useState<AdminHighRiskModalRequest | null>(null);

  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const advisors = useAdminPortalStore((s) => s.advisors);
  const toggleAdvisorChecklistReviewed = useAdminPortalStore(
    (s) => s.toggleAdvisorChecklistReviewed,
  );
  const transitionAdvisorStatus = useAdminPortalStore((s) => s.transitionAdvisorStatus);

  const access = resolveAdminPortalAccess({
    serviceMode: getServiceMode(),
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isPlatformAdmin = access.allowed && access.role === "admin";

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return advisors.filter((adv) => {
      if (stageFilter !== "all" && adv.verificationStage !== stageFilter) return false;
      if (!q) return true;
      return (
        adv.fullName.toLowerCase().includes(q) ||
        adv.cityRegion.toLowerCase().includes(q) ||
        adv.credentialReference.toLowerCase().includes(q)
      );
    });
  }, [advisors, searchQuery, stageFilter]);

  const activeAdvisor =
    advisors.find((a) => a.advisorId === selectedAdvisorId) ?? filtered[0] ?? null;

  const openTransitionModal = (
    advisorId: string,
    fullName: string,
    nextStage: "verified" | "rejected" | "suspended",
  ) => {
    setModalRequest({
      title:
        nextStage === "verified"
          ? "Approve & Verify Advisor"
          : nextStage === "rejected"
            ? "Reject Advisor Verification"
            : "Suspend Verified Advisor",
      targetLabel: `${fullName} (${advisorId})`,
      impactSummary:
        nextStage === "verified"
          ? "Marks advisor Verified and unlocks public directory booking slots in Customer Discovery."
          : "Blocks public customer bookings immediately and flags any active appointments for reassignment.",
      confirmButtonLabel:
        nextStage === "verified"
          ? "Confirm Verification"
          : nextStage === "rejected"
            ? "Confirm Rejection"
            : "Confirm Suspension",
      onConfirm: (reason) =>
        transitionAdvisorStatus({ advisorId, nextStage, reason }),
    });
  };

  return (
    <div data-testid="admin-advisors-page" className="space-y-6">
      <AdminIllustrationStage
        variant="advisors"
        eyebrow="OPS-002 · Credential Review & Lifecycle Authority"
        title="Advisor Governance & Verification Queue"
        subtitle="Inspect onboarding credentials, track Operations review checklists, and enforce authoritative Admin verification, suspension, or reinstatement with mandatory audit logging."
      />

      <AdvisorVerificationPipelineDiagram advisors={advisors} />

      {/* Search & Stage Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/92 p-4 backdrop-blur-[2px]">
        <label className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search advisors"
            placeholder="Search advisor name, city, or demo reference..."
            className="w-full rounded-xl border border-border-interactive bg-surface py-2 pr-3 pl-9 text-xs text-foreground"
          />
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by verification stage">
          {(["all", "pending_admin_review", "verified", "suspended", "rejected"] as const).map(
            (key) => (
              <button
                key={key}
                type="button"
                aria-pressed={stageFilter === key}
                onClick={() => setStageFilter(key)}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                  stageFilter === key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-surface text-foreground",
                )}
              >
                {key.replace(/_/g, " ")}
              </button>
            ),
          )}
        </div>
      </div>

      {/* Directory List + Dossier Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-6">
          {filtered.map((adv) => (
            <article
              key={adv.advisorId}
              data-testid={`admin-advisor-row-${adv.advisorId}`}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/92 p-4 shadow-xs transition-colors",
                activeAdvisor?.advisorId === adv.advisorId
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-border",
              )}
            >
              <div>
                <p className="text-sm font-semibold text-foreground">{adv.fullName}</p>
                <p className="text-xs text-muted-foreground">
                  {adv.cityRegion} · {adv.yearsExperience} yrs · Ref:{" "}
                  <code>{adv.credentialReference}</code>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                    adv.verificationStage === "verified"
                      ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                      : adv.verificationStage === "pending_admin_review"
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-200"
                        : "bg-rose-500/15 text-rose-800 dark:text-rose-200",
                  )}
                >
                  {adv.verificationStage.replace(/_/g, " ")}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedAdvisorId(adv.advisorId)}
                  className="rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card"
                >
                  Inspect Dossier
                </button>
              </div>
            </article>
          ))}
        </div>

        <aside
          data-testid="admin-advisor-dossier"
          className="space-y-4 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px] lg:col-span-6"
        >
          {activeAdvisor ? (
            <>
              <div className="border-b border-border pb-3">
                <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
                  Verification Dossier ({activeAdvisor.advisorId})
                </p>
                <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
                  {activeAdvisor.fullName}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activeAdvisor.contactEmail} · {activeAdvisor.cityRegion}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-surface/80 p-3.5 text-xs">
                <p>
                  <strong className="text-foreground">Demo Credential Reference:</strong>{" "}
                  <code>{activeAdvisor.credentialReference}</code> (Real IRDAI registry API connects
                  Stage 8)
                </p>
                <p>
                  <strong className="text-foreground">Specializations:</strong>{" "}
                  {activeAdvisor.specializations.join(", ")}
                </p>
                <p>
                  <strong className="text-foreground">Languages:</strong>{" "}
                  {activeAdvisor.languages.join(", ").toUpperCase()}
                </p>
                <p className="text-muted-foreground">{activeAdvisor.syntheticBio}</p>
              </div>

              <button
                type="button"
                onClick={() => toggleAdvisorChecklistReviewed(activeAdvisor.advisorId)}
                className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-surface px-3.5 py-2 text-xs font-medium text-foreground"
              >
                <CheckSquare className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  {activeAdvisor.checklistReviewed
                    ? "Checklist Reviewed (Verified By Ops/Admin)"
                    : "Mark Credential Checklist Reviewed"}
                </span>
              </button>

              {activeAdvisor.lastDecisionReason && (
                <p className="rounded-xl border border-border bg-surface/70 p-3 text-xs text-muted-foreground">
                  <strong className="text-foreground">Latest Governance Note:</strong>{" "}
                  {activeAdvisor.lastDecisionReason}
                </p>
              )}

              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <button
                  type="button"
                  data-testid="admin-approve-advisor-btn"
                  disabled={!isPlatformAdmin || activeAdvisor.verificationStage === "verified"}
                  onClick={() =>
                    openTransitionModal(
                      activeAdvisor.advisorId,
                      activeAdvisor.fullName,
                      "verified",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {!isPlatformAdmin && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {activeAdvisor.verificationStage === "suspended"
                      ? "Reinstate Advisor"
                      : "Approve & Verify"}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="admin-reject-advisor-btn"
                  disabled={!isPlatformAdmin}
                  onClick={() =>
                    openTransitionModal(
                      activeAdvisor.advisorId,
                      activeAdvisor.fullName,
                      "rejected",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-800 disabled:cursor-not-allowed disabled:opacity-50 dark:text-rose-200"
                >
                  {!isPlatformAdmin && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reject</span>
                </button>

                <button
                  type="button"
                  data-testid="admin-suspend-advisor-btn"
                  disabled={!isPlatformAdmin || activeAdvisor.verificationStage === "suspended"}
                  onClick={() =>
                    openTransitionModal(
                      activeAdvisor.advisorId,
                      activeAdvisor.fullName,
                      "suspended",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-amber-200"
                >
                  {!isPlatformAdmin && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>Suspend</span>
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No advisor matched your search filter.</p>
          )}
        </aside>
      </div>

      <AdminHighRiskConfirmModal request={modalRequest} onClose={() => setModalRequest(null)} />
    </div>
  );
}
