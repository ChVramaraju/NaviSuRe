"use client";

import Link from "next/link";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { PUBLIC_AUTH_LINKS, PUBLIC_SECTION_NAV } from "../content/navigation";
import { useActiveSection } from "../hooks/useActiveSection";
import { MobileNavDrawer } from "./MobileNavDrawer";

const SECTION_IDS = PUBLIC_SECTION_NAV.map((item) => item.id);

export function PublicHeader() {
  const { activeId, isScrolled } = useActiveSection(SECTION_IDS, "hero");
  const { m } = useAppMessages();

  const navLabels: Record<string, string> = {
    hero: m.landing.nav.home,
    about: m.landing.nav.about,
    features: m.landing.nav.features,
    "how-it-works": m.landing.nav.howItWorks,
    trust: m.landing.nav.trust,
  };

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b transition-colors duration-200",
        isScrolled
          ? "border-border bg-surface shadow-xs"
          : "border-border/50 bg-background",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:h-[4.25rem] 2xl:gap-3">
        <Link
          href="/"
          aria-label="NaviSuRe"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1 2xl:gap-2.5"
        >
          <span aria-hidden="true">
            <BrandEmblem size="sm" priority />
          </span>
          <span className="text-lg font-semibold tracking-tight text-foreground">{m.brand.name}</span>
        </Link>

        <nav
          aria-label="Public landing navigation"
          className="hidden min-w-0 overflow-hidden items-center gap-0.5 xl:flex 2xl:gap-1"
        >
          {PUBLIC_SECTION_NAV.map((item) => {
            const isActive = activeId === item.id;
            const resolvedLabel = navLabels[item.id] ?? item.label;
            return (
              <a
                key={item.id}
                href={item.href}
                title={resolvedLabel}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "truncate rounded-lg px-1.5 py-1.5 text-[12px] font-medium transition-colors min-[1400px]:px-2 min-[1400px]:text-[13px]",
                  isActive
                    ? "bg-elevated font-semibold text-foreground"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground",
                )}
              >
                {resolvedLabel}
              </a>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 2xl:gap-2">
          <div className="hidden items-center gap-1.5 xl:flex 2xl:gap-2">
            <div className="[&_select]:max-w-[126px] 2xl:[&_select]:max-w-[152px]">
              <LocaleSwitcher />
            </div>
            <ThemeToggle />
          </div>

          <Link
            href={PUBLIC_AUTH_LINKS.signIn.href}
            className="hidden h-9 items-center justify-center whitespace-nowrap rounded-lg border border-border-interactive bg-surface px-3 text-sm font-medium text-foreground transition-colors hover:bg-elevated md:inline-flex"
          >
            {m.landing.nav.signIn}
          </Link>

          <Link
            href={PUBLIC_AUTH_LINKS.getStarted.href}
            className="hidden h-9 items-center justify-center whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:inline-flex"
          >
            {m.landing.nav.getStarted}
          </Link>

          <div className="flex items-center xl:hidden">
            <MobileNavDrawer activeSectionId={activeId} />
          </div>
        </div>
      </div>
    </header>
  );
}
