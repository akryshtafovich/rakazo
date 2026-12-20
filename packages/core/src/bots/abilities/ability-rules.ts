import type { AbilityLevel } from "@rakazo/contracts";
import type { ActionApprovalRule } from "../../runs/action-approval.js";
import { ABILITY_CATALOG, isBuiltinAbility } from "./ability-catalog.js";

const EFFECTS = { off: "deny", ask: "require_approval", allow: "always_allow" } as const;

/**
 * A bot's chosen levels as approval rules for the action gate. A chosen level is more specific than
 * any account or Space rule, so it decides between asking and allowing, while a Deny from anywhere
 * still wins. A chosen Allow joins only when `allowChosen`: the run's user may edit the bot, so it
 * never loosens what another member is asked about their own accounts. An app action that changes
 * something and defaults to Allow (drafts) joins as the least specific rule. Other defaults add
 * nothing, so today's rules and approval mode decide.
 */
export function abilityApprovalRules(
  chosen: ReadonlyMap<string, AbilityLevel>,
  options: { allowChosen: boolean },
): ActionApprovalRule[] {
  const rules: ActionApprovalRule[] = [];
  for (const app of ABILITY_CATALOG) {
    for (const action of app.actions) {
      const level = chosen.get(action.id);
      const add = (
        matchKind: "ability" | "ability_default",
        effect: ActionApprovalRule["effect"],
      ) =>
        rules.push(
          ...action.tools.map((tool) => ({
            effect,
            matchKind,
            matchValue: tool,
            ability: action.label,
          })),
        );
      if (level === "off" || level === "ask") add("ability", EFFECTS[level]);
      else if (level === "allow") {
        if (options.allowChosen) add("ability", "always_allow");
      } else if (
        action.defaultLevel === "allow" &&
        action.effect === "changes" &&
        !isBuiltinAbility(action)
      )
        add("ability_default", "always_allow");
    }
  }
  return rules;
}
