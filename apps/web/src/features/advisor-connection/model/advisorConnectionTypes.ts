import type {
  AdvisorDirectoryEntry,
  AppointmentRecord,
} from "@navisure/shared-types";

export type AdvisorConnectionStatus =
  | "not_requested"
  | "request_submitted"
  | "awaiting_advisor_response"
  | "advisor_accepted"
  | "advisor_declined"
  | "advisor_unavailable"
  | "alternative_suggested"
  | "connection_confirmed"
  | "customer_cancelled"
  | "completed";

export type AppointmentMeetingMode =
  | "video_preview"
  | "phone_preview"
  | "in_person_preview";

export interface EnrichedAdvisorProfile extends AdvisorDirectoryEntry {
  cityRegion: string;
  guidanceApproach: string;
  syntheticBio: string;
  availableSlotCount: number;
}

export interface AdvisorMatchReason {
  score: number;
  reasons: string[];
  isDeterministicLocalMatch: true;
}

export interface AdvisorSharingPreference {
  shareFinancialGapSummary: boolean;
  sharePreferredHorizonAndDependents: boolean;
  shareShortlistedPlans: boolean;
}

export interface CustomerAppointmentItem extends AppointmentRecord {
  topic: string;
  preferredLanguage: string;
  meetingMode: AppointmentMeetingMode;
  customerNotes: string;
  sharedContextSummary: string;
  sharingPreferences: AdvisorSharingPreference;
  connectionStatus: AdvisorConnectionStatus;
  followUpNote?: string;
  cancellationReason?: string;
  reminderEnabled: boolean;
}

export interface AdvisorDirectoryFilterState {
  query: string;
  specialization: string;
  language: string;
  verifiedOnly: boolean;
  availableOnly: boolean;
}
