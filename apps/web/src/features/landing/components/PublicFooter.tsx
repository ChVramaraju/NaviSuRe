"use client";

import Link from "next/link";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { useAppMessages } from "@/i18n/useAppMessages";
import { PUBLIC_AUTH_LINKS, PUBLIC_SECTION_NAV } from "../content/navigation";

export function PublicFooter() {
  const { m } = useAppMessages();

  const navLabels: Record<string, string> = {
    hero: m.landing.nav.home,
    about: m.landing.nav.about,
    features: m.landing.nav.features,
    "how-it-works": m.landing.nav.howItWorks,
    trust: m.landing.nav.trust,
  };

  const capabilityAnchors = [
    { href: "/#features", label: m.landing.footer.capFinancial },
    { href: "/#futureshield", label: m.landing.footer.capFutureShield },
    { href: "/#policylens", label: m.landing.footer.capPolicyLens },
    { href: "/#advisor-connect", label: m.landing.footer.capAdvisors },
  ] as const;

  return (
    <footer className="relative z-10 border-t border-border bg-surface text-foreground">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-14">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <div className="flex items-center gap-3">
              <span aria-hidden="true">
                <BrandEmblem size="md" />
              </span>
              <div>
                <p className="text-base font-semibold tracking-tight text-foreground">
                  {m.brand.name}
                </p>
                <p className="text-xs font-medium text-muted-foreground">{m.brand.subtitle}</p>
              </div>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              {m.landing.footer.desc}
            </p>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {m.landing.footer.navigateTitle}
            </h2>
            <ul className="space-y-2 text-sm">
              {PUBLIC_SECTION_NAV.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    className="inline-block text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {navLabels[item.id] ?? item.label}
                  </a>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  href={PUBLIC_AUTH_LINKS.signIn.href}
                  className="inline-block font-medium text-foreground underline decoration-border-interactive underline-offset-4 transition-colors hover:text-primary dark:hover:text-accent"
                >
                  {m.landing.nav.signIn}
                </Link>
              </li>
              <li>
                <Link
                  href={PUBLIC_AUTH_LINKS.getStarted.href}
                  className="inline-block font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition-opacity hover:opacity-85 dark:text-accent dark:decoration-accent/50"
                >
                  {m.landing.nav.getStarted}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {m.landing.footer.capabilitiesTitle}
            </h2>
            <ul className="space-y-2 text-sm">
              {capabilityAnchors.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-block text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
              {m.landing.footer.disclaimer}
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{m.landing.footer.teamLine}</p>
          <p>{m.landing.footer.bottomNote}</p>
        </div>
      </div>
    </footer>
  );
}
