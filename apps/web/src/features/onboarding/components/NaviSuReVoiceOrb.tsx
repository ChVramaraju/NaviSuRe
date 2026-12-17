"use client";

import { AlertTriangle, AudioLines, Loader2, Mic, MicOff, WifiOff } from "lucide-react";
import type { VoiceState } from "../voice/useOnboardingVoice";

export interface NaviSuReVoiceOrbProps {
  voiceState: VoiceState;
  onToggleMicrophone: () => void;
}

const STATE_COPY: Record<VoiceState, { title: string; subtitle: string }> = {
  idle: {
    title: "Ready when you are",
    subtitle: "Tap the orb or Start Speaking to share your context aloud.",
  },
  listening: {
    title: "Listening cleanly…",
    subtitle: "Speak at your own pace. Tap again to stop the microphone anytime.",
  },
  processing: {
    title: "Organizing your response…",
    subtitle: "Capturing your turn into NaviSuRe's shared onboarding record.",
  },
  responding: {
    title: "NaviSuRe responded",
    subtitle: "Review the assistant note and continue when ready.",
  },
  permission_denied: {
    title: "Microphone permission denied",
    subtitle: "Animations are paused. Allow microphone access or switch to typing below.",
  },
  provider_unavailable: {
    title: "Voice service unavailable",
    subtitle: "Cloud Voice AI is unconfigured and browser speech is absent — use typing below.",
  },
  error: {
    title: "Voice capture interrupted",
    subtitle: "Retry microphone capture or continue with typed input anytime.",
  },
};

const RADIAL_BAR_ANGLES = Array.from({ length: 16 }, (_, idx) => idx * 22.5);

export function NaviSuReVoiceOrb({
  voiceState,
  onToggleMicrophone,
}: NaviSuReVoiceOrbProps) {
  const isListening = voiceState === "listening";
  const isProcessing = voiceState === "processing";
  const isResponding = voiceState === "responding";
  const isBlocked =
    voiceState === "permission_denied" ||
    voiceState === "provider_unavailable" ||
    voiceState === "error";

  const copy = STATE_COPY[voiceState];

  return (
    <div
      data-testid="navisure-voice-orb"
      data-voice-state={voiceState}
      className="flex flex-col items-center text-center"
    >
      {/* Central Layered Orb Stage */}
      <div className="relative flex h-48 w-48 items-center justify-center sm:h-56 sm:w-56">
        {/* Outer Concentric Resonance Ring */}
        <div
          aria-hidden="true"
          className={`absolute inset-1 rounded-full border transition-all duration-700 motion-reduce:animate-none motion-reduce:transition-none ${
            isListening
              ? "scale-105 animate-ping border-[#D8B991]/55 [animation-duration:2.6s]"
              : isResponding
                ? "scale-100 animate-pulse border-[#D8B991]/65 [animation-duration:1.8s]"
                : isBlocked
                  ? "scale-95 border-border opacity-45"
                  : "scale-100 animate-pulse border-[#D8B991]/25 [animation-duration:4.5s]"
          }`}
        />

        {/* Middle Precision Meridian Ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 220 220"
          className={`pointer-events-none absolute inset-0 h-full w-full motion-reduce:animate-none ${
            isProcessing ? "animate-spin [animation-duration:4s]" : ""
          }`}
        >
          <circle
            cx="110"
            cy="110"
            r="96"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray={isProcessing ? "26 14" : "3 9"}
            className={
              isBlocked
                ? "text-muted-foreground/30"
                : isListening || isResponding
                  ? "text-[#D8B991]/85"
                  : "text-primary/35 dark:text-[#D8B991]/45"
            }
          />
          {!isBlocked
            ? RADIAL_BAR_ANGLES.map((deg, idx) => {
                const rad = (deg * Math.PI) / 180;
                const innerR = isListening ? 72 : 76;
                const barLen = isListening
                  ? idx % 2 === 0
                    ? 14
                    : 8
                  : isResponding
                    ? 9
                    : 4;
                const x1 = 110 + Math.cos(rad) * innerR;
                const y1 = 110 + Math.sin(rad) * innerR;
                const x2 = 110 + Math.cos(rad) * (innerR + barLen);
                const y2 = 110 + Math.sin(rad) * (innerR + barLen);
                return (
                  <line
                    key={deg}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#D8B991"
                    strokeWidth={isListening ? "2.2" : "1.4"}
                    strokeLinecap="round"
                    opacity={isListening ? 0.92 : isResponding ? 0.72 : 0.4}
                  />
                );
              })
            : null}
        </svg>

        {/* Soft Ambient Core Halo */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute h-36 w-36 rounded-full blur-xl transition-opacity duration-500 motion-reduce:transition-none sm:h-40 sm:w-40 ${
            isBlocked ? "opacity-15" : isListening ? "opacity-85" : "opacity-55"
          }`}
          style={{
            background:
              "radial-gradient(circle, rgba(216,185,145,0.42) 0%, rgba(128,97,124,0.34) 48%, rgba(113,59,74,0.18) 100%)",
          }}
        />

        {/* Interactive Primary Orb Button */}
        <button
          type="button"
          onClick={onToggleMicrophone}
          aria-pressed={isListening}
          aria-label={isListening ? "Stop Microphone" : "Start Speaking"}
          data-testid="voice-orb-trigger"
          className={`group relative z-10 flex h-28 w-28 items-center justify-center rounded-full border shadow-lg transition-transform duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--nsr-focus-ring)] motion-reduce:transition-none sm:h-32 sm:w-32 ${
            isBlocked
              ? "border-border-interactive bg-surface text-muted-foreground hover:bg-elevated"
              : isListening
                ? "scale-105 border-[#D8B991] text-[#FFFDFB] shadow-[0_0_38px_rgba(216,185,145,0.42)]"
                : "border-[#D8B991]/70 text-[#FFFDFB] hover:scale-[1.03] shadow-[0_14px_34px_rgba(70,58,57,0.28)] dark:shadow-[0_16px_42px_rgba(0,0,0,0.65)]"
          }`}
          style={
            isBlocked
              ? undefined
              : {
                  background: isListening
                    ? "radial-gradient(circle at 32% 28%, #D8B991 0%, #9E566A 42%, #713B4A 100%)"
                    : "radial-gradient(circle at 32% 28%, #9E566A 0%, #713B4A 54%, #4E2734 100%)",
                }
          }
        >
          {/* Specular inner rim */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-full border border-[#F7F1EB]/25"
          />

          {isListening ? (
            <MicOff className="h-8 w-8 transition-transform group-hover:scale-105" aria-hidden="true" />
          ) : isProcessing ? (
            <Loader2
              className="h-8 w-8 animate-spin text-[#D8B991] motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : isResponding ? (
            <AudioLines className="h-8 w-8 text-[#D8B991]" aria-hidden="true" />
          ) : voiceState === "provider_unavailable" ? (
            <WifiOff className="h-7 w-7 text-[var(--nsr-warning-text)]" aria-hidden="true" />
          ) : voiceState === "permission_denied" || voiceState === "error" ? (
            <AlertTriangle
              className="h-7 w-7 text-[var(--nsr-warning-text)]"
              aria-hidden="true"
            />
          ) : (
            <Mic className="h-8 w-8 transition-transform group-hover:scale-105" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Concise State Headline */}
      <div className="mt-2 max-w-md space-y-1">
        <p className="font-display text-lg font-medium text-foreground sm:text-xl">
          {copy.title}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">{copy.subtitle}</p>
      </div>
    </div>
  );
}
