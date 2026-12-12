import { expect, test } from "@playwright/test";

// Farmer Home alert card: "AI Help" sends the alert to the AI assistant and asks it for help.
// Uses the demo farmer and the demo active alert (seeded in prisma/seed/demo-accounts.sql).
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(240_000);

const actionTimeout = 30_000;
const phone = process.env.E2E_FARMER_PHONE ?? "";
const password = process.env.E2E_FARMER_PASSWORD ?? "";

test("farmer sends an alert to the AI assistant with AI Help", async ({ page }) => {
  test.skip(!phone || !password, "Set E2E_FARMER_PHONE and E2E_FARMER_PASSWORD.");

  await page.goto("/en");
  await page.getByRole("group", { name: "Continue as" }).getByRole("button", { name: "Farmer" }).click();
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/ })).toBeVisible({ timeout: actionTimeout });

  const alertCard = page.getByTestId("farmer-alerts");
  await expect(alertCard).toBeVisible({ timeout: actionTimeout });

  // The card shows no location or deadline line; only the title, body and AI Help button.
  await expect(alertCard.getByText(/^Ends /)).toHaveCount(0);
  const helpButton = alertCard.getByRole("button", { name: "AI Help" }).first();
  await expect(helpButton).toBeVisible();

  // Read the alert title so the sent message can be checked against it.
  const alertTitle = (await alertCard.locator("li p.font-semibold").first().textContent())?.trim() ?? "";
  expect(alertTitle.length).toBeGreaterThan(0);

  await helpButton.click();

  // The assistant opens, the prompt is sent automatically, and the reply arrives.
  const assistant = page.getByTestId("krishi-ai-assistant");
  await expect(assistant).toBeVisible({ timeout: actionTimeout });
  await expect(assistant.getByText(alertTitle, { exact: false }).first()).toBeVisible({ timeout: actionTimeout });
  await expect(assistant.getByText("Analyse this alert for my current location", { exact: false }).first()).toBeVisible({ timeout: actionTimeout });
  // Wait for the reply: the "Thinking…" indicator clears and an assistant bubble is added.
  // (The user's own bubble also uses whitespace-pre-line, so it cannot signal the reply.)
  await expect(assistant.getByText("Thinking…")).toHaveCount(0, { timeout: 90_000 });
  const bubbles = assistant.locator("p.whitespace-pre-line");
  await expect.poll(() => bubbles.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(2);

  // The input is cleared after sending, and the prompt was sent only once.
  await expect(assistant.getByPlaceholder(/./).first()).toHaveValue("");
  const instructionCount = await assistant.getByText("Analyse this alert for my current location", { exact: false }).count();
  expect(instructionCount).toBe(1);
});
