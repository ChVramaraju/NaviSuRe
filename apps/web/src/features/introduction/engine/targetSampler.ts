export type ParticlePointTuple = [
  nx: number,
  ny: number,
  nz: number,
  r: number,
  g: number,
  b: number,
  zone: number,
];

export interface BakedParticleTargets {
  version: string;
  source: string;
  aspectRatio: number;
  contentSpan?: {
    halfW: number;
    halfH: number;
  };
  totalCount: number;
  points: ParticlePointTuple[];
}

export interface ParticleGeometryBuffers {
  count: number;
  initialPositions: Float32Array;
  connectPositions: Float32Array;
  guidePositions: Float32Array;
  targetPositions: Float32Array;
  initialColors: Float32Array;
  targetColors: Float32Array;
  seeds: Float32Array;
  zones: Float32Array;
  constellationEdges: Float32Array;
}

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function selectParticleBudget(viewportWidth: number, hardwareConcurrency = 4): number {
  if (viewportWidth < 768 || hardwareConcurrency <= 2) {
    return 6500;
  }
  if (viewportWidth < 1200 || hardwareConcurrency <= 4) {
    return 11500;
  }
  return 18000;
}

const EMERGENCE_PALETTE: Array<[number, number, number]> = [
  [247 / 255, 241 / 255, 235 / 255],
  [216 / 255, 185 / 255, 145 / 255],
  [128 / 255, 97 / 255, 124 / 255],
  [158 / 255, 86 / 255, 106 / 255],
];

const FAMILY_HUBS: Array<[number, number, number]> = [
  [-1.45, 0.30, 0.18],
  [0.0, 0.56, -0.15],
  [1.45, 0.26, 0.16],
  [-0.82, -0.60, 0.25],
  [0.84, -0.54, -0.22],
];

export function buildParticleGeometryBuffers(
  baked: BakedParticleTargets,
  requestedCount: number,
): ParticleGeometryBuffers {
  const count = Math.min(requestedCount, baked.points.length);
  const rand = seededRandom(9102026);

  const initialPositions = new Float32Array(count * 3);
  const connectPositions = new Float32Array(count * 3);
  const guidePositions = new Float32Array(count * 3);
  const targetPositions = new Float32Array(count * 3);
  const initialColors = new Float32Array(count * 3);
  const targetColors = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const zones = new Float32Array(count);

  // Normalized 3:2 target half-bounds ([-1.5..1.5] x [-1.0..1.0]), scaled dynamically in shader to match viewport
  const normHalfW = 1.5;
  const normHalfH = 1.0;

  for (let i = 0; i < count; i++) {
    const pt = baked.points[i]!;
    const i3 = i * 3;
    const seed = rand();
    seeds[i] = seed;
    zones[i] = pt[6];

    // Scene 1: Wide 3D organic depth cloud
    const angle = rand() * Math.PI * 2;
    const radius = 0.8 + Math.pow(rand(), 0.7) * 3.8;
    initialPositions[i3] = Math.cos(angle) * radius * 1.4;
    initialPositions[i3 + 1] = (rand() - 0.5) * 4.6;
    initialPositions[i3 + 2] = (rand() - 0.5) * 5.2;

    // Scene 2: Interconnected family & financial-goal constellation clusters
    const hub = FAMILY_HUBS[i % FAMILY_HUBS.length]!;
    const clusterAngle = rand() * Math.PI * 2;
    const clusterR = Math.pow(rand(), 1.2) * 0.65;
    if (i % 7 === 0) {
      const nextHub = FAMILY_HUBS[(i + 1) % FAMILY_HUBS.length]!;
      const t = rand();
      connectPositions[i3] = hub[0] * (1 - t) + nextHub[0] * t + (rand() - 0.5) * 0.08;
      connectPositions[i3 + 1] =
        hub[1] * (1 - t) + nextHub[1] * t + Math.sin(t * Math.PI) * 0.22;
      connectPositions[i3 + 2] = hub[2] * (1 - t) + nextHub[2] * t;
    } else {
      connectPositions[i3] = hub[0] + Math.cos(clusterAngle) * clusterR;
      connectPositions[i3 + 1] = hub[1] + Math.sin(clusterAngle) * clusterR * 0.85;
      connectPositions[i3 + 2] = hub[2] + (rand() - 0.5) * 0.45;
    }

    // Scene 3: Protective shield canopy + rising golden S-shaped guidance path
    if (i % 3 === 0) {
      const t = i / count;
      const sy = -1.25 + t * 2.35;
      const sx = Math.sin(t * Math.PI * 2.0) * 0.58 + (rand() - 0.5) * 0.1;
      guidePositions[i3] = sx;
      guidePositions[i3 + 1] = sy;
      guidePositions[i3 + 2] = Math.cos(t * Math.PI) * 0.28 + (rand() - 0.5) * 0.08;
    } else {
      const arcU = (rand() - 0.5) * 2.0;
      const shieldW = 2.05 * (1 - Math.max(0, -arcU * 0.05));
      guidePositions[i3] = arcU * shieldW;
      guidePositions[i3 + 1] = 1.2 - Math.abs(arcU) * 0.55 - rand() * 0.38;
      guidePositions[i3 + 2] = (rand() - 0.5) * 0.45 - Math.abs(arcU) * 0.25;
    }

    // Scene 4 & 5: Normalized Image 2 coordinates & exact RGB colors
    targetPositions[i3] = (pt[0] / 1500) * normHalfW;
    targetPositions[i3 + 1] = (pt[1] / 1000) * normHalfH;
    targetPositions[i3 + 2] = (pt[2] / 100) * 0.04;

    const paletteColor = EMERGENCE_PALETTE[i % EMERGENCE_PALETTE.length]!;
    initialColors[i3] = paletteColor[0];
    initialColors[i3 + 1] = paletteColor[1];
    initialColors[i3 + 2] = paletteColor[2];

    targetColors[i3] = pt[3] / 255;
    targetColors[i3 + 1] = pt[4] / 255;
    targetColors[i3 + 2] = pt[5] / 255;
  }

  // Organic local constellation LineSegments for Scene 2
  const edgeLimit = Math.min(280, Math.floor(count / 24));
  const constellationEdges = new Float32Array(edgeLimit * 6);
  let eIdx = 0;
  for (let i = 0; i < count && eIdx < edgeLimit; i += 21) {
    const a3 = i * 3;
    let bestIdx = -1;
    let bestDist = 0.42;
    for (let j = i + 1; j < Math.min(count, i + 120); j++) {
      const b3 = j * 3;
      const dx = connectPositions[a3]! - connectPositions[b3]!;
      const dy = connectPositions[a3 + 1]! - connectPositions[b3 + 1]!;
      const dz = connectPositions[a3 + 2]! - connectPositions[b3 + 2]!;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 0.05 && d2 < bestDist) {
        bestDist = d2;
        bestIdx = j;
      }
    }
    if (bestIdx !== -1) {
      const b3 = bestIdx * 3;
      const base = eIdx * 6;
      constellationEdges[base] = connectPositions[a3]!;
      constellationEdges[base + 1] = connectPositions[a3 + 1]!;
      constellationEdges[base + 2] = connectPositions[a3 + 2]!;
      constellationEdges[base + 3] = connectPositions[b3]!;
      constellationEdges[base + 4] = connectPositions[b3 + 1]!;
      constellationEdges[base + 5] = connectPositions[b3 + 2]!;
      eIdx++;
    }
  }

  return {
    count,
    initialPositions,
    connectPositions,
    guidePositions,
    targetPositions,
    initialColors,
    targetColors,
    seeds,
    zones,
    constellationEdges: constellationEdges.slice(0, eIdx * 6),
  };
}
