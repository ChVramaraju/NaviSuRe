"use client";

import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Lock,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { supplementalAmountFieldSchema } from "../../model/financialIntelligenceSchemas";
import type {
  EngineFieldStatus,
  HydratedCustomerEngineDraft,
  SupplementalEngineInputs,
} from "../../model/financialIntelligenceTypes";
import { SUPPLEMENTAL_FIELD_METADATA } from "../../model/hydrateCustomerEngineDraft";
import {
  formatTypedFieldValue,
  getEngineStatusBadgeMeta,
} from "../../utils/formatFinancialDisplay";

interface MissingDataAndConsentCardProps {
  draft: HydratedCustomerEngineDraft;
  supplementalInputs: SupplementalEngineInputs;
  onUpdateSupplemental: (patch: Partial<SupplementalEngineInputs>) => void;
}

export function MissingDataAndConsentCard({
  draft,
  supplementalInputs,
  onUpdateSupplemental,
}: MissingDataAndConsentCardProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});

  const reusedRows = [
    {
      label: "Age & Retirement Horizon",
      value: `${formatTypedFieldValue(draft.reusedFromF4AndF2C.ageYears, "years")} (Retire at ${draft.reusedFromF4AndF2C.retirementAge})`,
      status: draft.reusedFromF4AndF2C.ageYears.status,
    },
    {
      label: "Marital Status & Dependents",
      value: `${formatTypedFieldValue(draft.reusedFromF4AndF2C.maritalStatus)} · Dependents: ${formatTypedFieldValue(draft.reusedFromF4AndF2C.dependentCount)}`,
      status: draft.reusedFromF4AndF2C.dependentCount.status,
    },
    {
      label: "Monthly Income",
      value: formatTypedFieldValue(
        draft.reusedFromF4AndF2C.monthlyIncomeInr,
        "currency",
      ),
      status: draft.reusedFromF4AndF2C.monthlyIncomeInr.status,
    },
    {
      label: "Monthly Household Expenses",
      value: formatTypedFieldValue(
        draft.reusedFromF4AndF2C.monthlyHouseholdExpensesInr,
        "currency",
      ),
      status: draft.reusedFromF4AndF2C.monthlyHouseholdExpensesInr.status,
    },
    {
      label: "Outstanding Loan Balance",
      value: formatTypedFieldValue(
        draft.reusedFromF4AndF2C.outstandingLoanBalanceInr,
        "currency",
      ),
      status: draft.reusedFromF4AndF2C.outstandingLoanBalanceInr.status,
    },
    {
      label: "Existing Combined Life Cover",
      value: formatTypedFieldValue(
        draft.reusedFromF4AndF2C.existingCombinedCoverInr,
        "currency",
      ),
      status: draft.reusedFromF4AndF2C.existingCombinedCoverInr.status,
    },
  ];

  const handleFieldStatusChange = (
    key: keyof SupplementalEngineInputs,
    nextStatus: EngineFieldStatus,
  ) => {
    const current = supplementalInputs[key];
    const nextValue =
      nextStatus === "known"
        ? current.value ?? 0
        : nextStatus === "zero"
          ? 0
          : null;

    const validation = supplementalAmountFieldSchema.safeParse({
      value: nextValue,
      status: nextStatus,
    });
    if (!validation.success) {
      setFieldErrors((prev) => ({
        ...prev,
        [key]: validation.error.issues[0]?.message ?? "Invalid value",
      }));
      return;
    }

    setFieldErrors((prev) => ({ ...prev, [key]: null }));
    onUpdateSupplemental({
      [key]: { value: nextValue, status: nextStatus },
    });
  };

  const handleFieldAmountChange = (
    key: keyof SupplementalEngineInputs,
    rawText: string,
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setFieldErrors((prev) => ({
        ...prev,
        [key]: "Enter a numeric INR amount or switch status to Explicit Zero / Unknown.",
      }));
      return;
    }
    const parsed = Number(trimmed);
    const validation = supplementalAmountFieldSchema.safeParse({
      value: parsed,
      status: "known",
    });
    if (!validation.success) {
      setFieldErrors((prev) => ({
        ...prev,
        [key]: validation.error.issues[0]?.message ?? "Enter a valid non-negative INR amount.",
      }));
      return;
    }
    setFieldErrors((prev) => ({ ...prev, [key]: null }));
    onUpdateSupplemental({
      [key]: { value: parsed, status: "known" },
    });
  };

  return (
    <section
      aria-labelledby="data-hydration-heading"
      data-testid="missing-data-and-consent-card"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      {/* Consent Paused Guardrail */}
      {!draft.consentGuard.allowed ? (
        <div
          role="alert"
          data-testid="financial-consent-paused-banner"
          className="mb-5 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-xs sm:text-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  Financial Analysis Consent Paused
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  {draft.consentGuard.message} Previously cached financial analysis views have been cleared from display while consent is disabled.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link
                href="/settings/privacy"
                data-testid="consent-recovery-privacy-link"
                className="inline-flex h-9 items-center rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Manage in Privacy Settings
              </Link>
              <Link
                href="/onboarding/consent"
                className="inline-flex h-9 items-center rounded-full border border-border-interactive bg-surface px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
              >
                Consent Preferences
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div
          data-testid="financial-consent-active-strip"
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-interactive/55 bg-surface/85 px-4 py-2.5 text-xs"
        >
          <span className="inline-flex items-center gap-2 font-medium text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            Financial Analysis consent granted — outputs strictly scoped to approved purposes.
          </span>
          <Link
            href="/settings/privacy"
            className="font-semibold text-primary underline-offset-4 hover:underline dark:text-accent"
          >
            Review Privacy Settings
          </Link>
        </div>
      )}

      {/* Hydration Summary from Frozen F4 + F2-C */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="data-hydration-heading"
              className="font-serif text-lg font-semibold text-foreground sm:text-xl"
            >
              Reused Onboarding & Account Context
            </h2>
            <StatusBadge
              tone={
                draft.sourceOrigin === "session_onboarding" ? "success" : "warning"
              }
              data-testid="draft-source-badge"
            >
              {draft.sourceLabel}
            </StatusBadge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Hydrated directly from your F4 Guided Onboarding ({draft.onboardingAddressedCount}/
            {draft.onboardingTotalCount} fields addressed) and F2-C Account Settings without asking duplicate questions.
          </p>
        </div>

        <Link
          href="/onboarding"
          className="inline-flex h-9 shrink-0 items-center rounded-full border border-border-interactive bg-surface px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
        >
          Edit Onboarding Details
        </Link>
      </div>

      {/* Reused Fields Read-Only Snapshot */}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {reusedRows.map((row) => {
          const meta = getEngineStatusBadgeMeta(row.status);
          return (
            <li
              key={row.label}
              className="rounded-xl border border-border-interactive/50 bg-surface/90 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {row.label}
                </span>
                <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-foreground sm:text-sm">
                {row.value}
              </p>
            </li>
          );
        })}
      </ul>

      {/* Unknown vs Missing Summary */}
      {(draft.unknownFields.length > 0 || draft.missingOrIncompleteFields.length > 0) && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border-interactive/50 bg-elevated/60 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Explicitly Unknown Inputs ({draft.unknownFields.length})
            </p>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {draft.unknownFields.length > 0
                ? `${draft.unknownFields.join(", ")} — preserved as Unknown and never converted to ₹0.`
                : "No unknown fields."}
            </p>
          </div>
          <div className="rounded-xl border border-border-interactive/50 bg-elevated/60 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Not Yet Provided ({draft.missingOrIncompleteFields.length})
            </p>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {draft.missingOrIncompleteFields.length > 0
                ? draft.missingOrIncompleteFields.join(", ")
                : "All core onboarding fields populated."}
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Supplemental Engine-Only Inputs Drawer */}
      <div className="mt-5 rounded-xl border border-border-interactive/60 bg-surface/95">
        <button
          type="button"
          onClick={() => setDrawerOpen((prev) => !prev)}
          aria-expanded={drawerOpen}
          aria-controls="supplemental-engine-inputs-drawer"
          data-testid="toggle-supplemental-inputs-btn"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-elevated/60"
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <div>
              <span className="block text-sm font-semibold text-foreground">
                Supplemental Engine Inputs (6 Engine-Only Details)
              </span>
              <span className="block text-xs text-muted-foreground">
                Separate liquid savings, illiquid property, milestone targets, annual budget, and personal vs. employer cover.
              </span>
            </div>
          </div>
          {drawerOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
        </button>

        {drawerOpen ? (
          <div
            id="supplemental-engine-inputs-drawer"
            data-testid="supplemental-engine-inputs-drawer"
            className="border-t border-border-interactive/50 p-4"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {SUPPLEMENTAL_FIELD_METADATA.map((descriptor) => {
                const state = supplementalInputs[descriptor.key];
                const error = fieldErrors[descriptor.key];
                const inputId = `supp-input-${descriptor.key}`;
                const statusId = `supp-status-${descriptor.key}`;
                return (
                  <div
                    key={descriptor.key}
                    className="rounded-xl border border-border-interactive/55 bg-card p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={inputId}
                        className="text-xs font-semibold text-foreground"
                      >
                        {descriptor.label}
                      </label>
                      {descriptor.excludedFromLiquidOffset ? (
                        <StatusBadge tone="neutral">
                          Excluded from Liquid Offset
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {descriptor.whyRequested}
                    </p>

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <select
                        id={statusId}
                        aria-label={`${descriptor.label} value status`}
                        value={state.status}
                        onChange={(event) =>
                          handleFieldStatusChange(
                            descriptor.key,
                            event.target.value as EngineFieldStatus,
                          )
                        }
                        data-testid={`supp-status-${descriptor.key}`}
                        className="h-9 rounded-lg border border-border-interactive bg-surface px-2.5 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)]"
                      >
                        <option value="known">Known Value</option>
                        {descriptor.allowsZero ? (
                          <option value="zero">Explicitly ₹0</option>
                        ) : null}
                        {descriptor.allowsUnknown ? (
                          <option value="unknown">Unknown</option>
                        ) : null}
                        <option value="not_provided">Not Provided</option>
                      </select>

                      <input
                        id={inputId}
                        type="number"
                        min={0}
                        step={5000}
                        disabled={state.status !== "known"}
                        value={state.status === "known" && state.value !== null ? state.value : ""}
                        placeholder={
                          state.status === "zero"
                            ? "₹0 explicitly confirmed"
                            : state.status === "unknown"
                              ? "Unknown (not ₹0)"
                              : "Amount in INR"
                        }
                        onChange={(event) =>
                          handleFieldAmountChange(descriptor.key, event.target.value)
                        }
                        data-testid={`supp-amount-${descriptor.key}`}
                        className="h-9 flex-1 rounded-lg border border-border-interactive bg-surface px-3 text-xs font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)]"
                      />
                    </div>

                    {error ? (
                      <p
                        role="alert"
                        className="mt-2 flex items-center gap-1 text-[11px] font-medium text-rose-700 dark:text-rose-300"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{error}</span>
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
