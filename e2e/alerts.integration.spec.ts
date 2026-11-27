import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// M8 stage 3 acceptance: alerts (live database; demo officer and demo admin accounts).
// Covers: an officer submits an alert that waits for confirmation, the admin confirms it from the
// Alerts tab, the admin marks it Done, and it moves to Previous alerts. Also covers an alert the
// admin issues directly. Each alert is uniquely titled and always marked Done before the run ends.
// Credentials come from the environment and are never printed. Sign-in is rate-limited per phone
// number, so each role signs in once for this serial suite.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(240_000);

const actionTimeout = 30_000;
const officerPhone = process.env.E2E_OFFICER_PHONE ?? "";
const officerPassword = process.env.E2E_OFFICER_PASSWORD ?? "";
const adminPhone = process.env.E2E_ADMIN_PHONE ?? "";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "";
const adminAccessCode = process.env.E2E_ADMIN_ACCESS_CODE ?? "1234";

async function signInAsOfficer(page: Page) {
  await page.goto("/en");
  await page.getByRole("group", { name: "Continue as" }).getByRole("button", { name: "Officer" }).click();
  await page.getByLabel("Phone number").fill(officerPhone);
  await page.getByLabel("Password", { exact: true }).fill(officerPassword);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/ })).toBeVisible({ timeout: actionTimeout });
}

async function signInAsAdmin(page: Page) {
  await page.goto("/en");
  await page.getByRole("group", { name: "Continue as" }).getByRole("button", { name: "Admin" }).click();
  await page.getByLabel("Phone number").fill(adminPhone);
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByLabel("Admin access code").fill(adminAccessCode);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/ })).toBeVisible({ timeout: actionTimeout });
}

async function openWorkspace(page: Page) {
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/ })).toBeVisible({ timeout: actionTimeout });
}

function visibleNav(page: Page) {
  return page.getByRole("navigation", { name: "Workspace navigation" }).filter({ visible: true }).first();
}

test.describe.serial("alerts", () => {
  test.skip(!officerPhone || !officerPassword || !adminPhone || !adminPassword, "Set the officer and admin E2E credentials to run this suite.");

  let officerContext: BrowserContext;
  let adminContext: BrowserContext;
  let officerPage: Page;
  let adminPage: Page;
  const suffix = Math.random().toString(36).slice(2, 8);
  const submittedTitle = `E2E officer alert ${suffix}`;
  const issuedTitle = `E2E admin alert ${suffix}`;

  test.beforeAll(async ({ browser }) => {
    // Reuse the project's device settings and its TLS-proxy header and base URL.
    const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, extraHTTPHeaders } = test.info().project.use;
    const options = { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, extraHTTPHeaders };
    officerContext = await browser.newContext(options);
    adminContext = await browser.newContext(options);
    officerPage = await officerContext.newPage();
    adminPage = await adminContext.newPage();
    await signInAsOfficer(officerPage);
    await signInAsAdmin(adminPage);
  });

  test.afterAll(async () => {
    await officerContext?.close();
    await adminContext?.close();
  });

  test("officer submits an alert that waits for admin confirmation", async () => {
    await openWorkspace(officerPage);
    await officerPage.getByRole("button", { name: "Issue alert", exact: true }).click();

    const dialog = officerPage.getByRole("dialog", { name: "Issue an alert" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Title (up to 120 characters)").fill(submittedTitle);
    await dialog.getByLabel("Message (up to 1000 characters)").fill("E2E stage 3 officer submission probe.");
    // The first real district (index 0 is the placeholder).
    await dialog.getByLabel("District").selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "Send for confirmation", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: actionTimeout });
  });

  test("admin confirms the officer alert, then marks it Done", async () => {
    await openWorkspace(adminPage);
    await visibleNav(adminPage).getByRole("button", { name: "Alerts" }).click();
    await expect(adminPage.getByText(/alerts? need(s)? confirmation/)).toBeVisible({ timeout: actionTimeout });

    const row = adminPage.locator("li").filter({ hasText: submittedTitle });
    await expect(row).toBeVisible({ timeout: actionTimeout });
    await expect(row.getByText("Pending", { exact: true })).toBeVisible();

    await row.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(row.getByText("Active", { exact: true })).toBeVisible({ timeout: actionTimeout });

    await row.getByRole("button", { name: "Mark done", exact: true }).click();
    await row.getByRole("button", { name: "Confirm done", exact: true }).click();
    await expect(adminPage.locator("li").filter({ hasText: submittedTitle })).toHaveCount(0, { timeout: actionTimeout });

    await adminPage.getByRole("button", { name: "Previous alerts", exact: true }).click();
    const past = adminPage.locator("li").filter({ hasText: submittedTitle });
    await expect(past).toBeVisible({ timeout: actionTimeout });
    await expect(past.getByText("Done", { exact: true })).toBeVisible();
  });

  test("admin issues an alert directly and marks it Done", async () => {
    await openWorkspace(adminPage);
    await visibleNav(adminPage).getByRole("button", { name: "Alerts" }).click();
    await adminPage.getByRole("button", { name: "Ongoing alerts", exact: true }).click();
    await adminPage.getByRole("button", { name: "+ New alert", exact: true }).click();

    const form = adminPage.locator("form").filter({ has: adminPage.getByRole("button", { name: "Issue alert", exact: true }) });
    await form.getByLabel("Title (up to 120 characters)").fill(issuedTitle);
    await form.getByLabel("Message (up to 1000 characters)").fill("E2E stage 3 admin issue probe.");
    await form.getByLabel("District").selectOption({ index: 1 });
    await form.getByRole("button", { name: "Issue alert", exact: true }).click();

    const row = adminPage.locator("li").filter({ hasText: issuedTitle });
    await expect(row).toBeVisible({ timeout: actionTimeout });
    await expect(row.getByText("Active", { exact: true })).toBeVisible();

    await row.getByRole("button", { name: "Mark done", exact: true }).click();
    await row.getByRole("button", { name: "Confirm done", exact: true }).click();
    await expect(adminPage.locator("li").filter({ hasText: issuedTitle })).toHaveCount(0, { timeout: actionTimeout });
  });

  test("officer cannot see the admin confirmation queue", async () => {
    await openWorkspace(officerPage);
    // Officers have no Alerts section; the admin-only navigation is not served.
    await expect(visibleNav(officerPage).getByRole("button", { name: "Alerts", exact: true })).toHaveCount(0);
  });
});
