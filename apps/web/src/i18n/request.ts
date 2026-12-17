import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import { LOCALE_MESSAGES } from "./messages";

export { LOCALE_MESSAGES };

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const requested = cookieStore.get("nsr_locale")?.value as SupportedLocale | undefined;
  const locale: SupportedLocale =
    requested && SUPPORTED_LOCALES.includes(requested) ? requested : "en";

  return {
    locale,
    messages: LOCALE_MESSAGES[locale] ?? LOCALE_MESSAGES.en,
  };
});
