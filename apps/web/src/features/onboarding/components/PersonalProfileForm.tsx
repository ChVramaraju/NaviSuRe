"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, CheckCircle2, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  computeAgeFromDob,
  EMPLOYMENT_TYPE_OPTIONS,
  personalProfileFormSchema,
  type PersonalProfileFormValues,
} from "../model/onboardingF4BSchemas";
import type { OnboardingFieldStatus, SharedOnboardingRecord } from "../model/onboardingState";

export interface PersonalProfileFormProps {
  personal: SharedOnboardingRecord["personal"];
  onSavePersonal: (
    updates: Partial<{
      fullName: { value: string | null; status: OnboardingFieldStatus };
      dateOfBirth: { value: string | null; status: OnboardingFieldStatus };
      ageYears: { value: number | null; status: OnboardingFieldStatus };
      cityAndLocation: { value: string | null; status: OnboardingFieldStatus };
      occupation: { value: string | null; status: OnboardingFieldStatus };
      employmentType: {
        value: PersonalProfileFormValues["employmentType"] | null;
        status: OnboardingFieldStatus;
      };
      incomeSource: { value: string | null; status: OnboardingFieldStatus };
    }>,
    advanceNext?: boolean,
  ) => void;
}

function buildDefaults(personal: SharedOnboardingRecord["personal"]): PersonalProfileFormValues {
  const dobUnknown = personal.dateOfBirth.status === "unknown";
  return {
    fullName: personal.fullName.value ?? "",
    dateOfBirthKnown: !dobUnknown,
    dateOfBirth: personal.dateOfBirth.value ?? "",
    cityAndLocation: personal.cityAndLocation.value ?? "",
    occupation: personal.occupation.value ?? "",
    employmentType: personal.employmentType.value ?? "salaried",
    incomeSourceStatus:
      personal.incomeSource.status === "unknown"
        ? "unknown"
        : personal.incomeSource.status === "not_applicable"
          ? "not_applicable"
          : "known",
    incomeSource: personal.incomeSource.value ?? "",
  };
}

export function PersonalProfileForm({ personal, onSavePersonal }: PersonalProfileFormProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const form = useForm<PersonalProfileFormValues>({
    resolver: zodResolver(personalProfileFormSchema),
    mode: "onTouched",
    defaultValues: buildDefaults(personal),
  });

  // Sync confirmed Voice/AI updates cleanly when switching back to Guided Text
  useEffect(() => {
    form.reset(buildDefaults(personal));
  }, [personal, form]);

  const dateOfBirthKnown = useWatch({ control: form.control, name: "dateOfBirthKnown" });
  const dobValue = useWatch({ control: form.control, name: "dateOfBirth" }) ?? "";
  const incomeSourceStatus = useWatch({ control: form.control, name: "incomeSourceStatus" });
  const derivedAge = dateOfBirthKnown ? computeAgeFromDob(dobValue) : null;

  const commitValues = (values: PersonalProfileFormValues, advanceNext: boolean) => {
    const computedAge = values.dateOfBirthKnown ? computeAgeFromDob(values.dateOfBirth) : null;
    onSavePersonal(
      {
        fullName: { value: values.fullName.trim(), status: "known" },
        dateOfBirth: values.dateOfBirthKnown
          ? { value: values.dateOfBirth, status: "known" }
          : { value: null, status: "unknown" },
        ageYears:
          computedAge !== null
            ? { value: computedAge, status: "known" }
            : personal.ageYears.status === "known" && personal.ageYears.value !== null
              ? { value: personal.ageYears.value, status: "known" }
              : { value: null, status: values.dateOfBirthKnown ? "not_provided" : "unknown" },
        cityAndLocation: { value: values.cityAndLocation.trim(), status: "known" },
        occupation: { value: values.occupation.trim(), status: "known" },
        employmentType: { value: values.employmentType, status: "known" },
        incomeSource:
          values.incomeSourceStatus === "known"
            ? { value: values.incomeSource.trim(), status: "known" }
            : { value: null, status: values.incomeSourceStatus },
      },
      advanceNext,
    );
    setSavedNotice(true);
  };

  return (
    <form
      noValidate
      data-testid="personal-profile-form"
      onSubmit={form.handleSubmit((values) => commitValues(values, true))}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Full Name */}
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="onb-full-name" className="block text-xs font-medium text-foreground">
            Full name
          </label>
          <input
            id="onb-full-name"
            type="text"
            placeholder="e.g., Aarav Sharma"
            aria-invalid={Boolean(form.formState.errors.fullName)}
            {...form.register("fullName", { onChange: () => setSavedNotice(false) })}
            className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
          {form.formState.errors.fullName ? (
            <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
              {form.formState.errors.fullName.message}
            </p>
          ) : null}
        </div>

        {/* Date of Birth & Derived Age */}
        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="onb-dob" className="block text-xs font-medium text-foreground">
              Date of birth
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={!dateOfBirthKnown}
                onChange={(e) => {
                  form.setValue("dateOfBirthKnown", !e.target.checked, { shouldValidate: true });
                  if (e.target.checked) form.setValue("dateOfBirth", "", { shouldValidate: false });
                  setSavedNotice(false);
                }}
                className="h-3.5 w-3.5 rounded border-border-interactive accent-primary"
              />
              <span>Mark date of birth as Unknown</span>
            </label>
          </div>

          {dateOfBirthKnown ? (
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="onb-dob"
                type="date"
                aria-invalid={Boolean(form.formState.errors.dateOfBirth)}
                {...form.register("dateOfBirth", { onChange: () => setSavedNotice(false) })}
                className="h-10 min-w-[200px] flex-1 rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
              />
              <StatusBadge
                tone={derivedAge !== null && derivedAge >= 18 && derivedAge <= 85 ? "success" : "neutral"}
                data-testid="derived-age-badge"
              >
                {derivedAge !== null
                  ? `Derived age: ${derivedAge} years`
                  : personal.ageYears.value !== null
                    ? `Captured age: ${personal.ageYears.value} years`
                    : "Age derived automatically"}
              </StatusBadge>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-elevated/70 px-3 py-2 text-xs text-muted-foreground">
              <Info className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>Date of birth marked as Unknown (never treated as age 0).</span>
            </div>
          )}
          {form.formState.errors.dateOfBirth ? (
            <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
              {form.formState.errors.dateOfBirth.message}
            </p>
          ) : null}
        </div>

        {/* City & Location */}
        <div className="space-y-1.5">
          <label htmlFor="onb-city" className="block text-xs font-medium text-foreground">
            City and location
          </label>
          <input
            id="onb-city"
            type="text"
            placeholder="e.g., Bengaluru, Karnataka"
            aria-invalid={Boolean(form.formState.errors.cityAndLocation)}
            {...form.register("cityAndLocation", { onChange: () => setSavedNotice(false) })}
            className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
          {form.formState.errors.cityAndLocation ? (
            <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
              {form.formState.errors.cityAndLocation.message}
            </p>
          ) : null}
        </div>

        {/* Occupation */}
        <div className="space-y-1.5">
          <label htmlFor="onb-occupation" className="block text-xs font-medium text-foreground">
            Occupation
          </label>
          <input
            id="onb-occupation"
            type="text"
            placeholder="e.g., Software Engineer"
            aria-invalid={Boolean(form.formState.errors.occupation)}
            {...form.register("occupation", { onChange: () => setSavedNotice(false) })}
            className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
          />
          {form.formState.errors.occupation ? (
            <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
              {form.formState.errors.occupation.message}
            </p>
          ) : null}
        </div>

        {/* Employment Type */}
        <div className="space-y-1.5">
          <label htmlFor="onb-employment-type" className="block text-xs font-medium text-foreground">
            Employment type
          </label>
          <select
            id="onb-employment-type"
            {...form.register("employmentType", { onChange: () => setSavedNotice(false) })}
            className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
          >
            {EMPLOYMENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Income Source */}
        <div className="space-y-1.5">
          <label htmlFor="onb-income-status" className="block text-xs font-medium text-foreground">
            Income source status
          </label>
          <select
            id="onb-income-status"
            {...form.register("incomeSourceStatus", { onChange: () => setSavedNotice(false) })}
            className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
          >
            <option value="known">Specify income source</option>
            <option value="unknown">Unknown / prefer to clarify later</option>
            <option value="not_applicable">Not applicable (e.g., Homemaker / no personal income)</option>
          </select>
        </div>

        {incomeSourceStatus === "known" ? (
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="onb-income-source" className="block text-xs font-medium text-foreground">
              Primary income source
            </label>
            <input
              id="onb-income-source"
              type="text"
              placeholder="e.g., Monthly Salary, Consulting Retainers, Retail Shop Income"
              aria-invalid={Boolean(form.formState.errors.incomeSource)}
              {...form.register("incomeSource", { onChange: () => setSavedNotice(false) })}
              className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
            />
            {form.formState.errors.incomeSource ? (
              <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                {form.formState.errors.incomeSource.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {savedNotice ? (
        <p
          role="status"
          data-testid="personal-saved-notice"
          className="flex items-center gap-1.5 text-xs font-medium text-[var(--nsr-success-text)]"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Personal profile saved to the shared onboarding record.</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={form.handleSubmit((values) => commitValues(values, false))}
        >
          Save Personal Profile
        </Button>
        <Button type="submit" data-testid="personal-save-continue">
          <span>Save &amp; Continue to Family</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
