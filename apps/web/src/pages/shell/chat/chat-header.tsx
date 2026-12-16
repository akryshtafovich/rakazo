import { useLingui } from "@lingui/react/macro";
import type { Bot, Group, ThreadSnapshot } from "@rakazo/contracts";
import { MEETING_CALENDAR_RETURN_PARAM } from "@rakazo/contracts";
import { meetingDestination, shownBotThreadId } from "@rakazo/core";
import { BotAvatar, Button, GroupAvatar } from "@rakazo/ui-web";
import { Gift, Menu, Video } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useBilling } from "../../../components/billing/SubscriptionGate";
import { useBotWords } from "../../../components/clay/chat-words";
import { lazyOverlay } from "../../../components/ErrorBoundary";
import { IconTooltip } from "../../../components/IconTooltip";
import { InviteDialog } from "../../../components/spaces/InviteDialog";
import { WindowChrome } from "../../../components/WindowChrome";
import { desktopBridge, windowChromeKind } from "../../../lib/platform/desktop";
import { usePreloadRecoveryState } from "../../../lib/platform/preload-recovery";
import { canRecordMeeting } from "../meetings/recording-support";
import { MessagePinsMenu } from "./message-pins";

const MeetingsDialog = lazyOverlay(() =>
  import("../meetings/meetings-dialog").then((module) => module.default),
);

/** The bar over the transcript: navigation, who the chat is with and how they are, meetings and invite. */
export function ChatHeader({
  inGroup,
  active,
  activeGroup,
  activeSnapshot,
  meetingsEnabled,
  failed = false,
  panelOpen,
  onOpenNavigation,
  onTogglePanel,
}: {
  inGroup: boolean;
  active: Bot | undefined;
  activeGroup: Group | undefined;
  activeSnapshot: ThreadSnapshot | null;
  meetingsEnabled?: boolean;
  /** The bot's last run failed and the person has not put the error away. */
  failed?: boolean;
  panelOpen: boolean;
  onOpenNavigation: () => void;
  onTogglePanel: () => void;
}) {
  const { t } = useLingui();
  const referral = useBilling().status?.referral;
  const [inviteOpen, setInviteOpen] = useState(false);
  const words = useBotWords(inGroup ? undefined : active, failed);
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
            <BotAvatar
              avatarSet={active.avatarSet}
              color={active.color}
              identity={active.id}
              size={34}
              status={active.status}
            />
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
        {(meetingsEnabled || canRecordMeeting()) && !inGroup && active ? (
          <MeetingsControl
            key={active.id}
            bot={meetingDestination(
              active,
              shownBotThreadId(active.id, activeSnapshot, active.threadId),
            )}
          />
        ) : null}
        {referral && !inGroup && active ? (
          <IconTooltip label={t`Invite a friend`}>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t`Invite a friend`}
              onClick={() => setInviteOpen(true)}
              className="app-no-drag"
            >
              <Gift strokeWidth={1.75} className="size-4" />
            </Button>
          </IconTooltip>
        ) : null}
      </div>
      {referral ? (
        <InviteDialog referral={referral} open={inviteOpen} onOpenChange={setInviteOpen} />
      ) : null}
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
