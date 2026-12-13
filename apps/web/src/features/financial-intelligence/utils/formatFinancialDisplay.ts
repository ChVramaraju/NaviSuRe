import type {
  EngineFieldStatus,
  EngineTypedFieldState,
  FinancialAdapterCallOptions,
} from "../model/financialIntelligenceTypes";

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatInrExact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "Not available";
  }
  return inrWholeFormatter.format(Math.round(amount));
}

/**
 * Formats large Indian Rupee protection sums into readable Cr / Lakh display strings
 * alongside exact formatting helpers. Formatting only; performs zero financial arithmetic.
 */
export function formatInrCompact(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "Not available";
  }
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
  }
  return inrWholeFormatter.format(Math.round(amount));
}

export function getEngineStatusBadgeMeta(status: EngineFieldStatus): {
  label: string;
  tone: "success" | "warning" | "neutral";
} {
  switch (status) {
    case "known":
      return { label: "Known", tone: "success" };
    case "zero":
      return { label: "Explicitly ₹0", tone: "neutral" };
    case "unknown":
      return { label: "Unknown (Not Assumed ₹0)", tone: "warning" };
    case "not_applicable":
      return { label: "Not Applicable", tone: "neutral" };
    case "not_provided":
    default:
      return { label: "Not Provided", tone: "warning" };
  }
}

export function formatTypedFieldValue(
  field: EngineTypedFieldState<number | string | boolean>,
  kind: "currency" | "text" | "boolean" | "years" = "text",
): string {
  if (field.status === "unknown") {
    return "Unknown (customer does not know yet)";
  }
  if (field.status === "not_applicable") {
    return "Not applicable";
  }
  if (field.status === "not_provided" || field.value === null) {
    return "Not provided";
  }
  if (field.status === "zero") {
    return kind === "currency" ? "₹0 (Explicitly zero)" : "0 (Explicitly zero)";
  }
  if (kind === "currency" && typeof field.value === "number") {
    return formatInrExact(field.value);
  }
  if (kind === "years" && typeof field.value === "number") {
    return `${field.value} yrs`;
  }
  if (kind === "boolean" && typeof field.value === "boolean") {
    return field.value ? "Yes" : "No";
  }
  return String(field.value);
}

export function formatDateTimeDisplay(isoString: string | null | undefined): string {
  if (!isoString) {
    return "Unavailable";
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return parsed.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function resolveFinancialAdapterOptions(
  serviceMode: "mock" | "live",
): FinancialAdapterCallOptions {
  return {
    serviceMode,
  };
}
