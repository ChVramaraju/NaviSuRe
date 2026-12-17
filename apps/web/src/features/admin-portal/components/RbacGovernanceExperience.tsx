"use client";

import { KeyRound, Lock, ShieldCheck, UserCog } from "lucide-react";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { getServiceMode } from "@/services/service-provider";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";
import {
  AdminHighRiskConfirmModal,
  type AdminHighRiskModalRequest,
} from "./AdminHighRiskConfirmModal";

const PERMISSION_MATRIX = [
  { capability: "Read Scrubbed Dashboards & Queues", customer: false, advisor: false, ops: true, admin: true },
  { capability: "Triage Feedback, Disputed Slots & Re-Queue Jobs", customer: false, advisor: false, ops: true, admin: true },
  { capability: "Approve / Suspend Verified Advisors (`OPS-002`)", customer: false, advisor: false, ops: false, admin: true },
  { capability: "Publish / Archive Catalog Products & Rules", customer: false, advisor: false, ops: false, admin: true },
  { capability: "Modify RBAC Operators & Global Config (`ADM-21/22`)", customer: false, advisor: false, ops: false, admin: true },
];

export function RbacGovernanceExperience() {
  const { m } = useAppMessages();
  const [modalRequest, setModalRequest] = useState<AdminHighRiskModalRequest | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const operators = useAdminPortalStore((s) => s.operators);
  const updateOperatorRole = useAdminPortalStore((s) => s.updateOperatorRole);

  const access = resolveAdminPortalAccess({
    serviceMode: getServiceMode(),
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";

  const triggerRoleChange = (operatorId: string, displayName: string, nextRole: "admin" | "ops") => {
    setModalRequest({
      title: `Change Operator Role -> ${nextRole.toUpperCase()}`,
      targetLabel: `${displayName} (${operatorId})`,
      impactSummary:
        "Enforces ADR/ADM-Q1 canonical role boundary and blocks demoting the final remaining active admin (anti-self-lockout protection).",
      confirmButtonLabel: `Assign ${nextRole.toUpperCase()} Role`,
      onConfirm: (reason) => {
        const res = updateOperatorRole({ operatorId, nextRole, reason });
        if (res.ok) {
          setBanner(`Updated ${displayName} to ${nextRole} and logged security audit entry.`);
        }
        return res;
      },
    });
  };

  return (
    <div data-testid="admin-rbac-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            {m.adminPortal.navRbac} · Canonical Roles (ADM-Q1)
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Role-Based Access Control & Least-Privilege Matrix
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Enforces strict four-role isolation (`customer`, `advisor`, `ops`, `admin`) plus
            anti-self-lockout protection so the last active admin cannot be demoted.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-semibold text-foreground">
          <KeyRound className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          ADM-Q1 Canonical Roles Active
        </span>
      </header>

      {banner && (
        <div
          role="status"
          className="rounded-xl border border-emerald-600/35 bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          {banner}
        </div>
      )}

      <section
        aria-label="Canonical four-role permission matrix"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
      >
        <h2 className="mb-3 font-display text-base font-semibold">
          Cross-Portal Authorization Boundary Matrix
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Governance Capability</th>
                <th className="py-2 pr-3 font-medium">customer</th>
                <th className="py-2 pr-3 font-medium">advisor</th>
                <th className="py-2 pr-3 font-medium">ops</th>
                <th className="py-2 font-medium">admin</th>
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.capability} className="border-b border-border/60 last:border-0">
                  <td className="py-2.5 pr-3 font-medium text-foreground">{row.capability}</td>
                  <td className="py-2.5 pr-3 text-rose-700 dark:text-rose-300">
                    {row.customer ? "Allowed" : "403 Blocked"}
                  </td>
                  <td className="py-2.5 pr-3 text-rose-700 dark:text-rose-300">
                    {row.advisor ? "Allowed" : "403 Blocked"}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-foreground">
                    {row.ops ? "Allowed" : "Locked"}
                  </td>
                  <td className="py-2.5 font-semibold text-emerald-800 dark:text-emerald-200">
                    {row.admin ? "Full Access" : "Locked"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-label="Assigned governance operators"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCog className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold">
              Governance Operator Accounts ({operators.length})
            </h2>
          </div>
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 dark:text-amber-200">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Ops persona cannot modify RBAC assignments
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[580px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Operator</th>
                <th className="py-2 pr-3 font-medium">Email</th>
                <th className="py-2 pr-3 font-medium">Assigned Role</th>
                <th className="py-2 font-medium">Governance Action</th>
              </tr>
            </thead>
            <tbody>
              {operators.map((op) => {
                const targetRole = op.role === "admin" ? "ops" : "admin";
                return (
                  <tr
                    key={op.operatorId}
                    data-testid={`rbac-operator-${op.operatorId}`}
                    className="border-b border-border/60 last:border-0"
                  >
                    <td className="py-2.5 pr-3 font-semibold text-foreground">
                      {op.displayName}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-muted-foreground">
                      {op.email}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase",
                          op.role === "admin"
                            ? "bg-primary/15 text-primary dark:bg-accent/15 dark:text-accent"
                            : "bg-surface text-foreground",
                        )}
                      >
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {op.role}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => triggerRoleChange(op.operatorId, op.displayName, targetRole)}
                        data-testid={`rbac-toggle-${op.operatorId}`}
                        className={cn(
                          "rounded-lg px-3 py-1 text-[11px] font-semibold transition",
                          isAdmin
                            ? "border border-border bg-surface text-foreground hover:border-primary/45"
                            : "cursor-not-allowed border border-border bg-surface text-muted-foreground opacity-65",
                        )}
                      >
                        Switch to {targetRole.toUpperCase()}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <AdminHighRiskConfirmModal request={modalRequest} onClose={() => setModalRequest(null)} />
    </div>
  );
}
