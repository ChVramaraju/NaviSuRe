"use client";

import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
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
  EDUCATION_ARTICLES,
  EDUCATION_CATEGORY_LABELS,
  type EducationTopicCategory,
} from "../content/educationContent";

export function EducationHubExperience() {
  const { m } = useAppMessages();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | EducationTopicCategory>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EDUCATION_ARTICLES.filter((art) => {
      if (category !== "all" && art.category !== category) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.keyTakeaways.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  return (
    <div className="space-y-6">
      <DiscoveryHeroBanner
        badgeLabel={m.education.eduBadge}
        title={m.education.eduTitle}
        description={m.education.eduSubtitle}
        imageSrc="/branding/customer-workspace/hero-notifications-education.jpg"
        imageAlt="Illustrated editorial education journals and protection compass"
        asideBadge={
          <StatusBadge tone="warning">
            General Educational Guidance · Editorial Sign-Off Pending
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/faq">
              <Button type="button" size="sm" variant="primary" data-testid="nav-to-faq">
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                {m.education.browseFaq}
              </Button>
            </Link>
            <Link href="/advisor-ai">
              <Button type="button" size="sm" variant="secondary">
                {m.education.askAi}
              </Button>
            </Link>
          </div>
        }
      />

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-2xl border border-warning/50 bg-warning/10 p-4 text-xs text-foreground"
        data-testid="education-regulatory-disclosure"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <div>
          <p className="font-semibold">
            {m.education.disclosureTitle}
          </p>
          <p className="mt-0.5 text-muted-foreground">
            These articles explain protection discovery concepts transparently and do not constitute regulated financial, tax, or insurer-underwriting advice. Statutory insurer wordings always govern contract terms.
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <section className="rounded-3xl border border-border/80 bg-card/95 p-4 shadow-sm space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search educational guides"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides (e.g., HLV, TROP, PolicyLens, Unknown, term life)..."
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

      {filtered.length === 0 ? (
        <section className="rounded-3xl border border-border bg-card p-8 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-base font-semibold text-foreground">
            No educational articles matched your search.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
          >
            Show All Articles
          </Button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filtered.map((article) => (
            <article
              key={article.id}
              data-testid={`education-card-${article.id}`}
              className="flex flex-col justify-between rounded-3xl border border-border/80 bg-card/95 p-6 shadow-sm space-y-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge tone="accent">
                    {EDUCATION_CATEGORY_LABELS[article.category]}
                  </StatusBadge>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {article.readTimeMinutes} min read
                  </span>
                </div>

                <h2 className="font-serif text-xl font-bold text-foreground">
                  {article.title}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {article.summary}
                </p>

                <ul className="space-y-1.5 rounded-2xl border border-border/70 bg-surface/70 p-3.5 text-xs text-foreground">
                  {article.keyTakeaways.map((point) => (
                    <li key={point}>• {point}</li>
                  ))}
                </ul>

                <p className="flex items-start gap-1.5 text-xs text-warning">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Watch Out:</strong> {article.avoidMisconception}
                  </span>
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-border/60 pt-3">
                <Link
                  href={article.deepLinkHref}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline dark:text-accent"
                >
                  {article.deepLinkLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
