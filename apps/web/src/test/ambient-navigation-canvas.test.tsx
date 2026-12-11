import { act, render, screen } from "@testing-library/react";
import { APPROVED_DARK_THEME_TOKENS, LIGHT_THEME_TOKENS } from "@navisure/design-tokens";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AmbientNavigationCanvas } from "@/features/landing/components/AmbientNavigationCanvas";
import {
  createAmbientGlyphAtlas,
  createAmbientNodes,
  createGuidanceSplines,
  drawMinimalJewelGlyph,
  projectAmbientNode,
  resolveAmbientPalette,
  selectAmbientBudget,
  type AmbientGlyphKind,
} from "@/features/landing/engine/ambientField";

function createMockContext2D(): CanvasRenderingContext2D {
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    setTransform: vi.fn(),
    createRadialGradient: vi.fn(() => ({
      addColorStop: vi.fn(),
    })),
    globalAlpha: 1,
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    lineJoin: "round",
    lineCap: "round",
  } as unknown as CanvasRenderingContext2D;
}

describe("Stage F1.2.1 AmbientNavigationCanvas & ambientField", () => {
  const originalMatchMedia = window.matchMedia;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalHidden = Object.getOwnPropertyDescriptor(document, "hidden");

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    if (originalHidden) {
      Object.defineProperty(document, "hidden", originalHidden);
    }
    delete document.documentElement.dataset.theme;
    document.documentElement.classList.remove("dark");
    vi.restoreAllMocks();
  });

  it("computes adaptive budgets, refined V2 glyph size tiers (1.6-9.8px), and aspect-aware spread", () => {
    expect(selectAmbientBudget(390, 4).nodeCount).toBe(44);
    expect(selectAmbientBudget(1024, 4).nodeCount).toBe(58);
    expect(selectAmbientBudget(1440, 8).nodeCount).toBe(76);

    const desktopNodes = createAmbientNodes(76, 16 / 9);
    const mobileNodes = createAmbientNodes(44, 390 / 844);
    const splines = createGuidanceSplines(5);
    expect(desktopNodes).toHaveLength(76);
    expect(mobileNodes).toHaveLength(44);
    expect(splines).toHaveLength(5);

    const glyphKinds = new Set<AmbientGlyphKind>(desktopNodes.map((n) => n.glyph));
    expect(glyphKinds.has("shield")).toBe(true);
    expect(glyphKinds.has("compass")).toBe(true);
    expect(glyphKinds.has("family")).toBe(true);
    expect(glyphKinds.has("assurance")).toBe(true);
    expect(glyphKinds.has("highlight")).toBe(true);

    // Ensure semantic glyphs are not assigned in an artificial repeating 0,1,2,3 sequence
    const seqSample = desktopNodes
      .filter((n) => n.tier !== "highlight")
      .slice(0, 8)
      .map((n) => n.glyph);
    expect(seqSample.join(",")).not.toBe("shield,compass,family,assurance,shield,compass,family,assurance");

    const primarySizes: number[] = [];
    const secondarySizes: number[] = [];
    const highlightSizes: number[] = [];

    for (const node of desktopNodes) {
      if (node.tier === "highlight") {
        expect(node.glyphSize).toBeGreaterThanOrEqual(1.6);
        expect(node.glyphSize).toBeLessThanOrEqual(2.4);
        highlightSizes.push(node.glyphSize);
      } else if (node.tier === "secondary") {
        expect(node.glyphSize).toBeGreaterThanOrEqual(4.6);
        expect(node.glyphSize).toBeLessThanOrEqual(6.8);
        secondarySizes.push(node.glyphSize);
      } else {
        expect(node.glyphSize).toBeGreaterThanOrEqual(7.2);
        expect(node.glyphSize).toBeLessThanOrEqual(9.8);
        primarySizes.push(node.glyphSize);
      }
    }

    // Confirm clear hierarchical scale separation across Primary > Secondary > Micro Highlights
    expect(Math.min(...primarySizes)).toBeGreaterThan(Math.max(...secondarySizes));
    expect(Math.min(...secondarySizes)).toBeGreaterThan(Math.max(...highlightSizes));

    const baseNode = desktopNodes[0]!;
    const neutral = projectAmbientNode(baseNode, {
      width: 1280,
      height: 720,
      time: 2,
      pointerNormX: 0,
      pointerNormY: 0,
      pointerScreenX: 0,
      pointerScreenY: 0,
      pointerActive: false,
      pointerRadius: 180,
      scrollY: 0,
    });
    const scrolled = projectAmbientNode(baseNode, {
      width: 1280,
      height: 720,
      time: 2,
      pointerNormX: 0.6,
      pointerNormY: -0.4,
      pointerScreenX: neutral.x + 12,
      pointerScreenY: neutral.y + 8,
      pointerActive: true,
      pointerRadius: 180,
      scrollY: 240,
    });

    expect(scrolled.x).not.toBe(neutral.x);
    expect(scrolled.y).not.toBe(neutral.y);
    expect(scrolled.proximity).toBeGreaterThan(0);
    expect(scrolled.angle).not.toBe(baseNode.baseAngle);
  });

  it("builds reusable 2-tier Hi-DPI glyph atlas, validates geometry per kind, and disposes sprites", () => {
    const mockCtx = createMockContext2D();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx) as unknown as typeof originalGetContext;

    document.documentElement.dataset.theme = "light";
    const lightPalette = resolveAmbientPalette(document.documentElement);
    const atlas = createAmbientGlyphAtlas(lightPalette, 2);
    expect(atlas).not.toBeNull();
    expect(atlas!.getSprite("shield", "primary", true)).not.toBeNull();
    expect(atlas!.getSprite("compass", "secondary", false)).not.toBeNull();
    expect(atlas!.getSprite("family", "primary", true)).not.toBeNull();
    expect(atlas!.getSprite("assurance", "secondary", false)).not.toBeNull();
    expect(atlas!.getSprite("highlight", "highlight", true)).not.toBeNull();
    atlas!.dispose();
    expect(atlas!.getSprite("shield", "primary", true)).toBeNull();

    // Verify each semantic glyph renders distinct geometric paths without throwing in Light and Dark themes
    document.documentElement.dataset.theme = "dark";
    const darkPalette = resolveAmbientPalette(document.documentElement);
    expect(lightPalette.glyphStrokes.compass).not.toBe(darkPalette.glyphStrokes.compass);

    for (const glyph of ["shield", "compass", "family", "assurance", "highlight"] as const) {
      drawMinimalJewelGlyph(mockCtx, {
        glyph,
        cx: 12,
        cy: 12,
        size: glyph === "highlight" ? 2.0 : 8.4,
        angle: 0.25,
        palette: darkPalette,
        alpha: 0.88,
        withGlow: true,
      });
    }
    expect(mockCtx.quadraticCurveTo).toHaveBeenCalled();
    expect(mockCtx.stroke).toHaveBeenCalled();
  });

  it("resolves approved Light and Dark ADR-001 palettes cleanly", () => {
    document.documentElement.dataset.theme = "light";
    const light = resolveAmbientPalette(document.documentElement);
    expect(light.mode).toBe("light");
    expect(light.background).toBe(LIGHT_THEME_TOKENS.background);
    expect(light.primary).toBe(LIGHT_THEME_TOKENS.primary);
    expect(light.accent).toBe(LIGHT_THEME_TOKENS.accent);

    document.documentElement.dataset.theme = "dark";
    const dark = resolveAmbientPalette(document.documentElement);
    expect(dark.mode).toBe("dark");
    expect(dark.background).toBe(APPROVED_DARK_THEME_TOKENS.background);
    expect(dark.primary).toBe(APPROVED_DARK_THEME_TOKENS.primary);
    expect(dark.accent).toBe(APPROVED_DARK_THEME_TOKENS.accent);
  });

  it("mounts non-blocking animated canvas, updates on pointer/scroll/theme, and cleans up on unmount", () => {
    const mockCtx = createMockContext2D();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx) as unknown as typeof originalGetContext;

    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      });
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const removeWindowListenerSpy = vi.spyOn(window, "removeEventListener");

    const { unmount } = render(<AmbientNavigationCanvas />);
    const el = screen.getByTestId("ambient-navigation-canvas");

    expect(el.tagName).toBe("CANVAS");
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el).toHaveAttribute("data-ambient-mode", "animated");
    expect(el.className).toContain("pointer-events-none");
    expect(el.className).toContain("z-0");
    expect(mockCtx.clearRect).toHaveBeenCalled();
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Advance an animation frame and simulate desktop pointer + scroll + theme flip
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", { clientX: 420, clientY: 260, pointerType: "mouse" }),
      );
      window.dispatchEvent(new Event("scroll"));
      document.documentElement.dataset.theme = "dark";
      rafCallbacks[0]?.(performance.now() + 16);
    });
    expect(mockCtx.stroke).toHaveBeenCalled();

    unmount();
    expect(cancelSpy).toHaveBeenCalled();
    expect(removeWindowListenerSpy).toHaveBeenCalledWith("pointermove", expect.any(Function));
    expect(removeWindowListenerSpy).toHaveBeenCalledWith("scroll", expect.any(Function));
    expect(removeWindowListenerSpy).toHaveBeenCalledWith("resize", expect.any(Function));
  });

  it("renders a single static frame with zero animation loop when prefers-reduced-motion is enabled", () => {
    const mockCtx = createMockContext2D();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx) as unknown as typeof originalGetContext;
    const rafSpy = vi.spyOn(window, "requestAnimationFrame");

    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof originalMatchMedia;

    render(<AmbientNavigationCanvas />);
    const el = screen.getByTestId("ambient-navigation-canvas");
    expect(el).toHaveAttribute("data-ambient-mode", "reduced-motion");
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1);
    expect(rafSpy).not.toHaveBeenCalled();
  });

  it("pauses rendering when page visibility changes to hidden and resumes on visible", () => {
    const mockCtx = createMockContext2D();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx) as unknown as typeof originalGetContext;

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 42);
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    let isHidden = false;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => isHidden,
    });

    render(<AmbientNavigationCanvas />);
    expect(rafSpy).toHaveBeenCalledTimes(1);

    act(() => {
      isHidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(cancelSpy).toHaveBeenCalledWith(42);

    act(() => {
      isHidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(rafSpy).toHaveBeenCalledTimes(2);
  });

  it("degrades gracefully to a CSS fallback element when 2D canvas context is unavailable", () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof originalGetContext;

    render(<AmbientNavigationCanvas />);
    const fallback = screen.getByTestId("ambient-navigation-canvas");
    expect(fallback.tagName).toBe("DIV");
    expect(fallback).toHaveAttribute("aria-hidden", "true");
    expect(fallback).toHaveAttribute("data-ambient-mode", "fallback");
    expect(fallback.className).toContain("pointer-events-none");
  });
});
