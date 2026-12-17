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
  connectColors: Float32Array;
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
    return 28000;
  }
  if (viewportWidth < 1200 || hardwareConcurrency <= 4) {
    return 52000;
  }
  return 75000;
}

const ORB_ANGLES: number[] = Array.from({ length: 6 }, (_, k) => (k / 6) * Math.PI * 2 + Math.PI / 6);

function evalOrbitPoint(theta: number): [number, number, number] {
  return [
    Math.cos(theta) * 1.68,
    Math.sin(theta) * 0.96 + 0.04,
    Math.sin(theta * 2.0) * 0.34 - Math.cos(theta) * 0.16,
  ];
}

function evalBraidedOrbitPoint(theta: number, strandSign: number): [number, number, number] {
  const [bx, by, bz] = evalOrbitPoint(theta);
  // cos(3 * theta) === 0 at every orb angle theta_k, locking both strands directly inside all 6 orbs!
  const weave = Math.cos(theta * 3.0) * 0.13 * strandSign;
  const radX = Math.cos(theta);
  const radY = Math.sin(theta);
  return [
    bx + radX * weave * 0.85,
    by + radY * weave * 0.65,
    bz + Math.cos(theta * 3.0) * 0.15 * strandSign,
  ];
}

function evalRadialConduit(orbAngle: number, t: number, strandSign: number): [number, number, number] {
  const [ox, oy, oz] = evalOrbitPoint(orbAngle);
  const cx = 0.0;
  const cy = 0.04;
  const cz = 0.06;
  const perpX = -Math.sin(orbAngle);
  const perpY = Math.cos(orbAngle);
  const env = Math.sin(t * Math.PI);
  const wave = strandSign === 0 ? 0 : Math.sin(t * Math.PI * 2.0) * 0.055 * strandSign;
  return [
    cx + (ox - cx) * t + perpX * wave,
    cy + (oy - cy) * t + perpY * wave * 0.65,
    cz + (oz - cz) * t + env * (0.24 + strandSign * 0.06),
  ];
}

function evalCentralSanctuaryRing(theta: number, tiltSign: number): [number, number, number] {
  const rx = Math.cos(theta) * 0.60;
  const sinT = Math.sin(theta) * 0.60;
  const ry = sinT * Math.sin(0.62 * tiltSign) + 0.04;
  const rz = sinT * Math.cos(0.62 * tiltSign) + 0.06;
  return [rx, ry, rz];
}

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
  const connectColors = new Float32Array(count * 3);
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

    // Scene 1: Ultra-dense Holographic Armillary Sphere Core + 3 Razor-Thin Meridian Rings + Flowing Ribbon Galaxy
    const s1Role = i % 20;
    if (s1Role < 9) {
      // High-resolution Fibonacci spherical shell with realistic pole-to-equator illumination
      const idxNorm = (i + 0.5) / count;
      const phi = Math.acos(1 - 2 * idxNorm);
      const goldenAngle = i * 2.39996323;
      const sphereR = 1.08 + (rand() - 0.5) * 0.025;
      const sx = sphereR * Math.sin(phi) * Math.cos(goldenAngle);
      const sy = sphereR * Math.cos(phi);
      const sz = sphereR * Math.sin(phi) * Math.sin(goldenAngle);
      initialPositions[i3] = sx;
      initialPositions[i3 + 1] = sy;
      initialPositions[i3 + 2] = sz;
      const rimShade = 0.68 + 0.32 * Math.max(0, sy * 0.55 + sz * 0.45);
      initialColors[i3] = (247 / 255) * rimShade;
      initialColors[i3 + 1] = (232 / 255) * rimShade;
      initialColors[i3 + 2] = (214 / 255) * rimShade;
    } else if (s1Role < 14) {
      // 3 Intersecting Precision Armillary Brass/Gold Orbital Rings
      const ringIdx = s1Role % 3;
      const theta = ((i * 1.6180339) % 1) * Math.PI * 2;
      const ringR = ringIdx === 0 ? 1.42 : ringIdx === 1 ? 1.64 : 1.84;
      const tiltX = ringIdx === 0 ? 0.38 : ringIdx === 1 ? -0.62 : 0.96;
      const tiltZ = ringIdx === 0 ? 0.18 : ringIdx === 1 ? -0.45 : 0.32;
      const rx = Math.cos(theta) * ringR + (rand() - 0.5) * 0.018;
      const sinT = Math.sin(theta) * ringR;
      const ry = sinT * Math.sin(tiltX) + (rand() - 0.5) * 0.018;
      const rz = sinT * Math.cos(tiltX);
      initialPositions[i3] = rx * Math.cos(tiltZ) - ry * Math.sin(tiltZ);
      initialPositions[i3 + 1] = rx * Math.sin(tiltZ) + ry * Math.cos(tiltZ);
      initialPositions[i3 + 2] = rz;
      initialColors[i3] = 229 / 255;
      initialColors[i3 + 1] = 196 / 255;
      initialColors[i3 + 2] = 152 / 255;
    } else {
      // Twin silky logarithmic nebula ribbons embracing the armillary core
      const arm = (i % 2) * Math.PI;
      const t = Math.pow(rand(), 0.78);
      const spiralTheta = arm + t * Math.PI * 2.6 + (rand() - 0.5) * 0.12;
      const spiralR = 1.45 + t * 3.05;
      initialPositions[i3] = Math.cos(spiralTheta) * spiralR * 1.24;
      initialPositions[i3 + 1] = Math.sin(spiralTheta) * spiralR * 0.46 + (rand() - 0.5) * 0.08;
      initialPositions[i3 + 2] = (t - 0.5) * 2.1 + (rand() - 0.5) * 0.12;
      if (i % 2 === 0) {
        initialColors[i3] = 188 / 255;
        initialColors[i3 + 1] = 104 / 255;
        initialColors[i3 + 2] = 124 / 255;
      } else {
        initialColors[i3] = 156 / 255;
        initialColors[i3 + 1] = 114 / 255;
        initialColors[i3 + 2] = 150 / 255;
      }
    }

    // Scene 2: Unbroken 3D Sanctuary Mandala — Central Twin-Ring Anchor + 6 Pearl Pillars + Dual Braided Torus & Radial Conduits
    const s2Role = i % 100;
    if (s2Role < 22) {
      // Central Sanctuary Heart Sphere + Two Interlocking Golden Astrolabe Sanctuary Rings
      if (s2Role < 12) {
        const idxNorm = (rand() + (i % 7) * 0.13) % 1;
        const u = idxNorm * 2 - 1;
        const th = rand() * Math.PI * 2;
        const sr = 0.28 * (0.94 + rand() * 0.06);
        const xy = Math.sqrt(Math.max(0, 1 - u * u));
        const px = sr * xy * Math.cos(th);
        const py = sr * u + 0.04;
        const pz = sr * xy * Math.sin(th) + 0.06;
        connectPositions[i3] = px;
        connectPositions[i3 + 1] = py;
        connectPositions[i3 + 2] = pz;
        const light = 0.72 + 0.28 * Math.max(0, -px * 1.4 + u * 1.2 + Math.sin(th));
        connectColors[i3] = (247 / 255) * light;
        connectColors[i3 + 1] = (232 / 255) * light;
        connectColors[i3 + 2] = (210 / 255) * light;
      } else {
        const tilt = s2Role % 2 === 0 ? 1 : -1;
        const th = rand() * Math.PI * 2;
        const [rx, ry, rz] = evalCentralSanctuaryRing(th, tilt);
        connectPositions[i3] = rx + (rand() - 0.5) * 0.016;
        connectPositions[i3 + 1] = ry + (rand() - 0.5) * 0.016;
        connectPositions[i3 + 2] = rz + (rand() - 0.5) * 0.016;
        connectColors[i3] = 236 / 255;
        connectColors[i3 + 1] = 202 / 255;
        connectColors[i3 + 2] = 152 / 255;
      }
    } else if (s2Role < 52) {
      // 6 Precision Shaded Pearl Pillar Orbs + Tilted Micro-Rings evenly spaced at 60deg around closed orbit
      const orbIdx = i % 6;
      const orbAngle = ORB_ANGLES[orbIdx]!;
      const [ox, oy, oz] = evalOrbitPoint(orbAngle);
      if (s2Role % 4 === 0) {
        const th = rand() * Math.PI * 2;
        const mr = 0.275 + (rand() - 0.5) * 0.012;
        connectPositions[i3] = ox + Math.cos(th) * mr;
        connectPositions[i3 + 1] = oy + Math.sin(th) * mr * 0.42;
        connectPositions[i3 + 2] = oz + Math.sin(th) * mr * 0.90;
        connectColors[i3] = 229 / 255;
        connectColors[i3 + 1] = 196 / 255;
        connectColors[i3 + 2] = 152 / 255;
      } else {
        // Directional shaded 3D sphere surface (crisp bright shell, never fuzzy blobs!)
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const sr = 0.165 * (0.93 + rand() * 0.07);
        const xy = Math.sqrt(Math.max(0, 1 - u * u));
        const sx = xy * Math.cos(th);
        const sy = u;
        const sz = xy * Math.sin(th);
        connectPositions[i3] = ox + sx * sr;
        connectPositions[i3 + 1] = oy + sy * sr;
        connectPositions[i3 + 2] = oz + sz * sr;
        // Upper-left realistic 3D rim shading: Warm Ivory specular cap -> Rose Burgundy midtone -> Deep Plum shadow
        const ndl = Math.max(0, (-sx * 0.55 + sy * 0.72 + sz * 0.42));
        if (orbIdx % 2 === 0) {
          connectColors[i3] = (176 + ndl * 71) / 255;
          connectColors[i3 + 1] = (96 + ndl * 140) / 255;
          connectColors[i3 + 2] = (118 + ndl * 108) / 255;
        } else {
          connectColors[i3] = (146 + ndl * 98) / 255;
          connectColors[i3 + 1] = (110 + ndl * 124) / 255;
          connectColors[i3 + 2] = (148 + ndl * 84) / 255;
        }
      }
    } else if (s2Role < 78) {
      // Unbroken Dual-Braided Outer Torus Orbital Ribbons linking ALL 6 Orbs continuously around 360deg
      const th = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.015;
      const strand = s2Role % 3 === 0 ? 0 : s2Role % 2 === 0 ? 1 : -1;
      const [rx, ry, rz] =
        strand === 0 ? evalOrbitPoint(th) : evalBraidedOrbitPoint(th, strand);
      const thick = 0.014;
      connectPositions[i3] = rx + (rand() - 0.5) * thick;
      connectPositions[i3 + 1] = ry + (rand() - 0.5) * thick;
      connectPositions[i3 + 2] = rz + (rand() - 0.5) * thick;
      if (strand === 0) {
        connectColors[i3] = 244 / 255;
        connectColors[i3 + 1] = 224 / 255;
        connectColors[i3 + 2] = 192 / 255;
      } else {
        connectColors[i3] = 216 / 255;
        connectColors[i3 + 1] = 172 / 255;
        connectColors[i3 + 2] = 142 / 255;
      }
    } else {
      // Unbroken Radial Conduit Energy Arcs connecting EVERY Orb 0..5 smoothly to Center Sanctuary Core
      const orbIdx = i % 6;
      const orbAngle = ORB_ANGLES[orbIdx]!;
      const t = rand();
      const strand = s2Role % 3 === 0 ? 0 : s2Role % 2 === 0 ? 1 : -1;
      const [bx, by, bz] = evalRadialConduit(orbAngle, t, strand);
      connectPositions[i3] = bx + (rand() - 0.5) * 0.013;
      connectPositions[i3 + 1] = by + (rand() - 0.5) * 0.013;
      connectPositions[i3 + 2] = bz + (rand() - 0.5) * 0.013;
      const flowPulse = 0.78 + 0.22 * Math.sin(t * Math.PI);
      connectColors[i3] = (232 / 255) * flowPulse;
      connectColors[i3 + 1] = (196 / 255) * flowPulse;
      connectColors[i3 + 2] = (154 / 255) * flowPulse;
    }

    // Scene 3: Razor-Crisp 3D Volumetric Heraldic Shield + Faceted Surface + Rising Perspective Golden Highway
    const role = i % 100;
    if (role < 50) {
      // Crisp triple concentric heraldic shield bevels + faceted inner shield shading
      const ribIdx = role % 4;
      const ribScale = ribIdx === 0 ? 1.07 : ribIdx === 1 ? 0.99 : ribIdx === 2 ? 0.91 : 0.78;
      const tEdge = (i / count + ribIdx * 0.11) % 1;
      const [sx, sy] = sampleShieldPoint(tEdge, ribScale);
      const jitter = ribIdx === 3 ? 0.014 : 0.009;
      guidePositions[i3] = sx + (rand() - 0.5) * jitter;
      guidePositions[i3 + 1] = sy + 0.05 + (rand() - 0.5) * jitter;
      guidePositions[i3 + 2] = (3 - ribIdx) * 0.065 + (rand() - 0.5) * 0.012;
      // Rich sculpted Rose-Burgundy left wing & luminous Champagne-Gold right wing
      if (sx < -0.02) {
        const edgeBoost = ribIdx < 2 ? 1.06 : 0.85;
        guideColors[i3] = Math.min(1, (206 / 255) * edgeBoost);
        guideColors[i3 + 1] = Math.min(1, (124 / 255) * edgeBoost);
        guideColors[i3 + 2] = Math.min(1, (144 / 255) * edgeBoost);
      } else {
        const edgeBoost = ribIdx < 2 ? 1.04 : 0.88;
        guideColors[i3] = Math.min(1, (236 / 255) * edgeBoost);
        guideColors[i3 + 1] = Math.min(1, (198 / 255) * edgeBoost);
        guideColors[i3 + 2] = Math.min(1, (142 / 255) * edgeBoost);
      }
    } else if (role < 84) {
      // Sleek Perspective-Tapering Double-Ribbon S-Curve Highway + Sharp Arrowhead Apex
      const tRoad = (i % 840) / 840;
      const centerY = -1.26 + tRoad * 2.18;
      const centerX = Math.sin(tRoad * Math.PI * 1.85) * 0.46 - 0.16 * (1 - tRoad);
      if (tRoad > 0.89) {
        const tipT = (tRoad - 0.89) / 0.11;
        const wingSide = i % 2 === 0 ? -1 : 1;
        const tipX = 0.25 - (1 - tipT) * 0.22 + wingSide * (1 - tipT) * 0.19;
        const tipY = 0.94 - (1 - tipT) * 0.25;
        guidePositions[i3] = tipX + (rand() - 0.5) * 0.011;
        guidePositions[i3 + 1] = tipY + (rand() - 0.5) * 0.011;
        guidePositions[i3 + 2] = 0.20 + (rand() - 0.5) * 0.012;
        guideColors[i3] = 247 / 255;
        guideColors[i3 + 1] = 238 / 255;
        guideColors[i3 + 2] = 224 / 255;
      } else {
        const lane = role % 5; // 5 cohesive lanes forming a solid sleek 3D highway surface!
        const perspectiveWidth = 0.135 * (1.12 - tRoad * 0.52);
        const laneOffset = ((lane - 2) / 2) * perspectiveWidth;
        guidePositions[i3] = centerX + laneOffset + (rand() - 0.5) * 0.010;
        guidePositions[i3 + 1] = centerY + (rand() - 0.5) * 0.010;
        guidePositions[i3 + 2] = 0.16 + (1 - tRoad) * 0.18;
        if (lane === 2) {
          guideColors[i3] = 247 / 255;
          guideColors[i3 + 1] = 241 / 255;
          guideColors[i3 + 2] = 235 / 255;
        } else {
          guideColors[i3] = 242 / 255;
          guideColors[i3 + 1] = 186 / 255;
          guideColors[i3 + 2] = 92 / 255;
        }
      }
    } else {
      // Crisp Crown Sunburst Rays above shield + Sweeping Protective Muted-Plum Base Cradle Arc
      if (role < 92) {
        const rayIdx = role % 9;
        const rayAngle = Math.PI * (0.14 + (rayIdx / 8) * 0.72);
        const rayDist = 0.64 + rand() * 0.88;
        guidePositions[i3] = Math.cos(rayAngle) * rayDist + (rand() - 0.5) * 0.008;
        guidePositions[i3 + 1] = 0.44 + Math.sin(rayAngle) * rayDist * 0.84 + (rand() - 0.5) * 0.008;
        guidePositions[i3 + 2] = -0.10 + (rand() - 0.5) * 0.015;
        guideColors[i3] = 234 / 255;
        guideColors[i3 + 1] = 202 / 255;
        guideColors[i3 + 2] = 156 / 255;
      } else {
        const arcAngle = Math.PI * (1.14 + rand() * 0.72);
        const arcR = 1.66 + (rand() - 0.5) * 0.025;
        guidePositions[i3] = Math.cos(arcAngle) * arcR * 1.1;
        guidePositions[i3 + 1] = Math.sin(arcAngle) * arcR * 0.40 - 0.54;
        guidePositions[i3 + 2] = (rand() - 0.5) * 0.04;
        guideColors[i3] = 178 / 255;
        guideColors[i3 + 1] = 132 / 255;
        guideColors[i3 + 2] = 172 / 255;
      }
    }

    // Scene 4 & 5: Normalized Image 2 coordinates amplified smoothly across 75k density with sub-pixel interior fill
    const jitterAmp =
      pass === 0 ? 0 : pt[6] > 1.5 ? 0.0018 : pt[6] > 0.5 ? 0.0038 : 0.0054;
    const jx = pass === 0 ? 0 : (rand() - 0.5) * 2 * jitterAmp;
    const jy = pass === 0 ? 0 : (rand() - 0.5) * 2 * jitterAmp;
    const jz = pass === 0 ? 0 : (rand() - 0.5) * 0.020;
    targetPositions[i3] = (pt[0] / 1500) * normHalfW + jx;
    targetPositions[i3 + 1] = (pt[1] / 1000) * normHalfH + jy;
    targetPositions[i3 + 2] = (pt[2] / 100) * 0.04 + jz;

    targetColors[i3] = pt[3] / 255;
    targetColors[i3 + 1] = pt[4] / 255;
    targetColors[i3 + 2] = pt[5] / 255;
  }

  // Exact Deterministic Closed Geometric Constellation Edges for Scene 2 (100% Zero Breaks)
  const edges: number[] = [];
  const pushSeg = (a: [number, number, number], b: [number, number, number]) => {
    edges.push(a[0], a[1], a[2], b[0], b[1], b[2]);
  };

  // 1. Primary Closed Outer Orbital Ellipse + Twin Interlocking Braided Splines passing through ALL 6 orbs
  const orbitSteps = 180;
  for (let s = 0; s < orbitSteps; s++) {
    const t0 = (s / orbitSteps) * Math.PI * 2;
    const t1 = ((s + 1) / orbitSteps) * Math.PI * 2;
    pushSeg(evalOrbitPoint(t0), evalOrbitPoint(t1));
    pushSeg(evalBraidedOrbitPoint(t0, 1), evalBraidedOrbitPoint(t1, 1));
    pushSeg(evalBraidedOrbitPoint(t0, -1), evalBraidedOrbitPoint(t1, -1));
  }

  // 2. All 6 Unbroken Radial Conduit Arcs from Center Sanctuary Core to EVERY Orb 0..5
  const radialSteps = 28;
  for (const angle of ORB_ANGLES) {
    for (let s = 0; s < radialSteps; s++) {
      const u0 = s / radialSteps;
      const u1 = (s + 1) / radialSteps;
      pushSeg(evalRadialConduit(angle, u0, 0), evalRadialConduit(angle, u1, 0));
    }
  }

  // 3. Closed Symmetric Hexagram Star Support Chords linking non-adjacent orbs ((0,2),(2,4),(4,0) & (1,3),(3,5),(5,1))
  const hexPairs: Array<[number, number]> = [
    [0, 2],
    [2, 4],
    [4, 0],
    [1, 3],
    [3, 5],
    [5, 1],
  ];
  for (const [ia, ib] of hexPairs) {
    const pa = evalOrbitPoint(ORB_ANGLES[ia]!);
    const pb = evalOrbitPoint(ORB_ANGLES[ib]!);
    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const f0 = s / segs;
      const f1 = (s + 1) / segs;
      const arcZ0 = Math.sin(f0 * Math.PI) * 0.14;
      const arcZ1 = Math.sin(f1 * Math.PI) * 0.14;
      pushSeg(
        [pa[0] + (pb[0] - pa[0]) * f0, pa[1] + (pb[1] - pa[1]) * f0, pa[2] + (pb[2] - pa[2]) * f0 + arcZ0],
        [pa[0] + (pb[0] - pa[0]) * f1, pa[1] + (pb[1] - pa[1]) * f1, pa[2] + (pb[2] - pa[2]) * f1 + arcZ1],
      );
    }
  }

  // 4. Central Dual Interlocking Sanctuary Gyro Rings + 6 Orbital Orb Micro-Rings
  const ringSteps = 64;
  for (let s = 0; s < ringSteps; s++) {
    const t0 = (s / ringSteps) * Math.PI * 2;
    const t1 = ((s + 1) / ringSteps) * Math.PI * 2;
    pushSeg(evalCentralSanctuaryRing(t0, 1), evalCentralSanctuaryRing(t1, 1));
    pushSeg(evalCentralSanctuaryRing(t0, -1), evalCentralSanctuaryRing(t1, -1));
  }
  const orbRingSteps = 32;
  for (const angle of ORB_ANGLES) {
    const [ox, oy, oz] = evalOrbitPoint(angle);
    for (let s = 0; s < orbRingSteps; s++) {
      const t0 = (s / orbRingSteps) * Math.PI * 2;
      const t1 = ((s + 1) / orbRingSteps) * Math.PI * 2;
      const mr = 0.275;
      pushSeg(
        [ox + Math.cos(t0) * mr, oy + Math.sin(t0) * mr * 0.42, oz + Math.sin(t0) * mr * 0.9],
        [ox + Math.cos(t1) * mr, oy + Math.sin(t1) * mr * 0.42, oz + Math.sin(t1) * mr * 0.9],
      );
    }
  }

  return {
    count,
    initialPositions,
    connectPositions,
    guidePositions,
    targetPositions,
    initialColors,
    connectColors,
    guideColors,
    targetColors,
    seeds,
    zones,
    constellationEdges: new Float32Array(edges),
  };
}
