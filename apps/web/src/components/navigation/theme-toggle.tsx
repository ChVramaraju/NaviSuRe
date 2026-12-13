"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemePreference } from "@navisure/shared-types";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

export function ThemeToggle() {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const hydrated = useIsHydrated();
  const { m } = useAppMessages();
  const activeTheme: ThemePreference = hydrated ? theme : "system";

  const options: Array<{ value: ThemePreference; label: string; Icon: typeof Sun }> = [
    { value: "light", label: m.common.theme.light, Icon: Sun },
    { value: "dark", label: m.common.theme.dark, Icon: Moon },
    { value: "system", label: m.common.theme.system, Icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex items-center rounded-lg border border-border-interactive bg-surface p-0.5"
    >
      {options.map(({ value, label, Icon }) => {
        const active = activeTheme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => setTheme(value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
