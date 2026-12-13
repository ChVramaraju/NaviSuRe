"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { SettingsHeroSparkleLayer } from "@/features/customer/components/settings/SettingsHeroSparkleLayer";

export interface DiscoveryHeroBannerProps {
  badgeLabel: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  actions?: ReactNode;
  asideBadge?: ReactNode;
  backHref?: string;
  backLabel?: string;
}

/**
 * Editorial hero shared across INS-F4 screens matching F2-B, F2-C & F3 visual craft:
 * soft champagne-ivory feathering in Light Mode, nocturnal burgundy feathering in Dark Mode,
 * Newsreader display heading, and gentle sparkle overlay.
 */
export function DiscoveryHeroBanner({
  badgeLabel,
  title,
  description,
  imageSrc,
  imageAlt,
  actions,
  asideBadge,
  backHref = "/dashboard",
  backLabel = "Dashboard",
}: DiscoveryHeroBannerProps) {
  return (
    <section
      aria-label={title}
      className="relative overflow-hidden rounded-3xl border border-border-interactive/60 bg-gradient-to-br from-[#FBF6F1] via-[#F7ECE4] to-[#EEDDD2] p-6 shadow-xs dark:from-[#29191E] dark:via-[#23151A] dark:to-[#1C1215] sm:p-8"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-[58%] md:w-[52%]"
      >
        <Image
          src={imageSrc}
          alt={imageAlt}
          fill
          priority
          sizes="(max-width: 768px) 100vw, 52vw"
          className="object-cover object-right opacity-40 sm:opacity-80 dark:opacity-35 sm:dark:opacity-65"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#FBF6F1] via-[#FBF6F1]/85 via-30% to-transparent dark:from-[#29191E] dark:via-[#29191E]/85"
        />
      </div>

      <SettingsHeroSparkleLayer kind="consent" />

      <div className="relative z-10 flex flex-col gap-5 sm:max-w-[66%]">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-interactive/75 bg-card/85 px-3 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-card"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B991]/55 bg-[#FBF6F1]/90 px-3 py-1 text-[11px] font-semibold text-[#713B4A] dark:bg-[#33282B]/90 dark:text-[#D8B991]">
            {badgeLabel}
          </span>
          {asideBadge}
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-3xl font-medium tracking-tight text-foreground sm:text-[2.15rem] sm:leading-[1.16]">
            {title}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            {description}
          </p>
        </div>

        {actions ? <div className="flex flex-wrap items-center gap-2.5 pt-1">{actions}</div> : null}
      </div>
    </section>
  );
}
