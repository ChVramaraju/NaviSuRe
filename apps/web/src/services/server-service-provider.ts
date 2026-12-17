import type { NaviSureServiceAdapter } from "@navisure/api-client";
import { getServerSupabaseAccessToken } from "@/lib/supabase/server";
import { createLiveServiceAdapter } from "./live-adapter";
import { mockServiceAdapter } from "./mock-adapter";
import { getServiceMode } from "./service-provider";

/**
 * Server-Component / Route-Handler service factory.
 * In `live` mode, injects cookie-backed Supabase SSR JWT resolution so Server Components
 * authenticate as the signed-in user rather than receiving a `null` browser token.
 */
export function getServerNaviSureService(): NaviSureServiceAdapter {
  if (getServiceMode() === "live") {
    return createLiveServiceAdapter({
      getAccessToken: getServerSupabaseAccessToken,
    });
  }
  return mockServiceAdapter;
}
