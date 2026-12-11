"use client";

import { Globe } from "lucide-react";
import { LOCALE_METADATA, SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import { useUiStore } from "@/stores/ui-store";

export function LocaleSwitcher() {
  const locale = useUiStore((state) => state.locale);
  const setLocale = useUiStore((state) => state.setLocale);

  const handleChange = (nextLocale: SupportedLocale) => {
    setLocale(nextLocale);
    document.cookie = `nsr_locale=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
  };

  return (
    <label
      htmlFor="nsr-locale-select"
      className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-surface px-2.5 py-1 text-xs"
    >
      <Globe className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">Language</span>
      <select
        id="nsr-locale-select"
        name="locale"
        aria-label="Language"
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
