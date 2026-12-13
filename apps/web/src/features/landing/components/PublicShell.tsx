"use client";

import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { LOCALE_METADATA } from "@navisure/shared-config";
import { useAppMessages } from "@/i18n/useAppMessages";
import { AmbientNavigationCanvas } from "./AmbientNavigationCanvas";
import { PublicFooter } from "./PublicFooter";
import { PublicHeader } from "./PublicHeader";

export function PublicShell({
  children,
  serviceMode = "mock",
}: {
  children: ReactNode;
  serviceMode?: "mock" | "live";
}) {
  const { locale: activeLocale, m } = useAppMessages();
  const localeMeta = LOCALE_METADATA[activeLocale];

  return (
    <div className="relative z-0 flex min-h-screen flex-col bg-background text-foreground">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
        <AmbientNavigationCanvas />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        {m.common.skipToContent}
      </a>

      <div
        role="region"
        aria-label="Demonstration and environment status"
        className="relative z-10 border-b border-border bg-surface px-4 py-1.5 text-xs text-muted-foreground sm:px-6"
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
            <span>
              <strong className="font-medium text-foreground">
                {serviceMode === "live" ? m.landing.demoBannerLive : m.landing.demoBannerPrefix}
              </strong>{" "}
              {m.landing.demoBannerBody}
            </span>
          </div>
          {localeMeta.parityStatus !== "baseline" ? (
            <span className="font-medium text-foreground" data-testid="locale-active-notice">
              {localeMeta.nativeName} ({localeMeta.englishName}) — {m.common.regulatoryTranslationNote}
            </span>
          ) : null}
        </div>
      </div>

      <PublicHeader />

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <PublicFooter />
    </div>
  );
}
