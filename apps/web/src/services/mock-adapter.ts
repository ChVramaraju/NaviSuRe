import { ApiConflictError } from "@navisure/api-client";
import type { NaviSureServiceAdapter } from "@navisure/api-client";
import type {
  AppointmentRecord,
  AuthSession,
  FutureShieldScenarioInput,
  FutureShieldScenarioResult,
} from "@navisure/shared-types";
import {
  MOCK_ADVISOR_SLOTS,
  MOCK_AUTH_CAPABILITIES,
  MOCK_CALCULATION_RUN,
  MOCK_CONSENTS,
  MOCK_DISCOVERY_PROFILE,
  MOCK_MODEL_HEALTH,
  MOCK_NOTIFICATION_PREFERENCES,
  MOCK_POLICYLENS_ANALYSES,
  MOCK_RECOMMENDATION_RUN,
  MOCK_VOICE_STATUS,
  SYNTHETIC_ADVISORS,
  SYNTHETIC_PRODUCTS,
} from "./mock-data";

export class MockNaviSureServiceAdapter implements NaviSureServiceAdapter {
  readonly mode = "mock" as const;

  async getAuthCapabilities() {
    return MOCK_AUTH_CAPABILITIES;
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    return null;
  }

  async listConsents() {
    return MOCK_CONSENTS;
  }

  async getDiscoveryProfile() {
    return MOCK_DISCOVERY_PROFILE;
  }

  async listCalculationRuns() {
    return [MOCK_CALCULATION_RUN];
  }

  async runFutureShieldScenario(
    input: FutureShieldScenarioInput,
  ): Promise<FutureShieldScenarioResult> {
    const baseSurplus =
      MOCK_DISCOVERY_PROFILE.monthlyIncomeInr -
      MOCK_DISCOVERY_PROFILE.monthlyHouseholdExpensesInr -
      MOCK_DISCOVERY_PROFILE.monthlyPersonalExpensesInr;
    const stressedIncome =
      MOCK_DISCOVERY_PROFILE.monthlyIncomeInr * (1 - input.incomeShockPercent / 100);
    const stressedExpenses =
      (MOCK_DISCOVERY_PROFILE.monthlyHouseholdExpensesInr +
        MOCK_DISCOVERY_PROFILE.monthlyPersonalExpensesInr) *
      (1 + input.expenseIncreasePercent / 100);
    const stressedSurplus = Math.round(stressedIncome - stressedExpenses);
    const baselineShortfall = Math.max(
      0,
      MOCK_CALCULATION_RUN.netRequiredCoverInr - input.proposedCoverInr,
    );

    return {
      scenarioId: "syn-fs-preview",
      input,
      baselineShortfallInr: baselineShortfall,
      stressedShortfallInr: Math.round(baselineShortfall * (1 + input.expenseIncreasePercent / 200)),
      monthlySurplusBeforeInr: baseSurplus,
      monthlySurplusAfterInr: stressedSurplus,
      premiumAffordabilityFlag:
        stressedSurplus > 10_000
          ? "sustainable_in_scenario"
          : stressedSurplus > 0
            ? "strained_in_scenario"
            : "unaffordable_in_scenario",
      isHypotheticalSensitivityOnly: true,
      assumptionsAndLimitations: [
        "Hypothetical sensitivity simulation only — never a guaranteed financial forecast.",
        "Stage F0 mock adapter; authoritative engine moves to FastAPI in Stage F3/F8.",
      ],
      dataOrigin: "mock_adapter",
    };
  }

  async listSyntheticProducts() {
    return SYNTHETIC_PRODUCTS;
  }

  async getLatestRecommendationRun() {
    return MOCK_RECOMMENDATION_RUN;
  }

  async listPolicyLensAnalyses() {
    return MOCK_POLICYLENS_ANALYSES;
  }

  async getVoiceProviderStatus() {
    return MOCK_VOICE_STATUS;
  }

  async listSyntheticAdvisors() {
    return SYNTHETIC_ADVISORS;
  }

  async listAdvisorSlots(advisorId: string) {
    return MOCK_ADVISOR_SLOTS.filter((slot) => slot.advisorId === advisorId);
  }

  async bookAppointment(input: { advisorId: string; slotId: string }): Promise<AppointmentRecord> {
    const slot = MOCK_ADVISOR_SLOTS.find(
      (item) => item.advisorId === input.advisorId && item.slotId === input.slotId,
    );
    if (!slot || slot.isBooked) {
      throw new ApiConflictError("Selected synthetic slot is already booked.");
    }
    return {
      appointmentId: "syn-appt-001",
      customerId: MOCK_DISCOVERY_PROFILE.profileId,
      advisorId: input.advisorId,
      advisorName:
        SYNTHETIC_ADVISORS.find((a) => a.advisorId === input.advisorId)?.fullName ??
        "Synthetic Advisor",
      slotId: input.slotId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      status: "confirmed",
      dataOrigin: "mock_adapter",
    };
  }

  async getNotificationPreferences() {
    return MOCK_NOTIFICATION_PREFERENCES;
  }

  async listModelHealth() {
    return MOCK_MODEL_HEALTH;
  }
}

export const mockServiceAdapter = new MockNaviSureServiceAdapter();
