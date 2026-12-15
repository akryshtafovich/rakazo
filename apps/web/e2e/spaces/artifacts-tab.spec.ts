import { expect, test } from "@playwright/test";
import {
  activeBotId,
  captureScreenshot,
  completeOnboarding,
  rpc,
  signup,
} from "../helpers/helpers";

test("opens Drive from the rail and keeps created files in the bot's folder", async ({
  page,
}, testInfo) => {
  const stamp = Date.now();
  await signup(page, `artifacts-tab-${stamp}@rakazo.test`, "password12", "Artifacts Tab");
  await completeOnboarding(page);
  await page.goto("/app");
  await page.waitForURL(/\/app\/(?!artifacts(?:\/|$))[^/]+$/);
  const chiefId = activeBotId(page);

  const sidebar = page.getByTestId("bots-sidebar");
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "Connect apps" })).toBeVisible();
  await page.getByTestId("app-rail").getByRole("link", { name: "Drive" }).click();
  await expect(page).toHaveURL(/\/app\/artifacts$/);
  await expect(page.getByRole("heading", { level: 1, name: "Drive" })).toBeVisible();
  const main = page.getByRole("main");
  const folder = main.locator(`a[href$="folder=bot-${chiefId}"]`);
  await expect(folder).toBeVisible();
  await captureScreenshot(page, testInfo, "drive-no-sent-files");

  await rpc(page, "artifacts/create", {
    botId: chiefId,
    name: "notes/artifacts-tab.md",
    mimeType: "text/markdown",
    contentBase64: Buffer.from("# Artifacts tab").toString("base64"),
  });
  await page.goto(`/app/${chiefId}`);
  await page
    .getByPlaceholder(/Message/)
    .fill("write path reports/weekly.md and attach it to the thread says # Weekly report");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Preview weekly.md" })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Preview weekly.md" }).click();
  const preview = page.getByRole("dialog");
  await expect(preview.getByRole("button", { name: "Copy weekly.md" })).toBeVisible();
  await captureScreenshot(page, testInfo, "file-preview-copy");
  await preview.getByRole("button", { name: "Copy weekly.md" }).click();
  await expect(preview.getByRole("button", { name: "Copied", exact: true })).toBeVisible();
  await preview.getByRole("button", { name: "Close preview" }).focus();
  await page.keyboard.press("ControlOrMeta+a");
  expect(
    await page.evaluate(() => {
      const body = document.querySelector('[role="dialog"] article');
      const range = window.getSelection()?.getRangeAt(0);
      return !!body && !!range && range.commonAncestorContainer === body;
    }),
  ).toBe(true);
  await preview.getByRole("button", { name: "Close preview" }).click();
  await page.goto("/app/artifacts");
  await folder.click();
  await expect(page.getByRole("complementary", { name: "Details" })).toContainText("weekly.md");
  for (const theme of ["dark", "light"]) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);
    await captureScreenshot(page, testInfo, `drive-folders-${theme}`);
  }
  await folder.dblclick();
  await expect(page).toHaveURL(/\/app\/artifacts\?folder=bot-/);
  // The file the bot wrote is on its computer too, in the folder it chose.
  await main.getByRole("link", { name: "reports" }).dblclick();
  await expect(page).toHaveURL(/folder=bot-[^&]+&path=reports$/);
  await main.getByRole("link", { name: /weekly\.md/ }).click();
  await expect(page.getByRole("button", { name: "Download weekly.md" })).toBeVisible();
  await captureScreenshot(page, testInfo, "drive-computer-folder");
  await main.getByRole("link", { name: /weekly\.md/ }).click();
  await expect(page).toHaveURL(/&file=reports%2Fweekly\.md$/);
  await expect(page.getByRole("heading", { name: "Weekly report" })).toBeVisible();
  await captureScreenshot(page, testInfo, "drive-computer-file");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/&path=reports$/);
  await page.getByRole("link", { name: "Back", exact: true }).click();
  const files = main.getByRole("region", { name: "Sent in chat" });
  await expect(files.getByText("notes/artifacts-tab.md")).toBeVisible();
  await files.getByRole("link", { name: /weekly\.md/ }).click();
  await expect(page.getByRole("button", { name: "Download weekly.md" })).toBeVisible();
  await captureScreenshot(page, testInfo, "drive-files-light");
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await captureScreenshot(page, testInfo, "drive-files-dark");

  await page.getByRole("textbox", { name: "Search files" }).fill("nothing-matches-this");
  await expect(page.getByText("No matching files")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(files.getByText("notes/artifacts-tab.md")).toBeVisible();

  const source = page.getByRole("combobox", { name: "Filter by who made it" });
  await source.click();
  await page.getByRole("option", { name: "Made by bots" }).click();
  await expect(files.getByText("notes/artifacts-tab.md")).toBeHidden();
  await expect(files.getByRole("link", { name: /weekly\.md/ })).toBeVisible();
  await captureScreenshot(page, testInfo, "artifacts-made-by-bots");
  await source.click();
  await page.getByRole("option", { name: "All files" }).click();
  await expect(files.getByText("notes/artifacts-tab.md")).toBeVisible();

  await page.setViewportSize({ width: 360, height: 700 });
  const narrowHeading = page.getByRole("heading", { level: 1 });
  const narrowCardView = page.getByRole("button", { name: "Icon view" });
  await expect(narrowHeading).toBeVisible();
  await expect(narrowCardView).toBeVisible();
  const headingBox = await narrowHeading.boundingBox();
  const cardViewBox = await narrowCardView.boundingBox();
  expect(headingBox?.width).toBeGreaterThan(20);
  expect(headingBox?.x).toBeGreaterThanOrEqual(0);
  expect((headingBox?.x ?? 0) + (headingBox?.width ?? 0)).toBeLessThanOrEqual(360);
  expect(cardViewBox?.x).toBeGreaterThanOrEqual(0);
  expect((cardViewBox?.x ?? 0) + (cardViewBox?.width ?? 0)).toBeLessThanOrEqual(360);
  await captureScreenshot(page, testInfo, "drive-files-narrow");
  await page.setViewportSize({ width: 1280, height: 720 });

  await files.getByRole("link", { name: /notes\/artifacts-tab\.md/ }).dblclick();
  await expect(page).toHaveURL(/\/app\/artifacts\/[^/?]+\?folder=bot-/);
  await expect(page.getByRole("heading", { name: "notes/artifacts-tab.md" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Artifacts tab" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy notes/artifacts-tab.md" })).toBeVisible();
  await page.locator("article[data-file-preview-body]").focus();
  await page.keyboard.press("ControlOrMeta+a");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("Artifacts tab");
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await captureScreenshot(page, testInfo, "artifacts-preview");

  const back = page.getByRole("link", { name: "Back", exact: true });
  await back.click();
  await expect(page).toHaveURL(/\/app\/artifacts\?folder=bot-/);
  await back.click();
  await expect(page).toHaveURL(/\/app\/artifacts$/);
  await page.getByRole("link", { name: "Forward", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/artifacts\?folder=bot-/);
  await page.getByTestId("app-rail").getByRole("link", { name: "Chats" }).click();
  await expect(page).toHaveURL(/\/app\/(?!artifacts(?:\/|$))[^/]+$/);
  await expect(page.getByTestId("transcript")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  const mobileSidebar = page.getByTestId("bots-sidebar");
  await mobileSidebar.getByTestId("user-menu-trigger").click();
  const mobileArtifacts = page.getByRole("button", { name: "Drive", exact: true });
  await expect(mobileArtifacts).toBeVisible();
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  await captureScreenshot(page, testInfo, "account-menu-artifacts-mobile");
});
