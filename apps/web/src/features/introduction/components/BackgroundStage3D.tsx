"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { IntroAnimationState } from "../engine/introTimeline";

const BACKDROP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BACKDROP_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
  uniform float uReveal;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - vec2(0.5);
    float dist = length(p * vec2(1.45, 1.0));

    // Gentle drifting nebula centers (25% slowed tempo)
    float w1 = sin(uTime * 0.22 + p.x * 3.1 + p.y * 2.4) * 0.5 + 0.5;
    float w2 = cos(uTime * 0.17 - p.x * 2.6 + p.y * 3.2) * 0.5 + 0.5;

    vec3 baseCanvas = vec3(0.090, 0.071, 0.075);      // #171213
    vec3 burgundyHaze = vec3(0.320, 0.145, 0.195);    // Rich Deep Burgundy nebula
    vec3 plumAura = vec3(0.245, 0.175, 0.285);        // Rich Muted Plum depth
    vec3 goldCore = vec3(0.380, 0.290, 0.190);        // Warm Champagne Gold halo

    float lowerNebula = exp(-pow(length((p - vec2(-0.22, -0.24)) * vec2(1.1, 1.7)), 2.0) * 2.1);
    float upperNebula = exp(-pow(length((p - vec2(0.24, 0.20)) * vec2(1.2, 1.5)), 2.0) * 2.2);
    float centerBloom = exp(-dist * dist * (3.2 - uReveal * 1.1));

    vec3 col = baseCanvas;
    col = mix(col, burgundyHaze, lowerNebula * (0.44 + 0.16 * w1) * uFade);
    col = mix(col, plumAura, upperNebula * (0.42 + 0.16 * w2) * uFade);
    col += goldCore * centerBloom * (0.22 + 0.22 * uReveal) * uFade;

    // Gentle edge vignette keeping full-screen corners luminous
    float vig = 1.0 - smoothstep(0.55, 1.25, dist) * 0.28;
    gl_FragColor = vec4(col * vig, 1.0);
  }
`;

const STARFIELD_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    // Graceful continuous upward & orbital cosmic drift across entire canvas
    float slowT = uTime * 0.75;
    pos.y = mod(pos.y + slowT * (0.045 + 0.03 * fract(aPhase * 7.3)) + 5.6, 11.2) - 5.6;
    pos.x += sin(slowT * 0.22 + aPhase * 6.28318 + pos.z * 0.4) * 0.16;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp((aSize * uPixelRatio * 13.0) / max(1.1, -mvPosition.z), 1.4, 9.5);

    float twinkle = 0.52 + 0.48 * sin(slowT * 1.55 + aPhase * 43.98);
    float depthFade = smoothstep(-7.6, -0.7, mvPosition.z);
    vColor = aColor;
    vAlpha = twinkle * depthFade * uFade * 0.90;
  }
`;

const STARFIELD_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vColor * (1.05 + (1.0 - d * 2.0) * 0.25), glow * vAlpha);
  }
`;

const RING_VERTEX = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RING_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec3 vWorldPos;

  void main() {
    float slowT = uTime * 0.75;
    float pulse = 0.62 + 0.38 * sin(slowT * 1.6 + vWorldPos.x * 1.35 - vWorldPos.y * 1.15);
    float edgeFade = smoothstep(-8.0, 0.8, vWorldPos.z);
    float alpha = uOpacity * pulse * edgeFade;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const GRID_VERTEX = /* glsl */ `
  uniform float uTime;
  varying float vDepth;
  varying float vWave;

  void main() {
    float slowT = uTime * 0.75;
    vec3 p = position;
    float wave1 = sin(p.x * 0.55 + slowT * 0.65) * 0.22;
    float wave2 = cos(p.z * 0.72 - slowT * 0.52) * 0.18;
    p.y += wave1 + wave2;
    vWave = (wave1 + wave2) * 0.5 + 0.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = smoothstep(-10.5, -1.5, mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const GRID_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying float vDepth;
  varying float vWave;

  void main() {
    vec3 plum = vec3(0.55, 0.41, 0.54); // Muted Plum glow
    vec3 gold = vec3(0.90, 0.77, 0.60); // Champagne Gold grid crest
    vec3 col = mix(plum, gold, vWave * 0.82);
    float alpha = uOpacity * vDepth * (0.36 + 0.44 * vWave);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildRingSegments(radius: number, segments: number, tickEvery: number): Float32Array {
  // Build twin concentric astrolabe rails + compass ticks + orbiting nodes so rings stand out vividly
  const ticks = tickEvery > 0 ? Math.floor(segments / tickEvery) : 0;
  const arr = new Float32Array((segments * 2 + ticks) * 6);
  let idx = 0;
  const innerRadius = radius - 0.055;

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    // Outer ring rail
    arr[idx++] = Math.cos(a0) * radius;
    arr[idx++] = Math.sin(a0) * radius;
    arr[idx++] = 0;
    arr[idx++] = Math.cos(a1) * radius;
    arr[idx++] = Math.sin(a1) * radius;
    arr[idx++] = 0;
    // Inner companion rail
    if (i % 2 === 0) {
      arr[idx++] = Math.cos(a0) * innerRadius;
      arr[idx++] = Math.sin(a0) * innerRadius;
      arr[idx++] = 0;
      arr[idx++] = Math.cos(a1) * innerRadius;
      arr[idx++] = Math.sin(a1) * innerRadius;
      arr[idx++] = 0;
    }

    if (tickEvery > 0 && i % tickEvery === 0) {
      const tickIn = radius * 0.91;
      const tickOut = radius * 1.05;
      arr[idx++] = Math.cos(a0) * tickIn;
      arr[idx++] = Math.sin(a0) * tickIn;
      arr[idx++] = 0;
      arr[idx++] = Math.cos(a0) * tickOut;
      arr[idx++] = Math.sin(a0) * tickOut;
      arr[idx++] = 0;
    }
  }
  return arr.slice(0, idx);
}

function buildHorizonGrid(): Float32Array {
  const cols = 22;
  const rows = 14;
  const width = 18;
  const depth = 9;
  const zStart = -7.6;
  const yBase = -2.25;

  const lines: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const z = zStart + (r / rows) * depth;
    for (let c = 0; c < cols; c++) {
      const x0 = -width / 2 + (c / cols) * width;
      const x1 = -width / 2 + ((c + 1) / cols) * width;
      lines.push(x0, yBase, z, x1, yBase, z);
    }
  }
  for (let c = 0; c <= cols; c++) {
    const x = -width / 2 + (c / cols) * width;
    for (let r = 0; r < rows; r++) {
      const z0 = zStart + (r / rows) * depth;
      const z1 = zStart + ((r + 1) / rows) * depth;
      lines.push(x, yBase, z0, x, yBase, z1);
    }
  }
  return new Float32Array(lines);
}

export interface BackgroundStage3DProps {
  stateRef: RefObject<IntroAnimationState>;
  seekSeconds?: number | null;
}

export function BackgroundStage3D({ stateRef, seekSeconds = null }: BackgroundStage3DProps) {
  const outerGroupRef = useRef<THREE.Group | null>(null);
  const ring1Ref = useRef<THREE.LineSegments | null>(null);
  const ring2Ref = useRef<THREE.LineSegments | null>(null);
  const ring3Ref = useRef<THREE.LineSegments | null>(null);

  const backdropMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const starsMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const ring1MatRef = useRef<THREE.ShaderMaterial | null>(null);
  const ring2MatRef = useRef<THREE.ShaderMaterial | null>(null);
  const ring3MatRef = useRef<THREE.ShaderMaterial | null>(null);
  const gridMatRef = useRef<THREE.ShaderMaterial | null>(null);

  const { starGeometry, ring1Geom, ring2Geom, ring3Geom, gridGeom } = useMemo(() => {
    const rand = seededRand(20261216);
    const starCount = 3800;
    const pos = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);

    const palette: Array<[number, number, number]> = [
      [0.969, 0.945, 0.922], // #F7F1EB Warm Ivory
      [0.847, 0.725, 0.569], // #D8B991 Champagne Gold
      [0.502, 0.380, 0.486], // #80617C Muted Plum
      [0.620, 0.337, 0.416], // #9E566A Burgundy glow
      [0.898, 0.784, 0.639], // #E5C8A3 Light Gold
    ];

    for (let i = 0; i < starCount; i++) {
      const i3 = i * 3;
      pos[i3] = (rand() - 0.5) * 18.0;
      pos[i3 + 1] = (rand() - 0.5) * 11.2;
      pos[i3 + 2] = -0.8 - rand() * 5.8;

      const c = palette[i % palette.length]!;
      colors[i3] = c[0];
      colors[i3 + 1] = c[1];
      colors[i3 + 2] = c[2];

      sizes[i] = 0.55 + Math.pow(rand(), 1.6) * 1.45;
      phases[i] = rand();
    }

    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    sg.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    sg.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    const r1 = new THREE.BufferGeometry();
    r1.setAttribute("position", new THREE.BufferAttribute(buildRingSegments(2.55, 144, 6), 3));

    const r2 = new THREE.BufferGeometry();
    r2.setAttribute("position", new THREE.BufferAttribute(buildRingSegments(3.45, 160, 8), 3));

    const r3 = new THREE.BufferGeometry();
    r3.setAttribute("position", new THREE.BufferAttribute(buildRingSegments(4.35, 192, 0), 3));

    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.BufferAttribute(buildHorizonGrid(), 3));

    return { starGeometry: sg, ring1Geom: r1, ring2Geom: r2, ring3Geom: r3, gridGeom: gg };
  }, []);

  const backdropUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFade: { value: 1 },
      uReveal: { value: 0 },
    }),
    [],
  );

  const starUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFade: { value: 1 },
      uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 2) : 1 },
    }),
    [],
  );

  const ring1Uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.24 },
      uColor: { value: new THREE.Color("#D8B991") },
    }),
    [],
  );

  const ring2Uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.2 },
      uColor: { value: new THREE.Color("#80617C") },
    }),
    [],
  );

  const ring3Uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
      uColor: { value: new THREE.Color("#E5C8A3") },
    }),
    [],
  );

  const gridUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.28 },
    }),
    [],
  );

  useEffect(() => {
    const mats = [
      backdropMatRef.current,
      starsMatRef.current,
      ring1MatRef.current,
      ring2MatRef.current,
      ring3MatRef.current,
      gridMatRef.current,
    ];
    return () => {
      starGeometry.dispose();
      ring1Geom.dispose();
      ring2Geom.dispose();
      ring3Geom.dispose();
      gridGeom.dispose();
      mats.forEach((m) => m?.dispose());
    };
  }, [starGeometry, ring1Geom, ring2Geom, ring3Geom, gridGeom]);

  useFrame((rootState) => {
    const anim = stateRef.current;
    const elapsed =
      typeof seekSeconds === "number" && Number.isFinite(seekSeconds)
        ? seekSeconds + rootState.clock.elapsedTime
        : rootState.clock.elapsedTime;
    const slowElapsed = elapsed * 0.75; // 25% reduced speed matching foreground

    const stageFade = (0.35 + 0.65 * anim.fadeIn) * (1 - anim.scatter * 0.92);
    const revealSoften = 1 - anim.revealOpacity * 0.28;

    if (backdropMatRef.current) {
      backdropMatRef.current.uniforms.uTime!.value = slowElapsed;
      backdropMatRef.current.uniforms.uFade!.value = stageFade;
      backdropMatRef.current.uniforms.uReveal!.value = anim.revealOpacity;
    }

    if (starsMatRef.current) {
      starsMatRef.current.uniforms.uTime!.value = elapsed;
      starsMatRef.current.uniforms.uFade!.value = stageFade;
    }

    if (ring1MatRef.current) {
      ring1MatRef.current.uniforms.uTime!.value = elapsed;
      ring1MatRef.current.uniforms.uOpacity!.value = 0.50 * stageFade * revealSoften;
    }
    if (ring2MatRef.current) {
      ring2MatRef.current.uniforms.uTime!.value = elapsed + 1.5;
      ring2MatRef.current.uniforms.uOpacity!.value = 0.44 * stageFade * revealSoften;
    }
    if (ring3MatRef.current) {
      ring3MatRef.current.uniforms.uTime!.value = elapsed + 3.0;
      ring3MatRef.current.uniforms.uOpacity!.value = 0.34 * stageFade * revealSoften;
    }

    if (gridMatRef.current) {
      gridMatRef.current.uniforms.uTime!.value = elapsed;
      gridMatRef.current.uniforms.uOpacity!.value = 0.46 * stageFade * (1 - anim.revealOpacity * 0.42);
    }

    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = slowElapsed * 0.085;
      ring1Ref.current.rotation.x = 1.08 + Math.sin(slowElapsed * 0.25) * 0.08;
      ring1Ref.current.rotation.y = 0.28 + Math.cos(slowElapsed * 0.2) * 0.06;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z = -slowElapsed * 0.065;
      ring2Ref.current.rotation.x = 0.82 - Math.cos(slowElapsed * 0.22) * 0.09;
      ring2Ref.current.rotation.y = -0.35 + Math.sin(slowElapsed * 0.18) * 0.08;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.z = slowElapsed * 0.045;
      ring3Ref.current.rotation.x = 1.32 + Math.sin(slowElapsed * 0.16) * 0.05;
    }
  });

  return (
    <group ref={outerGroupRef}>
      {/* Volumetric deep-stage nebula backdrop */}
      <mesh position={[0, 0, -7.4]} frustumCulled={false}>
        <planeGeometry args={[28, 18]} />
        <shaderMaterial
          ref={backdropMatRef}
          vertexShader={BACKDROP_VERTEX}
          fragmentShader={BACKDROP_FRAGMENT}
          uniforms={backdropUniforms}
          depthWrite={false}
        />
      </mesh>

      {/* Full-viewport 3D parallax cosmic starfield */}
      <points geometry={starGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={starsMatRef}
          vertexShader={STARFIELD_VERTEX}
          fragmentShader={STARFIELD_FRAGMENT}
          uniforms={starUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* 3D Navigation Compass & Protection Orbital Astrolabe Rings */}
      <group position={[0, 0.05, -2.2]}>
        <lineSegments ref={ring1Ref} geometry={ring1Geom} frustumCulled={false}>
          <shaderMaterial
            ref={ring1MatRef}
            vertexShader={RING_VERTEX}
            fragmentShader={RING_FRAGMENT}
            uniforms={ring1Uniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>

        <lineSegments ref={ring2Ref} geometry={ring2Geom} frustumCulled={false}>
          <shaderMaterial
            ref={ring2MatRef}
            vertexShader={RING_VERTEX}
            fragmentShader={RING_FRAGMENT}
            uniforms={ring2Uniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>

        <lineSegments ref={ring3Ref} geometry={ring3Geom} frustumCulled={false}>
          <shaderMaterial
            ref={ring3MatRef}
            vertexShader={RING_VERTEX}
            fragmentShader={RING_FRAGMENT}
            uniforms={ring3Uniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>
      </group>

      {/* Undulating 3D Guidance Horizon Contour Grid */}
      <lineSegments geometry={gridGeom} frustumCulled={false}>
        <shaderMaterial
          ref={gridMatRef}
          vertexShader={GRID_VERTEX}
          fragmentShader={GRID_FRAGMENT}
          uniforms={gridUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
