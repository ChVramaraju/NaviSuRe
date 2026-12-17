"use client";

import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  FileSearch,
  ScrollText,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { getServiceMode } from "@/services/service-provider";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminIllustrationStage } from "./AdminIllustrationStage";
import {
  AdvisorVerificationPipelineDiagram,
  SystemTopologyStatusMap,
} from "./AdminSystemDiagrams";

export function AdminCommandCentreExperience() {
  const { m } = useAppMessages();
  const serviceMode = getServiceMode();
  const liveHydrated = useAdminPortalStore((s) => s.liveHydrated);
  const advisors = useAdminPortalStore((s) => s.advisors);
  const customers = useAdminPortalStore((s) => s.customers);
  const products = useAdminPortalStore((s) => s.products);
  const models = useAdminPortalStore((s) => s.models);
  const ingestionJobs = useAdminPortalStore((s) => s.ingestionJobs);
  const recommendationAudits = useAdminPortalStore((s) => s.recommendationAudits);
  const services = useAdminPortalStore((s) => s.services);
  const auditLogs = useAdminPortalStore((s) => s.auditLogs);

  if (serviceMode === "live" && !liveHydrated) {
    return (
      <div data-testid="admin-command-centre-page" className="space-y-6">
        <AdminIllustrationStage
          variant="command"
          eyebrow={m.adminPortal.heroEyebrow}
          title={m.adminPortal.heroTitle}
          subtitle={m.adminPortal.heroSubtitle}
        />
        <div
          role="status"
          className="rounded-2xl border border-border/80 bg-card/90 p-6 text-xs text-muted-foreground"
        >
          Synchronizing live governance telemetry, ML runtime probes, and audit logs from FastAPI…
        </div>
      </div>
    );
  }

  const pendingAdvisors = advisors.filter((a) => a.verificationStage === "pending_admin_review");
  const openChallenges = recommendationAudits.filter((r) => r.disposition === "open_challenge");
  const failedOrReviewJobs = ingestionJobs.filter(
    (j) => j.pipelineStage === "failed" || j.pipelineStage === "requires_review",
  );

  const liveModelsCount = models.filter((mod) =>
    mod.status === "healthy" || mod.status === "ready" || mod.status === "live",
  ).length;
  const kpis = [
    {
      label: "Pending Advisor Verifications",
      value: pendingAdvisors.length,
      href: "/admin/advisors",
      Icon: UserCheck,
      hint: `${advisors.filter((a) => a.verificationStage === "verified").length} verified / ${advisors.length} total`,
    },
    {
      label: "Scrubbed Customer Profiles",
      value: customers.length,
      href: "/admin/customers",
      Icon: Users,
      hint: `${customers.filter((c) => c.dataOrigin !== "synthetic_demo").length} live · PII-minimized views`,
    },
    {
      label: "Ingestion / Challenged Runs",
      value: failedOrReviewJobs.length + openChallenges.length,
      href: "/admin/ingestion",
      Icon: FileSearch,
      hint: `${failedOrReviewJobs.length} docs · ${openChallenges.length} challenge`,
    },
    {
      label:
        liveModelsCount > 0
          ? `HF Registry (${liveModelsCount} Live)`
          : "HF Registry Targets (`not_deployed`)",
      value: models.length,
      href: "/admin/models",
      Icon: Cpu,
      hint:
        liveModelsCount > 0
          ? `${liveModelsCount} commercial live · ${models.length - liveModelsCount} NC-blocked`
          : "Honest Stage 5 ML readiness",
    },
  ];

  return (
    <div data-testid="admin-command-centre-page" className="space-y-6">
      <AdminIllustrationStage
        variant="command"
        eyebrow={m.adminPortal.heroEyebrow}
        title={m.adminPortal.heroTitle}
        subtitle={m.adminPortal.heroSubtitle}
        badgeStrip={
          <>
            <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {products.length} Managed Catalog Plans
            </span>
            <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {auditLogs.length} Session Audit Events
            </span>
          </>
        }
        actions={
          <>
            <Link
              href="/admin/advisors"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <span>Review Advisor Queue ({pendingAdvisors.length})</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/models"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-surface px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-card"
            >
              <span>Inspect 6-Model Registry</span>
            </Link>
            <Link
              href="/admin/audit"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2.5 text-xs font-medium text-foreground hover:bg-card"
            >
              <ScrollText className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>Audit Ledger</span>
            </Link>
          </>
        }
      />

      {/* Operational KPI Grid */}
      <section aria-label="Admin command centre summary metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(({ label, value, href, Icon, hint }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px] transition-all hover:border-border-interactive hover:shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{label}</p>
              <Icon className="h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-semibold text-foreground">{value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground group-hover:text-foreground">
              {hint}
            </p>
          </Link>
        ))}
      </section>

      {/* Layer 3 Visual Storytelling Diagrams */}
      <AdvisorVerificationPipelineDiagram advisors={advisors} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Pending Triage Queue */}
        <section className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px] lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-foreground">
              Immediate Governance Action Queue
            </h2>
            <Link
              href="/admin/advisors"
              className="text-xs font-semibold text-primary hover:underline dark:text-accent"
            >
              Open Verification →
            </Link>
          </div>
          {pendingAdvisors.length === 0 ? (
            <p className="text-xs text-muted-foreground">No pending advisor registrations queued.</p>
          ) : (
            <ul className="space-y-2.5">
              {pendingAdvisors.map((adv) => (
                <li
                  key={adv.advisorId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/8 p-3.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-foreground">{adv.fullName}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {adv.cityRegion} · Ref: <code>{adv.credentialReference}</code>
                    </p>
                  </div>
                  <Link
                    href="/admin/advisors"
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Review Dossier
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Audit Trail Preview */}
        <section className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs backdrop-blur-[2px] lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-foreground">
              Recent Governance Audit Trail
            </h2>
            <Link
              href="/admin/audit"
              className="text-xs font-semibold text-primary hover:underline dark:text-accent"
            >
              Full Explorer →
            </Link>
          </div>
          <ul className="space-y-2">
            {auditLogs.slice(0, 4).map((entry) => (
              <li
                key={entry.auditId}
                className="rounded-xl border border-border bg-surface/80 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{entry.actionLabel}</span>
                  <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold uppercase text-primary dark:text-accent">
                    {entry.actorRole}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{entry.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <SystemTopologyStatusMap services={services} />

      <div className="flex items-start gap-2 rounded-2xl border border-border/80 bg-surface/75 p-4 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
        <span>
          <strong className="text-foreground">Deterministic &amp; Honesty Boundary:</strong>{" "}
          {services.some((s) => s.readinessState === "verified_live")
            ? "Live FastAPI, Deterministic Engine, Supabase RLS, Olostep Ingestion, LangGraph Supervisor & licensed HF inference models are probed dynamically. PSTN Telephony, WhatsApp WABA & LayoutLMv3 remain Compliance Locked."
            : "Live integrations remain explicitly labelled offline/pending until verified."}
        </span>
      </div>
    </div>
  );
}
