"use client";

import { Bot, FileLock2, Mic, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SupportedLocale } from "@navisure/shared-config";
import { useAppMessages } from "@/i18n/useAppMessages";
import { MultilingualVoiceControls } from "@/features/ai-assistant/components/MultilingualVoiceControls";
import { useMultilingualVoiceSession } from "@/features/ai-assistant/hooks/useMultilingualVoiceSession";
import { submitLiveAdvisorPortalTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { getServiceMode } from "@/services/service-provider";
import { projectBriefForAdvisorAppointment } from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

const QUICK_PROMPTS = [
  "Prepare 3 neutral consultation prep questions",
  "Check disclosure and financial math boundaries",
  "Draft closing checklist before logging follow-up",
] as const;

export interface AdvisorAiExperienceProps {
  serviceMode?: "mock" | "live";
}

export function AdvisorAiExperience({ serviceMode }: AdvisorAiExperienceProps = {}) {
  const effectiveServiceMode = serviceMode ?? getServiceMode();
  const { locale, m } = useAppMessages();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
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
  const appendLiveAdvisorAiTurn = useAdvisorPortalStore((s) => s.appendLiveAdvisorAiTurn);

  const ownedAppts = appointments.filter((a) => a.advisorId === activeAdvisorId);
  const selectedAppt =
    ownedAppts.find((a) => a.appointmentId === selectedCustomerBriefApptId) ??
    ownedAppts[0] ??
    null;
  const brief = selectedAppt
    ? projectBriefForAdvisorAppointment(selectedAppt, activeAdvisorId)
    : null;

  const submitAdvisorTurnRef = useRef<
    ((questionText: string, mode: "text" | "voice", spokenLocale?: SupportedLocale) => Promise<void>) | null
  >(null);

  const voiceSession = useMultilingualVoiceSession({
    serviceMode: effectiveServiceMode,
    locale,
    consentGranted: true,
    onTranscriptReady: async ({ transcript, detectedLocale }) => {
      if (effectiveServiceMode === "live" && transcript.trim()) {
        await submitAdvisorTurnRef.current?.(transcript, "voice", detectedLocale);
        return;
      }
      setPrompt(transcript);
    },
  });

  const submitAdvisorTurn = async (
    questionText: string,
    mode: "text" | "voice",
    spokenLocale?: SupportedLocale,
  ) => {
    const cleaned = questionText.trim();
    if (!cleaned || busy) return;
    setLiveError(null);

    if (effectiveServiceMode === "live") {
      setBusy(true);
      try {
        const activeLocale = spokenLocale ?? voiceSession.activeVoiceLocale ?? locale;
        const res = await submitLiveAdvisorPortalTurn({
          prompt: cleaned,
          locale,
          inputMode: mode,
          autoDetectLanguage: true,
          detectedSpeechLocale: spokenLocale ?? activeLocale,
          appointmentId: selectedAppt?.appointmentId ?? null,
        });
        const replyLocale = res.responseLocale ?? res.locale ?? activeLocale;
        voiceSession.setActiveVoiceLocale(replyLocale);
        appendLiveAdvisorAiTurn({
          prompt: cleaned,
          assistantReply: res.assistantReply,
          inputMode: mode,
          scopedAppointmentId: res.scopedAppointmentId || selectedAppt?.appointmentId || null,
          providerUsed: res.providerUsed,
        });
        if (mode === "text") setPrompt("");
        if (mode === "voice" || voiceSession.autoSpeak) {
          void voiceSession.speakReply(res.assistantReply, replyLocale);
        }
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : "Advisor AI turn failed.");
      } finally {
        setBusy(false);
      }
      return;
    }

    const res = sendAdvisorAiMessage(cleaned, mode);
    if (res.ok && mode === "text") setPrompt("");
    if (res.ok && mode === "voice") {
      const latest = useAdvisorPortalStore.getState().aiMessages.at(-1);
      if (latest?.role === "assistant") {
        void voiceSession.speakReply(latest.content, locale);
      }
    }
  };

  useEffect(() => {
    submitAdvisorTurnRef.current = submitAdvisorTurn;
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void submitAdvisorTurn(prompt, "text");
  };

  return (
    <div data-testid="advisor-ai-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
              {effectiveServiceMode === "live"
                ? `Isolated Advisor Copilot · ${m.voiceUi.liveVoiceBadge}`
                : "Isolated Advisor Copilot · Stage 7 LangGraph Pending"}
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
            {effectiveServiceMode === "live"
              ? "Live Consented-Brief Scoping Active"
              : "Simulated Local Preview Responses Only"}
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
                      ? effectiveServiceMode === "live"
                        ? "Live Advisor Prep AI"
                        : "Simulated Advisor AI (Local Preview)"
                      : "Advisor Query"}
                  </span>
                </div>
                <p className="whitespace-pre-line text-xs leading-relaxed">{msg.content}</p>
              </article>
            ))}
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <MultilingualVoiceControls
              serviceMode={effectiveServiceMode}
              locale={locale}
              activeVoiceLocale={voiceSession.activeVoiceLocale}
              orbState={busy ? "generating" : voiceSession.orbState}
              micLevel={voiceSession.micLevel}
              isSpeaking={voiceSession.isSpeaking}
              canReplay={voiceSession.canReplay}
              detectedLocaleNotice={voiceSession.detectedLocaleNotice}
              lastProviderMeta={voiceSession.lastProviderMeta}
              testIdPrefix="advisor-ai"
              onInterrupt={voiceSession.interruptSpeaking}
              onReplay={() => void voiceSession.replayLastReply()}
              onAcceptLocaleSwitch={voiceSession.acceptDetectedLocaleSwitch}
              onDismissLocaleSwitch={voiceSession.dismissDetectedLocaleSwitch}
            />

            {liveError || voiceSession.errorMessage ? (
              <p
                role="status"
                data-testid="advisor-ai-error"
                className="text-[11px] text-[var(--nsr-warning-text)]"
              >
                {liveError ?? voiceSession.errorMessage}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => void submitAdvisorTurn(q, "text")}
                  className="inline-flex items-center gap-1 rounded-full border border-border-interactive bg-surface px-3 py-1 text-[11px] font-medium text-foreground hover:bg-background disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                  <span>{q}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex gap-2">
              <button
                type="button"
                data-testid="advisor-ai-mic-btn"
                aria-label={voiceSession.isRecording ? m.voiceUi.micStop : m.voiceUi.micStart}
                onClick={() => void voiceSession.toggleListening()}
                className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  voiceSession.isRecording
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-surface text-foreground hover:bg-background"
                }`}
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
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
                disabled={busy}
                data-testid="send-advisor-ai-btn"
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{m.actions.send}</span>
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
