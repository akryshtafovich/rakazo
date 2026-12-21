import { useLingui } from "@lingui/react/macro";
import type { Bot, Group, ThreadSnapshot } from "@rakazo/contracts";
import { MEETING_CALENDAR_RETURN_PARAM } from "@rakazo/contracts";
import { meetingDestination, shownBotThreadId } from "@rakazo/core";
import { BotAvatar, Button, GroupAvatar } from "@rakazo/ui-web";
import { Menu, Phone, Video } from "lucide-react";
import { Suspense, useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { botStatusWord } from "../../../components/clay/chat-words";
import { lazyOverlay } from "../../../components/ErrorBoundary";
import { IconTooltip } from "../../../components/IconTooltip";
import { WindowChrome } from "../../../components/WindowChrome";
import { desktopBridge, windowChromeKind } from "../../../lib/platform/desktop";
import { usePreloadRecoveryState } from "../../../lib/platform/preload-recovery";
import { AvatarDownloadMenu } from "../bots/avatar-download-menu";
import { ChatCartButton } from "./chat-cart";
import { MessagePinsMenu } from "./message-pins";

const MeetingsDialog = lazyOverlay(() =>
  import("../meetings/meetings-dialog").then((module) => module.default),
);

/** The bar over the transcript: navigation, who the chat is with and how they are, meetings and calling. */
export function ChatHeader({
  inGroup,
  active,
  activeGroup,
  activeSnapshot,
  failed = false,
  panelOpen,
  voiceCall,
  onOpenNavigation,
  onTogglePanel,
}: {
  inGroup: boolean;
  active: Bot | undefined;
  activeGroup: Group | undefined;
  activeSnapshot: ThreadSnapshot | null;
  /** The bot's last run failed and the person has not put the error away. */
  failed?: boolean;
  panelOpen: boolean;
  /** Calling the open bot, when calls are on. */
  voiceCall?: { open: () => void; active: boolean };
  onOpenNavigation: () => void;
  onTogglePanel: () => void;
}) {
  const { t } = useLingui();
  const words = !inGroup && active ? botStatusWord(active, failed) : undefined;
  const members = activeSnapshot?.members ?? activeGroup?.members ?? [];
  const macChrome = windowChromeKind(desktopBridge()) === "darwin";
  return (
    <div
      data-testid="chat-header"
      className="app-drag relative z-10 flex shrink-0 items-center gap-1 border-b border-border bg-background px-3 py-2 md:px-3.5"
    >
      <div className="flex items-center gap-1 empty:hidden">
        {macChrome ? <WindowChrome className="md:hidden" /> : null}
        <Button
          variant="ghost"
          size="icon-lg"
          data-navigation-trigger=""
          aria-label={t`Open navigation`}
          onClick={onOpenNavigation}
          className="app-no-drag md:hidden"
        >
          <Menu strokeWidth={1.75} className="size-4" />
        </Button>
      </div>
      {/* With no bot or group the chip has nothing to open, so it is left out. */}
      {inGroup || active ? (
        <Button
          variant="ghost"
          size="lg"
          data-testid="bot-settings-trigger"
          aria-expanded={panelOpen}
          onClick={onTogglePanel}
          className="app-no-drag min-w-0 shrink justify-start gap-2.5 rounded-[13px] ps-1.5 pe-3"
        >
          {inGroup ? (
            <GroupAvatar members={members} size={34} />
          ) : active ? (
            <AvatarDownloadMenu name={active.name}>
              <BotAvatar
                avatarSet={active.avatarSet}
                color={active.color}
                identity={active.id}
                size={34}
                status={active.status}
              />
            </AvatarDownloadMenu>
          ) : null}
          <span className="min-w-0 text-start">
            <span
              className="block truncate text-body-lg leading-[18px] font-semibold tracking-[-0.02em] text-foreground"
              dir="auto"
            >
              {inGroup
                ? (activeGroup?.name ?? activeSnapshot?.groupName ?? t`Group`)
                : active?.name}
            </span>
            <span
              data-testid="chat-state"
              dir="auto"
              className="block truncate text-label leading-[15px] font-normal text-muted-foreground"
            >
              {inGroup ? members.map((member) => member.name).join(", ") : words}
            </span>
          </span>
        </Button>
      ) : (
        <div />
      )}
      <div className="ms-auto flex shrink-0 items-center gap-1">
        <MessagePinsMenu />
        <ChatCartButton />
        {!inGroup && active ? (
          <MeetingsControl
            key={active.id}
            bot={meetingDestination(
              active,
              shownBotThreadId(active.id, activeSnapshot, active.threadId),
            )}
          />
        ) : null}
        {voiceCall && !inGroup && active ? (
          <IconTooltip label={voiceCall.active ? t`Open call` : t`Call ${active.name}`}>
            <Button
              variant="ghost"
              size="icon-lg"
              data-testid="call-button"
              aria-label={voiceCall.active ? t`Open call` : t`Call ${active.name}`}
              onClick={voiceCall.open}
              className="app-no-drag"
            >
              <Phone strokeWidth={1.75} className="size-4" />
            </Button>
          </IconTooltip>
        ) : null}
      </div>
    </div>
  );
}

function MeetingsControl({ bot }: { bot: ReturnType<typeof meetingDestination> }) {
  const botId = bot.id;
  const { t } = useLingui();
  const { botId: routeBotId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const returningToCalendar =
    routeBotId === botId && searchParams.get(MEETING_CALENDAR_RETURN_PARAM) === "1";
  const [view, setView] = usePreloadRecoveryState<"closed" | "meetings" | "calendar">(
    `meetings:${botId}`,
    returningToCalendar ? "calendar" : "closed",
  );
  useEffect(() => {
    if (!returningToCalendar) return;
    const next = new URLSearchParams(searchParams);
    next.delete(MEETING_CALENDAR_RETURN_PARAM);
    setSearchParams(next, { replace: true });
  }, [returningToCalendar, searchParams, setSearchParams]);
  return (
    <>
      <IconTooltip label={t`Meetings`}>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label={t`Meetings`}
          onClick={() => setView("meetings")}
          className="app-no-drag"
        >
          <Video strokeWidth={1.75} className="size-4" />
        </Button>
      </IconTooltip>
      {view !== "closed" ? (
        <Suspense>
          <MeetingsDialog
            bot={bot}
            showCalendar={view === "calendar"}
            onClose={() => setView("closed")}
          />
        </Suspense>
      ) : null}
    </>
  );
}
