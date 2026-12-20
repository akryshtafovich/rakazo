import type { AbilityLevel } from "@rakazo/contracts";
import type { ActionApprovalRule } from "../../runs/action-approval.js";
import { ABILITY_CATALOG } from "./ability-catalog.js";

const EFFECTS = { off: "deny", ask: "require_approval", allow: "always_allow" } as const;

/**
 * A bot's chosen levels as approval rules for the action gate. A chosen level is more specific than
 * any account or Space rule, so it decides between asking and allowing, while a Deny from anywhere
 * still wins. A chosen Allow joins only for the actions in `allowChosen`, those whose Allow the
 * run's user set, so one member's Allow never loosens what another is asked. The app tools an
 * action allows by default (new drafts) join as the least specific rule. Other defaults add
 * nothing, so today's rules and approval mode decide.
 */
export function abilityApprovalRules(
  chosen: ReadonlyMap<string, AbilityLevel>,
  options: { allowChosen: ReadonlySet<string> },
): ActionApprovalRule[] {
  const rules: ActionApprovalRule[] = [];
  for (const app of ABILITY_CATALOG) {
    for (const action of app.actions) {
      const level = chosen.get(action.id);
      const add = (
        matchKind: "ability" | "ability_default",
        effect: ActionApprovalRule["effect"],
        tools = action.tools,
      ) =>
        rules.push(
          ...tools.map((tool) => ({
            effect,
            matchKind,
            matchValue: tool,
            ability: action.label,
          })),
        );
      if (level === "off" || level === "ask") add("ability", EFFECTS[level]);
      else if (level === "allow") {
        if (options.allowChosen.has(action.id)) add("ability", "always_allow");
      } else if (action.allowsByDefault)
        add("ability_default", "always_allow", action.allowsByDefault);
    }
  }
  return rules;
}
