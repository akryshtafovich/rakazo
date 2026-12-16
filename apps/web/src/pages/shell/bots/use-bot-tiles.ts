import { useLingui } from "@lingui/react/macro";
import type { Bot, ComputerMode, ConversationMode, ReplyMode } from "@rakazo/contracts";
import {
  Bell,
  BellOff,
  CalendarCheck,
  Lock,
  MessagesSquare,
  Monitor,
  MonitorSmartphone,
  TextQuote,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { BotSettingTile } from "./bot-setting-tiles";

type Quick = {
  notifyOnFinish: boolean;
  replyMode: ReplyMode;
  autoSpeak: boolean;
  dailyCheckIns: boolean;
  computerMode: ComputerMode;
  conversationMode: ConversationMode;
};

/** The bot's everyday settings as tiles; one a person cannot see or use here is left out. */
export function useBotTiles({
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
}): BotSettingTile[] {
  const { t } = useLingui();
  const short = now.replyMode === "messages";
  const own = now.computerMode === "dedicated";
  const separate = now.conversationMode === "private";
  const limited = bot.access === "selected";
  const tiles: (BotSettingTile | false)[] = [
    {
      id: `${ids}-notify-finish`,
      icon: now.notifyOnFinish ? Bell : BellOff,
      label: t`Notifications`,
      value: now.notifyOnFinish ? t`On` : t`Off`,
      meaning: now.notifyOnFinish
        ? t`You get a notification when it finishes or needs you.`
        : t`It finishes quietly. You see it in the chat.`,
      on: now.notifyOnFinish,
      locked: !canEdit,
      flip: () => set.notifyOnFinish(!now.notifyOnFinish),
    },
    shortTexts && {
      id: `${ids}-brief-updates`,
      icon: short ? MessagesSquare : TextQuote,
      label: t`Replies`,
      value: short ? t`Short texts` : t`Full messages`,
      meaning: short ? t`It answers in a few short texts.` : t`It answers in one full message.`,
      on: short,
      locked: !canEdit,
      flip: () => set.replyMode(short ? "chat" : "messages"),
    },
    {
      id: `${ids}-auto-speak`,
      icon: now.autoSpeak ? Volume2 : VolumeX,
      label: t`Read aloud`,
      value: now.autoSpeak
        ? (voices?.find((voice) => voice.id === now.voiceId)?.label ?? t`On`)
        : t`Off`,
      meaning: now.autoSpeak ? t`It speaks every reply.` : t`Replies are text only.`,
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
      icon: CalendarCheck,
      label: t`Daily check-in`,
      value: now.dailyCheckIns ? t`On` : t`Off`,
      meaning: now.dailyCheckIns
        ? t`It writes once a day about unfinished work.`
        : t`It does not follow up by itself.`,
      on: now.dailyCheckIns,
      locked: !canEdit,
      flip: () => set.dailyCheckIns(!now.dailyCheckIns),
    },
    {
      id: `${ids}-own-computer`,
      icon: own ? Monitor : MonitorSmartphone,
      label: t`Computer`,
      value: own ? t`Its own` : t`Shared`,
      meaning: limited
        ? t`Stays on while only selected people can use this bot.`
        : own
          ? t`Keeps its files and sign-ins apart from other bots.`
          : t`Shares files and sign-ins with the Space's other bots.`,
      on: own,
      locked: !canEdit || limited,
      flip: () => set.computerMode(own ? "team" : "dedicated"),
    },
    // Only someone who can switch it sees a shared bot's choice; a private bot always says so.
    (bot.canChangeConversationMode || separate) && {
      id: `${ids}-conversations`,
      icon: separate ? Lock : Users,
      label: t`Chats`,
      value: separate ? t`Private` : t`Shared`,
      meaning: separate
        ? t`Each member gets their own chat and computer.`
        : t`Everyone who can use it sees one chat.`,
      on: separate,
      locked: !bot.canChangeConversationMode,
      flip: () => set.conversationMode(separate ? "shared" : "private"),
    },
  ];
  return tiles.filter((tile) => tile !== false);
}
