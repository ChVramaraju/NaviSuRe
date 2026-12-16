import gsap from "gsap";

export type IntroSceneId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface IntroAnimationState {
  scene: IntroSceneId;
  fadeIn: number;
  connect: number;
  lineOpacity: number;
  guide: number;
  assemble: number;
  revealOpacity: number;
  revealSweep: number;
  scatter: number;
  overlayOpacity: number;
}

export const INTRO_TOTAL_DURATION_SECONDS = 19.0;
export const INTRO_FINAL_HOLD_SECONDS = 5.2; // 12.5s -> 17.7s uninterrupted brand hold

export function createInitialIntroState(): IntroAnimationState {
  return {
    scene: 1,
    fadeIn: 0,
    connect: 0,
    lineOpacity: 0,
    guide: 0,
    assemble: 0,
    revealOpacity: 0,
    revealSweep: 0,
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
    .to(state, { fadeIn: 1, duration: 1.8, ease: "power2.out" }, 0)

    // Scene 2 (2.0s - 4.8s, 25% slower pacing): Pentagon Constellation Network
    .call(
      () => {
        state.scene = 2;
        callbacks.onSceneChange?.(2);
      },
      undefined,
      2.0,
    )
    .to(state, { connect: 1, duration: 2.8, ease: "power2.inOut" }, 2.0)
    .to(state, { lineOpacity: 0.64, duration: 1.2, ease: "sine.inOut" }, 2.2)

    // Scene 3 (4.5s - 7.8s, 25% slower pacing): Sculpted 3D Heraldic Shield & Ascending S-Curve Highway
    .call(
      () => {
        state.scene = 3;
        callbacks.onSceneChange?.(3);
      },
      undefined,
      4.5,
    )
    .to(state, { lineOpacity: 0, duration: 1.0, ease: "sine.out" }, 4.3)
    .to(state, { guide: 1, duration: 3.3, ease: "power2.inOut" }, 4.5)

    // Scene 4 (7.4s - 10.8s, 25% slower pacing): Cohesive Helical Ribbon Convergence
    .call(
      () => {
        state.scene = 4;
        callbacks.onSceneChange?.(4);
      },
      undefined,
      7.4,
    )
    .to(state, { assemble: 0.76, duration: 3.4, ease: "power2.inOut" }, 7.4)

    // Scene 5 (10.8s - 12.5s): Precision Particle Lock into Complete Image 2 Identity
    .call(
      () => {
        state.scene = 5;
        callbacks.onSceneChange?.(5);
      },
      undefined,
      10.8,
    )
    .to(state, { assemble: 1.0, duration: 1.7, ease: "power3.out" }, 10.8)

    // Scene 6 (12.5s - 17.7s): Settled Particle Lock converts seamlessly to Borderless Original Logo & Title Hold
    .call(
      () => {
        state.scene = 6;
        callbacks.onSceneChange?.(6);
      },
      undefined,
      12.5,
    )
    .to(state, { revealSweep: 1, duration: 1.4, ease: "power2.out" }, 12.7)
    .to(state, { revealOpacity: 1, duration: 1.35, ease: "power2.inOut" }, 12.95)

    // Scene 7 (17.7s - 19.0s): Direct Smooth Dissolve into Landing Page
    .call(
      () => {
        state.scene = 7;
        callbacks.onSceneChange?.(7);
      },
      undefined,
      17.7,
    )
    .to(state, { revealOpacity: 0, duration: 0.95, ease: "power2.inOut" }, 17.7)
    .to(state, { scatter: 1, overlayOpacity: 0, duration: 1.3, ease: "power2.inOut" }, 17.7);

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
