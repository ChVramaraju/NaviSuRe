import type { InsuranceProduct } from "@navisure/shared-types";
import type { DiscoveryAdapterOptions } from "../services/insuranceDiscoveryAdapter";

export function resolveDiscoveryAdapterOptions(
  serviceMode: "mock" | "live",
): DiscoveryAdapterOptions {
  return {
    serviceMode,
    liveApiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "",
  };
}

export function formatDiscoveryInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "Unknown / Not Verified";
  }
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function formatDiscoveryCompactInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "Unknown";
  }
  if (amount >= 10_000_000) {
    return `₹${(amount / 10_000_000).toFixed(2)} Cr`;
  }
  if (amount >= 100_000) {
    return `₹${(amount / 100_000).toFixed(2)} L`;
  }
  return formatDiscoveryInr(amount);
}

export interface CategoryEditorialMeta {
  category: InsuranceProduct["category"];
  label: string;
  shortLabel: string;
  tagline: string;
  guidanceNote: string;
  imageSrc: string;
  imageAlt: string;
}

export const CATEGORY_EDITORIAL_MAP: Record<
  InsuranceProduct["category"],
  CategoryEditorialMeta
> = {
  pure_term: {
    category: "pure_term",
    label: "Pure Term Life Insurance",
    shortLabel: "Pure Term",
    tagline: "Dedicated income-replacement shield with maximum sum assured per rupee.",
    guidanceNote: "No maturity cash value if survived — built strictly for family protection gaps.",
    imageSrc: "/branding/discovery/cat-pure-term.jpg",
    imageAlt: "Burgundy and brushed gold protective shield guarding a sunlit home",
  },
  term_return_of_premium: {
    category: "term_return_of_premium",
    label: "Return of Premium Term",
    shortLabel: "Term (TROP)",
    tagline: "Refunds total base premiums at maturity in exchange for higher annual outlay.",
    guidanceNote: "GST, riders, and extra medical loadings are typically excluded from refunds.",
    imageSrc: "/branding/discovery/cat-trop.jpg",
    imageAlt: "Golden returning horizon ribbon beside a glass-and-brass hourglass",
  },
  whole_life: {
    category: "whole_life",
    label: "Whole Life Protection",
    shortLabel: "Whole Life",
    tagline: "Lifelong protection extending beyond standard working-age retirement milestones.",
    guidanceNote: "Higher ongoing cost; suited after primary earning-years protection gap is solved.",
    imageSrc: "/branding/discovery/cat-whole-life.jpg",
    imageAlt: "Flourishing oak tree beside a warm lantern cottage under twilight hills",
  },
  savings_hybrid: {
    category: "savings_hybrid",
    label: "Savings-Hybrid Plans",
    shortLabel: "Savings Hybrid",
    tagline: "Bundled lower sum assured paired with long-horizon structured savings elements.",
    guidanceNote: "Filtered out by suitability rules when a large protection gap exists on a compact budget.",
    imageSrc: "/branding/discovery/cat-savings-hybrid.jpg",
    imageAlt: "Archival burgundy folio beside golden botanical branch and geometric brass blocks",
  },
};
