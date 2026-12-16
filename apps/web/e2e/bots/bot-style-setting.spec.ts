import { expect, test } from "@playwright/test";
import { avatarSetRequest } from "@rakazo/i18n/avatar-set-request";
import {
  captureScreenshot,
  completeOnboarding,
  openUserSettings,
  rpc,
  signup,
} from "../helpers/helpers";

test("bot style stays available when bootstrap omits the saved preference", async ({
  page,
}, testInfo) => {
  await page.route("**/rpc/botAvatars/generation*", (route) =>
    route.fulfill({ json: { json: { available: true } } }),
  );
  await page.route("**/rpc/bootstrap", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    delete body.json.me.botAvatarSet;
    await route.fulfill({ response, json: body });
  });
  await signup(page, `bot-style-${Date.now()}@rakazo.test`, "password12", "Tester");
  await completeOnboarding(page);
  const settings = await openUserSettings(page);
  const picker = settings.getByTestId("bot-style-select");
  await picker.click();
  const packs = page.getByTestId("avatar-packs");
  const clay = packs.getByRole("button", { name: "Mudlings", exact: true });
  const graphic = packs.getByRole("button", { name: "Graphic", exact: true });
  await expect(clay).toBeVisible();
  await expect(clay).toHaveAttribute("aria-pressed", "false");
  await graphic.click();
  await expect(picker).toHaveText("Graphic");
  await picker.click();
  await clay.click();
  await expect(picker).toHaveText("Mudlings");
  await picker.click();
  await expect(clay).toHaveAttribute("aria-pressed", "true");
  const custom = packs.getByRole("button", { name: "Custom", exact: true });
  await expect(custom).toBeVisible();
  await captureScreenshot(page, testInfo, "bot-style-custom");
  await page.unroute("**/rpc/bootstrap");
  await page.reload();
  await openUserSettings(page);
  await picker.click();
  await expect(clay).toHaveAttribute("aria-pressed", "true");
  // This fixture has no image provider. Use a real empty chat for the simulated capability.
  const designer = await rpc(page, "bots/create", {
    name: "Avatar designer",
    notifyOnFinish: true,
  });
  await page.route("**/rpc/botAvatars/createDesigner", (route) =>
    route.fulfill({ json: { json: designer } }),
  );
  await custom.click();
  await expect(page.getByTestId("composer-bar")).toContainText(avatarSetRequest.message);
});
