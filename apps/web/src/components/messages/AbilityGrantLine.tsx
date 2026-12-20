import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { AbilityLevel, AskAbility } from "@rakazo/contracts";
import { Button } from "@rakazo/ui-web";
import { Check } from "lucide-react";
import { useSave } from "../../lib/query/query";

/** An action label as it reads inside a sentence: "Send email" becomes "send email". */
export function abilityActionWords(label: string): string {
  return label.charAt(0).toLowerCase() + label.slice(1);
}

/** The button that allows this action for the bot from now on: "Always let Juno send email". */
export function alwaysLetLabel(botName: string, ability: AskAbility): string {
  const action = abilityActionWords(ability.label);
  return t`Always let ${botName} ${action}`;
}

/**
 * The folded line after "Always let": the bot may now do this without asking, with Undo, which
 * puts the action back where it was, and Change, which opens what the bot can do.
 */
export function AbilityGrantLine({
  botName,
  ability,
  previousLevel,
  onChange,
}: {
  botName: string;
  ability: AskAbility;
  /** The level before "Always", known only in the session that pressed it. */
  previousLevel?: AbilityLevel;
  onChange?: () => void;
}) {
  const { t } = useLingui();
  const undo = useSave({
    save: (level: AbilityLevel, rpc) =>
      rpc.bots.setAbility({ botId: ability.botId, actionId: ability.actionId, level }),
    failed: t`Could not undo`,
  });
  const action = abilityActionWords(ability.label);
  const undone = !undo.pending && !undo.error && undo.input !== undefined;
  return (
    <div
      data-testid="ability-grant-line"
      className="flex min-h-7 max-w-lg flex-wrap items-center gap-x-2 gap-y-0.5 py-0.5 text-body-sm text-muted-foreground"
    >
      <Check aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 break-words">{t`${botName} can now ${action} without asking`}</span>
      <Button
        variant="link"
        size="xs"
        className="h-auto px-0 text-body-sm"
        disabled={undo.pending || undone}
        onClick={() => undo.run(previousLevel ?? "ask")}
      >
        {undone ? <Trans>Restored</Trans> : <Trans>Undo</Trans>}
      </Button>
      {onChange ? (
        <Button variant="link" size="xs" className="h-auto px-0 text-body-sm" onClick={onChange}>
          <Trans>Change</Trans>
        </Button>
      ) : null}
    </div>
  );
}
