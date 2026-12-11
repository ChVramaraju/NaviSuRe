import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export interface StageShellPlaceholderProps {
  requirementIds: string[];
  stageLabel: string;
  roleScope: string;
  title: string;
  summary: string;
  blockedOn?: string;
  nextLinks?: Array<{ href: string; label: string }>;
}

export function StageShellPlaceholder({
  requirementIds,
  stageLabel,
  roleScope,
  title,
  summary,
  blockedOn,
  nextLinks = [],
}: StageShellPlaceholderProps) {
  return (
    <Card className="mx-auto max-w-3xl">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="info">{stageLabel}</StatusBadge>
          <StatusBadge tone="neutral">Role: {roleScope}</StatusBadge>
          {requirementIds.map((id) => (
            <StatusBadge key={id} tone="accent">
              {id}
            </StatusBadge>
          ))}
        </div>
        <CardTitle className="pt-2 text-xl">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>{summary}</p>
        {blockedOn ? (
          <div className="rounded-lg border border-border-interactive bg-elevated p-3 text-xs text-foreground">
            <strong>Implementation Gate:</strong> {blockedOn}
          </div>
        ) : null}
        {nextLinks.length > 0 ? (
          <div className="flex flex-wrap gap-3 pt-1">
            {nextLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="inline-flex items-center rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-elevated"
              >
                {link.label}
              </Link>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
