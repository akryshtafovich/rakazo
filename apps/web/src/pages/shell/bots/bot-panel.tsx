import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type {
  Bot,
  BotAvatarSet,
  ComputerMode,
  ConversationMode,
  ModelCatalogEntry,
  ReplyMode,
  ThinkingLevel,
} from "@rakazo/contracts";
import { BOT_NAME_MAX_LENGTH, isBuiltinToolName, resolveBotAvatarSet } from "@rakazo/contracts";
import { botModelKey, botModelState, composerDraftKey } from "@rakazo/core";
import { localizeModelEntry } from "@rakazo/i18n/model-provider";
import {
  Button,
  clayVars,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, MoreHorizontal, Plus, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { BotEmailAddressField } from "../../../components/BotEmailAddressField";
import { ComputerHomeVersions } from "../../../components/computers/ComputerHomeVersions";
import { ErrorBoundary, lazyOverlay, SectionLoadFailed } from "../../../components/ErrorBoundary";
import { PagesList } from "../../../components/pages/PagesList";
import { botProfilePatch } from "../../../lib/bots/bot-profile-patch";
import { offerComposerText } from "../../../lib/composer/composer-draft";
import { lazyComponent } from "../../../lib/platform/preload-recovery";
import { useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { useMemberLimits } from "../../../lib/spaces/space-policy";
import { useLab } from "../../../lib/use-lab";
import { ROUTINE_PREVIEW_COUNT, RoutineList } from "../../routines/RoutineList";
import { PanelHeader } from "../panel-header";
import type { BotPanelView } from "../right-panel-state";
import { AvatarStudioPopover } from "./avatar-studio-popover";
import { BotAccessSection } from "./bot-access-section";
import { BotFiles } from "./bot-files";
import { BotOnEdge, BotProfileHeader } from "./bot-profile-header";
import { BotSettingTiles } from "./bot-setting-tiles";
import {
  ConversationModeConfirm,
  DescriptionGroup,
  ModelRow,
  PanelSection,
  SettingsCard,
  SwitchRow,
  ToolsGroup,
} from "./bot-settings-sections";
import type { BotSettingPage } from "./bot-settings-sheet";
import {
  BotSettingPageTitle,
  InstructionsCard,
  MemorySize,
  SettingPageRow,
  VoiceList,
} from "./bot-settings-sheet";
import { BrowserRoutingSetting } from "./browser-routing-setting";
import { InlineProfileField } from "./inline-profile-field";
import { InstructionSettings } from "./instruction-settings";
import { MemorySuggestionsSection } from "./memory-suggestions-section";
import { useBotTiles } from "./use-bot-tiles";

const ScratchpadSection = lazyComponent(() =>
  import("../../space/ScratchpadSection").then((module) => module.ScratchpadSection),
);

const KnowledgeSection = lazyComponent(() =>
  import("../../space/KnowledgeSection").then((module) => module.KnowledgeSection),
);
const ShareBotTemplateDialog = lazyOverlay(() =>
  import("../../../components/bot-templates/share-bot-template-dialog").then(
    (module) => module.ShareBotTemplateDialog,
  ),
);

/** The fields saved together as soon as one changes, in the order their saved snapshot keeps them. */
function advancedValues(bot: Bot) {
  return [
    botModelKey(bot),
    bot.thinkingLevel ?? "",
    bot.computerMode,
    bot.autoSpeak,
    bot.voiceId ?? "",
  ] as const;
}

/**
 * A bot's panel: what it is at now (computer, open work, routines, files), and its settings on one
 * sheet, with a page of its own for each setting that needs the room.
 */
export function BotSettings({
  bot,
  view = "settings",
  onViewChange,
  onClose,
  computer,
  computerAsleep = false,
  onOpenFiles,
  routines,
  onSave,
  onExport,
  onClear,
  onConnectProvider,
  focusModel = 0,
}: {
  bot: Bot;
  view?: BotPanelView;
  onViewChange?: (view: BotPanelView) => void;
  onClose?: () => void;
  computer?: ReactNode;
  computerAsleep?: boolean;
  onOpenFiles?: (path: string) => void;
  routines?: Omit<ComponentProps<typeof RoutineList>, "preview">;
  focusModel?: number;
  onSave: (patch: {
    name?: string;
    description?: string;
    instructions?: string;
    color?: string;
    avatarSet?: BotAvatarSet;
    notifyOnFinish?: boolean;
    computerMode?: ComputerMode;
    autoSpeak?: boolean;
    fleetManagement?: boolean;
    crossSpaceCommunication?: boolean;
    dailyCheckIns?: boolean;
    replyMode?: ReplyMode;
    conversationMode?: ConversationMode;
    voiceId?: string | null;
    modelProvider?: string | null;
    modelId?: string | null;
    thinkingLevel?: ThinkingLevel | null;
    disabledBuiltinTools?: string[];
  }) => Promise<void>;
  onExport: () => Promise<void>;
  onClear: () => void;
  /** Opens Settings → Models directly on a local CLI provider's setup form. */
  onConnectProvider?: (provider: string) => void;
}) {
  const { t } = useLingui();
  const ids = useId();
  const modelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inSettings = view === "options";
  const [openPage, setOpenPage] = useState<BotSettingPage | null>(null);
  const page = inSettings ? openPage : null;
  if (!inSettings && openPage) setOpenPage(null);
  // Coming back from a page or a whole list lands where you left; a tab starts at its top.
  const place = page ?? view;
  const shownPlace = useRef<string>(place);
  const leftAt = useRef(0);
  useLayoutEffect(() => {
    const scroller = rootRef.current?.parentElement;
    const from = shownPlace.current;
    if (!scroller || from === place) return;
    shownPlace.current = place;
    const tabs = ["settings", "options"];
    scroller.scrollTop = tabs.includes(place) && !tabs.includes(from) ? leftAt.current : 0;
  }, [place]);
  // A model deep link opens the settings on the model.
  useEffect(() => {
    if (!inSettings || !focusModel) return;
    modelRef.current?.scrollIntoView?.({ block: "nearest" });
    modelRef.current?.querySelector<HTMLElement>('[id$="-model"]')?.focus();
  }, [inSettings, focusModel]);
  function openView(next: BotPanelView) {
    leftAt.current = rootRef.current?.parentElement?.scrollTop ?? 0;
    onViewChange?.(next);
  }
  function openSetting(next: BotSettingPage) {
    leftAt.current = rootRef.current?.parentElement?.scrollTop ?? 0;
    setOpenPage(next);
  }
  const [name, setName] = useState(bot.name);
  const savedNameRef = useRef(bot.name);
  const [description, setDescription] = useState(bot.description);
  // A roster refresh can skip replacing bots while a reorder is in flight, so
  // this prop keeps the description from when the panel opened. Later saves
  // compare against the description last saved here; otherwise a model or
  // voice change treats that stale text as an edit and overwrites instructions.
  const savedDescriptionRef = useRef(bot.description ?? "");
  const [color, setColor] = useState(bot.color);
  const [avatarSet, setAvatarSet] = useState(() => resolveBotAvatarSet(bot.avatarSet));
  const [notifyOnFinish, setNotifyOnFinish] = useState(bot.notifyOnFinish ?? true);
  const acceptedAutomatic = useRef({
    color: bot.color,
    avatarSet: resolveBotAvatarSet(bot.avatarSet),
    notifyOnFinish: bot.notifyOnFinish ?? true,
  });
  const automaticRevision = useRef({ color: 0, avatarSet: 0, notifyOnFinish: 0 });
  const [computerMode, setComputerMode] = useState(bot.computerMode);
  const [autoSpeak, setAutoSpeak] = useState(bot.autoSpeak);
  const [crossSpaceCommunication, setCrossSpaceCommunication] = useState(
    bot.crossSpaceCommunication ?? true,
  );
  useEffect(
    () => setCrossSpaceCommunication(bot.crossSpaceCommunication ?? true),
    [bot.crossSpaceCommunication],
  );
  const [dailyCheckIns, setDailyCheckIns] = useState(bot.dailyCheckIns ?? true);
  useEffect(() => setDailyCheckIns(bot.dailyCheckIns ?? true), [bot.dailyCheckIns]);
  const [fleetManagement, setFleetManagement] = useState(bot.fleetManagement);
  useEffect(() => setFleetManagement(bot.fleetManagement), [bot.fleetManagement]);
  const briefUpdatesLab = useLab("brief_updates");
  const [replyMode, setReplyMode] = useState(bot.replyMode);
  useEffect(() => setReplyMode(bot.replyMode), [bot.replyMode]);
  const [conversationMode, setConversationMode] = useState(bot.conversationMode);
  useEffect(() => setConversationMode(bot.conversationMode), [bot.conversationMode]);
  // Short texts are a lab; a bot that already answers so can still be switched back, and the tile
  // stays once shown.
  const [shortTexts, setShortTexts] = useState(false);
  if (!shortTexts && (briefUpdatesLab || bot.replyMode === "messages")) setShortTexts(true);
  const [askMode, setAskMode] = useState<ConversationMode | null>(null);
  const [sharing, setSharing] = useState(false);
  const [claimingEmail, setClaimingEmail] = useState(false);
  const [voiceId, setVoiceId] = useState(bot.voiceId ?? "");
  const [modelKey, setModelKey] = useState(botModelKey(bot));
  const [thinkingLevel, setThinkingLevel] = useState(bot.thinkingLevel ?? "");
  const [disabledBuiltinTools, setDisabledBuiltinTools] = useState<string[]>(
    bot.disabledBuiltinTools ?? [],
  );
  // The list on screen is updated before the save returns. This stays on the
  // last list the server accepted so a rejection can undo that preview.
  const persistedDisabledToolsRef = useRef(disabledBuiltinTools);
  const serverDisabledToolsRef = useRef(disabledBuiltinTools);
  const pendingSavesRef = useRef(0);
  useEffect(() => {
    const next = bot.disabledBuiltinTools ?? [];
    if (serverDisabledToolsRef.current === next) return;
    serverDisabledToolsRef.current = next;
    persistedDisabledToolsRef.current = next;
    if (pendingSavesRef.current === 0) setDisabledBuiltinTools(next);
  }, [bot.disabledBuiltinTools]);
  // Shared with the model and voice settings, so a revisit paints at once and refreshes behind.
  const queries = useSpaceQueries();
  const refresh = { refetchOnMount: "always" } as const;
  const voices = useQuery({ ...queries.voice.voices.queryOptions({ input: {} }), ...refresh }).data;
  const credentialsQuery = useQuery({ ...queries.models.credentials.queryOptions(), ...refresh });
  const catalogQuery = useQuery({ ...queries.models.list.queryOptions(), ...refresh });
  const meQuery = useQuery({ ...queries.me.queryOptions(), ...refresh });
  const credentials = credentialsQuery.data ?? NO_CREDENTIALS;
  const catalog = catalogQuery.data ?? NO_CATALOG;
  const me = meQuery.data ?? null;
  // A failed catalog load must not clear an existing thinkingLevel override on save.
  const modelMetaReady =
    credentialsQuery.data !== undefined &&
    catalogQuery.data !== undefined &&
    meQuery.data !== undefined;
  const [saving, setSaving] = useState(false);
  const [savedAdvanced, setSavedAdvanced] = useState(() => JSON.stringify(advancedValues(bot)));
  const advancedSnapshot = JSON.stringify([
    modelKey,
    thinkingLevel,
    computerMode,
    autoSpeak,
    voiceId,
  ]);
  const [error, setError] = useState<string | null>(null);
  const saveQueueRef = useRef(Promise.resolve());
  const executeSaveRef = useRef<
    (
      patchOverrides?: {
        name?: string;
        description?: string;
        color?: string;
        avatarSet?: BotAvatarSet;
        notifyOnFinish?: boolean;
        fleetManagement?: boolean;
        crossSpaceCommunication?: boolean;
        dailyCheckIns?: boolean;
        replyMode?: ReplyMode;
        disabledBuiltinTools?: string[];
        baseDisabledBuiltinTools?: string[];
      },
      revisions?: { color: number; avatarSet: number; notifyOnFinish: number },
    ) => Promise<void>
  >(async () => undefined);
  // The panel can open on a cached bot. When a newer copy arrives, every field not edited since
  // follows it, so a later save does not send the cached values back over it. A copy that is not
  // newer (a roster read from before a save) is ignored.
  const shownBotRef = useRef(bot);
  useEffect(() => {
    if (bot.updatedAt <= shownBotRef.current.updatedAt) return;
    shownBotRef.current = bot;
    if (name.trim() === savedNameRef.current.trim()) setName(bot.name);
    savedNameRef.current = bot.name;
    if (description.trim() === savedDescriptionRef.current) setDescription(bot.description);
    savedDescriptionRef.current = bot.description ?? "";
    const accepted = acceptedAutomatic.current;
    const nextNotify = bot.notifyOnFinish ?? true;
    if (color === accepted.color) setColor(bot.color);
    const nextAvatarSet = resolveBotAvatarSet(bot.avatarSet);
    if (avatarSet === accepted.avatarSet) setAvatarSet(nextAvatarSet);
    if (notifyOnFinish === accepted.notifyOnFinish) setNotifyOnFinish(nextNotify);
    acceptedAutomatic.current = {
      color: bot.color,
      avatarSet: nextAvatarSet,
      notifyOnFinish: nextNotify,
    };
    const saved = JSON.parse(savedAdvanced) as unknown[];
    const next = advancedValues(bot);
    if (modelKey === saved[0]) setModelKey(next[0]);
    if (thinkingLevel === saved[1]) setThinkingLevel(next[1]);
    if (computerMode === saved[2]) setComputerMode(next[2]);
    if (autoSpeak === saved[3]) setAutoSpeak(next[3]);
    if (voiceId === saved[4]) setVoiceId(next[4]);
    setSavedAdvanced(JSON.stringify(next));
  }, [bot]);

  const {
    selectedModel,
    shownKey,
    choices: modelChoices,
    connectableCliProviders,
    thinkingLevels: thinkingOptions,
    defaultThinkingLevel,
    pickedModelKey,
    savedThinkingLevel,
  } = botModelState({
    credentials,
    catalog: catalog.map(localizeModelEntry),
    me,
    modelKey,
  });
  const lockedModel = useMemberLimits().model;
  const lockedModelLabel = lockedModel
    ? (catalog
        .map(localizeModelEntry)
        .find(
          (entry) => entry.provider === lockedModel.provider && entry.id === lockedModel.modelId,
        )?.label ?? lockedModel.modelId)
    : undefined;

  async function executeSave(
    patchOverrides?: {
      name?: string;
      description?: string;
      color?: string;
      avatarSet?: BotAvatarSet;
      notifyOnFinish?: boolean;
      fleetManagement?: boolean;
      crossSpaceCommunication?: boolean;
      dailyCheckIns?: boolean;
      replyMode?: ReplyMode;
      conversationMode?: ConversationMode;
      disabledBuiltinTools?: string[];
      baseDisabledBuiltinTools?: string[];
    },
    revisions?: { color: number; avatarSet: number; notifyOnFinish: number },
  ) {
    try {
      setSaving(true);
      setError(null);
      if (patchOverrides?.crossSpaceCommunication !== undefined) {
        await onSave({ crossSpaceCommunication: patchOverrides.crossSpaceCommunication });
        return;
      }
      if (patchOverrides?.dailyCheckIns !== undefined) {
        await onSave({ dailyCheckIns: patchOverrides.dailyCheckIns });
        return;
      }
      if (patchOverrides?.fleetManagement !== undefined) {
        await onSave({ fleetManagement: patchOverrides.fleetManagement });
        return;
      }
      if (patchOverrides?.replyMode !== undefined) {
        await onSave({ replyMode: patchOverrides.replyMode });
        return;
      }
      if (patchOverrides?.conversationMode !== undefined) {
        await onSave({ conversationMode: patchOverrides.conversationMode });
        return;
      }
      const selected = selectedModel;
      const nextName = (patchOverrides?.name !== undefined ? patchOverrides.name : name).trim();
      const nextDescription = (
        patchOverrides?.description !== undefined ? patchOverrides.description : description
      ).trim();
      const nextColor = patchOverrides?.color !== undefined ? patchOverrides.color : color;
      const nextAvatarSet = patchOverrides?.avatarSet ?? avatarSet;
      const nextNotify =
        patchOverrides?.notifyOnFinish !== undefined
          ? patchOverrides.notifyOnFinish
          : notifyOnFinish;

      if (nextName) setName(nextName);
      setDescription(nextDescription);
      const patch = {
        ...(nextName && nextName !== savedNameRef.current.trim() ? { name: nextName } : {}),
        // Keep untouched profile fields off the wire.
        ...botProfilePatch(savedDescriptionRef.current, nextDescription),
        // Unchanged color stays off the wire so a legacy named value cannot fail a name save.
        ...(nextColor !== acceptedAutomatic.current.color ? { color: nextColor } : {}),
        ...(patchOverrides?.avatarSet !== undefined ||
        nextAvatarSet !== acceptedAutomatic.current.avatarSet
          ? { avatarSet: nextAvatarSet }
          : {}),
        notifyOnFinish: nextNotify,
        computerMode,
        autoSpeak,
        voiceId: voiceId || null,
        // A model the Space locks is not the bot's to change.
        ...(lockedModel
          ? {}
          : {
              modelProvider: selected?.provider ?? null,
              modelId: selected?.modelId ?? null,
              modelCredentialId: selected?.credentialId ?? null,
              ...(modelMetaReady &&
              (thinkingOptions.length > 0 ||
                (selected?.provider ?? null) !== bot.modelProvider ||
                (selected?.modelId ?? null) !== bot.modelId ||
                (selected?.credentialId ?? null) !== (bot.modelCredentialId ?? null))
                ? {
                    thinkingLevel: thinkingOptions.length
                      ? ((thinkingLevel || null) as ThinkingLevel | null)
                      : null,
                  }
                : {}),
            }),
      };
      const requestedTools = patchOverrides?.disabledBuiltinTools;
      const baseTools = patchOverrides?.baseDisabledBuiltinTools ?? [];
      // Preserve this edit's additions/removals against any refreshed server list.
      // Retry if a refresh arrives while the request is in flight.
      for (;;) {
        const serverTools = serverDisabledToolsRef.current;
        const nextTools =
          requestedTools === undefined
            ? undefined
            : [
                ...persistedDisabledToolsRef.current.filter(
                  (name) => !baseTools.includes(name) || requestedTools.includes(name),
                ),
                ...requestedTools.filter(
                  (name) =>
                    !baseTools.includes(name) && !persistedDisabledToolsRef.current.includes(name),
                ),
              ];
        // Unrelated saves omit the list, preserving changes from other sessions.
        await onSave({
          ...patch,
          ...(nextTools !== undefined ? { disabledBuiltinTools: nextTools } : {}),
        });
        if (nextTools === undefined) break;
        if (
          serverTools !== serverDisabledToolsRef.current &&
          !sameStringList(nextTools, serverDisabledToolsRef.current)
        )
          continue;
        persistedDisabledToolsRef.current = nextTools;
        break;
      }
      acceptedAutomatic.current = {
        color: nextColor,
        avatarSet: nextAvatarSet,
        notifyOnFinish: nextNotify,
      };
      if (nextName) savedNameRef.current = nextName;
      savedDescriptionRef.current = nextDescription;
      setSavedAdvanced(JSON.stringify([modelKey, thinkingLevel, computerMode, autoSpeak, voiceId]));
    } catch (err) {
      if (
        patchOverrides?.color !== undefined &&
        revisions?.color === automaticRevision.current.color
      )
        setColor(acceptedAutomatic.current.color);
      if (
        patchOverrides?.avatarSet !== undefined &&
        revisions?.avatarSet === automaticRevision.current.avatarSet
      )
        setAvatarSet(acceptedAutomatic.current.avatarSet);
      if (
        patchOverrides?.notifyOnFinish !== undefined &&
        revisions?.notifyOnFinish === automaticRevision.current.notifyOnFinish
      )
        setNotifyOnFinish(acceptedAutomatic.current.notifyOnFinish);
      if (patchOverrides?.crossSpaceCommunication !== undefined)
        setCrossSpaceCommunication(!patchOverrides.crossSpaceCommunication);
      if (patchOverrides?.dailyCheckIns !== undefined)
        setDailyCheckIns(!patchOverrides.dailyCheckIns);
      if (patchOverrides?.fleetManagement !== undefined)
        setFleetManagement(!patchOverrides.fleetManagement);
      if (patchOverrides?.replyMode !== undefined)
        setReplyMode(patchOverrides.replyMode === "messages" ? "chat" : "messages");
      if (patchOverrides?.conversationMode !== undefined)
        setConversationMode(patchOverrides.conversationMode === "private" ? "shared" : "private");
      // A refused model, computer or voice change goes back to what the server still holds.
      if (!patchOverrides) {
        const saved = JSON.parse(savedAdvanced) as ReturnType<typeof advancedValues>;
        setModelKey(saved[0]);
        setThinkingLevel(saved[1]);
        setComputerMode(saved[2]);
        setAutoSpeak(saved[3]);
        setVoiceId(saved[4]);
      }
      setError(errorText(err, t`Could not save`));
    } finally {
      pendingSavesRef.current -= 1;
      if (pendingSavesRef.current === 0) {
        setDisabledBuiltinTools([...persistedDisabledToolsRef.current]);
      }
      setSaving(pendingSavesRef.current > 0);
    }
  }
  executeSaveRef.current = executeSave;

  function disableBuiltinTool(raw: string) {
    const name = raw.trim();
    if (!name) return;
    if (!isBuiltinToolName(name)) return;
    setError(null);
    if (disabledBuiltinTools.includes(name)) return;
    const next = [...disabledBuiltinTools, name];
    setDisabledBuiltinTools(next);
    void enqueueSave({ disabledBuiltinTools: next });
  }

  function enqueueSave(patchOverrides?: {
    name?: string;
    description?: string;
    color?: string;
    avatarSet?: BotAvatarSet;
    notifyOnFinish?: boolean;
    fleetManagement?: boolean;
    crossSpaceCommunication?: boolean;
    dailyCheckIns?: boolean;
    replyMode?: ReplyMode;
    conversationMode?: ConversationMode;
    disabledBuiltinTools?: string[];
  }) {
    // Serialize full-object auto-saves so an older in-flight request cannot
    // finish after a newer one and clobber fields. Always call through a ref so
    // queued work reads the latest field values, not a stale render closure.
    pendingSavesRef.current += 1;
    if (patchOverrides?.color !== undefined) automaticRevision.current.color += 1;
    if (patchOverrides?.avatarSet !== undefined) automaticRevision.current.avatarSet += 1;
    if (patchOverrides?.notifyOnFinish !== undefined) automaticRevision.current.notifyOnFinish += 1;
    const revisions = { ...automaticRevision.current };
    const queuedPatch =
      patchOverrides?.disabledBuiltinTools === undefined
        ? patchOverrides
        : {
            ...patchOverrides,
            baseDisabledBuiltinTools: [...persistedDisabledToolsRef.current],
          };
    saveQueueRef.current = saveQueueRef.current
      .catch(() => undefined)
      .then(() => executeSaveRef.current(queuedPatch, revisions));
    return saveQueueRef.current;
  }

  // The model, thinking level, computer and voice save as soon as one of them changes.
  useEffect(() => {
    if (advancedSnapshot !== savedAdvanced) void enqueueSave();
  }, [advancedSnapshot]);

  const email = useQuery(queries.bots.emailAddress.queryOptions({ input: { botId: bot.id } })).data;
  const canGenerateAvatar = useQuery(queries.botAvatars.generation.queryOptions()).data?.available;
  const askForPictures = () => {
    offerComposerText(
      composerDraftKey({ botId: bot.id }),
      t`Make four options for your profile picture, all at once, and show them to me. Base them on what you do. When I pick one, set it as your picture.`,
    );
    onClose?.();
  };
  const routineCount = routines?.routines.length ?? 0;
  const headerButtons = (
    <Button variant="floating" size="icon-lg" aria-label={t`Close panel`} onClick={onClose}>
      <X className="size-4.5" strokeWidth={1.75} />
    </Button>
  );

  const canEdit = bot.canEdit ?? true;
  const canManageAccess = bot.canManageAccess ?? false;
  const tiles = useBotTiles({
    ids,
    bot,
    voices,
    canEdit,
    shortTexts,
    now: {
      notifyOnFinish,
      replyMode,
      autoSpeak,
      voiceId,
      dailyCheckIns,
      computerMode,
      conversationMode,
    },
    set: {
      notifyOnFinish: (next) => {
        setNotifyOnFinish(next);
        void enqueueSave({ notifyOnFinish: next });
      },
      replyMode: (next) => {
        setReplyMode(next);
        void enqueueSave({ replyMode: next });
      },
      autoSpeak: setAutoSpeak,
      dailyCheckIns: (next) => {
        setDailyCheckIns(next);
        void enqueueSave({ dailyCheckIns: next });
      },
      computerMode: setComputerMode,
      conversationMode: setAskMode,
    },
    onChooseVoice: () => openSetting("voice"),
  });
  const look = { ...bot, color, avatarSet };
  return (
    <div
      ref={rootRef}
      data-testid="bot-settings"
      // Fills the panel past its bottom padding, so the settings sheet reaches the edge.
      className="-mb-[17px] flex min-h-[calc(100%+17px)] flex-col"
      style={clayVars(color, bot.id)}
    >
      {page || view === "routines" || view === "pages" ? (
        <PanelHeader>
          <Button
            variant="floating"
            size="icon-lg"
            aria-label={t`Back`}
            onClick={() => (page ? setOpenPage(null) : onViewChange?.("settings"))}
          >
            <ChevronLeft className="size-4.5 rtl:rotate-180" strokeWidth={1.75} />
          </Button>
          <div className="text-body-lg font-medium text-foreground">
            {page ? (
              <BotSettingPageTitle page={page} />
            ) : view === "routines" ? (
              <Trans>Routines</Trans>
            ) : (
              <Trans>Pages</Trans>
            )}
          </div>
          <div className="flex items-center gap-3">
            {page ? <BotOnEdge bot={look} asleep={computerAsleep} /> : null}
            {headerButtons}
          </div>
        </PanelHeader>
      ) : (
        // Buttons only, over the bot: the bar takes no room of its own.
        <div className="sticky top-0 z-20 h-0">
          <div className="flex justify-end gap-2 pt-3 md:pt-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="floating" size="icon-lg" aria-label={t`More actions`} />}
              >
                <MoreHorizontal className="size-4.5" strokeWidth={1.75} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {email && !email.address && !claimingEmail ? (
                  <DropdownMenuItem
                    onClick={() => {
                      setClaimingEmail(true);
                      if (inSettings) onViewChange?.("settings");
                    }}
                  >
                    <Trans>Get an email address</Trans>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem
                  onClick={() => {
                    setError(null);
                    onExport().catch((err: unknown) => setError(errorText(err)));
                  }}
                >
                  <Trans>Export</Trans>
                </DropdownMenuItem>
                {me?.templateSharingEnabled && bot.ownerId === me.userId ? (
                  <DropdownMenuItem onClick={() => setSharing(true)}>
                    <Trans>Share as template</Trans>
                  </DropdownMenuItem>
                ) : null}
                {canEdit || bot.conversationMode === "private" ? (
                  <DropdownMenuItem variant="destructive" onClick={onClear}>
                    <Trans>Clear conversation</Trans>
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            {headerButtons}
          </div>
        </div>
      )}
      {view === "routines" && routines ? <RoutineList {...routines} /> : null}
      {view === "pages" ? <PagesList botId={bot.id} /> : null}
      <div hidden={Boolean(page) || view === "routines" || view === "pages"}>
        <BotProfileHeader
          bot={look}
          tab={inSettings ? "options" : "settings"}
          onTabChange={(next) => onViewChange?.(next)}
          asleep={computerAsleep}
          nameLength={name.length}
          editLook={
            <AvatarStudioPopover
              value={color}
              identity={bot.id}
              status={bot.status}
              className="absolute inset-0 rounded-full"
              onGenerate={canGenerateAvatar ? askForPictures : undefined}
              avatarSet={avatarSet}
              disabled={!canEdit}
              onChange={(newColor, nextAvatarSet) => {
                setColor(newColor);
                if (nextAvatarSet !== undefined) setAvatarSet(nextAvatarSet);
                void enqueueSave({
                  color: newColor,
                  ...(nextAvatarSet !== undefined ? { avatarSet: nextAvatarSet } : {}),
                });
              }}
            >
              <span className="block size-full" />
            </AvatarStudioPopover>
          }
          name={
            <InlineProfileField
              label={t`Name`}
              editLabel={t`Edit name`}
              value={name}
              maxLength={BOT_NAME_MAX_LENGTH}
              className="-mx-2 text-start"
              disabled={!canEdit}
              onCommit={(value) => {
                if (!value.trim()) return;
                setName(value.trim());
                void enqueueSave({ name: value });
              }}
            />
          }
        />
      </div>
      {/* Stays mounted so drafts and the open sections survive a visit elsewhere. */}
      <div
        hidden={view !== "settings"}
        data-testid="bot-profile"
        className="relative z-1 pb-[17px] [&>*:not(:first-child)]:mt-6 [&>*:first-child]:mt-0"
      >
        {computer ? <div>{computer}</div> : null}
        {email && (email.address || claimingEmail) ? (
          <div data-testid="bot-email">
            <BotEmailAddressField
              bot={{ id: bot.id, name }}
              domain={email.domain}
              address={email.address}
            />
          </div>
        ) : null}
        <ErrorBoundary fallback={<SectionLoadFailed />}>
          <Suspense fallback={null}>
            <ScratchpadSection botId={bot.id} conversationMode={bot.conversationMode} />
          </Suspense>
        </ErrorBoundary>
        <MemorySuggestionsSection key={bot.id} botId={bot.id} />
        {routines ? (
          <PanelSection
            label={
              routineCount > ROUTINE_PREVIEW_COUNT ? (
                <button
                  type="button"
                  onClick={() => openView("routines")}
                  className="flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trans>Routines</Trans>
                  <ChevronRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
                </button>
              ) : (
                <Trans>Routines</Trans>
              )
            }
            action={
              routineCount > 0 && canEdit ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  data-testid="routine-create-button"
                  aria-label={t`Create routine`}
                  onClick={routines.onCreate}
                >
                  <Plus className="size-4" />
                </Button>
              ) : null
            }
          >
            <RoutineList {...routines} preview />
          </PanelSection>
        ) : null}
        {onOpenFiles ? <BotFiles botId={bot.id} onOpen={onOpenFiles} /> : null}
        <PagesList botId={bot.id} preview={{ onOpenAll: () => openView("pages") }} />
      </div>
      {/* Stays mounted so an instructions or description draft survives a step back. */}
      <div
        hidden={!inSettings}
        data-testid="bot-settings-options"
        className="relative z-1 -mx-5 flex-1 rounded-t-3xl bg-popover px-4 pt-4 pb-5 shadow-[inset_0_1px_0_var(--clay-lip)]"
      >
        <div hidden={page !== null} className="space-y-3">
          <InstructionsCard bot={bot} onOpen={() => openSetting("instructions")} />
          <div className="space-y-1.5 rounded-[18px] bg-background p-1">
            <ModelRow
              ids={ids}
              containerRef={modelRef}
              locked={lockedModelLabel}
              choices={modelChoices}
              connectProviders={connectableCliProviders}
              onConnectProvider={onConnectProvider}
              value={shownKey}
              onModelChange={(key) => {
                const picked = pickedModelKey(key);
                if (picked === undefined) return;
                setModelKey(picked);
                setThinkingLevel("");
              }}
              thinkingOptions={thinkingOptions}
              thinkingLevel={(thinkingLevel || defaultThinkingLevel) as ThinkingLevel}
              onThinkingLevelChange={(level) =>
                setThinkingLevel(savedThinkingLevel(level as ThinkingLevel) ?? "")
              }
              disabled={!canEdit}
            />
          </div>
          <BotSettingTiles tiles={tiles} />
          <nav aria-label={t`More settings`} className="divide-y divide-border">
            {canManageAccess ? (
              <SettingPageRow
                page="people"
                value={bot.access === "selected" ? t`Selected people` : t`Everyone in Space`}
                onOpen={openSetting}
              />
            ) : null}
            <SettingPageRow
              page="memory"
              // Read only once the settings are open.
              value={inSettings ? <MemorySize botId={bot.id} /> : null}
              onOpen={openSetting}
            />
            <SettingPageRow
              page="tools"
              value={
                disabledBuiltinTools.length
                  ? t`${plural(disabledBuiltinTools.length, { one: "# off", other: "# off" })}`
                  : t`All on`
              }
              onOpen={openSetting}
            />
            <SettingPageRow
              page="bots"
              value={description.trim() || t`No description`}
              onOpen={openSetting}
            />
            {/* Read only once the settings are open: listing versions reads object storage. */}
            {inSettings ? (
              <div className="divide-y divide-border px-1 empty:hidden">
                <ComputerHomeVersions botId={bot.id} />
                <BrowserRoutingSetting key={bot.id} botId={bot.id} />
              </div>
            ) : null}
          </nav>
        </div>
        <div hidden={page !== "instructions"}>
          <InstructionSettings key={bot.id} bot={bot} canEdit={canEdit} />
        </div>
        {page === "people" ? (
          <BotAccessSection
            botId={bot.id}
            refreshKey={`${bot.computerMode ?? ""}:${bot.updatedAt}`}
            privateChats={bot.conversationMode === "private"}
            onUseOwnComputer={canEdit ? () => setComputerMode("dedicated") : undefined}
          />
        ) : null}
        {page === "memory" ? (
          <div className="[&>*:first-child]:mt-0">
            <ErrorBoundary fallback={<SectionLoadFailed />}>
              <Suspense fallback={null}>
                <KnowledgeSection
                  botId={bot.id}
                  privateChats={bot.conversationMode === "private"}
                  canEditBotMemory={canEdit}
                  titled
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        ) : null}
        <div hidden={page !== "tools"}>
          <ToolsGroup
            ids={ids}
            disabledBuiltinTools={disabledBuiltinTools}
            disabled={!canEdit}
            onDisable={disableBuiltinTool}
            onEnable={(toolName) => {
              const next = disabledBuiltinTools.filter((entry) => entry !== toolName);
              setDisabledBuiltinTools(next);
              void enqueueSave({ disabledBuiltinTools: next });
            }}
          />
        </div>
        <div hidden={page !== "bots"} className="space-y-6">
          <DescriptionGroup
            ids={ids}
            description={description}
            onDescriptionChange={setDescription}
            onCommit={() => void enqueueSave()}
            disabled={!canEdit}
          />
          <SettingsCard>
            <SwitchRow
              id={`${ids}-cross-space`}
              label={<Trans>Allow cross-space bot communication</Trans>}
              checked={crossSpaceCommunication}
              disabled={saving || !canEdit}
              onChange={(checked) => {
                setCrossSpaceCommunication(checked);
                void enqueueSave({ crossSpaceCommunication: checked });
              }}
            />
            <SwitchRow
              id={`${ids}-fleet-management`}
              label={<Trans>Manage other bots</Trans>}
              checked={fleetManagement}
              disabled={saving || !canEdit}
              onChange={(checked) => {
                setFleetManagement(checked);
                void enqueueSave({ fleetManagement: checked });
              }}
            />
          </SettingsCard>
        </div>
        {page === "voice" && voices ? (
          <VoiceList
            voices={voices}
            voiceId={voiceId}
            disabled={!canEdit}
            onVoiceIdChange={setVoiceId}
          />
        ) : null}
      </div>
      {askMode ? (
        <ConversationModeConfirm
          next={askMode}
          onCancel={() => setAskMode(null)}
          onConfirm={() => {
            setAskMode(null);
            setConversationMode(askMode);
            void enqueueSave({ conversationMode: askMode });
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

const NO_CREDENTIALS: never[] = [];
const NO_CATALOG: ModelCatalogEntry[] = [];

function sameStringList(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((entry, index) => entry === right[index]);
}
