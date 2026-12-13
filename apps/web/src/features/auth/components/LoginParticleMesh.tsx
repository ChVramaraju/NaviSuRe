"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  LOGIN_PARTICLE_FRAGMENT_SHADER,
  LOGIN_PARTICLE_VERTEX_SHADER,
  buildLoginParticleBuffers,
} from "../engine/loginParticleField";

export interface LoginParticleMeshProps {
  particleBudget: number;
  pointerRef: RefObject<{ x: number; y: number }>;
  onWebGLContextLost: () => void;
}

export function LoginParticleMesh({
  particleBudget,
  pointerRef,
  onWebGLContextLost,
}: LoginParticleMeshProps) {
  const { gl, size } = useThree();
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const smoothedPointerRef = useRef({ x: 0, y: 0 });

  const buffers = useMemo(() => buildLoginParticleBuffers(particleBudget), [particleBudget]);

  const geometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(buffers.positions, 3));
    geom.setAttribute("aTarget", new THREE.BufferAttribute(buffers.targets, 3));
    geom.setAttribute("aParams", new THREE.BufferAttribute(buffers.params, 4));
    geom.setAttribute("aColor", new THREE.BufferAttribute(buffers.colors, 3));
    geom.setAttribute("aSeed", new THREE.BufferAttribute(buffers.seeds, 1));
    return geom;
  }, [buffers]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPixelRatio: {
        value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 2) : 1,
      },
      uWidthScale: { value: Math.max(0.72, Math.min(1.22, size.width / 660)) },
    }),
    [size.width],
  );

  useEffect(() => {
    const mat = materialRef.current;
    return () => {
      geometry.dispose();
      mat?.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      onWebGLContextLost();
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);
    return () => canvas.removeEventListener("webglcontextlost", handleContextLost);
  }, [gl, onWebGLContextLost]);

  useFrame((rootState) => {
    const mat = materialRef.current;
    if (!mat) return;

    const targetPointer = pointerRef.current;
    const smoothed = smoothedPointerRef.current;
    smoothed.x += (targetPointer.x - smoothed.x) * 0.06;
    smoothed.y += (targetPointer.y - smoothed.y) * 0.06;

    mat.uniforms.uTime!.value = rootState.clock.elapsedTime;
    (mat.uniforms.uPointer!.value as THREE.Vector2).set(smoothed.x, smoothed.y);
    mat.uniforms.uWidthScale!.value = Math.max(0.72, Math.min(1.22, size.width / 660));
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={materialRef}
        vertexShader={LOGIN_PARTICLE_VERTEX_SHADER}
        fragmentShader={LOGIN_PARTICLE_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
