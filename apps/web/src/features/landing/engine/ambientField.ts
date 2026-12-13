import { APPROVED_DARK_THEME_TOKENS, LIGHT_THEME_TOKENS } from "@navisure/design-tokens";

export type AmbientGlyphKind = "shield" | "compass" | "family" | "assurance" | "highlight";
export type AmbientToneKind = "primary" | "secondary" | "accent" | "ink";
export type AmbientSizeTier = "primary" | "secondary" | "highlight";

export interface AmbientBudget {
  nodeCount: number;
  splineCount: number;
  maxConnections: number;
  maxRipples: number;
  connectionDistance: number;
  pointerRadius: number;
  dprCap: number;
}

export interface AmbientPalette {
  mode: "light" | "dark";
  background: string;
  primary: string;
  secondary: string;
  accent: string;
  elevated: string;
  ink: string;
  glyphStrokes: Record<AmbientGlyphKind, string>;
  glyphFills: Record<AmbientGlyphKind, string>;
  glyphAccents: Record<AmbientGlyphKind, string>;
  splineAlphas: [number, number];
  nodeAlphaRange: [number, number];
  connectionAlpha: number;
  rippleAlpha: number;
  washColors: [string, string];
}

export interface AmbientNode {
  nx: number;
  ny: number;
  layer: 0 | 1 | 2;
  tier: AmbientSizeTier;
  phaseX: number;
  phaseY: number;
  speed: number;
  glyph: AmbientGlyphKind;
  glyphSize: number;
  baseAngle: number;
  rotationSpeed: number;
  tone: AmbientToneKind;
  isLuminous: boolean;
}

export interface GuidanceSpline {
  baseYRatio: number;
  amplitude: number;
  frequency: number;
  phase: number;
  speed: number;
  layer: 0 | 1 | 2;
  tone: "accent" | "primary" | "secondary";
  lineWidth: number;
}

export interface AmbientRipple {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
  tone: "accent" | "primary";
}

export interface ProjectedNode {
  x: number;
  y: number;
  layer: 0 | 1 | 2;
  tier: AmbientSizeTier;
  glyph: AmbientGlyphKind;
  glyphSize: number;
  angle: number;
  tone: AmbientToneKind;
  isLuminous: boolean;
  proximity: number;
}

export interface AmbientGlyphSprite {
  canvas: HTMLCanvasElement;
  drawSpanFactor: number;
}

export interface AmbientGlyphAtlas {
  getSprite: (
    glyph: AmbientGlyphKind,
    tier: AmbientSizeTier,
    glow: boolean,
  ) => AmbientGlyphSprite | null;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function selectAmbientBudget(
  viewportWidth: number,
  hardwareConcurrency = 4,
): AmbientBudget {
  if (viewportWidth < 768 || hardwareConcurrency <= 2) {
    return {
      nodeCount: 44,
      splineCount: 4,
      maxConnections: 34,
      maxRipples: 3,
      connectionDistance: 120,
      pointerRadius: 135,
      dprCap: 1.75,
    };
  }
  if (viewportWidth < 1200 || hardwareConcurrency <= 4) {
    return {
      nodeCount: 58,
      splineCount: 4,
      maxConnections: 50,
      maxRipples: 4,
      connectionDistance: 145,
      pointerRadius: 155,
      dprCap: 2,
    };
  }
  return {
    nodeCount: 76,
    splineCount: 5,
    maxConnections: 66,
    maxRipples: 5,
    connectionDistance: 162,
    pointerRadius: 180,
    dprCap: 2,
  };
}

export function hexToRgba(hexOrColor: string, alpha: number): string {
  const cleaned = hexOrColor.trim();
  if (!cleaned.startsWith("#")) {
    return cleaned;
  }
  const hex = cleaned.slice(1);
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : hex;
  if (full.length !== 6) {
    return cleaned;
  }
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function readToken(styles: CSSStyleDeclaration | null, varName: string, fallback: string): string {
  const raw = styles?.getPropertyValue(varName).trim();
  return raw && raw.length > 0 ? raw : fallback;
}

export function resolveAmbientPalette(root?: HTMLElement | null): AmbientPalette {
  const target = root ?? (typeof document !== "undefined" ? document.documentElement : null);
  const isDark = Boolean(
    target && (target.dataset.theme === "dark" || target.classList.contains("dark")),
  );
  const defaults = isDark ? APPROVED_DARK_THEME_TOKENS : LIGHT_THEME_TOKENS;
  const styles =
    target && typeof window !== "undefined" && typeof window.getComputedStyle === "function"
      ? window.getComputedStyle(target)
      : null;

  const background = readToken(styles, "--nsr-bg", defaults.background);
  const primary = readToken(styles, "--nsr-primary", defaults.primary);
  const secondary = readToken(styles, "--nsr-secondary", defaults.secondary);
  const accent = readToken(styles, "--nsr-accent", defaults.accent);
  const elevated = readToken(styles, "--nsr-elevated", defaults.elevated);
  const ink = readToken(styles, "--nsr-text", defaults.textPrimary);

  if (isDark) {
    return {
      mode: "dark",
      background,
      primary,
      secondary,
      accent,
      elevated,
      ink,
      glyphStrokes: {
        shield: "#B86E82",
        compass: accent,
        family: "#C7A7C1",
        assurance: "#E5C8A3",
        highlight: "#E5C8A3",
      },
      glyphFills: {
        shield: hexToRgba(primary, 0.28),
        compass: hexToRgba(accent, 0.24),
        family: hexToRgba("#C7A7C1", 0.34),
        assurance: hexToRgba("#2A2124", 0.72),
        highlight: ink,
      },
      glyphAccents: {
        shield: "#E5C8A3",
        compass: ink,
        family: accent,
        assurance: accent,
        highlight: accent,
      },
      splineAlphas: [0.24, 0.16],
      nodeAlphaRange: [0.54, 0.94],
      connectionAlpha: 0.17,
      rippleAlpha: 0.17,
      washColors: [hexToRgba(primary, 0.1), hexToRgba(secondary, 0.09)],
    };
  }

  // Light Mode: deepened bronze-champagne (#8F6638, derived from Champagne Gold) + Deep Burgundy (#713B4A)
  // + Muted Plum (#80617C) + Warm Espresso (#463A39) ensure crisp glyph legibility against #F7F1EB Warm Ivory.
  return {
    mode: "light",
    background,
    primary,
    secondary,
    accent,
    elevated,
    ink,
    glyphStrokes: {
      shield: primary,
      compass: "#8F6638",
      family: secondary,
      assurance: ink,
      highlight: "#8F6638",
    },
    glyphFills: {
      shield: hexToRgba(primary, 0.2),
      compass: hexToRgba(accent, 0.38),
      family: hexToRgba(secondary, 0.28),
      assurance: hexToRgba(elevated, 0.52),
      highlight: "#8F6638",
    },
    glyphAccents: {
      shield: "#8F6638",
      compass: primary,
      family: primary,
      assurance: primary,
      highlight: accent,
    },
    splineAlphas: [0.3, 0.18],
    nodeAlphaRange: [0.58, 0.92],
    connectionAlpha: 0.15,
    rippleAlpha: 0.15,
    washColors: [hexToRgba(accent, 0.13), hexToRgba(elevated, 0.22)],
  };
}

const SEMANTIC_GLYPHS: readonly Exclude<AmbientGlyphKind, "highlight">[] = [
  "shield",
  "compass",
  "family",
  "assurance",
];

const GLYPH_TONE_MAP: Record<AmbientGlyphKind, AmbientToneKind> = {
  shield: "primary",
  compass: "accent",
  family: "secondary",
  assurance: "ink",
  highlight: "accent",
};

/**
 * Generates an art-directed, non-repetitive distribution of independent miniature semantic glyphs
 * calibrated for either landscape desktop/laptop or tall portrait tablet/mobile aspect ratios.
 */
export function createAmbientNodes(count: number, aspectRatio = 16 / 9): AmbientNode[] {
  const rand = seededRandom(20261211);
  const nodes: AmbientNode[] = [];

  // Aspect-matched stratified cells keep spacing natural on both 16:9 desktop and 390x844 mobile
  const safeAspect = Math.max(0.42, Math.min(2.4, aspectRatio));
  const cols = Math.max(4, Math.round(Math.sqrt(count * safeAspect)));
  const rows = Math.max(4, Math.ceil(count / cols));

  // Build non-repeating shuffled semantic assignments (~42% primary, ~38% secondary, ~20% micro highlights)
  const assignments: Array<{ glyph: AmbientGlyphKind; tier: AmbientSizeTier }> = [];
  for (let i = 0; i < count; i++) {
    if (i % 5 === 4) {
      assignments.push({ glyph: "highlight", tier: "highlight" });
    } else {
      const glyph = SEMANTIC_GLYPHS[i % SEMANTIC_GLYPHS.length]!;
      const tier: AmbientSizeTier = i % 2 === 0 ? "primary" : "secondary";
      assignments.push({ glyph, tier });
    }
  }
  for (let i = assignments.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = assignments[i]!;
    assignments[i] = assignments[j]!;
    assignments[j] = tmp;
  }

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const staggerOffset = row % 2 === 1 ? 0.16 : -0.06;
    const nx = Math.min(0.95, Math.max(0.05, (col + 0.18 + staggerOffset + rand() * 0.64) / cols));
    const ny = Math.min(0.95, Math.max(0.05, (row + 0.16 + rand() * 0.68) / rows));

    const { glyph, tier } = assignments[i]!;
    const layer: 0 | 1 | 2 = tier === "primary" ? 2 : tier === "secondary" ? 1 : 0;

    // Approved V2 legibility targets: Primary 7.2-9.8px, Secondary 4.6-6.8px, Micro highlights 1.6-2.4px
    let glyphSize: number;
    if (tier === "highlight") {
      glyphSize = 1.6 + rand() * 0.8;
    } else if (tier === "secondary") {
      glyphSize = 4.6 + rand() * 2.2;
    } else {
      glyphSize = 7.2 + rand() * 2.6;
    }

    nodes.push({
      nx,
      ny,
      layer,
      tier,
      phaseX: rand() * Math.PI * 2,
      phaseY: rand() * Math.PI * 2,
      speed: 0.2 + rand() * 0.24,
      glyph,
      glyphSize: Number(glyphSize.toFixed(2)),
      baseAngle: (rand() - 0.5) * 0.58,
      rotationSpeed: (rand() - 0.5) * 0.14,
      tone: GLYPH_TONE_MAP[glyph],
      isLuminous: tier !== "secondary" || i % 3 === 0,
    });
  }

  return nodes;
}

export function createGuidanceSplines(count: number): GuidanceSpline[] {
  const specs: GuidanceSpline[] = [
    {
      baseYRatio: 0.2,
      amplitude: 32,
      frequency: 1.35,
      phase: 0.4,
      speed: 0.28,
      layer: 0,
      tone: "secondary",
      lineWidth: 1.0,
    },
    {
      baseYRatio: 0.41,
      amplitude: 40,
      frequency: 1.65,
      phase: 1.5,
      speed: 0.34,
      layer: 1,
      tone: "accent",
      lineWidth: 1.2,
    },
    {
      baseYRatio: 0.63,
      amplitude: 36,
      frequency: 1.25,
      phase: 2.9,
      speed: 0.25,
      layer: 2,
      tone: "primary",
      lineWidth: 1.1,
    },
    {
      baseYRatio: 0.8,
      amplitude: 28,
      frequency: 1.85,
      phase: 4.1,
      speed: 0.31,
      layer: 1,
      tone: "accent",
      lineWidth: 0.95,
    },
    {
      baseYRatio: 0.52,
      amplitude: 48,
      frequency: 1.1,
      phase: 5.2,
      speed: 0.21,
      layer: 0,
      tone: "primary",
      lineWidth: 0.85,
    },
  ];
  return specs.slice(0, count);
}

const LAYER_PARALLAX = [6, 13, 21] as const;
const SCROLL_PARALLAX = [0.025, 0.055, 0.09] as const;

export function projectAmbientNode(
  node: AmbientNode,
  params: {
    width: number;
    height: number;
    time: number;
    pointerNormX: number;
    pointerNormY: number;
    pointerScreenX: number;
    pointerScreenY: number;
    pointerActive: boolean;
    pointerRadius: number;
    scrollY: number;
  },
): ProjectedNode {
  const driftAmpX = 11 + node.layer * 7;
  const driftAmpY = 9 + node.layer * 6;
  const driftX = Math.sin(params.time * node.speed + node.phaseX) * driftAmpX;
  const driftY = Math.cos(params.time * (node.speed * 0.87) + node.phaseY) * driftAmpY;

  const parallaxScale = LAYER_PARALLAX[node.layer];
  const parallaxX = params.pointerNormX * parallaxScale;
  const parallaxY = params.pointerNormY * parallaxScale;

  const rawScrollOffset = (params.scrollY * SCROLL_PARALLAX[node.layer]) % (params.height + 120);
  let y = node.ny * params.height + driftY + parallaxY - rawScrollOffset;
  if (y < -60) y += params.height + 120;
  if (y > params.height + 60) y -= params.height + 120;

  let x = node.nx * params.width + driftX + parallaxX;
  let angle = node.baseAngle + params.time * node.rotationSpeed;
  let proximity = 0;

  if (params.pointerActive) {
    const dx = x - params.pointerScreenX;
    const dy = y - params.pointerScreenY;
    const distSq = dx * dx + dy * dy;
    const rSq = params.pointerRadius * params.pointerRadius;
    if (distSq > 0.001 && distSq < rSq) {
      const dist = Math.sqrt(distSq);
      proximity = 1 - dist / params.pointerRadius;
      const easePush = proximity * proximity * (14 + node.layer * 4);
      x += (dx / dist) * easePush;
      y += (dy / dist) * easePush;
      angle += proximity * 0.24;
    }
  }

  return {
    x,
    y,
    layer: node.layer,
    tier: node.tier,
    glyph: node.glyph,
    glyphSize: node.glyphSize,
    angle,
    tone: node.tone,
    isLuminous: node.isLuminous,
    proximity,
  };
}

/**
 * Renders one refined miniature semantic glyph centered at `(cx, cy)`.
 * Designed specifically for clean silhouette legibility at 4.6-9.8px CSS size without circular dot washout.
 */
export function drawMinimalJewelGlyph(
  ctx: CanvasRenderingContext2D,
  params: {
    glyph: AmbientGlyphKind;
    cx: number;
    cy: number;
    size: number;
    angle: number;
    palette: AmbientPalette;
    alpha: number;
    withGlow: boolean;
  },
): void {
  const { glyph, cx, cy, size, angle, palette, alpha, withGlow } = params;
  const isDark = palette.mode === "dark";
  const strokeCol = palette.glyphStrokes[glyph];
  const fillCol = palette.glyphFills[glyph];
  const accentCol = palette.glyphAccents[glyph];
  const s = size * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  if (angle !== 0 && typeof ctx.rotate === "function") {
    ctx.rotate(angle);
  }
  ctx.globalAlpha = alpha;

  if (glyph === "highlight") {
    if (withGlow && typeof ctx.createRadialGradient === "function") {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.1);
      g.addColorStop(0, hexToRgba(accentCol, isDark ? 0.38 : 0.2));
      g.addColorStop(1, hexToRgba(accentCol, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, s * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.15);
    ctx.lineTo(s * 0.65, 0);
    ctx.lineTo(0, s * 1.15);
    ctx.lineTo(-s * 0.65, 0);
    ctx.closePath();
    ctx.fillStyle = strokeCol;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Calibrated visible hairline weight: keeps silhouettes sharp at 5-9.8px without blurring
  const strokeW = Math.max(0.75, size * 0.105);
  ctx.strokeStyle = strokeCol;
  ctx.fillStyle = fillCol;
  ctx.lineWidth = strokeW;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (glyph === "shield") {
    // Broad recognizable heraldic kite shield + beveled crown + clean central meridian needle (no circular dot)
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.02);
    ctx.lineTo(s * 0.88, -s * 0.68);
    ctx.lineTo(s * 0.78, s * 0.16);
    ctx.lineTo(0, s * 1.06);
    ctx.lineTo(-s * 0.78, s * 0.16);
    ctx.lineTo(-s * 0.88, -s * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle upper chevron facet & vertical meridian rib for unmistakable shield symmetry
    ctx.beginPath();
    ctx.moveTo(-s * 0.48, -s * 0.38);
    ctx.lineTo(0, -s * 0.12);
    ctx.lineTo(s * 0.48, -s * 0.38);
    ctx.moveTo(0, -s * 0.56);
    ctx.lineTo(0, s * 0.66);
    ctx.strokeStyle = hexToRgba(accentCol, isDark ? 0.76 : 0.56);
    ctx.lineWidth = Math.max(0.55, strokeW * 0.68);
    ctx.stroke();
  } else if (glyph === "compass") {
    // Slender directional 4-point navigational needle (tall north spire, asymmetric east/west blades, shorter tail)
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.24);
    ctx.lineTo(s * 0.3, -s * 0.12);
    ctx.lineTo(s * 0.64, 0);
    ctx.lineTo(s * 0.24, s * 0.16);
    ctx.lineTo(0, s * 0.96);
    ctx.lineTo(-s * 0.24, s * 0.16);
    ctx.lineTo(-s * 0.64, 0);
    ctx.lineTo(-s * 0.3, -s * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lit right directional bevel facet + cross intersection axis (clearly a compass needle, not a generic star)
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.2);
    ctx.lineTo(s * 0.28, -s * 0.11);
    ctx.lineTo(0, s * 0.92);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(strokeCol, isDark ? 0.55 : 0.42);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -s * 1.15);
    ctx.lineTo(0, s * 0.88);
    ctx.strokeStyle = hexToRgba(accentCol, isDark ? 0.72 : 0.48);
    ctx.lineWidth = Math.max(0.5, strokeW * 0.6);
    ctx.stroke();
  } else if (glyph === "family") {
    // Three distinct geometric human figures: tall left parent, sheltered center child, right adult + cradle arc
    // Open protective cradle base arc
    ctx.beginPath();
    ctx.moveTo(-s * 0.94, s * 0.56);
    if (typeof ctx.quadraticCurveTo === "function") {
      ctx.quadraticCurveTo(0, s * 1.06, s * 0.94, s * 0.56);
    } else {
      ctx.lineTo(0, s * 0.92);
      ctx.lineTo(s * 0.94, s * 0.56);
    }
    ctx.strokeStyle = hexToRgba(accentCol, isDark ? 0.8 : 0.64);
    ctx.lineWidth = Math.max(0.6, strokeW * 0.82);
    ctx.stroke();

    // Geometric torso silhouettes with clear breathing gap under each head
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = fillCol;
    ctx.lineWidth = Math.max(0.55, strokeW * 0.75);

    // Left parent torso (tallest)
    ctx.beginPath();
    ctx.moveTo(-s * 0.56, -s * 0.14);
    ctx.lineTo(-s * 0.34, s * 0.5);
    ctx.lineTo(-s * 0.78, s * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right parent torso (medium-tall)
    ctx.beginPath();
    ctx.moveTo(s * 0.56, -s * 0.04);
    ctx.lineTo(s * 0.76, s * 0.5);
    ctx.lineTo(s * 0.36, s * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center child torso (smaller & nestled between parents)
    ctx.beginPath();
    ctx.moveTo(0, s * 0.16);
    ctx.lineTo(s * 0.22, s * 0.58);
    ctx.lineTo(-s * 0.22, s * 0.58);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(accentCol, isDark ? 0.52 : 0.38);
    ctx.fill();
    ctx.stroke();

    // Separated clear circular heads (hierarchical sizes: left > right > child)
    ctx.fillStyle = strokeCol;
    const heads: Array<[number, number, number]> = [
      [-s * 0.56, -s * 0.54, Math.max(0.65, s * 0.19)],
      [0, -s * 0.18, Math.max(0.55, s * 0.15)],
      [s * 0.56, -s * 0.44, Math.max(0.6, s * 0.17)],
    ];
    for (const [hx, hy, hr] of heads) {
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Assurance policy folio: slender proportion, folded dog-ear corner, crisp contrasting check accent
    const w = s * 0.7;
    const h = s * 0.96;
    const cut = s * 0.42;

    ctx.beginPath();
    ctx.moveTo(-w, -h);
    ctx.lineTo(w - cut, -h);
    ctx.lineTo(w, -h + cut);
    ctx.lineTo(w, h);
    ctx.lineTo(-w, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dog-ear corner fold lines
    ctx.beginPath();
    ctx.moveTo(w - cut, -h);
    ctx.lineTo(w - cut, -h + cut);
    ctx.lineTo(w, -h + cut);
    ctx.lineWidth = Math.max(0.5, strokeW * 0.65);
    ctx.stroke();

    // Distinct contrasting verification check mark integrated inside lower folio body
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, s * 0.12);
    ctx.lineTo(-w * 0.08, s * 0.46);
    ctx.lineTo(w * 0.52, -s * 0.22);
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = Math.max(0.75, strokeW * 0.98);
    ctx.stroke();
  }

  ctx.restore();
}

const ALL_GLYPHS: readonly AmbientGlyphKind[] = [
  "shield",
  "compass",
  "family",
  "assurance",
  "highlight",
];

const TIER_ATLAS_CONFIG: Record<AmbientSizeTier, { logicalBox: number; drawSpanFactor: number }> = {
  primary: { logicalBox: 24, drawSpanFactor: 2.4 }, // ~10px logical glyph -> drawn 7.2-9.8px
  secondary: { logicalBox: 18, drawSpanFactor: 2.5 }, // ~7.2px logical glyph -> drawn 4.6-6.8px
  highlight: { logicalBox: 10, drawSpanFactor: 3.0 }, // ~3.3px logical glint -> drawn 1.6-2.4px
};

/**
 * Pre-renders reusable 2-tier Hi-DPI offscreen sprites matched closely to actual rendered CSS sizes
 * so downscaling never blurs fine shield, compass, family, or policy-folio details.
 */
export function createAmbientGlyphAtlas(
  palette: AmbientPalette,
  dpr = 2,
): AmbientGlyphAtlas | null {
  if (typeof document === "undefined") {
    return null;
  }

  const sprites = new Map<string, AmbientGlyphSprite>();
  const scale = Math.max(2, Math.min(3, Math.ceil(dpr)));

  const tiers: readonly AmbientSizeTier[] = ["primary", "secondary", "highlight"];
  for (const tier of tiers) {
    const { logicalBox, drawSpanFactor } = TIER_ATLAS_CONFIG[tier];
    const glyphPx = logicalBox / drawSpanFactor;

    for (const glyph of ALL_GLYPHS) {
      if (tier === "highlight" && glyph !== "highlight") continue;
      if (tier !== "highlight" && glyph === "highlight") continue;

      for (const glow of [false, true] as const) {
        const offscreen = document.createElement("canvas");
        let octx: CanvasRenderingContext2D | null = null;
        try {
          octx = offscreen.getContext("2d");
        } catch {
          octx = null;
        }
        if (!octx || typeof octx.quadraticCurveTo !== "function") {
          sprites.clear();
          return null;
        }

        offscreen.width = logicalBox * scale;
        offscreen.height = logicalBox * scale;
        if (typeof octx.setTransform === "function") {
          octx.setTransform(scale, 0, 0, scale, 0, 0);
        }

        drawMinimalJewelGlyph(octx, {
          glyph,
          cx: logicalBox * 0.5,
          cy: logicalBox * 0.5,
          size: glyphPx,
          angle: 0,
          palette,
          alpha: 1,
          withGlow: glow,
        });

        sprites.set(`${glyph}:${tier}:${glow ? "1" : "0"}`, {
          canvas: offscreen,
          drawSpanFactor,
        });
      }
    }
  }

  return {
    getSprite: (glyph, tier, glow) => {
      const exact = sprites.get(`${glyph}:${tier}:${glow ? "1" : "0"}`);
      if (exact) return exact;
      return sprites.get(`${glyph}:primary:${glow ? "1" : "0"}`) ?? null;
    },
    dispose: () => {
      for (const entry of sprites.values()) {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
      }
      sprites.clear();
    },
  };
}
