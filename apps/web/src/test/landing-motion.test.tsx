import { act, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeAdaptiveEnterThreshold,
  EditorialReveal,
  HeadlineWordReveal,
  LANDING_VIEWPORT,
  SectionStagger,
} from "@/features/landing/motion/landingMotion";

let reducedMotionEnabled = false;

vi.mock("motion/react", async () => {
  const actual = await vi.importActual<typeof import("motion/react")>("motion/react");
  return {
    ...actual,
    useReducedMotion: () => reducedMotionEnabled,
  };
});

interface RecordedObserver {
  rootMargin: string;
  thresholds: readonly number[];
  targets: Set<Element>;
  disconnected: boolean;
  trigger: (entry: Partial<IntersectionObserverEntry> & { target: Element }) => void;
}

function installControllableIntersectionObserver() {
  const observers: RecordedObserver[] = [];

  class ControllableObserver implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin: string;
    readonly thresholds: readonly number[];
    private readonly callback: IntersectionObserverCallback;
    readonly record: RecordedObserver;

    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      this.callback = callback;
      this.rootMargin = options?.rootMargin ?? "0px";
      const t = options?.threshold;
      this.thresholds = Array.isArray(t) ? t : typeof t === "number" ? [t] : [0];
      this.record = {
        rootMargin: this.rootMargin,
        thresholds: this.thresholds,
        targets: new Set<Element>(),
        disconnected: false,
        trigger: (partial) => {
          if (this.record.disconnected) return;
          const rect = partial.target.getBoundingClientRect();
          this.callback(
            [
              {
                isIntersecting: partial.isIntersecting ?? false,
                intersectionRatio: partial.intersectionRatio ?? 0,
                target: partial.target,
                boundingClientRect: rect,
                intersectionRect: rect,
                rootBounds: null,
                time: performance.now(),
              },
            ],
            this,
          );
        },
      };
      observers.push(this.record);
    }

    observe(target: Element) {
      this.record.targets.add(target);
    }

    unobserve(target: Element) {
      this.record.targets.delete(target);
    }

    disconnect() {
      this.record.disconnected = true;
      this.record.targets.clear();
    }

    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  Object.defineProperty(window, "IntersectionObserver", {
    writable: true,
    value: ControllableObserver,
  });

  return observers;
}

describe("Stage F1.3 Bidirectional Landing Scroll Motion", () => {
  const originalIO = window.IntersectionObserver;

  beforeEach(() => {
    reducedMotionEnabled = false;
  });

  afterEach(() => {
    Object.defineProperty(window, "IntersectionObserver", {
      writable: true,
      value: originalIO,
    });
    vi.restoreAllMocks();
  });

  it("computes adaptive thresholds for normal headings/sections and very tall mobile cards", () => {
    expect(computeAdaptiveEnterThreshold(96, 900)).toBe(LANDING_VIEWPORT.defaultThreshold);
    expect(computeAdaptiveEnterThreshold(360, 900)).toBe(LANDING_VIEWPORT.defaultThreshold);

    // Tall card on 720px laptop (~576px card vs 576px active band)
    const laptopTall = computeAdaptiveEnterThreshold(680, 720);
    expect(laptopTall).toBeGreaterThanOrEqual(0.15);
    expect(laptopTall).toBeLessThanOrEqual(LANDING_VIEWPORT.defaultThreshold);

    // Very tall card on 390x844 mobile (1200px tall) stays guaranteed to trigger
    const mobileTall = computeAdaptiveEnterThreshold(1200, 844);
    expect(mobileTall).toBeGreaterThanOrEqual(LANDING_VIEWPORT.minTallThreshold);
    expect(mobileTall).toBeLessThan(0.18);
  });

  it("ignores premature low-ratio edges, reveals cleanly on threshold entry, prevents partial flicker, and replays across repeated exit/re-entry", async () => {
    const observers = installControllableIntersectionObserver();

    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
      x: 0,
      y: 1200,
      top: 1200,
      bottom: 1520,
      left: 0,
      right: 800,
      width: 800,
      height: 320,
      toJSON: () => ({}),
    }));

    render(
      <SectionStagger>
        <HeadlineWordReveal text="Plan With Evidence" />
        <EditorialReveal>
          <p>Structured protection guidance.</p>
        </EditorialReveal>
      </SectionStagger>,
    );

    const revealBlock = screen.getByText("Structured protection guidance.").closest(
      "[data-nsr-reveal]",
    ) as HTMLElement;

    const enterObs = observers.find((o) => o.rootMargin === LANDING_VIEWPORT.enterRootMargin);
    const exitObs = observers.find((o) => o.rootMargin === LANDING_VIEWPORT.exitRootMargin);
    expect(enterObs).toBeDefined();
    expect(exitObs).toBeDefined();
    const targetEl = Array.from(enterObs!.targets)[0]!;

    // Initially off-screen below fold -> cleanly parked at pre-enter state
    expect(revealBlock.style.opacity).toBe("0");

    // Partial/premature low overlap below threshold (0.05 < 0.22) must NOT trigger early
    act(() => {
      enterObs!.trigger({ target: targetEl, isIntersecting: true, intersectionRatio: 0.05 });
    });
    expect(revealBlock.style.opacity).toBe("0");

    // Genuine entry >= threshold starts entrance and rises visibly from 0
    act(() => {
      enterObs!.trigger({ target: targetEl, isIntersecting: true, intersectionRatio: 0.28 });
    });
    await waitFor(
      () => {
        expect(Number(revealBlock.style.opacity)).toBeGreaterThan(0.05);
      },
      { timeout: 2500 },
    );

    // Minor fluctuation where enterObs drops out while still partially in full viewport (exitObs intersecting)
    // must NOT reset or flicker
    act(() => {
      enterObs!.trigger({ target: targetEl, isIntersecting: false, intersectionRatio: 0 });
      exitObs!.trigger({ target: targetEl, isIntersecting: true, intersectionRatio: 0.05 });
    });
    expect(Number(revealBlock.style.opacity)).toBeGreaterThan(0.05);

    // Complete exit off viewport resets cleanly for next directional visit
    act(() => {
      exitObs!.trigger({ target: targetEl, isIntersecting: false, intersectionRatio: 0 });
    });
    expect(revealBlock.style.opacity).toBe("0");

    // Scroll back upward / revisit -> replays cleanly
    act(() => {
      exitObs!.trigger({ target: targetEl, isIntersecting: true, intersectionRatio: 0.4 });
      enterObs!.trigger({ target: targetEl, isIntersecting: true, intersectionRatio: 0.35 });
    });
    await waitFor(
      () => {
        expect(Number(revealBlock.style.opacity)).toBeGreaterThan(0.05);
      },
      { timeout: 2500 },
    );

    // Second exit + third visit also replay reliably
    act(() => {
      exitObs!.trigger({ target: targetEl, isIntersecting: false, intersectionRatio: 0 });
    });
    expect(revealBlock.style.opacity).toBe("0");

    act(() => {
      enterObs!.trigger({ target: targetEl, isIntersecting: true, intersectionRatio: 0.3 });
    });
    await waitFor(
      () => {
        expect(Number(revealBlock.style.opacity)).toBeGreaterThan(0.05);
      },
      { timeout: 2500 },
    );
  });

  it("keeps content immediately visible and ignores scroll resets under prefers-reduced-motion", () => {
    reducedMotionEnabled = true;
    const observers = installControllableIntersectionObserver();

    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
      x: 0,
      y: 1200,
      top: 1200,
      bottom: 1520,
      left: 0,
      right: 800,
      width: 800,
      height: 320,
      toJSON: () => ({}),
    }));

    render(
      <EditorialReveal standalone>
        <div>Reduced motion card</div>
      </EditorialReveal>,
    );

    const card = screen.getByText("Reduced motion card").parentElement as HTMLElement;
    expect(card.style.opacity).toBe("");
    // No scroll observers created under reduced-motion
    expect(observers).toHaveLength(0);
  });

  it("keeps immediate Hero content visible in StrictMode and cleans up observers on unmount", () => {
    const observers = installControllableIntersectionObserver();

    const { unmount } = render(
      <StrictMode>
        <SectionStagger immediate>
          <HeadlineWordReveal as="h1" immediate text="Protect What Matters." />
        </SectionStagger>
      </StrictMode>,
    );

    const heading = screen.getByRole("heading", { level: 1, name: "Protect What Matters." });
    expect(heading).toBeInTheDocument();
    heading.querySelectorAll(".nsr-word").forEach((word) => {
      expect((word as HTMLElement).style.opacity).not.toBe("0");
    });

    unmount();

    // Every registered observer must be cleanly disconnected after unmount
    expect(observers.every((obs) => obs.disconnected)).toBe(true);
  });
});
