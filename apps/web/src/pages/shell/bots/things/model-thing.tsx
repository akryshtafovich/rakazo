import { useLingui } from "@lingui/react/macro";
import type { ThinkingLevel } from "@rakazo/contracts";
import { thinkingLevelLabel } from "@rakazo/i18n/thinking-level";
import { OptionSelect, ThingRow } from "@rakazo/ui-web";
import { ChatModelPicker } from "../../chat/chat-model-picker";
import { ControlRow, VALUE_SELECT } from "../bot-settings-sections";
import type { BotDraft } from "../use-bot-draft";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { ModelPicture } from "./thing-pictures";

/** The model the bot thinks with and how long it thinks. */
export function ModelThing({
  id,
  row,
  model,
  canEdit,
  onConnectProvider,
}: {
  id: string;
  row: ThingState;
  model: BotDraft["model"];
  canEdit: boolean;
  onConnectProvider?: (provider: string) => void;
}) {
  const { t, i18n } = useLingui();
  const locked = model.locked !== undefined;
  const levels = locked ? [] : model.thinkingLevels;
  const chosen = model.choices.find((choice) => choice.key === model.value);
  const named = model.locked ?? chosen?.title ?? chosen?.label;
  const level = thinkingLevelLabel(model.thinkingLevel).toLocaleLowerCase(i18n.locale || "en");
  return (
    <ThingRow
      {...row}
      picture={<ModelPicture level={levels.indexOf(model.thinkingLevel)} levels={levels.length} />}
      name={t`Model`}
      summary={
        named
          ? factLine([
              named,
              locked && t`set for the Space`,
              levels.length > 0 && t`thinking: ${level}`,
            ])
          : model.ready
            ? t`Not chosen`
            : null
      }
    >
      <div className="px-1">
        <ChatModelPicker
          id={`${id}-model`}
          choices={model.choices}
          connectProviders={model.connectProviders}
          onConnectProvider={onConnectProvider}
          value={model.value}
          onChange={model.pick}
          disabled={locked || !canEdit}
          selectedLabel={model.locked}
        />
      </div>
      {levels.length ? (
        <ControlRow id={`${id}-thinking`} label={t`Thinking`}>
          <OptionSelect<ThinkingLevel>
            id={`${id}-thinking`}
            className={VALUE_SELECT}
            value={model.thinkingLevel}
            disabled={!canEdit}
            onValueChange={model.pickThinkingLevel}
            options={levels.map((value) => ({ value, label: thinkingLevelLabel(value) }))}
          />
        </ControlRow>
      ) : null}
    </ThingRow>
  );
}
