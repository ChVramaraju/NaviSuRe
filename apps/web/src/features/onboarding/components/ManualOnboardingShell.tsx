"use client";

import {
  ArrowLeft,
  ClipboardCheck,
  FileText,
  Mic,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  FIELD_STATUS_LABEL,
  getCategoryMeta,
  ONBOARDING_CATEGORIES,
  type OnboardingCategoryKey,
  type OnboardingFieldStatus,
  type SharedOnboardingRecord,
} from "../model/onboardingState";
import type {
  FamilyDependentsFormValues,
  PersonalProfileFormValues,
} from "../model/onboardingF4BSchemas";
import type { FinancialResponsibilitiesFormValues } from "../model/onboardingF4CSchemas";
import { ExistingProtectionForm } from "./ExistingProtectionForm";
import { FamilyDependentsForm } from "./FamilyDependentsForm";
import { FinancialResponsibilitiesForm } from "./FinancialResponsibilitiesForm";
import { PersonalProfileForm } from "./PersonalProfileForm";

export interface ManualOnboardingShellProps {
  activeCategory: OnboardingCategoryKey;
  record: SharedOnboardingRecord;
  addressedCount: number;
  totalFields: number;
  onSelectCategory: (category: OnboardingCategoryKey) => void;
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
  onSaveResponsibilities: (
    updates: Partial<{
      approximateMonthlyIncomeInr: { value: number | null; status: OnboardingFieldStatus };
      incomeFrequency: {
        value: FinancialResponsibilitiesFormValues["incomeFrequency"] | null;
        status: OnboardingFieldStatus;
      };
      approximateMonthlyExpensesInr: { value: number | null; status: OnboardingFieldStatus };
      hasExistingLoans: { value: boolean | null; status: OnboardingFieldStatus };
      loanType: { value: string | null; status: OnboardingFieldStatus };
      outstandingLoanBalanceInr: { value: number | null; status: OnboardingFieldStatus };
      monthlyEmiInr: { value: number | null; status: OnboardingFieldStatus };
      futureResponsibilitiesSummary: { value: string | null; status: OnboardingFieldStatus };
      futureGoalHorizonYears: { value: number | null; status: OnboardingFieldStatus };
    }>,
    advanceNext?: boolean,
  ) => void;
  onSaveProtection: (
    updates: Partial<{
      hasIndividualLifeInsurance: { value: boolean | null; status: OnboardingFieldStatus };
      hasEmployerLifeInsurance: { value: boolean | null; status: OnboardingFieldStatus };
      approximateCoverageAmountInr: { value: number | null; status: OnboardingFieldStatus };
      policyStatus: { value: string | null; status: OnboardingFieldStatus };
    }>,
    advanceToReview?: boolean,
  ) => void;
  onBackToWelcome: () => void;
  onSwitchToConversational: () => void;
  onOpenSharedReview: () => void;
}

export function ManualOnboardingShell({
  activeCategory,
  record,
  addressedCount,
  totalFields,
  onSelectCategory,
  onSavePersonal,
  onSaveFamily,
  onSaveResponsibilities,
  onSaveProtection,
  onBackToWelcome,
  onSwitchToConversational,
  onOpenSharedReview,
}: ManualOnboardingShellProps) {
  const { locale, m } = useAppMessages();
  const catTitleMap: Record<OnboardingCategoryKey, string> = {
    personal: m.onboarding.catA,
    family: m.onboarding.catB,
    responsibilities: m.onboarding.catC,
    protection: m.onboarding.catD,
  };
  const activeIndex = Math.max(
    0,
    ONBOARDING_CATEGORIES.findIndex((c) => c.key === activeCategory),
  );
  const currentMeta = getCategoryMeta(activeCategory);

  return (
    <section
      aria-labelledby="manual-onboarding-title"
      data-testid="manual-onboarding-shell"
      className="mx-auto max-w-5xl space-y-5"
    >
      {/* Top Mode & Progress Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/90 px-4 py-3 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onBackToWelcome}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "en" ? "Back to Choice Board" : m.common.back}</span>
          </Button>
          <StatusBadge tone="accent">{m.onboarding.textModeTitle}</StatusBadge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSwitchToConversational}
            data-testid="switch-to-voice-mode"
          >
            <Mic className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <span>{locale === "en" ? "Switch to Talk to NaviSuRe" : m.onboarding.voiceModeTitle}</span>
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenSharedReview}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "en" ? "Shared Review Panel" : m.onboarding.reviewTitle}</span>
          </Button>
        </div>
      </div>

      {/* Category Stepper */}
      <nav aria-label="Onboarding categories" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ONBOARDING_CATEGORIES.map((category, idx) => {
          const isCurrent = category.key === activeCategory;
          const isPrior = idx < activeIndex;
          return (
            <button
              key={category.key}
              type="button"
              onClick={() => onSelectCategory(category.key)}
              aria-current={isCurrent ? "step" : undefined}
              className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                isCurrent
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : isPrior
                    ? "border-border-interactive bg-elevated text-foreground hover:bg-surface"
                    : "border-border bg-surface text-muted-foreground hover:bg-elevated hover:text-foreground"
              }`}
            >
              <span className="block font-semibold">
                {category.code}. {locale === "en" ? category.shortTitle : catTitleMap[category.key]}
              </span>
              <span className="mt-0.5 block opacity-85">
                {isCurrent ? "Focused Step" : isPrior ? "Visited" : "Upcoming"}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Focused Step Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="bg-card/92 backdrop-blur-sm lg:col-span-2">
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary dark:text-accent">
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>
                  Category {currentMeta.code} of 4 · Text-Based Guided Path
                </span>
              </span>
              <StatusBadge tone="info">
                {activeCategory === "personal" || activeCategory === "family"
                  ? "Stage F4-B Structured Collection"
                  : "Stage F4-C Structured Collection"}
              </StatusBadge>
            </div>
            <h1
              id="manual-onboarding-title"
              className="font-display text-2xl font-medium leading-tight tracking-tight text-foreground"
            >
              {catTitleMap[activeCategory]}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {currentMeta.description}
            </p>
          </CardHeader>

          <CardContent className="space-y-5">
            {activeCategory === "personal" ? (
              <PersonalProfileForm
                personal={record.personal}
                onSavePersonal={onSavePersonal}
              />
            ) : activeCategory === "family" ? (
              <FamilyDependentsForm
                family={record.family}
                onBackCategory={() => onSelectCategory("personal")}
                onSaveFamily={onSaveFamily}
              />
            ) : activeCategory === "responsibilities" ? (
              <FinancialResponsibilitiesForm
                responsibilities={record.responsibilities}
                onBackCategory={() => onSelectCategory("family")}
                onSaveResponsibilities={onSaveResponsibilities}
              />
            ) : (
              <ExistingProtectionForm
                protection={record.protection}
                onBackCategory={() => onSelectCategory("responsibilities")}
                onSaveProtection={onSaveProtection}
              />
            )}
          </CardContent>
        </Card>

        {/* Shared Record & State Discipline Sidebar */}
        <Card className="bg-surface/90 backdrop-blur-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-base font-semibold text-foreground">
              Shared Record Architecture
            </CardTitle>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Manual answers and NaviSuRe AI extractions update the exact same state schema and
              converge into one shared Review Panel.
            </p>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="font-semibold text-foreground">Shared Progress</p>
              <p className="mt-1 text-muted-foreground">
                {addressedCount} of {totalFields} total fields captured
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-foreground">Explicit Value States (INR)</p>
              <ul className="space-y-1.5 text-muted-foreground">
                <li>
                  <strong className="text-foreground">{FIELD_STATUS_LABEL.known}:</strong> Verified
                  number or text
                </li>
                <li>
                  <strong className="text-foreground">{FIELD_STATUS_LABEL.zero}:</strong> Confirmed ₹0
                  commitment or cover
                </li>
                <li>
                  <strong className="text-foreground">{FIELD_STATUS_LABEL.unknown}:</strong>{" "}
                  Uncertain (never converted to ₹0)
                </li>
                <li>
                  <strong className="text-foreground">{FIELD_STATUS_LABEL.not_provided}:</strong>{" "}
                  Not answered yet
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
