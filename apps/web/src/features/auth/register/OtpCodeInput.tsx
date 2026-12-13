"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

export interface OtpCodeInputProps {
  value: string;
  onChange: (nextCode: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  describedBy?: string;
}

export function maskContactDestination(
  channel: "email" | "mobile",
  destination: string,
): string {
  const clean = destination.trim();
  if (channel === "email") {
    const [local, domain] = clean.split("@");
    if (!local || !domain) return clean;
    if (local.length <= 2) return `${local[0] ?? "*"}***@${domain}`;
    return `${local.slice(0, 2)}${"*".repeat(Math.min(5, local.length - 2))}${local.slice(-1)}@${domain}`;
  }
  if (clean.length <= 4) return clean;
  const visiblePrefix = clean.startsWith("+") ? clean.slice(0, 3) : "";
  const maskedLen = Math.max(4, clean.length - visiblePrefix.length - 4);
  return `${visiblePrefix} ${"*".repeat(maskedLen)}${clean.slice(-4)}`.trim();
}

export function OtpCodeInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
  describedBy,
}: OtpCodeInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, idx) => value[idx] ?? "");

  const updateDigitAt = (idx: number, char: string) => {
    const next = [...digits];
    next[idx] = char;
    onChange(next.join(""));
  };

  const handleChange = (idx: number, raw: string) => {
    const numeric = raw.replace(/\D/g, "");
    if (!numeric) {
      updateDigitAt(idx, "");
      return;
    }

    if (numeric.length > 1) {
      // Handles autofill or multi-character input cleanly
      const next = [...digits];
      for (let offset = 0; offset < numeric.length && idx + offset < 6; offset += 1) {
        next[idx + offset] = numeric[offset]!;
      }
      onChange(next.join(""));
      const targetIdx = Math.min(5, idx + numeric.length);
      inputsRef.current[targetIdx]?.focus();
      return;
    }

    updateDigitAt(idx, numeric);
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      if (digits[idx]) {
        event.preventDefault();
        updateDigitAt(idx, "");
      } else if (idx > 0) {
        event.preventDefault();
        updateDigitAt(idx - 1, "");
        inputsRef.current[idx - 1]?.focus();
      }
      return;
    }

    if (event.key === "ArrowLeft" && idx > 0) {
      event.preventDefault();
      inputsRef.current[idx - 1]?.focus();
      return;
    }

    if (event.key === "ArrowRight" && idx < 5) {
      event.preventDefault();
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (idx: number, event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    event.preventDefault();

    const startIdx = pasted.length >= 6 ? 0 : idx;
    const next = [...digits];
    for (let offset = 0; offset < pasted.length && startIdx + offset < 6; offset += 1) {
      next[startIdx + offset] = pasted[offset]!;
    }
    onChange(next.join(""));

    const focusIdx = Math.min(5, startIdx + pasted.length - 1);
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <fieldset className="space-y-1.5">
      <legend className="block text-xs font-medium text-foreground">
        6-digit verification code
      </legend>
      <div
        data-testid="register-otp-group"
        className="grid grid-cols-6 gap-1.5 sm:gap-2"
        aria-describedby={describedBy}
      >
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? "one-time-code" : "off"}
            maxLength={6}
            value={digit}
            disabled={disabled}
            aria-label={`Verification digit ${idx + 1} of 6`}
            aria-invalid={hasError}
            onChange={(e) => handleChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={(e) => handlePaste(idx, e)}
            onFocus={(e) => e.target.select()}
            className={`h-11 w-full rounded-lg border bg-surface text-center font-mono text-base font-semibold text-foreground transition-colors focus:border-primary ${
              hasError ? "border-[var(--nsr-error-text)]" : "border-border-interactive"
            }`}
          />
        ))}
      </div>
    </fieldset>
  );
}
