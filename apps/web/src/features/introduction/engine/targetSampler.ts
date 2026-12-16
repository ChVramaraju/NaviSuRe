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
  guideColors: Float32Array;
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
    return 14000;
  }
  if (viewportWidth < 1200 || hardwareConcurrency <= 4) {
    return 26000;
  }
  return 42000;
}

const FAMILY_HUBS: Array<[number, number, number]> = [
  [0.0, 0.98, 0.25],
  [-1.52, 0.22, -0.12],
  [1.52, 0.22, -0.12],
  [-0.96, -0.94, 0.14],
  [0.96, -0.94, 0.14],
];

const CONSTELLATION_PAIRS: Array<[number, number]> = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
  [3, 4],
  [0, 3],
  [0, 4],
  [1, 2],
  [1, 4],
  [2, 3],
];

function sampleShieldPoint(t: number, ribScale: number): [number, number] {
  // Parametric 5-edge heraldic shield contour (t in [0, 1])
  const u = ((t % 1) + 1) % 1;
  let x = 0;
  let y = 0;
  if (u < 0.18) {
    // Top-left sloped crown: (0, 1.24) -> (-1.12, 0.92)
    const f = u / 0.18;
    x = -1.12 * f;
    y = 1.24 - 0.32 * f;
  } else if (u < 0.36) {
    // Left straight torso: (-1.12, 0.92) -> (-1.04, 0.10)
    const f = (u - 0.18) / 0.18;
    x = -1.12 + 0.08 * f;
    y = 0.92 - 0.82 * f;
  } else if (u < 0.50) {
    // Left lower curve to bottom apex: (-1.04, 0.10) -> (0, -1.24)
    const f = (u - 0.36) / 0.14;
    x = -1.04 * (1 - f * f);
    y = 0.1 - 1.34 * Math.pow(f, 0.85);
  } else if (u < 0.64) {
    // Right lower curve from bottom apex: (0, -1.24) -> (1.04, 0.10)
    const f = (u - 0.5) / 0.14;
    x = 1.04 * (1 - (1 - f) * (1 - f));
    y = -1.24 + 1.34 * Math.pow(f, 1.15);
  } else if (u < 0.82) {
    // Right straight torso: (1.04, 0.10) -> (1.12, 0.92)
    const f = (u - 0.64) / 0.18;
    x = 1.04 + 0.08 * f;
    y = 0.1 + 0.82 * f;
  } else {
    // Top-right sloped crown: (1.12, 0.92) -> (0, 1.24)
    const f = (u - 0.82) / 0.18;
    x = 1.12 * (1 - f);
    y = 0.92 + 0.32 * f;
  }
  return [x * ribScale, y * ribScale];
}

export function buildParticleGeometryBuffers(
  baked: BakedParticleTargets,
  requestedCount: number,
): ParticleGeometryBuffers {
  const sourceLen = baked.points.length;
  const count = sourceLen > 0 ? Math.max(0, requestedCount) : 0;
  const rand = seededRandom(9102026);

  const initialPositions = new Float32Array(count * 3);
  const connectPositions = new Float32Array(count * 3);
  const guidePositions = new Float32Array(count * 3);
  const targetPositions = new Float32Array(count * 3);
  const initialColors = new Float32Array(count * 3);
  const guideColors = new Float32Array(count * 3);
  const targetColors = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const zones = new Float32Array(count);

  // Normalized 3:2 target half-bounds ([-1.5..1.5] x [-1.0..1.0]), scaled dynamically in shader to match viewport
  const normHalfW = 1.5;
  const normHalfH = 1.0;

  for (let i = 0; i < count; i++) {
    const pass = Math.floor(i / sourceLen);
    const pt = baked.points[i % sourceLen]!;
    const i3 = i * 3;
    const seed = rand();
    seeds[i] = seed;
    zones[i] = pt[6];

    // Scene 1: Crisp 3D Fibonacci Geodesic Sphere + Compass Rings + Dual Galaxy Spiral Arms
    const mod10 = i % 10;
    if (mod10 < 5) {
      // Fibonacci sphere core & latitude belt rings
      if (mod10 < 2) {
        // Concentric equatorial & tilted gyroscope compass belts
        const belt = mod10 === 0 ? 0 : (i % 3 === 0 ? 0.55 : -0.55);
        const theta = (i / count) * Math.PI * 32 + rand() * 0.12;
        const ringR = mod10 === 0 ? 1.52 + (rand() - 0.5) * 0.06 : 1.72 + (rand() - 0.5) * 0.05;
        const rx = Math.cos(theta) * ringR;
        const ry = Math.sin(theta) * ringR * Math.sin(belt) + (rand() - 0.5) * 0.035;
        const rz = Math.sin(theta) * ringR * Math.cos(belt);
        initialPositions[i3] = rx;
        initialPositions[i3 + 1] = ry;
        initialPositions[i3 + 2] = rz;
        // Luminous Champagne Gold rings
        initialColors[i3] = 229 / 255;
        initialColors[i3 + 1] = 200 / 255;
        initialColors[i3 + 2] = 163 / 255;
      } else {
        // Geodesic Fibonacci spherical shell
        const idxNorm = (i + 0.5) / count;
        const phi = Math.acos(1 - 2 * idxNorm);
        const goldenAngle = i * 2.39996323;
        const sphereR = 1.18 + (rand() - 0.5) * 0.08;
        initialPositions[i3] = sphereR * Math.sin(phi) * Math.cos(goldenAngle);
        initialPositions[i3 + 1] = sphereR * Math.cos(phi);
        initialPositions[i3 + 2] = sphereR * Math.sin(phi) * Math.sin(goldenAngle);
        // Warm Ivory shell
        initialColors[i3] = 247 / 255;
        initialColors[i3 + 1] = 241 / 255;
        initialColors[i3 + 2] = 235 / 255;
      }
    } else {
      // Dual logarithmic cosmic spiral wings extending gracefully outward
      const arm = (i % 2) * Math.PI;
      const t = Math.pow(rand(), 0.72);
      const spiralTheta = arm + t * Math.PI * 2.8 + (rand() - 0.5) * 0.22;
      const spiralR = 1.35 + t * 3.15;
      initialPositions[i3] = Math.cos(spiralTheta) * spiralR * 1.25;
      initialPositions[i3 + 1] = Math.sin(spiralTheta) * spiralR * 0.52 + (rand() - 0.5) * 0.16;
      initialPositions[i3 + 2] = (t - 0.5) * 2.2 + (rand() - 0.5) * 0.22;
      // Muted Plum & Deep Burgundy outer galaxy gradient
      if (i % 2 === 0) {
        initialColors[i3] = 158 / 255;
        initialColors[i3 + 1] = 86 / 255;
        initialColors[i3 + 2] = 106 / 255;
      } else {
        initialColors[i3] = 128 / 255;
        initialColors[i3 + 1] = 97 / 255;
        initialColors[i3 + 2] = 124 / 255;
      }
    }

    // Scene 2: Crisp 5-Node Pentagon Constellation Crown + Razor-Tight Curved Chord Bridges
    if (i % 10 < 3) {
      const pair = CONSTELLATION_PAIRS[i % CONSTELLATION_PAIRS.length]!;
      const h0 = FAMILY_HUBS[pair[0]]!;
      const h1 = FAMILY_HUBS[pair[1]]!;
      const t = rand();
      const arch = Math.sin(t * Math.PI) * 0.16;
      connectPositions[i3] = h0[0] * (1 - t) + h1[0] * t + (rand() - 0.5) * 0.028;
      connectPositions[i3 + 1] = h0[1] * (1 - t) + h1[1] * t + arch + (rand() - 0.5) * 0.028;
      connectPositions[i3 + 2] = h0[2] * (1 - t) + h1[2] * t + (rand() - 0.5) * 0.028;
    } else {
      // Crisp hollow geodesic node spheres + outer equatorial halo rings
      const hub = FAMILY_HUBS[i % FAMILY_HUBS.length]!;
      const isHaloRing = i % 4 === 0;
      if (isHaloRing) {
        const th = rand() * Math.PI * 2;
        const rr = 0.36 + (rand() - 0.5) * 0.02;
        connectPositions[i3] = hub[0] + Math.cos(th) * rr;
        connectPositions[i3 + 1] = hub[1] + Math.sin(th) * rr * 0.65;
        connectPositions[i3 + 2] = hub[2] + Math.sin(th) * rr * 0.45;
      } else {
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const sr = 0.22 * (0.72 + rand() * 0.28);
        const xy = Math.sqrt(Math.max(0, 1 - u * u));
        connectPositions[i3] = hub[0] + sr * xy * Math.cos(th);
        connectPositions[i3 + 1] = hub[1] + sr * u;
        connectPositions[i3 + 2] = hub[2] + sr * xy * Math.sin(th);
      }
    }

    // Scene 3: Architectural 3D Faceted Heraldic Shield + Rising Golden S-Curve Highway & Paper-Plane Tip
    const role = i % 100;
    if (role < 46) {
      // Triple concentric crisp heraldic shield ribs
      const ribIdx = role % 3;
      const ribScale = ribIdx === 0 ? 1.06 : ribIdx === 1 ? 0.96 : 0.84;
      const tEdge = (i / count + ribIdx * 0.13) % 1;
      const [sx, sy] = sampleShieldPoint(tEdge, ribScale);
      const jitter = 0.018;
      guidePositions[i3] = sx + (rand() - 0.5) * jitter;
      guidePositions[i3 + 1] = sy + 0.06 + (rand() - 0.5) * jitter;
      guidePositions[i3 + 2] = (ribIdx - 1) * 0.14 + (rand() - 0.5) * 0.02;
      // Sapphire left shield bevel & Champagne Gold right bevel
      if (sx < 0) {
        guideColors[i3] = 68 / 255;
        guideColors[i3 + 1] = 148 / 255;
        guideColors[i3 + 2] = 248 / 255;
      } else {
        guideColors[i3] = 232 / 255;
        guideColors[i3 + 1] = 192 / 255;
        guideColors[i3 + 2] = 128 / 255;
      }
    } else if (role < 80) {
      // Surging Double-Ribbon S-Curve Highway rising through shield center + Arrowhead Tip
      const tRoad = (i % 680) / 680;
      const centerY = -1.28 + tRoad * 2.18;
      const centerX = Math.sin(tRoad * Math.PI * 1.85) * 0.48 - 0.18 * (1 - tRoad);
      if (tRoad > 0.88) {
        // Sharp chevron arrowhead pointing upward-right
        const tipT = (tRoad - 0.88) / 0.12;
        const wingSide = i % 2 === 0 ? -1 : 1;
        const tipX = 0.24 - (1 - tipT) * 0.24 + wingSide * (1 - tipT) * 0.22;
        const tipY = 0.92 - (1 - tipT) * 0.28;
        guidePositions[i3] = tipX + (rand() - 0.5) * 0.02;
        guidePositions[i3 + 1] = tipY + (rand() - 0.5) * 0.02;
        guidePositions[i3 + 2] = 0.22 + (rand() - 0.5) * 0.02;
        guideColors[i3] = 247 / 255;
        guideColors[i3 + 1] = 241 / 255;
        guideColors[i3 + 2] = 235 / 255;
      } else {
        // Triple-strand road width (left gold edge, center dashed spine, right warm gold edge)
        const lane = role % 3;
        const laneOffset = lane === 0 ? -0.095 : lane === 1 ? 0.0 : 0.095;
        guidePositions[i3] = centerX + laneOffset + (rand() - 0.5) * 0.022;
        guidePositions[i3 + 1] = centerY + (rand() - 0.5) * 0.02;
        guidePositions[i3 + 2] = 0.18 + Math.cos(tRoad * Math.PI) * 0.14;
        if (lane === 1) {
          // Luminous Warm Ivory highway center line
          guideColors[i3] = 247 / 255;
          guideColors[i3 + 1] = 241 / 255;
          guideColors[i3 + 2] = 235 / 255;
        } else {
          // Rich Radiant Amber Gold edges
          guideColors[i3] = 244 / 255;
          guideColors[i3 + 1] = 175 / 255;
          guideColors[i3 + 2] = 62 / 255;
        }
      }
    } else {
      // Radiant Crown Sunburst Rays above shield + Sweeping Protective Base Cradle Arc
      if (role < 90) {
        const rayIdx = role % 9;
        const rayAngle = Math.PI * (0.14 + (rayIdx / 8) * 0.72);
        const rayDist = 0.62 + rand() * 0.92;
        guidePositions[i3] = Math.cos(rayAngle) * rayDist;
        guidePositions[i3 + 1] = 0.42 + Math.sin(rayAngle) * rayDist * 0.86;
        guidePositions[i3 + 2] = -0.14 + (rand() - 0.5) * 0.03;
        guideColors[i3] = 229 / 255;
        guideColors[i3 + 1] = 200 / 255;
        guideColors[i3 + 2] = 163 / 255;
      } else {
        const arcAngle = Math.PI * (1.12 + rand() * 0.76);
        const arcR = 1.68 + (rand() - 0.5) * 0.04;
        guidePositions[i3] = Math.cos(arcAngle) * arcR * 1.1;
        guidePositions[i3 + 1] = Math.sin(arcAngle) * arcR * 0.42 - 0.55;
        guidePositions[i3 + 2] = (rand() - 0.5) * 0.08;
        guideColors[i3] = 148 / 255;
        guideColors[i3 + 1] = 104 / 255;
        guideColors[i3 + 2] = 196 / 255;
      }
    }

    // Scene 4 & 5: Normalized Image 2 coordinates amplified with sub-pixel interior fill on pass >= 1
    const jitterAmp =
      pass === 0 ? 0 : pt[6] > 1.5 ? 0.0022 : pt[6] > 0.5 ? 0.0044 : 0.0062;
    const jx = pass === 0 ? 0 : (rand() - 0.5) * 2 * jitterAmp;
    const jy = pass === 0 ? 0 : (rand() - 0.5) * 2 * jitterAmp;
    const jz = pass === 0 ? 0 : (rand() - 0.5) * 0.024;
    targetPositions[i3] = (pt[0] / 1500) * normHalfW + jx;
    targetPositions[i3 + 1] = (pt[1] / 1000) * normHalfH + jy;
    targetPositions[i3 + 2] = (pt[2] / 100) * 0.04 + jz;

    targetColors[i3] = pt[3] / 255;
    targetColors[i3 + 1] = pt[4] / 255;
    targetColors[i3 + 2] = pt[5] / 255;
  }

  // High-density crisp geometric constellation LineSegments for Scene 2
  const edgeLimit = Math.min(960, Math.floor(count / 24));
  const constellationEdges = new Float32Array(edgeLimit * 6);
  let eIdx = 0;
  for (let i = 0; i < count && eIdx < edgeLimit; i += 17) {
    const a3 = i * 3;
    let bestIdx = -1;
    let bestDist = 0.52;
    for (let j = i + 1; j < Math.min(count, i + 180); j++) {
      const b3 = j * 3;
      const dx = connectPositions[a3]! - connectPositions[b3]!;
      const dy = connectPositions[a3 + 1]! - connectPositions[b3 + 1]!;
      const dz = connectPositions[a3 + 2]! - connectPositions[b3 + 2]!;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 0.06 && d2 < bestDist) {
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
    guideColors,
    targetColors,
    seeds,
    zones,
    constellationEdges: constellationEdges.slice(0, eIdx * 6),
  };
}
