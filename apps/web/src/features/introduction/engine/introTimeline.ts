import gsap from "gsap";

export type IntroSceneId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface IntroAnimationState {
  scene: IntroSceneId;
  fadeIn: number;
  connect: number;
  lineOpacity: number;
  guide: number;
  assemble: number;
  scatter: number;
  overlayOpacity: number;
}

export const INTRO_TOTAL_DURATION_SECONDS = 16.4;
export const INTRO_FINAL_HOLD_SECONDS = 5.2; // 10.0s -> 15.2s uninterrupted particle-only brand hold

export function createInitialIntroState(): IntroAnimationState {
  return {
    scene: 1,
    fadeIn: 0,
    connect: 0,
    lineOpacity: 0,
    guide: 0,
    assemble: 0,
    scatter: 0,
    overlayOpacity: 1,
  };
}

export interface IntroTimelineController {
  timeline: gsap.core.Timeline;
  skip: () => void;
  dispose: () => void;
}

export function createIntroTimeline(
  state: IntroAnimationState,
  callbacks: {
    onSceneChange?: (scene: IntroSceneId) => void;
    onComplete: () => void;
  },
): IntroTimelineController {
  let completed = false;
  const finishOnce = () => {
    if (completed) return;
    completed = true;
    callbacks.onComplete();
  };

  const tl = gsap.timeline({
    onComplete: finishOnce,
  });

  // Scene 1 (0.0s - 1.8s): Organic curl-noise emergence
  tl.call(() => {
    state.scene = 1;
    callbacks.onSceneChange?.(1);
  })
    .to(state, { fadeIn: 1, duration: 1.4, ease: "power2.out" }, 0)

    // Scene 2 (1.6s - 3.8s, overlapping): Family & Financial Connections
    .call(
      () => {
        state.scene = 2;
        callbacks.onSceneChange?.(2);
      },
      undefined,
      1.6,
    )
    .to(state, { connect: 1, duration: 2.2, ease: "sine.inOut" }, 1.6)
    .to(state, { lineOpacity: 0.4, duration: 1.0, ease: "sine.inOut" }, 1.8)

    // Scene 3 (3.6s - 6.2s, overlapping): Protection Shield & Ascending Guidance Path
    .call(
      () => {
        state.scene = 3;
        callbacks.onSceneChange?.(3);
      },
      undefined,
      3.6,
    )
    .to(state, { lineOpacity: 0, duration: 0.8, ease: "sine.out" }, 3.3)
    .to(state, { guide: 1, duration: 2.6, ease: "sine.inOut" }, 3.6)

    // Scene 4 (5.9s - 8.6s, overlapping): Sweeping 3D Helical Convergence
    .call(
      () => {
        state.scene = 4;
        callbacks.onSceneChange?.(4);
      },
      undefined,
      5.9,
    )
    .to(state, { assemble: 0.72, duration: 2.7, ease: "sine.inOut" }, 5.9)

    // Scene 5 (8.6s - 10.0s): Precision Particle Lock into Complete Image 2 Identity
    .call(
      () => {
        state.scene = 5;
        callbacks.onSceneChange?.(5);
      },
      undefined,
      8.6,
    )
    .to(state, { assemble: 1.0, duration: 1.4, ease: "power2.out" }, 8.6)

    // Scene 6 (10.0s - 15.2s): Complete Particle-Only Final Hold (full 5.2 uninterrupted seconds on dark stage)
    .call(
      () => {
        state.scene = 6;
        callbacks.onSceneChange?.(6);
      },
      undefined,
      10.0,
    )

    // Scene 7 (15.2s - 16.4s): Direct Particle Dissolve into Landing Page
    .call(
      () => {
        state.scene = 7;
        callbacks.onSceneChange?.(7);
      },
      undefined,
      15.2,
    )
    .to(state, { scatter: 1, overlayOpacity: 0, duration: 1.2, ease: "power2.inOut" }, 15.2);

  return {
    timeline: tl,
    skip: () => {
      tl.kill();
      state.overlayOpacity = 0;
      finishOnce();
    },
    dispose: () => {
      tl.kill();
    },
  };
}
