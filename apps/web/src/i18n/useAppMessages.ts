"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import type { SupportedLocale } from "@navisure/shared-config";
import { useUiStore } from "@/stores/ui-store";
import { LOCALE_MESSAGES, type AppMessages } from "./messages";

const emptySubscribe = () => () => {};

export const ActiveLocaleContext = createContext<SupportedLocale | null>(null);

export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function useActiveLocale(): SupportedLocale {
  const ctxLocale = useContext(ActiveLocaleContext);
  const storeLocale = useUiStore((state) => state.locale);
  const hydrated = useIsHydrated();
  if (ctxLocale) return ctxLocale;
  return hydrated ? storeLocale : "en";
}

export function useAppMessages(): { locale: SupportedLocale; m: AppMessages } {
  const locale = useActiveLocale();
  return {
    locale,
    m: LOCALE_MESSAGES[locale] ?? LOCALE_MESSAGES.en,
  };
}
