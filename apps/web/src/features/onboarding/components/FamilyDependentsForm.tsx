"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, CheckCircle2, Info, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  familyDependentsFormSchema,
  MARITAL_STATUS_OPTIONS,
  SUPPORT_LEVEL_OPTIONS,
  type FamilyDependentsFormValues,
} from "../model/onboardingF4BSchemas";
import type { OnboardingFieldStatus, SharedOnboardingRecord } from "../model/onboardingState";

export interface FamilyDependentsFormProps {
  family: SharedOnboardingRecord["family"];
  onBackCategory: () => void;
  onSaveFamily: (
    updates: Partial<{
      maritalStatus: {
        value: FamilyDependentsFormValues["maritalStatus"] | null;
        status: OnboardingFieldStatus;
      };
      dependentCount: { value: number | null; status: OnboardingFieldStatus };
      dependentRelationships: { value: string | null; status: OnboardingFieldStatus };
      dependentAgeSummary: { value: string | null; status: OnboardingFieldStatus };
      financiallySupportsDependents: { value: boolean | null; status: OnboardingFieldStatus };
      financialSupportLevel: {
        value: "primary" | "partial" | "none" | null;
        status: OnboardingFieldStatus;
      };
    }>,
    advanceNext?: boolean,
  ) => void;
}

const RELATIONSHIP_CHIPS = ["Spouse", "Child(ren)", "Parents", "Sibling(s)"] as const;

function buildDefaults(family: SharedOnboardingRecord["family"]): FamilyDependentsFormValues {
  const countMode: FamilyDependentsFormValues["dependentCountMode"] =
    family.dependentCount.status === "zero"
      ? "zero"
      : family.dependentCount.status === "unknown"
        ? "unknown"
        : "known";

  const ageStatus: FamilyDependentsFormValues["dependentAgeSummaryStatus"] =
    family.dependentAgeSummary.status === "unknown"
      ? "unknown"
      : family.dependentAgeSummary.status === "not_applicable"
        ? "not_applicable"
        : "known";

  const supportsVal: FamilyDependentsFormValues["financiallySupportsDependents"] =
    family.financiallySupportsDependents.status === "unknown"
      ? "unknown"
      : family.financiallySupportsDependents.status === "not_applicable"
        ? "not_applicable"
        : family.financiallySupportsDependents.value === false
          ? "no"
          : "yes";

  return {
    maritalStatus: family.maritalStatus.value ?? "married",
    dependentCountMode: countMode,
    dependentCountInput:
      countMode === "known" && family.dependentCount.value !== null
        ? String(family.dependentCount.value)
        : "",
    dependentRelationships: family.dependentRelationships.value ?? "",
    dependentAgeSummaryStatus: ageStatus,
    dependentAgeSummary: family.dependentAgeSummary.value ?? "",
    financiallySupportsDependents: supportsVal,
    financialSupportLevel:
      family.financialSupportLevel.status === "not_applicable"
        ? "not_applicable"
        : family.financialSupportLevel.value ?? "primary",
  };
}

export function FamilyDependentsForm({
  family,
  onBackCategory,
  onSaveFamily,
}: FamilyDependentsFormProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const form = useForm<FamilyDependentsFormValues>({
    resolver: zodResolver(familyDependentsFormSchema),
    mode: "onTouched",
    defaultValues: buildDefaults(family),
  });

  useEffect(() => {
    form.reset(buildDefaults(family));
  }, [family, form]);

  const countMode = useWatch({ control: form.control, name: "dependentCountMode" });
  const ageStatus = useWatch({ control: form.control, name: "dependentAgeSummaryStatus" });
  const supportsDependents = useWatch({
    control: form.control,
    name: "financiallySupportsDependents",
  });
  const currentRel = useWatch({ control: form.control, name: "dependentRelationships" }) ?? "";

  const toggleRelationshipChip = (chip: string) => {
    const parts = currentRel
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
    const nextParts = exists
      ? parts.filter((p) => p.toLowerCase() !== chip.toLowerCase())
      : [...parts, chip];
    form.setValue("dependentRelationships", nextParts.join(", "), { shouldValidate: true });
    setSavedNotice(false);
  };

  const handleCountModeChange = (nextMode: "known" | "zero" | "unknown") => {
    form.setValue("dependentCountMode", nextMode, { shouldValidate: false });
    if (nextMode === "zero") {
      form.setValue("dependentCountInput", "0", { shouldValidate: false });
      form.setValue("dependentAgeSummaryStatus", "not_applicable", { shouldValidate: false });
      form.setValue("financiallySupportsDependents", "not_applicable", { shouldValidate: false });
      form.setValue("financialSupportLevel", "not_applicable", { shouldValidate: false });
    } else {
      if (form.getValues("dependentCountInput") === "0") {
        form.setValue("dependentCountInput", "", { shouldValidate: false });
      }
      if (form.getValues("dependentAgeSummaryStatus") === "not_applicable") {
        form.setValue("dependentAgeSummaryStatus", "known", { shouldValidate: false });
      }
      if (form.getValues("financiallySupportsDependents") === "not_applicable") {
        form.setValue("financiallySupportsDependents", "yes", { shouldValidate: false });
      }
      if (form.getValues("financialSupportLevel") === "not_applicable") {
        form.setValue("financialSupportLevel", "primary", { shouldValidate: false });
      }
    }
    setSavedNotice(false);
  };

  const commitValues = (values: FamilyDependentsFormValues, advanceNext: boolean) => {
    const isZero = values.dependentCountMode === "zero";

    onSaveFamily(
      {
        maritalStatus: { value: values.maritalStatus, status: "known" },
        dependentCount: isZero
          ? { value: 0, status: "zero" }
          : values.dependentCountMode === "unknown"
            ? { value: null, status: "unknown" }
            : { value: Number(values.dependentCountInput), status: "known" },
        dependentRelationships: isZero
          ? { value: null, status: "not_applicable" }
          : values.dependentRelationships.trim()
            ? { value: values.dependentRelationships.trim(), status: "known" }
            : { value: null, status: "not_provided" },
        dependentAgeSummary: isZero
          ? { value: null, status: "not_applicable" }
          : values.dependentAgeSummaryStatus === "known"
            ? { value: values.dependentAgeSummary.trim(), status: "known" }
            : { value: null, status: values.dependentAgeSummaryStatus },
        financiallySupportsDependents: isZero
          ? { value: false, status: "not_applicable" }
          : values.financiallySupportsDependents === "yes"
            ? { value: true, status: "known" }
            : values.financiallySupportsDependents === "no"
              ? { value: false, status: "known" }
              : { value: null, status: values.financiallySupportsDependents },
        financialSupportLevel:
          isZero || values.financiallySupportsDependents !== "yes"
            ? {
                value: isZero ? null : "none",
                status: isZero ? "not_applicable" : "known",
              }
            : {
                value:
                  values.financialSupportLevel === "not_applicable"
                    ? "none"
                    : values.financialSupportLevel,
                status: "known",
              },
      },
      advanceNext,
    );
    setSavedNotice(true);
  };

  return (
    <form
      noValidate
      data-testid="family-dependents-form"
      onSubmit={form.handleSubmit((values) => commitValues(values, true))}
      className="space-y-4"
    >
      {/* Privacy boundary reminder */}
      <div className="flex items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
          aria-hidden="true"
        />
        <span>
          Only share relationships and approximate age ranges. Do not enter dependent full names,
          Aadhaar, PAN, or identity numbers.
        </span>
      </div>

      {/* Marital Status */}
      <div className="space-y-1.5">
        <label htmlFor="onb-marital-status" className="block text-xs font-medium text-foreground">
          Marital status
        </label>
        <select
          id="onb-marital-status"
          {...form.register("maritalStatus", { onChange: () => setSavedNotice(false) })}
          className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
        >
          {MARITAL_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Number of Dependents: Known vs Explicit Zero vs Unknown */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">
          Number of people depending on you (financial or care)
        </p>
        <div role="group" aria-label="Dependent count status" className="flex flex-wrap gap-2">
          {(
            [
              ["known", "Specify Count (1–15)"],
              ["zero", "Explicitly Zero (0)"],
              ["unknown", "Unknown (Not 0)"],
            ] as const
          ).map(([modeKey, label]) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => handleCountModeChange(modeKey)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                countMode === modeKey
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {countMode === "known" ? (
          <div className="space-y-1.5 pt-1">
            <label htmlFor="onb-dependent-count" className="block text-xs text-muted-foreground">
              Enter total dependents count
            </label>
            <input
              id="onb-dependent-count"
              type="number"
              min={1}
              max={15}
              placeholder="e.g., 2"
              aria-invalid={Boolean(form.formState.errors.dependentCountInput)}
              {...form.register("dependentCountInput", { onChange: () => setSavedNotice(false) })}
              className="h-10 w-40 rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
            />
            {form.formState.errors.dependentCountInput ? (
              <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                {form.formState.errors.dependentCountInput.message}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-elevated/70 px-3 py-2 text-xs text-muted-foreground">
            <Info className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>
              {countMode === "zero"
                ? "Recorded as Explicitly Zero (0 dependents). Support questions below are marked Not Applicable."
                : "Marked as Unknown (kept strictly distinct from 0)."}
            </span>
          </div>
        )}
      </div>

      {/* Conditional Family Details when dependents are NOT Explicitly Zero */}
      {countMode !== "zero" ? (
        <div className="space-y-4 border-t border-border/80 pt-4">
          {/* Dependent Relationships */}
          <div className="space-y-2">
            <label
              htmlFor="onb-dependent-relationships"
              className="block text-xs font-medium text-foreground"
            >
              Dependent relationships
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RELATIONSHIP_CHIPS.map((chip) => {
                const selected = currentRel.toLowerCase().includes(chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleRelationshipChip(chip)}
                    className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                      selected
                        ? "border-primary bg-elevated font-semibold text-foreground dark:border-accent"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
            <input
              id="onb-dependent-relationships"
              type="text"
              placeholder="e.g., Spouse, Child(ren), Parents"
              aria-invalid={Boolean(form.formState.errors.dependentRelationships)}
              {...form.register("dependentRelationships", { onChange: () => setSavedNotice(false) })}
              className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
            />
            {form.formState.errors.dependentRelationships ? (
              <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                {form.formState.errors.dependentRelationships.message}
              </p>
            ) : null}
          </div>

          {/* Approximate Age Summary */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="onb-dependent-ages" className="block text-xs font-medium text-foreground">
                Approximate dependent ages or age ranges
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={ageStatus === "unknown"}
                  onChange={(e) => {
                    form.setValue(
                      "dependentAgeSummaryStatus",
                      e.target.checked ? "unknown" : "known",
                      { shouldValidate: true },
                    );
                    setSavedNotice(false);
                  }}
                  className="h-3.5 w-3.5 rounded border-border-interactive accent-primary"
                />
                <span>Mark approximate ages Unknown</span>
              </label>
            </div>
            {ageStatus !== "unknown" ? (
              <>
                <input
                  id="onb-dependent-ages"
                  type="text"
                  placeholder="e.g., Spouse ~31, Daughter 4, Mother 62"
                  aria-invalid={Boolean(form.formState.errors.dependentAgeSummary)}
                  {...form.register("dependentAgeSummary", { onChange: () => setSavedNotice(false) })}
                  className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
                />
                {form.formState.errors.dependentAgeSummary ? (
                  <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                    {form.formState.errors.dependentAgeSummary.message}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Approximate dependent ages marked as Unknown.
              </p>
            )}
          </div>

          {/* Financially Supports Dependents */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="onb-supports-dependents" className="block text-xs font-medium text-foreground">
                Do you financially support them?
              </label>
              <select
                id="onb-supports-dependents"
                {...form.register("financiallySupportsDependents", {
                  onChange: () => setSavedNotice(false),
                })}
                className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
              >
                <option value="yes">Yes — financially supporting</option>
                <option value="no">No — independent financially</option>
                <option value="unknown">Unsure / clarify later</option>
              </select>
            </div>

            {supportsDependents === "yes" ? (
              <div className="space-y-1.5">
                <label htmlFor="onb-support-level" className="block text-xs font-medium text-foreground">
                  Financial support level
                </label>
                <select
                  id="onb-support-level"
                  {...form.register("financialSupportLevel", {
                    onChange: () => setSavedNotice(false),
                  })}
                  className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
                >
                  {SUPPORT_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {form.formState.errors.financialSupportLevel ? (
                  <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                    {form.formState.errors.financialSupportLevel.message}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {savedNotice ? (
        <p
          role="status"
          data-testid="family-saved-notice"
          className="flex items-center gap-1.5 text-xs font-medium text-[var(--nsr-success-text)]"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Family &amp; dependents saved to the shared onboarding record.</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onBackCategory}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Previous: Personal</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={form.handleSubmit((values) => commitValues(values, false))}
          >
            Save Family Details
          </Button>
          <Button type="submit" data-testid="family-save-continue">
            <span>Save &amp; Review Progress</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </form>
  );
}
