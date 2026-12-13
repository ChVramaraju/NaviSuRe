import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PublicShell } from "@/features/landing/components/PublicShell";
import { useUiStore } from "@/stores/ui-store";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt?: string; src?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- lightweight image stub in jsdom unit test
    <img alt={alt ?? ""} src={src ?? ""} />
  ),
}));

describe("Stage F1.2.2 PublicShell, PublicHeader, MobileNavDrawer & PublicFooter", () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = "nsr_locale=; path=/; max-age=0";
    useUiStore.setState({ theme: "system", locale: "en", mobileNavOpen: false });
  });

  it("renders PublicHeader, AmbientNavigationCanvas, honest footer, and excludes F0 workspace nav", () => {
    const { container } = render(
      <PublicShell serviceMode="mock">
        <section id="hero">
          <h1>Public Slot</h1>
        </section>
      </PublicShell>,
    );

    expect(screen.getByTestId("ambient-navigation-canvas")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Workspace route groups" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Replay Intro" })).not.toBeInTheDocument();

    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    expect(within(header!).getByRole("link", { name: "NaviSuRe" })).toHaveAttribute("href", "/");
    expect(within(header!).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/#hero");
    expect(within(header!).getByRole("link", { name: "About" })).toHaveAttribute("href", "/#about");
    expect(within(header!).getByRole("link", { name: "Features" })).toHaveAttribute(
      "href",
      "/#features",
    );
    expect(within(header!).getByRole("link", { name: "How It Works" })).toHaveAttribute(
      "href",
      "/#how-it-works",
    );
    expect(within(header!).getByRole("link", { name: "Trust & Transparency" })).toHaveAttribute(
      "href",
      "/#trust",
    );
    expect(within(header!).getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/login");
    expect(within(header!).getByRole("link", { name: "Get Started" })).toHaveAttribute(
      "href",
      "/register",
    );

    const footer = container.querySelector("footer");
    expect(footer).not.toBeNull();
    const footerLinks = Array.from(footer!.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(footerLinks).not.toContain("/privacy");
    expect(footerLinks).not.toContain("/terms");
    expect(footerLinks).not.toContain("/advisors");
    expect(footerLinks).toContain("/login");
    expect(footerLinks).toContain("/register");
  });

  it("opens and closes MobileNavDrawer cleanly and exposes non-duplicate locale and theme controls", async () => {
    const user = userEvent.setup();
    render(
      <PublicShell serviceMode="mock">
        <div>Public Body</div>
      </PublicShell>,
    );

    const openBtn = screen.getByRole("button", { name: "Open navigation menu" });
    await user.click(openBtn);

    const drawer = screen.getByRole("dialog");
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByRole("link", { name: "Get Started" })).toHaveAttribute(
      "href",
      "/register",
    );

    // Ensure desktop and mobile locale selects do not share duplicate DOM IDs
    expect(document.querySelectorAll("#nsr-locale-select")).toHaveLength(1);
    expect(document.querySelectorAll("#nsr-mobile-locale-select")).toHaveLength(1);

    await user.selectOptions(within(drawer).getByLabelText("Language"), "hi");
    expect(useUiStore.getState().locale).toBe("hi");
    expect(screen.getByTestId("locale-active-notice")).toHaveTextContent(/हिन्दी|Hindi/i);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
