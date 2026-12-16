"use client";

import { BellRing, Clock3, Lock, Mail, MessageSquareOff, Send, Smartphone } from "lucide-react";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { getServiceMode } from "@/services/service-provider";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function CommunicationsOpsExperience() {
  const { m } = useAppMessages();
  const serviceMode = getServiceMode();
  const outboxQueue = useAdminPortalStore((s) => s.outboxQueue);
  const platformConfig = useAdminPortalStore((s) => s.platformConfig);
  const channelReadiness = useAdminPortalStore((s) => s.channelReadiness);
  const sendTestCommunicationEmail = useAdminPortalStore((s) => s.sendTestCommunicationEmail);

  const [testEmailTo, setTestEmailTo] = useState("");
  const [testEmailStatus, setTestEmailStatus] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  const resendEnabled = Boolean(channelReadiness.email_resend?.enabled);
  const smsEnabled = Boolean(channelReadiness.sms_otp?.enabled);
  const waEnabled = Boolean(channelReadiness.whatsapp_business?.enabled);

  const channels = [
    {
      name: "In-App Notifications",
      icon: BellRing,
      state: serviceMode === "live" ? "Live PostgreSQL Active" : "Local Preview Active",
      note: "Delivered inside Customer and Advisor Portal session trays.",
      locked: false,
    },
    {
      name: "Transactional Email",
      icon: Mail,
      state: resendEnabled ? "Resend Configured (Sandbox)" : "Stage 9 ARQ Pending",
      note: resendEnabled
        ? "Resend HTTP API active with onboarding@resend.dev sandbox scope until custom domain DNS is verified."
        : "Enqueued in transactional outbox; SMTP/Resend transport offline in preview.",
      locked: !resendEnabled,
    },
    {
      name: "SMS Fallback",
      icon: Smartphone,
      state: smsEnabled ? "Live DLT Configured" : "Stage 9 DLT Pending",
      note: "Awaiting DLT header/template verification for Indian mobile routes.",
      locked: !smsEnabled,
    },
    {
      name: "WhatsApp Business",
      icon: MessageSquareOff,
      state: waEnabled ? "WABA Active" : "Compliance Verification Locked",
      note: "Opt-in capture & provider webhook signing require Meta WABA verification.",
      locked: !waEnabled,
    },
  ];

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailTo.trim() || sendingEmail) return;
    setSendingEmail(true);
    setTestEmailStatus(null);
    const res = await sendTestCommunicationEmail({
      toEmail: testEmailTo.trim(),
      subject: "NaviSuRe Platform Operational Notification",
      bodyText: "Verified live transactional email dispatch check from NaviSuRe Admin Portal.",
    });
    setSendingEmail(false);
    setTestEmailStatus(
      res.ok
        ? `Dispatched via Resend (ID: ${res.externalId ?? "accepted"}).`
        : res.error ?? "Email dispatch failed.",
    );
  };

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
        aria-label="Live transactional email test"
        className="rounded-2xl border border-border/80 bg-card/94 p-5 shadow-xs space-y-3"
      >
        <h2 className="font-display text-sm font-semibold text-foreground">
          Transactional Email Dispatch Check (Resend API)
        </h2>
        <form onSubmit={handleSendTestEmail} className="flex flex-wrap items-center gap-2">
          <input
            type="email"
            required
            placeholder="verified-owner@example.com"
            value={testEmailTo}
            onChange={(e) => setTestEmailTo(e.target.value)}
            className="h-9 min-w-[240px] flex-1 rounded-lg border border-border-interactive bg-surface px-3 text-xs text-foreground"
          />
          <button
            type="submit"
            disabled={sendingEmail || serviceMode !== "live"}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-95 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sendingEmail ? "Sending..." : "Send Test Email"}</span>
          </button>
        </form>
        {testEmailStatus ? (
          <p role="status" className="text-xs text-muted-foreground">
            {testEmailStatus}
          </p>
        ) : null}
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
            Idempotent keys ·{" "}
            {serviceMode === "live"
              ? "Live PostgreSQL Transactional Outbox"
              : "External delivery disabled in Local Preview"}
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
