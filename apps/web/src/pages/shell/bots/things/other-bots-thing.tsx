import { useLingui } from "@lingui/react/macro";
import { BOT_DESCRIPTION_MAX_LENGTH } from "@rakazo/contracts";
import { FieldLabel, Textarea, ThingRow } from "@rakazo/ui-web";
import { SwitchRow } from "../bot-settings-sections";
import type { BotDraft } from "../use-bot-draft";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { OtherBotsPicture } from "./thing-pictures";

/** How the bot works with other bots, and what they read about it. */
export function OtherBotsThing({
  id,
  row,
  now,
  set,
  canEdit,
}: {
  id: string;
  row: ThingState;
  now: BotDraft["now"];
  set: BotDraft["set"];
  canEdit: boolean;
}) {
  const { t } = useLingui();
  return (
    <ThingRow
      {...row}
      picture={<OtherBotsPicture reachable={now.crossSpaceCommunication || now.fleetManagement} />}
      name={t`Other bots`}
      summary={factLine([
        now.crossSpaceCommunication ? t`talks across Spaces` : t`stays in this Space`,
        now.fleetManagement && t`manages your bots`,
      ])}
    >
      <SwitchRow
        id={`${id}-cross-space`}
        label={t`Talk to bots in other Spaces`}
        checked={now.crossSpaceCommunication}
        disabled={!canEdit}
        onChange={set.crossSpaceCommunication}
      />
      <SwitchRow
        id={`${id}-fleet-management`}
        label={t`Manage other bots`}
        checked={now.fleetManagement}
        disabled={!canEdit}
        onChange={set.fleetManagement}
      />
      <FieldLabel
        htmlFor={`${id}-description`}
        className="px-1 pt-2 pb-2 text-body font-normal text-foreground"
      >
        {t`How other bots see it`}
      </FieldLabel>
      <Textarea
        id={`${id}-description`}
        value={now.description}
        maxLength={BOT_DESCRIPTION_MAX_LENGTH}
        disabled={!canEdit}
        onChange={(event) => set.description(event.target.value)}
        onBlur={set.saveDescription}
        placeholder={t`What this bot is for`}
        rows={2}
        className="min-h-16 max-h-96 resize-none field-sizing-content"
      />
    </ThingRow>
  );
}
