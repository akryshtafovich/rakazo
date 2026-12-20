import type { AbilityLevel } from "@rakazo/contracts";
import { isBuiltinToolName } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import type { ActionApprovalRule } from "../../runs/action-approval.js";
import { resolveActionApprovalDetail } from "../../runs/action-approval.js";
import { ABILITY_CATALOG, abilityLevel, loosensAbility } from "./ability-catalog.js";
import { abilityApprovalRules } from "./ability-rules.js";

const actions = ABILITY_CATALOG.flatMap((app) => app.actions);

function decide(
  tool: string,
  account: ActionApprovalRule[],
  chosen: Record<string, AbilityLevel>,
  allowChosen = true,
) {
  const levels = new Map(Object.entries(chosen));
  const rules = abilityApprovalRules(levels, {
    allowChosen: new Set(allowChosen ? levels.keys() : []),
  });
  return resolveActionApprovalDetail({ toolName: tool, rules: [...account, ...rules] }).decision;
}

const accountRule = (effect: ActionApprovalRule["effect"], matchValue: string) => ({
  effect,
  matchKind: "tool" as const,
  matchValue,
});

describe("ability catalog", () => {
  it("puts each tool in one action, keeps built-ins apart and never defaults to Off", () => {
    const tools = actions.flatMap((action) => action.tools.map((tool) => tool.toLowerCase()));
    expect(new Set(tools).size).toBe(tools.length);
    for (const action of actions) {
      expect(action.defaultLevel).not.toBe("off");
      const builtins = action.tools.filter(isBuiltinToolName).length;
      expect([0, action.tools.length]).toContain(builtins);
      if (action.effect === "reads") expect(action.defaultLevel).toBe("allow");
    }
    const level = (id: string) => actions.find((action) => action.id === id)?.defaultLevel;
    expect(level("gmail.drafts")).toBe("allow");
    for (const id of ["gmail.send", "gmail.delete", "web.buy", "user-computer.commands"])
      expect(level(id)).toBe("ask");
  });

  it("reads a built-in action as Off once any of its tools is disabled", () => {
    const read = actions.find((action) => action.id === "web.read")!;
    expect(abilityLevel(read, undefined, new Set(read.tools)).level).toBe("off");
    // The owner turned off only web_fetch: Ask would be looser, so the bot cannot bring it back.
    expect(abilityLevel(read, "allow", new Set(["web_fetch"])).level).toBe("off");
    expect(abilityLevel(read, undefined, new Set(["shell"])).level).toBe("allow");
  });

  it("counts Off to Ask and anything toward Allow as loosening", () => {
    expect(loosensAbility("off", "ask")).toBe(true);
    expect(loosensAbility("ask", "allow")).toBe(true);
    expect(loosensAbility("allow", "ask")).toBe(false);
    expect(loosensAbility("ask", "off")).toBe(false);
  });
});

describe("ability precedence at the gate", () => {
  it("refuses an action that is Off for the bot, even if the account allows it", () => {
    expect(
      decide("GMAIL_SEND_EMAIL", [accountRule("always_allow", "gmail_send_email")], {
        "gmail.send": "off",
      }),
    ).toBe("deny");
  });

  it("never lets a bot Allow loosen an account or Space Deny", () => {
    expect(
      decide("GMAIL_SEND_EMAIL", [accountRule("deny", "GMAIL_SEND_EMAIL")], {
        "gmail.send": "allow",
      }),
    ).toBe("deny");
    expect(
      decide(
        "GMAIL_SEND_EMAIL",
        [{ effect: "deny", matchKind: "connector", matchValue: "gmail" }],
        { "gmail.send": "allow" },
      ),
    ).toBe("deny");
  });

  it("asks when the bot says Ask though the account always allows", () => {
    expect(
      decide("GMAIL_SEND_EMAIL", [accountRule("always_allow", "GMAIL_SEND_EMAIL")], {
        "gmail.send": "ask",
      }),
    ).toBe("ask");
  });

  it("allows when the bot says Allow though the account asks, only for an editor's run", () => {
    const asks = [accountRule("require_approval", "GMAIL_SEND_EMAIL")];
    expect(decide("GMAIL_SEND_EMAIL", asks, { "gmail.send": "allow" })).toBe("allow");
    expect(decide("GMAIL_SEND_EMAIL", asks, { "gmail.send": "allow" }, false)).toBe("ask");
  });

  it("keeps a default Allow below every account rule", () => {
    expect(
      resolveActionApprovalDetail({
        toolName: "GMAIL_CREATE_EMAIL_DRAFT",
        rules: abilityApprovalRules(new Map(), { allowChosen: new Set() }),
      }).source,
    ).toBe("always_allow");
    expect(
      decide(
        "GMAIL_CREATE_EMAIL_DRAFT",
        [{ effect: "require_approval", matchKind: "connector", matchValue: "gmail" }],
        {},
      ),
    ).toBe("ask");
  });

  it("allows only new drafts by default; changing or deleting a draft keeps its old approval", () => {
    const rules = abilityApprovalRules(new Map(), { allowChosen: new Set() });
    for (const tool of ["GMAIL_UPDATE_DRAFT", "GMAIL_DELETE_DRAFT"])
      expect(resolveActionApprovalDetail({ toolName: tool, rules }).source).toBe("default");
  });

  it("adds nothing for a default Ask, so today's rules decide", () => {
    expect(
      resolveActionApprovalDetail({
        toolName: "GMAIL_SEND_EMAIL",
        rules: abilityApprovalRules(new Map(), { allowChosen: new Set() }),
      }).source,
    ).toBe("default");
  });
});
