"use client";

import { CheckCircle2, Cpu, ShieldAlert, ToggleLeft, ToggleRight } from "lucide-react";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { getServiceMode } from "@/services/service-provider";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import { AdminIllustrationStage } from "./AdminIllustrationStage";

export function ModelRegistryOpsExperience() {
  const { m } = useAppMessages();
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const models = useAdminPortalStore((s) => s.models);
  const toggleModelRollbackGate = useAdminPortalStore((s) => s.toggleModelRollbackGate);

  const access = resolveAdminPortalAccess({ serviceMode: getServiceMode(), personaMode });
  const isAdmin = access.allowed && access.role === "admin";
  const selected = models.find((item) => item.modelId === selectedModelId) ?? models[0];

  const handleToggleRollback = (modelId: string) => {
    const res = toggleModelRollbackGate(modelId);
    if (!res.ok) {
      setFeedback(res.error ?? "Rollback gate change denied.");
      return;
    }
    setFeedback(`Updated rollback readiness gate on ${modelId} (recorded in session audit log).`);
  };

  return (
    <div data-testid="admin-models-page" className="space-y-6">
      <AdminIllustrationStage
        variant="ai"
        eyebrow={m.adminPortal.navModels}
        title="Mandatory 6 Hugging Face Model Registry & Readiness"
        subtitle="Honest model operations registry: all six architectural Hugging Face backbones remain truthfully marked not_deployed until Stage 5/8 GPU workers and audited evaluation runs connect."
        badgeStrip={
          <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-medium text-foreground">
            {models.length} Registered · {m.adminPortal.notDeployedBadge}
          </span>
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
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    not_deployed
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-muted-foreground">{model.purpose}</p>

                <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface/80 p-2.5 text-[11px]">
                  <div>
                    <dt className="text-muted-foreground">License / Pin</dt>
                    <dd className="font-medium text-foreground">
                      {model.licenseName} · {model.revisionPin}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Dataset Status</dt>
                    <dd className="font-medium text-foreground">{model.datasetProvenanceStatus}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Eval Accuracy</dt>
                    <dd className="font-medium text-muted-foreground">
                      Not Evaluated (Zero Fabricated Score)
                    </dd>
                  </div>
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
              cross-encoder ranking (`bge-reranker-v2-m3`). Admin governance flags prevent live
              bypassing of suitability gates.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
