import { Trans, useLingui } from "@lingui/react/macro";
import type { BotAccess, BotMemberRole, RpcInput, SetBotAccessInput } from "@rakazo/contracts";
import { Button, OptionSelect } from "@rakazo/ui-web";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import { BotChoice } from "./bot-choice";
import { ControlRow, SettingsCard, VALUE_SELECT } from "./bot-settings-sections";

export function BotAccessSection({
  botId,
  refreshKey,
  privateChats = false,
  onUseOwnComputer,
}: {
  botId: string;
  refreshKey?: string;
  privateChats?: boolean;
  /** Gives the bot its own computer, which limiting access needs. */
  onUseOwnComputer?: () => void;
}) {
  const { t } = useLingui();
  const id = useId();
  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  const accessOptions = queries.bots.getAccess.queryOptions({ input: { botId } });
  const { data } = useQuery(accessOptions);

  useEffect(() => {
    if (refreshKey === undefined) return;
    void queryClient.invalidateQueries({ queryKey: accessOptions.queryKey });
  }, [refreshKey, queryClient, accessOptions.queryKey]);

  const [invite, setInvite] = useState<RpcInput<"bots/distribute"> | null>(null);
  const save = useSave({
    save: (input: SetBotAccessInput | RpcInput<"bots/distribute">, rpc) =>
      "userId" in input ? rpc.bots.distribute(input) : rpc.bots.setAccess(input),
    failed: t`Could not update access`,
    stale: (input) => [
      queries.bots.list.key(),
      queries.bots.get.key({ input: { botId } }),
      ...("userId" in input ? [queries.spaces.members.list.key()] : []),
    ],
    onSaved: (updated) => {
      queryClient.setQueryData(accessOptions.queryKey, updated);
    },
    onFailed: () => {
      void queryClient.invalidateQueries({ queryKey: accessOptions.queryKey });
    },
  });

  if (!data) return null;

  const sharing = data.organizationSharing;
  const person = sharing?.people.find((entry) => entry.userId === invite?.userId);
  const selectedIds = new Set(data.members.map((member) => member.userId));
  const addable = data.spaceMembers.filter((person) => !selectedIds.has(person.userId));
  const restrictDisabled = data.canRestrictReason !== null && data.access === "space";

  const roleChoices = [
    { value: "editor", label: t`Can edit` },
    { value: "user", label: t`Can use` },
  ];

  function updateMembers(next: Array<{ userId: string; role: BotMemberRole }>) {
    save.run({
      botId,
      access: "selected",
      members: next,
      expectedUpdatedAt: data?.updatedAt,
    });
  }

  return (
    <div className="space-y-3">
      <div className="rounded-[18px] bg-background p-1">
        <BotChoice<BotAccess>
          id={`${id}-access`}
          label={<span className="sr-only">{t`Who can use it`}</span>}
          value={data.access}
          disabled={save.pending}
          options={[
            { value: "space", label: t`Everyone in Space` },
            { value: "selected", label: t`Selected people`, disabled: restrictDisabled },
          ]}
          onChange={(next) => {
            if (next === data.access) return;
            const access: BotAccess = next;
            save.run({
              botId,
              access,
              expectedUpdatedAt: data.updatedAt,
              ...(access === "space"
                ? { spaceRole: data.spaceRole }
                : {
                    members: data.members.map((member) => ({
                      userId: member.userId,
                      role: member.role,
                    })),
                  }),
            });
          }}
        />
      </div>
      {restrictDisabled ? (
        <p className="px-1 text-label text-muted-foreground">
          {data.canRestrictReason === "in_group_chat" ? (
            <Trans>Remove from group chats to limit access.</Trans>
          ) : (
            <Trans>Only a bot with its own computer can be limited to selected people.</Trans>
          )}{" "}
          {data.canRestrictReason === "team_computer" && onUseOwnComputer ? (
            <button
              type="button"
              className="rounded-sm text-foreground underline underline-offset-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={onUseOwnComputer}
            >
              <Trans>Give it its own computer</Trans>
            </button>
          ) : null}
        </p>
      ) : null}
      <SettingsCard>
        {data.access === "space" && !privateChats ? (
          <ControlRow id={`${id}-space-role`} label={<Trans>Space members</Trans>}>
            <OptionSelect
              id={`${id}-space-role`}
              className={VALUE_SELECT}
              value={data.spaceRole}
              disabled={save.pending}
              options={roleChoices}
              onValueChange={(next) => {
                if (!next || next === data.spaceRole) return;
                save.run({
                  botId,
                  access: "space",
                  spaceRole: next as BotMemberRole,
                  expectedUpdatedAt: data.updatedAt,
                });
              }}
            />
          </ControlRow>
        ) : null}

        {data.access === "selected" ? (
          <div className="space-y-1 py-2">
            {data.owners.map((owner) => (
              <div
                key={owner.userId}
                className="flex min-h-9 items-center justify-between gap-2 text-body-sm"
              >
                <span className="truncate text-foreground">{owner.name}</span>
                <span className="shrink-0 text-label text-muted-foreground">
                  <Trans>Owner</Trans>
                </span>
              </div>
            ))}
            {data.members.map((member) => (
              <div
                key={member.userId}
                className="flex min-h-9 items-center justify-between gap-2 text-body-sm"
              >
                <span className="min-w-0 flex-1 truncate text-foreground">{member.name}</span>
                <div className="flex shrink-0 items-center gap-1">
                  {privateChats ? (
                    <span className="px-1 text-label text-muted-foreground">
                      <Trans>Can use</Trans>
                    </span>
                  ) : (
                    <OptionSelect
                      aria-label={t`Role for ${member.name}`}
                      size="sm"
                      className={`${VALUE_SELECT} me-0`}
                      value={member.role}
                      disabled={save.pending}
                      options={roleChoices}
                      onValueChange={(next) => {
                        if (!next || next === member.role) return;
                        updateMembers(
                          data.members.map((entry) =>
                            entry.userId === member.userId
                              ? { userId: entry.userId, role: next as BotMemberRole }
                              : { userId: entry.userId, role: entry.role },
                          ),
                        );
                      }}
                    />
                  )}
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    size="icon-xs"
                    disabled={save.pending}
                    aria-label={t`Remove ${member.name}`}
                    onClick={() =>
                      updateMembers(
                        data.members
                          .filter((entry) => entry.userId !== member.userId)
                          .map((entry) => ({ userId: entry.userId, role: entry.role })),
                      )
                    }
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
            {addable.length > 0 ? (
              <div className="pt-1">
                <OptionSelect
                  aria-label={t`Add person`}
                  placeholder={t`Add person`}
                  size="sm"
                  value=""
                  disabled={save.pending}
                  options={addable.map((person) => ({
                    value: person.userId,
                    label: person.name,
                  }))}
                  onValueChange={(userId) => {
                    if (!userId) return;
                    updateMembers([
                      ...data.members.map((entry) => ({
                        userId: entry.userId,
                        role: entry.role,
                      })),
                      { userId, role: "user" },
                    ]);
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}
        {sharing && privateChats ? (
          <ControlRow id={`${id}-organization`} label={<Trans>Organization members</Trans>}>
            <OptionSelect
              id={`${id}-organization`}
              className={VALUE_SELECT}
              value=""
              placeholder={t`Add to Space`}
              disabled={save.pending}
              options={sharing.people.map(({ userId, name, email }) => ({
                value: userId,
                label: name || email,
              }))}
              onValueChange={(userId) => {
                if (userId) setInvite({ botId, userId, expectedUpdatedAt: data.updatedAt });
              }}
            />
            {invite && person ? (
              <ConfirmDialog
                title={t`Add ${person.email} to ${sharing.spaceName}?`}
                description={t`They can use this bot in a private chat and access all shared content in this Space. Only owners can edit this bot.`}
                variant="default"
                confirmLabel={t`Add to Space`}
                onCancel={() => setInvite(null)}
                onConfirm={() => {
                  save.run(invite);
                  setInvite(null);
                }}
              />
            ) : null}
          </ControlRow>
        ) : null}
      </SettingsCard>
    </div>
  );
}
