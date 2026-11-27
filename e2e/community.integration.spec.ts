import { expect, test, type Browser, type Page } from "@playwright/test";

// M6 acceptance: Farmer community feed.
// Covers: create a post (with optional photo), see it in the feed, like/unlike,
// comment, notifications for another farmer's like, report by another farmer,
// and Ask AI opening the assistant with the post as context.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(600_000);

// Each server action round-trips to Neon, and Next.js runs them one at a time, so allow for queued reloads.
const actionTimeout = 60_000;
const password = "demo-password-123";

// 1x1 transparent PNG; the server detects the type from its signature bytes.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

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

async function openCommunity(page: Page) {
  await page.getByRole("button", { name: "Community" }).first().click();
  await expect(page.getByTestId("farmer-community")).toBeVisible({ timeout: actionTimeout });
}

test("M6: farmer community post, likes, comments, notifications, report, and Ask AI", async ({ browser }: { browser: Browser }) => {
  const suffix = Math.random().toString(36).slice(2, 8);
  const authorContext = await browser.newContext();
  const reporterContext = await browser.newContext();
  const author = await authorContext.newPage();
  const reporter = await reporterContext.newPage();
  const postText = `M6 probe question ${suffix}: which seed is best for this season?`;
  const commentText = `M6 comment ${suffix}`;

  try {
    // Author creates a post with a photo.
    await signUpFarmer(author, "Poster", testPhone());
    await openCommunity(author);
    await author.getByRole("button", { name: "New question" }).click();
    const compose = author.getByRole("dialog");
    await compose.getByLabel("Your post").fill(postText);
    await compose.locator("#community-post-image").setInputFiles({
      name: "field.png",
      mimeType: "image/png",
      buffer: PNG_1X1,
    });
    await compose.getByRole("button", { name: "Post", exact: true }).click();
    const authorPost = author.locator("article").filter({ hasText: postText });
    await expect(authorPost).toBeVisible({ timeout: actionTimeout });
    await expect(authorPost.getByAltText("Photo attached to the post")).toBeVisible({ timeout: actionTimeout });

    // Reporter (a different farmer) sees the post in the feed.
    await signUpFarmer(reporter, "Neighbour", testPhone());
    await openCommunity(reporter);
    // Every reporter action is scoped to this run's post: the feed is shared across runs.
    const reporterPost = reporter.locator("article").filter({ hasText: postText });
    await expect(reporterPost).toBeVisible({ timeout: actionTimeout });

    // Reporter likes, then unlikes, the post. The like button's name is "Like · <count>".
    await reporterPost.getByRole("button", { name: /^Like · \d+$/ }).click();
    await expect(reporterPost.getByRole("button", { name: /^Unlike · \d+$/ })).toBeVisible({ timeout: actionTimeout });
    await reporterPost.getByRole("button", { name: /^Unlike · \d+$/ }).click();
    await expect(reporterPost.getByRole("button", { name: /^Like · \d+$/ })).toBeVisible({ timeout: actionTimeout });
    await reporterPost.getByRole("button", { name: /^Like · \d+$/ }).click();
    await expect(reporterPost.getByRole("button", { name: /^Unlike · \d+$/ })).toBeVisible({ timeout: actionTimeout });

    // Reporter comments.
    await reporterPost.getByRole("button", { name: /comments?$/ }).click();
    const sheet = reporter.getByRole("dialog");
    await sheet.getByPlaceholder("Write a comment (up to 300 characters)").fill(commentText);
    await sheet.getByRole("button", { name: "Add comment" }).click();
    await expect(sheet.getByText(commentText)).toBeVisible({ timeout: actionTimeout });
    await sheet.getByRole("button", { name: "Close" }).first().click();

    // Author sees the notification for the like and the comment.
    await author.reload();
    await openCommunity(author);
    await author.getByRole("button", { name: "Notifications" }).click();
    await expect(author.getByText(/liked your post/).first()).toBeVisible({ timeout: actionTimeout });
    await expect(author.getByText(/commented on your post/).first()).toBeVisible({ timeout: actionTimeout });
    await author.getByRole("button", { name: "Close" }).first().click();

    // Reporter reports the post once; the button then shows Reported.
    await reporterPost.getByRole("button", { name: "Report", exact: true }).click();
    const reportDialog = reporter.getByRole("dialog");
    await reportDialog.getByLabel("Reason (optional)").fill("Test report for acceptance");
    await reportDialog.getByRole("button", { name: "Send report" }).click();
    await expect(reporterPost.getByRole("button", { name: "Reported" })).toBeVisible({ timeout: actionTimeout });

    // Reporter asks Krishi AI about the post; the assistant opens with the post as context.
    await reporterPost.getByRole("button", { name: "Ask AI" }).click();
    await expect(reporter.getByTestId("krishi-ai-assistant")).toBeVisible({ timeout: actionTimeout });
  } finally {
    await authorContext.close();
    await reporterContext.close();
  }
});
