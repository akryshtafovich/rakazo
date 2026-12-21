import { useLingui } from "@lingui/react/macro";
import { useNow } from "@rakazo/chat-ui/hooks";
import type { LogoAvatarActivity } from "@rakazo/core";
import { BotAvatar, Button, cn } from "@rakazo/ui-web";
import { Captions, ChevronDown, Mic, MicOff, PhoneOff, Settings } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import {
  answerCallApproval,
  endCall,
  setCallMinimized,
  toggleMute,
  toggleTranscript,
  useCallSession,
} from "../../lib/calls/call-session";
import type { CallState } from "../../lib/calls/call-state";
import { useEventListener } from "../../lib/use-event-listener";
import { AskCard } from "../messages/AskCard";
import { OutgoingDraftCard } from "../messages/OutgoingDraftCard";
import { CALL_INK, CALL_SOFT, CallWindow } from "./CallWindow";
import { SpeechRateButton } from "./SpeechRateButton";

/** What the character does in each part of a call; its words say the same. */
const POSES: Record<CallState["phase"], LogoAvatarActivity> = {
  ringing: "working",
  listening: "idle",
  thinking: "thinking",
  speaking: "working",
};
const TRANSCRIPT_LINES = 4;
const CONTROL = "size-14 rounded-full md:size-12";
const EDITABLE = /^(?:input|textarea|select)$/i;

function callClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Whole seconds the call has been connected, ticking while it is. */
function useCallElapsed(call: CallState | null): number {
  const connectedAt = call?.connectedAt ?? null;
  const now = useNow(connectedAt === null ? null : 1000);
  return connectedAt === null ? 0 : Math.max(0, Math.floor((now - connectedAt) / 1000));
}

export function CallCard({ onSettings }: { onSettings: () => void }) {
  const { t } = useLingui();
  const call = useCallSession();
  const elapsed = useCallElapsed(call);
  const navigate = useNavigate();
  const { botId } = useParams();
  const onCall = Boolean(call);
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (target?.isContentEditable || EDITABLE.test(target?.tagName ?? "")) return;
    event.preventDefault();
    endCall();
  };
  useEventListener(onCall ? window : null, "keydown", onKey);
  if (!call || call.minimized) return null;
  const onBotScreen = botId === call.botId;
  const ringing = call.phase === "ringing";
  const approval = ringing ? undefined : call.approval;
  const activity = call.reconnecting
    ? t`Reconnecting…`
    : call.phase === "speaking"
      ? t`Speaking`
      : call.phase === "thinking"
        ? t`Thinking`
        : call.muted
          ? t`Muted`
          : t`Listening`;
  return (
    <CallWindow
      onKeyDown={(event) => onKey(event.nativeEvent)}
      data-testid="call-view"
      role="dialog"
      aria-label={t`Call with ${call.botName}`}
      bot={{ color: call.botColor, id: call.botId }}
      className="fixed inset-0 z-50 flex flex-col px-5 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),24px)] md:inset-auto md:end-4 md:top-16 md:max-h-[calc(100dvh-5rem)] md:w-[330px] md:rounded-[26px] md:px-3 md:pt-2 md:pb-5"
    >
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full text-muted-foreground"
          aria-label={t`Minimize call`}
          onClick={() => setCallMinimized(true)}
        >
          <ChevronDown />
        </Button>
        <span className="flex-1" />
        {!ringing && <SpeechRateButton />}
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full text-muted-foreground"
          aria-label={t`Transcript`}
          aria-pressed={call.transcriptOpen}
          onClick={toggleTranscript}
        >
          <Captions />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full text-muted-foreground"
          aria-label={t`Settings`}
          onClick={onSettings}
        >
          <Settings />
        </Button>
      </div>

      <div
        className={cn(
          "relative flex items-center justify-center",
          approval ? "gap-2 py-2" : "flex-1 flex-col gap-4 py-6 md:flex-none",
        )}
      >
        <button
          type="button"
          aria-label={t`Open chat with ${call.botName}`}
          onClick={() => {
            if (!onBotScreen) navigate(`/app/${call.botId}`);
          }}
          className={cn(
            "relative grid place-items-center rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
            approval ? "size-10" : "size-44 md:size-32",
          )}
        >
          <BotAvatar
            avatarSet={call.botAvatarSet}
            color={call.botColor}
            identity={call.botId}
            activity={POSES[call.phase]}
            size={approval ? 40 : 128}
            className={approval ? undefined : "max-md:scale-[1.35]"}
          />
        </button>
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-heading1 font-semibold text-foreground md:text-heading2" dir="auto">
            {call.botName}
          </span>
          <span className="flex gap-2 text-body tabular-nums text-muted-foreground">
            {!ringing ? <span>{callClock(elapsed)}</span> : null}
            <span aria-live="polite">{ringing ? t`Calling…` : activity}</span>
          </span>
        </div>
      </div>

      <div
        className={
          approval ? "my-2 min-h-0 flex-1 space-y-2 overflow-y-auto md:flex-auto" : "contents"
        }
      >
        {approval ? (
          <div key={approval.block.approvalEffectId}>
            {approval.block.outgoingDraft ? (
              <OutgoingDraftCard
                block={approval.block}
                canAnswer
                onAnswer={async (answer) => {
                  await answerCallApproval(approval, answer);
                  return undefined;
                }}
              />
            ) : (
              <AskCard
                block={approval.block}
                canAnswer
                canDismiss={false}
                onDismiss={async () => {}}
                onAnswer={(answer) => answerCallApproval(approval, answer)}
              />
            )}
          </div>
        ) : null}
        {call.microphoneError ? (
          <p role="alert" className="mb-4 text-center text-body" dir="auto">
            {call.microphoneError}
          </p>
        ) : null}
        {call.transcriptOpen ? (
          <div className="mb-4 flex flex-col gap-1.5 border-t border-(--on-bot)/20 pt-2.5 text-body leading-[1.45]">
            {call.exchanges.slice(-TRANSCRIPT_LINES).map((exchange, index) => (
              <p
                key={`${exchange.role}-${index + 1}-${exchange.text.slice(0, 24)}`}
                className={cn(
                  "truncate",
                  exchange.role === "bot" ? "text-foreground" : "text-muted-foreground",
                )}
                dir="auto"
              >
                {exchange.text}
              </p>
            ))}
            {call.caption || call.heard ? (
              <p className="truncate text-muted-foreground" dir="auto">
                {call.caption || call.heard}
              </p>
            ) : null}
          </div>
        ) : call.caption ? (
          <p className="mb-4 text-center text-body text-muted-foreground" dir="auto">
            {call.caption}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center justify-center gap-3">
        <Button
          variant="ghost"
          size="icon-lg"
          className={cn(CONTROL, call.muted ? CALL_INK : CALL_SOFT)}
          aria-label={call.muted ? t`Unmute` : t`Mute`}
          aria-pressed={call.muted}
          onClick={toggleMute}
        >
          {call.muted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
        </Button>
        <Button
          variant="ghost"
          size="icon-lg"
          className={cn(CONTROL, CALL_INK)}
          aria-label={t`Hang up`}
          onClick={endCall}
        >
          <PhoneOff className="size-5" />
        </Button>
      </div>
    </CallWindow>
  );
}

/** Shown while the call window is minimized, so the call is never out of reach. */
export function CallReturnBar() {
  const { t } = useLingui();
  const call = useCallSession();
  const elapsed = useCallElapsed(call);
  if (!call?.minimized) return null;
  return (
    <button
      type="button"
      data-testid="call-return-bar"
      onClick={() => setCallMinimized(false)}
      className="app-no-drag flex min-h-10 w-full shrink-0 items-center justify-center gap-1.5 bg-success px-3 text-body font-medium text-background"
    >
      <span dir="auto">{t`Return to call with ${call.botName}`}</span>
      <span className="ms-1 tabular-nums">
        {call.phase === "ringing"
          ? t`Calling…`
          : call.reconnecting
            ? t`Reconnecting…`
            : callClock(elapsed)}
      </span>
    </button>
  );
}
