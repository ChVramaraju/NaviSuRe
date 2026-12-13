"use client";

import { useAppMessages } from "@/i18n/useAppMessages";
import { PolicyLensPreview } from "../components/PolicyLensPreview";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

export function PolicyLensSection() {
  const { m } = useAppMessages();

  return (
    <section
      id="policylens"
      aria-labelledby="policylens-heading"
      className="scroll-mt-20 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <SectionStagger className="space-y-4 lg:col-span-7">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                {m.landing.policylens.eyebrow}
              </p>
            </EditorialReveal>
            <HeadlineWordReveal
              key={m.landing.policylens.headline}
              as="h2"
              id="policylens-heading"
              text={m.landing.policylens.headline}
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />
          </SectionStagger>

          <EditorialReveal standalone delay={0.12} className="lg:col-span-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {m.landing.policylens.body}
            </p>
          </EditorialReveal>
        </div>

        <EditorialReveal standalone delay={0.16}>
          <PolicyLensPreview />
        </EditorialReveal>
      </div>
    </section>
  );
}
