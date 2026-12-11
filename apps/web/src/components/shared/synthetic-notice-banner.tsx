import { AlertTriangle } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

export function SyntheticNoticeBanner({
  serviceMode = "mock",
}: {
  serviceMode?: "mock" | "live";
}) {
  return (
    <div
      role="region"
      aria-label="Demonstration and environment status"
      className="border-b border-border bg-elevated px-4 py-2 text-xs text-foreground"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            <strong>Stage F0 Foundation ({serviceMode.toUpperCase()} MODE):</strong> Synthetic
            hackathon fixtures only (14 fictional products, 200 synthetic profiles, 15 synthetic
            advisors). Not live insurer data or verified financial advice.
          </span>
        </div>
        <StatusBadge tone="accent">Pre-F1 Visual Reference Gate</StatusBadge>
      </div>
    </div>
  );
}
