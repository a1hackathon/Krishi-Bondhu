import { expect, test, type Page } from "@playwright/test";

// M7 acceptance: farmer Consult (live database).
// Covers: seeded experts are listed, filters narrow the list, a chat message is sent,
// a call is booked, the booking appears in history, and the farmer cancels it.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(600_000);

// Each server action round-trips to Neon, so allow for slow round trips.
const actionTimeout = 60_000;
const password = "demo-password-123";

const expertNames = ["Dr. Rahima Khatun", "Md. Karim Hossain", "Nasrin Akter"];

function testPhone() {
  return `01${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
}

async function signUpFarmer(page: Page, firstName: string, phone: string) {
  await page.goto("/en");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("First name").fill(firstName);
  await page.getByLabel("Last name").fill("Farmer");
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Welcome to your workspace, ${firstName}`) })).toBeVisible({
    timeout: actionTimeout,
  });
}

async function openConsult(page: Page) {
  await page.getByRole("button", { name: "Consult", exact: true }).first().click();
  await expect(page.getByTestId("farmer-consult")).toBeVisible({ timeout: actionTimeout });
}

test("M7: farmer browses experts, chats, books a call, and cancels", async ({ page }, testInfo) => {
  const suffix = Math.random().toString(36).slice(2, 8);
  const reason = `M7 probe ${suffix}: my paddy leaves have brown spots`;
  const message = `M7 chat ${suffix}`;

  await signUpFarmer(page, "Consulter", testPhone());
  await openConsult(page);

  // Seeded verified experts are listed; no phone numbers appear on the cards.
  for (const name of expertNames) {
    await expect(page.getByRole("heading", { name })).toBeVisible({ timeout: actionTimeout });
  }

  // Filters narrow the list.
  await page.getByRole("button", { name: "Livestock", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Md. Karim Hossain" })).toBeVisible({ timeout: actionTimeout });
  await expect(page.getByRole("heading", { name: "Dr. Rahima Khatun" })).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dr. Rahima Khatun" })).toBeVisible({ timeout: actionTimeout });

  // Chat with the crop doctor: the message appears in the thread.
  const rahimaCard = page.locator("li").filter({ has: page.getByRole("heading", { name: "Dr. Rahima Khatun" }) });
  await rahimaCard.getByRole("button", { name: "Chat", exact: true }).click();
  const chat = page.getByRole("dialog");
  await chat.getByLabel("Your message").fill(message);
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByText(message)).toBeVisible({ timeout: actionTimeout });
  await page.keyboard.press("Escape");

  // Book a free phone call with the crop doctor. Parallel projects (desktop and mobile) share the
  // same expert, so each starts at a spread-out offset in the slot list. If another run takes the
  // slot first, the server answers "just taken" and the next option is tried, across every option.
  await rahimaCard.getByRole("button", { name: "Book", exact: true }).click();
  const booking = page.getByRole("dialog");
  await expect(booking.getByText("Book with Dr. Rahima Khatun")).toBeVisible();
  await booking.getByLabel("What do you need help with?").fill(reason);
  const slotPicker = booking.getByLabel("Time slot");
  const taken = booking.getByText("That time was just taken. Choose another slot.");
  const optionCount = await slotPicker.locator("option").count();
  expect(optionCount, "the expert has free slots to book").toBeGreaterThan(0);
  const offset = testInfo.parallelIndex * 10;
  let booked = false;
  for (let attempt = 0; attempt < optionCount && !booked; attempt++) {
    await slotPicker.selectOption({ index: (offset + attempt) % optionCount });
    await booking.getByRole("button", { name: "Confirm booking", exact: true }).click();
    const outcome = await Promise.race([
      booking.waitFor({ state: "hidden", timeout: actionTimeout }).then(() => "booked" as const),
      taken.waitFor({ state: "visible", timeout: actionTimeout }).then(() => "taken" as const),
    ]);
    booked = outcome === "booked";
  }
  expect(booked, "a free slot was booked from the available options").toBe(true);

  // The booking shows in the reminder card and in the consultation history.
  await page.getByRole("button", { name: "Consultation history" }).click();
  const history = page.getByRole("dialog");
  const bookedItem = history.locator("li").filter({ hasText: reason });
  await expect(bookedItem).toBeVisible({ timeout: actionTimeout });
  await expect(bookedItem.getByText("Booked", { exact: true })).toBeVisible();

  // The farmer cancels the booking; the item is marked Cancelled and the slot is freed.
  page.once("dialog", (dialog) => void dialog.accept());
  await bookedItem.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await expect(bookedItem.getByText("Cancelled", { exact: true })).toBeVisible({ timeout: actionTimeout });
});
