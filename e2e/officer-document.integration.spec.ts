import { expect, test } from "@playwright/test";
import { expectStaffHome } from "./farmer-app";

test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the isolated live database integration harness.");
test.setTimeout(180_000);

const authActionTimeout = 30_000;
const adminAccessCode = process.env.E2E_ADMIN_ACCESS_CODE ?? "1234";
const officerBypassCode = process.env.E2E_OFFICER_BYPASS_CODE ?? "1234";

function testPhone() {
  return `01${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
}

// Minimal valid PDF header; the server checks file signatures, not page content.
const pdf = Buffer.from("%PDF-1.4\n%%EOF\n");

test("Officer signs up with a document and an Admin opens it from the verification panel", async ({ page, browser }) => {
  const officerPhone = testPhone();
  await page.goto("/en");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("button", { name: "Krishi Doctor" }).click();
  await page.getByLabel("First name").fill("Doc");
  await page.getByLabel("Last name").fill("Officer");
  await page.getByLabel("Phone number").fill(officerPhone);
  await page.getByLabel("Password", { exact: true }).fill("demo-password-123");
  await page.getByLabel("Confirm password").fill("demo-password-123");
  await page.getByLabel("Krishi Doctor demo bypass code").fill(officerBypassCode);
  await page.locator("#officerDocument").setInputFiles({ name: "license.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page.getByText("Sent for verification. You will receive a message soon.")).toBeVisible({ timeout: authActionTimeout });

  // Admin in a separate browser context, so the Officer's pending state stays untouched.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  const adminPhone = testPhone();
  await admin.goto("/en");
  await admin.getByRole("button", { name: "Create an account" }).click();
  await admin.getByRole("button", { name: "Admin" }).click();
  await admin.getByLabel("First name").fill("Doc");
  await admin.getByLabel("Last name").fill("Admin");
  await admin.getByLabel("Phone number").fill(adminPhone);
  await admin.getByLabel("Password", { exact: true }).fill("demo-password-123");
  await admin.getByLabel("Confirm password").fill("demo-password-123");
  await admin.getByLabel("Admin access code").fill(adminAccessCode);
  await admin.getByRole("button", { name: "Create your account" }).click();
  await expectStaffHome(admin, authActionTimeout);

  // The verification panel lives under Accounts → Krishi Doctors, not on Home.
  const nav = admin.getByRole("navigation", { name: /^(Menu|Bottom navigation)$/ }).filter({ visible: true }).first();
  await nav.getByRole("button", { name: "Accounts", exact: true }).click();
  await admin.getByRole("group", { name: "Accounts" }).getByRole("button", { name: "Krishi Doctors" }).click();
  const row = admin
    .getByRole("listitem")
    .filter({ has: admin.getByRole("button", { name: "View document" }) })
    .filter({ hasText: officerPhone }); // unique per run; earlier runs leave other pending Officers behind
  // Server actions on one page run one at a time and each Neon round trip is several seconds, so allow more than authActionTimeout.
  await expect.poll(() => row.count(), { timeout: 90_000 }).toBe(1).catch(async (error) => {
    throw new Error(`${String(error)}\nAdmin main:\n${await admin.locator("main").ariaSnapshot()}`);
  });
  const viewButton = row.getByRole("button", { name: "View document" });
  const popupPromise = adminContext.waitForEvent("page", { timeout: authActionTimeout }).catch(() => null);
  await viewButton.click();
  const popup = await popupPromise;
  if (!popup) {
    // Surface the Admin's own message (for example documentUnavailable) instead of a bare timeout.
    const message = await admin.locator("[role='status'], [role='alert']").allInnerTexts();
    throw new Error(`No document tab opened. Admin status: ${JSON.stringify(message)}`);
  }
  // window.open is called with "noopener", so Playwright cannot read the blob URL. Assert that a tab opened
  // and that the Admin page did not report the failure message.
  await expect(admin.getByText("The document could not be opened. Try again.")).toHaveCount(0);
  await adminContext.close();
});
