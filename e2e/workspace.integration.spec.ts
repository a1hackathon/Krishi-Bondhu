import { expect, test, type Page } from "@playwright/test";

// M3 acceptance: session routing, navigation, logout, profile name and location.
// Needs the live database, so it is opt-in like the auth flow suite.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(180_000);

const actionTimeout = 30_000;
const password = "demo-password-123";

function testPhone() {
  return `01${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
}

async function signUpFarmer(page: Page, phone: string) {
  await page.goto("/en");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("First name").fill("Demo");
  await page.getByLabel("Last name").fill("Farmer");
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace, Demo/ })).toBeVisible({ timeout: actionTimeout });
}

async function pickOption(page: Page, label: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option").first().click();
}

test("signed-in farmer lands in the workspace, navigates, edits name and location, then logs out", async ({ page }) => {
  await signUpFarmer(page, testPhone());

  // Session routing survives a reload.
  await page.reload();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace, Demo/ })).toBeVisible({ timeout: actionTimeout });

  // Responsive navigation: the visible nav (sidebar on desktop, bottom bar on mobile) switches sections.
  const nav = page.getByRole("navigation", { name: "Workspace navigation" }).filter({ visible: true }).first();
  await nav.getByRole("button", { name: "Suggestions" }).click();
  await expect(page.getByText("Personalized agricultural suggestions", { exact: false })).toBeVisible();

  // Profile name edit.
  await page.getByRole("button", { name: "Open profile" }).click();
  const nameSection = page.locator("section").filter({ has: page.getByRole("heading", { name: "Full name" }) });
  await nameSection.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("First name").fill("Edited");
  await nameSection.getByRole("button", { name: "Save" }).click();
  // A successful save closes the editor and shows the new name in the profile dialog.
  await expect(page.getByRole("dialog", { name: "Profile" }).getByText("Edited Farmer").first()).toBeVisible({ timeout: actionTimeout });

  // Location picker: choose the first available option at each level, then save.
  // A successful save returns to the profile view, where the location label is no longer "Not set".
  await page.getByRole("button", { name: /Set your location|Edit/ }).last().click();
  await pickOption(page, "Division");
  await pickOption(page, "District");
  await pickOption(page, "Upazila");
  const area = page.getByRole("combobox", { name: "Area" });
  if (await area.count()) await pickOption(page, "Area");
  await page.getByRole("button", { name: "Save location" }).click();
  await expect(page.getByRole("dialog", { name: "Profile" }).getByText("Not set yet")).toHaveCount(0, { timeout: actionTimeout });

  // Logout returns to sign-in and the workspace is no longer served.
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Welcome back" })).toBeVisible({ timeout: actionTimeout });
  await page.goto("/en");
  await expect(page.getByRole("heading", { level: 2, name: "Welcome back" })).toBeVisible({ timeout: actionTimeout });
});
