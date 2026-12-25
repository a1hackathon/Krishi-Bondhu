import { expect, type Page } from "@playwright/test";

/** Helpers for the farmer app: phones use the bottom bar and drawer, desktop uses the sidebar. */
export const password = "demo-password-123";

export function testPhone() {
  return `01${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
}

export async function expectFarmerHome(page: Page, timeout = 60_000) {
  await expect(page.getByRole("main", { name: "Home" })).toBeVisible({ timeout });
}

export async function signUpFarmer(page: Page, firstName: string, phone = testPhone(), timeout = 60_000) {
  await page.goto("/en");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("First name").fill(firstName);
  await page.getByLabel("Last name").fill("Farmer");
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expectFarmerHome(page, timeout);
  return phone;
}

/** Log out from Me's more options menu. */
export async function logOut(page: Page) {
  await openWindow(page, "Me");
  await page.getByTestId("mobile-profile").getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
}

const bottomTabs = ["Home", "Suggestions", "Community", "Consult", "Me"];

/** Opens a window by its navigation label, e.g. "Tasks", "Community" or "Krishi AI". */
export async function openWindow(page: Page, name: string) {
  const sidebar = page.getByRole("navigation", { name: "Menu" });
  if (await sidebar.isVisible()) {
    await sidebar.getByRole("button", { name, exact: true }).click();
  } else if (name === "Krishi AI") {
    await page.getByRole("button", { name: "Krishi AI", exact: true }).click();
  } else if (bottomTabs.includes(name)) {
    await page.getByRole("navigation", { name: "Bottom navigation" }).getByRole("button", { name, exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name, exact: true }).click();
  }
  await expect(page.getByRole("main", { name })).toBeVisible();
}

/** Opens a Krishi Doctor or admin tab (Home, Schedule, Messages, Accounts, Alerts, Reports, Me) from whichever bar shows. */
export async function openStaffTab(page: Page, name: string) {
  const sidebar = page.getByRole("navigation", { name: "Menu" });
  const bar = (await sidebar.isVisible()) ? sidebar : page.getByRole("navigation", { name: "Bottom navigation" });
  await bar.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("main", { name })).toBeVisible();
}

/** Krishi Doctor or admin Home has loaded: its greeting cover says hello. */
export async function expectStaffHome(page: Page, timeout = 60_000) {
  await expect(page.getByRole("main", { name: "Home" }).getByText(/^Hello, /)).toBeVisible({ timeout });
}
