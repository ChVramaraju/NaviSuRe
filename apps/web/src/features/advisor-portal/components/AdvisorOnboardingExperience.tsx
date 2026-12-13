"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Clock3, Lock, ShieldCheck } from "lucide-react";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  advisorOnboardingSchema,
  type AdvisorOnboardingInput,
} from "../model/advisorPortalSchemas";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";
import { SpecializationLanguagePickers } from "./SpecializationLanguagePickers";

const VERIFICATION_MILESTONES = [
  { id: "draft", label: "Draft Application" },
  { id: "pending_admin_review", label: "Pending Admin Review (OPS-002)" },
  { id: "verified", label: "Verified Public Advisor" },
] as const;

export function AdvisorOnboardingExperience() {
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const onboardingDraftsById = useAdvisorPortalStore((s) => s.onboardingDraftsById);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const saveOnboardingDraft = useAdvisorPortalStore((s) => s.saveOnboardingDraft);
  const submitOnboardingForVerification = useAdvisorPortalStore(
    (s) => s.submitOnboardingForVerification,
  );

  const profile = advisorProfilesById[activeAdvisorId];
  const draft = onboardingDraftsById[activeAdvisorId];

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdvisorOnboardingInput>({
    resolver: zodResolver(advisorOnboardingSchema),
    defaultValues: {
      fullName: draft?.fullName ?? profile?.fullName ?? "",
      contactEmail: draft?.contactEmail ?? profile?.contactEmail ?? "",
      cityRegion: draft?.cityRegion ?? profile?.cityRegion ?? "",
      yearsExperience: draft?.yearsExperience ?? profile?.yearsExperience ?? 1,
      credentialReference: draft?.credentialReference ?? profile?.credentialReference ?? "",
      credentialDisclaimerAcknowledged: true,
      specializations: draft?.specializations ?? profile?.specializations ?? ["Term Protection"],
      languages: draft?.languages ?? ["en"],
      professionalBio: draft?.professionalBio ?? profile?.syntheticBio ?? "",
      guidanceApproach: draft?.guidanceApproach ?? profile?.guidanceApproach ?? "",
    },
  });

  useEffect(() => {
    if (!draft && !profile) return;
    reset({
      fullName: draft?.fullName ?? profile?.fullName ?? "",
      contactEmail: draft?.contactEmail ?? profile?.contactEmail ?? "",
      cityRegion: draft?.cityRegion ?? profile?.cityRegion ?? "",
      yearsExperience: draft?.yearsExperience ?? profile?.yearsExperience ?? 1,
      credentialReference: draft?.credentialReference ?? profile?.credentialReference ?? "",
      credentialDisclaimerAcknowledged: true,
      specializations: draft?.specializations ?? profile?.specializations ?? ["Term Protection"],
      languages: draft?.languages ?? ["en"],
      professionalBio: draft?.professionalBio ?? profile?.syntheticBio ?? "",
      guidanceApproach: draft?.guidanceApproach ?? profile?.guidanceApproach ?? "",
    });
  }, [activeAdvisorId, draft, profile, reset]);

  const currentStage = draft?.verificationStage ?? profile?.verificationStage ?? "draft";

  return (
    <div data-testid="advisor-onboarding-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          ADV-001 · Verification & Governance
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Advisor Onboarding & Verification Status
        </h1>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          Submit practice credentials, specializations, and guidance ethos for Admin OPS-002
          verification. Verification status is server-owned and cannot be self-approved.
        </p>

        {/* Lifecycle Milestones */}
        <ol className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Advisor verification lifecycle">
          {VERIFICATION_MILESTONES.map((step) => {
            const active = currentStage === step.id;
            const passed =
              currentStage === "verified" ||
              (currentStage === "pending_admin_review" && step.id === "draft");
            return (
              <li
                key={step.id}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-xs font-medium ${
                  active
                    ? "border-primary bg-primary/10 text-foreground dark:border-accent dark:bg-accent/12"
                    : passed
                      ? "border-emerald-600/30 bg-emerald-500/8 text-foreground"
                      : "border-border bg-surface/60 text-muted-foreground"
                }`}
              >
                {passed ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                ) : active ? (
                  <Clock3 className="h-4 w-4 shrink-0 text-primary dark:text-accent" />
                ) : (
                  <Lock className="h-4 w-4 shrink-0" />
                )}
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>
      </header>

      <form
        onSubmit={handleSubmit((values) => submitOnboardingForVerification(values))}
        className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xs"
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="adv-onb-name" className="text-xs font-semibold text-foreground">
              Full Practice Display Name
            </label>
            <input
              id="adv-onb-name"
              type="text"
              {...register("fullName")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
            />
            {errors.fullName && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adv-onb-email" className="text-xs font-semibold text-foreground">
              Official Contact Email
            </label>
            <input
              id="adv-onb-email"
              type="email"
              {...register("contactEmail")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
            />
            {errors.contactEmail && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.contactEmail.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adv-onb-city" className="text-xs font-semibold text-foreground">
              Primary City / Service Region
            </label>
            <input
              id="adv-onb-city"
              type="text"
              {...register("cityRegion")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
            />
            {errors.cityRegion && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{errors.cityRegion.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adv-onb-years" className="text-xs font-semibold text-foreground">
              Years of Advisory Experience
            </label>
            <input
              id="adv-onb-years"
              type="number"
              {...register("yearsExperience", { valueAsNumber: true })}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
            />
            {errors.yearsExperience && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.yearsExperience.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="adv-onb-cred" className="text-xs font-semibold text-foreground">
              Demo Credential / License Reference Code
            </label>
            <input
              id="adv-onb-cred"
              type="text"
              {...register("credentialReference")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
            />
            {errors.credentialReference && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.credentialReference.message}
              </p>
            )}
          </div>
        </div>

        <Controller
          control={control}
          name="specializations"
          render={({ field: specField }) => (
            <Controller
              control={control}
              name="languages"
              render={({ field: langField }) => (
                <SpecializationLanguagePickers
                  selectedSpecializations={specField.value}
                  onChangeSpecializations={specField.onChange}
                  specializationError={errors.specializations?.message}
                  selectedLanguages={langField.value}
                  onChangeLanguages={langField.onChange}
                  languageError={errors.languages?.message}
                />
              )}
            />
          )}
        />

        <div className="space-y-1.5">
          <label htmlFor="adv-onb-bio" className="text-xs font-semibold text-foreground">
            Professional Bio (Displayed honestly as Synthetic Demo in Local Preview)
          </label>
          <textarea
            id="adv-onb-bio"
            rows={3}
            {...register("professionalBio")}
            className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
          />
          {errors.professionalBio && (
            <p className="text-xs text-rose-700 dark:text-rose-300">
              {errors.professionalBio.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="adv-onb-approach" className="text-xs font-semibold text-foreground">
            Customer-First Guidance Approach
          </label>
          <textarea
            id="adv-onb-approach"
            rows={2}
            {...register("guidanceApproach")}
            className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-ring"
          />
          {errors.guidanceApproach && (
            <p className="text-xs text-rose-700 dark:text-rose-300">
              {errors.guidanceApproach.message}
            </p>
          )}
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-border bg-surface/75 p-3.5 text-xs">
          <input
            type="checkbox"
            {...register("credentialDisclaimerAcknowledged")}
            className="mt-0.5 h-4 w-4 rounded accent-primary"
          />
          <span className="leading-relaxed text-muted-foreground">
            I acknowledge that Local Preview credentials are synthetic test strings only and real
            IRDAI/professional credential checks remain gated behind Stage 2/6 Admin OPS-002
            approval.
          </span>
        </label>
        {errors.credentialDisclaimerAcknowledged && (
          <p className="text-xs text-rose-700 dark:text-rose-300">
            {errors.credentialDisclaimerAcknowledged.message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <span>Self-approval disabled by contract.</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSubmit((values) => saveOnboardingDraft(values))}
              className="rounded-xl border border-border-interactive bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:bg-background"
            >
              Save Local Draft
            </button>
            <button
              type="submit"
              data-testid="submit-onboarding-verification-btn"
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Submit for Admin Verification Review
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
