"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, RotateCcw, Settings2, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { useAppMessages } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { getServiceMode } from "@/services/service-provider";
import { adminGlobalConfigUpdateSchema } from "../model/adminPortalSchemas";
import { resolveAdminPortalAccess } from "../services/adminPortalAdapter";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

type AdminGlobalConfigUpdateInput = z.infer<typeof adminGlobalConfigUpdateSchema>;

export function GlobalConfigExperience() {
  const { m } = useAppMessages();
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const personaMode = useAdminPortalStore((s) => s.personaMode);
  const liveSessionRole = useAdminPortalStore((s) => s.liveSessionRole);
  const liveActorId = useAdminPortalStore((s) => s.liveActorId);
  const liveActorName = useAdminPortalStore((s) => s.liveActorName);
  const platformConfig = useAdminPortalStore((s) => s.platformConfig);
  const updatePlatformConfig = useAdminPortalStore((s) => s.updatePlatformConfig);
  const resetAdminPortalState = useAdminPortalStore((s) => s.resetAdminPortalState);

  const access = resolveAdminPortalAccess({
    serviceMode: getServiceMode(),
    personaMode,
    liveSessionRole,
    liveActorId,
    liveActorName,
  });
  const isAdmin = access.allowed && access.role === "admin";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdminGlobalConfigUpdateInput>({
    resolver: zodResolver(adminGlobalConfigUpdateSchema),
    values: {
      maintenanceBannerEnabled: platformConfig.maintenanceBannerEnabled,
      maintenanceBannerMessage: platformConfig.maintenanceBannerMessage,
      weeklyNotificationCap: platformConfig.weeklyNotificationCap,
      reason: "",
    },
  });

  const onSubmit = (data: AdminGlobalConfigUpdateInput) => {
    const res = updatePlatformConfig(data);
    if (!res.ok) {
      setStatusBanner(res.error ?? "Configuration update blocked.");
      return;
    }
    setStatusBanner("Global platform governance configuration saved and logged to session audit.");
    reset({ ...data, reason: "" });
  };

  return (
    <div data-testid="admin-settings-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            {m.adminPortal.navSettings} · System Controls (ADM-22)
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Global Feature Flags, Safeguards & Environment Locks
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Control maintenance notices and notification cadence caps while preserving non-negotiable
            Voice, WhatsApp, and deterministic suitability safety locks.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              resetAdminPortalState();
              setStatusBanner("Reset Admin Portal Local Preview session fixtures.");
            }}
            data-testid="reset-admin-preview-btn"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:border-primary/45"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Local Preview Session
          </button>
        )}
      </header>

      {statusBanner && (
        <div
          role="status"
          className="rounded-xl border border-primary/35 bg-primary/10 px-4 py-2.5 text-xs font-medium text-foreground"
        >
          {statusBanner}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section
          aria-label="Permanent safety locks"
          className="space-y-3 rounded-2xl border border-rose-500/35 bg-card/94 p-5 shadow-xs lg:col-span-1"
        >
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold">Non-Bypassable Safety Locks</h2>
          </div>
          <ul className="space-y-2.5 text-xs">
            <li className="rounded-xl border border-border bg-surface/80 p-3">
              <div className="flex items-center justify-between font-semibold">
                <span>Deterministic Hard-Filter Bypass</span>
                <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Locked Off
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                ML ranking can never supersede deterministic suitability filters (`AGENTS.md`).
              </p>
            </li>
            <li className="rounded-xl border border-border bg-surface/80 p-3">
              <div className="flex items-center justify-between font-semibold">
                <span>Voice AI Calling Provisioning</span>
                <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-200">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {platformConfig.voiceCallingLocked ? "Locked" : "Open"}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Disabled pending carrier/consent/human-handoff verification.
              </p>
            </li>
            <li className="rounded-xl border border-border bg-surface/80 p-3">
              <div className="flex items-center justify-between font-semibold">
                <span>WhatsApp Business Alerts & OTP</span>
                <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-200">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {platformConfig.whatsappOtpAndAlertsLocked ? "Locked" : "Open"}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Disabled pending Meta template approval and Stage 9 outbox worker.
              </p>
            </li>
          </ul>
        </section>

        <section
          aria-label="Editable platform governance settings"
          className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs lg:col-span-2"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold">
                Editable Governance Controls ({platformConfig.serviceModeLabel})
              </h2>
            </div>
            {!isAdmin && (
              <span className="text-[11px] text-amber-800 dark:text-amber-200">
                Ops Read-Only — Admin Required to Save
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <label className="flex items-center gap-2.5 rounded-xl border border-border bg-surface/80 p-3 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                disabled={!isAdmin}
                {...register("maintenanceBannerEnabled")}
                className="h-4 w-4 rounded accent-[#713B4A]"
              />
              Enable Platform Maintenance Disclosure Banner across Workspaces
            </label>

            <div>
              <label htmlFor="cfg-banner-msg" className="block text-xs font-semibold">
                Maintenance Banner Message
              </label>
              <input
                id="cfg-banner-msg"
                disabled={!isAdmin}
                {...register("maintenanceBannerMessage")}
                placeholder="Optional maintenance window or advisory notice..."
                className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
              />
              {errors.maintenanceBannerMessage && (
                <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
                  {errors.maintenanceBannerMessage.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cfg-notif-cap" className="block text-xs font-semibold">
                Weekly Outbound Notification Cap per Customer (1–20)
              </label>
              <input
                id="cfg-notif-cap"
                type="number"
                disabled={!isAdmin}
                {...register("weeklyNotificationCap", { valueAsNumber: true })}
                className="mt-1 w-40 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
              />
              {errors.weeklyNotificationCap && (
                <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
                  {errors.weeklyNotificationCap.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cfg-reason" className="block text-xs font-semibold">
                Mandatory Audit Rationale (minimum 15 characters)
              </label>
              <textarea
                id="cfg-reason"
                rows={2}
                disabled={!isAdmin}
                {...register("reason")}
                placeholder="Explain why global config limits are being changed..."
                className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground"
              />
              {errors.reason && (
                <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
                  {errors.reason.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={!isAdmin}
              data-testid="save-global-config-btn"
              className={cn(
                "rounded-xl px-4 py-2 text-xs font-semibold transition",
                isAdmin
                  ? "bg-[#713B4A] text-[#FFFDFB] hover:bg-[#5E2F3D]"
                  : "cursor-not-allowed border border-border bg-surface text-muted-foreground opacity-65",
              )}
            >
              Save Platform Governance Config
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
