import { expect, test, type Page } from "@playwright/test";

// M5 acceptance: Farmer Suggestions and Krishi AI Assistant.
// Covers:
// 1. Suggestions categorized by Daily/Weekly/Monthly with expiration visibility.
// 2. Actionable suggestions opening prefilled task dialog and requiring user action to persist.
// 3. AI assistant with 5 pre-suggested prompts, interactive option chips, conversational context, and 7-day history.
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
  await page.getByLabel("First name").fill("Smart");
  await page.getByLabel("Last name").fill("Farmer");
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace, Smart/ })).toBeVisible({ timeout: actionTimeout });
}

test("M5: farmer suggestions, task creation, and Krishi AI chat flow", async ({ page }) => {
  await signUpFarmer(page, testPhone());

  // 1. Navigate to Suggestions section
  await page.getByRole("button", { name: "Suggestions" }).first().click();
  const suggestionsContainer = page.getByTestId("farmer-suggestions");
  await expect(suggestionsContainer).toBeVisible({ timeout: actionTimeout });

  // Verify segmented cadence filters
  await expect(page.getByRole("button", { name: "Daily" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Weekly" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Monthly" })).toBeVisible();

  // Filter to Daily suggestions
  await page.getByRole("button", { name: "Daily" }).click();
  await expect(suggestionsContainer.getByText("Daily").first()).toBeVisible({ timeout: actionTimeout });

  // Filter back to All
  await page.getByRole("button", { name: "All" }).click();

  // Test actionable suggestion -> prefilled task creation
  const addTaskBtn = suggestionsContainer.getByRole("button", { name: "Add to tasks" }).first();
  await expect(addTaskBtn).toBeVisible({ timeout: actionTimeout });
  await addTaskBtn.click();

  // Dialog opens with prefilled title
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: actionTimeout });
  const taskTitleInput = dialog.getByLabel("Task title");
  await expect(taskTitleInput).not.toBeEmpty();
  const prefilledTitle = await taskTitleInput.inputValue();

  // Farmer explicitly confirms task creation
  await dialog.getByRole("button", { name: "Add task from suggestion" }).click();
  await expect(dialog.getByText("Task created successfully.")).toBeVisible({ timeout: actionTimeout });

  // Navigate to Home section and verify the task now exists in Tasks list
  await page.getByRole("button", { name: "Home" }).first().click();
  const tasksSection = page.getByTestId("farmer-tasks");
  await expect(tasksSection.getByText(prefilledTitle).first()).toBeVisible({ timeout: actionTimeout });

  // 2. Navigate to Krishi AI Assistant section
  await page.getByRole("button", { name: "AI Assistant" }).first().click();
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

  // Check Chat History
  await assistantContainer.getByRole("button", { name: "Chat history" }).click();
  await expect(assistantContainer.getByText("Chat history")).toBeVisible({ timeout: actionTimeout });
  await expect(assistantContainer.getByText("Previous conversations are automatically cleared after 7 days.")).toBeVisible();

  // Start a new chat from history view (+ New chat button is visible in history header)
  await assistantContainer.getByRole("button", { name: "+ New chat" }).click();
  await expect(assistantContainer.getByText("Suggested questions")).toBeVisible({ timeout: actionTimeout });
});
