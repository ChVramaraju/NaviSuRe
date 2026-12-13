"use client";

import { Bot, FileLock2, Send, Sparkles } from "lucide-react";
import { useState } from "react";
import { projectBriefForAdvisorAppointment } from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

const QUICK_PROMPTS = [
  "Prepare 3 neutral consultation prep questions",
  "Check disclosure and financial math boundaries",
  "Draft closing checklist before logging follow-up",
] as const;

export function AdvisorAiExperience() {
  const [prompt, setPrompt] = useState("");
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const selectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.selectedCustomerBriefApptId,
  );
  const setSelectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.setSelectedCustomerBriefApptId,
  );
  const aiMessages = useAdvisorPortalStore((s) => s.aiMessages);
  const sendAdvisorAiMessage = useAdvisorPortalStore((s) => s.sendAdvisorAiMessage);

  const ownedAppts = appointments.filter((a) => a.advisorId === activeAdvisorId);
  const selectedAppt =
    ownedAppts.find((a) => a.appointmentId === selectedCustomerBriefApptId) ??
    ownedAppts[0] ??
    null;
  const brief = selectedAppt
    ? projectBriefForAdvisorAppointment(selectedAppt, activeAdvisorId)
    : null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    const res = sendAdvisorAiMessage(prompt, "text");
    if (res.ok) setPrompt("");
  };

  return (
    <div data-testid="advisor-ai-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
              Isolated Advisor Copilot · Stage 7 LangGraph Pending
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
              Advisor AI Preparation Workspace
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
              Strictly scoped to consented appointment summaries. Never accesses customer Unified AI
              history, unconsented PolicyLens documents, or financial engine math.
            </p>
          </div>

          <label className="space-y-1 text-xs">
            <span className="block font-semibold text-foreground">Scoped Consultation Brief</span>
            <select
              value={selectedAppt?.appointmentId ?? ""}
              onChange={(e) => setSelectedCustomerBriefApptId(e.target.value)}
              className="rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
            >
              {ownedAppts.map((a) => (
                <option key={a.appointmentId} value={a.appointmentId}>
                  {a.customerDisplayName} — {a.topic}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1">
            <FileLock2 className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
            PolicyLens PDFs/OCRs Isolated
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1">
            <FileLock2 className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
            Customer Unified AI History Isolated
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 font-medium text-amber-800 dark:text-amber-200">
            Simulated Local Preview Responses Only
          </span>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="flex min-h-[440px] flex-col justify-between gap-5 rounded-2xl border border-border/80 bg-card/92 p-6 shadow-sm backdrop-blur-[2px] lg:col-span-8">
          <div className="space-y-3.5">
            {aiMessages.map((msg) => (
              <article
                key={msg.messageId}
                className={
                  msg.role === "assistant"
                    ? "rounded-xl border border-border bg-surface/80 p-4"
                    : "ml-auto max-w-[85%] rounded-xl bg-primary p-3.5 text-primary-foreground"
                }
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold">
                  {msg.role === "assistant" && (
                    <Bot className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                  )}
                  <span>
                    {msg.role === "assistant"
                      ? "Simulated Advisor AI (Local Preview)"
                      : "Advisor Query"}
                  </span>
                </div>
                <p className="whitespace-pre-line text-xs leading-relaxed">{msg.content}</p>
              </article>
            ))}
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendAdvisorAiMessage(q, "text")}
                  className="inline-flex items-center gap-1 rounded-full border border-border-interactive bg-surface px-3 py-1 text-[11px] font-medium text-foreground hover:bg-background"
                >
                  <Sparkles className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                  <span>{q}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                aria-label="Ask isolated Advisor AI"
                placeholder="Ask for neutral prep questions or disclosure boundaries..."
                className="min-w-0 flex-1 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
              />
              <button
                type="submit"
                data-testid="send-advisor-ai-btn"
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>

        <aside className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs lg:col-span-4">
          <h2 className="font-display text-base font-semibold text-foreground">
            Active Consent Scope
          </h2>
          {brief ? (
            <div className="space-y-2 text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">{brief.customerDisplayName}</p>
              <p>Topic: {brief.topic}</p>
              <p>
                Financial Gap:{" "}
                <strong className="text-foreground">
                  {brief.sharedFinancialGapSummary ?? "Redacted by customer"}
                </strong>
              </p>
              <p>
                Horizon:{" "}
                <strong className="text-foreground">
                  {brief.sharedHorizonAndDependents ?? "Redacted by customer"}
                </strong>
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Select an assigned appointment above.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
