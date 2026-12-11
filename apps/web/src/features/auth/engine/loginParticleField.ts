import * as THREE from "three";

export type LoginParticleLayer = 0 | 1 | 2 | 3 | 4;

export interface LoginParticleBuffers {
  count: number;
  positions: Float32Array;
  targets: Float32Array;
  params: Float32Array;
  colors: Float32Array;
  seeds: Float32Array;
}

export interface WebGLCapabilityResult {
  supported: boolean;
  reason: string | null;
}

/**
 * Coordinates mapped directly onto `Guided Family Financial Journey.png` (1536x1024)
 * in normalized WebGL UV space: x in [0, 1] left-to-right, y in [0, 1] bottom-to-top.
 */
export const ILLUSTRATION_ANCHORS = {
  shieldCrest: { x: 0.5, y: 0.61 },
  sunrise: { x: 0.602, y: 0.482 },
  cards: [
    { id: "growth", x: 0.298, y: 0.63 },
    { id: "planning", x: 0.262, y: 0.398 },
    { id: "policyLens", x: 0.698, y: 0.688 },
    { id: "advisor", x: 0.752, y: 0.452 },
  ],
} as const;

const CHAMPAGNE_GOLD = new THREE.Color("#D8B991");
const SUNRISE_GOLD = new THREE.Color("#F6DFBC");
const WARM_IVORY = new THREE.Color("#F7F1EB");
const MUTED_PLUM = new THREE.Color("#A87BA3");
const ROSE_CRIMSON = new THREE.Color("#B85873");

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getLoginParticleBudget(viewportWidth: number): number {
  if (viewportWidth < 640) return 700;
  if (viewportWidth < 1024) return 1150;
  return 1650;
}

export function detectWebGLCapability(): WebGLCapabilityResult {
  if (typeof document === "undefined") {
    return { supported: false, reason: "ssr" };
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext("experimental-webgl");

    if (!gl) {
      return { supported: false, reason: "webgl-unavailable" };
    }
    return { supported: true, reason: null };
  } catch {
    return { supported: false, reason: "webgl-error" };
  }
}

export function buildLoginParticleBuffers(budget: number): LoginParticleBuffers {
  const count = Math.max(120, Math.floor(budget));
  const positions = new Float32Array(count * 3);
  const targets = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count);

  const rand = createMulberry32(20261211);
  const tempColor = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    const ratio = i / count;
    const i3 = i * 3;
    const i4 = i * 4;
    seeds[i] = rand();

    let layer: LoginParticleLayer = 4;
    let ox = 0.5;
    let oy = 0.5;
    let oz = 0.0;
    let tx = 0.5;
    let ty = 0.5;

    if (ratio < 0.34) {
      // Layer 0: Golden S-curve pathway climbing toward the sunrise horizon
      layer = 0;
      oz = 0.1 + rand() * 0.25;
      params[i4 + 0] = rand();
      params[i4 + 1] = (rand() - 0.5) * 0.026;
      params[i4 + 2] = 0.055 + rand() * 0.045;
      params[i4 + 3] = 2.6 + rand() * 3.1;

      tempColor.copy(SUNRISE_GOLD).lerp(CHAMPAGNE_GOLD, rand() * 0.6);
      if (rand() > 0.72) tempColor.lerp(WARM_IVORY, 0.45);
    } else if (ratio < 0.6) {
      // Layer 1: Sweeping champagne-gold protective ellipse around sphere & family
      layer = 1;
      oz = (rand() - 0.5) * 0.35;
      params[i4 + 0] = rand();
      params[i4 + 1] = (rand() - 0.5) * 0.018;
      params[i4 + 2] = 0.04 + rand() * 0.032;
      params[i4 + 3] = 2.4 + rand() * 2.8;

      tempColor.copy(CHAMPAGNE_GOLD).lerp(WARM_IVORY, rand() * 0.35);
    } else if (ratio < 0.78) {
      // Layer 2: Feature card nodes (Growth, Planning, PolicyLens, Advisor) -> Shield crest streams
      layer = 2;
      const cards = ILLUSTRATION_ANCHORS.cards;
      const card = cards[i % cards.length]!;
      const jitterAngle = rand() * Math.PI * 2;
      const jitterR = rand() * 0.028;
      ox = card.x + Math.cos(jitterAngle) * jitterR;
      oy = card.y + Math.sin(jitterAngle) * jitterR;
      oz = 0.12 + rand() * 0.2;

      const shieldJitterAngle = rand() * Math.PI * 2;
      const shieldRadius = 0.045 + rand() * 0.035;
      tx = ILLUSTRATION_ANCHORS.shieldCrest.x + Math.cos(shieldJitterAngle) * shieldRadius;
      ty = ILLUSTRATION_ANCHORS.shieldCrest.y + Math.sin(shieldJitterAngle) * (shieldRadius * 1.15);

      params[i4 + 0] = rand();
      params[i4 + 1] = (rand() - 0.5) * 0.055;
      params[i4 + 2] = 0.07 + rand() * 0.045;
      params[i4 + 3] = 2.3 + rand() * 2.5;

      tempColor.copy(SUNRISE_GOLD).lerp(MUTED_PLUM, rand() * 0.28);
    } else if (ratio < 0.9) {
      // Layer 3: Gentle upward amber/ivory motes flanking family & base platform (keeps figures clear)
      layer = 3;
      const side = rand() > 0.5 ? 1 : -1;
      ox = 0.48 + side * (0.09 + rand() * 0.16);
      oy = 0.16 + rand() * 0.28;
      oz = -0.1 + rand() * 0.3;
      tx = ox + (rand() - 0.5) * 0.05;
      ty = oy + 0.16 + rand() * 0.14;

      params[i4 + 0] = rand();
      params[i4 + 1] = (rand() - 0.5) * 0.022;
      params[i4 + 2] = 0.038 + rand() * 0.03;
      params[i4 + 3] = 2.1 + rand() * 2.4;

      tempColor.copy(CHAMPAGNE_GOLD).lerp(ROSE_CRIMSON, rand() * 0.3);
    } else {
      // Layer 4: Outer deep-burgundy cosmic spatial bokeh dust
      layer = 4;
      ox = 0.06 + rand() * 0.88;
      oy = 0.1 + rand() * 0.82;
      oz = -0.45 + rand() * 0.9;
      tx = ox;
      ty = oy;

      params[i4 + 0] = rand();
      params[i4 + 1] = 0.015 + rand() * 0.02;
      params[i4 + 2] = 0.18 + rand() * 0.16;
      params[i4 + 3] = 2.0 + rand() * 2.6;

      tempColor.copy(MUTED_PLUM).lerp(CHAMPAGNE_GOLD, 0.35 + rand() * 0.4);
    }

    positions[i3 + 0] = ox;
    positions[i3 + 1] = oy;
    positions[i3 + 2] = oz;

    targets[i3 + 0] = tx;
    targets[i3 + 1] = ty;
    targets[i3 + 2] = layer;

    colors[i3 + 0] = tempColor.r;
    colors[i3 + 1] = tempColor.g;
    colors[i3 + 2] = tempColor.b;
  }

  return { count, positions, targets, params, colors, seeds };
}

export const LOGIN_PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uPixelRatio;
  uniform float uWidthScale;

  attribute vec3 aTarget;
  attribute vec4 aParams;
  attribute vec3 aColor;
  attribute float aSeed;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  vec2 sampleGoldenPathway(float p) {
    vec2 p0 = vec2(0.576, 0.228);
    vec2 p1 = vec2(0.668, 0.288);
    vec2 p2 = vec2(0.618, 0.352);
    vec2 p3 = vec2(0.656, 0.408);
    vec2 p4 = vec2(0.602, 0.482);

    float scaled = clamp(p, 0.0, 1.0) * 4.0;
    if (scaled < 1.0) return mix(p0, p1, smoothstep(0.0, 1.0, scaled));
    if (scaled < 2.0) return mix(p1, p2, smoothstep(0.0, 1.0, scaled - 1.0));
    if (scaled < 3.0) return mix(p2, p3, smoothstep(0.0, 1.0, scaled - 2.0));
    return mix(p3, p4, smoothstep(0.0, 1.0, scaled - 3.0));
  }

  void main() {
    float layer = aTarget.z;
    float tOffset = aParams.x;
    float radialJitter = aParams.y;
    float speed = aParams.z;
    float baseSize = aParams.w;

    vec2 uv = position.xy;
    float depth = position.z;
    float lifeAlpha = 1.0;
    float sizeScale = 1.0;

    if (layer < 0.5) {
      // Layer 0: Golden S-curve pathway rising into the sunrise horizon
      float p = fract(tOffset + uTime * speed);
      vec2 road = sampleGoldenPathway(p);
      float roadHalfWidth = mix(1.0, 0.38, p);
      float wave = sin(uTime * 1.4 + aSeed * 18.0) * 0.005 * roadHalfWidth;
      uv = vec2(road.x + radialJitter * roadHalfWidth + wave, road.y + cos(p * 12.0 + aSeed * 9.0) * 0.004);
      lifeAlpha = smoothstep(0.0, 0.14, p) * (1.0 - smoothstep(0.76, 1.0, p)) * 0.72;
      sizeScale = mix(1.12, 0.48, p);
    } else if (layer < 1.5) {
      // Layer 1: Sweeping tilted champagne orbital ribbon around family & sphere
      float angle = (tOffset + uTime * speed) * 6.2831853;
      float rx = 0.362 + radialJitter;
      float ry = 0.238 + radialJitter * 0.65;
      float cx = cos(angle) * rx;
      float cy = sin(angle) * ry;
      float tilt = 0.085;
      float ct = cos(tilt);
      float st = sin(tilt);
      vec2 rotated = vec2(cx * ct - cy * st, cx * st + cy * ct);
      uv = vec2(0.50, 0.445) + rotated;
      // Front sweep brightest, upper shield arc softly luminous
      float frontArc = smoothstep(0.45, -0.45, sin(angle));
      lifeAlpha = mix(0.28, 0.68, frontArc);
      depth = cos(angle) * 0.2 + 0.15;
      sizeScale = mix(0.78, 1.10, frontArc);
    } else if (layer < 2.5) {
      // Layer 2: Energy pulses gliding from the 4 surrounding nodes toward the Shield crest
      float p = fract(tOffset + uTime * speed);
      vec2 diff = aTarget.xy - position.xy;
      vec2 perp = vec2(-diff.y, diff.x);
      float arc = sin(p * 3.14159265) * radialJitter;
      uv = mix(position.xy, aTarget.xy, smoothstep(0.0, 1.0, p)) + perp * arc;
      lifeAlpha = smoothstep(0.0, 0.16, p) * (1.0 - smoothstep(0.78, 1.0, p)) * 0.72;
      sizeScale = mix(1.02, 0.76, p);
    } else if (layer < 3.5) {
      // Layer 3: Buoyant embers ascending beside family & foreground platform
      float p = fract(tOffset + uTime * speed);
      uv = mix(position.xy, aTarget.xy, p);
      uv.x += sin(uTime * 1.15 + aSeed * 14.0) * radialJitter;
      lifeAlpha = smoothstep(0.0, 0.22, p) * (1.0 - smoothstep(0.7, 1.0, p)) * 0.44;
      sizeScale = mix(0.85, 0.55, p);
    } else {
      // Layer 4: Outer deep atmospheric cosmic dust drifting softly with depth parallax
      float driftX = sin(uTime * speed + aSeed * 12.0) * radialJitter;
      float driftY = cos(uTime * speed * 0.85 + aSeed * 9.0) * radialJitter;
      uv = position.xy + vec2(driftX, driftY);
      float breathe = 0.5 + 0.5 * sin(uTime * 0.9 + aSeed * 17.0);
      lifeAlpha = mix(0.16, 0.36, breathe);
      sizeScale = mix(0.7, 1.0, breathe);
    }

    // Gentle cursor-responsive spatial parallax scaled by particle depth
    vec2 parallax = uPointer * (0.004 + (depth + 0.45) * 0.011);
    vec2 finalUv = uv + parallax;

    float glintGate = step(0.84, fract(aSeed * 19.73));
    float glintPulse = 0.5 + 0.5 * sin(uTime * 2.2 + aSeed * 31.0);
    vSparkle = glintGate * pow(glintPulse, 2.0);
    vColor = aColor;
    vAlpha = clamp(lifeAlpha, 0.0, 0.85);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(finalUv, depth, 1.0);
    gl_PointSize = clamp(baseSize * sizeScale * uWidthScale * uPixelRatio * (1.0 + vSparkle * 0.35), 1.5, 16.0);
  }
`;

export const LOGIN_PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float halo = smoothstep(0.5, 0.08, dist);
    float pin = max(0.0, 1.0 - dist * 3.4);
    float hotCore = pin * pin;

    vec3 glowColor = mix(vColor, vec3(1.0, 0.96, 0.86), hotCore * (0.42 + vSparkle * 0.35));
    float alpha = (halo * 0.72 + hotCore * 0.38) * vAlpha;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(glowColor, clamp(alpha, 0.0, 0.92));
  }
`;
