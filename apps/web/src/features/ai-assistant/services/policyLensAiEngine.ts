import type { PolicyLensDocumentAnalysis } from "@navisure/shared-types";
import type {
  AssistantActionChip,
  AssistantConversationMessage,
  AssistantEvidenceQuote,
} from "../model/aiAssistantTypes";

export interface PolicyLensAiTurnParams {
  question: string;
  inputMode: "text" | "voice";
  activeDocument: PolicyLensDocumentAnalysis;
  secondaryDocument?: PolicyLensDocumentAnalysis | null;
}

function buildQuote(
  doc: PolicyLensDocumentAnalysis,
  sectionIndex: number,
): AssistantEvidenceQuote {
  const sec = doc.sections[sectionIndex]!;
  return {
    sectionName: sec.sectionName,
    quote: sec.verbatimWording,
    pageNumber: sec.citation.pageNumber,
    sectionRef: sec.citation.sectionRef,
    sectionIndex,
  };
}

/**
 * Isolated multi-turn simulator for **NaviSuRe PolicyLens AI — Your Policy Understanding Assistant**.
 * Strictly scoped to uploaded/sample PolicyLens documents. Never borrows catalogue product guesses,
 * strictly separates Verbatim Evidence vs. AI Explanation vs. Conflicts vs. Missing Disclosures,
 * and explicitly returns `Unknown / Requires Review` when the document omits a clause.
 */
export function generatePolicyLensAiReply(
  params: PolicyLensAiTurnParams,
): AssistantConversationMessage {
  const { activeDocument: doc, secondaryDocument } = params;
  const qLower = params.question.trim().toLowerCase();
  const now = new Date().toISOString();
  const messageId = `pl-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const actions: AssistantActionChip[] = [];

  const jumpChipFor = (sectionIndex: number): AssistantActionChip => {
    const sec = doc.sections[sectionIndex]!;
    return {
      actionId: `act-jump-${doc.analysisId}-${sectionIndex}`,
      label: `Jump to ${sec.sectionName} (Page ${sec.citation.pageNumber ?? "?"})`,
      type: "jump_to_clause",
      analysisId: doc.analysisId,
      sectionIndex,
      pageNumber: sec.citation.pageNumber,
    };
  };

  // 1. Compare active document with another uploaded/sample document
  if (qLower.includes("compare") || qLower.includes("other policy") || qLower.includes("difference")) {
    const other = secondaryDocument;
    if (!other) {
      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: params.inputMode,
        dataOrigin: "simulated_local_preview",
        content:
          "[Local Preview Simulation] Open PolicyLens Compare (/policy-lens/compare) or select a second document to diff benefits, portability conditions, waiting periods, and missing disclosures cleanly.",
      };
    }

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] Comparing ${doc.fileName} against ${other.fileName}: ${doc.conflictsDetected[0] ?? "See extracted conditions."} Meanwhile, ${other.fileName} flags ${other.conflictsDetected[0] ?? `${other.sections.length} extracted clause section(s)`}. Missing disclosures remain explicitly unverified on both sides.`,
      evidence: {
        verdictLabel: "Supported",
        verbatimQuotes: doc.sections[0] ? [buildQuote(doc, 0)] : [],
        aiExplanationNote:
          "Side-by-side comparison preserves extracted quotes and never merges missing clauses.",
        observationsOrConflicts: [
          ...doc.conflictsDetected,
          ...other.conflictsDetected.map((c) => `${other.fileName}: ${c}`),
        ],
        missingOrUnsupported: [
          ...doc.missingInformation,
          ...other.missingInformation.map((m) => `${other.fileName}: ${m}`),
        ],
      },
      actions: doc.sections[0] ? [jumpChipFor(0)] : [],
    };
  }

  // 2. Employer leave / portability / Clause 4.3 questions
  if (
    qLower.includes("leave my employer") ||
    qLower.includes("resign") ||
    qLower.includes("portab") ||
    qLower.includes("clause 4.3") ||
    qLower.includes("group")
  ) {
    const idx = doc.sections.findIndex(
      (s) =>
        s.verbatimWording.toLowerCase().includes("active employment") ||
        s.citation.sectionRef?.toLowerCase().includes("4.3") ||
        s.category === "conditions",
    );

    if (idx === -1) {
      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: params.inputMode,
        dataOrigin: "simulated_local_preview",
        content: `[Local Preview Simulation] **Unknown / Requires Review** — ${doc.fileName} does not contain an extracted clause documenting employer exit termination or post-resignation portability.`,
        evidence: {
          verdictLabel: "Unknown / Requires Review",
          verbatimQuotes: [],
          aiExplanationNote:
            "No portability or employer exit wording appears in extracted sections of this document.",
          observationsOrConflicts: doc.conflictsDetected,
          missingOrUnsupported: [
            ...doc.missingInformation,
            "Portability or employment-exit clause missing from extracted text.",
          ],
        },
      };
    }

    actions.push(jumpChipFor(idx));
    const sec = doc.sections[idx]!;
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] According to ${sec.sectionName} (${sec.citation.sectionRef ?? "Clause"}), your coverage does NOT automatically port individually if you leave the Sponsoring Employer unless a separate conversion endorsement exists.`,
      evidence: {
        verdictLabel: "Contradicted",
        verbatimQuotes: [buildQuote(doc, idx)],
        aiExplanationNote: sec.plainLanguageSummary,
        observationsOrConflicts: doc.conflictsDetected,
        missingOrUnsupported: doc.missingInformation,
      },
      actions,
    };
  }

  // 3. Missing info or conflicts questions
  if (
    qLower.includes("missing") ||
    qLower.includes("conflict") ||
    qLower.includes("unverified") ||
    qLower.includes("gap")
  ) {
    if (doc.sections[0]) actions.push(jumpChipFor(0));
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] In ${doc.fileName}, ${doc.conflictsDetected.length} conflict/caveat item(s) and ${doc.missingInformation.length} missing disclosure item(s) are explicitly flagged below for human review rather than assumed.`,
      evidence: {
        verdictLabel: "Unknown / Requires Review",
        verbatimQuotes: doc.sections[0] ? [buildQuote(doc, 0)] : [],
        aiExplanationNote:
          "Any gap flagged under Missing / Unsupported requires checking the full insurer policy schedule or consulting a human reviewer.",
        observationsOrConflicts: doc.conflictsDetected,
        missingOrUnsupported: doc.missingInformation,
      },
      actions,
    };
  }

  // 4. Exclusions / waiting period / suicide / surrender / revival
  if (
    qLower.includes("exclusion") ||
    qLower.includes("waiting") ||
    qLower.includes("suicide") ||
    qLower.includes("surrender") ||
    qLower.includes("refund")
  ) {
    const matchedIndices = doc.sections
      .map((s, idx) => ({ s, idx }))
      .filter(
        ({ s }) =>
          s.category === "exclusions" ||
          s.category === "waiting_period" ||
          s.verbatimWording.toLowerCase().includes("surrender") ||
          s.verbatimWording.toLowerCase().includes("suicide") ||
          s.verbatimWording.toLowerCase().includes("excluding"),
      )
      .map(({ idx }) => idx);

    if (matchedIndices.length === 0) {
      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: params.inputMode,
        dataOrigin: "simulated_local_preview",
        content: `[Local Preview Simulation] **Unknown / Requires Review** — Extracted wording in ${doc.fileName} does not contain explicit waiting period or surrender rules. Do not assume zero exclusions.`,
        evidence: {
          verdictLabel: "Unknown / Requires Review",
          verbatimQuotes: [],
          aiExplanationNote: "No waiting-period or surrender wording found in active excerpts.",
          observationsOrConflicts: doc.conflictsDetected,
          missingOrUnsupported: [
            ...doc.missingInformation,
            "Waiting-period / surrender wording not verified in current document excerpt.",
          ],
        },
      };
    }

    for (const idx of matchedIndices) {
      actions.push(jumpChipFor(idx));
    }

    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] Found ${matchedIndices.length} relevant clause section(s) in ${doc.fileName}. See exact Layer 1 verbatim quotes below separated cleanly from AI explanation.`,
      evidence: {
        verdictLabel: "Supported",
        verbatimQuotes: matchedIndices.map((idx) => buildQuote(doc, idx)),
        aiExplanationNote: matchedIndices
          .map((idx) => doc.sections[idx]!.plainLanguageSummary)
          .join(" "),
        observationsOrConflicts: doc.conflictsDetected,
        missingOrUnsupported: doc.missingInformation,
      },
      actions,
    };
  }

  // 5. Accidental death or off-script uncovered rider claim -> honest Unknown / Requires Review when absent
  if (
    qLower.includes("accidental") ||
    qLower.includes("critical illness") ||
    qLower.includes("overseas") ||
    qLower.includes("hospital")
  ) {
    const matchIdx = doc.sections.findIndex((s) =>
      s.verbatimWording.toLowerCase().includes("accidental"),
    );
    if (matchIdx === -1) {
      return {
        messageId,
        role: "assistant",
        createdAt: now,
        inputMode: params.inputMode,
        dataOrigin: "simulated_local_preview",
        content: `[Local Preview Simulation] **Unknown / Requires Review** — ${doc.fileName} contains no verbatim clause establishing that rider or benefit. Never assume rider coverage unless printed on your policy schedule.`,
        evidence: {
          verdictLabel: "Unknown / Requires Review",
          verbatimQuotes: [],
          aiExplanationNote:
            "Requested rider or hospitalization benefit is absent from the extracted text.",
          observationsOrConflicts: doc.conflictsDetected,
          missingOrUnsupported: [
            ...doc.missingInformation,
            "No rider schedule found for accidental/critical/overseas claim.",
          ],
        },
      };
    }
    actions.push(jumpChipFor(matchIdx));
    return {
      messageId,
      role: "assistant",
      createdAt: now,
      inputMode: params.inputMode,
      dataOrigin: "simulated_local_preview",
      content: `[Local Preview Simulation] Documented reference found under ${doc.sections[matchIdx]!.sectionName}.`,
      evidence: {
        verdictLabel: "Supported",
        verbatimQuotes: [buildQuote(doc, matchIdx)],
        aiExplanationNote: doc.sections[matchIdx]!.plainLanguageSummary,
        observationsOrConflicts: doc.conflictsDetected,
        missingOrUnsupported: doc.missingInformation,
      },
      actions,
    };
  }

  // 6. Default: "What does this policy cover?" / "Show exact wording"
  const benefitIdx = doc.sections.findIndex((s) => s.category === "benefits");
  const chosenIdx = benefitIdx >= 0 ? benefitIdx : 0;
  if (doc.sections[chosenIdx]) {
    actions.push(jumpChipFor(chosenIdx));
  }

  return {
    messageId,
    role: "assistant",
    createdAt: now,
    inputMode: params.inputMode,
    dataOrigin: "simulated_local_preview",
    content: `[Local Preview Simulation] Summarizing ${doc.fileName} (${doc.extractionStatus}): ${doc.sections[chosenIdx]?.plainLanguageSummary ?? "Inspect extracted wording."} Expand any Layer 1 verbatim block or jump straight to that document page below.`,
    evidence: {
      verdictLabel:
        doc.extractionStatus === "requires_review" ? "Unknown / Requires Review" : "Supported",
      verbatimQuotes: doc.sections.map((_, idx) => buildQuote(doc, idx)),
      aiExplanationNote: doc.sections.map((s) => s.plainLanguageSummary).join(" "),
      observationsOrConflicts: doc.conflictsDetected,
      missingOrUnsupported: doc.missingInformation,
    },
    actions,
  };
}
