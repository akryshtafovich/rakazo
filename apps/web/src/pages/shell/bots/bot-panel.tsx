import { Trans, useLingui } from "@lingui/react/macro";
import type { Bot, ConversationMode } from "@rakazo/contracts";
import { BOT_NAME_MAX_LENGTH } from "@rakazo/contracts";
import { composerDraftKey } from "@rakazo/core";
import { Button, clayVars } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, X } from "lucide-react";
import type { ComponentProps } from "react";
import { Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { lazyOverlay } from "../../../components/ErrorBoundary";
import { PagesList } from "../../../components/pages/PagesList";
import { offerComposerText } from "../../../lib/composer/composer-draft";
import { useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { useEventListener } from "../../../lib/use-event-listener";
import { RoutineList } from "../../routines/RoutineList";
import type { BotComputer } from "../computers/bot-computer";
import { PanelHeader } from "../panel-header";
import type { BotPanelView } from "../right-panel-state";
import { AvatarStudioPopover } from "./avatar-studio-popover";
import { useBotAbilities } from "./bot-abilities";
import { BotActions } from "./bot-actions";
import { BotProfileHeader } from "./bot-profile-header";
import { ConversationModeConfirm } from "./bot-settings-sections";
import { InlineProfileField } from "./inline-profile-field";
import { AbilitiesThing } from "./things/abilities-thing";
import type { BotThing, ThingState } from "./things/bot-things";
import { ComputerThing } from "./things/computer-thing";
import { InstructionsThing } from "./things/instructions-thing";
import { MemoryThing } from "./things/memory-thing";
import { ModelThing } from "./things/model-thing";
import { OtherBotsThing } from "./things/other-bots-thing";
import { PeopleThing } from "./things/people-thing";
import { RepliesThing } from "./things/replies-thing";
import { WorkThing } from "./things/work-thing";
import type { BotPatch } from "./use-bot-draft";
import { useBotDraft } from "./use-bot-draft";

const ShareBotTemplateDialog = lazyOverlay(() =>
  import("../../../components/bot-templates/share-bot-template-dialog").then(
    (module) => module.ShareBotTemplateDialog,
  ),
);

/** Scrolled this far, the bot's name has left and the bar says it. */
const NAME_LEAVES_AT = 40;

/**
 * A bot's panel: the bot, then everything it has as one list. A row says how that thing is now and
 * opens in place to change it.
 */
export function BotSettings({
  bot,
  view = "settings",
  onViewChange,
  onClose,
  computer = null,
  onOpenFiles,
  routines,
  onSave,
  onExport,
  onClear,
  onConnectProvider,
  focusModel = 0,
  thingRequest,
}: {
  bot: Bot;
  view?: BotPanelView;
  onViewChange?: (view: BotPanelView) => void;
  onClose?: () => void;
  computer?: BotComputer | null;
  onOpenFiles?: (path: string) => void;
  routines?: Omit<ComponentProps<typeof RoutineList>, "preview">;
  /** Opens the model and puts focus on it; a new number each time it is asked for. */
  focusModel?: number;
  /** Opens one row; a new object each time it is asked for. */
  thingRequest?: { thing: BotThing } | null;
  onSave: (patch: BotPatch) => Promise<void>;
  onExport: () => Promise<void>;
  onClear: () => void;
  /** Opens Settings → Models directly on a local CLI provider's setup form. */
  onConnectProvider?: (provider: string) => void;
}) {
  const { t } = useLingui();
  const id = useId();
  const queries = useSpaceQueries();
  const draft = useBotDraft(bot, onSave);
  const { me, now, set, error, setError } = draft;
  const abilities = useBotAbilities(bot.id);
  const [askMode, setAskMode] = useState<ConversationMode | null>(null);
  const [sharing, setSharing] = useState(false);

  const [open, setOpen] = useState<ReadonlySet<BotThing>>(new Set());
  const [reveal, setReveal] = useState<{ thing: BotThing; block: "start" | "nearest" } | null>(
    null,
  );
  const revealRef = useRef<HTMLDivElement>(null);
  const setThingOpen = (thing: BotThing, next: boolean) =>
    setOpen((current) => {
      const things = new Set(current);
      if (next) things.add(thing);
      else things.delete(thing);
      return things;
    });
  // A chat card or a shortcut asks for a row, also when it opens the panel itself.
  const [handledRequest, setHandledRequest] = useState<typeof thingRequest>(null);
  if (thingRequest && thingRequest !== handledRequest) {
    setHandledRequest(thingRequest);
    setThingOpen(thingRequest.thing, true);
    setReveal({ thing: thingRequest.thing, block: "start" });
  }
  const [handledFocus, setHandledFocus] = useState(0);
  if (focusModel !== handledFocus) {
    setHandledFocus(focusModel);
    if (focusModel) {
      setThingOpen("model", true);
      setReveal({ thing: "model", block: "start" });
    }
  }
  const computerNeedsYou = computer?.needsYou ?? false;
  const [shownNeed, setShownNeed] = useState(false);
  if (computerNeedsYou !== shownNeed) {
    setShownNeed(computerNeedsYou);
    if (computerNeedsYou) setThingOpen("computer", true);
  }

  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const scroller = root?.parentElement ?? null;
  const [nameLeft, setNameLeft] = useState(false);
  useEventListener(scroller, "scroll", () =>
    setNameLeft((scroller?.scrollTop ?? 0) > NAME_LEAVES_AT),
  );
  // Coming back from a whole list lands where you left; the list starts at its top.
  const leftAt = useRef(0);
  const shownView = useRef(view);
  useLayoutEffect(() => {
    if (!scroller || shownView.current === view) return;
    shownView.current = view;
    scroller.scrollTop = view === "settings" ? leftAt.current : 0;
  }, [view, scroller]);
  // What fills this row arrives after it opens, and only then is there room to bring it to the top.
  const filled = reveal?.thing !== "abilities" || abilities.query.data !== undefined;
  useEffect(() => {
    if (reveal && filled) revealRef.current?.scrollIntoView?.({ block: reveal.block });
  }, [reveal, filled]);
  useEffect(() => {
    if (focusModel)
      revealRef.current
        ?.querySelector<HTMLElement>('[id$="-model"]')
        ?.focus({ preventScroll: true });
  }, [focusModel]);

  const row = (thing: BotThing): ThingState => ({
    ref: reveal?.thing === thing ? revealRef : undefined,
    open: open.has(thing),
    onOpenChange: (next) => {
      setThingOpen(thing, next);
      if (next) setReveal({ thing, block: "nearest" });
    },
    "data-testid": `bot-thing-${thing}`,
  });

  const canGenerateAvatar = useQuery(queries.botAvatars.generation.queryOptions()).data?.available;
  const askForPictures = () => {
    offerComposerText(
      composerDraftKey({ botId: bot.id }),
      t`Make four options for your profile picture, all at once, and show them to me. Base them on what you do. When I pick one, set it as your picture.`,
    );
    onClose?.();
  };
  const canEdit = bot.canEdit ?? true;
  const listed = view === "settings";
  const headerButtons = (
    <>
      <BotActions
        onExport={() => {
          setError(null);
          onExport().catch((err: unknown) => setError(errorText(err)));
        }}
        onShare={
          me?.templateSharingEnabled && bot.ownerId === me.userId
            ? () => setSharing(true)
            : undefined
        }
        onClear={canEdit || bot.conversationMode === "private" ? onClear : undefined}
      />
      <Button variant="floating" size="icon-lg" aria-label={t`Close panel`} onClick={onClose}>
        <X className="size-4.5" strokeWidth={1.75} />
      </Button>
    </>
  );
  return (
    <div
      ref={setRoot}
      data-testid="bot-settings"
      // Fills the panel past its bottom padding, so the list reaches the edge.
      className="-mb-[17px] flex min-h-[calc(100%+17px)] flex-col"
      style={clayVars(now.color, bot.id)}
    >
      {listed ? (
        // Buttons only while the bot is in sight, so the bar takes no room of its own.
        <div className="pointer-events-none sticky top-0 z-20 -mx-5 h-0">
          <div
            data-solid={nameLeft || undefined}
            className="flex items-center justify-end gap-2 px-5 pt-3 pb-3 *:pointer-events-auto data-solid:pointer-events-auto data-solid:border-b data-solid:border-border data-solid:bg-popover md:pt-2 md:pb-2"
          >
            {nameLeft ? (
              <span
                aria-hidden="true"
                dir="auto"
                className="me-auto min-w-0 truncate text-body-lg font-medium"
              >
                {now.name}
              </span>
            ) : null}
            {headerButtons}
          </div>
        </div>
      ) : (
        <PanelHeader>
          <Button
            variant="floating"
            size="icon-lg"
            aria-label={t`Back`}
            onClick={() => onViewChange?.("settings")}
          >
            <ChevronLeft className="size-4.5 rtl:rotate-180" strokeWidth={1.75} />
          </Button>
          <div className="text-body-lg font-medium text-foreground">
            {view === "routines" ? <Trans>Routines</Trans> : <Trans>Pages</Trans>}
          </div>
          <div className="flex items-center gap-3">{headerButtons}</div>
        </PanelHeader>
      )}
      {view === "routines" && routines ? <RoutineList {...routines} /> : null}
      {view === "pages" ? <PagesList botId={bot.id} /> : null}
      {/* Stays mounted, so drafts and open rows survive a visit elsewhere. */}
      <div
        hidden={!listed}
        data-testid="bot-profile"
        className="flex-1 flex-col [&:not([hidden])]:flex"
      >
        <BotProfileHeader
          bot={{ ...bot, color: now.color, avatarSet: now.avatarSet }}
          asleep={computer?.state === "asleep"}
          nameLength={now.name.length}
          editLook={
            <AvatarStudioPopover
              value={now.color}
              name={now.name}
              identity={bot.id}
              status={bot.status}
              className="absolute inset-0 rounded-full"
              onGenerate={canGenerateAvatar ? askForPictures : undefined}
              avatarSet={now.avatarSet}
              disabled={!canEdit}
              onChange={set.look}
            >
              <span className="block size-full" />
            </AvatarStudioPopover>
          }
          name={
            <InlineProfileField
              label={t`Name`}
              editLabel={t`Edit name`}
              value={now.name}
              maxLength={BOT_NAME_MAX_LENGTH}
              className="text-start"
              disabled={!canEdit}
              onCommit={set.name}
            />
          }
        />
        <div className="relative z-1 -mx-5 flex-1 rounded-t-3xl bg-popover pt-3 pb-5 shadow-[inset_0_1px_0_var(--clay-lip)]">
          {/* In a wide panel the rows keep a readable length. */}
          <div className="mx-auto max-w-150">
            <ComputerThing
              id={id}
              row={row("computer")}
              botId={bot.id}
              computer={computer}
              mode={now.computerMode}
              onModeChange={set.computerMode}
              canEdit={canEdit}
              limited={bot.access === "selected"}
            />
            <WorkThing
              id={id}
              row={row("work")}
              botId={bot.id}
              conversationMode={bot.conversationMode}
              routineCount={routines?.routines.length}
              dailyCheckIns={now.dailyCheckIns}
              onDailyCheckInsChange={set.dailyCheckIns}
              canEdit={canEdit}
              onOpenFiles={onOpenFiles}
              onOpenPages={() => {
                leftAt.current = scroller?.scrollTop ?? 0;
                onViewChange?.("pages");
              }}
            />
            <InstructionsThing row={row("instructions")} bot={bot} canEdit={canEdit} />
            <ModelThing
              id={id}
              row={row("model")}
              model={draft.model}
              canEdit={canEdit}
              onConnectProvider={onConnectProvider}
            />
            <RepliesThing
              id={id}
              row={row("replies")}
              botId={bot.id}
              now={now}
              set={set}
              canEdit={canEdit}
            />
            <AbilitiesThing row={row("abilities")} botId={bot.id} abilities={abilities} />
            <MemoryThing
              row={row("memory")}
              botId={bot.id}
              privateChats={bot.conversationMode === "private"}
              canEdit={canEdit}
            />
            <PeopleThing
              id={id}
              row={row("people")}
              bot={bot}
              name={now.name}
              conversationMode={now.conversationMode}
              onConversationModeChange={setAskMode}
              onUseOwnComputer={canEdit ? () => set.computerMode("dedicated") : undefined}
            />
            <OtherBotsThing id={id} row={row("bots")} now={now} set={set} canEdit={canEdit} />
          </div>
        </div>
      </div>
      {askMode ? (
        <ConversationModeConfirm
          next={askMode}
          onCancel={() => setAskMode(null)}
          onConfirm={() => {
            setAskMode(null);
            set.conversationMode(askMode);
          }}
        />
      ) : null}
      {/* Stays in sight wherever the panel is scrolled, since every change saves at once. */}
      {error ? (
        <p
          role="alert"
          className="sticky bottom-3 z-20 mt-2 mb-3 rounded-xl border border-border bg-popover px-3 py-2 text-body-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {sharing ? (
        <Suspense fallback={null}>
          <ShareBotTemplateDialog botId={bot.id} onClose={() => setSharing(false)} />
        </Suspense>
      ) : null}
    </div>
  );
}
