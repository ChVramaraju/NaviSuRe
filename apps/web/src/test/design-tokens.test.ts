import { describe, expect, it } from "vitest";
import {
  APPROVED_BRAND_PALETTE,
  APPROVED_DARK_THEME_TOKENS,
  LIGHT_THEME_TOKENS,
} from "@navisure/design-tokens";
import { MANDATORY_HF_MODELS, SUPPORTED_LOCALES } from "@navisure/shared-config";

describe("Stage F0 Design Tokens & Shared Config", () => {
  it("preserves exact approved interface hex palette from ADR-001", () => {
    expect(APPROVED_BRAND_PALETTE).toEqual({
      deepBurgundy: "#713B4A",
      warmIvory: "#F7F1EB",
      champagneGold: "#D8B991",
      mutedPlum: "#80617C",
      dustyRose: "#E9DCD5",
      warmEspresso: "#463A39",
    });
    expect(LIGHT_THEME_TOKENS.approvalStatus).toBe("approved");
  });

  it("marks Dark Mode tokens as approved and preserves every exact hex value", () => {
    expect(APPROVED_DARK_THEME_TOKENS).toEqual({
      approvalStatus: "approved",
      background: "#171213",
      surface: "#211A1C",
      card: "#2A2124",
      elevated: "#33282B",
      textPrimary: "#F7F1EB",
      textMuted: "#D3C3BE",
      borderSubtle: "#463A39",
      borderInteractive: "#866F74",
      primary: "#9E566A",
      primaryForeground: "#FFFDFB",
      secondary: "#80617C",
      secondaryForeground: "#F7F1EB",
      accent: "#D8B991",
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
    });
  });

  it("defines all 9 planned languages and all 6 mandatory HF model targets", () => {
    expect(SUPPORTED_LOCALES).toEqual(["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"]);
    expect(MANDATORY_HF_MODELS).toHaveLength(6);
  });
});
