import { expect, test } from "@playwright/test";
import { captureScreenshot, completeOnboarding, openBotPanel, signup } from "../helpers/helpers";

test("bot settings open Avatar Studio on the Bot tab", async ({ page }, testInfo) => {
  const stamp = Date.now();
  await signup(page, `avatar-studio-${stamp}@rakazo.test`, "password12", "Avatar Studio");
  await completeOnboarding(page);
  await page.goto("/app");
  await page.waitForURL(/\/app\/[^/]+$/);

  await page.getByTestId("bot-settings-trigger").click();
  const settings = page.getByTestId("bot-settings");
  await expect(settings).toBeVisible();

  await settings.getByTestId("avatar-studio-trigger").click();
  const studio = page.getByTestId("avatar-studio");
  await expect(studio).toBeVisible();
  await expect(studio.getByText("Avatar Studio", { exact: true })).toBeVisible();
  await expect(studio.getByRole("tab", { name: "Bot", exact: true })).toBeVisible();
  await expect(studio.getByRole("tab", { name: "Upload", exact: true })).toBeVisible();
  await expect(studio.getByTestId("avatar-studio-bot-tab")).toBeVisible();

  const pack = studio.getByTestId("bot-style-select");
  await expect(pack).toHaveText("Mudlings");
  const ownShape = studio.locator('button[aria-pressed="true"]').first();
  const own = (await ownShape.getAttribute("aria-label"))!;
  const other = own === "wedge" ? "hex" : "wedge";
  const shape = (name: string) => studio.getByRole("button", { name, exact: true });

  await shape(other).click();
  await expect(shape(other)).toHaveAttribute("aria-pressed", "true");
  await expect(shape(own)).toHaveAttribute("aria-pressed", "false");

  await studio.getByRole("button", { name: "Color #FFAF38" }).click();
  await expect(shape(other)).toHaveAttribute("aria-pressed", "true");

  await studio.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(shape(own)).toHaveAttribute("aria-pressed", "true");

  await captureScreenshot(page, testInfo, "avatar-studio-bot-tab");
  await pack.click();
  await page.getByTestId("avatar-packs").getByRole("button", { name: "Graphic" }).click();
  const sprout = studio.getByRole("button", { name: "Sprout", exact: true });
  const envelope = studio.getByRole("button", { name: "Envelope", exact: true });
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes("/rpc/bots/update") &&
      response.ok() &&
      !!response.request().postData()?.includes("::wear_mail.sprout."),
  );
  await sprout.click();
  await envelope.click();
  await saved;
  await captureScreenshot(page, testInfo, "avatar-studio-graphic");
  await studio.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("bot-profile-header").locator("img").first()).toBeVisible();
  await page.reload();
  await openBotPanel(page);
  await page.getByTestId("bot-settings").getByTestId("avatar-studio-trigger").click();
  await expect(sprout).toHaveAttribute("aria-pressed", "true");
  await expect(envelope).toHaveAttribute("aria-pressed", "true");
});
