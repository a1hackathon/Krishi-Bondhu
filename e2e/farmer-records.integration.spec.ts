import { expect, test, type Page } from "@playwright/test";

// M4 acceptance: a farmer creates and edits tasks, cashflow, plots and crop plans,
// and the dashboard totals follow the saved data. Needs the live database, so it is opt-in.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(240_000);

const actionTimeout = 30_000;
const password = "demo-password-123";

function testPhone() {
  return `01${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
}

async function signUpFarmer(page: Page, phone: string) {
  await page.goto("/en");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("First name").fill("Records");
  await page.getByLabel("Last name").fill("Farmer");
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace, Records/ })).toBeVisible({ timeout: actionTimeout });
}

test("farmer creates and edits records, and the dashboard reflects them", async ({ page }) => {
  await signUpFarmer(page, testPhone());

  // Tasks: create, then complete.
  const tasks = page.getByTestId("farmer-tasks");
  await tasks.getByRole("button", { name: "Add task" }).click();
  await page.getByLabel("Task title").fill("Irrigate the north plot");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(tasks.getByText("Irrigate the north plot")).toBeVisible({ timeout: actionTimeout });
  const taskCheckbox = tasks.getByRole("checkbox").first();
  await taskCheckbox.click();
  await expect(taskCheckbox).toBeChecked({ timeout: actionTimeout });
  await expect(tasks.getByText("1 / 1 completed")).toBeVisible({ timeout: actionTimeout });

  // Cashflow: add a cost, then edit its amount; totals follow the saved value.
  const cashflow = page.getByTestId("farmer-cashflow");
  await cashflow.getByRole("button", { name: "Add cost" }).click();
  await page.getByLabel("Title").fill("Fertilizer bag");
  await page.getByLabel("Category").fill("Inputs");
  await page.getByLabel("Amount (BDT)").fill("500");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(cashflow.getByText("৳ 500").first()).toBeVisible({ timeout: actionTimeout });

  await cashflow.getByRole("button", { name: "See details" }).click();
  await page.getByRole("dialog", { name: "Cashflow details" }).getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Amount (BDT)").fill("750");
  await page.getByRole("dialog", { name: "Edit cost" }).getByRole("button", { name: "Save" }).click();
  await expect(cashflow.getByText("৳ 750").first()).toBeVisible({ timeout: actionTimeout });

  // Cultivated land: add a plot, then edit its amount.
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

  // Crop monitoring: add a plan, then edit its total days.
  const crops = page.getByTestId("farmer-crops");
  await crops.getByRole("button", { name: "Add crop plan" }).click();
  await page.getByLabel("Crop name").fill("Boro rice");
  await page.getByLabel("Total days").fill("120");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(crops.getByText("Boro rice")).toBeVisible({ timeout: actionTimeout });
  await crops.getByRole("button", { name: "See all" }).click();
  await page.getByRole("dialog", { name: "Crop plans" }).getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Total days").fill("90");
  await page.getByRole("dialog", { name: "Edit crop plan" }).getByRole("button", { name: "Save" }).click();
  await expect(crops.getByText(/\/ 90 days/)).toBeVisible({ timeout: actionTimeout });
});
