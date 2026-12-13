"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LOCALE_METADATA } from "@navisure/shared-config";
import { BadgeCheck, Clock3, Lock, MapPin } from "lucide-react";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  advisorProfileUpdateSchema,
  type AdvisorProfileUpdateInput,
} from "../model/advisorPortalSchemas";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";
import { SpecializationLanguagePickers } from "./SpecializationLanguagePickers";

export function AdvisorProfileExperience() {
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const advisorProfilesById = useAdvisorPortalStore((s) => s.advisorProfilesById);
  const slotsByAdvisor = useAdvisorPortalStore((s) => s.slotsByAdvisor);
  const updateAdvisorProfile = useAdvisorPortalStore((s) => s.updateAdvisorProfile);

  const profile = advisorProfilesById[activeAdvisorId];
  const openSlotCount = (slotsByAdvisor[activeAdvisorId] ?? []).filter((s) => !s.isBooked).length;

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdvisorProfileUpdateInput>({
    resolver: zodResolver(advisorProfileUpdateSchema),
    defaultValues: {
      fullName: profile?.fullName ?? "",
      contactEmail: profile?.contactEmail ?? "",
      cityRegion: profile?.cityRegion ?? "",
      yearsExperience: profile?.yearsExperience ?? 1,
      specializations: profile?.specializations ?? ["Term Protection"],
      languages: (profile?.languages ?? ["en"]) as AdvisorProfileUpdateInput["languages"],
      syntheticBio: profile?.syntheticBio ?? "",
      guidanceApproach: profile?.guidanceApproach ?? "",
      availabilitySummaryNote: profile?.availabilitySummaryNote ?? "",
    },
  });

  useEffect(() => {
    if (!profile) return;
    reset({
      fullName: profile.fullName,
      contactEmail: profile.contactEmail,
      cityRegion: profile.cityRegion,
      yearsExperience: profile.yearsExperience,
      specializations: profile.specializations,
      languages: profile.languages as AdvisorProfileUpdateInput["languages"],
      syntheticBio: profile.syntheticBio,
      guidanceApproach: profile.guidanceApproach,
      availabilitySummaryNote: profile.availabilitySummaryNote,
    });
  }, [profile, reset]);

  const previewValues = useWatch({ control });
  const isVerified = profile?.verificationStatus === "verified";

  return (
    <div data-testid="advisor-profile-page" className="grid gap-6 lg:grid-cols-12">
      {/* Editable Form */}
      <form
        onSubmit={handleSubmit((values) => updateAdvisorProfile(values))}
        className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xs lg:col-span-7"
        noValidate
      >
        <div className="border-b border-border pb-3">
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            Public Advisory Identity
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Advisor Public Profile
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Changes update your Local Preview directory preview card immediately. Verification
            status stays read-only and controlled by Admin OPS-002.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="adv-prof-name" className="text-xs font-semibold text-foreground">
              Display Name
            </label>
            <input
              id="adv-prof-name"
              type="text"
              {...register("fullName")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
            />
            {errors.fullName && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adv-prof-city" className="text-xs font-semibold text-foreground">
              City / Region
            </label>
            <input
              id="adv-prof-city"
              type="text"
              {...register("cityRegion")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
            />
            {errors.cityRegion && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.cityRegion.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adv-prof-email" className="text-xs font-semibold text-foreground">
              Contact Email
            </label>
            <input
              id="adv-prof-email"
              type="email"
              {...register("contactEmail")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adv-prof-exp" className="text-xs font-semibold text-foreground">
              Experience (Years)
            </label>
            <input
              id="adv-prof-exp"
              type="number"
              {...register("yearsExperience", { valueAsNumber: true })}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
            />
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
          <label htmlFor="adv-prof-bio" className="text-xs font-semibold text-foreground">
            Directory Bio
          </label>
          <textarea
            id="adv-prof-bio"
            rows={3}
            {...register("syntheticBio")}
            className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
          />
          {errors.syntheticBio && (
            <p className="text-xs text-rose-700 dark:text-rose-300">
              {errors.syntheticBio.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="adv-prof-approach" className="text-xs font-semibold text-foreground">
            Advisory Consultation Philosophy
          </label>
          <textarea
            id="adv-prof-approach"
            rows={2}
            {...register("guidanceApproach")}
            className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="adv-prof-avail-note" className="text-xs font-semibold text-foreground">
            Availability Summary Note
          </label>
          <input
            id="adv-prof-avail-note"
            type="text"
            {...register("availabilitySummaryNote")}
            className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-sm text-foreground"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            data-testid="save-advisor-profile-btn"
            className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Save Public Profile
          </button>
        </div>
      </form>

      {/* Live Public Customer-Facing Preview Card */}
      <aside
        data-testid="public-directory-preview-card"
        className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs lg:col-span-5"
      >
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            Customer Directory Preview (/advisors)
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold text-foreground">
            How Customers Discover You
          </h2>
        </div>

        <article className="space-y-3 rounded-2xl border border-border-interactive bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-display text-lg font-semibold text-foreground">
                {previewValues.fullName || "Advisor Display Name"}
              </p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {previewValues.cityRegion} · {previewValues.yearsExperience} yrs (Synthetic Demo)
                </span>
              </p>
            </div>
            {isVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Advisor
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                Pending Verification
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(previewValues.specializations ?? []).map((spec) => (
              <span
                key={spec}
                className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground"
              >
                {spec}
              </span>
            ))}
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            {previewValues.syntheticBio}
          </p>

          <p className="text-xs italic text-foreground/90">“{previewValues.guidanceApproach}”</p>

          <div className="border-t border-border pt-2.5 text-[11px] text-muted-foreground">
            <p>
              <strong className="text-foreground">Languages:</strong>{" "}
              {(previewValues.languages ?? [])
                .map((code) => LOCALE_METADATA[code]?.nativeName ?? code)
                .join(", ")}
            </p>
            <p className="mt-1">
              <strong className="text-foreground">Availability:</strong>{" "}
              {isVerified
                ? `${openSlotCount} open IST slots · ${previewValues.availabilitySummaryNote}`
                : "Hidden until Admin verification completes"}
            </p>
          </div>
        </article>

        {!isVerified && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-muted-foreground">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <span>
              Pending verification profiles cannot publish customer booking slots or appear as
              bookable in Customer Discovery.
            </span>
          </div>
        )}
      </aside>
    </div>
  );
}
