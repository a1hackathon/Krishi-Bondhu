import { expect, test, type Page } from "@playwright/test";
import { expectFarmerHome, logOut, openWindow, password, signUpFarmer } from "./farmer-app";

// M3 acceptance: session routing, navigation, logout, profile name and location.
// Needs the live database, so it is opt-in like the auth flow suite.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(180_000);

const actionTimeout = 30_000;

async function pickOption(page: Page, label: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option").first().click();
}

test("signed-in farmer lands in the app, navigates, edits name and location, then logs out", async ({ page }) => {
  await signUpFarmer(page, "Demo");

  // Session routing survives a reload, and the old canvas address leads to the app.
  await page.reload();
  await expectFarmerHome(page, actionTimeout);
  await page.goto("/en/new-home");
  await expect(page).toHaveURL(/\/en$/);
  await expectFarmerHome(page, actionTimeout);

  // Navigation (sidebar on desktop, bottom bar or drawer on phones) switches windows.
  await openWindow(page, "Suggestions");
  await openWindow(page, "Alerts");

  // Me shows who is signed in; Account info edits the name and location.
  await openWindow(page, "Me");
  const me = page.getByTestId("mobile-profile");
  await expect(me.getByRole("heading", { name: "Demo Farmer" })).toBeVisible();
  await me.getByRole("button", { name: "Account info" }).click();
  const account = page.getByRole("main", { name: "Account Info" });
  const nameSection = account.locator("section").filter({ has: page.getByRole("heading", { name: "Full name" }) });
  await nameSection.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("First name").fill("Edited");
  await nameSection.getByRole("button", { name: "Save" }).click();
  await expect(account.getByText("Edited Farmer").first()).toBeVisible({ timeout: actionTimeout });

  // Location picker: choose the first available option at each level, then save.
  await account.getByRole("button", { name: /Set your location|Edit/ }).last().click();
  await pickOption(page, "Division");
  await pickOption(page, "District");
  await pickOption(page, "Upazila");
  const area = page.getByRole("combobox", { name: "Area" });
  if (await area.count()) await pickOption(page, "Area");
  await page.getByRole("button", { name: "Save location" }).click();
  await expect(account.getByText("Not set yet")).toHaveCount(0, { timeout: actionTimeout });

  // Logout returns to sign-in and the app is no longer served.
  await logOut(page);
  await expect(page.getByRole("heading", { level: 2, name: "Welcome back" })).toBeVisible({ timeout: actionTimeout });
  await page.goto("/en");
  await expect(page.getByRole("heading", { level: 2, name: "Welcome back" })).toBeVisible({ timeout: actionTimeout });
});

test("farmer deletes their account from Me; the phone number can sign up again", async ({ page }) => {
  const phone = await signUpFarmer(page, "Leaving");
  await openWindow(page, "Me");
  await page.getByTestId("mobile-profile").getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Delete account" }).click();
  await page.getByRole("dialog", { name: "Delete your account?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Welcome back" })).toBeVisible({ timeout: actionTimeout });

  // The old password no longer signs in, and the number is free for a new account.
  await page.getByRole("group", { name: "Continue as" }).getByRole("button", { name: "Farmer" }).click();
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("main", { name: "Home" })).toHaveCount(0);
  await signUpFarmer(page, "Returning", phone);
});
