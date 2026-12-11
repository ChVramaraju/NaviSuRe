import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@navisure/shared-config";
import enMessages from "../../messages/en.json";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const requested = cookieStore.get("nsr_locale")?.value as SupportedLocale | undefined;
  const locale: SupportedLocale =
    requested && SUPPORTED_LOCALES.includes(requested) ? requested : "en";

  // Stage F0 loads English baseline messages and surfaces parity notice for non-en locales until F5.
  return {
    locale,
    messages: enMessages,
  };
});
