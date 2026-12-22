import { expect, test } from "@playwright/test";
import { captureScreenshot, completeOnboarding, signup } from "../helpers/helpers";

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
});

/** Chat apps are off in E2E, so the messaging answers are fixtures. */
test("an owner picks who their bot listens to in a joined group", async ({ page }, testInfo) => {
  const fixture = (json: unknown) => ({
    contentType: "application/json",
    body: JSON.stringify({ json }),
  });
  const people = [
    { id: "cmperson00000000000000001", name: "Dana", handle: "dana_example", listening: false },
    {
      id: "cmperson00000000000000002",
      name: "Alexandria Placeholder-Longname of the Example Family",
      handle: "alexandria_placeholder_example",
      listening: true,
    },
    { id: "cmperson00000000000000003", name: "Sam", handle: null, listening: false },
  ];
  const group = {
    id: "cmgroup000000000000000001",
    channelId: "cmchannel0000000000000001",
    identityId: "mi-1",
    provider: "telegram",
    name: "Example family",
    status: "approved",
    memberCount: 4,
    people: [] as typeof people,
  };
  await page.route("**/rpc/messaging/status", (route) =>
    route.fulfill(
      fixture({
        enabled: true,
        providers: ["telegram"],
        openSignup: false,
        identities: [
          {
            id: "mi-1",
            provider: "telegram",
            address: "424242",
            botId: "bot-1",
            botName: "Chief",
          },
        ],
      }),
    ),
  );
  await page.route("**/rpc/messaging/channels/list", (route) => route.fulfill(fixture([group])));
  await page.route("**/rpc/messaging/connections/list", (route) => route.fulfill(fixture([])));
  let refuse = false;
  await page.route("**/rpc/messaging/channels/setListening", (route) => {
    if (refuse) return route.fulfill({ status: 500, ...fixture({ message: "Unavailable" }) });
    const { personId, listening } = (
      route.request().postDataJSON() as { json: { personId: string; listening: boolean } }
    ).json;
    group.people = group.people.map((person) =>
      person.id === personId ? { ...person, listening } : person,
    );
    return route.fulfill(fixture(group));
  });

  const stamp = Date.now();
  const name = `Group owner ${stamp}`;
  await signup(page, `group-listeners-${stamp}@rakazo.test`, "password12", name);
  await completeOnboarding(page);
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByTestId("settings-nav-messaging").click();
  const listeners = page.getByRole("group", { name: "Others Chief listens to" });

  const capture = async (state: string) => {
    for (const [size, viewport] of [
      ["desktop", { width: 1280, height: 800 }],
      ["390", { width: 390, height: 844 }],
    ] as const) {
      await page.setViewportSize(viewport);
      for (const theme of ["dark", "light"] as const) {
        await page.emulateMedia({ colorScheme: theme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await listeners.scrollIntoViewIfNeeded();
        await captureScreenshot(page, testInfo, `group-listeners-${state}-${size}-${theme}`);
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  };

  await expect(listeners.getByText("No messages from anyone else yet")).toBeVisible();
  await capture("empty");

  group.people = people;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(listeners.getByRole("switch")).toHaveCount(3);
  await capture("people");

  const dana = listeners.getByRole("switch", { name: "Dana @dana_example" });
  const sam = listeners.getByRole("switch", { name: "Sam" });
  await dana.click();
  await sam.click();
  await expect(dana).toBeChecked();
  await expect(sam).toBeChecked();
  await expect
    .poll(() => group.people.map((person) => person.listening))
    .toEqual([true, true, true]);

  refuse = true;
  await dana.click();
  await expect(page.getByText("Couldn't update messaging settings")).toBeVisible();
  await expect(dana).toBeChecked();
  await captureScreenshot(page, testInfo, "group-listeners-failed");
});
