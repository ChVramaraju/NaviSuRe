"use client";

import { BellRing, Clock3, Lock, Mail, MessageSquareOff, Smartphone } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function CommunicationsOpsExperience() {
  const { m } = useAppMessages();
  const outboxQueue = useAdminPortalStore((s) => s.outboxQueue);
  const platformConfig = useAdminPortalStore((s) => s.platformConfig);

  const channels = [
    {
      name: "In-App Notifications",
      icon: BellRing,
      state: "Local Preview Active",
      note: "Delivered inside Customer and Advisor Portal session trays.",
      locked: false,
    },
    {
      name: "Transactional Email",
      icon: Mail,
      state: "Stage 9 ARQ Pending",
      note: "Enqueued in transactional outbox; SMTP/Resend transport offline in preview.",
      locked: true,
    },
    {
      name: "SMS Fallback",
      icon: Smartphone,
      state: "Stage 9 DLT Pending",
      note: "Awaiting DLT header/template verification for Indian mobile routes.",
      locked: true,
    },
    {
      name: "WhatsApp Business",
      icon: MessageSquareOff,
      state: "Compliance Verification Locked",
      note: "Opt-in capture & provider webhook signing not active in Local Preview.",
      locked: true,
    },
  ];

  return (
    <div data-testid="admin-communications-page" className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            {m.adminPortal.navCommunications} · n8n & Transactional Outbox
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Communication Channels, Caps & Outbox Operations
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Monitor notification cadence limits and signed outbox payloads without dispatching
            external test messages.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-2.5 text-xs">
          <span className="text-muted-foreground">Active Weekly Cap: </span>
          <strong className="font-semibold text-foreground">
            {platformConfig.weeklyNotificationCap} alerts / week
          </strong>
        </div>
      </header>

      <section aria-label="Notification channel readiness grid" className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {channels.map((ch) => {
          const Icon = ch.icon;
          return (
            <article
              key={ch.name}
              className="space-y-2 rounded-2xl border border-border/80 bg-card/94 p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <Icon className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                {ch.locked ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {ch.state}
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                    {ch.state}
                  </span>
                )}
              </div>
              <h2 className="font-display text-sm font-semibold text-foreground">{ch.name}</h2>
              <p className="text-xs leading-relaxed text-muted-foreground">{ch.note}</p>
            </article>
          );
        })}
      </section>

      <section
        aria-label="Transactional outbox delivery ledger"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold">
            Transactional Outbox Queue ({outboxQueue.length} items)
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            Idempotent keys · External delivery disabled in Local Preview
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Outbox ID</th>
                <th className="py-2 pr-3 font-medium">Channel</th>
                <th className="py-2 pr-3 font-medium">Template Key</th>
                <th className="py-2 pr-3 font-medium">Recipient (Scrubbed)</th>
                <th className="py-2 font-medium">Delivery State</th>
              </tr>
            </thead>
            <tbody>
              {outboxQueue.map((item) => (
                <tr key={item.outboxId} className="border-b border-border/60 last:border-0">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">
                    {item.outboxId}
                  </td>
                  <td className="py-2.5 pr-3 uppercase text-muted-foreground">{item.channel}</td>
                  <td className="py-2.5 pr-3 font-mono text-foreground">{item.templateKey}</td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{item.recipientAlias}</td>
                  <td className="py-2.5">
                    <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                      {item.deliveryState}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
