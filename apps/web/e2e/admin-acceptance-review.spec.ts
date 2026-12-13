import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedResponses: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("favicon")) {
      failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });
  return { consoleErrors, pageErrors, failedResponses };
}

async function waitForAdminHydration(page: Page) {
  await expect(page.locator("#nsr-locale-select")).toHaveAttribute("data-hydrated", "true");
  await expect(page.getByTestId("admin-persona-switcher")).toHaveAttribute(
    "data-hydrated",
    "true",
  );
}

const SIDEBAR_HREFS = [
  "/admin",
  "/admin/analytics",
  "/admin/advisors",
  "/admin/customers",
  "/admin/appointments",
  "/admin/feedback",
  "/admin/insurers",
  "/admin/products",
  "/admin/rules",
  "/admin/ingestion",
  "/admin/recommendations",
  "/admin/models",
  "/admin/monitoring",
  "/admin/consent",
  "/admin/communications",
  "/admin/audit",
  "/admin/rbac",
  "/admin/settings",
];

test.describe("Stage F7 Owner Functional Acceptance Review — Sections 2, 3 (A-J) & 4", () => {
  test("Section 2 + 4: verifies all 18 sidebar links, System theme, mobile drawer nav & reduced motion", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");
    await waitForAdminHydration(page);

    const desktopNav = page.getByRole("complementary", { name: "Admin desktop navigation" });
    for (const href of SIDEBAR_HREFS) {
      await desktopNav.locator(`nav a[href="${href}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${href.replace(/\//g, "\\/")}$`));
      await expect(page.getByTestId("workspace-ambient-particles-canvas")).toBeVisible();
    }

    // System theme switch & back
    await page.getByRole("button", { name: "System", exact: true }).click();
    await expect(page.getByRole("button", { name: "System", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Reduced motion emulation renders safely without runtime error
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/admin");
    await waitForAdminHydration(page);
    await expect(page.getByTestId("admin-hero-particles-command")).toBeVisible();

    // Mobile drawer navigation at 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open admin navigation menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Admin mobile navigation" });
    await expect(drawer).toBeVisible();
    await drawer.locator('a[href="/admin/audit"]').click();
    await expect(page).toHaveURL(/\/admin\/audit$/);
    await expect(page.getByTestId("admin-audit-page")).toBeVisible();

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.failedResponses).toEqual([]);
  });

  test("Section 3 A-E: Advisor lifecycle (Ops checklist, Approve, Suspend, Reinstate, Reject), Customer PII scrub, Appointments 409 mediation, Product Provenance lock & Rules validation", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // A. Advisor Governance
    await page.goto("/admin/advisors");
    await waitForAdminHydration(page);

    // Ops role inspects pending syn-adv-14, records checklist review, blocked from Approve/Suspend
    await page.getByTestId("admin-persona-switcher").selectOption("ops_reviewer");
    await page.getByRole("button", { name: /Credential Checklist/i }).click();
    await expect(page.getByTestId("admin-approve-advisor-btn")).toBeDisabled();
    await expect(page.getByTestId("admin-suspend-advisor-btn")).toBeDisabled();

    // Admin approves syn-adv-14
    await page.getByTestId("admin-persona-switcher").selectOption("platform_admin");
    await page.getByTestId("admin-approve-advisor-btn").click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Verified synthetic registration dossier and complaint clearance for syn-adv-14.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();
    await expect(page.getByTestId("admin-approve-advisor-btn")).toBeDisabled();

    // Admin suspends syn-adv-14
    await page.getByTestId("admin-suspend-advisor-btn").click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Temporary QA verification suspension of syn-adv-14 slot availability.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();
    await expect(page.getByTestId("admin-approve-advisor-btn")).toHaveText(/Reinstate Advisor/);

    // Admin reinstates syn-adv-14
    await page.getByTestId("admin-approve-advisor-btn").click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Reinstated syn-adv-14 following verified resolution of QA review check.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    // Inspect pending syn-adv-15 and Reject
    await page.getByRole("button", { name: /Inspect Dossier/i }).last().click();
    await page.getByTestId("admin-reject-advisor-btn").click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Incomplete credential proof submitted in pending synthetic dossier syn-adv-15.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    // B. Customer Governance & Privacy Scrub
    await page.goto("/admin/customers");
    await waitForAdminHydration(page);
    await expect(page.getByText(/Showing 20 of 200 synthetic profiles/)).toBeVisible();
    await expect(page.getByText(/Unrestricted Record Browsing Blocked/)).toBeVisible();
    await page.getByLabel("Search scrubbed customer records").fill("syn-profile-042");
    await expect(page.getByText(/Showing 1 of 1 synthetic profiles/)).toBeVisible();
    await page.getByRole("button", { name: "Inspect Scrubbed Summary" }).first().click();
    await expect(page.getByText("syn-profile-042", { exact: true })).toBeVisible();

    // C. Appointment Oversight & 409 conflict resolution
    await page.goto("/admin/appointments");
    await waitForAdminHydration(page);
    await page.getByRole("button", { name: "Conflicts / Suspended" }).click();
    await page.getByRole("button", { name: "Reassign Verified Advisor" }).first().click();
    // Invalid short reason blocked
    await page.getByRole("button", { name: /Confirm Reassignment/i }).click();
    await expect(page.getByTestId("admin-error-banner")).toContainText(/15 characters/i);
    // Valid rationale succeeds
    await page
      .getByPlaceholder(/Document why slot was reassigned/i)
      .fill("Customer consented to alternate verified IST slot advisor reassignment after 409 race.");
    await page.getByRole("button", { name: /Confirm Reassignment/i }).click();

    // D. Product Catalog & Provenance
    await page.goto("/admin/products");
    await waitForAdminHydration(page);
    await page.getByRole("button", { name: /Draft New Synthetic Plan/i }).click();
    await page.getByLabel("Product Name").fill("Unverified Acceptance Draft Plan");
    await page.getByLabel("Provenance Tier").selectOption("unknown_not_verified");
    await page.getByRole("button", { name: "Save Draft to Preview Catalog" }).click();
    await expect(page.getByTestId("admin-product-card-syn-prod-15")).toContainText(
      "Unverified Acceptance Draft Plan",
    );

    // Publishing unknown_not_verified must be BLOCKED
    await page.getByTestId("publish-product-syn-prod-15").click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Attempting publication of unverified brochure plan to validate hard block.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal").getByRole("alert")).toContainText(
      /unknown_not_verified/i,
    );
    await page.getByRole("button", { name: "Cancel" }).click();

    // Unpublish & re-publish eligible verified synthetic plan
    await page
      .locator('[data-testid^="admin-product-card-"]')
      .filter({ hasText: "NaviDemo" })
      .first()
      .getByRole("button", { name: "Unpublish" })
      .click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Temporarily unpublishing verified synthetic plan during QA acceptance verification.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    // Publish an eligible synthetic_demo draft plan cleanly after Unpublish check
    await page.getByRole("button", { name: /Draft New Synthetic Plan/i }).click();
    await page.getByLabel("Product Name").fill("Verified Synthetic Demo Term Plan");
    await page.getByLabel("Provenance Tier").selectOption("synthetic_demo");
    await page.getByRole("button", { name: "Save Draft to Preview Catalog" }).click();
    await page.getByTestId("publish-product-syn-prod-16").click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Publishing eligible synthetic demo product with verified provenance metadata.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    // E. Eligibility Rules (invalid inverted min > max rejected; valid range accepted)
    await page.goto("/admin/rules");
    await waitForAdminHydration(page);
    await expect(page.getByText("ML Bypass Permanently Locked")).toBeVisible();
    await page.getByRole("button", { name: "Edit Rule Bounds" }).first().click();
    await page.getByLabel("Min Entry Age").fill("65");
    await page.getByLabel("Max Entry Age").fill("30");
    await page.getByRole("button", { name: "Review & Save Rule Change" }).click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Testing inverted deterministic rule rejection threshold.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal").getByRole("alert")).toContainText(
      /Max entry age must be >= min entry age/i,
    );
    await page.getByTestId("admin-high-risk-modal").getByRole("button", { name: "Cancel" }).click();
    await page.getByLabel("Min Entry Age").fill("21");
    await page.getByLabel("Max Entry Age").fill("60");
    await page.getByRole("button", { name: "Review & Save Rule Change" }).click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("Validated permitted deterministic entry age bound update (21-60 years).");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.failedResponses).toEqual([]);
  });

  test("Section 3 F-J: Ingestion, Audits, Feedback, 6 HF Models, Monitoring, Consent, Comms, Audit WORM/Filters, RBAC 4-Role & Global Settings", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // F. Ingestion, Recommendation Audits & Feedback/PolicyLens
    await page.goto("/admin/ingestion");
    await waitForAdminHydration(page);
    await page.getByRole("button", { name: "Dry-Run Re-Queue" }).first().click();

    await page.goto("/admin/recommendations");
    await waitForAdminHydration(page);
    await page.getByRole("button", { name: "Confirm Deterministic Audit" }).first().click();

    await page.goto("/admin/feedback");
    await waitForAdminHydration(page);
    await page.getByRole("button", { name: "Confirm Unknown & Resolve" }).first().click();
    await page.getByRole("button", { name: /Platform Feedback/i }).click();
    await page.getByRole("button", { name: "Mark Resolved" }).first().click();

    // G. Models (6 not_deployed, rollback toggle) & Monitoring (honest offline/compliance locks)
    await page.goto("/admin/models");
    await waitForAdminHydration(page);
    await expect(page.locator('[data-testid^="model-card-"]')).toHaveCount(6);
    await expect(page.getByText("not_deployed", { exact: true }).first()).toBeVisible();
    await page.locator('[data-testid^="toggle-rollback-"]').first().click();

    await page.goto("/admin/monitoring");
    await waitForAdminHydration(page);
    await expect(page.getByText("Not Connected").first()).toBeVisible();
    await expect(page.getByText("Compliance Locked").first()).toBeVisible();

    // H. Consent (8 templates) & Communications (WhatsApp/SMTP/SMS locked)
    await page.goto("/admin/consent");
    await waitForAdminHydration(page);
    await expect(page.getByText("insurance_suitability_matching")).toBeVisible();
    await expect(page.getByText("policy_document_intelligence")).toBeVisible();

    await page.goto("/admin/communications");
    await waitForAdminHydration(page);
    await expect(page.getByText("Compliance Verification Locked")).toBeVisible();

    // Insurers & Analytics
    await page.goto("/admin/insurers");
    await waitForAdminHydration(page);
    await page.getByRole("button", { name: "Place Hold" }).first().click();
    await page
      .getByTestId("high-risk-reason-input")
      .fill("QA acceptance hold verification on Stage 4 insurer readiness slot.");
    await page.getByTestId("high-risk-confirm-checkbox").check();
    await page.getByTestId("high-risk-submit-btn").click();
    await expect(page.getByTestId("admin-high-risk-modal")).toBeHidden();

    await page.goto("/admin/analytics");
    await waitForAdminHydration(page);
    await expect(page.getByRole("table", { name: "Customer cohort funnel parity table" })).toBeVisible();

    // I. Audit Log Explorer: filter, JSON preview, CSV preview, zero edit/delete buttons
    await page.goto("/admin/audit");
    await waitForAdminHydration(page);
    await expect(page.getByText("Zero Edit / Zero Delete — WORM Contract")).toBeVisible();
    await expect(page.locator('button:has-text("Delete"), button:has-text("Edit")')).toHaveCount(0);
    await page.getByLabel("Actor Role").selectOption("admin");
    await page.getByTestId("audit-csv-preview-btn").click();
    await expect(page.getByText(/Redacted CSV Preview/)).toBeVisible();
    await page.getByRole("button", { name: "JSON" }).first().click();
    await expect(page.getByText("Audit Record Payload")).toBeVisible();

    // J. Global Config + 4-role RBAC checks
    await page.goto("/admin/settings");
    await waitForAdminHydration(page);
    await expect(page.getByText("Locked Off")).toBeVisible();
    await page.getByLabel("Mandatory Audit Rationale (minimum 15 characters)").fill(
      "Verified platform notification cap during owner QA acceptance review.",
    );
    await page.getByTestId("save-global-config-btn").click();

    await page.getByTestId("admin-persona-switcher").selectOption("unauthorized_advisor");
    await expect(page.getByTestId("admin-forbidden-state")).toContainText(/HTTP 403/);
    await page.getByTestId("admin-persona-switcher").selectOption("unauthorized_customer");
    await expect(page.getByTestId("admin-forbidden-state")).toContainText(/HTTP 403/);
    await page.getByTestId("restore-platform-admin-btn").click();
    await expect(page.getByTestId("admin-settings-page")).toBeVisible();

    expect(errors.consoleErrors).toEqual([]);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.failedResponses).toEqual([]);
  });
});
