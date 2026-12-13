import fs from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { IntroReducedMotion } from "@/features/introduction/components/IntroReducedMotion";
import {
  INTRO_FINAL_HOLD_SECONDS,
  INTRO_TOTAL_DURATION_SECONDS,
  createInitialIntroState,
  createIntroTimeline,
} from "@/features/introduction/engine/introTimeline";
import {
  buildParticleGeometryBuffers,
  selectParticleBudget,
  type BakedParticleTargets,
} from "@/features/introduction/engine/targetSampler";
import { resolveInitialIntroMode } from "@/features/introduction/hooks/useIntroController";

describe("Stage F1.1 Intro Controller, Particle Sampler & Brand Assets", () => {
  it("resolves intro mode across first-visit, replay, reduced-motion, and WebGL-fallback", () => {
    expect(
      resolveInitialIntroMode({
        forceReplay: false,
        alreadySeen: false,
        prefersReducedMotion: false,
        hasWebGL: true,
      }),
    ).toBe("playing");

    expect(
      resolveInitialIntroMode({
        forceReplay: false,
        alreadySeen: true,
        prefersReducedMotion: false,
        hasWebGL: true,
      }),
    ).toBe("completed");

    expect(
      resolveInitialIntroMode({
        forceReplay: true,
        alreadySeen: true,
        prefersReducedMotion: false,
        hasWebGL: true,
      }),
    ).toBe("playing");

    expect(
      resolveInitialIntroMode({
        forceReplay: true,
        alreadySeen: true,
        prefersReducedMotion: true,
        hasWebGL: true,
      }),
    ).toBe("reduced_motion");

    expect(
      resolveInitialIntroMode({
        forceReplay: false,
        alreadySeen: false,
        prefersReducedMotion: false,
        hasWebGL: false,
      }),
    ).toBe("webgl_fallback");
  });

  it("selects adaptive 6.5k/11.5k/18k particle budgets and preserves all 3 Image 2 zones", () => {
    expect(selectParticleBudget(390, 4)).toBe(6500);
    expect(selectParticleBudget(1024, 4)).toBe(11500);
    expect(selectParticleBudget(1440, 8)).toBe(18000);

    const bakedPath = path.resolve(
      import.meta.dirname,
      "../../public/branding/logo-particle-targets.json",
    );
    const baked = JSON.parse(fs.readFileSync(bakedPath, "utf-8")) as BakedParticleTargets;
    expect(baked.totalCount).toBe(18000);

    const buffers = buildParticleGeometryBuffers(baked, 6500);
    expect(buffers.count).toBe(6500);
    expect(buffers.targetPositions).toHaveLength(6500 * 3);
    expect(buffers.targetColors).toHaveLength(6500 * 3);
    expect(buffers.constellationEdges.length).toBeGreaterThan(0);

    const zoneSet = new Set(Array.from(buffers.zones));
    expect(zoneSet.has(0)).toBe(true);
    expect(zoneSet.has(1)).toBe(true);
    expect(zoneSet.has(2)).toBe(true);
  });

  it("holds complete particle-only composition uninterrupted for >= 5.0 seconds before Scene 7 transition", () => {
    expect(INTRO_FINAL_HOLD_SECONDS).toBeGreaterThanOrEqual(5.0);
    expect(INTRO_TOTAL_DURATION_SECONDS).toBeGreaterThanOrEqual(15.0);

    const state = createInitialIntroState();
    const onComplete = vi.fn();
    const controller = createIntroTimeline(state, { onComplete });

    // Scenes overlap continuously without frozen gaps
    controller.timeline.seek(3.7, false);
    expect(state.connect).toBeGreaterThan(0.95);
    expect(state.guide).toBeGreaterThan(0);

    // Complete particle assembly finishes cleanly at 10.0s
    controller.timeline.seek(10.0, false);
    expect(state.scene).toBe(6);
    expect(state.assemble).toBeCloseTo(1.0, 2);
    expect(state.scatter).toBe(0);
    expect(state.overlayOpacity).toBe(1);

    // Held uninterrupted as particle-only through 15.1s (5.1s elapsed in Scene 6)
    controller.timeline.seek(15.1, false);
    expect(state.scene).toBe(6);
    expect(state.assemble).toBeCloseTo(1.0, 2);
    expect(state.scatter).toBe(0);
    expect(state.overlayOpacity).toBe(1);
    expect(onComplete).not.toHaveBeenCalled();

    controller.dispose();
  });

  it("renders BrandEmblem with Light transparent derivative and Dark Warm-Ivory contained original", () => {
    const { container } = render(<BrandEmblem size="md" />);
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(2);
    expect(images[0]?.getAttribute("src")).toContain("nsr-emblem-light.png");
    expect(images[1]?.getAttribute("src")).toContain("nsr-emblem-original.png");
  });

  it("renders accessible reduced-motion fallback using unaltered Image 2 composition", async () => {
    const user = userEvent.setup();
    const onContinue = vi.fn();
    render(<IntroReducedMotion reason="reduced_motion" onContinue={onContinue} />);

    expect(screen.getByText(/Reduced-motion mode active/i)).toBeInTheDocument();
    const img = screen.getByAltText(/NaviSuRe — A platform that guides people/i);
    expect(img.getAttribute("src")).toContain("navisure-full-reveal.png");

    await user.click(screen.getByRole("button", { name: "Continue to NaviSuRe" }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
