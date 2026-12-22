import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { PanelSection, SwitchRow } from "./bot-settings-sections";

export function MeetingSpeechSettings({ botId, canEdit }: { botId: string; canEdit: boolean }) {
  const { t } = useLingui();
  const ids = useId();
  const queries = useSpaceQueries();
  const details = queries.bots.get.queryOptions({ input: { botId } });
  const speech = useQuery(details).data;
  const saveSpeech = useSave({
    save: (patch: { speakInInternalMeetings?: boolean; speakInExternalMeetings?: boolean }, rpc) =>
      rpc.bots.update({ botId, ...patch }),
    stale: [details.queryKey],
    failed: t`Could not save meeting settings`,
  });
  return speech?.meetingVoiceAvailable ? (
    <div className="px-1 pt-3">
      <PanelSection label={<Trans>Allow this bot to speak</Trans>}>
        <SwitchRow
          id={`${ids}-internal-speech`}
          label={<Trans>Internal meetings</Trans>}
          checked={speech.speakInInternalMeetings ?? false}
          disabled={!canEdit || saveSpeech.pending}
          onChange={(checked) => saveSpeech.run({ speakInInternalMeetings: checked })}
        />
        <SwitchRow
          id={`${ids}-external-speech`}
          label={<Trans>External meetings</Trans>}
          checked={speech.speakInExternalMeetings ?? false}
          disabled={!canEdit || saveSpeech.pending}
          onChange={(checked) => saveSpeech.run({ speakInExternalMeetings: checked })}
        />
        <p className="text-body-sm text-muted-foreground">
          <Trans>
            Enable speech before the bot joins. Internal meetings invite only members of your
            organization. Pasted links count as external.
          </Trans>
        </p>
      </PanelSection>
    </div>
  ) : null;
}
