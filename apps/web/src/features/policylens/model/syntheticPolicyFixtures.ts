import type { PolicyClaimVerification, PolicyLensDocumentAnalysis } from "@navisure/shared-types";
import { MOCK_POLICYLENS_ANALYSES } from "@/services/mock-data";
import type { PolicyComparisonMatrix, PolicyComparisonRow } from "./policyLensTypes";

const SYNTHETIC_TS = "2026-04-01T00:00:00.000Z";

/**
 * Isolated Stage INS-F4-A PolicyLens fixture registry:
 * Preserves MOCK_POLICYLENS_ANALYSES (`syn-policylens-001`) verbatim and appends
 * 2 rich synthetic fixtures (`syn-policylens-002` low-confidence / requires_review
 * employer group certificate, `syn-policylens-003` completed ROP brochure) for
 * 4-layer trust verification, claim checking, and two-document comparison.
 */
export const SYNTHETIC_POLICYLENS_ANALYSES: PolicyLensDocumentAnalysis[] = [
  ...(MOCK_POLICYLENS_ANALYSES.map((doc) => ({
    ...doc,
    sections: doc.sections.map((s) => ({ ...s, citation: { ...s.citation } })),
    conflictsDetected: [...doc.conflictsDetected],
    missingInformation: [...doc.missingInformation],
    claims: doc.claims.map((c) => ({ ...c, citation: c.citation ? { ...c.citation } : undefined })),
  })) as PolicyLensDocumentAnalysis[]),
  {
    analysisId: "syn-policylens-002",
    fileName: "synthetic-employer-group-certificate.pdf",
    extractionStatus: "requires_review",
    sections: [
      {
        sectionName: "Group Continuity & Exit Termination",
        category: "conditions",
        verbatimWording:
          "[Synthetic Wording] Insurance coverage under Master Policy #GRP-SYN-2026 terminates automatically on the last day of active employment with the Sponsoring Employer.",
        plainLanguageSummary:
          "Coverage expires when you leave this employer unless an explicit conversion option is issued by the insurer.",
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:2",
          documentTitle: "synthetic-employer-group-certificate.pdf",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-002",
          pageNumber: 2,
          sectionRef: "Clause 4.3",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.62,
          reviewStatus: "requires_human_review",
        },
      },
      {
        sectionName: "Schedule Benefit Cap",
        category: "benefits",
        verbatimWording:
          "[Synthetic Wording] Benefit multiples remain subject to annual employer renewal and Master Policy aggregate ceiling.",
        plainLanguageSummary: "Sum assured is tied to annual employer renewal rather than locked individually.",
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:2",
          documentTitle: "synthetic-employer-group-certificate.pdf",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-002",
          pageNumber: 4,
          sectionRef: "Schedule A",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.62,
          reviewStatus: "requires_human_review",
        },
      },
    ],
    conflictsDetected: [
      "Group cover terminates upon resignation and cannot be treated as guaranteed multi-decade family income replacement.",
      "Scanned table confidence is 0.62 — exact graded benefit schedule requires human verification.",
    ],
    missingInformation: [
      "Exact nominee details and post-resignation individual conversion right clause were not legible in uploaded scan.",
    ],
    claims: [
      {
        claimId: "syn-claim-002",
        claimText: "This employer group cover remains active for 25 years even if I change companies.",
        verdict: "contradicted",
        verbatimPolicyExcerpt:
          "Insurance coverage under Master Policy #GRP-SYN-2026 terminates automatically on the last day of active employment with the Sponsoring Employer.",
        aiExplanation:
          "Contradicted by Clause 4.3: coverage ends when active employment ends unless a documented conversion endorsement exists.",
        requiresHumanReview: false,
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:2",
          documentTitle: "synthetic-employer-group-certificate.pdf",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-002",
          pageNumber: 2,
          sectionRef: "Clause 4.3",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.62,
          reviewStatus: "requires_human_review",
        },
      },
    ],
    dataOrigin: "mock_adapter",
  },
  {
    analysisId: "syn-policylens-003",
    fileName: "synthetic-rop-hybrid-brochure.docx",
    extractionStatus: "completed",
    sections: [
      {
        sectionName: "Survival Return of Base Premiums",
        category: "benefits",
        verbatimWording:
          "[Synthetic Wording] On survival to the Maturity Date with all due premiums paid, 100% of Total Base Premiums Paid excluding applicable taxes, rider charges, and underwriting extra premiums shall be refunded.",
        plainLanguageSummary:
          "Refunds base premiums at maturity, excluding GST, optional riders, and extra medical loading.",
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:3",
          documentTitle: "synthetic-rop-hybrid-brochure.docx",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-003",
          pageNumber: 5,
          sectionRef: "Section 3.2 — Maturity Benefit",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.94,
          reviewStatus: "synthetic_fixture",
        },
      },
      {
        sectionName: "First-Year Suicide & Waiting Exclusion",
        category: "waiting_period",
        verbatimWording:
          "[Synthetic Wording] If death occurs due to suicide within 12 months from Date of Commencement of Risk or Revival, nominee receives at least 80% of total premiums paid rather than Sum Assured.",
        plainLanguageSummary: "Standard 12-month suicide clause applies from inception or policy revival.",
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:3",
          documentTitle: "synthetic-rop-hybrid-brochure.docx",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-003",
          pageNumber: 8,
          sectionRef: "Section 7.1 — Exclusions",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.94,
          reviewStatus: "synthetic_fixture",
        },
      },
      {
        sectionName: "Surrender Lock-In Rule",
        category: "exclusions",
        verbatimWording:
          "[Synthetic Wording] Policy acquires Surrender Value only after receipt of 2 full consecutive annual premiums; early exit forfeits a substantial share of paid premiums.",
        plainLanguageSummary: "No surrender refund is payable during the first two unpaid/partial years.",
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:3",
          documentTitle: "synthetic-rop-hybrid-brochure.docx",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-003",
          pageNumber: 9,
          sectionRef: "Section 8.4 — Surrender Terms",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.92,
          reviewStatus: "synthetic_fixture",
        },
      },
    ],
    conflictsDetected: [
      "Marketing shorthand '100% money back' excludes GST, rider premiums, and underwriting extra charges.",
    ],
    missingInformation: [
      "Exact Special Surrender Value (SSV) interest factor formula requires separate actuarial table reference.",
    ],
    claims: [
      {
        claimId: "syn-claim-003",
        claimText: "If I cancel after 18 months, I get 100% of every rupee I paid including GST.",
        verdict: "contradicted",
        verbatimPolicyExcerpt:
          "Policy acquires Surrender Value only after receipt of 2 full consecutive annual premiums... excluding applicable taxes, rider charges, and underwriting extra premiums.",
        aiExplanation:
          "Contradicted by Section 3.2 & Section 8.4: exit before 2 full policy years forfeits surrender eligibility, and maturity refunds exclude GST/riders.",
        requiresHumanReview: false,
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:3",
          documentTitle: "synthetic-rop-hybrid-brochure.docx",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_TS,
          checksum: "syn-doc-003",
          pageNumber: 9,
          sectionRef: "Section 8.4 — Surrender Terms",
          parserOrOcrVersion: "mock-f4a",
          extractionConfidence: 0.92,
          reviewStatus: "synthetic_fixture",
        },
      },
    ],
    dataOrigin: "mock_adapter",
  },
];

export function verifyMockClaimAgainstAnalysis(
  analysis: PolicyLensDocumentAnalysis,
  claimText: string,
): PolicyClaimVerification {
  const claimLower = claimText.toLowerCase();
  const claimId = `syn-claim-${Date.now()}`;

  for (const section of analysis.sections) {
    const wordingLower = section.verbatimWording.toLowerCase();
    if (
      (claimLower.includes("death") || claimLower.includes("nominee") || claimLower.includes("sum assured")) &&
      wordingLower.includes("sum assured on death")
    ) {
      return {
        claimId,
        claimText,
        verdict: "supported",
        verbatimPolicyExcerpt: section.verbatimWording,
        aiExplanation: `Supported by ${section.sectionName}: ${section.plainLanguageSummary}`,
        requiresHumanReview: false,
        citation: section.citation,
      };
    }

    if (
      (claimLower.includes("quit") || claimLower.includes("resign") || claimLower.includes("change compan")) &&
      wordingLower.includes("terminates automatically on the last day of active employment")
    ) {
      return {
        claimId,
        claimText,
        verdict: "contradicted",
        verbatimPolicyExcerpt: section.verbatimWording,
        aiExplanation: `Contradicted by ${section.sectionName}: employer group coverage stops when active employment ends.`,
        requiresHumanReview: false,
        citation: section.citation,
      };
    }

    if (
      (claimLower.includes("gst") || claimLower.includes("tax") || claimLower.includes("100%") || claimLower.includes("surrender")) &&
      (wordingLower.includes("excluding applicable taxes") || wordingLower.includes("2 full consecutive"))
    ) {
      return {
        claimId,
        claimText,
        verdict: "contradicted",
        verbatimPolicyExcerpt: section.verbatimWording,
        aiExplanation: `Contradicted by ${section.sectionName}: maturity refund excludes taxes/riders and surrender requires 2 full policy years.`,
        requiresHumanReview: false,
        citation: section.citation,
      };
    }
  }

  return {
    claimId,
    claimText,
    verdict: "unknown_requires_review",
    aiExplanation:
      "Unknown / Requires Human Review — the uploaded policy sections do not contain verbatim evidence verifying or refuting this claim. Escalate for human review.",
    requiresHumanReview: true,
    citation: analysis.sections[0]?.citation,
  };
}

export function buildPolicyComparisonMatrix(
  left: PolicyLensDocumentAnalysis,
  right: PolicyLensDocumentAnalysis,
): PolicyComparisonMatrix {
  const summarizeCategory = (
    doc: PolicyLensDocumentAnalysis,
    cats: PolicyLensDocumentAnalysis["sections"][number]["category"][],
  ): string => {
    const matched = doc.sections.filter((s) => cats.includes(s.category));
    if (matched.length === 0) return "Unknown / Not Extracted";
    return matched.map((s) => `${s.sectionName}: ${s.plainLanguageSummary}`).join(" | ");
  };

  const avgConf = (doc: PolicyLensDocumentAnalysis): string => {
    const scores = doc.sections
      .map((s) => s.citation.extractionConfidence)
      .filter((v): v is number => typeof v === "number");
    if (scores.length === 0) return "Unknown";
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    return `${Math.round(avg * 100)}% (${doc.extractionStatus})`;
  };

  const rows: PolicyComparisonRow[] = [
    {
      dimension: "benefit_clauses",
      label: "Benefit Clauses (Plain Summary)",
      leftValue: summarizeCategory(left, ["benefits"]),
      rightValue: summarizeCategory(right, ["benefits"]),
      leftLayer: left.sections.some((s) => s.category === "benefits")
        ? "ai_explanation"
        : "missing_or_unsupported",
      rightLayer: right.sections.some((s) => s.category === "benefits")
        ? "ai_explanation"
        : "missing_or_unsupported",
      hasMaterialDifference:
        summarizeCategory(left, ["benefits"]) !== summarizeCategory(right, ["benefits"]),
    },
    {
      dimension: "exclusions_and_waiting_periods",
      label: "Exclusions & Waiting Periods",
      leftValue: summarizeCategory(left, ["exclusions", "waiting_period"]),
      rightValue: summarizeCategory(right, ["exclusions", "waiting_period"]),
      leftLayer: left.sections.some((s) => s.category === "exclusions" || s.category === "waiting_period")
        ? "verbatim_evidence"
        : "missing_or_unsupported",
      rightLayer: right.sections.some((s) => s.category === "exclusions" || s.category === "waiting_period")
        ? "verbatim_evidence"
        : "missing_or_unsupported",
      hasMaterialDifference:
        summarizeCategory(left, ["exclusions", "waiting_period"]) !==
        summarizeCategory(right, ["exclusions", "waiting_period"]),
    },
    {
      dimension: "conditions_and_surrender",
      label: "Conditions & Portability",
      leftValue: summarizeCategory(left, ["conditions"]),
      rightValue: summarizeCategory(right, ["conditions"]),
      leftLayer: left.sections.some((s) => s.category === "conditions")
        ? "observation_or_conflict"
        : "missing_or_unsupported",
      rightLayer: right.sections.some((s) => s.category === "conditions")
        ? "observation_or_conflict"
        : "missing_or_unsupported",
      hasMaterialDifference:
        summarizeCategory(left, ["conditions"]) !== summarizeCategory(right, ["conditions"]),
    },
    {
      dimension: "conflicts_detected",
      label: "Conflicts / Caveats Detected",
      leftValue: left.conflictsDetected.length > 0 ? left.conflictsDetected.join("; ") : "None flagged",
      rightValue:
        right.conflictsDetected.length > 0 ? right.conflictsDetected.join("; ") : "None flagged",
      leftLayer: "observation_or_conflict",
      rightLayer: "observation_or_conflict",
      hasMaterialDifference:
        left.conflictsDetected.join(";") !== right.conflictsDetected.join(";"),
    },
    {
      dimension: "missing_information",
      label: "Missing / Unverified Disclosures",
      leftValue:
        left.missingInformation.length > 0 ? left.missingInformation.join("; ") : "None recorded",
      rightValue:
        right.missingInformation.length > 0 ? right.missingInformation.join("; ") : "None recorded",
      leftLayer: "missing_or_unsupported",
      rightLayer: "missing_or_unsupported",
      hasMaterialDifference:
        left.missingInformation.join(";") !== right.missingInformation.join(";"),
    },
    {
      dimension: "extraction_confidence",
      label: "OCR Confidence & Review Status",
      leftValue: avgConf(left),
      rightValue: avgConf(right),
      leftLayer: left.extractionStatus === "requires_review" ? "missing_or_unsupported" : "verbatim_evidence",
      rightLayer:
        right.extractionStatus === "requires_review" ? "missing_or_unsupported" : "verbatim_evidence",
      hasMaterialDifference: avgConf(left) !== avgConf(right),
    },
  ];

  return {
    leftAnalysisId: left.analysisId,
    rightAnalysisId: right.analysisId,
    leftFileName: left.fileName,
    rightFileName: right.fileName,
    rows,
    caveatBanner:
      "PolicyLens Comparison preserves exact missing/unverified clauses as 'Unknown / Not Extracted' rather than guessing equivalence.",
    dataOrigin: left.dataOrigin === "live_verified" && right.dataOrigin === "live_verified" ? "live_verified" : "mock_adapter",
  };
}
