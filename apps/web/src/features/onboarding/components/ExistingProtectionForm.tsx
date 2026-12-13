"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, CheckCircle2, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  existingProtectionFormSchema,
  parseNonNegativeInr,
  POLICY_STATUS_OPTIONS,
  type ExistingProtectionFormValues,
} from "../model/onboardingF4CSchemas";
import {
  formatInrAmount,
  type OnboardingFieldStatus,
  type SharedOnboardingRecord,
} from "../model/onboardingState";

export interface ExistingProtectionFormProps {
  protection: SharedOnboardingRecord["protection"];
  onBackCategory: () => void;
  onSaveProtection: (
    updates: Partial<{
      hasIndividualLifeInsurance: { value: boolean | null; status: OnboardingFieldStatus };
      hasEmployerLifeInsurance: { value: boolean | null; status: OnboardingFieldStatus };
      approximateCoverageAmountInr: { value: number | null; status: OnboardingFieldStatus };
      policyStatus: { value: string | null; status: OnboardingFieldStatus };
    }>,
    advanceToReview?: boolean,
  ) => void;
}

function buildDefaults(
  prot: SharedOnboardingRecord["protection"],
): ExistingProtectionFormValues {
  const ind: ExistingProtectionFormValues["individualCoverStatus"] =
    prot.hasIndividualLifeInsurance.status === "unknown"
      ? "unknown"
      : prot.hasIndividualLifeInsurance.status === "known" &&
          prot.hasIndividualLifeInsurance.value === true
        ? "yes"
        : "no";

  const emp: ExistingProtectionFormValues["employerCoverStatus"] =
    prot.hasEmployerLifeInsurance.status === "unknown"
      ? "unknown"
      : prot.hasEmployerLifeInsurance.status === "known" &&
          prot.hasEmployerLifeInsurance.value === true
        ? "yes"
        : "no";

  const covMode: ExistingProtectionFormValues["coverageAmountMode"] =
    prot.approximateCoverageAmountInr.status === "zero"
      ? "zero"
      : prot.approximateCoverageAmountInr.status === "unknown"
        ? "unknown"
        : ind === "no" && emp === "no" && prot.approximateCoverageAmountInr.status === "not_provided"
          ? "zero"
          : "known";

  const policyMode: ExistingProtectionFormValues["policyStatusMode"] =
    prot.policyStatus.status === "unknown"
      ? "unknown"
      : prot.policyStatus.status === "not_applicable"
        ? "not_applicable"
        : "known";

  return {
    individualCoverStatus: ind,
    employerCoverStatus: emp,
    coverageAmountMode: covMode,
    approximateCoverageInput:
      covMode === "known" && prot.approximateCoverageAmountInr.value !== null
        ? String(prot.approximateCoverageAmountInr.value)
        : "",
    policyStatusMode: policyMode,
    policyStatus: prot.policyStatus.value ?? POLICY_STATUS_OPTIONS[0],
  };
}

export function ExistingProtectionForm({
  protection,
  onBackCategory,
  onSaveProtection,
}: ExistingProtectionFormProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const form = useForm<ExistingProtectionFormValues>({
    resolver: zodResolver(existingProtectionFormSchema),
    mode: "onTouched",
    defaultValues: buildDefaults(protection),
  });

  useEffect(() => {
    form.reset(buildDefaults(protection));
  }, [protection, form]);

  const indStatus = useWatch({ control: form.control, name: "individualCoverStatus" });
  const empStatus = useWatch({ control: form.control, name: "employerCoverStatus" });
  const covMode = useWatch({ control: form.control, name: "coverageAmountMode" });
  const covRaw = useWatch({ control: form.control, name: "approximateCoverageInput" }) ?? "";
  const policyStatusMode = useWatch({ control: form.control, name: "policyStatusMode" });

  const parsedCovPreview = parseNonNegativeInr(covRaw);
  const hasAnyActiveOrPossibleCover =
    indStatus === "yes" || empStatus === "yes" || indStatus === "unknown" || empStatus === "unknown";

  const handleIndividualOrEmployerChange = (
    field: "individualCoverStatus" | "employerCoverStatus",
    nextVal: "yes" | "no" | "unknown",
  ) => {
    form.setValue(field, nextVal, { shouldValidate: true });
    const nextInd = field === "individualCoverStatus" ? nextVal : indStatus;
    const nextEmp = field === "employerCoverStatus" ? nextVal : empStatus;

    // Q2 Guarantee: If employer or individual cover is Yes and coverage mode was zero, switch cleanly to Unknown (Never ₹0)
    if ((nextInd === "yes" || nextEmp === "yes") && form.getValues("coverageAmountMode") === "zero") {
      form.setValue("coverageAmountMode", "unknown", { shouldValidate: true });
    } else if (nextInd === "no" && nextEmp === "no") {
      form.setValue("coverageAmountMode", "zero", { shouldValidate: true });
      form.setValue("policyStatusMode", "not_applicable", { shouldValidate: false });
    } else if (form.getValues("policyStatusMode") === "not_applicable") {
      form.setValue("policyStatusMode", "known", { shouldValidate: false });
    }
    setSavedNotice(false);
  };

  const commitValues = (values: ExistingProtectionFormValues, advanceToReview: boolean) => {
    const parsedCov = parseNonNegativeInr(values.approximateCoverageInput);

    onSaveProtection(
      {
        hasIndividualLifeInsurance:
          values.individualCoverStatus === "unknown"
            ? { value: null, status: "unknown" }
            : { value: values.individualCoverStatus === "yes", status: "known" },
        hasEmployerLifeInsurance:
          values.employerCoverStatus === "unknown"
            ? { value: null, status: "unknown" }
            : { value: values.employerCoverStatus === "yes", status: "known" },
        approximateCoverageAmountInr:
          values.coverageAmountMode === "zero"
            ? { value: 0, status: "zero" }
            : values.coverageAmountMode === "unknown"
              ? { value: null, status: "unknown" }
              : { value: parsedCov, status: "known" },
        policyStatus:
          values.policyStatusMode === "not_applicable"
            ? { value: null, status: "not_applicable" }
            : values.policyStatusMode === "unknown"
              ? { value: null, status: "unknown" }
              : { value: values.policyStatus.trim(), status: "known" },
      },
      advanceToReview,
    );
    setSavedNotice(true);
  };

  return (
    <form
      noValidate
      data-testid="existing-protection-form"
      onSubmit={form.handleSubmit((values) => commitValues(values, true))}
      className="space-y-5"
    >
      {/* Individual & Employer Coverage Toggles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-border bg-surface/80 p-4">
          <p className="text-xs font-semibold text-foreground">Individual life insurance policy</p>
          <p className="text-[11px] text-muted-foreground">
            Term, endowment, or whole-life cover bought personally.
          </p>
          <div role="group" aria-label="Individual life insurance status" className="flex flex-wrap gap-2">
            {(
              [
                ["yes", "Yes"],
                ["no", "No"],
                ["unknown", "Unknown"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => handleIndividualOrEmployerChange("individualCoverStatus", k)}
                className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                  indStatus === k
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-card text-foreground hover:bg-elevated"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-border bg-surface/80 p-4">
          <p className="text-xs font-semibold text-foreground">Employer-provided life cover</p>
          <p className="text-[11px] text-muted-foreground">
            Group term life cover provided through your workplace.
          </p>
          <div role="group" aria-label="Employer life cover status" className="flex flex-wrap gap-2">
            {(
              [
                ["yes", "Yes"],
                ["no", "No"],
                ["unknown", "Unknown"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => handleIndividualOrEmployerChange("employerCoverStatus", k)}
                className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                  empStatus === k
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-card text-foreground hover:bg-elevated"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Coverage Amount (INR) with explicit Q2 Unknown Employer Cover support */}
      <div className="space-y-3 rounded-xl border border-border bg-surface/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">
            Approximate total life insurance coverage (INR)
          </p>
          {covMode === "known" && parsedCovPreview !== null && parsedCovPreview > 0 ? (
            <StatusBadge tone="accent">{formatInrAmount(parsedCovPreview)}</StatusBadge>
          ) : null}
        </div>

        <div role="group" aria-label="Coverage amount status" className="flex flex-wrap gap-2">
          {(
            [
              ["known", "Specify Coverage INR"],
              ["unknown", "Unknown (Never ₹0)"],
              ["zero", "Explicitly Zero (₹0)"],
            ] as const
          ).map(([modeKey, label]) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => {
                form.setValue("coverageAmountMode", modeKey, { shouldValidate: true });
                setSavedNotice(false);
              }}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                covMode === modeKey
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-card text-foreground hover:bg-elevated"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {form.formState.errors.coverageAmountMode ? (
          <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
            {form.formState.errors.coverageAmountMode.message}
          </p>
        ) : null}

        {covMode === "known" ? (
          <div className="space-y-1">
            <label htmlFor="onb-coverage-amount" className="block text-xs text-muted-foreground">
              Approximate combined sum assured (INR)
            </label>
            <input
              id="onb-coverage-amount"
              type="text"
              inputMode="numeric"
              placeholder="e.g., 5000000"
              aria-invalid={Boolean(form.formState.errors.approximateCoverageInput)}
              {...form.register("approximateCoverageInput", {
                onChange: () => setSavedNotice(false),
              })}
              className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
            />
            {form.formState.errors.approximateCoverageInput ? (
              <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                {form.formState.errors.approximateCoverageInput.message}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-elevated/70 px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
            <span>
              {covMode === "unknown"
                ? empStatus === "yes"
                  ? "Employer cover noted with Unknown sum assured — preserved honestly as Unknown (never ₹0), and you may proceed cleanly."
                  : "Coverage amount preserved honestly as Unknown (never converted to ₹0)."
                : "Recorded as Explicitly Zero (₹0) existing life coverage."}
            </span>
          </div>
        )}
      </div>

      {/* Policy Status */}
      {hasAnyActiveOrPossibleCover ? (
        <div className="space-y-2.5 rounded-xl border border-border bg-surface/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="onb-policy-status" className="text-xs font-semibold text-foreground">
              Policy status
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={policyStatusMode === "unknown"}
                onChange={(e) => {
                  form.setValue("policyStatusMode", e.target.checked ? "unknown" : "known", {
                    shouldValidate: true,
                  });
                  setSavedNotice(false);
                }}
                className="h-3.5 w-3.5 rounded accent-primary"
              />
              <span>Mark status Unknown</span>
            </label>
          </div>

          {policyStatusMode === "known" ? (
            <select
              id="onb-policy-status"
              {...form.register("policyStatus", { onChange: () => setSavedNotice(false) })}
              className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
            >
              {POLICY_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs text-muted-foreground">Policy status marked Unknown.</p>
          )}
        </div>
      ) : null}

      {savedNotice ? (
        <p
          role="status"
          data-testid="protection-saved-notice"
          className="flex items-center gap-1.5 text-xs font-medium text-[var(--nsr-success-text)]"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Existing protection details saved to the shared onboarding record.</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onBackCategory}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Previous: Responsibilities</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={form.handleSubmit((values) => commitValues(values, false))}
          >
            Save Protection Details
          </Button>
          <Button type="submit" data-testid="protection-save-continue">
            <span>Save &amp; Open Shared Review</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </form>
  );
}
