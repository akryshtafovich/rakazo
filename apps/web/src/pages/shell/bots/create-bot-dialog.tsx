import { Trans, useLingui } from "@lingui/react/macro";
import type { BotAvatarSet, Space } from "@rakazo/contracts";
import {
  BOT_DESCRIPTION_MAX_LENGTH,
  BOT_NAME_MAX_LENGTH,
  isIllustratedSet,
} from "@rakazo/contracts";
import type { ExistingBotLook } from "@rakazo/core";
import {
  chooseSpaceId,
  existingBotsForSpace,
  newBotLookInput,
  newClayBotLook,
  shownAvatarSet,
} from "@rakazo/core";
import {
  BotAvatar,
  Button,
  ClayPocket,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
  OptionSelect,
} from "@rakazo/ui-web";
import type { CSSProperties } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { useSave } from "../../../lib/query/query";
import type { RpcClient } from "../../../lib/query/rpc";
import { errorText } from "../../../lib/query/user-error";
import { useMemberLimits } from "../../../lib/spaces/space-policy";
import { BotLookPicker } from "./avatar-studio-popover";

export interface CreateBotDialogInput {
  name: string;
  description?: string;
  color: string;
  /** Reserve the logo preview's persistent seed through creation and retries. */
  id?: string;
  /** The organic family the preview drew; omitted when a studio shape is picked. */
  avatarFamily?: number;
  /** The chosen space, when it is not the current one. */
  spaceId?: string;
}

/** The character stands in the middle of its pocket while there is nothing else to show in it. */
const POCKET = {
  "--clay-left": "calc(50% - 88px)",
} as CSSProperties;

/** Mounted only while open; the parent unmounts it from `onCancel` or after `onCreate`. */
export function CreateBotDialog({
  avatarSet,
  bots = [],
  spaces,
  currentSpaceId,
  onCancel,
  onCreate,
  onTemplates,
}: {
  /** The account's set: the server gives it to the new bot, so the preview draws it too. */
  avatarSet: BotAvatarSet;
  bots?: readonly ExistingBotLook[];
  spaces: readonly Space[];
  currentSpaceId: string | null;
  onCancel: () => void;
  onCreate: (input: CreateBotDialogInput, client: RpcClient) => Promise<void>;
  onTemplates?: () => void;
}) {
  const { t } = useLingui();
  const spaceSelectId = useId();
  const nameId = useId();
  const descriptionId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [spaceId, setSpaceId] = useState(() => chooseSpaceId(null, spaces, currentSpaceId));
  useEffect(() => {
    if (spaces.length === 0) return;
    setSpaceId((current) => chooseSpaceId(current, spaces, currentSpaceId));
  }, [spaces, currentSpaceId]);
  const targetBots = existingBotsForSpace(
    spaceId,
    spaces,
    !spaceId || spaceId === currentSpaceId ? bots : undefined,
  );
  const [look, setLook] = useState(() => newClayBotLook(targetBots));
  const userPickedLook = useRef(false);
  const lookSpace = useRef(spaceId);
  const hadBots = useRef(targetBots.length > 0);
  useEffect(() => {
    if (userPickedLook.current) return;
    const spaceChanged = spaceId !== lookSpace.current;
    const botsArrived = !hadBots.current && targetBots.length > 0;
    if (!spaceChanged && !botsArrived) return;
    lookSpace.current = spaceId;
    hadBots.current = targetBots.length > 0;
    setLook((current) => ({ ...newClayBotLook(targetBots), id: current.id }));
  }, [spaceId, targetBots]);
  const shownSet = shownAvatarSet(avatarSet);
  const appearance = newBotLookInput(shownSet, look);
  // Creating the bot closes this dialog, so a success keeps it held.
  const save = useSave({ save: onCreate, closesScreen: true });
  const submitting = save.pending;
  const error = save.error ? errorText(save.error, t`Could not create bot`) : null;
  const trimmed = name.trim();
  const { botsLocked } = useMemberLimits(spaceId);

  function create() {
    if (!trimmed || submitting || botsLocked) return;
    save.run({
      name: trimmed,
      ...(description.trim() ? { description: description.trim() } : {}),
      ...appearance,
      ...(spaceId && spaceId !== currentSpaceId ? { spaceId } : {}),
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onCancel();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        initialFocus={nameRef}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto pointer-fine:max-h-[calc(100%-5rem)] sm:max-w-md md:max-w-[760px]"
        data-testid="create-bot-dialog"
      >
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            create();
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-heading2 font-semibold">
              <Trans>New bot</Trans>
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
            <ClayPocket
              className="self-center overflow-clip rounded-3xl max-md:h-64!"
              identity={look.id}
              color={appearance.color}
              avatarSet={shownSet}
              name={trimmed || t`Your bot`}
              line={description.trim() || t`Empty pocket. The first thing it makes goes here.`}
              fresh
              face={
                isIllustratedSet(shownSet) ? (
                  <BotAvatar
                    color={appearance.color}
                    identity={look.id}
                    size={176}
                    avatarSet={shownSet}
                  />
                ) : undefined
              }
              style={POCKET}
            />
            <div className="grid content-start gap-4">
              {spaces.length > 1 ? (
                <Field>
                  <FieldLabel htmlFor={spaceSelectId}>
                    <Trans>Space</Trans>
                  </FieldLabel>
                  <OptionSelect
                    id={spaceSelectId}
                    value={spaceId}
                    onValueChange={setSpaceId}
                    options={spaces.map((space) => ({ value: space.id, label: space.name }))}
                    data-testid="create-bot-space"
                  />
                </Field>
              ) : null}
              <Field>
                <FieldLabel htmlFor={nameId}>
                  <Trans>Name</Trans>
                </FieldLabel>
                <Input
                  ref={nameRef}
                  id={nameId}
                  placeholder={t`Name your Bot`}
                  value={name}
                  maxLength={BOT_NAME_MAX_LENGTH}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={descriptionId}>
                  <Trans>What is it for?</Trans>
                </FieldLabel>
                <Input
                  id={descriptionId}
                  placeholder={t`Other bots read this too`}
                  value={description}
                  maxLength={BOT_DESCRIPTION_MAX_LENGTH}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Field>
              {error ? (
                <p
                  role="alert"
                  data-testid="create-bot-error"
                  className="text-body-sm text-destructive"
                >
                  {error}
                </p>
              ) : null}
              <BotLookPicker
                value={appearance.color}
                identity={look.id}
                isNew
                avatarSet={shownSet}
                onChange={(color) => {
                  userPickedLook.current = true;
                  setLook((current) => ({ ...current, color }));
                }}
              />
            </div>
          </div>
          <DialogFooter>
            {onTemplates ? (
              <Button
                type="button"
                variant="ghost"
                className="sm:mr-auto"
                disabled={submitting}
                onClick={onTemplates}
              >
                <Trans>Start from a template</Trans>
              </Button>
            ) : null}
            <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
              <Trans>Cancel</Trans>
            </Button>
            <Button type="submit" disabled={!trimmed || submitting || botsLocked}>
              <Trans>Create</Trans>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
