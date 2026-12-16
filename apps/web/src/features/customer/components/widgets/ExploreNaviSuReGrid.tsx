"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAppMessages } from "@/i18n/useAppMessages";
import type {
  InsuranceProduct,
  PolicyLensDocumentAnalysis,
  RecommendationRun,
} from "@navisure/shared-types";
import type { FeaturePreviewTopic } from "../FeaturePreviewModal";
import {
  ExploreIllustrationParticles,
  type ExploreIllustrationKind,
} from "./ExploreIllustrationParticles";

export interface ExploreNaviSuReGridProps {
  products: InsuranceProduct[];
  recommendationRun: RecommendationRun | null;
  policyAnalyses: PolicyLensDocumentAnalysis[];
  onSelectFeature: (topic: Exclude<FeaturePreviewTopic, null>) => void;
}

export function ExploreNaviSuReGrid({
  products,
  recommendationRun,
  policyAnalyses,
  onSelectFeature,
}: ExploreNaviSuReGridProps) {
  const { m } = useAppMessages();
  const topCandidate = recommendationRun?.recommendations?.[0];
  const latestAnalysis = policyAnalyses?.[0];

  const cards: Array<{
    id: ExploreIllustrationKind;
    testId: string;
    topic: Exclude<FeaturePreviewTopic, null>;
    href?: string;
    title: string;
    description: string;
    stageLabel: string;
    badgeTone?: "success" | "info";
    imageSrc: string;
    imageAlt: string;
    detailHint: string;
  }> = [
    {
      id: "financial-health",
      testId: "widget-financial-health-card",
      topic: "financial-health",
      href: "/needs-analysis",
      title: m.dashboard.explore.financialTitle,
      description: "Understand your protection needs and financial health.",
      stageLabel: "FIN-001 · Open Workspace",
      badgeTone: "success",
      imageSrc: "/branding/dashboard/explore-financial-health.jpg",
      imageAlt: "Illustration of an ascending financial needs bar chart on a cream tablet beside a potted plant",
      detailHint: "HLV, Needs Approach & zero-double-counting breakdown",
    },
    {
      id: "find-insurance",
      testId: "widget-recommendations",
      topic: "find-insurance",
      href: "/recommendations",
      title: m.dashboard.explore.insuranceTitle,
      description: "Explore and compare suitable life insurance plans for you.",
      stageLabel: "PROD-004 · Find My Insurance",
      badgeTone: "success",
      imageSrc: "/branding/dashboard/explore-find-insurance.jpg",
      imageAlt: "Illustration of a family standing beneath a protective burgundy umbrella",
      detailHint: topCandidate
        ? `${products.length} synthetic fixtures · Sample #1: ${topCandidate.product.productName}`
        : `${products.length} labelled synthetic products`,
    },
    {
      id: "futureshield",
      testId: "widget-futureshield",
      topic: "futureshield",
      href: "/future-shield",
      title: m.dashboard.explore.futureshieldTitle,
      description: "See how life events can impact your family's finances.",
      stageLabel: "FIN-003 · Open Simulator",
      badgeTone: "success",
      imageSrc: "/branding/dashboard/explore-futureshield.jpg",
      imageAlt: "Illustration of a golden sunrise over dusty-rose hills and a winding pathway",
      detailHint: "Hypothetical Sensitivity Simulator (never a forecast)",
    },
    {
      id: "policylens",
      testId: "widget-policylens",
      topic: "policylens",
      href: "/policy-lens",
      title: m.dashboard.explore.policylensTitle,
      description: "Understand your existing policy documents with clarity.",
      stageLabel: "POL-001 · Open PolicyLens",
      badgeTone: "success",
      imageSrc: "/branding/dashboard/explore-policylens.jpg",
      imageAlt: "Illustration of an insurance policy sheet inspected under a champagne-gold magnifying glass",
      detailHint: latestAnalysis
        ? `${latestAnalysis.fileName} · Unknown / Requires Human Review`
        : "Verbatim vs. AI wording audit",
    },
  ];

  return (
    <section aria-labelledby="explore-navisure-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="explore-navisure-heading"
          className="font-display text-xl font-medium tracking-tight text-foreground sm:text-2xl"
        >
          {m.dashboard.explore.title}
        </h2>
        <p className="text-xs text-muted-foreground">{m.dashboard.explore.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const cardClassName =
            "group flex h-full flex-col overflow-hidden rounded-2xl border border-border-interactive/55 bg-card/95 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

          const innerContent = (
            <>
              {/* Card Artwork Header */}
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-surface">
                <Image
                  src={card.imageSrc}
                  alt={card.imageAlt}
                  fill
                  sizes="(min-width: 1280px) 270px, (min-width: 640px) 46vw, 94vw"
                  className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100 dark:brightness-90 dark:contrast-105"
                />
                {/* Context-aware ambient micro-particles confined strictly inside illustration header */}
                <ExploreIllustrationParticles kind={card.id} />
                {/* Seamless bottom blend into card surface */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-card/95 to-transparent"
                />
              </div>

              {/* Card Copy + Action Row */}
              <div className="flex flex-1 flex-col justify-between gap-3 p-4 pt-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-medium leading-snug text-foreground">
                      {card.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {card.description}
                    </p>
                    <p className="pt-0.5 text-[11px] font-medium text-foreground/80">
                      {card.detailHint}
                    </p>
                  </div>

                  <span
                    aria-hidden="true"
                    className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-interactive/80 bg-surface text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground dark:text-accent"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>

                <div className="pt-1">
                  <StatusBadge tone={card.badgeTone ?? "info"}>
                    {card.stageLabel}
                  </StatusBadge>
                </div>
              </div>
            </>
          );

          if (card.href) {
            return (
              <Link
                key={card.id}
                href={card.href}
                data-testid={card.testId}
                className={cardClassName}
              >
                {innerContent}
              </Link>
            );
          }

          return (
            <button
              key={card.id}
              type="button"
              data-testid={card.testId}
              onClick={() => onSelectFeature(card.topic)}
              className={cardClassName}
            >
              {innerContent}
            </button>
          );
        })}
      </div>
    </section>
  );
}
