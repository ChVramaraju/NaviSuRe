"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Clock3, Eye, Lock } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { cn } from "@/lib/cn";
import {
  ADVISOR_OUTCOME_OPTIONS,
  advisorFollowUpNoteSchema,
  type AdvisorFollowUpNoteInput,
} from "../model/advisorPortalSchemas";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

const OUTCOME_LABELS: Record<(typeof ADVISOR_OUTCOME_OPTIONS)[number], string> = {
  guidance_completed: "Guidance Completed",
  follow_up_needed: "Follow-Up Call Needed",
  refer_to_needs_recheck: "Refer to Needs Analysis Recheck",
  policy_review_pending: "Customer Consent / Policy Review Pending",
};

export function AdvisorFollowUpExperience() {
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "completed">("all");
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const followUps = useAdvisorPortalStore((s) => s.followUps);
  const addOrUpdateFollowUp = useAdvisorPortalStore((s) => s.addOrUpdateFollowUp);
  const toggleFollowUpStatus = useAdvisorPortalStore((s) => s.toggleFollowUpStatus);

  const ownedAppts = appointments.filter((a) => a.advisorId === activeAdvisorId);
  const myFollowUps = followUps.filter(
    (f) => f.advisorId === activeAdvisorId && (statusFilter === "all" || f.status === statusFilter),
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdvisorFollowUpNoteInput>({
    resolver: zodResolver(advisorFollowUpNoteSchema),
    defaultValues: {
      appointmentId: ownedAppts[0]?.appointmentId ?? "",
      dueDateIst: "2026-12-17",
      priority: "medium",
      consultationOutcome: "guidance_completed",
      summaryText: "",
      recommendedCustomerAction: "",
      privateInternalNote: "",
      customerVisibleDraft: "",
      shareFollowUpWithCustomer: false,
    },
  });

  const shareDraft = useWatch({ control, name: "shareFollowUpWithCustomer" });

  const onSubmit = (values: AdvisorFollowUpNoteInput) => {
    const res = addOrUpdateFollowUp(values);
    if (res.ok) {
      reset({
        ...values,
        summaryText: "",
        recommendedCustomerAction: "",
        privateInternalNote: "",
        customerVisibleDraft: "",
      });
    }
  };

  return (
    <div data-testid="advisor-follow-ups-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          Post-Consultation Documentation & Follow-Up Reminders
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Follow-Ups & Structured Consultation Notes
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Maintain clean separation between Private Advisor Prep Notes and optional Customer-Visible
          Next-Step Drafts. Drafts are never dispatched externally in Local Preview.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-5"
          noValidate
        >
          <h2 className="font-display text-base font-semibold text-foreground">
            Record Consultation Follow-Up
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="fu-appt" className="text-xs font-semibold text-foreground">
              Linked Consultation
            </label>
            <select
              id="fu-appt"
              {...register("appointmentId")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            >
              {ownedAppts.map((a) => (
                <option key={a.appointmentId} value={a.appointmentId}>
                  {a.customerDisplayName} — {a.topic}
                </option>
              ))}
            </select>
            {errors.appointmentId && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.appointmentId.message}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="fu-due" className="text-xs font-semibold text-foreground">
                Due Date (IST)
              </label>
              <input
                id="fu-due"
                type="date"
                {...register("dueDateIst")}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fu-priority" className="text-xs font-semibold text-foreground">
                Priority
              </label>
              <select
                id="fu-priority"
                {...register("priority")}
                className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fu-outcome" className="text-xs font-semibold text-foreground">
              Consultation Outcome Category
            </label>
            <select
              id="fu-outcome"
              {...register("consultationOutcome")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            >
              {ADVISOR_OUTCOME_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {OUTCOME_LABELS[opt]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fu-summary" className="text-xs font-semibold text-foreground">
              Structured Consultation Summary
            </label>
            <textarea
              id="fu-summary"
              rows={3}
              {...register("summaryText")}
              placeholder="Summarize transparent product trade-offs or next questions..."
              className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground"
            />
            {errors.summaryText && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.summaryText.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fu-action" className="text-xs font-semibold text-foreground">
              Recommended Customer Next Step
            </label>
            <input
              id="fu-action"
              type="text"
              {...register("recommendedCustomerAction")}
              placeholder="e.g., Recheck Needs Analysis with updated loan EMI"
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            />
            {errors.recommendedCustomerAction && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.recommendedCustomerAction.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fu-private" className="text-xs font-semibold text-foreground">
              Private Advisor Internal Note (Never Shared with Customer)
            </label>
            <textarea
              id="fu-private"
              rows={2}
              {...register("privateInternalNote")}
              className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              {...register("shareFollowUpWithCustomer")}
              className="h-4 w-4 rounded accent-primary"
            />
            <span>Prepare Customer-Visible Next-Step Summary Draft</span>
          </label>

          {shareDraft && (
            <div className="space-y-1.5">
              <label htmlFor="fu-visible-draft" className="text-xs font-semibold text-foreground">
                Customer-Visible Draft (Local Preview Only — Not Transmitted)
              </label>
              <textarea
                id="fu-visible-draft"
                rows={2}
                {...register("customerVisibleDraft")}
                className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground"
              />
            </div>
          )}

          <button
            type="submit"
            data-testid="save-follow-up-btn"
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Save Structured Follow-Up
          </button>
        </form>

        {/* Follow-Up List */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-4">
            <h2 className="font-display text-base font-semibold text-foreground">
              Follow-Up Tasks & Notes ({myFollowUps.length})
            </h2>
            <div className="flex gap-1.5" role="group" aria-label="Filter follow-ups">
              {(["all", "open", "completed"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-medium capitalize",
                    statusFilter === key
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-surface text-foreground",
                  )}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {myFollowUps.map((fu) => (
              <article
                key={fu.followUpId}
                data-testid={`followup-card-${fu.followUpId}`}
                className="space-y-2.5 rounded-2xl border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {fu.customerDisplayName}
                    </p>
                    <p className="text-[11px] text-primary dark:text-accent">
                      {OUTCOME_LABELS[fu.consultationOutcome]} · Due {fu.dueAt.slice(0, 10)} IST
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFollowUpStatus(fu.followUpId)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold",
                      fu.status === "completed"
                        ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-200",
                    )}
                  >
                    {fu.status === "completed" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span className="capitalize">{fu.status}</span>
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-foreground">{fu.summaryText}</p>
                <p className="text-xs text-muted-foreground">
                  <strong className="text-foreground">Recommended Step:</strong>{" "}
                  {fu.recommendedCustomerAction}
                </p>

                {fu.privateInternalNote && (
                  <div className="flex items-start gap-2 rounded-xl border border-border bg-surface p-2.5 text-[11px] text-muted-foreground">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-foreground">Private Note:</strong>{" "}
                      {fu.privateInternalNote}
                    </span>
                  </div>
                )}

                {fu.shareFollowUpWithCustomer && fu.customerVisibleDraft && (
                  <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/5 p-2.5 text-[11px] text-muted-foreground dark:border-accent/25 dark:bg-accent/8">
                    <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" />
                    <span>
                      <strong className="text-foreground">
                        Customer-Visible Draft (Not Sent in Local Preview):
                      </strong>{" "}
                      {fu.customerVisibleDraft}
                    </span>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
