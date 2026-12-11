"use client";

import Link from "next/link";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { cn } from "@/lib/cn";
import { PUBLIC_AUTH_LINKS, PUBLIC_SECTION_NAV } from "../content/navigation";
import { useActiveSection } from "../hooks/useActiveSection";
import { MobileNavDrawer } from "./MobileNavDrawer";

const SECTION_IDS = PUBLIC_SECTION_NAV.map((item) => item.id);

/**
 * Sticky public navigation bar for `/` featuring the authoritative NSR emblem,
 * smooth section anchor links, integrated theme/locale controls, auth CTAs,
 * and an accessible Radix mobile navigation drawer.
 */
export function PublicHeader() {
  const { activeId, isScrolled } = useActiveSection(SECTION_IDS, "hero");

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
          <span className="text-lg font-semibold tracking-tight text-foreground">NaviSuRe</span>
        </Link>

        <nav
          aria-label="Public landing navigation"
          className="hidden items-center gap-0.5 xl:flex 2xl:gap-1"
        >
          {PUBLIC_SECTION_NAV.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors 2xl:px-2.5 2xl:text-sm",
                  isActive
                    ? "bg-elevated font-semibold text-foreground"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground",
                )}
              >
                {item.label}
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
            {PUBLIC_AUTH_LINKS.signIn.label}
          </Link>

          <Link
            href={PUBLIC_AUTH_LINKS.getStarted.href}
            className="hidden h-9 items-center justify-center whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:inline-flex"
          >
            {PUBLIC_AUTH_LINKS.getStarted.label}
          </Link>

          <div className="flex items-center xl:hidden">
            <MobileNavDrawer activeSectionId={activeId} />
          </div>
        </div>
      </div>
    </header>
  );
}
