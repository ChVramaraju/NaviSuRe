"use client";

import { useAppMessages } from "@/i18n/useAppMessages";
import { NeedsDiscoveryExplorer } from "../components/NeedsDiscoveryExplorer";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

export function DiscoveryNeedsSection() {
  const { m } = useAppMessages();

  return (
    <section
      id="features"
      aria-labelledby="discovery-heading"
      className="scroll-mt-20 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <SectionStagger className="space-y-4 lg:col-span-7">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                {m.landing.discovery.eyebrow}
              </p>
            </EditorialReveal>
            <HeadlineWordReveal
              key={m.landing.discovery.headline}
              as="h2"
              id="discovery-heading"
              text={m.landing.discovery.headline}
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />
            <EditorialReveal>
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
                {m.landing.discovery.body}
              </p>
            </EditorialReveal>
          </SectionStagger>

          <SectionStagger className="grid gap-2.5 sm:grid-cols-2 lg:col-span-5">
            {m.landing.discovery.pillars.map((point) => (
              <EditorialReveal key={point}>
                <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface/85 px-3.5 py-2.5 text-xs leading-snug font-medium text-foreground">
                  <span
                    aria-hidden="true"
                    className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-accent"
                  />
                  <span>{point}</span>
                </div>
              </EditorialReveal>
            ))}
          </SectionStagger>
        </div>

        <EditorialReveal standalone delay={0.12}>
          <NeedsDiscoveryExplorer />
        </EditorialReveal>
      </div>
    </section>
  );
}
