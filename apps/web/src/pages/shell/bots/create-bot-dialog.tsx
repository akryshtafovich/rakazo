import { Trans, useLingui } from "@lingui/react/macro";
import type { BotAvatarSet, Space } from "@rakazo/contracts";
import { BOT_COLORS, BOT_INSTRUCTIONS_MAX_LENGTH, BOT_NAME_MAX_LENGTH } from "@rakazo/contracts";
import type { ExistingBotLook } from "@rakazo/core";
import {
  botLookState,
  botLookWithShape,
  chooseSpaceId,
  existingBotsForSpace,
  newBotLookInput,
  newClayBotLook,
  shownAvatarSet,
} from "@rakazo/core";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
  OptionSelect,
  Textarea,
} from "@rakazo/ui-web";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useSave, useSpaceQueries } from "../../../lib/query/query";
import type { RpcClient } from "../../../lib/query/rpc";
import { errorText } from "../../../lib/query/user-error";
import { useMemberLimits } from "../../../lib/spaces/space-policy";

export interface CreateBotDialogInput {
  name: string;
  /** What the bot should do; the server keeps it as the first instructions. */
  job?: string;
  color: string;
  /** Reserve the preview's persistent seed through creation and retries. */
  id?: string;
  /** The organic family the look was drawn with; omitted when a studio shape is set. */
  avatarFamily?: number;
  /** The chosen space, when it is not the current one. */
  spaceId?: string;
}

/** How long typing rests before the name follows the job. */
const SUGGEST_AFTER_MS = 400;

/** Jobs to start from: a chip fills the job field with its sentence. */
function useJobChips() {
  const { t } = useLingui();
  return [
    {
      label: t`Morning briefing`,
      job: t`Every weekday at 8, tell me what is on my calendar and what needs me today.`,
    },
    {
      label: t`Inbox triage`,
      job: t`Sort my new email, tell me what needs a reply and draft the replies for me to send.`,
    },
    {
      label: t`Pull request reviews`,
      job: t`Review pull requests that wait on me and tell me what to look at first.`,
    },
    {
      label: t`Topic watch`,
      job: t`Once a week, tell me what changed on the topics I follow.`,
    },
  ];
}

/** Mounted only while open; the parent unmounts it from `onCancel` or after `onCreate`. */
export function CreateBotDialog({
  avatarSet,
  bots = [],
  spaces,
  currentSpaceId,
  onCancel,
  onCreate,
  onImport,
}: {
  /** The account's set: the server gives it to the new bot. */
  avatarSet: BotAvatarSet;
  bots?: readonly ExistingBotLook[];
  spaces: readonly Space[];
  currentSpaceId: string | null;
  onCancel: () => void;
  onCreate: (input: CreateBotDialogInput, client: RpcClient) => Promise<void>;
  /** Brings a bot over from another assistant instead. */
  onImport?: () => void;
}) {
  const { t } = useLingui();
  const spaceSelectId = useId();
  const jobId = useId();
  const nameId = useId();
  const jobRef = useRef<HTMLTextAreaElement>(null);
  const chips = useJobChips();
  const [job, setJob] = useState("");
  const [name, setName] = useState("");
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
  const appearance = newBotLookInput(shownAvatarSet(avatarSet), look);
  const chosenColor = botLookState(look.color).color;

  // The name follows the job until the person types one.
  const [askedJob, setAskedJob] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAskedJob(job.trim()), SUGGEST_AFTER_MS);
    return () => clearTimeout(timer);
  }, [job]);
  const suggestion = useQuery({
    ...useSpaceQueries().bots.suggestName.queryOptions({
      input: askedJob ? { job: askedJob } : {},
    }),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
  }).data?.name;

  // Creating the bot closes this dialog, so a success keeps it held.
  const save = useSave({ save: onCreate, closesScreen: true });
  const submitting = save.pending;
  const error = save.error ? errorText(save.error, t`Could not create bot`) : null;
  const trimmedJob = job.trim();
  const shownName = (name.trim() || suggestion || "").slice(0, BOT_NAME_MAX_LENGTH);
  const { botsLocked } = useMemberLimits(spaceId);
  const ready = Boolean(trimmedJob && shownName) && !submitting && !botsLocked;

  function create() {
    if (!ready) return;
    save.run({
      name: shownName,
      job: trimmedJob,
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
        initialFocus={jobRef}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto pointer-fine:max-h-[calc(100%-5rem)] sm:max-w-md"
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
          <div className="grid content-start gap-5">
            <Field>
              <FieldLabel htmlFor={jobId}>
                <Trans>What should it do?</Trans>
              </FieldLabel>
              <Textarea
                ref={jobRef}
                id={jobId}
                required
                rows={3}
                className="min-h-20 resize-none"
                value={job}
                maxLength={BOT_INSTRUCTIONS_MAX_LENGTH}
                onChange={(event) => setJob(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    create();
                  }
                }}
              />
              <div className="flex flex-wrap gap-1.5" data-testid="create-bot-chips">
                {chips.map((chip) => (
                  <Button
                    key={chip.label}
                    type="button"
                    variant="outline"
                    size="xs"
                    className="rounded-full font-normal"
                    disabled={submitting}
                    onClick={() => {
                      setJob(chip.job);
                      jobRef.current?.focus();
                    }}
                  >
                    {chip.label}
                  </Button>
                ))}
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor={nameId}>
                <Trans>Name</Trans>
              </FieldLabel>
              <Input
                id={nameId}
                placeholder={suggestion}
                value={name}
                maxLength={BOT_NAME_MAX_LENGTH}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <span className="text-body-sm font-medium" id={`${nameId}-color`}>
                <Trans>Color</Trans>
              </span>
              <div
                role="radiogroup"
                aria-labelledby={`${nameId}-color`}
                className="flex flex-wrap gap-2"
              >
                {BOT_COLORS.map((color) => (
                  <label
                    key={color}
                    className="grid size-7 cursor-pointer place-items-center rounded-full ring-offset-2 ring-offset-popover has-checked:ring-2 has-checked:ring-ring has-focus-visible:ring-2 has-focus-visible:ring-ring"
                    style={{ backgroundColor: color }}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={`${nameId}-color`}
                      value={color}
                      aria-label={t`Color ${color}`}
                      checked={chosenColor.toLowerCase() === color.toLowerCase()}
                      onChange={() => {
                        userPickedLook.current = true;
                        setLook((current) => {
                          const shape = botLookState(current.color).shapeIndex;
                          return {
                            ...current,
                            color: shape === null ? color : botLookWithShape(color, shape),
                          };
                        });
                      }}
                    />
                  </label>
                ))}
              </div>
            </Field>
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
            {error ? (
              <p
                role="alert"
                data-testid="create-bot-error"
                className="text-body-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            {onImport ? (
              <Button
                type="button"
                variant="ghost"
                className="sm:mr-auto"
                data-testid="create-import-agent"
                disabled={submitting || botsLocked}
                onClick={onImport}
              >
                <Trans>Import a bot</Trans>
              </Button>
            ) : null}
            <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
              <Trans>Cancel</Trans>
            </Button>
            <Button type="submit" disabled={!ready}>
              <Trans>Create</Trans>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
