"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  INTRO_TOTAL_DURATION_SECONDS,
  createIntroTimeline,
  type IntroAnimationState,
  type IntroSceneId,
} from "../engine/introTimeline";
import {
  CONSTELLATION_FRAGMENT_SHADER,
  CONSTELLATION_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
} from "../engine/particleShaders";
import {
  buildParticleGeometryBuffers,
  type BakedParticleTargets,
} from "../engine/targetSampler";
import { computeRevealRect } from "./BrandRevealOverlay";

export interface ParticleSwarmMeshProps {
  bakedTargets: BakedParticleTargets;
  particleBudget: number;
  seekSeconds?: number | null;
  stateRef: RefObject<IntroAnimationState>;
  skipRequestedRef: RefObject<boolean>;
  backdropRef: RefObject<HTMLDivElement | null>;
  onSceneChange: (scene: IntroSceneId) => void;
  onComplete: () => void;
  onWebGLContextLost: () => void;
}

export function ParticleSwarmMesh({
  bakedTargets,
  particleBudget,
  seekSeconds = null,
  stateRef,
  skipRequestedRef,
  backdropRef,
  onSceneChange,
  onComplete,
  onWebGLContextLost,
}: ParticleSwarmMeshProps) {
  const { gl, size, invalidate } = useThree();
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const lineMaterialRef = useRef<THREE.ShaderMaterial | null>(null);

  const buffers = useMemo(
    () => buildParticleGeometryBuffers(bakedTargets, particleBudget),
    [bakedTargets, particleBudget],
  );

  // Align converged particle bounds 1:1 with the crisp Image 2 plaque artwork
  const { targetScale, targetOffsetX, targetOffsetY } = useMemo(() => {
    const halfW = bakedTargets.contentSpan?.halfW ?? 1.039;
    const halfH = bakedTargets.contentSpan?.halfH ?? 0.853;
    return computeRevealRect(size.width, size.height, halfW, halfH);
  }, [size.width, size.height, bakedTargets.contentSpan]);

  const pointsGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(buffers.initialPositions, 3));
    geom.setAttribute("aConnectPos", new THREE.BufferAttribute(buffers.connectPositions, 3));
    geom.setAttribute("aGuidePos", new THREE.BufferAttribute(buffers.guidePositions, 3));
    geom.setAttribute("aTargetPos", new THREE.BufferAttribute(buffers.targetPositions, 3));
    geom.setAttribute("aInitialColor", new THREE.BufferAttribute(buffers.initialColors, 3));
    geom.setAttribute("aConnectColor", new THREE.BufferAttribute(buffers.connectColors, 3));
    geom.setAttribute("aGuideColor", new THREE.BufferAttribute(buffers.guideColors, 3));
    geom.setAttribute("aTargetColor", new THREE.BufferAttribute(buffers.targetColors, 3));
    geom.setAttribute("aSeed", new THREE.BufferAttribute(buffers.seeds, 1));
    geom.setAttribute("aZone", new THREE.BufferAttribute(buffers.zones, 1));
    return geom;
  }, [buffers]);

  const linesGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(buffers.constellationEdges, 3));
    return geom;
  }, [buffers]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uConnect: { value: 0 },
      uGuide: { value: 0 },
      uAssemble: { value: 0 },
      uRevealFade: { value: 0 },
      uScatter: { value: 0 },
      uFadeIn: { value: 0 },
      uTargetScale: { value: targetScale },
      uTargetOffsetX: { value: targetOffsetX },
      uTargetOffsetY: { value: targetOffsetY },
      uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 2) : 1 },
      uPointScale: { value: particleBudget <= 30000 ? 0.90 : particleBudget <= 54000 ? 0.78 : 0.70 },
    }),
    [particleBudget, targetScale, targetOffsetX, targetOffsetY],
  );

  const lineUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uLineOpacity: { value: 0 },
      uColor: { value: new THREE.Color("#E5C8A3") },
    }),
    [],
  );

  useEffect(() => {
    const shaderMat = materialRef.current;
    const lineMat = lineMaterialRef.current;
    return () => {
      pointsGeometry.dispose();
      linesGeometry.dispose();
      shaderMat?.dispose();
      lineMat?.dispose();
    };
  }, [pointsGeometry, linesGeometry]);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleLost = (event: Event) => {
      event.preventDefault();
      onWebGLContextLost();
    };
    canvas.addEventListener("webglcontextlost", handleLost);
    return () => canvas.removeEventListener("webglcontextlost", handleLost);
  }, [gl, onWebGLContextLost]);

  useEffect(() => {
    const animState = stateRef.current;
    const controller = createIntroTimeline(animState, {
      onSceneChange,
      onComplete,
    });

    let raf1 = 0;
    let raf2 = 0;
    if (typeof seekSeconds === "number" && Number.isFinite(seekSeconds)) {
      const clamped = Math.max(0, Math.min(seekSeconds, INTRO_TOTAL_DURATION_SECONDS - 0.05));
      controller.timeline.seek(clamped, false);
      controller.timeline.pause();
      if (backdropRef.current) {
        backdropRef.current.style.opacity = String(animState.overlayOpacity);
      }
      invalidate();
    } else {
      // Wait for initial WebGL upload/first paint so Scene 1 is never clipped by shader compile
      controller.timeline.pause(0);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          controller.timeline.play(0);
        });
      });
    }

    const skipCheckId = window.setInterval(() => {
      if (skipRequestedRef.current) {
        controller.skip();
      }
    }, 50);

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearInterval(skipCheckId);
      controller.dispose();
    };
  }, [backdropRef, invalidate, onComplete, onSceneChange, seekSeconds, skipRequestedRef, stateRef]);

  useFrame((rootState) => {
    const anim = stateRef.current;
    const elapsed =
      typeof seekSeconds === "number" && Number.isFinite(seekSeconds)
        ? seekSeconds + rootState.clock.elapsedTime
        : rootState.clock.elapsedTime;

    const mat = materialRef.current;
    if (mat) {
      mat.uniforms.uTime!.value = elapsed;
      mat.uniforms.uFadeIn!.value = anim.fadeIn;
      mat.uniforms.uConnect!.value = anim.connect;
      mat.uniforms.uGuide!.value = anim.guide;
      mat.uniforms.uAssemble!.value = anim.assemble;
      mat.uniforms.uRevealFade!.value = anim.revealOpacity;
      mat.uniforms.uScatter!.value = anim.scatter;
      mat.uniforms.uTargetScale!.value = targetScale;
      mat.uniforms.uTargetOffsetX!.value = targetOffsetX;
      mat.uniforms.uTargetOffsetY!.value = targetOffsetY;
    }

    const lineMat = lineMaterialRef.current;
    if (lineMat) {
      lineMat.uniforms.uTime!.value = elapsed;
      lineMat.uniforms.uAssemble!.value = anim.assemble;
      lineMat.uniforms.uLineOpacity!.value = anim.lineOpacity;
    }

    if (backdropRef.current) {
      backdropRef.current.style.opacity = String(anim.overlayOpacity);
    }
  });

  return (
    <>
      <points geometry={pointsGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={materialRef}
          vertexShader={PARTICLE_VERTEX_SHADER}
          fragmentShader={PARTICLE_FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.NormalBlending}
        />
      </points>

      <lineSegments geometry={linesGeometry} frustumCulled={false}>
        <shaderMaterial
          ref={lineMaterialRef}
          vertexShader={CONSTELLATION_VERTEX_SHADER}
          fragmentShader={CONSTELLATION_FRAGMENT_SHADER}
          uniforms={lineUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
    </>
  );
}
