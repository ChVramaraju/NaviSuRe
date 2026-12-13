"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Mail, MessageSquareText, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAppMessages } from "@/i18n/useAppMessages";
import { advisorCommunicationDraftSchema } from "../model/advisorPortalSchemas";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

type CommFormInput = z.infer<typeof advisorCommunicationDraftSchema>;

export function AdvisorCommunicationExperience() {
  const { m } = useAppMessages();
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const communications = useAdvisorPortalStore((s) => s.communications);
  const logCommunicationDraft = useAdvisorPortalStore((s) => s.logCommunicationDraft);

  const ownedAppts = appointments.filter((a) => a.advisorId === activeAdvisorId);
  const myComms = communications.filter((c) => c.advisorId === activeAdvisorId);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CommFormInput>({
    resolver: zodResolver(advisorCommunicationDraftSchema),
    defaultValues: {
      appointmentId: ownedAppts[0]?.appointmentId ?? "",
      channel: "in_app_note",
      subject: "",
      bodyPreview: "",
    },
  });

  const onSubmit = (values: CommFormInput) => {
    const res = logCommunicationDraft(values);
    if (res.ok) {
      reset({ ...values, subject: "", bodyPreview: "" });
    }
  };

  return (
    <div data-testid="advisor-communications-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          Honest Messaging Boundaries · Stage 9 Provider Pending
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Client Communication & Session Log
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          {m.advisorPortal.draftOnlyNotice}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-5"
          noValidate
        >
          <h2 className="font-display text-base font-semibold text-foreground">
            Draft Client Message / Session Note
          </h2>

          <div className="space-y-1.5">
            <label htmlFor="comm-appt" className="text-xs font-semibold text-foreground">
              Target Consented Consultation
            </label>
            <select
              id="comm-appt"
              {...register("appointmentId")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            >
              {ownedAppts.map((a) => (
                <option key={a.appointmentId} value={a.appointmentId}>
                  {a.customerDisplayName} — {a.topic}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="comm-channel" className="text-xs font-semibold text-foreground">
              Channel
            </label>
            <select
              id="comm-channel"
              {...register("channel")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            >
              <option value="in_app_note">In-App Session Note (Local Preview)</option>
              <option value="email">Email Draft (Provider Pending Stage 9)</option>
              <option value="whatsapp">WhatsApp Draft (Meta Provider Pending)</option>
              <option value="sms">SMS Reminder Draft (Provider Pending)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="comm-subject" className="text-xs font-semibold text-foreground">
              Subject / Agenda Header
            </label>
            <input
              id="comm-subject"
              type="text"
              {...register("subject")}
              className="w-full rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            />
            {errors.subject && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{errors.subject.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="comm-body" className="text-xs font-semibold text-foreground">
              Message Content (Draft Logged Only)
            </label>
            <textarea
              id="comm-body"
              rows={3}
              {...register("bodyPreview")}
              className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground"
            />
            {errors.bodyPreview && (
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {errors.bodyPreview.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log Draft in Local Preview</span>
          </button>
        </form>

        <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-foreground">
            Recorded Session Notes & Provider Queue ({myComms.length})
          </h2>
          {myComms.map((entry) => (
            <article
              key={entry.communicationId}
              className="space-y-2 rounded-xl border border-border bg-surface/75 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {entry.channel === "email" ? (
                    <Mail className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                  ) : (
                    <MessageSquareText
                      className="h-4 w-4 text-primary dark:text-accent"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-xs font-semibold text-foreground">{entry.subject}</span>
                </div>
                <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                  {entry.channel} ·{" "}
                  {entry.deliveryState === "provider_unavailable_pending_stage_9"
                    ? "Provider Pending"
                    : "Local Draft"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{entry.bodyPreview}</p>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Customer: {entry.customerDisplayName}</span>
              </p>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
