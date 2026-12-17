import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelLifecycleStatus } from "@navisure/shared-types";
import { ModelRegistryOpsExperience } from "@/features/admin-portal/components/ModelRegistryOpsExperience";
import { buildInitialModelOpsEntries } from "@/features/admin-portal/services/adminPortalAdapter";
import { useAdminPortalStore } from "@/features/admin-portal/store/useAdminPortalStore";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/admin/models",
}));

describe("Admin Model Registry — 9-state lifecycle rendering & ZeroGPU quota visibility", () => {
  afterEach(() => {
    cleanup();
    useAdminPortalStore.setState({
      models: buildInitialModelOpsEntries(),
      liveHydrated: false,
    });
  });

  it("renders distinct badges for all 9 canonical lifecycle states and ZeroGPU quota usage", () => {
    const base = buildInitialModelOpsEntries();
    const statesBatch1: ModelLifecycleStatus[] = [
      "registered",
      "configured",
      "loading",
      "ready",
      "healthy",
      "degraded",
    ];
    useAdminPortalStore.setState({
      models: base.map((entry, idx) => ({
        ...entry,
        status: statesBatch1[idx]!,
        computeTier: idx < 2 ? "cpu" : "zero_gpu",
        checkpointProvenance: idx < 2 ? "fine_tuned_synthetic_domain" : "pretrained",
        zerogpuQuota: {
          dailyLimitSeconds: 300,
          usedSeconds: 45,
          remainingSeconds: 255,
          exhausted: false,
          resetAt: null,
          lastExhaustedReason: null,
        },
      })),
    });

    const { rerender } = render(<ModelRegistryOpsExperience />);
    expect(screen.getByText("Registered")).toBeInTheDocument();
    expect(screen.getByText("Configured")).toBeInTheDocument();
    expect(screen.getByText("Loading")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("Degraded")).toBeInTheDocument();
    expect(screen.getByText(/ZeroGPU Quota: 255s \/ 300s free/i)).toBeInTheDocument();

    const statesBatch2: ModelLifecycleStatus[] = [
      "healthy",
      "healthy",
      "quota_exhausted",
      "unavailable",
      "not_deployed",
      "quota_exhausted",
    ];
    useAdminPortalStore.setState({
      models: base.map((entry, idx) => ({
        ...entry,
        status: statesBatch2[idx]!,
        lastError: statesBatch2[idx] === "quota_exhausted" ? "ZeroGPU 300s limit reached" : null,
        zerogpuQuota: {
          dailyLimitSeconds: 300,
          usedSeconds: 300,
          remainingSeconds: 0,
          exhausted: true,
          resetAt: null,
          lastExhaustedReason: "Daily ZeroGPU quota reached",
        },
      })),
    });

    rerender(<ModelRegistryOpsExperience />);
    expect(screen.getAllByText("Quota exhausted").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText("Not deployed")).toBeInTheDocument();
    expect(screen.getByText(/ZeroGPU Quota: 0s \/ 300s free/i)).toBeInTheDocument();
  });
});
