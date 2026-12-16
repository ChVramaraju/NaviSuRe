"use client";

import {
  AlertTriangle,
  ArrowRight,
  Check,
  MessageSquare,
  Plus,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type {
  EnrichedRecommendationCandidate,
  RecommendationQaTurn,
} from "../model/insuranceDiscoveryTypes";
import {
  CATEGORY_EDITORIAL_MAP,
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
  sanitizeDiscoveryCopy,
} from "../utils/formatDiscoveryDisplay";

export interface RecommendationCandidateCardProps {
  candidate: EnrichedRecommendationCandidate;
  isPrimaryRecommendation: boolean;
  aiAdvisoryGranted: boolean;
  serviceMode?: "mock" | "live";
  qaTurns: RecommendationQaTurn[];
  isShortlisted: boolean;
  shortlistCount: number;
  onToggleShortlist: (productId: string) => void;
  onAskQuestion: (productId: string, question: string) => Promise<void>;
  onOpenChallenge: (productId: string) => void;
}

const SUGGESTED_PLAN_QUESTIONS = [
  "Why does this plan fit my horizon and gap?",
  "What are the suicide clause and key exclusions?",
  "Does this cover hospitalization or involuntary job loss?",
  "What is the claim settlement and solvency verification status?",
];

/**
 * Distinct 4-layer recommendation card cleanly separating:
 * (1) Eligibility badge + underwriting notice
 * (2) Deterministic factor scores
 * (3) Simulated AI plain-language narrative (paused cleanly if ai_advisory revoked)
 * (4) Per-plan interactive Q&A panel + Challenge trigger
 */
export function RecommendationCandidateCard({
  candidate,
  isPrimaryRecommendation,
  aiAdvisoryGranted,
  serviceMode,
  qaTurns,
  isShortlisted,
  shortlistCount,
  onToggleShortlist,
  onAskQuestion,
  onOpenChallenge,
}: RecommendationCandidateCardProps) {
  const { product } = candidate;
  const isLiveAiMode =
    serviceMode === "live" || candidate.aiNarrativeOrigin === "live_verified_llm";
  const [qaOpen, setQaOpen] = useState(isPrimaryRecommendation);
  const [questionDraft, setQuestionDraft] = useState("");
  const [qaBusy, setQaBusy] = useState(false);
  const categoryMeta = CATEGORY_EDITORIAL_MAP[product.category];

  const handleSubmitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQaBusy(true);
    await onAskQuestion(product.productId, trimmed);
    setQuestionDraft("");
    setQaBusy(false);
  };

  return (
    <article
      data-testid={`recommendation-card-${product.productId}`}
      className={`rounded-3xl border p-5 shadow-xs transition-shadow sm:p-6 ${
        isPrimaryRecommendation
          ? "border-[#713B4A]/45 bg-card/98 shadow-md dark:border-[#D8B991]/45"
          : "border-border bg-card/90"
      }`}
    >
      {/* Layer 1: Header & Attribution Badges */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={isPrimaryRecommendation ? "accent" : "neutral"}>
              {isPrimaryRecommendation
                ? `Rank #${candidate.rank} · Top Eligible Match`
                : `Alternative Match #${candidate.rank}`}
            </StatusBadge>
            <StatusBadge tone={product.isSyntheticFixture ? "warning" : "success"}>
              {product.isSyntheticFixture ? "Synthetic Demo Product" : "Live Verified Product"}
            </StatusBadge>
            <StatusBadge tone="success">{categoryMeta.shortLabel}</StatusBadge>
          </div>
          <h3 className="font-display text-2xl font-medium tracking-tight text-foreground">
            {product.productName}
          </h3>
          <p className="text-xs font-medium text-muted-foreground">
            {product.insurerName} · Fit Score{" "}
            <strong className="text-foreground">{candidate.compositeFitScore}/100</strong>{" "}
            (Deterministic Factors) ·{" "}
            <strong className="text-foreground">
              {product.overlay.indicativeAnnualPremiumInr !== null
                ? `${formatDiscoveryInr(product.overlay.indicativeAnnualPremiumInr)}/yr`
                : "Quote Required"}
            </strong>{" "}
            · Cover up to{" "}
            <strong className="text-foreground">
              {formatDiscoveryCompactInr(product.maxSumAssuredInr)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={isShortlisted ? "primary" : "secondary"}
            data-testid={`rec-shortlist-${product.productId}`}
            disabled={!isShortlisted && shortlistCount >= 4}
            onClick={() => onToggleShortlist(product.productId)}
          >
            {isShortlisted ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Shortlisted</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Shortlist</span>
              </>
            )}
          </Button>
          <Link
            href={`/products?plan=${product.productId}`}
            className="inline-flex items-center gap-1 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-elevated"
          >
            <span>Dossier</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Layer 2: Deterministic Fit Factors & Why/Trade-offs/Exclusions */}
      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 rounded-2xl border border-border/80 bg-surface/80 p-4 lg:col-span-5">
          <p className="text-[11px] font-semibold tracking-wide text-foreground uppercase">
            Approved Ranking Factor Breakdown
          </p>
          <div className="space-y-2.5">
            {candidate.factors.map((factor) => (
              <div key={factor.factorKey} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {factor.label} ({factor.weightPercent}%)
                  </span>
                  <span className="font-semibold text-primary dark:text-accent">
                    {factor.scoreOutOf100}/100
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full bg-primary dark:bg-accent"
                    style={{ width: `${factor.scoreOutOf100}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">{factor.explanation}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/80 bg-surface/75 p-3.5 text-xs space-y-1.5">
              <p className="font-semibold text-foreground">Why This May Suit Your Profile</p>
              <ul className="space-y-1 text-muted-foreground">
                {candidate.whyRecommended.map((line, idx) => (
                  <li key={idx}>• {sanitizeDiscoveryCopy(line)}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-border/80 bg-surface/75 p-3.5 text-xs space-y-1.5">
              <p className="font-semibold text-foreground">Trade-Off to Consider</p>
              <p className="leading-relaxed text-muted-foreground">{candidate.tradeOffSummary}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--nsr-warning-border)]/40 bg-[var(--nsr-warning-bg)]/35 p-3.5 text-xs space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--nsr-warning-text)]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Exclusions, Unverified Items &amp; {candidate.underwritingNotice}</span>
            </p>
            <ul className="grid gap-1 text-foreground/90 sm:grid-cols-2">
              {candidate.exclusionsToNote.map((exc, idx) => (
                <li key={idx}>• {sanitizeDiscoveryCopy(exc)}</li>
              ))}
              {candidate.uncertaintyNotices.map((unc, idx) => (
                <li key={`u-${idx}`}>• {sanitizeDiscoveryCopy(unc)}</li>
              ))}
            </ul>
          </div>

          {/* Layer 3: Consent-Gated AI Narrative */}
          <div
            data-testid={`rec-ai-narrative-${product.productId}`}
            className="rounded-2xl border border-border-interactive/60 bg-gradient-to-r from-surface/95 to-card p-3.5 text-xs space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-primary dark:text-accent">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AI Plain-Language Explanation</span>
              </span>
              <StatusBadge
                tone={
                  !aiAdvisoryGranted
                    ? "warning"
                    : isLiveAiMode
                      ? "success"
                      : "neutral"
                }
              >
                {!aiAdvisoryGranted
                  ? "Paused (ai_advisory Revoked)"
                  : isLiveAiMode
                    ? candidate.aiPlainLanguageNarrative
                      ? "Live Verified AI Summary"
                      : "Live AI Ready"
                    : "Simulated AI Template (Mock Mode)"}
              </StatusBadge>
            </div>
            {!aiAdvisoryGranted ? (
              <p className="text-muted-foreground">
                AI narrative is paused because{" "}
                <Link href="/settings/privacy" className="font-semibold underline">
                  Unified Conversational AI Explanations (ai_advisory)
                </Link>{" "}
                is turned off. Deterministic filter results and factors above remain unaffected.
              </p>
            ) : candidate.aiPlainLanguageNarrative ? (
              <p className="leading-relaxed text-muted-foreground">
                {candidate.aiPlainLanguageNarrative}
              </p>
            ) : (
              <p className="text-muted-foreground">
                Unified Conversational AI (<strong>ai_advisory</strong>) is active. Select{" "}
                <strong>Ask About This Plan</strong> below or use NaviSuRe Voice/Text AI above for a
                live explanation grounded in verified insurer brochure disclosures.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Card Footer: Challenge + Per-Plan Q&A Toggle */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            data-testid={`toggle-qa-${product.productId}`}
            onClick={() => setQaOpen((prev) => !prev)}
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {qaOpen ? "Hide Plan Q&A" : `Ask About This Plan (${qaTurns.length})`}
            </span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            data-testid={`open-challenge-${product.productId}`}
            onClick={() => onOpenChallenge(product.productId)}
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Challenge Recommendation</span>
          </Button>
        </div>

        <Link
          href="/compare"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline underline-offset-2 dark:text-accent"
        >
          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Compare in Side-by-Side Matrix</span>
        </Link>
      </div>

      {/* Layer 4: Interactive Per-Plan Q&A Panel */}
      {qaOpen ? (
        <div
          data-testid={`plan-qa-panel-${product.productId}`}
          className="mt-4 rounded-2xl border border-border bg-surface/90 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-foreground">
              Interactive Q&amp;A for {product.productName}
            </h4>
            <span className="text-[10.5px] text-muted-foreground">
              Grounded in product evidence · Unsupported facts return Unknown
            </span>
          </div>

          {!aiAdvisoryGranted ? (
            <p className="rounded-xl border border-[var(--nsr-warning-border)]/40 bg-[var(--nsr-warning-bg)]/40 p-3 text-xs text-[var(--nsr-warning-text)]">
              Enable <strong>ai_advisory</strong> consent in{" "}
              <Link href="/settings/privacy" className="underline">
                Privacy Rights
              </Link>{" "}
              to ask interactive questions about this recommendation.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_PLAN_QUESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={qaBusy}
                    onClick={() => void handleSubmitQuestion(suggestion)}
                    className="rounded-full border border-border-interactive/75 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-elevated disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmitQuestion(questionDraft);
                }}
                className="flex gap-2"
              >
                <label htmlFor={`qa-input-${product.productId}`} className="sr-only">
                  Ask a question about {product.productName}
                </label>
                <input
                  id={`qa-input-${product.productId}`}
                  data-testid={`qa-input-${product.productId}`}
                  type="text"
                  value={questionDraft}
                  onChange={(e) => setQuestionDraft(e.target.value)}
                  placeholder="Ask about suicide period, surrender, claim ratio, or exclusions..."
                  className="h-9 flex-1 rounded-xl border border-border-interactive bg-card px-3 text-xs text-foreground placeholder:text-muted-foreground"
                />
                <Button
                  type="submit"
                  size="sm"
                  data-testid={`qa-submit-${product.productId}`}
                  disabled={qaBusy || questionDraft.trim().length < 4}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask</span>
                </Button>
              </form>

              {qaTurns.length > 0 ? (
                <div className="space-y-2.5 pt-1">
                  {qaTurns.map((turn) => (
                    <div
                      key={turn.turnId}
                      data-testid={`qa-turn-${turn.productId}`}
                      className="rounded-xl border border-border bg-card p-3 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-foreground">Q: {turn.question}</strong>
                        <StatusBadge
                          tone={
                            turn.status === "unknown_requires_review" ? "warning" : "success"
                          }
                        >
                          {turn.status === "unknown_requires_review"
                            ? "Unknown / Requires Review"
                            : "Evidence-Cited (Local Preview)"}
                        </StatusBadge>
                      </div>
                      <p className="leading-relaxed text-muted-foreground">{turn.answer}</p>
                      <p className="text-[10.5px] text-muted-foreground/90">
                        Source: {turn.citations[0]?.documentTitle} · {turn.citations[0]?.sectionRef}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </article>
  );
}
