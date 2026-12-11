import Link from "next/link";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { PUBLIC_AUTH_LINKS, PUBLIC_SECTION_NAV } from "../content/navigation";

const CAPABILITY_ANCHORS = [
  { href: "/#features", label: "Financial Discovery & Needs" },
  { href: "/#futureshield", label: "FutureShield Scenario Simulator" },
  { href: "/#policylens", label: "PolicyLens Clause Evaluator" },
  { href: "/#advisor-connect", label: "Human Advisor Support" },
] as const;

/**
 * Refined visitor-facing public footer presenting NaviSuRe brand identity,
 * verified navigation links, core capability anchors, and an unobtrusive
 * non-insurer transparency note without internal roadmap cards or dead links.
 */
export function PublicFooter() {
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
                <p className="text-base font-semibold tracking-tight text-foreground">NaviSuRe</p>
                <p className="text-xs font-medium text-muted-foreground">Navigation + Assurance</p>
              </div>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              An intelligent life-insurance needs finder and digital advisory platform helping
              families evaluate protection gaps, understand policy wording, and prepare confident
              conversations.
            </p>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Navigate
            </h2>
            <ul className="space-y-2 text-sm">
              {PUBLIC_SECTION_NAV.map((item) => (
                <li key={item.id}>
                  <a
                    href={item.href}
                    className="inline-block text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  href={PUBLIC_AUTH_LINKS.signIn.href}
                  className="inline-block font-medium text-foreground underline decoration-border-interactive underline-offset-4 transition-colors hover:text-primary dark:hover:text-accent"
                >
                  {PUBLIC_AUTH_LINKS.signIn.label}
                </Link>
              </li>
              <li>
                <Link
                  href={PUBLIC_AUTH_LINKS.getStarted.href}
                  className="inline-block font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition-opacity hover:opacity-85 dark:text-accent dark:decoration-accent/50"
                >
                  {PUBLIC_AUTH_LINKS.getStarted.label}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Capabilities &amp; Transparency
            </h2>
            <ul className="space-y-2 text-sm">
              {CAPABILITY_ANCHORS.map((item) => (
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
              NaviSuRe does not underwrite or sell insurance policies. Interactive calculations and
              sample policy excerpts on this page are illustrative only; dedicated educational guides,
              privacy policy, and terms documents publish separately before public launch.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>NaviSuRe · Team SyNtRax · ZENITH 2K26 · BFSI-02</p>
          <p>
            Illustrative demonstration environment — not live insurer offerings or personalized
            financial advice.
          </p>
        </div>
      </div>
    </footer>
  );
}
