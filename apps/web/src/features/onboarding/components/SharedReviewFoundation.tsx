"use client";

import {
  ArrowLeft,
  ClipboardCheck,
  FileText,
  Mic,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { getServiceMode } from "@/services/service-provider";
import type { PendingExtractionCandidate } from "../ai/mockExtractionAdapter";
import {
  FIELD_STATUS_LABEL,
  formatFieldDisplay,
  type ExtractionProvenanceRecord,
  type OnboardingCategoryKey,
  type OnboardingField,
  type SharedOnboardingRecord,
} from "../model/onboardingState";
import type { OnboardingSubmissionState } from "../store/useOnboardingStore";
import { OnboardingConfirmationGate } from "./OnboardingConfirmationGate";

export interface SharedReviewFoundationProps {
  record: SharedOnboardingRecord;
  extractions: ExtractionProvenanceRecord[];
  pendingExtractions?: PendingExtractionCandidate[];
  submissionState?: OnboardingSubmissionState;
  submissionMessage?: string | null;
  submissionReferenceId?: string | null;
  lastCollectionMode: "manual" | "conversational" | null;
  onEditInManual: (category: OnboardingCategoryKey) => void;
  onEditInConversational: (category: OnboardingCategoryKey) => void;
  onConfirmSubmit?: () => Promise<void>;
  onResetSubmissionFeedback?: () => void;
  onBackToWelcome: () => void;
}

type FieldRowDescriptor<T> = {
  label: string;
  field: OnboardingField<T>;
  kind?: "text" | "inr" | "boolean" | "count" | "years";
};

function FieldRow({ label, field, kind = "text" }: FieldRowDescriptor<unknown>) {
  const tone =
    field.status === "known"
      ? "success"
      : field.status === "zero" || field.status === "unknown"
        ? "warning"
        : "neutral";

  return (
    <li className="flex flex-col justify-between gap-1.5 py-2.5 sm:flex-row sm:items-center">
      <div>
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{formatFieldDisplay(field, kind)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={tone}>{FIELD_STATUS_LABEL[field.status]}</StatusBadge>
        {field.source !== "none" ? (
          <StatusBadge tone="info">
            {field.source === "manual" ? "Manual" : "AI Extracted"}
          </StatusBadge>
        ) : null}
      </div>
    </li>
  );
}

export function SharedReviewFoundation({
  record,
  extractions,
  pendingExtractions = [],
  submissionState = "idle",
  submissionMessage = null,
  submissionReferenceId = null,
  lastCollectionMode,
  onEditInManual,
  onEditInConversational,
  onConfirmSubmit = async () => {},
  onResetSubmissionFeedback = () => {},
  onBackToWelcome,
}: SharedReviewFoundationProps) {
  const { locale, m } = useAppMessages();
  const serviceMode = getServiceMode();
  const sections: Array<{
    key: OnboardingCategoryKey;
    code: string;
    title: string;
    rows: Array<FieldRowDescriptor<unknown>>;
  }> = [
    {
      key: "personal",
      code: "A",
      title: m.onboarding.catA,
      rows: [
        { label: "Full name", field: record.personal.fullName },
        { label: "Date of birth", field: record.personal.dateOfBirth },
        { label: "Age", field: record.personal.ageYears, kind: "years" },
        { label: "City & location", field: record.personal.cityAndLocation },
        { label: "Occupation", field: record.personal.occupation },
        { label: "Employment type", field: record.personal.employmentType },
        { label: "Income source", field: record.personal.incomeSource },
      ],
    },
    {
      key: "family",
      code: "B",
      title: m.onboarding.catB,
      rows: [
        { label: "Marital status", field: record.family.maritalStatus },
        { label: "Number of dependents", field: record.family.dependentCount, kind: "count" },
        { label: "Relationships", field: record.family.dependentRelationships },
        { label: "Approximate age summary", field: record.family.dependentAgeSummary },
        {
          label: "Financially supports dependents",
          field: record.family.financiallySupportsDependents,
          kind: "boolean",
        },
        { label: "Financial support level", field: record.family.financialSupportLevel },
      ],
    },
    {
      key: "responsibilities",
      code: "C",
      title: m.onboarding.catC,
      rows: [
        {
          label: "Approximate monthly income",
          field: record.responsibilities.approximateMonthlyIncomeInr,
          kind: "inr",
        },
        { label: "Income frequency", field: record.responsibilities.incomeFrequency },
        {
          label: "Approximate monthly household expenses",
          field: record.responsibilities.approximateMonthlyExpensesInr,
          kind: "inr",
        },
        {
          label: "Existing loans",
          field: record.responsibilities.hasExistingLoans,
          kind: "boolean",
        },
        { label: "Loan type", field: record.responsibilities.loanType },
        {
          label: "Outstanding loan balance",
          field: record.responsibilities.outstandingLoanBalanceInr,
          kind: "inr",
        },
        { label: "Monthly EMI", field: record.responsibilities.monthlyEmiInr, kind: "inr" },
        {
          label: "Future financial responsibilities & goals",
          field: record.responsibilities.futureResponsibilitiesSummary,
        },
        {
          label: "Future goal time horizon",
          field: record.responsibilities.futureGoalHorizonYears,
          kind: "years",
        },
      ],
    },
    {
      key: "protection",
      code: "D",
      title: "Existing Life Insurance Protection",
      rows: [
        {
          label: "Individual life insurance held",
          field: record.protection.hasIndividualLifeInsurance,
          kind: "boolean",
        },
        {
          label: "Employer-provided life insurance",
          field: record.protection.hasEmployerLifeInsurance,
          kind: "boolean",
        },
        {
          label: "Approximate coverage amount",
          field: record.protection.approximateCoverageAmountInr,
          kind: "inr",
        },
        { label: "Policy status", field: record.protection.policyStatus },
      ],
    },
  ];

  return (
    <section
      aria-labelledby="shared-review-title"
      data-testid="shared-review-panel"
      className="mx-auto max-w-5xl space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/90 px-4 py-3 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onBackToWelcome}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{m.common.back}</span>
          </Button>
          <StatusBadge tone="success">{m.onboarding.reviewTitle}</StatusBadge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onEditInManual("personal")}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "en" ? "Return to Text Mode" : m.onboarding.textModeTitle}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEditInConversational("personal")}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>
              {locale === "en" ? "Return to Talk to NaviSuRe" : m.onboarding.voiceModeTitle}
            </span>
          </Button>
        </div>
      </div>

      <Card className="bg-card/92 backdrop-blur-sm">
        <CardHeader className="space-y-2 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-accent">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Single Shared Convergence Destination</span>
            </span>
            <span className="text-xs text-muted-foreground">
              {lastCollectionMode
                ? `Arrived from: ${lastCollectionMode === "manual" ? "Text Onboarding" : "Talk to NaviSuRe"}`
                : "Shared Review Preview"}
            </span>
          </div>
          <h1
            id="shared-review-title"
            className="font-display text-2xl font-medium leading-tight tracking-tight text-foreground"
          >
            {locale === "en" ? "Review Your Shared Onboarding Profile" : m.onboarding.reviewTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Whether entered through guided text forms or spoken/typed with NaviSuRe, every section
            converges into this exact review layout before confirmation and saving.
          </p>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {sections.map((section) => (
            <div
              key={section.key}
              className="rounded-xl border border-border bg-surface/80 p-4"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {section.code}. {section.title}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEditInManual(section.key)}
                    className="text-xs font-medium text-primary hover:underline dark:text-accent"
                  >
                    Edit in Text
                  </button>
                  <span className="text-xs text-muted-foreground" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditInConversational(section.key)}
                    className="text-xs font-medium text-primary hover:underline dark:text-accent"
                  >
                    Discuss with AI
                  </button>
                </div>
              </div>
              <ul className="divide-y divide-border/70">
                {section.rows.map((row) => (
                  <FieldRow key={row.label} {...row} />
                ))}
              </ul>
            </div>
          ))}

          {/* Explicit Customer Confirmation Gate (Stage F4-D) */}
          <OnboardingConfirmationGate
            record={record}
            extractions={extractions}
            pendingExtractions={pendingExtractions}
            submissionState={submissionState}
            submissionMessage={submissionMessage}
            submissionReferenceId={submissionReferenceId}
            serviceMode={serviceMode}
            onConfirmSubmit={onConfirmSubmit}
            onResetFeedback={onResetSubmissionFeedback}
            onResolvePendingExtractions={onEditInConversational}
            onEditInManual={onEditInManual}
          />
        </CardContent>
      </Card>
    </section>
  );
}
