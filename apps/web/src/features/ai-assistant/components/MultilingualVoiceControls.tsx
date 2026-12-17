"use client";

import { Check, Globe, RotateCcw, Square, Volume2, X } from "lucide-react";
import { LOCALE_METADATA, type SupportedLocale } from "@navisure/shared-config";
import { useAppMessages } from "@/i18n/useAppMessages";
import { StatusBadge } from "@/components/ui/status-badge";
import type {
  VoiceDetectedLocaleNotice,
  VoiceOrbState,
} from "../model/aiAssistantTypes";
import type { VoiceProviderTelemetry } from "../hooks/useMultilingualVoiceSession";

export interface MultilingualVoiceControlsProps {
  serviceMode: "mock" | "live";
  locale: SupportedLocale;
  activeVoiceLocale?: SupportedLocale;
  orbState: VoiceOrbState;
  micLevel: number;
  isSpeaking: boolean;
  canReplay: boolean;
  detectedLocaleNotice: VoiceDetectedLocaleNotice | null;
  lastProviderMeta?: VoiceProviderTelemetry | null;
  testIdPrefix: string;
  onInterrupt: () => void;
  onReplay: () => void;
  onAcceptLocaleSwitch: () => void;
  onDismissLocaleSwitch: () => void;
}

export function MultilingualVoiceControls({
  serviceMode,
  locale,
  activeVoiceLocale,
  orbState,
  micLevel,
  isSpeaking,
  canReplay,
  detectedLocaleNotice,
  lastProviderMeta,
  testIdPrefix,
  onInterrupt,
  onReplay,
  onAcceptLocaleSwitch,
  onDismissLocaleSwitch,
}: MultilingualVoiceControlsProps) {
  const { m } = useAppMessages();
  const voiceUi = m.voiceUi;
  const effectiveLocale = activeVoiceLocale ?? locale;
  const activeLocaleMeta = LOCALE_METADATA[effectiveLocale];

  const statusLabel =
    orbState === "listening"
      ? voiceUi.listeningPrompt
      : orbState === "transcribing"
        ? voiceUi.processingSpeech
        : orbState === "processing"
          ? "Processing spoken request…"
          : orbState === "generating"
            ? `Generating ${activeLocaleMeta.englishName} response…`
            : orbState === "speaking"
              ? voiceUi.speakingReply
              : orbState === "interrupted"
                ? voiceUi.interruptedStatus
                : orbState === "error"
                  ? "Voice step failed — text fallback available"
                  : orbState === "unavailable"
                    ? voiceUi.providerUnavailable
                    : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            tone={serviceMode === "live" ? "accent" : "neutral"}
            data-testid={`${testIdPrefix}-active-voice-locale-badge`}
          >
            <Globe className="mr-1 h-3 w-3" aria-hidden="true" />
            <span>
              {serviceMode === "live" ? voiceUi.liveVoiceBadge : voiceUi.mockVoiceBadge} ·{" "}
              {activeLocaleMeta.nativeName}
              {effectiveLocale !== locale ? ` (${activeLocaleMeta.englishName})` : ""}
            </span>
          </StatusBadge>
          {lastProviderMeta?.fallbackUsed ? (
            <StatusBadge tone="warning">{voiceUi.fallbackUsedNote}</StatusBadge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isSpeaking ? (
            <button
              type="button"
              data-testid={`${testIdPrefix}-interrupt-btn`}
              onClick={onInterrupt}
              className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition hover:opacity-95"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>{voiceUi.stopSpeaking}</span>
            </button>
          ) : null}

          {canReplay && !isSpeaking ? (
            <button
              type="button"
              data-testid={`${testIdPrefix}-replay-btn`}
              onClick={onReplay}
              className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground transition hover:bg-elevated"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{voiceUi.replayAudio}</span>
            </button>
          ) : null}
        </div>
      </div>

      {statusLabel ? (
        <div
          role="status"
          data-testid={`${testIdPrefix}-voice-status`}
          className="flex items-center justify-between gap-3 rounded-xl border border-[#D8B991]/45 bg-[#713B4A]/10 px-3 py-1.5 text-[11px] font-medium text-foreground dark:bg-[#2A2124]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>{statusLabel}</span>
          </span>
          {orbState === "listening" ? (
            <span
              aria-hidden="true"
              className="h-1.5 w-20 overflow-hidden rounded-full bg-border"
            >
              <span
                className="block h-full rounded-full bg-primary transition-all duration-100 dark:bg-accent"
                style={{ width: `${Math.max(12, Math.round(micLevel * 100))}%` }}
              />
            </span>
          ) : null}
        </div>
      ) : null}

      {detectedLocaleNotice ? (
        <div
          role="status"
          data-testid={`${testIdPrefix}-language-switch-banner`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-interactive bg-card p-2.5 text-[11px]"
        >
          <span className="font-medium text-foreground">
            {voiceUi.languageSwitchNotice}:{" "}
            <strong>
              {LOCALE_METADATA[detectedLocaleNotice.detectedLocale].nativeName} (
              {LOCALE_METADATA[detectedLocaleNotice.detectedLocale].englishName})
            </strong>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid={`${testIdPrefix}-accept-locale-switch`}
              onClick={onAcceptLocaleSwitch}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2 py-1 font-semibold text-primary-foreground"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              <span>{voiceUi.switchLanguageCta}</span>
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-dismiss-locale-switch`}
              onClick={onDismissLocaleSwitch}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>{voiceUi.keepLanguageCta}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
