"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { SyntheticNoticeBanner } from "@/components/shared/synthetic-notice-banner";
import { useAppMessages } from "@/i18n/useAppMessages";
import { getServiceMode } from "@/services/service-provider";

const SHELL_NAV_LINKS = [
  { href: "/", key: "home" },
  { href: "/login", key: "signIn" },
  { href: "/dashboard", key: "dashboard" },
  { href: "/advisor/dashboard", key: "advisors" },
  { href: "/admin", key: "admin" },
] as const;

export function AppShell({
  children,
  sectionLabel,
}: {
  children: ReactNode;
  sectionLabel: string;
}) {
  const { m } = useAppMessages();
  const serviceMode = getServiceMode();

  const labelForNav = (key: (typeof SHELL_NAV_LINKS)[number]["key"]) => {
    switch (key) {
      case "home":
        return m.navigation.public;
      case "signIn":
        return m.navigation.auth;
      case "dashboard":
        return m.navigation.customer;
      case "advisors":
        return m.navigation.advisor;
      case "admin":
        return m.navigation.admin;
    }
  };

  return (
    <div className="relative z-0 flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        {m.common.skipToContent}
      </a>

      <SyntheticNoticeBanner serviceMode={serviceMode} />

      <header className="relative z-10 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-base font-semibold tracking-tight text-foreground">
              {m.brand.name}
            </Link>
            <span className="text-xs text-muted-foreground">/ {sectionLabel}</span>
          </div>

          <nav aria-label="Workspace route groups" className="flex flex-wrap items-center gap-2">
            {SHELL_NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-foreground hover:bg-elevated"
              >
                {labelForNav(item.key)}
              </Link>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <LocaleSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>

      <footer className="relative z-10 border-t border-border bg-surface px-4 py-4 text-xs text-muted-foreground sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span>NaviSuRe · Team SyNtRax · ZENITH 2K26 · BFSI-02</span>
          <span>NaviSuRe Workspace Shell · WCAG 2.2 AA Target</span>
        </div>
      </footer>
    </div>
  );
}
