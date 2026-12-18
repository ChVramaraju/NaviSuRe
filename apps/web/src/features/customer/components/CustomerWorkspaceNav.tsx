"use client";

import {
  ClipboardCheck,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export interface CustomerNavRoute {
  href: string;
  label: string;
  stageTag?: string;
}

/**
 * Customer sub-routes already implemented. Expanded cleanly when explicitly opted into via props
 * so frozen F2-A baseline expectations remain preserved.
 */
export const DEFAULT_IMPLEMENTED_CUSTOMER_ROUTES = new Set<string>([
  "/dashboard",
  "/onboarding",
]);

const CUSTOMER_WORKSPACE_LINKS: Array<
  CustomerNavRoute & { icon: typeof LayoutDashboard }
> = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/onboarding", label: "Guided Onboarding", icon: ClipboardCheck },
  { href: "/onboarding/consent", label: "Consent Checklist", stageTag: "F2-C", icon: ShieldCheck },
  { href: "/settings/privacy", label: "Privacy & Data", stageTag: "F2-C", icon: Lock },
  { href: "/settings/account", label: "Account Settings", stageTag: "F2-C", icon: UserCog },
];

export interface CustomerWorkspaceNavProps {
  activePath?: string;
  implementedRoutes?: ReadonlySet<string>;
}

export function CustomerWorkspaceNav({
  activePath,
  implementedRoutes = DEFAULT_IMPLEMENTED_CUSTOMER_ROUTES,
}: CustomerWorkspaceNavProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname ?? "/dashboard";

  return (
    <nav
      aria-label="Customer workspace navigation"
      data-testid="customer-workspace-nav"
      className="rounded-xl border border-border bg-surface/90 p-2 backdrop-blur-sm"
    >
      <ul className="flex flex-wrap items-center gap-1.5">
        {CUSTOMER_WORKSPACE_LINKS.map((item) => {
          const Icon = item.icon;
          const isCurrent = currentPath === item.href;
          const isAvailable = implementedRoutes.has(item.href);

          if (!isAvailable) {
            return (
              <li key={item.href}>
                <span
                  aria-disabled="true"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-1.5 text-xs font-medium text-muted-foreground opacity-75"
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.stageTag ? (
                    <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px]">
                      {item.stageTag}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          }

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
                  isCurrent
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent text-foreground hover:border-border-interactive hover:bg-elevated",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
