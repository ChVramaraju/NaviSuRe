"use client";

import { GitBranch, Lock } from "lucide-react";
import { useState } from "react";
import { getServiceMode } from "@/services/service-provider";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import {
  AdminHighRiskConfirmModal,
  type AdminHighRiskModalRequest,
} from "./AdminHighRiskConfirmModal";
import { DeterministicEligibilityTreeDiagram } from "./AdminSystemDiagrams";

export function EligibilityRulesExperience() {
  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const rules = useAdminPortalStore((s) => s.rules);
  const updateEligibilityRule = useAdminPortalStore((s) => s.updateEligibilityRule);

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(65);
  const [minIncome, setMinIncome] = useState(25000);
  const [modalRequest, setModalRequest] = useState<AdminHighRiskModalRequest | null>(null);

  const access = resolveAdminPortalAccess({
    serviceMode: getServiceMode(),
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";

  return (
    <div data-testid="admin-rules-page" className="space-y-6">
      <header className="rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          OPS-002 / PROD-004 · Deterministic Suitability Authority
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Eligibility & Suitability Hard-Filter Rules
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Auditable deterministic constraints execute strictly BEFORE ML reranking. Neither Admin
          nor AI/ML models can bypass eligibility gates for ineligible customers.
        </p>
      </header>

      <DeterministicEligibilityTreeDiagram rules={rules} />

      <div className="space-y-3">
        {rules.map((rule) => (
          <article
            key={rule.ruleId}
            data-testid={`admin-rule-card-${rule.ruleId}`}
            className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <GitBranch className="h-4 w-4 text-primary dark:text-accent" />
                  <span>{rule.name}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Field: <code>{rule.fieldKey}</code> · Version: <code>{rule.version}</code>
                </p>
                <p className="mt-1 text-xs font-medium text-foreground">{rule.thresholdSummary}</p>
              </div>

              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => {
                  setEditingRuleId(rule.ruleId);
                  setMinAge(rule.minEntryAge);
                  setMaxAge(rule.maxEntryAge);
                  setMinIncome(rule.minMonthlyIncomeInr);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!isAdmin && <Lock className="h-3 w-3" aria-hidden="true" />}
                <span>Edit Rule Bounds</span>
              </button>
            </div>

            {editingRuleId === rule.ruleId && isAdmin && (
              <div className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold">Min Entry Age</span>
                  <input
                    type="number"
                    value={minAge}
                    onChange={(e) => setMinAge(Number(e.target.value))}
                    className="w-full rounded-lg border border-border-interactive bg-card px-2.5 py-1.5"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold">Max Entry Age</span>
                  <input
                    type="number"
                    value={maxAge}
                    onChange={(e) => setMaxAge(Number(e.target.value))}
                    className="w-full rounded-lg border border-border-interactive bg-card px-2.5 py-1.5"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold">Min Monthly Income (INR)</span>
                  <input
                    type="number"
                    value={minIncome}
                    onChange={(e) => setMinIncome(Number(e.target.value))}
                    className="w-full rounded-lg border border-border-interactive bg-card px-2.5 py-1.5"
                  />
                </label>

                <div className="flex gap-2 sm:col-span-3">
                  <button
                    type="button"
                    onClick={() =>
                      setModalRequest({
                        title: "Update Deterministic Suitability Rule",
                        targetLabel: `${rule.name} (${rule.ruleId})`,
                        impactSummary:
                          "Updates deterministic pre-ML hard-filter thresholds cleanly and records an audit event.",
                        confirmButtonLabel: "Save Deterministic Rule",
                        onConfirm: (reason) => {
                          const res = updateEligibilityRule({
                            ruleId: rule.ruleId,
                            minEntryAge: minAge,
                            maxEntryAge: maxAge,
                            minMonthlyIncomeInr: minIncome,
                            active: true,
                            reason,
                          });
                          if (res.ok) setEditingRuleId(null);
                          return res;
                        },
                      })
                    }
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                  >
                    Review & Save Rule Change
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingRuleId(null)}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </div>

      <AdminHighRiskConfirmModal request={modalRequest} onClose={() => setModalRequest(null)} />
    </div>
  );
}
