import { useLingui } from "@lingui/react/macro";
import type { Bot, ComputerMode, ConversationMode, ReplyMode } from "@rakazo/contracts";
import type { BotSettingRow } from "./bot-setting-rows";

type Quick = {
  notifyOnFinish: boolean;
  replyMode: ReplyMode;
  autoSpeak: boolean;
  dailyCheckIns: boolean;
  computerMode: ComputerMode;
  conversationMode: ConversationMode;
  crossSpaceCommunication: boolean;
  fleetManagement: boolean;
};

/**
 * The bot's everyday settings: how it talks to you, then what it shares. A row a person cannot
 * see or use here is left out.
 */
export function useBotRows({
  ids,
  bot,
  voices,
  canEdit,
  shortTexts,
  now,
  set,
  onChooseVoice,
}: {
  ids: string;
  bot: Pick<Bot, "access" | "canChangeConversationMode">;
  voices?: ReadonlyArray<{ id: string; label: string }>;
  canEdit: boolean;
  shortTexts: boolean;
  now: Quick & { voiceId: string };
  set: { [Key in keyof Quick]: (next: Quick[Key]) => void };
  onChooseVoice: () => void;
}): { talk: BotSettingRow[]; share: BotSettingRow[] } {
  const { t } = useLingui();
  const short = now.replyMode === "messages";
  const own = now.computerMode === "dedicated";
  const separate = now.conversationMode === "private";
  const limited = bot.access === "selected";
  const talk: (BotSettingRow | false)[] = [
    {
      id: `${ids}-notify-finish`,
      label: t`Notifications`,
      on: now.notifyOnFinish,
      locked: !canEdit,
      flip: () => set.notifyOnFinish(!now.notifyOnFinish),
    },
    {
      id: `${ids}-auto-speak`,
      label: t`Read replies aloud`,
      on: now.autoSpeak,
      locked: !canEdit,
      flip: () => set.autoSpeak(!now.autoSpeak),
      more:
        now.autoSpeak && voices?.length && canEdit
          ? { label: t`Choose a voice`, open: onChooseVoice }
          : undefined,
    },
    {
      id: `${ids}-daily-check-ins`,
      label: t`Daily check-in`,
      on: now.dailyCheckIns,
      locked: !canEdit,
      flip: () => set.dailyCheckIns(!now.dailyCheckIns),
    },
    shortTexts && {
      id: `${ids}-brief-updates`,
      label: t`Replies`,
      options: [t`Full messages`, t`Short texts`],
      on: short,
      locked: !canEdit,
      flip: () => set.replyMode(short ? "chat" : "messages"),
    },
  ];
  const share: (BotSettingRow | false)[] = [
    // Only someone who can switch it sees a shared bot's choice; a private bot always says so.
    (bot.canChangeConversationMode || separate) && {
      id: `${ids}-conversations`,
      label: t`Chats`,
      options: [t`One shared chat`, t`A private chat each`],
      on: separate,
      locked: !bot.canChangeConversationMode,
      flip: () => set.conversationMode(separate ? "shared" : "private"),
    },
    {
      id: `${ids}-own-computer`,
      label: t`Computer`,
      options: [t`Shared with other bots`, t`Its own`],
      on: own,
      locked: !canEdit || limited,
      why: limited && canEdit ? t`Stays its own while only selected people can use it.` : undefined,
      flip: () => set.computerMode(own ? "team" : "dedicated"),
    },
    {
      id: `${ids}-cross-space`,
      label: t`Allow cross-space bot communication`,
      on: now.crossSpaceCommunication,
      locked: !canEdit,
      flip: () => set.crossSpaceCommunication(!now.crossSpaceCommunication),
    },
    {
      id: `${ids}-fleet-management`,
      label: t`Manage other bots`,
      on: now.fleetManagement,
      locked: !canEdit,
      flip: () => set.fleetManagement(!now.fleetManagement),
    },
  ];
  return {
    talk: talk.filter((row) => row !== false),
    share: share.filter((row) => row !== false),
  };
}
