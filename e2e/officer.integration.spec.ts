import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// M7 acceptance: officer workspace (live database, demo officer account from the demo dataset).
// Covers: role-specific navigation, Home counts, Schedule (next 7 days, empty days), Messages with
// reply, the Issue Alert dialog (submission is M8), and that farmer-only Consult is not served.
// Credentials come from the environment (E2E_OFFICER_PHONE / E2E_OFFICER_PASSWORD) and are never printed.
// Sign-in is rate-limited per phone number, so each project signs in once and its tests share that session.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(180_000);

const actionTimeout = 30_000;
const officerPhone = process.env.E2E_OFFICER_PHONE ?? "";
const officerPassword = process.env.E2E_OFFICER_PASSWORD ?? "";

async function signInAsOfficer(page: Page) {
  await page.goto("/en");
  await page.getByRole("group", { name: "Continue as" }).getByRole("button", { name: "Officer" }).click();
  await page.getByLabel("Phone number").fill(officerPhone);
  await page.getByLabel("Password", { exact: true }).fill(officerPassword);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/ })).toBeVisible({ timeout: actionTimeout });
}

/** Returns to the officer Home of the shared session (the signed-in workspace is served at /en). */
async function openWorkspace(page: Page) {
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/ })).toBeVisible({ timeout: actionTimeout });
}

function visibleNav(page: Page) {
  return page.getByRole("navigation", { name: "Workspace navigation" }).filter({ visible: true }).first();
}

test.describe.serial("officer workspace", () => {
  test.skip(!officerPhone || !officerPassword, "Set E2E_OFFICER_PHONE and E2E_OFFICER_PASSWORD to run this suite.");

  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    // Reuse the project's device settings (viewport, touch, user agent) and its TLS-proxy header and base URL.
    const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, extraHTTPHeaders } = test.info().project.use;
    context = await browser.newContext({ viewport, userAgent, isMobile, hasTouch, deviceScaleFactor, baseURL, extraHTTPHeaders });
    page = await context.newPage();
    await signInAsOfficer(page);
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("officer sees the officer navigation, Home counts, and no farmer-only Consult", async () => {
    await openWorkspace(page);

    const nav = visibleNav(page);
    await expect(nav.getByRole("button", { name: "Schedule" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Messages" })).toBeVisible();
    // Role protection: the farmer-only sections are not in the officer navigation.
    await expect(nav.getByRole("button", { name: "Consult", exact: true })).toHaveCount(0);
    await expect(nav.getByRole("button", { name: "Community", exact: true })).toHaveCount(0);

    // Home: the four cards render with their counts and the rating placeholder.
    await expect(page.getByText("Appointments today", { exact: true })).toBeVisible({ timeout: actionTimeout });
    await expect(page.getByText("Next 7 days", { exact: true })).toBeVisible();
    await expect(page.getByText("Farmers consulted", { exact: true })).toBeVisible();
    await expect(page.getByText("No ratings yet")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Today's roadmap" })).toBeVisible();
  });

  test("Schedule lists the next 7 days, with clear empty days", async () => {
    await openWorkspace(page);
    await visibleNav(page).getByRole("button", { name: "Schedule" }).click();

    await expect(page.getByText("Your appointments for the next 7 days.")).toBeVisible({ timeout: actionTimeout });
    // Seven day sections, including days with no appointments (the empty state).
    await expect(page.locator("section[aria-label]")).toHaveCount(7);
    await expect(page.getByText("No appointments", { exact: true }).first()).toBeVisible();
    // The demo dataset books Farmer Demo with this officer inside the window (re-run the seed to refresh it).
    await expect(page.getByText("Farmer Demo", { exact: true }).first()).toBeVisible();
  });

  test("Messages lists farmer threads, and a reply is sent and shown", async () => {
    const suffix = Math.random().toString(36).slice(2, 8);
    const reply = `M7 officer reply ${suffix}`;

    await openWorkspace(page);
    await visibleNav(page).getByRole("button", { name: "Messages" }).click();

    await expect(page.getByText("Farmers who have messaged you.")).toBeVisible({ timeout: actionTimeout });
    const thread = page.locator("li").filter({ has: page.getByRole("button", { name: "Reply", exact: true }) }).first();
    await expect(thread).toBeVisible({ timeout: actionTimeout });

    await thread.getByRole("button", { name: "Reply", exact: true }).click();
    const chat = page.getByRole("dialog");
    await chat.getByLabel("Your message").fill(reply);
    await chat.getByRole("button", { name: "Send", exact: true }).click();
    await expect(chat.getByText(reply)).toBeVisible({ timeout: actionTimeout });
    await page.keyboard.press("Escape");
  });

  test("Issue alert opens its dialog and explains that submission is not yet available", async () => {
    await openWorkspace(page);
    await page.getByRole("button", { name: "Issue alert", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "Issue an alert" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Alerts are sent to admin confirmation", { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeHidden();
  });
});
