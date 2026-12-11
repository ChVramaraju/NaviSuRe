import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { ThemeSync } from "@/components/providers/app-providers";
import { useUiStore } from "@/stores/ui-store";

type MediaListener = (event: MediaQueryListEvent) => void;

function installMatchMediaMock(initialDark: boolean) {
  let isDark = initialDark;
  const listeners = new Set<MediaListener>();

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      get matches() {
        return query.includes("prefers-color-scheme: dark") ? isDark : false;
      },
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: (_type: string, listener: MediaListener) => listeners.add(listener),
      removeEventListener: (_type: string, listener: MediaListener) => listeners.delete(listener),
      dispatchEvent: () => false,
    }),
  });

  return {
    setOsDark(nextDark: boolean) {
      isDark = nextDark;
      const event = { matches: nextDark } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

describe("ThemeToggle & ThemeSync", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    delete document.documentElement.dataset.theme;
    useUiStore.setState({ theme: "system" });
  });

  it("switches Light, Dark, and System preferences and persists selection", async () => {
    installMatchMediaMock(false);
    const user = userEvent.setup();
    render(
      <>
        <ThemeSync />
        <ThemeToggle />
      </>,
    );

    const lightBtn = screen.getByRole("button", { name: "Light" });
    const darkBtn = screen.getByRole("button", { name: "Dark" });
    const systemBtn = screen.getByRole("button", { name: "System" });

    expect(systemBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.theme).toBe("light");

    await user.click(darkBtn);
    expect(useUiStore.getState().theme).toBe("dark");
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("nsr-ui-preferences")).toContain('"theme":"dark"');

    await user.click(lightBtn);
    expect(useUiStore.getState().theme).toBe("light");
    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("nsr-ui-preferences")).toContain('"theme":"light"');
  });

  it("follows OS prefers-color-scheme in System mode and ignores OS changes when explicitly set", async () => {
    const media = installMatchMediaMock(true);
    const user = userEvent.setup();
    render(
      <>
        <ThemeSync />
        <ThemeToggle />
      </>,
    );

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    act(() => {
      media.setOsDark(false);
    });
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Dark" }));
    act(() => {
      media.setOsDark(false);
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
