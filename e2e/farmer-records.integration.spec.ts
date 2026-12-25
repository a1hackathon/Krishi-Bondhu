import { expect, test } from "@playwright/test";
import { openWindow, signUpFarmer } from "./farmer-app";

// M4 acceptance: a farmer adds tasks, cashflow, plots and crop plans in their windows,
// and Home's widgets follow the saved data. Needs the live database, so it is opt-in.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(240_000);

const actionTimeout = 30_000;

test("farmer creates and edits records, and Home reflects them", async ({ page }) => {
  await signUpFarmer(page, "Records");

  // Tasks: create, then mark it done.
  await openWindow(page, "Tasks");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("Task title").fill("Irrigate the north plot");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  const tasks = page.getByRole("main", { name: "Tasks" });
  const taskRow = tasks.locator("li").filter({ hasText: "Irrigate the north plot" });
  await expect(taskRow).toBeVisible({ timeout: actionTimeout });
  await taskRow.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByTestId("tasks-completed").getByText("Irrigate the north plot")).toBeVisible({ timeout: actionTimeout });

  // Finance: add a cost from the Add menu; it is listed and counted in Home's cost total.
  await openWindow(page, "Krishi Khata");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Cost", exact: true }).click();
  await page.getByLabel("Title").fill("সারের বস্তা");
  await page.getByLabel("Category").fill("উপকরণ");
  await page.getByLabel("Amount (BDT)").fill("500");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("finance-list").getByText("সারের বস্তা")).toBeVisible({ timeout: actionTimeout });
  await openWindow(page, "Home");
  await expect(page.getByTestId("mobile-cashflow").getByText("৳ 500").first()).toBeVisible({ timeout: actionTimeout });

  // Cultivated land: add a plot, then edit its amount.
  await openWindow(page, "Cultivated land");
  const land = page.getByTestId("farmer-land");
  await land.getByRole("button", { name: "Add plot" }).click();
  await page.getByLabel("Plot name").fill("North field");
  await page.getByLabel("Amount (BDT)").fill("50");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(land.getByText("50 decimals")).toBeVisible({ timeout: actionTimeout });
  await land.getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Amount (BDT)").fill("1.5");
  await page.getByRole("dialog", { name: "Edit plot" }).getByRole("button", { name: "Save" }).click();
  await expect(land.getByText("1.5 decimals")).toBeVisible({ timeout: actionTimeout });

  // Crop tracker: add a plan on the new plot; it is listed as ongoing.
  await openWindow(page, "Crop tracker");
  await page.getByRole("button", { name: "Add crop plan", exact: true }).click();
  await page.getByLabel("Crop name").fill("Boro rice");
  await page.getByLabel("Planting place").selectOption({ label: "North field" });
  await page.getByLabel("Total days").fill("120");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("crops-ongoing").getByText("Boro rice")).toBeVisible({ timeout: actionTimeout });
});
