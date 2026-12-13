"use client";

import { animate, MotionConfig, stagger, useAnimate, useReducedMotion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

export const EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const SCROLL_REVEAL_EASE: [number, number, number, number] = [0.25, 0.72, 0.32, 1];

/**
 * Unified viewport trigger and hysteresis configuration for bidirectional landing entrances.
 * - Active enter band trims the sticky header (-72px) and bottom edge (-10%) so sections
 *   never begin animating off-screen or while still far below the user's focal area.
 * - Full exit band (+28px) prevents partial-visibility flickering when hovering on boundaries
 *   and cleanly resets sections only once they leave the viewport completely.
 */
export const LANDING_VIEWPORT = {
  once: false,
  enterRootMargin: "-72px 0px -10% 0px",
  exitRootMargin: "28px 0px 28px 0px",
  defaultThreshold: 0.22,
  minTallThreshold: 0.03,
  stickyHeaderOffsetPx: 72,
  bottomInsetFraction: 0.1,
} as const;

export const LANDING_TIMING = {
  headingWordDuration: 0.85,
  headingWordStagger: 0.052,
  headingStartDelay: 0.08,
  sectionBlockDuration: 0.96,
  heroBlockDuration: 0.88,
  childStagger: 0.14,
  maxListStaggerSpan: 0.62,
  cardDuration: 1.05,
  heroCardDuration: 0.94,
  supportingDelay: 0.06,
} as const;

type RevealPhase = "idle" | "visible" | "hidden";

interface RevealAction {
  type: "play" | "reset";
  keepOpaque?: boolean;
}

interface RevealGroupController {
  subscribe: (listener: (action: RevealAction) => void) => () => void;
}

const RevealGroupContext = createContext<RevealGroupController | null>(null);

/**
 * Computes an adaptive IntersectionObserver threshold in [minTallThreshold, defaultThreshold]
 * proportional to actual element height vs. active viewport band height so normal blocks wait
 * for ~22% entry while very tall sections on laptop/mobile remain guaranteed to trigger.
 */
export function computeAdaptiveEnterThreshold(elHeight: number, viewportHeight: number): number {
  const safeViewport = Math.max(240, viewportHeight);
  const safeElHeight = Math.max(1, elHeight);
  const activeBandHeight = Math.max(
    180,
    safeViewport * (1 - LANDING_VIEWPORT.bottomInsetFraction) - LANDING_VIEWPORT.stickyHeaderOffsetPx,
  );
  const proportional = (activeBandHeight * LANDING_VIEWPORT.defaultThreshold) / safeElHeight;
  const clamped = Math.max(
    LANDING_VIEWPORT.minTallThreshold,
    Math.min(LANDING_VIEWPORT.defaultThreshold, proportional),
  );
  return Math.round(clamped * 100) / 100;
}

/**
 * Checks synchronously whether an element currently has a non-zero layout box inside the
 * active reading band (excluding the top header zone and bottom 10% fringe).
 */
function isElementInsideActiveBand(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.height <= 0 || rect.width <= 0) return true;
  const vh = window.innerHeight || 900;
  const activeTop = LANDING_VIEWPORT.stickyHeaderOffsetPx;
  const activeBottom = vh * (1 - LANDING_VIEWPORT.bottomInsetFraction);
  const overlap = Math.min(rect.bottom, activeBottom) - Math.max(rect.top, activeTop);
  if (overlap <= 0) return false;
  const threshold = computeAdaptiveEnterThreshold(rect.height, vh);
  return overlap / rect.height >= threshold;
}

/**
 * Watches whether an ancestor container (such as frozen IntroGate) currently
 * hides the landing layer with `aria-hidden="true"`. Ensures immediate Hero
 * entrances wait for the intro curtain to lift and never freeze mid-flight.
 */
function useAncestorVisible(elementRef: React.RefObject<Element | null>, enabled: boolean) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    const node = elementRef.current;
    if (!node) return;

    let disposed = false;
    const checkHidden = () => Boolean(node.closest('[aria-hidden="true"]'));
    queueMicrotask(() => {
      if (!disposed) setVisible(!checkHidden());
    });

    const observer = new MutationObserver(() => {
      setVisible(!checkHidden());
    });

    let current: HTMLElement | null = node.parentElement;
    while (current) {
      observer.observe(current, { attributes: true, attributeFilter: ["aria-hidden"] });
      current = current.parentElement;
    }

    return () => {
      disposed = true;
      observer.disconnect();
    };
  }, [elementRef, enabled]);

  return visible;
}

function setElementStyles(el: Element | null, opacity: string, transform: string) {
  if (el instanceof HTMLElement) {
    el.style.opacity = opacity;
    el.style.transform = transform;
  }
}

function cancelControlsAndAnimations(
  controls: { stop?: () => void; cancel?: () => void } | null,
  elements: Iterable<Element | null>,
) {
  if (controls) {
    if (typeof controls.cancel === "function") {
      controls.cancel();
    } else {
      controls.stop?.();
    }
  }
  for (const el of elements) {
    if (el instanceof HTMLElement && typeof el.getAnimations === "function") {
      for (const anim of el.getAnimations()) {
        anim.cancel();
      }
    }
  }
}

/**
 * Shared imperative IntersectionObserver driver providing flicker-free bidirectional replay
 * across downward scroll, upward scroll, rapid scrolling, theme switches, resizes, and StrictMode.
 */
function useBidirectionalObserver({
  scope,
  immediate,
  ancestorVisible,
  prefersReduced,
  enabled = true,
  onPlay,
  onReset,
  onClearStyles,
}: {
  scope: React.RefObject<HTMLElement | null>;
  immediate: boolean;
  ancestorVisible: boolean;
  prefersReduced: boolean | null;
  enabled?: boolean;
  onPlay: (rootEl: HTMLElement, options: { keepOpaque: boolean }) => void;
  onReset: (rootEl: HTMLElement) => void;
  onClearStyles: (rootEl: HTMLElement) => void;
}) {
  const phaseRef = useRef<RevealPhase>("idle");
  const hasExitedOnceRef = useRef(false);
  const wasAncestorHiddenRef = useRef(false);

  const playRef = useRef(onPlay);
  const resetRef = useRef(onReset);
  const clearRef = useRef(onClearStyles);

  useEffect(() => {
    playRef.current = onPlay;
    resetRef.current = onReset;
    clearRef.current = onClearStyles;
  }, [onPlay, onReset, onClearStyles]);

  const forceRevealIfNeeded = useCallback(() => {
    const rootEl = scope.current;
    if (prefersReduced || !enabled || !rootEl) return;
    if (phaseRef.current !== "visible") {
      phaseRef.current = "visible";
      playRef.current(rootEl, { keepOpaque: immediate && !hasExitedOnceRef.current });
    }
  }, [enabled, immediate, prefersReduced, scope]);

  useEffect(() => {
    if (!enabled) return;
    const rootEl = scope.current;
    if (!rootEl) return;

    if (prefersReduced) {
      phaseRef.current = "visible";
      clearRef.current(rootEl);
      return;
    }

    // Track IntroGate replay transitions (visible -> aria-hidden -> visible) cleanly.
    if (immediate) {
      if (!ancestorVisible) {
        wasAncestorHiddenRef.current = true;
        hasExitedOnceRef.current = false;
        phaseRef.current = "idle";
        clearRef.current(rootEl);
        return;
      }
      if (wasAncestorHiddenRef.current) {
        wasAncestorHiddenRef.current = false;
        hasExitedOnceRef.current = false;
        phaseRef.current = "idle";
      }
    }

    if (typeof window.IntersectionObserver === "undefined") {
      phaseRef.current = "visible";
      playRef.current(rootEl, { keepOpaque: immediate });
      return;
    }

    let disposed = false;

    const triggerEnter = () => {
      if (disposed || phaseRef.current === "visible") return;
      phaseRef.current = "visible";
      playRef.current(rootEl, { keepOpaque: immediate && !hasExitedOnceRef.current });
    };

    const triggerExit = () => {
      if (disposed) return;
      hasExitedOnceRef.current = true;
      if (phaseRef.current === "hidden") return;
      phaseRef.current = "hidden";
      resetRef.current(rootEl);
    };

    // Immediate Hero sections stay opaque on initial load / intro completion and arm replay
    // cleanly once the user scrolls completely past Hero for the first time.
    if (immediate && !hasExitedOnceRef.current) {
      triggerEnter();
    } else if (rootEl.getBoundingClientRect().height > 0 && !isElementInsideActiveBand(rootEl)) {
      if (phaseRef.current === "idle") {
        phaseRef.current = "hidden";
        resetRef.current(rootEl);
      }
    }

    let currentThreshold = computeAdaptiveEnterThreshold(
      rootEl.getBoundingClientRect().height,
      window.innerHeight || 900,
    );

    const createEnterObserver = (threshold: number) => {
      const obs = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting && entry.intersectionRatio >= threshold) {
              triggerEnter();
            }
          }
        },
        {
          rootMargin: LANDING_VIEWPORT.enterRootMargin,
          threshold,
        },
      );
      obs.observe(rootEl);
      return obs;
    };

    let enterObserver = createEnterObserver(currentThreshold);

    const exitObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            triggerExit();
          }
        }
      },
      {
        rootMargin: LANDING_VIEWPORT.exitRootMargin,
        threshold: 0,
      },
    );
    exitObserver.observe(rootEl);

    // Recalculate enter threshold on viewport resize without forcing visible sections to replay.
    const handleResize = () => {
      if (disposed) return;
      const nextThreshold = computeAdaptiveEnterThreshold(
        rootEl.getBoundingClientRect().height,
        window.innerHeight || 900,
      );
      if (Math.abs(nextThreshold - currentThreshold) >= 0.03) {
        currentThreshold = nextThreshold;
        enterObserver.disconnect();
        enterObserver = createEnterObserver(currentThreshold);
      }
    };

    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      disposed = true;
      enterObserver.disconnect();
      exitObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      phaseRef.current = "idle";
      clearRef.current(rootEl);
    };
  }, [ancestorVisible, enabled, immediate, prefersReduced, scope]);

  return { forceRevealIfNeeded };
}

/**
 * Wraps the entire public landing page in user-preference reduced motion discipline.
 */
export function LandingMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/**
 * Word-by-word editorial headline reveal supporting bidirectional scroll replay.
 * Synchronizes automatically with a parent `SectionStagger` when nested inside one,
 * keeping headings, eyebrows, and paragraphs choreographed as a single phrase.
 */
export function HeadlineWordReveal({
  text,
  as: Tag = "h2",
  id,
  className,
  immediate = false,
  delay = LANDING_TIMING.headingStartDelay,
}: {
  text: string;
  as?: "h1" | "h2";
  id?: string;
  className?: string;
  immediate?: boolean;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();
  const groupController = useContext(RevealGroupContext);
  const [scope, animateScope] = useAnimate();
  const ancestorVisible = useAncestorVisible(scope, immediate);
  const controlsRef = useRef<ReturnType<typeof animateScope> | null>(null);
  const runIdRef = useRef(0);
  const words = text.split(" ");

  const stopAndClear = useCallback((rootEl?: HTMLElement | null) => {
    runIdRef.current += 1;
    const controls = controlsRef.current;
    controlsRef.current = null;
    if (!rootEl) {
      cancelControlsAndAnimations(controls, []);
      return;
    }
    const wordEls = rootEl.querySelectorAll(".nsr-word");
    cancelControlsAndAnimations(controls, wordEls);
    wordEls.forEach((el) => setElementStyles(el, "", ""));
  }, []);

  const resetWordsHidden = useCallback((rootEl: HTMLElement) => {
    runIdRef.current += 1;
    const controls = controlsRef.current;
    controlsRef.current = null;
    const wordEls = rootEl.querySelectorAll(".nsr-word");
    cancelControlsAndAnimations(controls, wordEls);
    wordEls.forEach((el) => setElementStyles(el, "0", "translateY(0.36em)"));
  }, []);

  const playWordsEntrance = useCallback(
    (rootEl: HTMLElement, { keepOpaque }: { keepOpaque: boolean }) => {
      runIdRef.current += 1;
      const runId = runIdRef.current;
      cancelControlsAndAnimations(controlsRef.current, rootEl.querySelectorAll(".nsr-word"));

      const wordCount = Math.max(1, words.length);
      const wordStagger = Math.min(
        LANDING_TIMING.headingWordStagger,
        0.52 / Math.max(1, wordCount - 1),
      );

      try {
        controlsRef.current = animateScope(
          ".nsr-word",
          keepOpaque
            ? { opacity: 1, y: ["0.32em", "0em"] }
            : {
                opacity: [0, 1],
                y: ["0.36em", "0em"],
              },
          {
            duration: LANDING_TIMING.headingWordDuration,
            delay: stagger(wordStagger, {
              startDelay: keepOpaque ? delay : LANDING_TIMING.headingStartDelay,
            }),
            ease: SCROLL_REVEAL_EASE,
          },
        );

        void controlsRef.current.then(() => {
          if (runId !== runIdRef.current) return;
          rootEl.querySelectorAll(".nsr-word").forEach((el) => setElementStyles(el, "1", ""));
        });
      } catch {
        stopAndClear(rootEl);
      }
    },
    [animateScope, delay, stopAndClear, words.length],
  );

  // Sync with parent SectionStagger if mounted inside one (eliminating competing observers).
  useEffect(() => {
    if (!groupController) return;
    const rootEl = scope.current as HTMLElement | null;
    if (!rootEl) return;

    if (prefersReduced) {
      stopAndClear(rootEl);
      return;
    }

    const unsubscribe = groupController.subscribe((action) => {
      if (action.type === "play") {
        playWordsEntrance(rootEl, { keepOpaque: Boolean(action.keepOpaque) });
      } else {
        resetWordsHidden(rootEl);
      }
    });

    return () => {
      unsubscribe();
      stopAndClear(rootEl);
    };
  }, [groupController, playWordsEntrance, prefersReduced, resetWordsHidden, scope, stopAndClear]);

  // Fallback self-observation only when mounted outside SectionStagger.
  const { forceRevealIfNeeded } = useBidirectionalObserver({
    scope,
    immediate,
    ancestorVisible,
    prefersReduced,
    enabled: !groupController,
    onPlay: playWordsEntrance,
    onReset: resetWordsHidden,
    onClearStyles: stopAndClear,
  });

  return (
    <Tag
      ref={scope}
      id={id}
      aria-label={text}
      onFocusCapture={groupController ? undefined : forceRevealIfNeeded}
      className={className}
    >
      {words.map((word, index) => (
        <span key={`${word}-${index}`} className="inline-block align-bottom">
          <span aria-hidden="true" className="nsr-word inline-block">
            {word}
            {index < words.length - 1 ? "\u00A0" : ""}
          </span>
        </span>
      ))}
    </Tag>
  );
}

/**
 * Bidirectional scroll-triggered editorial stagger container coordinating child `[data-nsr-reveal]`
 * elements and nested `HeadlineWordReveal` with zero scroll-frame React re-renders.
 */
export function SectionStagger({
  children,
  className,
  immediate = false,
}: {
  children: ReactNode;
  className?: string;
  immediate?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const [scope, animateScope] = useAnimate();
  const ancestorVisible = useAncestorVisible(scope, immediate);
  const controlsRef = useRef<ReturnType<typeof animateScope> | null>(null);
  const runIdRef = useRef(0);
  const listenersRef = useRef(new Set<(action: RevealAction) => void>());
  const lastActionRef = useRef<RevealAction | null>(null);

  const subscribe = useCallback((listener: (action: RevealAction) => void) => {
    listenersRef.current.add(listener);
    if (lastActionRef.current) {
      listener(lastActionRef.current);
    }
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const [controller] = useState<RevealGroupController>(() => ({ subscribe }));

  const stopAndClear = useCallback((rootEl?: HTMLElement | null) => {
    runIdRef.current += 1;
    const controls = controlsRef.current;
    controlsRef.current = null;
    lastActionRef.current = null;
    if (!rootEl) {
      cancelControlsAndAnimations(controls, []);
      return;
    }
    const targets = rootEl.querySelectorAll("[data-nsr-reveal]");
    cancelControlsAndAnimations(controls, targets);
    targets.forEach((el) => setElementStyles(el, "", ""));
  }, []);

  const resetBlocksHidden = useCallback((rootEl: HTMLElement) => {
    runIdRef.current += 1;
    const controls = controlsRef.current;
    controlsRef.current = null;
    const action: RevealAction = { type: "reset" };
    lastActionRef.current = action;
    listenersRef.current.forEach((fn) => fn(action));

    const targets = rootEl.querySelectorAll("[data-nsr-reveal]");
    cancelControlsAndAnimations(controls, targets);
    targets.forEach((el) => setElementStyles(el, "0", "translateY(22px)"));
  }, []);

  const playBlocksEntrance = useCallback(
    (rootEl: HTMLElement, { keepOpaque }: { keepOpaque: boolean }) => {
      const action: RevealAction = { type: "play", keepOpaque };
      lastActionRef.current = action;
      listenersRef.current.forEach((fn) => fn(action));

      const targets = rootEl.querySelectorAll("[data-nsr-reveal]");
      if (targets.length === 0) return;

      runIdRef.current += 1;
      const runId = runIdRef.current;
      cancelControlsAndAnimations(controlsRef.current, targets);

      const itemStagger = Math.min(
        LANDING_TIMING.childStagger,
        LANDING_TIMING.maxListStaggerSpan / Math.max(1, targets.length - 1),
      );

      try {
        controlsRef.current = animateScope(
          "[data-nsr-reveal]",
          keepOpaque ? { opacity: 1, y: [18, 0] } : { opacity: [0, 1], y: [22, 0] },
          {
            duration: keepOpaque
              ? LANDING_TIMING.heroBlockDuration
              : LANDING_TIMING.sectionBlockDuration,
            delay: stagger(itemStagger, {
              startDelay: LANDING_TIMING.supportingDelay,
            }),
            ease: SCROLL_REVEAL_EASE,
          },
        );

        void controlsRef.current.then(() => {
          if (runId !== runIdRef.current) return;
          targets.forEach((el) => setElementStyles(el, "1", ""));
        });
      } catch {
        stopAndClear(rootEl);
      }
    },
    [animateScope, stopAndClear],
  );

  const { forceRevealIfNeeded } = useBidirectionalObserver({
    scope,
    immediate,
    ancestorVisible,
    prefersReduced,
    onPlay: playBlocksEntrance,
    onReset: resetBlocksHidden,
    onClearStyles: stopAndClear,
  });

  return (
    <RevealGroupContext.Provider value={controller}>
      <div ref={scope} onFocusCapture={forceRevealIfNeeded} className={className}>
        {children}
      </div>
    </RevealGroupContext.Provider>
  );
}

/**
 * Coordinated child item inside SectionStagger or bidirectional standalone card/callout reveal.
 * Renders a uniform semantic HTML element across SSR and client hydration (`"div"` or `"li"`).
 */
export function EditorialReveal({
  children,
  as = "div",
  className,
  delay = 0,
  standalone = false,
  immediate = false,
}: {
  children: ReactNode;
  as?: "div" | "li";
  className?: string;
  delay?: number;
  standalone?: boolean;
  immediate?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const [scope, animateScope] = useAnimate();
  const ancestorVisible = useAncestorVisible(scope, standalone && immediate);
  const controlsRef = useRef<ReturnType<typeof animateScope> | null>(null);
  const runIdRef = useRef(0);

  const stopAndClear = useCallback((targetEl?: HTMLElement | null) => {
    runIdRef.current += 1;
    const controls = controlsRef.current;
    controlsRef.current = null;
    cancelControlsAndAnimations(controls, [targetEl ?? null]);
    setElementStyles(targetEl ?? null, "", "");
  }, []);

  const resetStandaloneHidden = useCallback((targetEl: HTMLElement) => {
    runIdRef.current += 1;
    const controls = controlsRef.current;
    controlsRef.current = null;
    cancelControlsAndAnimations(controls, [targetEl]);
    setElementStyles(targetEl, "0", "translateY(26px) scale(0.982)");
  }, []);

  const playStandaloneEntrance = useCallback(
    (targetEl: HTMLElement, { keepOpaque }: { keepOpaque: boolean }) => {
      runIdRef.current += 1;
      const runId = runIdRef.current;
      cancelControlsAndAnimations(controlsRef.current, [targetEl]);

      if (keepOpaque) {
        setElementStyles(targetEl, "1", "");
        return;
      }

      try {
        controlsRef.current = animateScope(
          targetEl,
          { opacity: [0, 1], y: [26, 0], scale: [0.982, 1] },
          {
            duration: LANDING_TIMING.cardDuration,
            delay,
            ease: SCROLL_REVEAL_EASE,
          },
        );

        void controlsRef.current.then(() => {
          if (runId !== runIdRef.current) return;
          setElementStyles(targetEl, "1", "");
        });
      } catch {
        stopAndClear(targetEl);
      }
    },
    [animateScope, delay, stopAndClear],
  );

  const { forceRevealIfNeeded } = useBidirectionalObserver({
    scope,
    immediate,
    ancestorVisible,
    prefersReduced,
    enabled: standalone,
    onPlay: playStandaloneEntrance,
    onReset: resetStandaloneHidden,
    onClearStyles: stopAndClear,
  });

  const Tag = as;

  return (
    <Tag
      ref={standalone ? scope : undefined}
      onFocusCapture={standalone ? forceRevealIfNeeded : undefined}
      data-nsr-reveal={standalone ? undefined : "true"}
      className={className}
    >
      {children}
    </Tag>
  );
}

/**
 * Smoothly interpolates numeric figures when presets, factors, or sliders change.
 * Always honors reduced-motion immediately with zero lag.
 */
export function AnimatedValue({
  value,
  format,
  className,
}: {
  value: number;
  format: (n: number) => string;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    if (prefersReduced) {
      currentRef.current = value;
      return;
    }

    const controls = animate(currentRef.current, value, {
      duration: 0.45,
      ease: EDITORIAL_EASE,
      onUpdate: (latest) => {
        currentRef.current = latest;
        setDisplay(latest);
      },
    });

    return () => controls.stop();
  }, [value, prefersReduced]);

  return (
    <span className={cn("tabular-nums", className)}>{format(prefersReduced ? value : display)}</span>
  );
}
