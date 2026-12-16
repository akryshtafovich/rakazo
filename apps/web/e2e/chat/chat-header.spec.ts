import { expect, test } from "@playwright/test";
import {
  activeBotId,
  captureScreenshot,
  completeOnboarding,
  rpc,
  signup,
} from "../helpers/helpers";

test("the chat header is a bar with the bot's state in words", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signup(page, `chat-header-${Date.now()}@rakazo.test`, "password12", "Sample");
  await completeOnboarding(page);
  await rpc(page, "onboarding/dismissFocus", { botId: activeBotId(page) });

  const composer = page.getByRole("combobox", { name: /Message/ });
  const transcript = page.getByTestId("transcript");
  for (let item = 1; item <= 8; item++) {
    const text = `Question ${item}: what is the status of launch item ${item}? The draft is reviewed and the checklist is complete.`;
    await composer.fill(text);
    // The bubble shows before the send returns, and Enter does nothing until it has.
    const sent = page.waitForResponse("**/rpc/threads/send");
    await composer.press("Enter");
    expect((await sent).ok()).toBe(true);
    await expect(transcript.getByText(text, { exact: true })).toBeVisible();
  }

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 720 });
    await transcript.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    const header = await page.getByTestId("chat-header").boundingBox();
    const scroller = await transcript.boundingBox();
    if (!header || !scroller) throw new Error("missing chat layout");
    // Messages stop at the bar instead of passing under it.
    expect(scroller.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => document.documentElement.setAttribute("data-theme", value),
        theme,
      );
      await captureScreenshot(page, testInfo, `chat-header-${width}-${theme}`);
    }
  }
  await expect(page.getByTestId("chat-state")).toHaveText("Ready", { timeout: 30_000 });
});
