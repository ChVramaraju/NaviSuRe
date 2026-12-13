"use client";

import { Activity, Bot, PhoneOff, ServerCog } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminIllustrationStage } from "./AdminIllustrationStage";
import { SystemTopologyStatusMap } from "./AdminSystemDiagrams";

const LANGGRAPH_SPECIALISTS = [
  {
    node: "Supervisor Orchestrator",
    scope: "Routes customer & advisor intents cleanly without splitting into disconnected bots",
    previewStatus: "Mock Preview Guarded",
    liveDependency: "Stage 5 LangGraph Checkpointer",
  },
  {
    node: "Intake & Extraction Agent",
    scope: "Maps multilingual utterances to structured category drafts with explicit customer confirmation",
    previewStatus: "Mock Preview Guarded",
    liveDependency: "IndicBERT-v2 + Pydantic v2",
  },
  {
    node: "Financial Bridge Agent",
    scope: "Explains deterministic Python engine outputs without performing authoritative arithmetic",
    previewStatus: "Read-Only Explanation Only",
    liveDependency: "apps/api Deterministic Engine",
  },
  {
    node: "Recommendation Agent",
    scope: "Explains filtered eligible products strictly post deterministic hard filters",
    previewStatus: "Filter-First Enforced",
    liveDependency: "BGE-M3 + BGE-Reranker",
  },
  {
    node: "PolicyLens Grounding Agent",
    scope: "Distinguishes verbatim policy wording from AI summary; emits Unknown when unsupported",
    previewStatus: "Evidence-Provenance Guarded",
    liveDependency: "LayoutLMv3 + DeBERTa NLI",
  },
  {
    node: "Voice Safety Gate",
    scope: "Consent verification, disclosure readouts & mandatory escalation to human advisor",
    previewStatus: "Strictly Offline Locked",
    liveDependency: "Stage 9 Telephony Compliance",
  },
];

export function PlatformMonitoringExperience() {
  const { m } = useAppMessages();
  const services = useAdminPortalStore((s) => s.services);

  return (
    <div data-testid="admin-monitoring-page" className="space-y-6">
      <AdminIllustrationStage
        variant="ai"
        eyebrow={m.adminPortal.navMonitoring}
        title="Platform Service Health & LangGraph Dependency Monitor"
        subtitle="Honest operational readiness map for frontend, backend engine, PostgreSQL RLS, LangGraph orchestrators, ARQ ingestion workers, and voice/WhatsApp compliance gates."
        badgeStrip={
          <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-medium text-foreground">
            Local Preview · Zero Fake Green SLAs
          </span>
        }
      />

      <SystemTopologyStatusMap services={services} />

      <div className="grid gap-4 lg:grid-cols-3">
        <section
          aria-label="Voice AI and WhatsApp honest lock status"
          className="rounded-2xl border border-rose-500/35 bg-card/94 p-5 shadow-xs lg:col-span-1"
        >
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold">
              Voice AI & WhatsApp Compliance Lock
            </h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Voice AI calling and WhatsApp OTP/notifications remain strictly{" "}
            <strong className="text-foreground">Not Connected / Compliance Locked</strong> until
            provider credentials, recording/TRAI disclosures, and Stage 9 integration are verified.
          </p>
          <dl className="mt-4 space-y-2 rounded-xl border border-border bg-surface/80 p-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Voice Telephony</dt>
              <dd className="font-semibold text-rose-700 dark:text-rose-300">Not Operational</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">WhatsApp Business API</dt>
              <dd className="font-semibold text-amber-800 dark:text-amber-200">
                Verification Pending
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Outbox Dispatch Queue</dt>
              <dd className="font-semibold text-foreground">Session Held Only</dd>
            </div>
          </dl>
        </section>

        <section
          aria-label="Six-specialist LangGraph unified architecture topology"
          className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs lg:col-span-2"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold">
                Unified Supervisor + 6-Specialist Agent Readiness
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <ServerCog className="h-3.5 w-3.5" aria-hidden="true" />
              Stage 5 Backend Target
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Agent Node</th>
                  <th className="py-2 pr-3 font-medium">Boundary</th>
                  <th className="py-2 pr-3 font-medium">Preview State</th>
                  <th className="py-2 font-medium">Live Dependency</th>
                </tr>
              </thead>
              <tbody>
                {LANGGRAPH_SPECIALISTS.map((ag) => (
                  <tr key={ag.node} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 font-semibold text-foreground">{ag.node}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{ag.scope}</td>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-foreground">
                        <Activity className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                        {ag.previewStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-[11px] text-muted-foreground">{ag.liveDependency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
