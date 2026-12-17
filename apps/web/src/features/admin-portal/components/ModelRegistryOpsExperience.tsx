"use client";

import { AlertTriangle, CheckCircle2, Cpu, Gauge, Loader2, ShieldAlert, ToggleLeft, ToggleRight } from "lucide-react";
import type { ModelLifecycleStatus } from "@navisure/shared-types";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { getServiceMode } from "@/services/service-provider";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminIllustrationStage } from "./AdminIllustrationStage";

const MODEL_STATUS_META: Record<
  ModelLifecycleStatus,
  { label: string; className: string; kind: "ok" | "load" | "warn" | "bad" }
> = {
  registered: {
    label: "Registered",
    className: "bg-surface text-muted-foreground border border-border",
    kind: "warn",
  },
  configured: {
    label: "Configured",
    className: "bg-sky-500/15 text-sky-900 dark:text-sky-200",
    kind: "warn",
  },
  loading: {
    label: "Loading",
    className: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
    kind: "load",
  },
  ready: {
    label: "Ready",
    className: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200",
    kind: "ok",
  },
  healthy: {
    label: "Healthy",
    className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
    kind: "ok",
  },
  live: {
    label: "Healthy",
    className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
    kind: "ok",
  },
  degraded: {
    label: "Degraded",
    className: "bg-amber-500/20 text-amber-900 dark:text-amber-200",
    kind: "warn",
  },
  quota_exhausted: {
    label: "Quota exhausted",
    className: "bg-rose-500/15 text-rose-900 dark:text-rose-200",
    kind: "bad",
  },
  unavailable: {
    label: "Unavailable",
    className: "bg-rose-500/15 text-rose-900 dark:text-rose-200",
    kind: "bad",
  },
  not_deployed: {
    label: "Not deployed",
    className: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
    kind: "warn",
  },
  pretrained_evaluated: {
    label: "Pretrained Evaluated",
    className: "bg-sky-500/15 text-sky-900 dark:text-sky-200",
    kind: "warn",
  },
  fine_tuned_evaluated: {
    label: "Fine-Tuned Evaluated",
    className: "bg-sky-500/15 text-sky-900 dark:text-sky-200",
    kind: "warn",
  },
};

export function ModelRegistryOpsExperience() {
  const { m } = useAppMessages();
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const serviceMode = getServiceMode();
  const liveHydrated = useAdminPortalStore((s) => s.liveHydrated);
  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const models = useAdminPortalStore((s) => s.models);
  const toggleModelRollbackGate = useAdminPortalStore((s) => s.toggleModelRollbackGate);

  if (serviceMode === "live" && !liveHydrated) {
    return (
      <div data-testid="admin-models-page" className="space-y-6">
        <AdminIllustrationStage
          variant="ai"
          eyebrow={m.adminPortal.navModels}
          title="Mandatory 6 Hugging Face Model Registry & Readiness"
          subtitle="Synchronizing live ML worker endpoints, license compliance locks, and evaluation metrics…"
        />
        <div
          role="status"
          className="rounded-2xl border border-border/80 bg-card/90 p-6 text-xs text-muted-foreground"
        >
          Probing Hugging Face model worker health and benchmark reports…
        </div>
      </div>
    );
  }

  const access = resolveAdminPortalAccess({
    serviceMode,
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";
  const selected = models.find((item) => item.modelId === selectedModelId) ?? models[0];
  const healthyCount = models.filter(
    (item) => item.status === "healthy" || item.status === "ready" || item.status === "live",
  ).length;
  const quotaSnapshot = models.find((item) => item.zerogpuQuota)?.zerogpuQuota ?? null;

  const handleToggleRollback = (modelId: string) => {
    const res = toggleModelRollbackGate(modelId);
    if (!res.ok) {
      setFeedback(res.error ?? "Rollback gate change denied.");
      return;
    }
    setFeedback(`Updated rollback readiness gate on ${modelId}.`);
  };

  return (
    <div data-testid="admin-models-page" className="space-y-6">
      <AdminIllustrationStage
        variant="ai"
        eyebrow={m.adminPortal.navModels}
        title="Mandatory 6 Hugging Face Model Registry & Readiness"
        subtitle={
          healthyCount > 0
            ? "Private Hugging Face Gradio + ZeroGPU ML worker (CPU for MiniLM & IndicBERT, ZeroGPU for BGE/BART/Flan-T5/LayoutLM-QA; cc-by-nc-sa-4.0 layoutlmv3-base blocked)."
            : "Honest model operations registry: tracks exact lifecycle state across Registered, Configured, Loading, Ready, Healthy, Degraded, Quota exhausted, Unavailable, and Not deployed."
        }
        badgeStrip={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-medium text-foreground">
              {models.length} Registered ·{" "}
              {healthyCount > 0
                ? `${healthyCount}/${models.length} Active`
                : m.adminPortal.notDeployedBadge}
            </span>
            {quotaSnapshot && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium",
                  quotaSnapshot.exhausted
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                    : "border-border bg-surface text-foreground",
                )}
              >
                <Gauge className="h-3 w-3" aria-hidden="true" />
                ZeroGPU Quota: {quotaSnapshot.remainingSeconds.toFixed(0)}s /{" "}
                {quotaSnapshot.dailyLimitSeconds.toFixed(0)}s free
              </span>
            )}
          </div>
        }
      />

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-primary/35 bg-primary/10 px-4 py-2.5 text-xs font-medium text-foreground"
        >
          {feedback}
        </div>
      )}

      <section
        aria-label="Six mandatory Hugging Face models constellation"
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
      >
        {models.map((model) => {
          const active = model.modelId === selected?.modelId;
          const badge = MODEL_STATUS_META[model.status] ?? MODEL_STATUS_META.not_deployed;
          return (
            <article
              key={model.modelId}
              data-testid={`model-card-${model.modelId}`}
              className={cn(
                "flex flex-col justify-between gap-3 rounded-2xl border bg-card/94 p-4 shadow-xs transition",
                active
                  ? "border-primary/60 ring-1 ring-primary/25 dark:border-accent/60"
                  : "border-border/80",
              )}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-semibold text-primary dark:text-accent">
                      {model.modelId}
                    </p>
                    <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
                      {model.shortName}
                    </h2>
                  </div>
                  <span
                    data-testid={`model-status-${model.modelId}`}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      badge.className,
                    )}
                  >
                    {badge.kind === "ok" ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : badge.kind === "load" ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : badge.kind === "bad" ? (
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    )}
                    {badge.label}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">{model.purpose}</p>

                <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface/80 p-2.5 text-[11px]">
                  <div>
                    <dt className="text-muted-foreground">License / Pin</dt>
                    <dd className="font-medium text-foreground">
                      {model.licenseName} · {model.revisionPin.slice(0, 12)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Runtime / Tier</dt>
                    <dd className="font-medium text-foreground">
                      {model.computeTier === "zero_gpu" ? "ZeroGPU (300s/d)" : "CPU (0s GPU)"} ·{" "}
                      {model.checkpointProvenance === "fine_tuned_synthetic_domain"
                        ? "FT (Synthetic)"
                        : "Pretrained"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Dataset Status</dt>
                    <dd className="font-medium text-foreground">{model.datasetProvenanceStatus}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Latency / Probe</dt>
                    <dd className="font-medium text-foreground">
                      {model.lastLatencyMs != null ? `${model.lastLatencyMs.toFixed(0)} ms` : "Awaiting run"}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-muted-foreground">Eval Summary</dt>
                    <dd className="font-medium text-foreground">
                      {model.evalSummary || "Not Evaluated (Zero Fabricated Score)"}
                    </dd>
                  </div>
                  {model.lastError && (
                    <div className="col-span-2">
                      <dt className="text-muted-foreground">Runtime Notice</dt>
                      <dd className="font-medium text-rose-800 dark:text-rose-200">
                        {model.lastError}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted-foreground">Rollback Gate</dt>
                    <dd className="font-semibold text-foreground">
                      {model.rollbackGateReady ? "Armed" : "Off"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedModelId(model.modelId)}
                  className="rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/45"
                >
                  Inspect 9-Locale Matrix
                </button>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => handleToggleRollback(model.modelId)}
                  data-testid={`toggle-rollback-${model.modelId}`}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                    isAdmin
                      ? "bg-[#713B4A] text-[#FFFDFB] hover:bg-[#5E2F3D]"
                      : "cursor-not-allowed border border-border bg-surface text-muted-foreground opacity-65",
                  )}
                >
                  {model.rollbackGateReady ? (
                    <ToggleRight className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ToggleLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Rollback Gate
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {selected && (
        <section
          aria-label="Selected model multilingual evaluation slice readiness"
          className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold">
                {selected.shortName} — 9-Locale Readiness & Safety Boundaries
              </h2>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {selected.fineTuningPriority}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {Object.entries(selected.evalSliceReadiness).map(([loc, state]) => (
              <div
                key={loc}
                className="rounded-xl border border-border bg-surface/80 p-2.5 text-center text-xs"
              >
                <p className="font-mono font-semibold uppercase text-foreground">{loc}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {state === "synthetic_smoke" ? "Synthetic Smoke" : "Not Evaluated"}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-surface/75 p-3 text-xs text-muted-foreground">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
              aria-hidden="true"
            />
            <p>
              Deterministic eligibility hard filters ALWAYS execute before any future ML
              cross-encoder ranking (`BAAI/bge-reranker-base`). Admin governance flags prevent live
              bypassing of suitability gates.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
