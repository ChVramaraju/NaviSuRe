"use client";

import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { TRUST_COMMITMENTS } from "../content/landingContent";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

export function TrustTransparencySection() {
  const { m } = useAppMessages();

  return (
    <section
      id="trust"
      aria-labelledby="trust-heading"
      className="scroll-mt-20 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-12">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <SectionStagger className="space-y-4 lg:col-span-7">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                {m.landing.trust.eyebrow}
              </p>
            </EditorialReveal>
            <HeadlineWordReveal
              key={m.landing.trust.headline}
              as="h2"
              id="trust-heading"
              text={m.landing.trust.headline}
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />
          </SectionStagger>

          <EditorialReveal standalone delay={0.12} className="lg:col-span-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {m.landing.trust.body}
            </p>
          </EditorialReveal>
        </div>

        <SectionStagger className="grid gap-x-10 gap-y-2 border-y border-border/80 md:grid-cols-2">
          {TRUST_COMMITMENTS.map((item) => (
            <EditorialReveal
              key={item.title}
              className="border-b border-border/80 py-6 last:border-b-0 md:[&:nth-last-child(-n+2)]:border-b-0"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.principle}</p>
                  <p className="text-xs font-medium text-foreground">{item.contrastNote}</p>
                </div>
              </div>
            </EditorialReveal>
          ))}
        </SectionStagger>

        <EditorialReveal standalone delay={0.14}>
          <div className="rounded-2xl border border-border bg-elevated/65 p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-accent"
                aria-hidden="true"
              />
              <div className="space-y-1.5 text-sm">
                <h3 className="font-semibold text-foreground">
                  {m.landing.trust.disclosureTitle}
                </h3>
                <p className="leading-relaxed text-muted-foreground">
                  {m.landing.trust.disclosureBody}
                </p>
              </div>
            </div>
          </div>
        </EditorialReveal>
      </div>
    </section>
  );
}
