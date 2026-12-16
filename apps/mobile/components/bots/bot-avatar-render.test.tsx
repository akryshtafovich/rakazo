// @vitest-environment jsdom

import { AVATAR_POKE_SECONDS, AVATAR_POKES, clayBody, clayFur, clayRamp } from "@rakazo/core";
import type { ColorTokens } from "@rakazo/ui-tokens";
import { tokensForAppearance } from "@rakazo/ui-tokens";
import { clay } from "@rakazo/ui-tokens/clay";
import type { ReactNode } from "react";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nativeMotion } from "../../lib/bots/avatar-animation.test-support";
import { AvatarScreenFocus, AWAKE_MS } from "../../lib/bots/avatar-life";
import { mobileLogoAvatarActivity } from "../../lib/bots/logo-avatar-activity";
import type { BotAvatarProps } from "./bot-avatar";
import { BotAvatar } from "./bot-avatar";

const mobileTokens = vi.hoisted(() => ({ current: undefined as ColorTokens | undefined }));
vi.mock("react-native", () => ({
  View: ({
    children,
    accessibilityLabel,
    style,
  }: {
    children?: ReactNode;
    accessibilityLabel?: string;
    style?: { borderColor?: string; backgroundColor?: string };
  }) =>
    createElement(
      "div",
      {
        "aria-label": accessibilityLabel,
        "data-border": style?.borderColor,
        "data-background": style?.backgroundColor,
      },
      children,
    ),
  AppState: { currentState: "active", addEventListener: () => ({ remove: () => undefined }) },
  Pressable: ({
    children,
    onPress,
    accessible,
  }: {
    children?: ReactNode;
    onPress?: () => void;
    accessible?: boolean;
  }) =>
    createElement(
      "button",
      { type: "button", onClick: onPress, "data-accessible": String(accessible) },
      children,
    ),
  Image: ({ source }: { source: { uri: string } }) => createElement("img", { src: source.uri }),
}));

vi.mock("../native/native-symbol", () => ({
  NativeSymbol: ({ color }: { color: string }) => createElement("i", { "data-color": color }),
}));
vi.mock("../../lib/native/native", () => ({
  useMobileTokens: () =>
    mobileTokens.current ?? {
      background: "#FFF",
      foreground: "#141414",
      sidebar: "#F1F1F1",
      border: "#CCCCCC",
      workingDot: "#3FA266",
      secondary: "#7676801F",
    },
}));

describe("BotAvatar", () => {
  let root: Root | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
    vi.unstubAllGlobals();
    nativeMotion.reduced = true;
    nativeMotion.timings.length = 0;
    mobileLogoAvatarActivity.clear();
    mobileTokens.current = undefined;
  });

  function render(
    color: string,
    avatarSet?: BotAvatarProps["avatarSet"],
    props: Partial<BotAvatarProps> = {},
    focused = true,
  ) {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    const avatar = (
      <BotAvatar color={color} avatarSet={avatarSet} identity="bot-1" size={42} {...props} />
    );
    act(() =>
      root?.render(
        focused ? (
          avatar
        ) : (
          <AvatarScreenFocus navigation={{ isFocused: () => false, addListener: () => () => {} }}>
            {avatar}
          </AvatarScreenFocus>
        ),
      ),
    );
    return container;
  }

  it("hides the working indicator while an illustrated bot is composing", () => {
    const view = render("#3EC5A8", "graphic", { status: "running", composing: true });
    expect(view.querySelector('[aria-label="Working"]')).toBeNull();
  });

  it("distinguishes an active illustrated bot from its typing dots", () => {
    const props = {
      status: "running",
      motion: "running" as const,
      avatarSet: "matte" as const,
      color: "#3EC5A8",
    };
    const view = render(props.color, props.avatarSet, props);
    expect(view.querySelector('[aria-label="Working"]')).not.toBeNull();
    act(() => root?.render(<BotAvatar {...props} composing />));
    expect(view.querySelector("svg")).toBeNull();
    expect(view.querySelector('[aria-label="Working"]')).toBeNull();
    expect(view.firstElementChild?.childElementCount).toBe(3);
  });

  const bodies = (view: HTMLElement) =>
    Array.from(view.querySelectorAll("path"), (path) => path.dataset.d);
  const ramp = (view: HTMLElement) =>
    Array.from(view.querySelectorAll("stop"), (stop) => stop.dataset.stopColor);
  const paper = (view: HTMLElement) =>
    view.querySelector(`[data-background="${clay.paper}"]`) !== null;

  it("plays a tap once and again, on the one long avatar clock", () => {
    nativeMotion.reduced = false;
    const view = render("#3EC5A8", undefined, {
      pokeable: true,
      motion: "running",
      status: "running",
    });
    const button = view.querySelector("button")!;
    expect(button.dataset.accessible).toBe("false");
    const pokes = () => nativeMotion.timings.filter((ms) => ms > AWAKE_MS && ms < 2000);
    const clocks = () => nativeMotion.timings.filter((ms) => ms >= 2000).length;
    const started = clocks();
    act(() => button.click());
    act(() => button.click());
    expect(pokes()).toEqual(
      AVATAR_POKES.slice(0, 2).map((poke) => AVATAR_POKE_SECONDS[poke] * 1000),
    );
    expect(clocks()).toBe(started);
  });

  it.each(["reduced", "offscreen", "static"])("keeps tap motion still when %s", (condition) => {
    nativeMotion.reduced = condition === "reduced";
    const view = render(
      "#3EC5A8",
      undefined,
      { pokeable: true, status: "running", motion: condition === "static" ? "static" : "running" },
      condition !== "offscreen",
    );
    const before = nativeMotion.timings.length;
    act(() => view.querySelector("button")!.click());
    expect(nativeMotion.timings).toHaveLength(before);
  });

  it.each([
    ["a plain colour", "#3EC5A8", undefined],
    ["a picked shape", "#8B5CF6::shape_3", undefined],
    ["a bot without a saved colour", "", undefined],
    ["the stored Rakazo set", "#3EC5A8", "rakazo"],
  ] as const)("draws %s in its own clay, the same as everywhere else", (_, color, avatarSet) => {
    const view = render(color, avatarSet);
    const { light, main, deep } = clayRamp(color, "bot-1");
    expect(bodies(view)).toEqual([clayBody(color, "bot-1")]);
    expect(ramp(view)).toEqual([light, main, deep]);
  });

  it.each([undefined, "rakazo"] as const)("keeps a picture when the stored set is %s", (set) => {
    const view = render("data:image/png;base64,abc", set);
    expect(view.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,abc");
    expect(bodies(view)).toEqual([]);
  });

  it.each([
    [
      "fuzz",
      clayFur(clayBody("#3EC5A8", "bot-1"), clayRamp("#3EC5A8", "bot-1"), "coarse").strokes.length,
    ],
    ["gummy", 4],
  ] as const)("draws the %s set in its own material, over the bot's own shape", (set, strokes) => {
    const view = render("#3EC5A8", set);
    expect(bodies(view)).toContain(clayBody("#3EC5A8", "bot-1"));
    expect(view.querySelectorAll("path:not([data-fill])")).toHaveLength(strokes);
    expect(view.querySelectorAll("circle")).toHaveLength(2);
  });

  it("holds a paper only while the bot waits for you", () => {
    const waiting = { status: "waiting_input" };
    expect(paper(render("#3EC5A8", undefined, waiting))).toBe(true);
    act(() => root?.render(<BotAvatar color="#3EC5A8" identity="bot-1" size={42} />));
    expect(paper(container!)).toBe(false);
  });

  it("gives the corner to the bell when a waiting bot is silenced", () => {
    const view = render("#3EC5A8", undefined, { status: "waiting_input", muted: true });
    expect(paper(view)).toBe(false);
    expect(view.querySelector('[aria-label="Notifications silenced"]')).not.toBeNull();
  });

  it.each([
    ["light", "data:image/png;base64,abc"],
    ["dark", "data:image/png;base64,abc"],
    ["light", "#3EC5A8"],
    ["dark", "#3EC5A8"],
  ] as const)("draws the muted badge with the %s theme tokens for %s", (appearance, color) => {
    const tokens = tokensForAppearance(appearance);
    mobileTokens.current = tokens;
    const badge = render(color, undefined, { muted: true }).querySelector<HTMLElement>(
      '[aria-label="Notifications silenced"]',
    );
    // An opaque backing keeps the picture from showing through the translucent fill.
    expect(badge?.dataset).toMatchObject({
      border: tokens.background,
      background: tokens.background,
    });
    expect(badge?.querySelector<HTMLElement>("div")?.dataset.background).toBe(tokens.secondary);
    expect(badge?.querySelector("i")?.dataset.color).toBe(tokens.foreground);
  });
});
