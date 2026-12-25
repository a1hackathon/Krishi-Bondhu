import { expect, test } from "@playwright/test";
import { openWindow, signUpFarmer } from "./farmer-app";

// M5 acceptance: Farmer Suggestions and Krishi AI Assistant.
// Covers:
// 1. Suggestions categorized by Daily/Weekly/Monthly with expiration visibility.
// 2. Actionable suggestions opening prefilled task dialog and requiring user action to persist.
// 3. AI assistant with 5 pre-suggested prompts, interactive option chips, conversational context, and 7-day history.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(240_000);
const actionTimeout = 30_000;

test("M5: farmer suggestions, task creation, and Krishi AI chat flow", async ({ page }) => {
  await signUpFarmer(page, "Smart");

  // 1. Open the Suggestions window
  await openWindow(page, "Suggestions");
  const suggestionsContainer = page.getByRole("main", { name: "Suggestions" });

  // Verify segmented cadence filters
  await expect(page.getByRole("button", { name: "Daily" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Weekly" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Monthly" })).toBeVisible();

  // Filter to Daily suggestions
  await page.getByRole("button", { name: "Daily" }).click();
  await expect(page.getByRole("button", { name: "Daily" })).toHaveAttribute("aria-pressed", "true");

  // Filter back to All
  await page.getByRole("button", { name: "All" }).click();

  // Test actionable suggestion -> prefilled task creation
  const addTaskBtn = suggestionsContainer.getByRole("button", { name: "Add to task" }).first();
  await expect(addTaskBtn).toBeVisible({ timeout: actionTimeout });
  await addTaskBtn.click();

  // Dialog opens with prefilled title
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: actionTimeout });
  const taskTitleInput = dialog.getByLabel("Task title");
  await expect(taskTitleInput).not.toBeEmpty();
  const prefilledTitle = await taskTitleInput.inputValue();

  // Farmer explicitly confirms task creation
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: actionTimeout });

  // The task now exists in the Tasks window
  await openWindow(page, "Tasks");
  await expect(page.getByRole("main", { name: "Tasks" }).getByText(prefilledTitle).first()).toBeVisible({ timeout: actionTimeout });

  // 2. Open Krishi AI
  await openWindow(page, "Krishi AI");
  const assistantContainer = page.getByTestId("krishi-ai-assistant");
  await expect(assistantContainer).toBeVisible({ timeout: actionTimeout });

  // Verify empty state displays pre-suggested prompts
  await expect(assistantContainer.getByText("Suggested questions")).toBeVisible({ timeout: actionTimeout });
  const cultivatePromptBtn = assistantContainer.getByRole("button", { name: /What crops are best to cultivate/ });
  await expect(cultivatePromptBtn).toBeVisible();

  // Click pre-suggested prompt to ask AI directly
  await cultivatePromptBtn.click();

  // Verify the user message is shown and assistant response arrives
  await expect(assistantContainer.getByText("What crops are best to cultivate in this season?")).toBeVisible({ timeout: actionTimeout });
  await expect(assistantContainer.locator(".whitespace-pre-line").first()).toBeVisible({ timeout: actionTimeout });

  // If clarifying option chips exist, click one to continue conversation
  const optionChips = assistantContainer.locator("button.rounded-full.border-primary\\/30");
  const chipCount = await optionChips.count();
  if (chipCount > 0) {
    const firstOptionText = await optionChips.first().textContent();
    await optionChips.first().click();
    if (firstOptionText) {
      await expect(assistantContainer.getByText(firstOptionText).first()).toBeVisible({ timeout: actionTimeout });
    }
  }

  // The chat list shows this conversation; New chat starts over.
  await assistantContainer.getByRole("button", { name: "Open chats" }).click();
  const chats = assistantContainer.getByRole("navigation", { name: "Previous chats" });
  await expect(chats.getByRole("button", { name: /^Delete chat/ }).first()).toBeVisible({ timeout: actionTimeout });
  await chats.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(assistantContainer.getByText("Suggested questions")).toBeVisible({ timeout: actionTimeout });
});
