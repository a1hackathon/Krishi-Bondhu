import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { expectStaffHome } from "./farmer-app";

// M8 stage 1 acceptance: admin workspace (live database, demo admin account).
// Covers: admin navigation, Home metrics and recent activity, the officer verification panel and
// verified/pending badges, and the farmer and officer directories with a district filter.
// Credentials come from the environment (E2E_ADMIN_PHONE / E2E_ADMIN_PASSWORD) and are never printed.
// Sign-in is rate-limited per phone number, so each project signs in once and its tests share that session.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(180_000);

const actionTimeout = 30_000;
const adminPhone = process.env.E2E_ADMIN_PHONE ?? "";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "";
// Admin sign-in also asks for the access code. Defaults to the demo code used by auth-flow.integration.spec.ts.
const adminAccessCode = process.env.E2E_ADMIN_ACCESS_CODE ?? "1234";

async function signInAsAdmin(page: Page) {
  await page.goto("/en");
  await page.getByRole("group", { name: "Continue as" }).getByRole("button", { name: "Admin" }).click();
  await page.getByLabel("Phone number").fill(adminPhone);
  await page.getByLabel("Password", { exact: true }).fill(adminPassword);
  await page.getByLabel("Admin access code").fill(adminAccessCode);
  await page.getByRole("button", { name: "Continue" }).click();
  await expectStaffHome(page, actionTimeout);
}

/** Returns to the admin Home of the shared session. */
async function openWorkspace(page: Page) {
  await page.goto("/en");
  await expectStaffHome(page, actionTimeout);
}

function visibleNav(page: Page) {
  // The desktop sidebar or, on phones, the bottom bar.
  return page.getByRole("navigation", { name: /^(Menu|Bottom navigation)$/ }).filter({ visible: true }).first();
}

test.describe.serial("admin workspace", () => {
  test.skip(!adminPhone || !adminPassword, "Set E2E_ADMIN_PHONE and E2E_ADMIN_PASSWORD to run this suite.");

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    // Reuse the project's device settings (viewport, touch, user agent) and its TLS-proxy header and base URL.
    const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, extraHTTPHeaders } = test.info().project.use;
    context = await browser.newContext({ viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, extraHTTPHeaders });
    page = await context.newPage();
    await signInAsAdmin(page);
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("admin sees the admin navigation and Home metrics", async () => {
    await openWorkspace(page);

    const nav = visibleNav(page);
    await expect(nav.getByRole("button", { name: "Accounts", exact: true })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Alerts" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Reports" })).toBeVisible();
    // Farmer-only sections are not served to an admin.
    await expect(nav.getByRole("button", { name: "Consult", exact: true })).toHaveCount(0);

    await expect(page.getByText("Verified Krishi Doctors").first()).toBeVisible({ timeout: actionTimeout });
    await expect(page.getByText("Open reports").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();
  });

  test("Krishi Doctors accounts show the verification panel and the verified directory", async () => {
    await openWorkspace(page);
    await visibleNav(page).getByRole("button", { name: "Accounts", exact: true }).click();
    await page.getByRole("group", { name: "Accounts" }).getByRole("button", { name: "Krishi Doctors" }).click();

    await expect(page.getByRole("heading", { name: "Krishi Doctors waiting for verification" })).toBeVisible({ timeout: actionTimeout });
    // The directory lists officers with a Verified or Pending badge.
    const directoryBadges = page.getByText(/^(Verified|Pending)$/);
    await expect(directoryBadges.first()).toBeVisible({ timeout: actionTimeout });
  });

  test("farmers directory lists farmers and filters by district", async () => {
    await openWorkspace(page);
    await visibleNav(page).getByRole("button", { name: "Accounts", exact: true }).click();

    const district = page.getByLabel("District");
    await expect(district).toBeVisible({ timeout: actionTimeout });
    // Unfiltered: the list loads with rows and a page count when there are more than one page.
    await expect(page.getByRole("main").locator("ul li").first()).toBeVisible({ timeout: actionTimeout });

    // Pick the first real district and check the upazila filter opens.
    // The district list loads after the account list; wait for it.
    await expect.poll(() => district.locator("option").count(), { timeout: actionTimeout }).toBeGreaterThan(1);
    const options = await district.locator("option").evaluateAll((nodes) => nodes.map((n) => (n as HTMLOptionElement).value).filter(Boolean));
    await district.selectOption(options[0]);
    await expect(page.getByLabel("Upazila")).toBeEnabled();

    // The filtered list either has rows or shows the empty state; it must not show the load error.
    // (Next.js's empty route announcer also uses role="alert", so match the error text instead.)
    await expect(page.getByText("Accounts could not be loaded.")).toHaveCount(0);
    await expect(page.getByText(/No accounts match this filter\.|Loading/).or(page.getByRole("main").locator("ul li").first())).toBeVisible({ timeout: actionTimeout });
  });

  // M8 stage 2 acceptance. Writes audit rows, so it acts on the first farmer on the unfiltered list and
  // always restores the account before finishing. Warnings are permanent audit entries by design.
  test("warns, bans and restores a farmer, requiring a note before each confirmation", async () => {
    await openWorkspace(page);
    await visibleNav(page).getByRole("button", { name: "Accounts", exact: true }).click();

    const row = page.getByRole("main").locator("ul li").first();
    await expect(row).toBeVisible({ timeout: actionTimeout });
    const status = page.getByRole("status").filter({ hasText: /./ });

    // The confirm button stays disabled until a note is typed.
    await row.getByRole("button", { name: "Warn", exact: true }).click();
    const confirmWarn = row.getByRole("button", { name: "Warn", exact: true }).last();
    await expect(confirmWarn).toBeDisabled();
    await row.getByRole("textbox").fill("E2E stage 2 warning probe");
    await expect(confirmWarn).toBeEnabled();
    await confirmWarn.click();
    await expect(status.filter({ hasText: "Warning recorded." })).toBeVisible({ timeout: actionTimeout });
    await expect(row.getByText(/\d+ warnings?$/)).toBeVisible({ timeout: actionTimeout });

    try {
      await row.getByRole("button", { name: "Ban account", exact: true }).click();
      await row.getByRole("textbox").fill("E2E stage 2 ban probe");
      await row.getByRole("button", { name: "Ban account", exact: true }).last().click();
      await expect(status.filter({ hasText: "Account banned." })).toBeVisible({ timeout: actionTimeout });
      await expect(row.getByText("Banned", { exact: true })).toBeVisible({ timeout: actionTimeout });
    } finally {
      // Restore whether or not the ban step succeeded, so the demo account is never left banned.
      if (await row.getByText("Banned", { exact: true }).isVisible().catch(() => false)) {
        await row.getByRole("button", { name: "Restore account", exact: true }).click();
        await row.getByRole("textbox").fill("E2E stage 2 restore probe");
        await row.getByRole("button", { name: "Restore account", exact: true }).last().click();
        await expect(status.filter({ hasText: "Account restored." })).toBeVisible({ timeout: actionTimeout });
        await expect(row.getByText("Banned", { exact: true })).toHaveCount(0, { timeout: actionTimeout });
      }
    }
  });

  // M8 stage 4 acceptance. Check is read-only. Done is not reversible from the UI: it marks every OPEN report on
  // the first reported post DONE, which removes that post from the queue. The post itself is left unchanged.
  test("reports: Check previews a post read-only, and Done removes it from the queue", async () => {
    await openWorkspace(page);
    await visibleNav(page).getByRole("button", { name: "Reports", exact: true }).click();

    await expect(page.getByText(/reported posts? need review/)).toBeVisible({ timeout: actionTimeout });
    const rows = page.getByRole("main").locator("ul li");
    await expect(rows.first()).toBeVisible({ timeout: actionTimeout });
    const before = await rows.count();

    // Check opens a preview dialog and closes without writing anything.
    await rows.first().getByRole("button", { name: "Check", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Reported post" });
    await expect(dialog).toBeVisible({ timeout: actionTimeout });
    await expect(dialog.getByText("Read-only preview.")).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Comments" })).toBeVisible({ timeout: actionTimeout });
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rows).toHaveCount(before);

    // Done asks for confirmation first. Confirm resolves the reports on this post. The status line confirms it and the row goes away.
    await rows.first().getByRole("button", { name: "Done", exact: true }).click();
    await rows.first().getByRole("button", { name: "Confirm done", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Report marked done." })).toBeVisible({ timeout: actionTimeout });
    await expect.poll(() => rows.count(), { timeout: actionTimeout }).toBe(before - 1);
  });
});
