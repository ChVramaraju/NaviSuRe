"use client";

import { useEffect, useRef, useState } from "react";
import type {
  AuthSession,
  ConsentRecord,
  CustomerDiscoveryProfile,
} from "@navisure/shared-types";
import { getNaviSureService } from "@/services/service-provider";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import {
  useCustomerWorkspaceStore,
  type WorkspaceCapabilities,
} from "../store/useCustomerWorkspaceStore";

export type LiveSessionResolutionStatus =
  | "mock"
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

/**
 * Shared client-side identity & workspace hydration guard for all Customer shells.
 * Ensures SSR-resolved `session` and client-side session/consents stay synchronized
 * without ever substituting synthetic `Aarav` defaults in `live` mode.
 */
export function useLiveCustomerSessionSync(params: {
  serviceMode: "mock" | "live";
  ssrSession: AuthSession | null;
  initialConsents?: ConsentRecord[];
  initialProfile?: CustomerDiscoveryProfile | null;
  initialCapabilities?: WorkspaceCapabilities;
}): {
  activeSession: AuthSession | null;
  sessionStatus: LiveSessionResolutionStatus;
  hydratedProfile: CustomerDiscoveryProfile | null | undefined;
} {
  const { serviceMode, ssrSession, initialConsents, initialProfile, initialCapabilities } = params;

  const [clientSession, setClientSession] = useState<AuthSession | null>(ssrSession);
  const [hydratedProfile, setHydratedProfile] = useState<CustomerDiscoveryProfile | null | undefined>(
    initialProfile,
  );
  const [sessionStatus, setSessionStatus] = useState<LiveSessionResolutionStatus>(() => {
    if (serviceMode === "mock") return "mock";
    return ssrSession ? "authenticated" : "loading";
  });

  const latestPropsRef = useRef({
    ssrSession,
    initialConsents,
    initialProfile,
    initialCapabilities,
  });
  useEffect(() => {
    latestPropsRef.current = {
      ssrSession,
      initialConsents,
      initialProfile,
      initialCapabilities,
    };
  });

  const hydratedSignatureRef = useRef<string | null>(null);

  const ssrUserId = ssrSession?.userId ?? null;
  const ssrFullName = ssrSession?.fullName ?? null;
  const ssrEmail = ssrSession?.email ?? null;
  const ssrCompletion = ssrSession?.onboardingCompletionPercent ?? null;
  const ssrHasProfile = ssrSession?.hasCustomerProfile ?? false;
  const initialConsentCount = initialConsents !== undefined ? initialConsents.length : -1;
  const hasInitialProfile = initialProfile !== undefined ? (initialProfile ? 1 : 0) : -1;

  useEffect(() => {
    if (serviceMode !== "live") return;
    let active = true;
    const service = getNaviSureService();
    const {
      ssrSession: currentSsrSession,
      initialConsents: seedConsents,
      initialProfile: seedProfile,
      initialCapabilities: seedCaps,
    } = latestPropsRef.current;

    const syncFromSession = async (targetSession: AuthSession) => {
      if (!active) return;
      const syncSignature = `${targetSession.userId}:${targetSession.fullName}:${initialConsentCount}:${hasInitialProfile}:${targetSession.onboardingCompletionPercent ?? "none"}`;
      const storeState = useCustomerWorkspaceStore.getState();

      setClientSession((prev) =>
        prev?.userId === targetSession.userId &&
        prev?.fullName === targetSession.fullName &&
        prev?.email === targetSession.email &&
        prev?.onboardingCompletionPercent === targetSession.onboardingCompletionPercent
          ? prev
          : targetSession,
      );
      setSessionStatus((prev) => (prev === "authenticated" ? prev : "authenticated"));

      if (
        hydratedSignatureRef.current === syncSignature &&
        storeState.hydratedUserId === targetSession.userId
      ) {
        return;
      }

      if (
        storeState.hydratedUserId === targetSession.userId &&
        seedConsents === undefined &&
        seedProfile === undefined
      ) {
        hydratedSignatureRef.current = syncSignature;
        return;
      }

      const [consents, profile] = await Promise.all([
        seedConsents !== undefined
          ? Promise.resolve(seedConsents)
          : service.listConsents().catch(() => []),
        seedProfile !== undefined
          ? Promise.resolve(seedProfile)
          : service.getDiscoveryProfile().catch(() => null),
      ]);

      if (!active) return;
      hydratedSignatureRef.current = syncSignature;
      if (profile?.onboardingRecordSnapshot) {
        useOnboardingStore
          .getState()
          .hydrateFromDatabaseRecord(profile.onboardingRecordSnapshot);
      }
      setHydratedProfile((prev) => (prev === profile ? prev : profile));
      storeState.hydrateLiveSession({
        session: targetSession,
        profile,
        consents,
        capabilities: seedCaps,
      });
    };

    if (currentSsrSession) {
      void syncFromSession(currentSsrSession);
      return () => {
        active = false;
      };
    }

    service
      .getCurrentSession()
      .then((liveSession) => {
        if (!active) return;
        const storeState = useCustomerWorkspaceStore.getState();
        if (!liveSession) {
          setClientSession(null);
          setSessionStatus("unauthenticated");
          if (storeState.hydratedUserId !== null) {
            hydratedSignatureRef.current = null;
            storeState.clearLiveSession();
          }
          return;
        }
        return syncFromSession(liveSession);
      })
      .catch(() => {
        if (!active) return;
        const storeState = useCustomerWorkspaceStore.getState();
        setClientSession(null);
        setSessionStatus("error");
        if (storeState.hydratedUserId !== null) {
          hydratedSignatureRef.current = null;
          storeState.clearLiveSession();
        }
      });

    return () => {
      active = false;
    };
  }, [
    serviceMode,
    ssrUserId,
    ssrFullName,
    ssrEmail,
    ssrCompletion,
    ssrHasProfile,
    initialConsentCount,
    hasInitialProfile,
  ]);

  return {
    activeSession: serviceMode === "live" ? ssrSession ?? clientSession : ssrSession,
    sessionStatus,
    hydratedProfile,
  };
}
