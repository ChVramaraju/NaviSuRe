import type { NaviSureServiceAdapter } from "@navisure/api-client";
import { mockServiceAdapter } from "./mock-adapter";

export function getServiceMode(): "mock" | "live" {
  // Stage F0 always defaults to mock until Stage F8 live FastAPI/Supabase integration is verified.
  return process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "live" : "mock";
}

export function getNaviSureService(): NaviSureServiceAdapter {
  // Live adapter will be wired in Stage F8 after FastAPI contracts are deployed.
  return mockServiceAdapter;
}
