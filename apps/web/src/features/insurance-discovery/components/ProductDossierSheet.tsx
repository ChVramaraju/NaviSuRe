"use client";

import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import type {
  DeterministicEligibilityAuditRow,
  DiscoveryAccessMode,
  EnrichedInsuranceProduct,
} from "../model/insuranceDiscoveryTypes";
import {
  CATEGORY_EDITORIAL_MAP,
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
  sanitizeDiscoveryCopy,
} from "../utils/formatDiscoveryDisplay";

export interface ProductDossierSheetProps {
  product: EnrichedInsuranceProduct | null;
  mode: DiscoveryAccessMode;
  auditRow?: DeterministicEligibilityAuditRow;
  suitabilityConsentGranted: boolean;
  isShortlisted: boolean;
  shortlistCount: number;
  onToggleShortlist: (productId: string) => void;
  onClose: () => void;
}

/**
 * URL-synced Product Dossier drawer (`/products?plan=<id>`):
 * Presents documented rules, explicit Unknown / Not Verified attributes, key exclusions,
 * evidence provenance, and customer eligibility audit without losing catalog filters.
 */
export function ProductDossierSheet({
  product,
  mode,
  auditRow,
  suitabilityConsentGranted,
  isShortlisted,
  shortlistCount,
  onToggleShortlist,
  onClose,
}: ProductDossierSheetProps) {
  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const categoryMeta = CATEGORY_EDITORIAL_MAP[product.category];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-dossier-title"
      data-testid="product-dossier-sheet"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[#171213]/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto bg-background text-foreground shadow-2xl sm:max-w-2xl sm:border-l sm:border-border-interactive/60">
        {/* Sticky Sheet Header */}
        <div className="sticky top-0 z-20 flex items-start justify-between gap-3 border-b border-border bg-surface/95 px-5 py-4 backdrop-blur-sm sm:px-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="warning">
                {product.isSyntheticFixture ? "Synthetic Demo Product" : "Live Verified Product"}
              </StatusBadge>
              <StatusBadge tone="accent">{categoryMeta.shortLabel}</StatusBadge>
            </div>
            <h2
              id="product-dossier-title"
              className="font-display text-2xl font-medium tracking-tight text-foreground"
            >
              {product.productName}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
              <span>{product.insurerName}</span>
              {product.uin && (
                <span className="rounded border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground">
                  UIN: {product.uin}
                </span>
              )}
              {product.productType && (
                <span className="text-[11px] text-muted-foreground">· {product.productType}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product dossier"
            data-testid="close-product-dossier"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-interactive bg-card text-foreground transition-colors hover:bg-elevated"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 p-5 sm:p-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {product.overlay.suitabilityTagline}{" "}
            <strong className="font-medium text-foreground">
              {product.overlay.recommendedCustomerFitNote}
            </strong>
          </p>

          {/* Key Quantitative Envelope */}
          <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-4">
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Indicative Annual</dt>
              <dd className="mt-1 font-display text-lg font-medium text-foreground">
                {product.overlay.indicativeAnnualPremiumInr !== null ? (
                  <>
                    {formatDiscoveryInr(product.overlay.indicativeAnnualPremiumInr)}
                    <span className="font-sans text-[11px] text-muted-foreground">/yr</span>
                  </>
                ) : (
                  <span className="font-sans text-xs">Unavailable (Quote Required)</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Sum Assured Band</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {formatDiscoveryCompactInr(product.minSumAssuredInr)} –{" "}
                {formatDiscoveryCompactInr(product.maxSumAssuredInr)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Entry Age</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {product.minEntryAge}–{product.maxEntryAge} yrs
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">Policy Tenure</dt>
              <dd className="mt-1 text-sm font-semibold text-foreground">
                {product.minTenureYears}–{product.maxTenureYears} yrs
              </dd>
            </div>
          </dl>

          {/* Customer Eligibility Status (Authenticated + Consented ONLY - Decision D1/D2) */}
          {mode === "authenticated_customer" && suitabilityConsentGranted && auditRow ? (
            <section
              aria-label="Customer deterministic eligibility summary"
              className="rounded-2xl border border-border-interactive/70 bg-surface/90 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                  <span>Deterministic Eligibility &amp; Suitability Check</span>
                </span>
                <StatusBadge
                  tone={
                    auditRow.verdict === "eligible_and_suitable"
                      ? "success"
                      : auditRow.verdict === "filtered_out"
                        ? "warning"
                        : "neutral"
                  }
                >
                  {auditRow.verdict === "eligible_and_suitable"
                    ? "Eligible & Suitable (Pre-Underwriting)"
                    : auditRow.verdict === "filtered_out"
                      ? "Filtered Out"
                      : "Insufficient Information"}
                </StatusBadge>
              </div>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {auditRow.reasons.map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span aria-hidden="true">•</span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Explicit Verified vs Unknown Verification Grid */}
          <section
            aria-label="Verification status and insurer metrics"
            className="rounded-2xl border border-border bg-card p-4 space-y-3"
          >
            <h3 className="text-xs font-semibold tracking-wide text-foreground uppercase">
              Documented Policy Terms &amp; Verification Status
            </h3>
            <dl className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-border/70 bg-surface/80 p-3">
                <dt className="text-muted-foreground">UIN &amp; Max Maturity Age</dt>
                <dd className="mt-1 font-semibold text-foreground">
                  {product.uin ?? "Pending UIN"} ·{" "}
                  {product.maxMaturityAge ? `Maturity up to ${product.maxMaturityAge} yrs` : "Standard Maturity"}
                </dd>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/80 p-3">
                <dt className="text-muted-foreground">Payment Options &amp; Frequencies</dt>
                <dd className="mt-1 font-semibold text-foreground">
                  {(product.premiumPaymentOptions?.length
                    ? product.premiumPaymentOptions.join(" / ")
                    : product.premiumPaymentTermSummary) ?? "Refer brochure"}{" "}
                  {product.premiumPaymentFrequencies?.length
                    ? `(${product.premiumPaymentFrequencies.join(", ")})`
                    : ""}
                </dd>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/80 p-3">
                <dt className="text-muted-foreground">Claim Settlement Ratio</dt>
                <dd className="mt-1 font-semibold text-foreground">
                  {product.overlay.claimSettlementRatioPercent !== null
                    ? `${product.overlay.claimSettlementRatioPercent.toFixed(1)}% (Synthetic Ref)`
                    : "Unknown / Not Verified"}
                </dd>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/80 p-3">
                <dt className="text-muted-foreground">Solvency Ratio</dt>
                <dd className="mt-1 font-semibold text-foreground">
                  {product.overlay.solvencyRatioNote ?? "Unknown / Not Verified"}
                </dd>
              </div>
              {product.deathBenefitSummary && (
                <div className="rounded-xl border border-border/70 bg-surface/80 p-3 sm:col-span-2">
                  <dt className="text-muted-foreground">Death &amp; Maturity Benefit Summary</dt>
                  <dd className="mt-1 leading-relaxed text-foreground">
                    {sanitizeDiscoveryCopy(product.deathBenefitSummary)}
                    {product.maturityBenefitSummary
                      ? ` · Maturity: ${sanitizeDiscoveryCopy(product.maturityBenefitSummary)}`
                      : ""}
                  </dd>
                </div>
              )}
              <div className="rounded-xl border border-border/70 bg-surface/80 p-3 sm:col-span-2">
                <dt className="text-muted-foreground">Grace Period, Revival &amp; Tax Information</dt>
                <dd className="mt-1 leading-relaxed text-foreground">
                  {product.gracePeriodSummary ?? product.overlay.waitingPeriodSummary}
                  {product.revivalConditions ? ` · Revival: ${product.revivalConditions}` : ""}
                  {product.taxInformation ? ` · Tax: ${product.taxInformation}` : ""}
                </dd>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/80 p-3 sm:col-span-2">
                <dt className="text-muted-foreground">Riders, Surrender &amp; Policy Loan Terms</dt>
                <dd className="mt-1 leading-relaxed text-foreground">
                  {product.overlay.riderOptionsSummary} —{" "}
                  {product.overlay.surrenderOrPaidUpNote ?? "Unknown / Not Verified"}
                  {product.loanProvisions ? ` · Policy Loan: ${product.loanProvisions}` : ""}
                </dd>
              </div>
              {(product.brochureUrl || product.policyWordingUrl || product.pidUrl) && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 bg-surface/80 p-3 sm:col-span-2">
                  <span className="text-muted-foreground font-medium">Official Insurer Documents:</span>
                  {product.brochureUrl && (
                    <a
                      href={product.brochureUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline dark:text-accent"
                    >
                      Official Brochure PDF
                    </a>
                  )}
                  {product.policyWordingUrl && (
                    <a
                      href={product.policyWordingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline dark:text-accent"
                    >
                      Policy Wording PDF
                    </a>
                  )}
                  {product.pidUrl && (
                    <a
                      href={product.pidUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline dark:text-accent"
                    >
                      Customer Info Sheet (CIS)
                    </a>
                  )}
                </div>
              )}
            </dl>
            {product.fieldEvidence && product.fieldEvidence.length > 0 && (
              <div className="space-y-1.5 border-t border-border/60 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
                  Verified Field-Level Brochure Citations ({product.fieldEvidence.filter((e) => e.extractedValueText).length} attributes)
                </p>
                <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {product.fieldEvidence
                    .filter((ev) => ev.extractedValueText)
                    .slice(0, 8)
                    .map((ev, idx) => (
                      <div key={`${ev.fieldKey}-${idx}`} className="rounded-lg border border-border/60 bg-surface/60 p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <code className="font-semibold text-foreground">{ev.fieldKey}</code>
                          <span className="text-muted-foreground">
                            {ev.documentName}
                            {ev.pageNumber ? ` · p.${ev.pageNumber}` : ""}
                          </span>
                        </div>
                        <p className="mt-0.5 text-foreground">{ev.extractedValueText}</p>
                        {ev.supportingText && (
                          <p className="mt-0.5 line-clamp-2 italic text-muted-foreground">
                            &ldquo;{ev.supportingText}&rdquo;
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </section>

          {/* Benefits & Key Exclusions Side-by-Side */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <h3 className="text-xs font-semibold text-foreground">Documented Benefits</h3>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {product.keyBenefits.map((benefit, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-success-text)]"
                      aria-hidden="true"
                    />
                    <span>{sanitizeDiscoveryCopy(benefit)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <ShieldAlert
                  className="h-3.5 w-3.5 text-[var(--nsr-warning-text)]"
                  aria-hidden="true"
                />
                <span>Exclusions &amp; Limitations</span>
              </h3>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {product.overlay.exclusionsToNote.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span aria-hidden="true">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Uncertainty & Underwriting Notice */}
          <div className="rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/50 p-4 text-xs space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--nsr-warning-text)]">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Important Underwriting &amp; Assumption Notice</span>
            </p>
            <ul className="space-y-1 text-foreground/90">
              {product.overlay.uncertaintyNotices.map((notice, idx) => (
                <li key={idx}>• {notice}</li>
              ))}
              {product.overlay.ruleAssumptions.map((assumption, idx) => (
                <li key={`a-${idx}`}>• {assumption}</li>
              ))}
            </ul>
          </div>

          {/* Evidence & Attribute Provenance */}
          <div className="rounded-2xl border border-border bg-surface p-4 text-[11px] text-muted-foreground space-y-2">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <FileText className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>Evidence Source &amp; 6-Tier Provenance Metadata</span>
            </p>
            <p>
              <strong>Insurer:</strong>{" "}
              {product.overlay.insurerMeta?.officialName ?? product.insurerName} ·{" "}
              <strong>Reporting Period:</strong>{" "}
              {product.overlay.insurerMeta?.reportingPeriod ?? "Unverified"} ·{" "}
              <strong>Verification:</strong>{" "}
              {product.overlay.verificationLevel ?? product.evidence.reviewStatus}
            </p>
            <p>
              <strong>Publisher:</strong> {product.evidence.publisher} ·{" "}
              <strong>Document:</strong> {product.evidence.documentTitle} (
              {product.evidence.sectionRef ?? "Section 1"})
            </p>
            <p>
              <strong>Effective:</strong>{" "}
              {product.overlay.metricProvenance?.eligibilityAndPremium.effectiveDate ?? "Unknown"} ·{" "}
              <strong>Last Verified:</strong>{" "}
              {product.overlay.metricProvenance?.eligibilityAndPremium.lastVerifiedDate ??
                "Pending"}{" "}
              · <strong>Version:</strong> {product.evidence.productVersion} ·{" "}
              <strong>Checksum:</strong>{" "}
              <code className="rounded bg-elevated px-1 py-0.5">{product.evidence.checksum}</code>
            </p>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2.5 border-t border-border bg-surface/95 px-5 py-3.5 backdrop-blur-sm sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={isShortlisted ? "secondary" : "primary"}
              data-testid={`dossier-shortlist-toggle-${product.productId}`}
              disabled={!isShortlisted && shortlistCount >= 4}
              onClick={() => onToggleShortlist(product.productId)}
            >
              {isShortlisted
                ? "Remove from Shortlist"
                : shortlistCount >= 4
                  ? "Shortlist Full (Max 4)"
                  : "+ Add to Shortlist"}
            </Button>

            <Link
              href="/recommendations"
              data-testid="dossier-ask-ai-link"
              onClick={() => {
                useAiAssistantStore
                  .getState()
                  .setPendingNavisurePrompt(
                    `Why might ${product.productName} suit or not suit my protection gap, and what trade-offs or missing metrics exist?`,
                  );
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-card px-3 py-2 text-xs font-semibold text-primary hover:bg-elevated dark:text-accent"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ask NaviSuRe AI</span>
            </Link>
          </div>

          <Link
            href="/compare"
            data-testid="dossier-open-compare"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
          >
            <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>Compare ({shortlistCount})</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
