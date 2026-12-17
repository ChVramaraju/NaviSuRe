import { describe, expect, it } from "vitest";
import {
  canAccessAdminWorkspace,
  canAccessAdvisorWorkspace,
  getWorkspaceLinksForRoles,
  normalizeAvailableRoles,
  resolveDefaultRouteForRole,
  resolvePostAuthDestination,
} from "../role-routing";

describe("P0 role-routing & multi-role resolution", () => {
  it("resolves authoritative default routes for every role", () => {
    expect(resolveDefaultRouteForRole("admin")).toBe("/admin");
    expect(resolveDefaultRouteForRole("ops")).toBe("/admin");
    expect(resolveDefaultRouteForRole("advisor")).toBe("/advisor/dashboard");
    expect(resolveDefaultRouteForRole("customer")).toBe("/dashboard");
    expect(resolveDefaultRouteForRole(null)).toBe("/dashboard");
  });

  it("lands multi-role admin+customer on /admin by default when no explicit nextPath", () => {
    const dest = resolvePostAuthDestination({
      nextPath: null,
      role: "admin",
      availableRoles: ["admin", "customer"],
    });
    expect(dest).toBe("/admin");
  });

  it("preserves authorized deep links and rejects unauthorized cross-role next paths", () => {
    expect(
      resolvePostAuthDestination({
        nextPath: "/admin/ingestion",
        role: "admin",
        availableRoles: ["admin", "customer"],
      }),
    ).toBe("/admin/ingestion");

    expect(
      resolvePostAuthDestination({
        nextPath: "/admin/ingestion",
        role: "customer",
        availableRoles: ["customer"],
      }),
    ).toBe("/dashboard");

    expect(
      resolvePostAuthDestination({
        nextPath: "/advisor/appointments",
        role: "customer",
        availableRoles: ["customer"],
      }),
    ).toBe("/dashboard");

    expect(
      resolvePostAuthDestination({
        nextPath: "//evil.example/phish",
        role: "admin",
        availableRoles: ["admin"],
      }),
    ).toBe("/admin");

    expect(
      resolvePostAuthDestination({
        nextPath: "/",
        role: "admin",
        availableRoles: ["admin", "customer"],
      }),
    ).toBe("/admin");
  });

  it("builds authorized workspace switcher links strictly from server-verified roles", () => {
    expect(normalizeAvailableRoles("admin", ["customer", "admin"])).toEqual([
      "admin",
      "customer",
    ]);
    expect(canAccessAdminWorkspace("admin", ["admin", "customer"])).toBe(true);
    expect(canAccessAdminWorkspace("customer", ["customer"])).toBe(false);
    expect(canAccessAdvisorWorkspace("advisor", ["advisor", "customer"])).toBe(true);
    expect(canAccessAdvisorWorkspace("customer", ["customer"])).toBe(false);

    const links = getWorkspaceLinksForRoles(["admin", "customer"]);
    expect(links.map((l) => l.href)).toEqual(["/admin", "/dashboard"]);
  });
});
