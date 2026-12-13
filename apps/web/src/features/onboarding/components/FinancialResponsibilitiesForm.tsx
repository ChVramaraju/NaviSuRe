"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, CheckCircle2, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  financialResponsibilitiesFormSchema,
  INCOME_FREQUENCY_OPTIONS,
  LOAN_TYPE_OPTIONS,
  parseNonNegativeInr,
  type FinancialResponsibilitiesFormValues,
} from "../model/onboardingF4CSchemas";
import {
  formatInrAmount,
  type OnboardingFieldStatus,
  type SharedOnboardingRecord,
} from "../model/onboardingState";

export interface FinancialResponsibilitiesFormProps {
  responsibilities: SharedOnboardingRecord["responsibilities"];
  onBackCategory: () => void;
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
}

function buildDefaults(
  resp: SharedOnboardingRecord["responsibilities"],
): FinancialResponsibilitiesFormValues {
  const incomeMode: FinancialResponsibilitiesFormValues["incomeMode"] =
    resp.approximateMonthlyIncomeInr.status === "zero"
      ? "zero"
      : resp.approximateMonthlyIncomeInr.status === "unknown"
        ? "unknown"
        : "known";

  const expensesMode: FinancialResponsibilitiesFormValues["expensesMode"] =
    resp.approximateMonthlyExpensesInr.status === "zero"
      ? "zero"
      : resp.approximateMonthlyExpensesInr.status === "unknown"
        ? "unknown"
        : "known";

  const loanStatus: FinancialResponsibilitiesFormValues["loanStatus"] =
    resp.hasExistingLoans.status === "unknown"
      ? "unknown"
      : resp.hasExistingLoans.status === "known" && resp.hasExistingLoans.value === false
        ? "no"
        : "yes";

  const futureGoalsMode: FinancialResponsibilitiesFormValues["futureGoalsMode"] =
    resp.futureResponsibilitiesSummary.status === "not_applicable"
      ? "none"
      : resp.futureResponsibilitiesSummary.status === "unknown"
        ? "unknown"
        : "known";

  return {
    incomeMode,
    monthlyIncomeInput:
      incomeMode === "known" && resp.approximateMonthlyIncomeInr.value !== null
        ? String(resp.approximateMonthlyIncomeInr.value)
        : "",
    incomeFrequency: resp.incomeFrequency.value ?? "monthly",
    expensesMode,
    monthlyExpensesInput:
      expensesMode === "known" && resp.approximateMonthlyExpensesInr.value !== null
        ? String(resp.approximateMonthlyExpensesInr.value)
        : "",
    loanStatus,
    loanType: resp.loanType.value ?? "Home loan",
    outstandingBalanceMode:
      resp.outstandingLoanBalanceInr.status === "unknown" ? "unknown" : "known",
    outstandingBalanceInput:
      resp.outstandingLoanBalanceInr.status === "known" &&
      resp.outstandingLoanBalanceInr.value !== null
        ? String(resp.outstandingLoanBalanceInr.value)
        : "",
    emiMode: resp.monthlyEmiInr.status === "unknown" ? "unknown" : "known",
    monthlyEmiInput:
      resp.monthlyEmiInr.status === "known" && resp.monthlyEmiInr.value !== null
        ? String(resp.monthlyEmiInr.value)
        : "",
    futureGoalsMode,
    futureResponsibilitiesSummary: resp.futureResponsibilitiesSummary.value ?? "",
    horizonMode:
      resp.futureGoalHorizonYears.status === "unknown"
        ? "unknown"
        : resp.futureGoalHorizonYears.status === "not_applicable"
          ? "not_applicable"
          : "known",
    futureGoalHorizonInput:
      resp.futureGoalHorizonYears.status === "known" && resp.futureGoalHorizonYears.value !== null
        ? String(resp.futureGoalHorizonYears.value)
        : "",
  };
}

export function FinancialResponsibilitiesForm({
  responsibilities,
  onBackCategory,
  onSaveResponsibilities,
}: FinancialResponsibilitiesFormProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const form = useForm<FinancialResponsibilitiesFormValues>({
    resolver: zodResolver(financialResponsibilitiesFormSchema),
    mode: "onTouched",
    defaultValues: buildDefaults(responsibilities),
  });

  useEffect(() => {
    form.reset(buildDefaults(responsibilities));
  }, [responsibilities, form]);

  const incomeMode = useWatch({ control: form.control, name: "incomeMode" });
  const monthlyIncomeRaw = useWatch({ control: form.control, name: "monthlyIncomeInput" }) ?? "";
  const expensesMode = useWatch({ control: form.control, name: "expensesMode" });
  const loanStatus = useWatch({ control: form.control, name: "loanStatus" });
  const outstandingBalanceMode = useWatch({
    control: form.control,
    name: "outstandingBalanceMode",
  });
  const emiMode = useWatch({ control: form.control, name: "emiMode" });
  const futureGoalsMode = useWatch({ control: form.control, name: "futureGoalsMode" });
  const horizonMode = useWatch({ control: form.control, name: "horizonMode" });

  const previewIncomeInr = parseNonNegativeInr(monthlyIncomeRaw);

  const commitValues = (values: FinancialResponsibilitiesFormValues, advanceNext: boolean) => {
    const noLoans = values.loanStatus === "no";
    const unknownLoans = values.loanStatus === "unknown";
    const parsedIncome = parseNonNegativeInr(values.monthlyIncomeInput);
    const parsedExpenses = parseNonNegativeInr(values.monthlyExpensesInput);
    const parsedBal = parseNonNegativeInr(values.outstandingBalanceInput);
    const parsedEmi = parseNonNegativeInr(values.monthlyEmiInput);

    onSaveResponsibilities(
      {
        approximateMonthlyIncomeInr:
          values.incomeMode === "zero"
            ? { value: 0, status: "zero" }
            : values.incomeMode === "unknown"
              ? { value: null, status: "unknown" }
              : { value: parsedIncome, status: "known" },
        incomeFrequency: { value: values.incomeFrequency, status: "known" },
        approximateMonthlyExpensesInr:
          values.expensesMode === "zero"
            ? { value: 0, status: "zero" }
            : values.expensesMode === "unknown"
              ? { value: null, status: "unknown" }
              : { value: parsedExpenses, status: "known" },
        hasExistingLoans: noLoans
          ? { value: false, status: "known" }
          : unknownLoans
            ? { value: null, status: "unknown" }
            : { value: true, status: "known" },
        loanType: noLoans
          ? { value: null, status: "not_applicable" }
          : unknownLoans
            ? { value: null, status: "unknown" }
            : { value: values.loanType.trim(), status: "known" },
        outstandingLoanBalanceInr: noLoans
          ? { value: 0, status: "zero" }
          : unknownLoans || values.outstandingBalanceMode === "unknown"
            ? { value: null, status: "unknown" }
            : { value: parsedBal, status: "known" },
        monthlyEmiInr: noLoans
          ? { value: 0, status: "zero" }
          : unknownLoans || values.emiMode === "unknown"
            ? { value: null, status: "unknown" }
            : { value: parsedEmi, status: "known" },
        futureResponsibilitiesSummary:
          values.futureGoalsMode === "none"
            ? { value: null, status: "not_applicable" }
            : values.futureGoalsMode === "unknown"
              ? { value: null, status: "unknown" }
              : { value: values.futureResponsibilitiesSummary.trim(), status: "known" },
        futureGoalHorizonYears:
          values.futureGoalsMode === "none" || values.horizonMode === "not_applicable"
            ? { value: null, status: "not_applicable" }
            : values.futureGoalsMode === "unknown" || values.horizonMode === "unknown"
              ? { value: null, status: "unknown" }
              : { value: Number(values.futureGoalHorizonInput), status: "known" },
      },
      advanceNext,
    );
    setSavedNotice(true);
  };

  return (
    <form
      noValidate
      data-testid="financial-responsibilities-form"
      onSubmit={form.handleSubmit((values) => commitValues(values, true))}
      className="space-y-5"
    >
      {/* Income & Frequency */}
      <div className="space-y-2.5 rounded-xl border border-border bg-surface/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">
            Approximate monthly income (INR)
          </p>
          {incomeMode === "known" && previewIncomeInr !== null && previewIncomeInr > 0 ? (
            <StatusBadge tone="accent">{formatInrAmount(previewIncomeInr)} / month</StatusBadge>
          ) : null}
        </div>

        <div role="group" aria-label="Monthly income status" className="flex flex-wrap gap-2">
          {(
            [
              ["known", "Specify INR"],
              ["zero", "Explicitly ₹0"],
              ["unknown", "Unknown (Not ₹0)"],
            ] as const
          ).map(([modeKey, label]) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => {
                form.setValue("incomeMode", modeKey, { shouldValidate: false });
                setSavedNotice(false);
              }}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                incomeMode === modeKey
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-card text-foreground hover:bg-elevated"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {incomeMode === "known" ? (
            <div className="space-y-1">
              <label htmlFor="onb-monthly-income" className="block text-xs text-muted-foreground">
                Monthly take-home or average (INR)
              </label>
              <input
                id="onb-monthly-income"
                type="text"
                inputMode="numeric"
                placeholder="e.g., 60000"
                aria-invalid={Boolean(form.formState.errors.monthlyIncomeInput)}
                {...form.register("monthlyIncomeInput", { onChange: () => setSavedNotice(false) })}
                className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
              />
              {form.formState.errors.monthlyIncomeInput ? (
                <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                  {form.formState.errors.monthlyIncomeInput.message}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-elevated/70 px-3 py-2 text-xs text-muted-foreground">
              <Info className="h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
              <span>
                {incomeMode === "zero"
                  ? "Recorded as Explicitly ₹0."
                  : "Marked as Unknown (never treated as ₹0)."}
              </span>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="onb-income-freq" className="block text-xs text-muted-foreground">
              Income frequency
            </label>
            <select
              id="onb-income-freq"
              {...form.register("incomeFrequency", { onChange: () => setSavedNotice(false) })}
              className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
            >
              {INCOME_FREQUENCY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Household Expenses */}
      <div className="space-y-2.5 rounded-xl border border-border bg-surface/80 p-4">
        <p className="text-xs font-semibold text-foreground">
          Approximate monthly household expenses (INR)
        </p>
        <div role="group" aria-label="Household expenses status" className="flex flex-wrap gap-2">
          {(
            [
              ["known", "Specify INR"],
              ["zero", "Explicitly ₹0"],
              ["unknown", "Unknown (Not ₹0)"],
            ] as const
          ).map(([modeKey, label]) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => {
                form.setValue("expensesMode", modeKey, { shouldValidate: false });
                setSavedNotice(false);
              }}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                expensesMode === modeKey
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-card text-foreground hover:bg-elevated"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {expensesMode === "known" ? (
          <div className="space-y-1">
            <label htmlFor="onb-monthly-expenses" className="block text-xs text-muted-foreground">
              Essential groceries, rent, utilities &amp; school fees (INR/month)
            </label>
            <input
              id="onb-monthly-expenses"
              type="text"
              inputMode="numeric"
              placeholder="e.g., 35000"
              aria-invalid={Boolean(form.formState.errors.monthlyExpensesInput)}
              {...form.register("monthlyExpensesInput", { onChange: () => setSavedNotice(false) })}
              className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
            />
            {form.formState.errors.monthlyExpensesInput ? (
              <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                {form.formState.errors.monthlyExpensesInput.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Combined / Primary Loan Summary (Approved Q1 Decision) */}
      <div className="space-y-3 rounded-xl border border-border bg-surface/80 p-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">
            Existing loans (one combined / primary summary)
          </p>
          <p className="text-[11px] text-muted-foreground">
            Do you currently carry any active home, education, vehicle, or personal loan?
          </p>
        </div>

        <div role="group" aria-label="Existing loans status" className="flex flex-wrap gap-2">
          {(
            [
              ["yes", "Yes — Active Loan(s)"],
              ["no", "No Loans (₹0 Balance)"],
              ["unknown", "Unknown (Not ₹0)"],
            ] as const
          ).map(([statusKey, label]) => (
            <button
              key={statusKey}
              type="button"
              onClick={() => {
                form.setValue("loanStatus", statusKey, { shouldValidate: false });
                setSavedNotice(false);
              }}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                loanStatus === statusKey
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-card text-foreground hover:bg-elevated"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loanStatus === "yes" ? (
          <div className="grid grid-cols-1 gap-3 border-t border-border/70 pt-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="onb-loan-type" className="block text-xs text-muted-foreground">
                Loan type (primary or combined)
              </label>
              <select
                id="onb-loan-type"
                {...form.register("loanType", { onChange: () => setSavedNotice(false) })}
                className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground"
              >
                {LOAN_TYPE_OPTIONS.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="onb-loan-balance" className="block text-xs text-muted-foreground">
                  Outstanding balance (INR)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={outstandingBalanceMode === "unknown"}
                    onChange={(e) => {
                      form.setValue(
                        "outstandingBalanceMode",
                        e.target.checked ? "unknown" : "known",
                        { shouldValidate: true },
                      );
                      setSavedNotice(false);
                    }}
                    className="h-3.5 w-3.5 rounded accent-primary"
                  />
                  <span>Unknown balance</span>
                </label>
              </div>
              {outstandingBalanceMode === "known" ? (
                <>
                  <input
                    id="onb-loan-balance"
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g., 2000000"
                    aria-invalid={Boolean(form.formState.errors.outstandingBalanceInput)}
                    {...form.register("outstandingBalanceInput", {
                      onChange: () => setSavedNotice(false),
                    })}
                    className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
                  />
                  {form.formState.errors.outstandingBalanceInput ? (
                    <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                      {form.formState.errors.outstandingBalanceInput.message}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Balance marked Unknown.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="onb-monthly-emi" className="block text-xs text-muted-foreground">
                  Monthly EMI (INR)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={emiMode === "unknown"}
                    onChange={(e) => {
                      form.setValue("emiMode", e.target.checked ? "unknown" : "known", {
                        shouldValidate: true,
                      });
                      setSavedNotice(false);
                    }}
                    className="h-3.5 w-3.5 rounded accent-primary"
                  />
                  <span>Unknown EMI</span>
                </label>
              </div>
              {emiMode === "known" ? (
                <>
                  <input
                    id="onb-monthly-emi"
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g., 18500"
                    aria-invalid={Boolean(form.formState.errors.monthlyEmiInput)}
                    {...form.register("monthlyEmiInput", { onChange: () => setSavedNotice(false) })}
                    className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
                  />
                  {form.formState.errors.monthlyEmiInput ? (
                    <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                      {form.formState.errors.monthlyEmiInput.message}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">EMI marked Unknown until clarified.</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {loanStatus === "no"
              ? "Recorded as Explicitly Zero (₹0) loans; loan details marked Not Applicable."
              : "Loan status recorded as Unknown (never treated as ₹0)."}
          </p>
        )}
      </div>

      {/* Future Goals & Time Horizon */}
      <div className="space-y-3 rounded-xl border border-border bg-surface/80 p-4">
        <p className="text-xs font-semibold text-foreground">
          Major future financial responsibilities &amp; goals
        </p>
        <div role="group" aria-label="Future goals status" className="flex flex-wrap gap-2">
          {(
            [
              ["known", "Specify Goals"],
              ["none", "None Planned"],
              ["unknown", "Unknown / Unsure"],
            ] as const
          ).map(([modeKey, label]) => (
            <button
              key={modeKey}
              type="button"
              onClick={() => {
                form.setValue("futureGoalsMode", modeKey, { shouldValidate: false });
                if (modeKey === "none") {
                  form.setValue("horizonMode", "not_applicable", { shouldValidate: false });
                } else if (form.getValues("horizonMode") === "not_applicable") {
                  form.setValue("horizonMode", "known", { shouldValidate: false });
                }
                setSavedNotice(false);
              }}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${
                futureGoalsMode === modeKey
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-card text-foreground hover:bg-elevated"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {futureGoalsMode === "known" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="onb-future-goals" className="block text-xs text-muted-foreground">
                Key milestones to protect
              </label>
              <input
                id="onb-future-goals"
                type="text"
                placeholder="e.g., Child undergraduate education & parent healthcare reserve"
                aria-invalid={Boolean(form.formState.errors.futureResponsibilitiesSummary)}
                {...form.register("futureResponsibilitiesSummary", {
                  onChange: () => setSavedNotice(false),
                })}
                className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
              />
              {form.formState.errors.futureResponsibilitiesSummary ? (
                <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                  {form.formState.errors.futureResponsibilitiesSummary.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label htmlFor="onb-goal-horizon" className="block text-xs text-muted-foreground">
                  Horizon (years)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={horizonMode === "unknown"}
                    onChange={(e) => {
                      form.setValue("horizonMode", e.target.checked ? "unknown" : "known", {
                        shouldValidate: true,
                      });
                      setSavedNotice(false);
                    }}
                    className="h-3.5 w-3.5 rounded accent-primary"
                  />
                  <span>Unknown</span>
                </label>
              </div>
              {horizonMode === "known" ? (
                <>
                  <input
                    id="onb-goal-horizon"
                    type="number"
                    min={1}
                    max={50}
                    placeholder="e.g., 12"
                    aria-invalid={Boolean(form.formState.errors.futureGoalHorizonInput)}
                    {...form.register("futureGoalHorizonInput", {
                      onChange: () => setSavedNotice(false),
                    })}
                    className="h-10 w-full rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
                  />
                  {form.formState.errors.futureGoalHorizonInput ? (
                    <p role="alert" className="text-xs text-[var(--nsr-error-text)]">
                      {form.formState.errors.futureGoalHorizonInput.message}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="pt-1 text-xs text-muted-foreground">Horizon marked Unknown.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {savedNotice ? (
        <p
          role="status"
          data-testid="responsibilities-saved-notice"
          className="flex items-center gap-1.5 text-xs font-medium text-[var(--nsr-success-text)]"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Financial responsibilities saved to the shared onboarding record.</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onBackCategory}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Previous: Family</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={form.handleSubmit((values) => commitValues(values, false))}
          >
            Save Responsibilities
          </Button>
          <Button type="submit" data-testid="responsibilities-save-continue">
            <span>Save &amp; Continue to Protection</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </form>
  );
}
