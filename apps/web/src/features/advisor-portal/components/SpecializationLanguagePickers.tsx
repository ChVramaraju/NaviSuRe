"use client";

import { LOCALE_METADATA, SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import { cn } from "@/lib/cn";
import { ADVISOR_SPECIALIZATION_OPTIONS } from "../model/advisorPortalSchemas";

export function SpecializationLanguagePickers({
  selectedSpecializations,
  onChangeSpecializations,
  specializationError,
  selectedLanguages,
  onChangeLanguages,
  languageError,
}: {
  selectedSpecializations: string[];
  onChangeSpecializations: (next: string[]) => void;
  specializationError?: string;
  selectedLanguages: SupportedLocale[];
  onChangeLanguages: (next: SupportedLocale[]) => void;
  languageError?: string;
}) {
  const toggleSpecialization = (option: string) => {
    const exists = selectedSpecializations.includes(option);
    if (exists) {
      onChangeSpecializations(selectedSpecializations.filter((item) => item !== option));
    } else {
      onChangeSpecializations([...selectedSpecializations, option]);
    }
  };

  const toggleLanguage = (lang: SupportedLocale) => {
    const exists = selectedLanguages.includes(lang);
    if (exists) {
      onChangeLanguages(selectedLanguages.filter((item) => item !== lang));
    } else {
      onChangeLanguages([...selectedLanguages, lang]);
    }
  };

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-foreground">
          Advisory Specializations (Select 1 to 6)
        </legend>
        <div className="flex flex-wrap gap-2">
          {ADVISOR_SPECIALIZATION_OPTIONS.map((spec) => {
            const active = selectedSpecializations.includes(spec);
            return (
              <button
                key={spec}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSpecialization(spec)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-surface text-foreground hover:bg-card",
                )}
              >
                {spec}
              </button>
            );
          })}
        </div>
        {specializationError && (
          <p className="text-xs text-rose-700 dark:text-rose-300">{specializationError}</p>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-foreground">
          Spoken Consultation Languages (Across 9 NaviSuRe Locales)
        </legend>
        <div className="flex flex-wrap gap-2">
          {SUPPORTED_LOCALES.map((code) => {
            const active = selectedLanguages.includes(code);
            const meta = LOCALE_METADATA[code];
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                onClick={() => toggleLanguage(code)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-surface text-foreground hover:bg-card",
                )}
              >
                {meta.nativeName} ({meta.englishName})
              </button>
            );
          })}
        </div>
        {languageError && (
          <p className="text-xs text-rose-700 dark:text-rose-300">{languageError}</p>
        )}
      </fieldset>
    </div>
  );
}
