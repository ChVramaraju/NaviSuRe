"use client";

import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Keyboard,
  Layers,
  MessageSquare,
  Mic,
  ShieldCheck,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ONBOARDING_CATEGORIES, type OnboardingBackendReadiness } from "../model/onboardingState";

export interface OnboardingWelcomeBoardProps {
  readiness: OnboardingBackendReadiness;
  lastCollectionMode: "manual" | "conversational" | null;
  addressedCount: number;
  totalFields: number;
  onSelectManual: () => void;
  onSelectConversational: () => void;
}

export function OnboardingWelcomeBoard({
  readiness,
  lastCollectionMode,
  addressedCount,
  totalFields,
  onSelectManual,
  onSelectConversational,
}: OnboardingWelcomeBoardProps) {
  const { m } = useAppMessages();
  return (
    <section aria-labelledby="onboarding-welcome-title" className="mx-auto max-w-5xl space-y-6">
      {/* Editorial Welcome Header */}
      <div className="relative overflow-hidden rounded-2xl border border-border-interactive/65 bg-card/90 p-6 shadow-sm backdrop-blur-sm sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <BrandEmblem size="sm" priority />
              <StatusBadge tone="accent">{m.onboarding.badge}</StatusBadge>
              <StatusBadge tone="info">{m.workspace.localPreviewBadge}</StatusBadge>
            </div>

            <h1
              id="onboarding-welcome-title"
              className="font-display text-3xl font-medium tracking-tight text-foreground sm:text-[2.25rem] sm:leading-tight"
            >
              {m.onboarding.title}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {m.onboarding.subtitle}
            </p>
          </div>

          {addressedCount > 0 ? (
            <div className="shrink-0 rounded-xl border border-border-interactive bg-surface/90 px-4 py-3 text-xs">
              <p className="font-semibold text-foreground">Shared Progress Saved in Session</p>
              <p className="mt-1 text-muted-foreground">
                {addressedCount} of {totalFields} fields captured
                {lastCollectionMode
                  ? ` · Last mode: ${lastCollectionMode === "manual" ? "Text" : "Talk to NaviSuRe"}`
                  : ""}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Two Equally Prominent Onboarding Choices */}
      <div
        data-testid="onboarding-choice-grid"
        className="grid grid-cols-1 gap-5 md:grid-cols-2"
      >
        {/* Option A — Enter details using text */}
        <Card
          data-testid="onboarding-choice-text"
          className="flex h-full flex-col justify-between border-border-interactive/80 bg-card/92 backdrop-blur-sm transition-colors hover:border-primary/70 dark:hover:border-accent/70"
        >
          <CardHeader className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border-interactive bg-elevated text-primary dark:text-accent">
                <FileText className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground">
                <Keyboard className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Option A · Guided Text</span>
              </span>
            </div>

            <div className="space-y-2">
              <CardTitle className="font-display text-2xl font-medium text-foreground">
                {m.onboarding.textModeTitle}
              </CardTitle>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Complete your profile through guided questions and forms at your own pace.
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <ul className="space-y-2 text-xs leading-relaxed text-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>One focused onboarding category at a time with clear INR examples</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>Move backwards anytime and distinguish Unknown from ₹0 explicitly</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>Switch to AI conversation whenever you want without losing answers</span>
              </li>
            </ul>

            <Button
              type="button"
              size="lg"
              onClick={onSelectManual}
              className="w-full"
              data-testid="choose-text-onboarding"
            >
              <span>{m.onboarding.textModeTitle}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>

        {/* Option B — Talk to NaviSuRe */}
        <Card
          data-testid="onboarding-choice-voice"
          className="flex h-full flex-col justify-between border-border-interactive/80 bg-card/92 backdrop-blur-sm transition-colors hover:border-primary/70 dark:hover:border-accent/70"
        >
          <CardHeader className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-border-interactive bg-elevated text-primary dark:text-accent">
                <Mic className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground">
                <MessageSquare
                  className="h-3.5 w-3.5 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>Option B · Voice or Text AI</span>
              </span>
            </div>

            <div className="space-y-2">
              <CardTitle className="font-display text-2xl font-medium text-foreground">
                {m.onboarding.voiceModeTitle}
              </CardTitle>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Have a natural conversation with NaviSuRe. Answer questions using your voice or
                text, and let the assistant organize your information.
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <ul className="space-y-2 text-xs leading-relaxed text-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>Microphone stays completely off until you explicitly click Start Speaking</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>Switch freely between speaking and typing at every step</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <span>Populates the exact same shared profile &amp; review panel for confirmation</span>
              </li>
            </ul>

            <Button
              type="button"
              size="lg"
              onClick={onSelectConversational}
              className="w-full"
              data-testid="choose-voice-onboarding"
            >
              <span>{m.onboarding.voiceModeTitle}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Shared Architecture & Four Structured Areas Overview */}
      <div className="rounded-2xl border border-border bg-surface/88 p-5 backdrop-blur-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground">
              Two ways to share — one identical customer record &amp; review
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>No calculations or recommendations run before your review</span>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ONBOARDING_CATEGORIES.map((category) => {
            const catTitle =
              category.code === "A"
                ? m.onboarding.catA
                : category.code === "B"
                  ? m.onboarding.catB
                  : category.code === "C"
                    ? m.onboarding.catC
                    : m.onboarding.catD;
            return (
              <div
                key={category.key}
                className="rounded-xl border border-border bg-card/90 p-3.5 text-xs"
              >
                <p className="font-semibold text-foreground">
                  {category.code}. {catTitle}
                </p>
                <p className="mt-1 leading-relaxed text-muted-foreground">{category.description}</p>
              </div>
            );
          })}
        </div>

        <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
          {readiness.summary}
        </p>
      </div>
    </section>
  );
}
