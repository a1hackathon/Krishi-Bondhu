import { expect, test, type Page } from "@playwright/test";
import { openWindow, signUpFarmer } from "./farmer-app";

// M7 acceptance: farmer Consult (live database).
// Covers: seeded experts are listed, filters narrow the list, a chat message is sent,
// a call is booked, the booking appears in history, and the farmer cancels it.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(600_000);

// Each server action round-trips to Neon, so allow for slow round trips.
const actionTimeout = 60_000;

const expertNames = ["Dr. Rahima Khatun", "Md. Karim Hossain", "Nasrin Akter"];

async function openConsult(page: Page) {
  await openWindow(page, "Consult");
  await expect(page.getByRole("heading", { name: "Available Krishi Doctors" })).toBeVisible({ timeout: actionTimeout });
}

test("M7: farmer browses experts, chats, books a call, and cancels", async ({ page }, testInfo) => {
  const suffix = Math.random().toString(36).slice(2, 8);
  const reason = `M7 probe ${suffix}: my paddy leaves have brown spots`;
  const message = `M7 chat ${suffix}`;

  await signUpFarmer(page, "Consulter");
  await openConsult(page);

  // Seeded verified experts are listed.
  for (const name of expertNames) {
    await expect(page.getByRole("heading", { name })).toBeVisible({ timeout: actionTimeout });
  }

  // Filters narrow the list.
  await page.getByRole("button", { name: "Livestock", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Md. Karim Hossain" })).toBeVisible({ timeout: actionTimeout });
  await expect(page.getByRole("heading", { name: "Dr. Rahima Khatun" })).toHaveCount(0);
  await page.getByRole("button", { name: "Online", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nasrin Akter" })).toBeVisible({ timeout: actionTimeout });
  await expect(page.getByRole("heading", { name: "Md. Karim Hossain" })).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dr. Rahima Khatun" })).toBeVisible({ timeout: actionTimeout });

  // Favourites: the heart adds the expert, and the Favorites chip shows only favourites.
  const rahimaCard = page.locator("li").filter({ has: page.getByRole("heading", { name: "Dr. Rahima Khatun" }) });
  await rahimaCard.getByRole("button", { name: "Add to favorites" }).click();
  await expect(rahimaCard.getByRole("button", { name: "Remove from favorites" })).toBeVisible({ timeout: actionTimeout });
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dr. Rahima Khatun" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nasrin Akter" })).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();

  // Message the crop doctor: the message appears in the thread.
  await rahimaCard.getByRole("button", { name: "Message", exact: true }).click();
  const chat = page.getByRole("dialog");
  await chat.getByLabel("Your message").fill(message);
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByText(message)).toBeVisible({ timeout: actionTimeout });
  await page.keyboard.press("Escape");

  // Book a free phone call with the crop doctor. Parallel projects (desktop and mobile) share the
  // same expert, so each starts at a spread-out offset in the slot list. If another run takes the
  // slot first, the server answers "just taken" and the next option is tried, across every option.
  await rahimaCard.getByRole("button", { name: "Book now", exact: true }).click();
  const booking = page.getByRole("dialog");
  await expect(booking.getByText("Book with Dr. Rahima Khatun")).toBeVisible();
  await booking.getByLabel("What do you need help with?").fill(reason);
  // The dialog shows the doctor's weekly hours, then day buttons and that day's free times.
  await expect(booking.getByRole("region", { name: "Available hours" })).toBeVisible();
  const slots = booking.getByRole("group", { name: "Time slot" }).getByRole("button");
  const taken = booking.getByText("That time was just taken. Choose another slot.");
  const optionCount = await slots.count();
  expect(optionCount, "the expert has free slots to book").toBeGreaterThan(0);
  const offset = testInfo.parallelIndex * 3;
  let booked = false;
  for (let attempt = 0; attempt < optionCount && !booked; attempt++) {
    await slots.nth((offset + attempt) % optionCount).click();
    await booking.getByRole("button", { name: "Confirm booking", exact: true }).click();
    const outcome = await Promise.race([
      booking.waitFor({ state: "hidden", timeout: actionTimeout }).then(() => "booked" as const),
      taken.waitFor({ state: "visible", timeout: actionTimeout }).then(() => "taken" as const),
    ]);
    booked = outcome === "booked";
  }
  expect(booked, "a free slot was booked from the available options").toBe(true);

  // The booking shows in the Appointments window, where the farmer cancels it; it then leaves the list.
  await openWindow(page, "Appointments");
  const bookedItem = page.getByTestId("mobile-appointments").locator("li").filter({ hasText: reason });
  await expect(bookedItem).toBeVisible({ timeout: actionTimeout });
  await expect(bookedItem.getByText("Dr. Rahima Khatun")).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await bookedItem.getByRole("button", { name: "Cancel booking", exact: true }).click();
  await expect(bookedItem).toHaveCount(0, { timeout: actionTimeout });
});
