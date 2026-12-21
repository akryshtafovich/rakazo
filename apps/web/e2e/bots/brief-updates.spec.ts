import { expect, test } from "@playwright/test";
import {
  captureScreenshot,
  chooseOption,
  completeOnboarding,
  openBotSettings,
  openUserSettings,
  signup,
} from "../helpers/helpers";

test("the short texts lab adds a per-bot choice that saves", async ({ page }, testInfo) => {
  await signup(page, `brief-updates-${Date.now()}@rakazo.test`, "password12", "Tester");
  await completeOnboarding(page);
  await openBotSettings(page);
  const briefUpdates = page.getByRole("combobox", { name: "Replies", exact: true });
  await expect(briefUpdates).toHaveCount(0);

  const settings = await openUserSettings(page, "labs");
  await settings.getByTestId("lab-brief_updates-toggle").click();
  await expect(settings.getByTestId("lab-brief_updates-toggle")).toBeChecked();
  await expect(settings.getByTestId("lab-brief_updates-toggle")).toBeEnabled();
  await settings.getByRole("button", { name: "Close user settings" }).click();
  await expect(settings).toBeHidden();

  await openBotSettings(page);
  const saved = page.waitForResponse(
    (response) => response.url().includes("/rpc/bots/update") && response.ok(),
  );
  await chooseOption(briefUpdates, "Short texts");
  await expect(briefUpdates).toHaveText("Short texts");
  await saved;
  await captureScreenshot(page, testInfo, "bot-settings-brief-updates");
  await page.reload();
  await openBotSettings(page);
  await expect(briefUpdates).toHaveText("Short texts");
});
