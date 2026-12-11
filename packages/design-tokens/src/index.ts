/**
 * Approved NaviSuRe interface palette (ADR-001).
 * Permanent logo colors (NSR / NaviSuRe blue, purple, gold gradients) are
 * strictly independent of this UI palette and must never be recolored.
 */
export const APPROVED_BRAND_PALETTE = {
  deepBurgundy: "#713B4A",
  warmIvory: "#F7F1EB",
  champagneGold: "#D8B991",
  mutedPlum: "#80617C",
  dustyRose: "#E9DCD5",
  warmEspresso: "#463A39",
} as const;

export const LIGHT_THEME_TOKENS = {
  approvalStatus: "approved",
  background: APPROVED_BRAND_PALETTE.warmIvory,
  surface: "#FFFDFB",
  card: "#FFFDFB",
  elevated: APPROVED_BRAND_PALETTE.dustyRose,
  textPrimary: APPROVED_BRAND_PALETTE.warmEspresso,
  textMuted: "#635453",
  borderSubtle: APPROVED_BRAND_PALETTE.dustyRose,
  borderInteractive: "#8E7977",
  primary: APPROVED_BRAND_PALETTE.deepBurgundy,
  primaryForeground: APPROVED_BRAND_PALETTE.warmIvory,
  secondary: APPROVED_BRAND_PALETTE.mutedPlum,
  secondaryForeground: APPROVED_BRAND_PALETTE.warmIvory,
  accent: APPROVED_BRAND_PALETTE.champagneGold,
  accentForeground: APPROVED_BRAND_PALETTE.warmEspresso,
  focusRing: APPROVED_BRAND_PALETTE.deepBurgundy,
  status: {
    successText: "#166534",
    successBg: "#ECFDF5",
    warningText: "#854D0E",
    warningBg: "#FEFCE8",
    errorText: "#9F1239",
    errorBg: "#FFF1F2",
    infoText: "#5B21B6",
    infoBg: "#F5F3FF",
  },
} as const;

/**
 * Approved Dark Mode token palette per ADR-001.
 * Status: APPROVED — WCAG 2.2 AA verified.
 */
export const APPROVED_DARK_THEME_TOKENS = {
  approvalStatus: "approved",
  background: "#171213",
  surface: "#211A1C",
  card: "#2A2124",
  elevated: "#33282B",
  textPrimary: APPROVED_BRAND_PALETTE.warmIvory,
  textMuted: "#D3C3BE",
  borderSubtle: APPROVED_BRAND_PALETTE.warmEspresso,
  borderInteractive: "#866F74",
  primary: "#9E566A",
  primaryForeground: "#FFFDFB",
  secondary: APPROVED_BRAND_PALETTE.mutedPlum,
  secondaryForeground: APPROVED_BRAND_PALETTE.warmIvory,
  accent: APPROVED_BRAND_PALETTE.champagneGold,
  accentForeground: "#171213",
  focusRing: "#E5C8A3",
  status: {
    successText: "#6EE7B7",
    successBg: "#122920",
    warningText: "#FCD34D",
    warningBg: "#2B2111",
    errorText: "#FDA4AF",
    errorBg: "#31151B",
    infoText: "#C4B5FD",
    infoBg: "#221C33",
  },
} as const;
