import { useLingui } from "@lingui/react/macro";
import type { ReplyMode } from "@rakazo/contracts";
import { OptionSelect, ThingRow } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSpaceQueries } from "../../../../lib/query/query";
import { useLab } from "../../../../lib/use-lab";
import { BotChoice } from "../bot-choice";
import { ControlRow, SwitchRow, VALUE_SELECT } from "../bot-settings-sections";
import { MeetingSpeechSettings } from "../meeting-speech-settings";
import type { BotDraft } from "../use-bot-draft";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { RepliesPicture } from "./thing-pictures";

/** How the bot answers: long or short, with a notification, aloud, and in meetings. */
export function RepliesThing({
  id,
  row,
  botId,
  now,
  set,
  canEdit,
}: {
  id: string;
  row: ThingState;
  botId: string;
  now: BotDraft["now"];
  set: BotDraft["set"];
  canEdit: boolean;
}) {
  const { t } = useLingui();
  const voices = useQuery({
    ...useSpaceQueries().voice.voices.queryOptions({ input: {} }),
    refetchOnMount: "always",
    enabled: row.open,
  }).data;
  // Short texts are a lab; a bot that already answers so can still be switched back, and the
  // choice stays once shown.
  const lab = useLab("brief_updates");
  const short = now.replyMode === "messages";
  const [offered, setOffered] = useState(false);
  if (!offered && (lab || short)) setOffered(true);
  return (
    <ThingRow
      {...row}
      picture={<RepliesPicture short={short} aloud={now.autoSpeak} />}
      name={t`Replies`}
      summary={factLine([
        offered && (short ? t`short texts` : t`full messages`),
        now.autoSpeak && t`read aloud`,
        now.notifyOnFinish ? t`notifies you` : t`no notifications`,
      ])}
    >
      {offered ? (
        <div className="pb-1">
          <BotChoice<ReplyMode>
            id={`${id}-brief-updates`}
            label={t`Replies`}
            value={now.replyMode}
            disabled={!canEdit}
            options={[
              { value: "chat", label: t`Full messages` },
              { value: "messages", label: t`Short texts` },
            ]}
            onChange={set.replyMode}
          />
        </div>
      ) : null}
      <SwitchRow
        id={`${id}-notify-finish`}
        label={t`Notifications`}
        checked={now.notifyOnFinish}
        disabled={!canEdit}
        onChange={set.notifyOnFinish}
      />
      <SwitchRow
        id={`${id}-auto-speak`}
        label={t`Read replies aloud`}
        checked={now.autoSpeak}
        disabled={!canEdit}
        onChange={set.autoSpeak}
      />
      {now.autoSpeak && voices?.length ? (
        <ControlRow id={`${id}-voice`} label={t`Voice`}>
          <OptionSelect
            id={`${id}-voice`}
            className={VALUE_SELECT}
            value={now.voiceId}
            disabled={!canEdit}
            onValueChange={set.voiceId}
            options={[
              { value: "", label: t`Account default` },
              ...voices.map((voice) => ({ value: voice.id, label: voice.label })),
            ]}
          />
        </ControlRow>
      ) : null}
      <MeetingSpeechSettings botId={botId} canEdit={canEdit} />
    </ThingRow>
  );
}
