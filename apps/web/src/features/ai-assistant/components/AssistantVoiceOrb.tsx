"use client";

import { AlertTriangle, AudioLines, Loader2, Mic, MicOff, Sparkles, Volume2, WifiOff } from "lucide-react";
import type { VoiceOrbState } from "../model/aiAssistantTypes";

export interface AssistantVoiceOrbProps {
  orbState: VoiceOrbState;
  personaTitle: string;
  onPress: () => void;
  compact?: boolean;
}

const ORB_META: Record<VoiceOrbState, { label: string; badgeText: string }> = {
  idle: {
    label: "Ready — click to start microphone capture",
    badgeText: "Ready",
  },
  listening: {
    label: "Listening for your insurance question — click to stop",
    badgeText: "Listening…",
  },
  transcribing: {
    label: "Transcribing speech across supported languages",
    badgeText: "Transcribing…",
  },
  processing: {
    label: "Processing transcript & checking context",
    badgeText: "Processing…",
  },
  generating: {
    label: "Generating grounded response in active language",
    badgeText: "Generating response…",
  },
  speaking: {
    label: "Assistant is reading response aloud — click to interrupt",
    badgeText: "Speaking…",
  },
  interrupted: {
    label: "Spoken response interrupted — ready for next question",
    badgeText: "Interrupted",
  },
  error: {
    label: "Voice request encountered an error — click to retry or type below",
    badgeText: "Error",
  },
  unavailable: {
    label: "Voice provider or microphone unavailable — text input active",
    badgeText: "Provider unavailable",
  },
};

export function AssistantVoiceOrb({
  orbState,
  personaTitle,
  onPress,
  compact = false,
}: AssistantVoiceOrbProps) {
  const meta = ORB_META[orbState];
  const isListening = orbState === "listening";
  const isBusy =
    orbState === "transcribing" || orbState === "processing" || orbState === "generating";
  const isGenerating = orbState === "generating";
  const isSpeaking = orbState === "speaking";
  const isError = orbState === "error";
  const isUnavailable = orbState === "unavailable";

  const sizeClass = compact ? "h-12 w-12" : "h-16 w-16";

  return (
    <div className="flex items-center gap-3" data-testid="assistant-voice-orb-container">
      <button
        type="button"
        onClick={onPress}
        aria-label={`${personaTitle}: ${meta.label}`}
        data-testid="assistant-voice-orb-button"
        data-voice-state={orbState}
        className={`group relative inline-flex ${sizeClass} shrink-0 items-center justify-center rounded-full border transition-all focus-visible:outline-2 focus-visible:outline-[#E5C8A3] ${
          isListening
            ? "border-[#D8B991] bg-gradient-to-br from-[#713B4A] via-[#9E566A] to-[#D8B991] text-[#FFFDFB] shadow-[0_0_24px_rgba(216,185,145,0.45)]"
            : isSpeaking
              ? "border-[#D8B991] bg-gradient-to-br from-[#80617C] via-[#713B4A] to-[#D8B991] text-[#FFFDFB] shadow-[0_0_20px_rgba(128,97,124,0.45)]"
              : isError
                ? "border-[var(--nsr-error-text)]/50 bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]"
                : isUnavailable
                  ? "border-border-interactive bg-elevated text-muted-foreground"
                  : "border-[#D8B991]/55 bg-gradient-to-br from-[#4D1D2C] via-[#713B4A] to-[#80617C] text-[#FFFDFB] shadow-md hover:scale-[1.03] motion-reduce:hover:scale-100"
        }`}
      >
        {/* Outer acoustic ring */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 rounded-full border border-[#D8B991]/45 transition-transform ${
            isListening || isSpeaking
              ? "animate-ping opacity-40 motion-reduce:animate-none"
              : "opacity-0 group-hover:opacity-60"
          }`}
        />

        {/* Core icon per state */}
        {isListening ? (
          <AudioLines className="relative z-10 h-5 w-5 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
        ) : isGenerating ? (
          <Sparkles className="relative z-10 h-5 w-5 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
        ) : isBusy ? (
          <Loader2 className="relative z-10 h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : isSpeaking ? (
          <Volume2 className="relative z-10 h-5 w-5" aria-hidden="true" />
        ) : isError ? (
          <AlertTriangle className="relative z-10 h-4 w-4" aria-hidden="true" />
        ) : isUnavailable ? (
          <WifiOff className="relative z-10 h-4 w-4" aria-hidden="true" />
        ) : orbState === "interrupted" ? (
          <MicOff className="relative z-10 h-5 w-5" aria-hidden="true" />
        ) : (
          <Mic className="relative z-10 h-5 w-5" aria-hidden="true" />
        )}
      </button>

      <div className="min-w-0 space-y-0.5 text-xs">
        <p className="font-semibold text-foreground" data-testid="voice-orb-status-text">
          {meta.badgeText}
        </p>
        <p className="line-clamp-1 text-[11px] text-muted-foreground">{meta.label}</p>
      </div>
    </div>
  );
}
