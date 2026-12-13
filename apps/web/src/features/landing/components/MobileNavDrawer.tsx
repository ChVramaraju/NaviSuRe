"use client";

import { Globe, Menu, Monitor, Moon, Sun, X } from "lucide-react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useContext, useState } from "react";
import {
  LOCALE_METADATA,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@navisure/shared-config";
import type { ThemePreference } from "@navisure/shared-types";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";
import {
  PUBLIC_AUTH_LINKS,
  PUBLIC_SECTION_NAV,
  type PublicSectionNavItem,
} from "../content/navigation";

export interface MobileNavDrawerProps {
  activeSectionId: string;
  navItems?: readonly PublicSectionNavItem[];
}

export function MobileNavDrawer({
  activeSectionId,
  navItems = PUBLIC_SECTION_NAV,
}: MobileNavDrawerProps) {
  const [open, setOpen] = useState(false);
  const appRouter = useContext(AppRouterContext);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const setLocale = useUiStore((state) => state.setLocale);
  const hydrated = useIsHydrated();
  const { locale: activeLocale, m } = useAppMessages();

  const activeTheme: ThemePreference = hydrated ? theme : "system";
  const localeMeta = LOCALE_METADATA[activeLocale];

  const themeOptions: Array<{ value: ThemePreference; label: string; Icon: typeof Sun }> = [
    { value: "light", label: m.common.theme.light, Icon: Sun },
    { value: "dark", label: m.common.theme.dark, Icon: Moon },
    { value: "system", label: m.common.theme.system, Icon: Monitor },
  ];

  const navLabels: Record<string, string> = {
    hero: m.landing.nav.home,
    about: m.landing.nav.about,
    features: m.landing.nav.features,
    "how-it-works": m.landing.nav.howItWorks,
    trust: m.landing.nav.trust,
  };

  const handleLocaleChange = (nextLocale: SupportedLocale) => {
    setLocale(nextLocale);
    document.cookie = `nsr_locale=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = nextLocale;
    appRouter?.refresh();
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label={m.landing.nav.openMenu}
          aria-expanded={open}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-interactive bg-surface text-foreground transition-colors hover:bg-elevated"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#171213]/60 transition-opacity" />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-50 flex w-[min(22rem,92vw)] flex-col overflow-y-auto border-l border-border bg-surface text-foreground shadow-xl focus:outline-none"
          aria-describedby="nsr-mobile-drawer-desc"
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true">
                <BrandEmblem size="sm" />
              </span>
              <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                {m.brand.name}
              </Dialog.Title>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={m.landing.nav.closeMenu}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-interactive bg-background text-foreground transition-colors hover:bg-elevated"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <p id="nsr-mobile-drawer-desc" className="sr-only">
            Navigate NaviSuRe landing sections, sign in, get started, theme, and language settings.
          </p>

          <nav aria-label="Mobile landing navigation" className="flex flex-col gap-1 px-4 py-5">
            {navItems.map((item) => {
              const isActive = activeSectionId === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-lg px-3.5 py-2.5 text-sm transition-colors",
                    isActive
                      ? "bg-elevated font-semibold text-foreground"
                      : "font-medium text-muted-foreground hover:bg-elevated/70 hover:text-foreground",
                  )}
                >
                  {navLabels[item.id] ?? item.label}
                </a>
              );
            })}
          </nav>

          <div className="border-t border-border px-4 py-5">
            <div className="flex flex-col gap-2.5">
              <Link
                href={PUBLIC_AUTH_LINKS.getStarted.href}
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                {m.landing.nav.getStarted}
              </Link>
              <Link
                href={PUBLIC_AUTH_LINKS.signIn.href}
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border-interactive bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-elevated"
              >
                {m.landing.nav.signIn}
              </Link>
            </div>
          </div>

          <div className="mt-auto space-y-4 border-t border-border bg-background/60 px-4 py-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {m.common.appearance}
              </p>
              <div
                role="group"
                aria-label="Mobile theme preference"
                className="grid grid-cols-3 gap-1.5 rounded-lg border border-border-interactive bg-surface p-1"
              >
                {themeOptions.map(({ value, label, Icon }) => {
                  const active = activeTheme === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTheme(value)}
                      className={cn(
                        "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="nsr-mobile-locale-select"
                className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase"
              >
                {m.common.languageLabel}
              </label>
              <div className="flex min-h-11 items-center gap-2 rounded-lg border border-border-interactive bg-surface px-3">
                <Globe className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <select
                  id="nsr-mobile-locale-select"
                  name="mobile-locale"
                  aria-label={m.common.languageLabel}
                  value={activeLocale}
                  onChange={(event) => handleLocaleChange(event.target.value as SupportedLocale)}
                  className="w-full bg-transparent py-2 text-sm font-medium text-foreground focus:outline-none"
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
              </div>
              {localeMeta.parityStatus !== "baseline" ? (
                <p className="text-xs text-muted-foreground">{m.common.regulatoryTranslationNote}</p>
              ) : null}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
