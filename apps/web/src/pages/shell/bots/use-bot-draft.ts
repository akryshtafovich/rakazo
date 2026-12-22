import { useLingui } from "@lingui/react/macro";
import type {
  Bot,
  BotAvatarSet,
  ComputerMode,
  ConversationMode,
  ModelCatalogEntry,
  ReplyMode,
  ThinkingLevel,
} from "@rakazo/contracts";
import { resolveBotAvatarSet } from "@rakazo/contracts";
import { botModelKey, botModelState } from "@rakazo/core";
import { localizeModelEntry } from "@rakazo/i18n/model-provider";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { botProfilePatch } from "../../../lib/bots/bot-profile-patch";
import { useSpaceQueries } from "../../../lib/query/query";
import { errorText } from "../../../lib/query/user-error";
import { useMemberLimits } from "../../../lib/spaces/space-policy";

export type BotPatch = {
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
};

/** What one save changes; without it a save sends the whole profile. */
type Change = Pick<
  BotPatch,
  | "name"
  | "description"
  | "color"
  | "avatarSet"
  | "notifyOnFinish"
  | "fleetManagement"
  | "crossSpaceCommunication"
  | "dailyCheckIns"
  | "replyMode"
  | "conversationMode"
>;
type Revisions = { color: number; avatarSet: number; notifyOnFinish: number };

const NO_CREDENTIALS: never[] = [];
const NO_CATALOG: ModelCatalogEntry[] = [];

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
 * A bot's settings as the panel shows them. Every change shows at once and saves in turn, and a
 * refused one goes back to what the server still holds.
 */
export function useBotDraft(bot: Bot, onSave: (patch: BotPatch) => Promise<void>) {
  const { t } = useLingui();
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
  const automaticRevision = useRef<Revisions>({ color: 0, avatarSet: 0, notifyOnFinish: 0 });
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
  const [replyMode, setReplyMode] = useState(bot.replyMode);
  useEffect(() => setReplyMode(bot.replyMode), [bot.replyMode]);
  const [conversationMode, setConversationMode] = useState(bot.conversationMode);
  useEffect(() => setConversationMode(bot.conversationMode), [bot.conversationMode]);
  const [voiceId, setVoiceId] = useState(bot.voiceId ?? "");
  const [modelKey, setModelKey] = useState(botModelKey(bot));
  const [thinkingLevel, setThinkingLevel] = useState(bot.thinkingLevel ?? "");
  // Shared with the model settings, so a revisit paints at once and refreshes behind.
  const queries = useSpaceQueries();
  const refresh = { refetchOnMount: "always" } as const;
  const credentialsQuery = useQuery({ ...queries.models.credentials.queryOptions(), ...refresh });
  const catalogQuery = useQuery({ ...queries.models.list.queryOptions(), ...refresh });
  const meQuery = useQuery({ ...queries.me.queryOptions(), ...refresh });
  const catalog = (catalogQuery.data ?? NO_CATALOG).map(localizeModelEntry);
  const me = meQuery.data ?? null;
  // A failed catalog load must not clear an existing thinkingLevel override on save.
  const modelMetaReady =
    credentialsQuery.data !== undefined &&
    catalogQuery.data !== undefined &&
    meQuery.data !== undefined;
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
  const executeSaveRef = useRef<(change?: Change, revisions?: Revisions) => Promise<void>>(
    async () => undefined,
  );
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

  const modelState = botModelState({
    credentials: credentialsQuery.data ?? NO_CREDENTIALS,
    catalog,
    me,
    modelKey,
  });
  const lockedModel = useMemberLimits().model;

  async function executeSave(change?: Change, revisions?: Revisions) {
    try {
      setError(null);
      if (change?.crossSpaceCommunication !== undefined) {
        await onSave({ crossSpaceCommunication: change.crossSpaceCommunication });
        return;
      }
      if (change?.dailyCheckIns !== undefined) {
        await onSave({ dailyCheckIns: change.dailyCheckIns });
        return;
      }
      if (change?.fleetManagement !== undefined) {
        await onSave({ fleetManagement: change.fleetManagement });
        return;
      }
      if (change?.replyMode !== undefined) {
        await onSave({ replyMode: change.replyMode });
        return;
      }
      if (change?.conversationMode !== undefined) {
        await onSave({ conversationMode: change.conversationMode });
        return;
      }
      const selected = modelState.selectedModel;
      const nextName = (change?.name !== undefined ? change.name : name).trim();
      const nextDescription = (
        change?.description !== undefined ? change.description : description
      ).trim();
      const nextColor = change?.color !== undefined ? change.color : color;
      const nextAvatarSet = change?.avatarSet ?? avatarSet;
      const nextNotify =
        change?.notifyOnFinish !== undefined ? change.notifyOnFinish : notifyOnFinish;

      if (nextName) setName(nextName);
      setDescription(nextDescription);
      const patch = {
        ...(nextName && nextName !== savedNameRef.current.trim() ? { name: nextName } : {}),
        // Keep untouched profile fields off the wire.
        ...botProfilePatch(savedDescriptionRef.current, nextDescription),
        // Unchanged color stays off the wire so a legacy named value cannot fail a name save.
        ...(nextColor !== acceptedAutomatic.current.color ? { color: nextColor } : {}),
        ...(change?.avatarSet !== undefined || nextAvatarSet !== acceptedAutomatic.current.avatarSet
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
              (modelState.thinkingLevels.length > 0 ||
                (selected?.provider ?? null) !== bot.modelProvider ||
                (selected?.modelId ?? null) !== bot.modelId ||
                (selected?.credentialId ?? null) !== (bot.modelCredentialId ?? null))
                ? {
                    thinkingLevel: modelState.thinkingLevels.length
                      ? ((thinkingLevel || null) as ThinkingLevel | null)
                      : null,
                  }
                : {}),
            }),
      };
      await onSave(patch);
      acceptedAutomatic.current = {
        color: nextColor,
        avatarSet: nextAvatarSet,
        notifyOnFinish: nextNotify,
      };
      if (nextName) savedNameRef.current = nextName;
      savedDescriptionRef.current = nextDescription;
      setSavedAdvanced(JSON.stringify([modelKey, thinkingLevel, computerMode, autoSpeak, voiceId]));
    } catch (err) {
      const latest = automaticRevision.current;
      const accepted = acceptedAutomatic.current;
      if (change?.color !== undefined && revisions?.color === latest.color)
        setColor(accepted.color);
      if (change?.avatarSet !== undefined && revisions?.avatarSet === latest.avatarSet)
        setAvatarSet(accepted.avatarSet);
      if (
        change?.notifyOnFinish !== undefined &&
        revisions?.notifyOnFinish === latest.notifyOnFinish
      )
        setNotifyOnFinish(accepted.notifyOnFinish);
      if (change?.crossSpaceCommunication !== undefined)
        setCrossSpaceCommunication(!change.crossSpaceCommunication);
      if (change?.dailyCheckIns !== undefined) setDailyCheckIns(!change.dailyCheckIns);
      if (change?.fleetManagement !== undefined) setFleetManagement(!change.fleetManagement);
      if (change?.replyMode !== undefined)
        setReplyMode(change.replyMode === "messages" ? "chat" : "messages");
      if (change?.conversationMode !== undefined)
        setConversationMode(change.conversationMode === "private" ? "shared" : "private");
      // A refused model, computer or voice change goes back to what the server still holds.
      if (!change) {
        const saved = JSON.parse(savedAdvanced) as ReturnType<typeof advancedValues>;
        setModelKey(saved[0]);
        setThinkingLevel(saved[1]);
        setComputerMode(saved[2]);
        setAutoSpeak(saved[3]);
        setVoiceId(saved[4]);
      }
      setError(errorText(err, t`Could not save`));
    }
  }
  executeSaveRef.current = executeSave;

  function enqueueSave(change?: Change) {
    // Serialize full-object auto-saves so an older in-flight request cannot
    // finish after a newer one and clobber fields. Always call through a ref so
    // queued work reads the latest field values, not a stale render closure.
    if (change?.color !== undefined) automaticRevision.current.color += 1;
    if (change?.avatarSet !== undefined) automaticRevision.current.avatarSet += 1;
    if (change?.notifyOnFinish !== undefined) automaticRevision.current.notifyOnFinish += 1;
    const revisions = { ...automaticRevision.current };

    // A save that broke down must not hold up the ones behind it.
    const run = () => executeSaveRef.current(change, revisions);
    saveQueueRef.current = saveQueueRef.current.then(run, run);
  }

  // The model, thinking level, computer and voice save as soon as one of them changes.
  useEffect(() => {
    if (advancedSnapshot !== savedAdvanced) enqueueSave();
  }, [advancedSnapshot]);

  return {
    /** Who is signed in, once known. */
    me,
    error,
    setError,
    now: {
      name,
      description,
      color,
      avatarSet,
      notifyOnFinish,
      computerMode,
      autoSpeak,
      crossSpaceCommunication,
      dailyCheckIns,
      fleetManagement,
      replyMode,
      conversationMode,
      voiceId,
    },
    set: {
      name: (next: string) => {
        if (!next.trim()) return;
        setName(next.trim());
        enqueueSave({ name: next });
      },
      /** Typed text; it saves with `saveDescription`. */
      description: setDescription,
      saveDescription: () => enqueueSave(),
      look: (nextColor: string, nextAvatarSet?: BotAvatarSet) => {
        setColor(nextColor);
        if (nextAvatarSet !== undefined) setAvatarSet(nextAvatarSet);
        enqueueSave({
          color: nextColor,
          ...(nextAvatarSet !== undefined ? { avatarSet: nextAvatarSet } : {}),
        });
      },
      notifyOnFinish: (next: boolean) => {
        setNotifyOnFinish(next);
        enqueueSave({ notifyOnFinish: next });
      },
      computerMode: setComputerMode,
      autoSpeak: setAutoSpeak,
      voiceId: setVoiceId,
      crossSpaceCommunication: (next: boolean) => {
        setCrossSpaceCommunication(next);
        enqueueSave({ crossSpaceCommunication: next });
      },
      dailyCheckIns: (next: boolean) => {
        setDailyCheckIns(next);
        enqueueSave({ dailyCheckIns: next });
      },
      fleetManagement: (next: boolean) => {
        setFleetManagement(next);
        enqueueSave({ fleetManagement: next });
      },
      replyMode: (next: ReplyMode) => {
        setReplyMode(next);
        enqueueSave({ replyMode: next });
      },
      conversationMode: (next: ConversationMode) => {
        setConversationMode(next);
        enqueueSave({ conversationMode: next });
      },
    },
    model: {
      ready: modelMetaReady,
      /** The model the Space runs every bot on, in place of the bot's own. */
      locked: lockedModel
        ? (catalog.find(
            (entry) => entry.provider === lockedModel.provider && entry.id === lockedModel.modelId,
          )?.label ?? lockedModel.modelId)
        : undefined,
      choices: modelState.choices,
      connectProviders: modelState.connectableCliProviders,
      value: modelState.shownKey,
      thinkingLevels: modelState.thinkingLevels,
      thinkingLevel: (thinkingLevel || modelState.defaultThinkingLevel) as ThinkingLevel,
      pick: (key: string) => {
        const picked = modelState.pickedModelKey(key);
        if (picked === undefined) return;
        setModelKey(picked);
        setThinkingLevel("");
      },
      pickThinkingLevel: (level: ThinkingLevel) =>
        setThinkingLevel(modelState.savedThinkingLevel(level) ?? ""),
    },
  };
}

export type BotDraft = ReturnType<typeof useBotDraft>;
