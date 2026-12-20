import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { captureScreenshot } from "../helpers/helpers";

const fixture = "/e2e/fixtures/tool-activity.html";
const REPLY_TEXT = "Tuesday at 2 pm is free.";
const NOTE_TEXT = "Anna is free all Tuesday afternoon.";

const viewports = [
  { name: "desktop-1440x900", width: 1440, height: 900 },
  { name: "mobile-390x844", width: 390, height: 844 },
];

async function openThread(page: Page, phase: "live" | "done") {
  await page.goto(`${fixture}?view=thread&phase=${phase}`);
  await expect(page.getByTestId("message-user-bubble")).toBeVisible();
}

test("a run's work is one folded line that opens into its steps", async ({ page }, testInfo) => {
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);

    await openThread(page, "live");
    const live = page.getByTestId("tool-activity");
    const liveTrigger = live.locator("button[aria-expanded]");
    await expect(liveTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(live.getByTestId("tool-activity-line-text")).toContainText(/\d:\d\d/);
    await expect(page.getByTestId("message-bot-bubble")).toHaveCount(0);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", viewport.width);
    await captureScreenshot(page, testInfo, `live-${viewport.name}`);

    await openThread(page, "done");
    await expect(page.getByTestId("message-bot-bubble")).toContainText(REPLY_TEXT);
    const done = page.getByTestId("tool-activity");
    const doneTrigger = done.locator("button[aria-expanded]");
    await expect(doneTrigger).toHaveAttribute("aria-expanded", "false");
    await captureScreenshot(page, testInfo, `done-collapsed-${viewport.name}`);

    await doneTrigger.click();
    await expect(doneTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("tool-rows")).toContainText("Check conflicts");
    await expect(page.getByTestId("tool-step-note")).toHaveText(NOTE_TEXT);
    await expect(page.getByTestId("tool-duration")).toContainText("Took");
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", viewport.width);
    await captureScreenshot(page, testInfo, `done-expanded-${viewport.name}`);
  }
});
