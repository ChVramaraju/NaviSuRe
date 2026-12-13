"use client";

import type { ConsentPurpose } from "@navisure/shared-types";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { CONSENT_CATALOG_ITEMS } from "@/features/customer/model/customerSettingsSchemas";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useHydratedDiscoveryContext } from "../hooks/useHydratedDiscoveryContext";

export interface D2ConsentGateCardProps {
  title: string;
  description: string;
  requiredPurposes: ConsentPurpose[];
  serviceMode: "mock" | "live";
  testId?: string;
}

/**
 * Granular D2 Option A consent gate card:
 * Displays per-purpose authorization state independently (never blanket consent),
 * provides direct links to /settings/privacy & /onboarding/consent, and allows
 * explicit user opt-in directly via the shared Customer Workspace Store.
 */
export function D2ConsentGateCard({
  title,
  description,
  requiredPurposes,
  serviceMode,
  testId = "d2-consent-gate-card",
}: D2ConsentGateCardProps) {
  const { consents } = useHydratedDiscoveryContext();
  const toggleConsentPurpose = useCustomerWorkspaceStore((s) => s.toggleConsentPurpose);
  const saveConsents = useCustomerWorkspaceStore((s) => s.saveConsents);
  const setPlatformAcknowledged = useCustomerWorkspaceStore((s) => s.setPlatformAcknowledged);
  const platformAcknowledged = useCustomerWorkspaceStore((s) => s.platformAcknowledged);
  const [busyPurpose, setBusyPurpose] = useState<ConsentPurpose | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const missingPurposes = requiredPurposes.filter(
    (purpose) => !consents.find((c) => c.purpose === purpose)?.granted,
  );

  if (missingPurposes.length === 0) {
    return (
      <div
        data-testid={`${testId}-active`}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-700/25 bg-card/85 px-4 py-3 text-xs shadow-xs dark:border-emerald-400/25"
      >
        <div className="flex items-center gap-2.5">
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--nsr-success-text)]"
            aria-hidden="true"
          />
          <span className="font-medium text-foreground">
            Required D2 granular consent active ({requiredPurposes.join(" + ").replaceAll("_", " ")}).
            Revocation in Privacy immediately pauses processing and clears cached outputs.
          </span>
        </div>
        <Link
          href="/settings/privacy"
          className="font-semibold text-primary underline underline-offset-2 hover:opacity-80 dark:text-accent"
        >
          Manage in Privacy Rights
        </Link>
      </div>
    );
  }

  const handleGrantPurpose = async (purpose: ConsentPurpose) => {
    setBusyPurpose(purpose);
    setStatusFeedback(null);
    const currentlyGranted = consents.find((c) => c.purpose === purpose)?.granted;
    if (!currentlyGranted) {
      toggleConsentPurpose(purpose);
    }
    if (!platformAcknowledged) {
      setPlatformAcknowledged(true);
    }
    await saveConsents({ serviceMode });
    setBusyPurpose(null);
    setStatusFeedback(
      serviceMode === "mock"
        ? `Granted '${purpose.replaceAll("_", " ")}' for this Local Preview session.`
        : `Submitted '${purpose.replaceAll("_", " ")}' consent update.`,
    );
  };

  return (
    <section
      aria-label={title}
      data-testid={testId}
      className="rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-card/95 p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--nsr-warning-bg)] text-[var(--nsr-warning-text)]">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-medium text-foreground">{title}</h2>
              <StatusBadge tone="warning">Granular D2 Consent Required</StatusBadge>
            </div>
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/onboarding/consent"
            className="font-semibold text-primary underline underline-offset-2 dark:text-accent"
          >
            Consent Checklist
          </Link>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <Link
            href="/settings/privacy"
            className="font-semibold text-primary underline underline-offset-2 dark:text-accent"
          >
            Privacy &amp; Ledger
          </Link>
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {requiredPurposes.map((purpose) => {
          const record = consents.find((c) => c.purpose === purpose);
          const descriptor = CONSENT_CATALOG_ITEMS.find((c) => c.purpose === purpose);
          const granted = Boolean(record?.granted);

          return (
            <div
              key={purpose}
              data-testid={`consent-gate-item-${purpose}`}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface/85 p-3.5 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {descriptor?.title ?? purpose}
                  </span>
                  <StatusBadge tone={granted ? "success" : "neutral"}>
                    {granted ? "Granted" : "Paused"}
                  </StatusBadge>
                </div>
                <p className="leading-relaxed text-muted-foreground">
                  {descriptor?.enablesSummary ?? record?.explanation}
                </p>
              </div>

              {!granted ? (
                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                    <span>Default Off · Independent toggle</span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyPurpose === purpose}
                    data-testid={`grant-consent-${purpose}`}
                    onClick={() => void handleGrantPurpose(purpose)}
                  >
                    {busyPurpose === purpose ? "Granting..." : "Grant Independently"}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {statusFeedback ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--nsr-warning-text)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusFeedback}</span>
        </p>
      ) : null}
    </section>
  );
}
