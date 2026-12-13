import type { Metadata } from "next";
import localFont from "next/font/local";
import type { SupportedLocale } from "@navisure/shared-config";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/providers/app-providers";
import "@/styles/globals.css";

const manrope = localFont({
  src: "../styles/fonts/manrope-latin.woff2",
  weight: "400 700",
  variable: "--font-nsr-sans",
  display: "fallback",
});

const newsreader = localFont({
  src: [
    { path: "../styles/fonts/newsreader-latin.woff2", weight: "400 600", style: "normal" },
    { path: "../styles/fonts/newsreader-italic-latin.woff2", weight: "400 600", style: "italic" },
  ],
  variable: "--font-nsr-display",
  display: "fallback",
});

export const metadata: Metadata = {
  title: "NaviSuRe — Intelligent Life Insurance Needs Finder & Digital Advisory Platform",
  description:
    "Explainable life-insurance needs discovery, deterministic financial analysis, FutureShield sensitivity, PolicyLens, and human advisory.",
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon" },
      { url: "/branding/nsr-favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem("nsr-ui-preferences");var pref="system";if(raw){var parsed=JSON.parse(raw);if(parsed&&parsed.state&&typeof parsed.state.theme==="string"){pref=parsed.state.theme;}}var isDark=pref==="dark"||(pref==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var resolved=isDark?"dark":"light";document.documentElement.dataset.theme=resolved;document.documentElement.classList.toggle("dark",isDark);}catch(e){}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} className={`${manrope.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <AppProviders initialLocale={locale as SupportedLocale}>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
