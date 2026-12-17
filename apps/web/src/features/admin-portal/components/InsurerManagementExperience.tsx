"use client";

import { Building2, Lock, PauseCircle } from "lucide-react";
import { useState } from "react";
import { getServiceMode } from "@/services/service-provider";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import {
  AdminHighRiskConfirmModal,
  type AdminHighRiskModalRequest,
} from "./AdminHighRiskConfirmModal";

export function InsurerManagementExperience() {
  const [modalRequest, setModalRequest] = useState<AdminHighRiskModalRequest | null>(null);
  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const insurers = useAdminPortalStore((s) => s.insurers);
  const toggleInsurerHold = useAdminPortalStore((s) => s.toggleInsurerHold);

  const access = resolveAdminPortalAccess({
    serviceMode: getServiceMode(),
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";

  return (
    <div data-testid="admin-insurers-page" className="space-y-6">
      <header className="rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          OPS-002 · Insurer Readiness Registry & Partner Boundaries
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Insurance Company Management
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Tracks 5 official Indian insurer integration slots (all pending Stage 4 partner/brochure
          verification — zero live partnership claims) alongside 5 isolated Synthetic Demo insurers.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {insurers.map((ins) => (
          <article
            key={ins.insurerId}
            className="flex flex-col justify-between gap-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Building2 className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                  <span>{ins.displayName}</span>
                </p>
                <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                  {ins.category === "official_indian_insurer"
                    ? "Official Indian Life Insurer"
                    : ins.category === "india_readiness_slot"
                      ? "India Readiness Slot"
                      : "Synthetic Demo Fixture"}
                </span>
              </div>
              <p className="text-xs text-primary dark:text-accent">{ins.regulatoryRef}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{ins.freshnessNote}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <span className="text-[11px] font-medium text-foreground">
                Status:{" "}
                {ins.maintenanceHold
                  ? "Maintenance Hold Active"
                  : ins.readinessState.replace(/_/g, " ")}
              </span>

              <button
                type="button"
                disabled={!isAdmin}
                onClick={() =>
                  setModalRequest({
                    title: ins.maintenanceHold
                      ? "Release Insurer Maintenance Hold"
                      : "Place Insurer on Maintenance Hold",
                    targetLabel: ins.displayName,
                    impactSummary:
                      "Updates insurer operational readiness hold state and records a governance audit entry.",
                    confirmButtonLabel: "Confirm Hold Update",
                    onConfirm: (reason) => toggleInsurerHold(ins.insurerId, reason),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!isAdmin && <Lock className="h-3 w-3" aria-hidden="true" />}
                <PauseCircle className="h-3.5 w-3.5 text-primary dark:text-accent" />
                <span>{ins.maintenanceHold ? "Release Hold" : "Place Hold"}</span>
              </button>
            </div>
          </article>
        ))}
      </div>

      <AdminHighRiskConfirmModal request={modalRequest} onClose={() => setModalRequest(null)} />
    </div>
  );
}
