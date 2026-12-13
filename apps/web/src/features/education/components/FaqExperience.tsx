"use client";

import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import {
  EDUCATION_CATEGORY_LABELS,
  FAQ_ITEMS,
  type EducationTopicCategory,
} from "../content/educationContent";

export function FaqExperience() {
  const { m } = useAppMessages();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | EducationTopicCategory>("all");
  const [expandedIds, setExpandedIds] = useState<string[]>([FAQ_ITEMS[0]!.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const toggleItem = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-6">
      <DiscoveryHeroBanner
        badgeLabel={m.education.faqBadge}
        title={m.education.faqTitle}
        description={m.education.faqSubtitle}
        imageSrc="/branding/customer-workspace/hero-notifications-education.jpg"
        imageAlt="Navigation questions and transparent assurance disclosure notebook"
        asideBadge={<StatusBadge tone="neutral">Reviewed Platform Disclosures</StatusBadge>}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/education">
              <Button type="button" size="sm" variant="primary">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {m.education.backEducation}
              </Button>
            </Link>
            <Link href="/advisors">
              <Button type="button" size="sm" variant="secondary">
                {m.education.connectAdvisor}
              </Button>
            </Link>
          </div>
        }
      />

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-2xl border border-warning/50 bg-warning/10 p-4 text-xs text-foreground"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <span>
          <strong>Educational Disclosure:</strong> Content below summarizes NaviSuRe system behaviour and general protection literacy and is flagged for final legal/compliance review before production release.
        </span>
      </div>

      {/* Filter */}
      <section className="rounded-3xl border border-border/80 bg-card/95 p-4 shadow-sm space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search FAQs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search FAQs (e.g., 409, synthetic, voice, consent, suitability)..."
            className="w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.keys(EDUCATION_CATEGORY_LABELS) as Array<"all" | EducationTopicCategory>).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  category === key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-foreground hover:border-primary/40"
                }`}
              >
                {EDUCATION_CATEGORY_LABELS[key]}
              </button>
            ),
          )}
        </div>
      </section>

      {/* Accordion List */}
      <section aria-label="FAQ accordion list" className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <HelpCircle className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-foreground">
              No FAQ entries match that query.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const expanded = expandedIds.includes(item.id);
            return (
              <div
                key={item.id}
                data-testid={`faq-item-${item.id}`}
                className="rounded-3xl border border-border/80 bg-card/95 shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`faq-panel-${item.id}`}
                  onClick={() => toggleItem(item.id)}
                  data-testid={`faq-toggle-${item.id}`}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-surface/60 transition-colors"
                >
                  <div className="space-y-1">
                    <StatusBadge tone="neutral">
                      {EDUCATION_CATEGORY_LABELS[item.category]}
                    </StatusBadge>
                    <h2 className="font-serif text-base font-bold text-foreground sm:text-lg">
                      {item.question}
                    </h2>
                  </div>
                  {expanded ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </button>

                {expanded && (
                  <div
                    id={`faq-panel-${item.id}`}
                    className="border-t border-border/60 bg-surface/50 px-6 py-4 text-sm text-foreground space-y-2.5"
                  >
                    <p className="leading-relaxed text-muted-foreground">{item.answer}</p>
                    {item.relatedHref && item.relatedLabel && (
                      <Link
                        href={item.relatedHref}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline dark:text-accent"
                      >
                        {item.relatedLabel}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
