"use client";

import { useEffect, useState } from "react";

export interface ActiveSectionState {
  activeId: string;
  isScrolled: boolean;
}

/**
 * Tracks sticky scroll elevation and active section anchor via IntersectionObserver
 * without attaching heavy per-frame React state listeners.
 */
export function useActiveSection(
  sectionIds: readonly string[],
  defaultId = "hero",
): ActiveSectionState {
  const [activeId, setActiveId] = useState<string>(defaultId);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);

  useEffect(() => {
    const updateScroll = () => {
      setIsScrolled(window.scrollY > 16);
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const ratios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        let bestId: string | null = null;
        let bestRatio = 0;
        for (const id of sectionIds) {
          const ratio = ratios.get(id) ?? 0;
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }

        if (bestId) {
          setActiveId(bestId);
        }
      },
      {
        rootMargin: "-96px 0px -45% 0px",
        threshold: [0, 0.15, 0.35, 0.6],
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sectionIds]);

  return { activeId, isScrolled };
}
