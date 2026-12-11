"use client";

import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";
import { LOCALE_METADATA } from "@navisure/shared-config";
import { useUiStore } from "@/stores/ui-store";
import { AmbientNavigationCanvas } from "./AmbientNavigationCanvas";
import { PublicFooter } from "./PublicFooter";
import { PublicHeader } from "./PublicHeader";

const emptySubscribe = () => () => {};

/**
 * Dedicated public experience shell for `/` route group.
 * Layers the frozen F1.2.1 AmbientNavigationCanvas beneath sticky navigation,
 * transparent demonstration/locale disclosures, main public content, and footer.
 */
export function PublicShell({
  children,
  serviceMode = "mock",
}: {
  children: ReactNode;
  serviceMode?: "mock" | "live";
}) {
  const locale = useUiStore((state) => state.locale);
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const activeLocale = hydrated ? locale : "en";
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
        Skip to main content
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
                {serviceMode === "live" ? "Live Preview:" : "Interactive Demonstration:"}
              </strong>{" "}
              Illustrative scenarios and synthetic demonstration fixtures for protection guidance —
              not live insurer quotes or regulated advice.
            </span>
          </div>
          {localeMeta.parityStatus === "planned" ? (
            <span className="font-medium text-foreground">
              {localeMeta.nativeName} ({localeMeta.englishName}) translation rolls out in Stage F5 —
              English baseline displayed.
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
