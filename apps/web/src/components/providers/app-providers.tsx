"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import { LOCALE_MESSAGES } from "@/i18n/messages";
import { ActiveLocaleContext } from "@/i18n/useAppMessages";
import { ensureBrowserAuthTokenProviderRegistered } from "@/services/live-adapter";
import { useUiStore } from "@/stores/ui-store";

const emptySubscribe = () => () => {};

function readLocaleCookie(): SupportedLocale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)nsr_locale=([^;]+)/);
  const raw = match?.[1] as SupportedLocale | undefined;
  return raw && SUPPORTED_LOCALES.includes(raw) ? raw : null;
}

export function ThemeSync() {
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const resolved = theme === "system" ? (mediaQuery.matches ? "dark" : "light") : theme;
      root.dataset.theme = resolved;
      root.classList.toggle("dark", resolved === "dark");
    };

    applyTheme();
    mediaQuery.addEventListener("change", applyTheme);
    return () => mediaQuery.removeEventListener("change", applyTheme);
  }, [theme]);

  return null;
}

export function AppProviders({
  children,
  initialLocale = "en",
}: {
  children: ReactNode;
  initialLocale?: SupportedLocale;
}) {
  const storeLocale = useUiStore((state) => state.locale);
  const setLocale = useUiStore((state) => state.setLocale);
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  // Register global browser access-token provider & sync locale cookie cleanly on mount
  useEffect(() => {
    ensureBrowserAuthTokenProviderRegistered();
    const cookieLocale = readLocaleCookie();
    if (cookieLocale && cookieLocale !== useUiStore.getState().locale) {
      setLocale(cookieLocale);
      return;
    }
    if (!cookieLocale && useUiStore.getState().locale !== "en") {
      document.cookie = `nsr_locale=${useUiStore.getState().locale}; path=/; max-age=31536000; SameSite=Lax`;
    }
  }, [setLocale]);

  const activeLocale: SupportedLocale = hydrated ? storeLocale : initialLocale;

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = activeLocale;
    document.cookie = `nsr_locale=${activeLocale}; path=/; max-age=31536000; SameSite=Lax`;
  }, [activeLocale, hydrated]);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSync />
      <ActiveLocaleContext.Provider value={activeLocale}>
        <NextIntlClientProvider
          locale={activeLocale}
          messages={LOCALE_MESSAGES[activeLocale] ?? LOCALE_MESSAGES.en}
        >
          {children}
        </NextIntlClientProvider>
      </ActiveLocaleContext.Provider>
    </QueryClientProvider>
  );
}
