import { expect, test, type Browser, type Page } from "@playwright/test";
import { openWindow, signUpFarmer } from "./farmer-app";

// M6 acceptance: Farmer community feed.
// Covers: create a post (with optional photo), see it in the feed, like/unlike,
// comment, notifications for another farmer's like, report by another farmer,
// and Ask AI opening the assistant with the post as context.
test.skip(process.env.RUN_AUTH_DB_INTEGRATION !== "1", "Requires the live database integration harness.");
test.setTimeout(600_000);

// Each server action round-trips to Neon, and Next.js runs them one at a time, so allow for queued reloads.
const actionTimeout = 60_000;

// 1x1 transparent PNG; the server detects the type from its signature bytes.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function openCommunity(page: Page) {
  await openWindow(page, "Community");
  await expect(page.getByTestId("mobile-community")).toBeVisible({ timeout: actionTimeout });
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
    await signUpFarmer(author, "Poster");
    await openCommunity(author);
    await author.getByRole("button", { name: "What's on your mind?" }).click();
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
    await expect(authorPost.getByAltText("Photo attached to the post")).toHaveCount(1, { timeout: actionTimeout });

    // Reporter (a different farmer) sees the post in the feed.
    await signUpFarmer(reporter, "Neighbour");
    await openCommunity(reporter);
    // Every reporter action is scoped to this run's post: the feed is shared across runs.
    const reporterPost = reporter.locator("article").filter({ hasText: postText });
    await expect(reporterPost).toBeVisible({ timeout: actionTimeout });

    // Reporter likes, unlikes, and likes again quickly; the last tap wins.
    const like = reporterPost.getByRole("button", { name: "Like", exact: true });
    await like.click();
    await expect(like).toHaveAttribute("aria-pressed", "true");
    await like.click();
    await expect(like).toHaveAttribute("aria-pressed", "false");
    await like.click();
    await expect(like).toHaveAttribute("aria-pressed", "true");
    await expect(reporterPost.getByText("1 like")).toBeVisible({ timeout: actionTimeout });

    // Reporter comments.
    await reporterPost.getByRole("button", { name: "Comment", exact: true }).click();
    const sheet = reporter.getByRole("dialog", { name: "Comments" });
    await sheet.getByPlaceholder("Write a comment (up to 300 characters)").fill(commentText);
    await sheet.getByRole("button", { name: "Add comment" }).click();
    await expect(sheet.getByText(commentText)).toBeVisible({ timeout: actionTimeout });
    await sheet.getByRole("button", { name: "Close" }).first().click();
    await expect(reporterPost.getByText("1 comment")).toBeVisible({ timeout: actionTimeout });

    // Author sees the notifications for the like and the comment under the top bar's bell.
    await author.reload();
    await author.getByRole("button", { name: /^Notifications/ }).click();
    await expect(author.getByText(/liked your post/).first()).toBeVisible({ timeout: actionTimeout });
    await expect(author.getByText(/commented on your post/).first()).toBeVisible({ timeout: actionTimeout });
    await author.keyboard.press("Escape");

    // Reporter reports the post once from the More options sheet; it then shows Reported.
    await reporterPost.getByRole("button", { name: "More options" }).click();
    await reporter.getByRole("dialog").getByRole("button", { name: "Report post" }).click();
    await expect(reporter.getByText("The post is reported to admin")).toBeVisible({ timeout: actionTimeout });
    await reporterPost.getByRole("button", { name: "More options" }).click();
    await expect(reporter.getByRole("dialog").getByRole("button", { name: "Reported" })).toBeDisabled();
    await reporter.keyboard.press("Escape");

    // Reporter asks Krishi AI about the post; the assistant opens with the post as context.
    await reporterPost.getByRole("button", { name: "Ask AI" }).click();
    await expect(reporter.getByTestId("krishi-ai-assistant")).toBeVisible({ timeout: actionTimeout });
  } finally {
    await authorContext.close();
    await reporterContext.close();
  }
});
