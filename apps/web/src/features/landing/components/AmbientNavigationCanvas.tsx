"use client";

import { useEffect, useRef, useState } from "react";
import {
  createAmbientGlyphAtlas,
  createAmbientNodes,
  createGuidanceSplines,
  drawMinimalJewelGlyph,
  hexToRgba,
  projectAmbientNode,
  resolveAmbientPalette,
  selectAmbientBudget,
  type AmbientGlyphAtlas,
  type AmbientPalette,
  type AmbientRipple,
  type ProjectedNode,
} from "../engine/ambientField";

type AmbientMode = "animated" | "reduced-motion" | "fallback";

export interface AmbientNavigationCanvasProps {
  className?: string;
}

function getToneHex(palette: AmbientPalette, tone: "primary" | "secondary" | "accent" | "ink") {
  switch (tone) {
    case "primary":
      return palette.primary;
    case "secondary":
      return palette.secondary;
    case "accent":
      return palette.accent;
    case "ink":
      return palette.ink;
  }
}

export function AmbientNavigationCanvas({ className = "" }: AmbientNavigationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ambientMode, setAmbientMode] = useState<AmbientMode>("animated");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) {
      setAmbientMode("fallback");
      return;
    }

    const reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarsePointerMql = window.matchMedia("(pointer: coarse)");

    let isReducedMotion = reducedMotionMql.matches;
    let isTouchDevice = coarsePointerMql.matches;
    setAmbientMode(isReducedMotion ? "reduced-motion" : "animated");

    let width = window.innerWidth || 1280;
    let height = window.innerHeight || 720;
    let budget = selectAmbientBudget(width, navigator.hardwareConcurrency || 4);
    let nodes = createAmbientNodes(budget.nodeCount, width / height);
    let splines = createGuidanceSplines(budget.splineCount);
    let palette = resolveAmbientPalette(document.documentElement);
    let currentDpr = Math.min(window.devicePixelRatio || 1, budget.dprCap);
    let atlas: AmbientGlyphAtlas | null = createAmbientGlyphAtlas(palette, currentDpr);

    const rebuildAtlas = () => {
      atlas?.dispose();
      atlas = createAmbientGlyphAtlas(palette, currentDpr);
    };

    // Pre-allocated simulation state (zero per-frame React state updates)
    const pointer = {
      active: false,
      targetX: width * 0.5,
      targetY: height * 0.45,
      currentX: width * 0.5,
      currentY: height * 0.45,
      normX: 0,
      normY: 0,
      lastRippleAt: 0,
    };
    let scrollY = window.scrollY || 0;
    const ripples: AmbientRipple[] = [];
    let rafId = 0;
    let isDisposed = false;
    let lastTimestamp = performance.now();
    let elapsedTime = 0;

    const sizeCanvas = () => {
      const nextWidth = Math.max(320, window.innerWidth || 1280);
      const nextHeight = Math.max(320, window.innerHeight || 720);
      const nextBudget = selectAmbientBudget(nextWidth, navigator.hardwareConcurrency || 4);
      const dpr = Math.min(window.devicePixelRatio || 1, nextBudget.dprCap);

      const nextAspect = nextWidth / nextHeight;
      const aspectShifted = Math.abs(nextAspect - width / height) > 0.25;
      if (nextBudget.nodeCount !== budget.nodeCount || aspectShifted) {
        budget = nextBudget;
        nodes = createAmbientNodes(budget.nodeCount, nextAspect);
        splines = createGuidanceSplines(budget.splineCount);
      } else {
        budget = nextBudget;
      }

      width = nextWidth;
      height = nextHeight;
      if (dpr !== currentDpr) {
        currentDpr = dpr;
        rebuildAtlas();
      } else {
        currentDpr = dpr;
      }
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const spawnRipple = (x: number, y: number, tone: "accent" | "primary" = "accent") => {
      if (isReducedMotion) return;
      if (ripples.length >= budget.maxRipples) {
        ripples.shift();
      }
      ripples.push({
        x,
        y,
        age: 0,
        duration: 1.45,
        maxRadius: width < 768 ? 96 : 142,
        tone,
      });
    };

    const drawFrame = (dt: number) => {
      if (!ctx) return;

      // Smooth framerate-independent pointer damping
      const lerpAlpha = 1 - Math.exp(-dt * 5.2);
      pointer.currentX += (pointer.targetX - pointer.currentX) * lerpAlpha;
      pointer.currentY += (pointer.targetY - pointer.currentY) * lerpAlpha;

      const targetNormX = width > 0 ? ((pointer.currentX / width) - 0.5) * 2 : 0;
      const targetNormY = height > 0 ? ((pointer.currentY / height) - 0.5) * 2 : 0;
      pointer.normX += (targetNormX - pointer.normX) * lerpAlpha;
      pointer.normY += (targetNormY - pointer.normY) * lerpAlpha;

      ctx.clearRect(0, 0, width, height);

      // 1. Subtle theme-harmonized atmospheric depth washes
      if (typeof ctx.createRadialGradient === "function") {
        const g1 = ctx.createRadialGradient(
          width * 0.2 + pointer.normX * 18,
          height * 0.25 + pointer.normY * 14,
          10,
          width * 0.2 + pointer.normX * 18,
          height * 0.25 + pointer.normY * 14,
          Math.max(width, height) * 0.55,
        );
        g1.addColorStop(0, palette.washColors[0]);
        g1.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, width, height);

        const g2 = ctx.createRadialGradient(
          width * 0.8 - pointer.normX * 16,
          height * 0.72 - pointer.normY * 12,
          10,
          width * 0.8 - pointer.normX * 16,
          height * 0.72 - pointer.normY * 12,
          Math.max(width, height) * 0.5,
        );
        g2.addColorStop(0, palette.washColors[1]);
        g2.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Flowing Bezier guidance curves (parallax + scroll-aware continuity)
      const segments = 24;
      for (const spline of splines) {
        const layerShiftX = pointer.normX * (6 + spline.layer * 7);
        const layerShiftY = pointer.normY * (5 + spline.layer * 6);
        const scrollShift = (scrollY * (0.02 + spline.layer * 0.025)) % (height * 0.45);
        const yCenter = spline.baseYRatio * height + layerShiftY - scrollShift * 0.5;
        const splineColor = getToneHex(palette, spline.tone);
        const alpha = spline.tone === "accent" ? palette.splineAlphas[0] : palette.splineAlphas[1];

        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const u = s / segments;
          const px = -40 + u * (width + 80) + layerShiftX * 0.4;
          const wave =
            Math.sin(u * Math.PI * spline.frequency + elapsedTime * spline.speed + spline.phase) *
              spline.amplitude +
            Math.cos(u * Math.PI * 0.7 - elapsedTime * 0.18 + spline.phase) *
              (spline.amplitude * 0.35);

          let py = yCenter + wave;
          if (!isTouchDevice && pointer.active) {
            const dx = px - pointer.currentX;
            const dy = py - pointer.currentY;
            const d2 = dx * dx + dy * dy;
            if (d2 < budget.pointerRadius * budget.pointerRadius) {
              const factor = 1 - Math.sqrt(d2) / budget.pointerRadius;
              py += (dy >= 0 ? 1 : -1) * factor * factor * 14;
            }
          }

          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = hexToRgba(splineColor, alpha);
        ctx.lineWidth = spline.lineWidth;
        ctx.stroke();
      }

      // 3. Project nodes in 3 parallax layers + pointer deflection
      const projected: ProjectedNode[] = new Array(nodes.length);
      for (let i = 0; i < nodes.length; i++) {
        projected[i] = projectAmbientNode(nodes[i]!, {
          width,
          height,
          time: elapsedTime,
          pointerNormX: pointer.normX,
          pointerNormY: pointer.normY,
          pointerScreenX: pointer.currentX,
          pointerScreenY: pointer.currentY,
          pointerActive: !isTouchDevice && pointer.active,
          pointerRadius: budget.pointerRadius,
          scrollY,
        });
      }

      // 4. Constellation connections (capped budget + subtle pointer proximity emphasis)
      let edgesDrawn = 0;
      const maxDistSq = budget.connectionDistance * budget.connectionDistance;
      ctx.lineWidth = 0.85;

      for (let i = 0; i < projected.length && edgesDrawn < budget.maxConnections; i++) {
        const a = projected[i]!;
        for (let j = i + 1; j < projected.length && edgesDrawn < budget.maxConnections; j++) {
          const b = projected[j]!;
          if (Math.abs(a.layer - b.layer) > 1) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < maxDistSq) {
            const closeness = 1 - Math.sqrt(d2) / budget.connectionDistance;
            const cursorBoost = Math.max(a.proximity, b.proximity) * 0.16;
            const lineAlpha = Math.min(0.42, closeness * palette.connectionAlpha + cursorBoost);
            if (lineAlpha > 0.025) {
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = hexToRgba(
                a.tone === "accent" || b.tone === "accent" ? palette.accent : palette.secondary,
                lineAlpha,
              );
              ctx.stroke();
              edgesDrawn++;
            }
          }
        }
      }

      // Fine constellation links toward active desktop pointer
      if (!isTouchDevice && pointer.active) {
        let pointerLinks = 0;
        for (let i = 0; i < projected.length && pointerLinks < 8; i++) {
          const p = projected[i]!;
          if (p.proximity > 0.12) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.currentX, pointer.currentY);
            ctx.strokeStyle = hexToRgba(palette.accent, p.proximity * 0.26);
            ctx.lineWidth = 0.8;
            ctx.stroke();
            pointerLinks++;
          }
        }
      }

      // 5. Draw individual rotated minimal-jewel glyphs using 2-tier Hi-DPI sprite atlas (or vector fallback)
      const [minAlpha, maxAlpha] = palette.nodeAlphaRange;
      for (const p of projected) {
        const depthAlpha = minAlpha + (p.layer / 2) * (maxAlpha - minAlpha);
        const tierCap = p.tier === "highlight" ? 0.78 : 0.95;
        const alpha = Math.min(tierCap, depthAlpha + p.proximity * 0.14);
        const drawSize = p.glyphSize * (1 + p.proximity * 0.12);
        const sprite = atlas?.getSprite(p.glyph, p.tier, p.isLuminous) ?? null;

        if (sprite && typeof ctx.drawImage === "function") {
          const span = drawSize * sprite.drawSpanFactor;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = alpha;
          ctx.drawImage(sprite.canvas, -span * 0.5, -span * 0.5, span, span);
          ctx.restore();
        } else {
          drawMinimalJewelGlyph(ctx, {
            glyph: p.glyph,
            cx: p.x,
            cy: p.y,
            size: drawSize,
            angle: p.angle,
            palette,
            alpha,
            withGlow: p.isLuminous,
          });
        }
      }

      // 6. Restrained expanding ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i]!;
        rip.age += dt;
        const progress = rip.age / rip.duration;
        if (progress >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const r = 10 + easeOut * rip.maxRadius;
        const alpha = (1 - progress) * palette.rippleAlpha;
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(
          rip.tone === "accent" ? palette.accent : palette.primary,
          alpha,
        );
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      if (isDisposed || isReducedMotion || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      elapsedTime += dt;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (isDisposed || isReducedMotion || document.hidden || rafId !== 0) return;
      lastTimestamp = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (isTouchDevice || event.pointerType === "touch") return;
      pointer.active = true;
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;

      const dx = pointer.targetX - pointer.currentX;
      const dy = pointer.targetY - pointer.currentY;
      const now = performance.now();
      if (dx * dx + dy * dy > 1900 && now - pointer.lastRippleAt > 650) {
        pointer.lastRippleAt = now;
        spawnRipple(event.clientX, event.clientY, "accent");
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (isTouchDevice || event.pointerType === "touch") return;
      pointer.active = true;
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      pointer.lastRippleAt = performance.now();
      spawnRipple(event.clientX, event.clientY, "primary");
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const handleScroll = () => {
      scrollY = window.scrollY || 0;
      if (isReducedMotion) {
        drawFrame(0);
      }
    };

    const handleResize = () => {
      sizeCanvas();
      if (isReducedMotion) {
        drawFrame(0);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else if (!isReducedMotion) {
        startLoop();
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      isReducedMotion = event.matches;
      setAmbientMode(isReducedMotion ? "reduced-motion" : "animated");
      if (isReducedMotion) {
        stopLoop();
        drawFrame(0);
      } else {
        startLoop();
      }
    };

    const handleCoarseChange = (event: MediaQueryListEvent) => {
      isTouchDevice = event.matches;
      if (isTouchDevice) {
        pointer.active = false;
      }
    };

    const themeObserver = new MutationObserver(() => {
      palette = resolveAmbientPalette(document.documentElement);
      rebuildAtlas();
      if (isReducedMotion) {
        drawFrame(0);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });

    sizeCanvas();
    drawFrame(0);
    if (!isReducedMotion && !document.hidden) {
      startLoop();
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("blur", handlePointerLeave);
    document.addEventListener("mouseleave", handlePointerLeave);
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    reducedMotionMql.addEventListener("change", handleMotionChange);
    coarsePointerMql.addEventListener("change", handleCoarseChange);

    return () => {
      isDisposed = true;
      stopLoop();
      atlas?.dispose();
      themeObserver.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("blur", handlePointerLeave);
      document.removeEventListener("mouseleave", handlePointerLeave);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedMotionMql.removeEventListener("change", handleMotionChange);
      coarsePointerMql.removeEventListener("change", handleCoarseChange);
    };
  }, []);

  if (ambientMode === "fallback") {
    return (
      <div
        aria-hidden="true"
        data-testid="ambient-navigation-canvas"
        data-ambient-mode="fallback"
        className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${className}`}
        style={{
          background:
            "radial-gradient(circle at 20% 22%, color-mix(in srgb, var(--nsr-accent) 12%, transparent), transparent 55%), radial-gradient(circle at 82% 72%, color-mix(in srgb, var(--nsr-secondary) 10%, transparent), transparent 52%)",
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="ambient-navigation-canvas"
      data-ambient-mode={ambientMode}
      style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }}
      className={`pointer-events-none fixed inset-0 z-0 block h-full w-full select-none ${className}`}
    />
  );
}
