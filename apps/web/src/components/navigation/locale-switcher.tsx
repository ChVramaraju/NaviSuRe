"use client";

import { Globe } from "lucide-react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useContext } from "react";
import { LOCALE_METADATA, SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { syncCustomerLocalePreference } from "@/features/ai-assistant/services/voiceApiClient";
import { useUiStore } from "@/stores/ui-store";

export function LocaleSwitcher() {
  const appRouter = useContext(AppRouterContext);
  const { locale, m } = useAppMessages();
  const hydrated = useIsHydrated();
  const setLocale = useUiStore((state) => state.setLocale);

  const handleChange = (nextLocale: SupportedLocale) => {
    setLocale(nextLocale);
    document.cookie = `nsr_locale=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = nextLocale;
    if (process.env.NEXT_PUBLIC_SERVICE_MODE === "live") {
      void syncCustomerLocalePreference(nextLocale).catch(() => undefined);
    }
    appRouter?.refresh();
  };

  return (
    <label
      htmlFor="nsr-locale-select"
      className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-surface px-2.5 py-1 text-xs"
    >
      <Globe className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">{m.common.languageLabel}</span>
      <select
        id="nsr-locale-select"
        name="locale"
        data-hydrated={hydrated ? "true" : "false"}
        aria-label={m.common.languageLabel}
        value={locale}
        onChange={(event) => handleChange(event.target.value as SupportedLocale)}
        className="bg-transparent text-xs font-medium text-foreground focus:outline-none"
      >
        {SUPPORTED_LOCALES.map((code) => {
          const meta = LOCALE_METADATA[code];
          return (
            <option key={code} value={code} className="bg-surface text-foreground">
              {meta.nativeName} ({meta.englishName})
            </option>
          );
        })}
      </select>
    </label>
  );
}
