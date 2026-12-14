import type { NaviSureServiceAdapter } from "@navisure/api-client";
import { ensureBrowserAuthTokenProviderRegistered, liveServiceAdapter } from "./live-adapter";
import { mockServiceAdapter } from "./mock-adapter";

export function getServiceMode(): "mock" | "live" {
  return process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "live" : "mock";
}

export function getNaviSureService(): NaviSureServiceAdapter {
  if (getServiceMode() === "live") {
    ensureBrowserAuthTokenProviderRegistered();
    return liveServiceAdapter;
  }
  return mockServiceAdapter;
}
