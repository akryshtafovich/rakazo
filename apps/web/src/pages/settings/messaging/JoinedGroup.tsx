import { Trans, useLingui } from "@lingui/react/macro";
import type { MessagingChannelMembership } from "@rakazo/contracts";
import { writeSaved } from "@rakazo/core/query";
import { Button, SectionHeading } from "@rakazo/ui-web";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useId } from "react";
import {
  SettingsGroup,
  SettingsRow,
  SettingsSwitchRow,
} from "../../../components/settings/SettingsRows";
import { useSave, useSpaceQueries } from "../../../lib/query/query";

type Person = NonNullable<MessagingChannelMembership["people"]>[number];

/** A joined group, with who else in it can start the owner's bot. */
export function JoinedGroup({
  channel,
  people,
  detail,
  agent,
  onLeave,
}: {
  channel: MessagingChannelMembership;
  people: Person[];
  detail: string;
  agent: string;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  const id = useId();
  return (
    <SettingsGroup>
      <SettingsRow
        label={channel.name ?? t`Group`}
        description={detail}
        control={
          <Button size="sm" variant="destructive-secondary" onClick={onLeave}>
            <LogOut data-icon="inline-start" />
            <Trans>Leave</Trans>
          </Button>
        }
      />
      <fieldset aria-labelledby={id} className="min-w-0 pt-3">
        <SectionHeading as="h4" variant="label" id={id} className="px-4">
          <Trans>Others {agent} listens to</Trans>
        </SectionHeading>
        {people.length > 0 ? (
          <div className="divide-y divide-border">
            {people.map((person) => (
              <PersonSwitch key={person.id} membershipId={channel.id} person={person} />
            ))}
          </div>
        ) : (
          <p className="px-4 pt-1 pb-3 text-body text-foreground">
            <Trans>No messages from anyone else yet</Trans>
          </p>
        )}
      </fieldset>
    </SettingsGroup>
  );
}

/** Saves on its own, so flipping one person never waits for or drops another's flip. */
function PersonSwitch({ membershipId, person }: { membershipId: string; person: Person }) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const { queryKey } = useSpaceQueries().messaging.channels.list.queryOptions();
  const save = useSave({
    save: async (listening: boolean, rpc) => {
      const updated = await rpc.messaging.channels.setListening({
        membershipId,
        personId: person.id,
        listening,
      });
      const saved = updated.people?.find(({ id }) => id === person.id);
      // Only this person: answers to two flips can arrive out of order.
      await writeSaved(queryClient, queryKey, (channels) =>
        channels?.map((channel) =>
          channel.id === membershipId && channel.people
            ? {
                ...channel,
                people: channel.people.flatMap((other) =>
                  other.id !== person.id ? [other] : saved ? [saved] : [],
                ),
              }
            : channel,
        ),
      );
    },
    failed: t`Couldn't update messaging settings`,
    // The change may have been saved before the failure, or the person may have left the list.
    onFailed: () => queryClient.invalidateQueries({ queryKey }),
  });
  return (
    <SettingsSwitchRow
      label={
        <span className="flex min-w-0 flex-wrap gap-x-2">
          <bdi className="min-w-0 break-words">{person.name}</bdi>
          {person.handle ? (
            <bdi className="min-w-0 break-all text-muted-foreground">@{person.handle}</bdi>
          ) : null}
        </span>
      }
      checked={save.pending ? (save.input ?? person.listening) : person.listening}
      onCheckedChange={save.run}
    />
  );
}
