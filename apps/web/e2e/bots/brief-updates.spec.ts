import { expect, test } from "@playwright/test";
import {
  captureScreenshot,
  completeOnboarding,
  openBotThing,
  openUserSettings,
  signup,
} from "../helpers/helpers";

test("the short texts lab adds a per-bot choice that saves", async ({ page }, testInfo) => {
  await signup(page, `brief-updates-${Date.now()}@rakazo.test`, "password12", "Tester");
  await completeOnboarding(page);
  await openBotThing(page, "replies");
  const briefUpdates = page.getByRole("group", { name: "Replies", exact: true });
  await expect(briefUpdates).toHaveCount(0);

  const settings = await openUserSettings(page, "labs");
  await settings.getByTestId("lab-brief_updates-toggle").click();
  await expect(settings.getByTestId("lab-brief_updates-toggle")).toBeChecked();
  await expect(settings.getByTestId("lab-brief_updates-toggle")).toBeEnabled();
  await settings.getByRole("button", { name: "Close user settings" }).click();
  await expect(settings).toBeHidden();

  await openBotThing(page, "replies");
  const saved = page.waitForResponse(
    (response) => response.url().includes("/rpc/bots/update") && response.ok(),
  );
  await briefUpdates.getByText("Short texts", { exact: true }).click();
  await expect(briefUpdates.getByRole("radio", { name: "Short texts" })).toBeChecked();
  await saved;
  await captureScreenshot(page, testInfo, "bot-settings-brief-updates");
  await page.reload();
  await openBotThing(page, "replies");
  await expect(briefUpdates.getByRole("radio", { name: "Short texts" })).toBeChecked();
});
