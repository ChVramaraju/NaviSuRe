"use client";

import { useAppMessages } from "@/i18n/useAppMessages";
import { FutureShieldPreview } from "../components/FutureShieldPreview";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

export function FutureShieldSection() {
  const { m } = useAppMessages();

  return (
    <section
      id="futureshield"
      aria-labelledby="futureshield-heading"
      className="scroll-mt-20 border-y border-border/75 bg-elevated/35 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <SectionStagger className="space-y-4 lg:col-span-7">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                {m.landing.futureshield.eyebrow}
              </p>
            </EditorialReveal>
            <HeadlineWordReveal
              key={m.landing.futureshield.headline}
              as="h2"
              id="futureshield-heading"
              text={m.landing.futureshield.headline}
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />
            <EditorialReveal>
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
                {m.landing.futureshield.body}
              </p>
            </EditorialReveal>
          </SectionStagger>

          <EditorialReveal standalone delay={0.14} className="lg:col-span-5">
            <div className="rounded-xl border border-border bg-card/90 p-4 text-xs leading-relaxed text-muted-foreground shadow-xs">
              <p className="font-semibold text-foreground">{m.landing.futureshield.calloutTitle}</p>
              <p className="mt-1">{m.landing.futureshield.calloutBody}</p>
            </div>
          </EditorialReveal>
        </div>

        <EditorialReveal standalone delay={0.16}>
          <FutureShieldPreview />
        </EditorialReveal>
      </div>
    </section>
  );
}
