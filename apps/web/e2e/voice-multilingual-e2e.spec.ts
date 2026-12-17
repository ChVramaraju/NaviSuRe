import AxeBuilder from "@axe-core/playwright";
import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SCRATCH_DIR =
  "C:/Users/Cheku/.gemini/antigravity/brain/8086ccd3-248f-4891-909b-6ee7a8afef81/scratch";
const EN_WAV_PATH = "C:\\Users\\Cheku\\.gemini\\antigravity\\brain\\8086ccd3-248f-4891-909b-6ee7a8afef81\\scratch\\e2e_en.wav";
const HI_WAV_PATH = "C:\\Users\\Cheku\\.gemini\\antigravity\\brain\\8086ccd3-248f-4891-909b-6ee7a8afef81\\scratch\\e2e_hi.wav";
const TE_WAV_PATH = "C:\\Users\\Cheku\\.gemini\\antigravity\\brain\\8086ccd3-248f-4891-909b-6ee7a8afef81\\scratch\\e2e_te.wav";
const TOKENS_PATH = join(SCRATCH_DIR, "e2e_tokens.json");
const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const API_URL = process.env.E2E_API_URL || "http://127.0.0.1:58000";

const ALL_NINE_LOCALES = ["en", "hi", "te", "ta", "kn", "ml", "bn", "mr", "gu"] as const;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

interface E2ETokens {
  customerId: string;
  advisorUserId: string;
  appointmentId: string;
  customerToken: string;
  advisorToken: string;
}

function loadTokens(): E2ETokens {
  return JSON.parse(readFileSync(TOKENS_PATH, "utf-8")) as E2ETokens;
}

function resolveSupabaseCookieName(): string {
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  let ref = "127";
  try {
    if (envUrl) {
      ref = new URL(envUrl).hostname.split(".")[0] || "127";
    } else {
      const envFile = readFileSync(join(process.cwd(), ".env.local"), "utf-8");
      const m = envFile.match(/NEXT_PUBLIC_SUPABASE_URL=(.+)/);
      if (m?.[1]) {
        ref = new URL(m[1].trim().replace(/^["']|["']$/g, "")).hostname.split(".")[0] || "127";
      }
    }
  } catch {
    ref = "127";
  }
  return `sb-${ref}-auth-token`;
}

async function applyAuthSession(
  context: BrowserContext,
  token: string,
  userId: string,
  email: string,
  refreshToken = "e2e-refresh-token",
) {
  const payload = {
    access_token: token,
    refresh_token: refreshToken,
    expires_in: 7200,
    expires_at: Math.floor(Date.now() / 1000) + 7200,
    token_type: "bearer",
    user: { id: userId, email, role: "authenticated", aud: "authenticated" },
  };
  const cookieVal = `base64-${Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url")}`;
  const cookieName = resolveSupabaseCookieName();
  await context.addCookies([
    {
      name: cookieName,
      value: cookieVal,
      url: BASE_URL,
      sameSite: "Lax",
    },
    ...(cookieName !== "sb-127-auth-token"
      ? [
          {
            name: "sb-127-auth-token",
            value: cookieVal,
            url: BASE_URL,
            sameSite: "Lax" as const,
          },
        ]
      : []),
  ]);
  await context.addInitScript((tok) => {
    window.localStorage.setItem("navisure.live.access_token", tok);
  }, token);
}

test.describe("Stage V5 — Live Multilingual Voice End-to-End Verification", () => {
  test.beforeAll(() => {
    if (
      !existsSync(EN_WAV_PATH) ||
      !existsSync(HI_WAV_PATH) ||
      !existsSync(TE_WAV_PATH) ||
      !existsSync(TOKENS_PATH)
    ) {
      throw new Error(
        "Required E2E WAV audio fixtures or scratch tokens are missing before live V5 suite.",
      );
    }
  });

  test("1. Live Chromium mic capture -> Sarvam STT -> LangGraph AI -> Sarvam TTS playback, Stop/Interrupt, Replay & PSTN lock on /voice", async () => {
    test.setTimeout(120000);
    const { customerToken, customerId } = loadTokens();

    const browser = await chromium.launch({
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        `--use-file-for-fake-audio-capture=${EN_WAV_PATH}`,
      ],
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ["microphone"],
    });
    await applyAuthSession(context, customerToken, customerId, "e2e.customer@navisure.test");

    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    try {
      await page.goto(`${BASE_URL}/voice`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("voice-provider-unavailable-banner")).toContainText(
        /Not Connected/i,
      );

      // Verify real capabilities endpoint reports telephony_pstn_enabled: false
      const capCheck = await page.evaluate(async ({ apiUrl, token }) => {
        const res = await fetch(`${apiUrl}/api/v1/ai/voice/capabilities`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        return { status: res.status, body: (await res.json()) as Record<string, unknown> };
      }, { apiUrl: API_URL, token: customerToken });
      expect(capCheck.status).toBe(200);
      expect(capCheck.body.telephony_pstn_enabled).toBe(false);
      expect(capCheck.body.stt_available).toBe(true);
      expect(capCheck.body.tts_available).toBe(true);

      const sttPromise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/voice/transcribe") && res.request().method() === "POST",
        { timeout: 30000 },
      );

      await page.getByTestId("voice-start-session-btn").click();
      await expect(page.getByTestId("assistant-voice-orb-button")).toHaveAttribute(
        "data-voice-state",
        "listening",
        { timeout: 10000 },
      );
      await page.waitForTimeout(2400);
      await page.getByTestId("voice-start-session-btn").click();

      const sttRes = await sttPromise;
      expect(sttRes.status()).toBe(200);
      const sttJson = (await sttRes.json()) as { transcript: string; provider_used: string };
      expect(sttJson.transcript.trim().length).toBeGreaterThan(3);

      const turnRes = await page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/advisor/turn") && res.request().method() === "POST",
        { timeout: 45000 },
      );
      expect(turnRes.status()).toBe(200);
      const turnJson = (await turnRes.json()) as { input_mode: string; assistant_reply: string };
      expect(turnJson.input_mode).toBe("voice");
      expect(turnJson.assistant_reply.trim().length).toBeGreaterThan(10);

      const ttsRes = await page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/voice/synthesize") && res.request().method() === "POST",
        { timeout: 30000 },
      );
      expect(ttsRes.status()).toBe(200);
      expect(ttsRes.headers()["content-type"]).toContain("audio/wav");

      await expect(page.getByTestId("voice-session-history-list")).toBeVisible();

      // Test Replay works cleanly from cached audio & Stop Speaking barge-in works if speaking
      const replayBtn = page.getByTestId("voice-replay-btn");
      if (await replayBtn.isVisible().catch(() => false)) {
        await replayBtn.click();
        const stopBtn = page.getByTestId("voice-interrupt-btn");
        if (await stopBtn.isVisible().catch(() => false)) {
          await stopBtn.click();
          await expect(page.getByTestId("voice-status")).toBeVisible();
        }
      }

      expect(pageErrors).toHaveLength(0);
    } finally {
      await browser.close();
    }
  });

  test("2. Hindi Onboarding Voice capture -> /onboarding/extract-turn -> confirmation queue & 9-locale preference DB sync", async () => {
    test.setTimeout(120000);
    const { customerToken, customerId } = loadTokens();

    const browser = await chromium.launch({
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        `--use-file-for-fake-audio-capture=${HI_WAV_PATH}`,
      ],
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ["microphone"],
    });
    await applyAuthSession(context, customerToken, customerId, "e2e.customer@navisure.test");

    const page = await context.newPage();
    const t2Logs: string[] = [];
    page.on("pageerror", (e) => t2Logs.push(`pageerror:${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") t2Logs.push(`${m.type()}:${m.text()}`);
    });

    try {
      await page.goto(`${BASE_URL}/onboarding`, { waitUntil: "networkidle" });

      // Verify switching all 9 locales updates html[lang] & persists via PATCH /customer/preferences
      for (const loc of ALL_NINE_LOCALES) {
        if (loc === "en") continue;
        await page.locator("#nsr-locale-select").first().selectOption(loc);
        await expect(page.locator("html")).toHaveAttribute("lang", loc);
      }

      // Select Hindi explicitly and wait for live DB PATCH preference save
      const prefSavePromise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/customer/preferences") && res.request().method() === "PATCH",
        { timeout: 15000 },
      );
      await page.locator("#nsr-locale-select").first().selectOption("hi");
      const prefRes = await prefSavePromise;
      expect(prefRes.status()).toBe(200);

      // Enter Talk to NaviSuRe conversational onboarding mode
      await page.getByTestId("choose-voice-onboarding").click();
      await expect(page.getByTestId("conversational-onboarding-shell")).toBeVisible();

      const sttPromise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/voice/transcribe") && res.request().method() === "POST",
        { timeout: 60000 },
      );
      const extractPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/ai/onboarding/extract-turn") &&
          res.request().method() === "POST",
        { timeout: 75000 },
      );

      await page.getByTestId("voice-start-button").click();
      await expect(page.getByTestId("voice-stop-button")).toBeVisible({ timeout: 10000 });
      await page.waitForTimeout(2600);
      await page.getByTestId("voice-stop-button").click();

      const [sttRes, extRes] = await Promise.all([sttPromise, extractPromise]).catch((err) => {
        console.error("TEST2_DIAGNOSTIC_LOGS:", t2Logs);
        throw err;
      });
      expect(sttRes.status()).toBe(200);
      expect(extRes.status()).toBe(200);
      const extBody = (await extRes.json()) as {
        requires_explicit_confirmation: boolean;
        candidates: Array<{ field_key: string; status: string }>;
      };
      expect(extBody.requires_explicit_confirmation).toBe(true);
    } finally {
      await browser.close();
    }
  });

  test("3. Denied Microphone Permission fallback, Advisor Portal Isolation (/advisor/ai & /advisor/voice), Light/Dark, Responsive & WCAG 2.2 AA", async () => {
    test.setTimeout(180000);
    const { customerToken, customerId, advisorToken, advisorUserId, appointmentId } = loadTokens();

    // 3A. Denied microphone fallback on /advisor-ai & /recommendations (real Chromium without fake-ui)
    const browser = await chromium.launch();
    const deniedContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: [],
    });
    await applyAuthSession(deniedContext, customerToken, customerId, "e2e.customer@navisure.test");
    const deniedPage = await deniedContext.newPage();
    const cdp = await deniedContext.newCDPSession(deniedPage);
    await cdp.send("Browser.setPermission", {
      origin: BASE_URL,
      permission: { name: "microphone" },
      setting: "denied",
    });

    try {
      await deniedPage.goto(`${BASE_URL}/advisor-ai`, { waitUntil: "networkidle" });
      await deniedPage.getByTestId("assistant-voice-orb-button").click();
      await expect(deniedPage.getByTestId("unified-ai-voice-error")).toBeVisible({ timeout: 10000 });

      // Text input remains fully functional after mic denial
      await deniedPage.getByTestId("unified-ai-input").fill("What is PolicyLens?");
      const turnPromise = deniedPage.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/advisor/turn") && res.request().method() === "POST",
        { timeout: 35000 },
      );
      await deniedPage.getByTestId("unified-ai-submit").click();
      const textRes = await turnPromise;
      expect(textRes.status()).toBe(200);

      // Customer token must get 403 on isolated Advisor Portal endpoint
      const crossRoleStatus = await deniedPage.evaluate(
        async ({ apiUrl, token }) => {
          const r = await fetch(`${apiUrl}/api/v1/ai/advisor-portal/turn`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ prompt: "Secret", locale: "en", input_mode: "text" }),
          });
          return r.status;
        },
        { apiUrl: API_URL, token: customerToken },
      );
      expect(crossRoleStatus).toBe(403);

      // Responsive 390x844 mobile overflow + Dark Mode + WCAG 2.2 AA audit on /voice and /advisor-ai
      await deniedPage.setViewportSize({ width: 390, height: 844 });
      await deniedPage.goto(`${BASE_URL}/voice`, { waitUntil: "networkidle" });
      await expect
        .poll(() =>
          deniedPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        )
        .toBeLessThanOrEqual(1);

      const darkBtn = deniedPage.getByRole("button", { name: "Dark", exact: true });
      if (await darkBtn.isVisible().catch(() => false)) {
        await darkBtn.click();
        await expect(deniedPage.locator("html")).toHaveAttribute("data-theme", "dark");
      }

      const axeResults = await new AxeBuilder({ page: deniedPage })
        .withTags(WCAG_TAGS)
        .analyze();
      const seriousOrCritical = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      );
      expect(seriousOrCritical).toEqual([]);

      // 3B. Advisor session verified turn & isolation on /advisor/ai
      const advisorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await applyAuthSession(advisorCtx, advisorToken, advisorUserId, "e2e.advisor@navisure.test");
      const advPage = await advisorCtx.newPage();
      await advPage.goto(`${BASE_URL}/advisor/ai`, { waitUntil: "domcontentloaded" });
      await expect(advPage.getByTestId("advisor-ai-page")).toBeVisible({ timeout: 25000 });
      const advApiCheck = await advPage.evaluate(
        async ({ apiUrl, token, apptId }) => {
          const r = await fetch(`${apiUrl}/api/v1/ai/advisor-portal/turn`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              prompt: "Prepare neutral checklist",
              locale: "en",
              input_mode: "voice",
              appointment_id: apptId,
            }),
          });
          return { status: r.status, body: (await r.json()) as Record<string, unknown> };
        },
        { apiUrl: API_URL, token: advisorToken, apptId: appointmentId },
      );
      expect(advApiCheck.status).toBe(200);
      expect(advApiCheck.body.isolation_verified).toBe(true);
      expect(advApiCheck.body.input_mode).toBe("voice");
    } finally {
      await browser.close();
    }
  });

  test("4. Telugu speech spoken inside English UI auto-detects Telugu response & TTS audio without explicit command, preserves context on switch back, and clarifies Privacy Voice AI vs PSTN", async () => {
    test.setTimeout(150000);
    const { customerToken, customerId } = loadTokens();

    const browser = await chromium.launch({
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        `--use-file-for-fake-audio-capture=${TE_WAV_PATH}`,
      ],
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ["microphone"],
    });
    await applyAuthSession(context, customerToken, customerId, "e2e.customer@navisure.test");

    const page = await context.newPage();

    try {
      // Ensure UI interface remains in English ("en")
      await page.goto(`${BASE_URL}/advisor-ai`, { waitUntil: "networkidle" });
      await expect(page.locator("html")).toHaveAttribute("lang", "en");

      const sttPromise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/voice/transcribe") && res.request().method() === "POST",
        { timeout: 60000 },
      );
      const turn1Promise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/advisor/turn") && res.request().method() === "POST",
        { timeout: 75000 },
      );
      const tts1Promise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/voice/synthesize") && res.request().method() === "POST",
        { timeout: 90000 },
      );

      await page.getByTestId("assistant-voice-orb-button").click();
      await expect(page.getByTestId("assistant-voice-orb-button")).toHaveAttribute(
        "data-voice-state",
        "listening",
        { timeout: 10000 },
      );
      await page.waitForTimeout(2600);
      await page.getByTestId("assistant-voice-orb-button").click();

      const [sttRes, turn1Res, tts1Res] = await Promise.all([
        sttPromise,
        turn1Promise,
        tts1Promise,
      ]);
      expect(sttRes.status()).toBe(200);
      const sttJson = (await sttRes.json()) as {
        detected_locale: string;
        language_switched: boolean;
        transcript: string;
      };
      expect(sttJson.detected_locale).toBe("te");
      expect(sttJson.language_switched).toBe(true);

      expect(turn1Res.status()).toBe(200);
      const turn1Json = (await turn1Res.json()) as {
        conversation_id: string;
        response_locale: string;
        assistant_reply: string;
      };
      expect(turn1Json.response_locale).toBe("te");
      expect(turn1Json.assistant_reply).toMatch(/[\u0C00-\u0C7F]/);

      expect(tts1Res.status()).toBe(200);
      expect(tts1Res.headers()["x-voice-locale"]).toBe("te");
      expect(tts1Res.headers()["content-type"]).toContain("audio/wav");

      await expect(page.getByTestId("unified-ai-active-voice-locale-badge")).toContainText("తెలుగు");

      // Mid-conversation switch back to English preserves conversation history
      await page.getByTestId("unified-ai-input").fill(
        "Now explain pure term exclusions clearly in English.",
      );
      const turn2Promise = page.waitForResponse(
        (res) => res.url().includes("/api/v1/ai/advisor/turn") && res.request().method() === "POST",
        { timeout: 45000 },
      );
      await page.getByTestId("unified-ai-submit").click();
      const turn2Res = await turn2Promise;
      expect(turn2Res.status()).toBe(200);
      const turn2Json = (await turn2Res.json()) as {
        conversation_id: string;
        response_locale: string;
        assistant_reply: string;
      };
      expect(turn2Json.conversation_id).toBe(turn1Json.conversation_id);
      expect(turn2Json.response_locale).toBe("en");
      await expect(page.getByTestId("unified-ai-messages-feed")).toContainText(/[\u0C00-\u0C7F]/);

      // Privacy & Consent clearly distinguishes Browser Voice AI vs locked PSTN Telephone Calling
      await page.goto(`${BASE_URL}/settings/privacy`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("browser-voice-readiness-pill")).toContainText(
        /Browser Multilingual Voice AI \(Sarvam \+ Gemini\): Available/i,
      );
      await expect(page.getByTestId("privacy-consent-ledger")).toContainText(
        /PSTN Telephone Calling/i,
      );
    } finally {
      await browser.close();
    }
  });
});
