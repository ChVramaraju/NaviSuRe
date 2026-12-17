"use client";

import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

export function AdvisorNotificationExperience() {
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const notifications = useAdvisorPortalStore((s) => s.notifications);
  const markNotificationRead = useAdvisorPortalStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAdvisorPortalStore((s) => s.markAllNotificationsRead);

  const myNotifs = notifications.filter((n) => n.advisorId === activeAdvisorId);

  return (
    <div data-testid="advisor-notifications-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            Advisor Inbox Alerts
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            Advisor Notifications
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Review consented enquiry requests, follow-up due reminders, and verification notices.
          </p>
        </div>

        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-background"
        >
          <CheckCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          <span>Mark All Read</span>
        </button>
      </header>

      <div className="space-y-3">
        {myNotifs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
            No notifications pending for this advisor profile.
          </div>
        ) : (
          myNotifs.map((n) => (
            <article
              key={n.notificationId}
              className={cn(
                "flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 shadow-xs",
                n.read ? "border-border bg-card/70" : "border-primary/40 bg-card",
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Bell
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    n.read ? "text-muted-foreground" : "text-primary dark:text-accent",
                  )}
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">{n.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{n.detail}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Category: <span className="uppercase">{n.category}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(n.notificationId)}
                    className="rounded-lg border border-border-interactive bg-surface px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    Mark Read
                  </button>
                )}
                <Link
                  href={n.deepLinkHref}
                  className="rounded-lg bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                >
                  Open
                </Link>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
