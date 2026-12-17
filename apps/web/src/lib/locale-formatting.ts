import type { SupportedLocale } from "@navisure/shared-config";

const INTL_LOCALE_TAG: Record<SupportedLocale, string> = {
  en: "en-IN",
  hi: "hi-IN",
  te: "te-IN",
  ta: "ta-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  bn: "bn-IN",
  mr: "mr-IN",
  gu: "gu-IN",
};

export function formatLocalizedInr(amount: number, locale: SupportedLocale = "en"): string {
  return new Intl.NumberFormat(INTL_LOCALE_TAG[locale] ?? "en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatLocalizedDateTimeIst(
  isoString: string,
  locale: SupportedLocale = "en",
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return `${new Intl.DateTimeFormat(INTL_LOCALE_TAG[locale] ?? "en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)} IST`;
}
