import { Trans, useLingui } from "@lingui/react/macro";
import type { Routine, RoutineGraphIssue, RoutineNode } from "@rakazo/contracts";
import { cronFromPreset, defaultCronPreset, presetFromCron } from "@rakazo/core";
import {
  BotAvatar,
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  OptionSelect,
  SectionHeading,
  Spinner,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { ChevronsUpDown, Ellipsis, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Notice } from "../../../../components/Notice";
import { RoutineSchedule } from "../../RoutineSchedule";
import { PanelFrame } from "../panel-frame";
import type { SpaceBot } from "../step-look";
import { ActionFields, PanelField, PanelTextField } from "./action-fields";
import { useCanvas } from "./canvas-context";
import { useCanvasWords } from "./canvas-words";
import { RefField } from "./ref-field";
import type { StepTool } from "./step-tools";
import { actionLabel, useStepTools } from "./step-tools";

type StepPanelProps = {
  node: RoutineNode;
  routine: Routine;
  bots: readonly SpaceBot[];
  readOnly: boolean;
  issues: readonly RoutineGraphIssue[];
  onChange: (node: RoutineNode) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCrons: (crons: string[]) => void;
  onClose: () => void;
};

/** A selected step's settings: its name, what it does, and what it passes on. */
export function StepPanel(props: StepPanelProps) {
  const { t } = useLingui();
  const { node, readOnly, onClose } = props;
  if (node.kind === "start")
    return (
      <PanelFrame
        label={t`How it starts`}
        title={
          <SectionHeading as="h2" className="truncate">
            <Trans>How it starts</Trans>
          </SectionHeading>
        }
        onClose={onClose}
      >
        <StartSettings {...props} />
      </PanelFrame>
    );
  return (
    <PanelFrame
      label={t`Step settings`}
      title={
        readOnly ? (
          <SectionHeading as="h2" className="truncate">
            {node.name}
          </SectionHeading>
        ) : (
          <NameInput
            key={node.id}
            name={node.name}
            onSave={(name) => props.onChange({ ...node, name })}
          />
        )
      }
      actions={
        readOnly ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={t`Step options`}>
                  <Ellipsis />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={props.onDuplicate}>
                <Trans>Duplicate</Trans>
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={props.onDelete}>
                <Trans>Delete</Trans>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }
      onClose={onClose}
    >
      {props.issues.map((issue) => (
        <Notice key={`${issue.code}:${issue.message}`} tone="warning">
          {issue.message}
        </Notice>
      ))}
      <StepFields {...props} node={node} />
      <PassesOn nodeId={node.id} />
    </PanelFrame>
  );
}

function NameInput({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const { t } = useLingui();
  const [value, setValue] = useState(name);
  const [shown, setShown] = useState(name);
  if (shown !== name) {
    setShown(name);
    setValue(name);
  }
  return (
    <Input
      aria-label={t`Step name`}
      value={value}
      maxLength={60}
      className="-ms-2.5 border-transparent bg-transparent px-2.5 font-medium text-body-lg shadow-none hover:border-border dark:bg-transparent"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        const next = value.trim();
        if (next && next !== name) onSave(next);
        else setValue(name);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

/** What the step gives the steps after it, as the chips they would insert. */
function PassesOn({ nodeId }: { nodeId: string }) {
  const { outputs } = useCanvas();
  const { t } = useLingui();
  const fields = outputs(nodeId);
  const labels = fields ? fields.filter((field) => !field.path.includes(".")) : null;
  if (labels?.length === 0) return null;
  return (
    <PanelTextField label={t`Passes on`}>
      <div className="flex flex-wrap gap-1.5">
        {(labels ?? [{ path: "", label: t`Its result` }]).map((field) => (
          <span
            key={field.path}
            className="rounded-[7px] bg-foreground/9 px-1.5 text-body-sm leading-5"
          >
            {field.label}
          </span>
        ))}
      </div>
    </PanelTextField>
  );
}

function StepFields({ node, routine, readOnly, onChange }: StepPanelProps) {
  const { t } = useLingui();
  const words = useCanvasWords();
  switch (node.kind) {
    case "start":
      return null;
    case "bot":
      return (
        <>
          <BotField node={node} readOnly={readOnly} onChange={onChange} always />
          <PanelTextField label={t`Task`}>
            <RefField
              nodeId={node.id}
              label={t`Task`}
              value={node.instruction}
              readOnly={readOnly}
              onChange={(instruction) => onChange({ ...node, instruction })}
            />
          </PanelTextField>
        </>
      );
    case "action":
      return <ActionSettings node={node} readOnly={readOnly} onChange={onChange} />;
    case "condition":
      return (
        <>
          <BotField node={node} readOnly={readOnly} onChange={onChange} />
          <PanelTextField label={t`What it checks`}>
            <RefField
              nodeId={node.id}
              label={t`What it checks`}
              placeholder={t`Is the email about an order?`}
              value={node.question}
              readOnly={readOnly}
              onChange={(question) => onChange({ ...node, question })}
            />
          </PanelTextField>
        </>
      );
    case "ask":
      return (
        <>
          <PanelTextField label={t`What to show you`}>
            <RefField
              nodeId={node.id}
              label={t`What to show you`}
              value={node.show}
              readOnly={readOnly}
              onChange={(show) => onChange({ ...node, show })}
            />
          </PanelTextField>
          <PanelField label={t`Question`}>
            {(id) => (
              <Input
                id={id}
                value={node.question}
                readOnly={readOnly}
                placeholder={t`Does this look right?`}
                onChange={(event) => onChange({ ...node, question: event.target.value })}
              />
            )}
          </PanelField>
        </>
      );
    case "send":
      return (
        <>
          <PanelField label={t`Send`}>
            {(id) => (
              <OptionSelect<typeof node.to>
                id={id}
                className="w-full"
                value={node.to}
                disabled={readOnly}
                options={(["chat", "notify", "email_owner", "email_sender"] as const)
                  .filter(
                    (to) => to !== "email_sender" || routine.emailSenders != null || node.to === to,
                  )
                  .map((to) => ({ value: to, label: words.sendTarget(to) }))}
                onValueChange={(to) => onChange({ ...node, to })}
              />
            )}
          </PanelField>
          {node.to === "chat" ? null : (
            <PanelTextField label={node.to === "notify" ? t`Title` : t`Subject`}>
              <RefField
                nodeId={node.id}
                label={t`Title`}
                multiline={false}
                placeholder={routine.name}
                value={node.title}
                readOnly={readOnly}
                onChange={(title) => onChange({ ...node, title })}
              />
            </PanelTextField>
          )}
          <PanelTextField label={t`Message`}>
            <RefField
              nodeId={node.id}
              label={t`Message`}
              value={node.text}
              readOnly={readOnly}
              onChange={(text) => onChange({ ...node, text })}
            />
          </PanelTextField>
        </>
      );
  }
}

/** Which bot does the step's work. Shown for Bot steps, and elsewhere only when there is a choice. */
function BotField({
  node,
  readOnly,
  onChange,
  always = false,
}: {
  node: Extract<RoutineNode, { botId: string }>;
  readOnly: boolean;
  onChange: (node: RoutineNode) => void;
  always?: boolean;
}) {
  const { t } = useLingui();
  const { bots } = useCanvas();
  const bot = bots.find((item) => item.id === node.botId);
  if (!always && bots.length < 2) return null;
  return (
    <PanelField label={t`Bot`}>
      {(id) => (
        <div className="flex min-w-0 items-center gap-2">
          {bot ? (
            <BotAvatar color={bot.color} avatarSet={bot.avatarSet} identity={bot.id} size={20} />
          ) : null}
          <OptionSelect
            id={id}
            className="min-w-0 flex-1"
            value={node.botId}
            disabled={readOnly}
            placeholder={t`A bot you cannot use`}
            options={bots.map((item) => ({ value: item.id, label: item.name }))}
            onValueChange={(botId) =>
              onChange(
                node.kind === "action"
                  ? { ...node, botId, tool: "", args: {} }
                  : { ...node, botId },
              )
            }
          />
        </div>
      )}
    </PanelField>
  );
}

function ActionSettings({
  node,
  readOnly,
  onChange,
}: {
  node: Extract<RoutineNode, { kind: "action" }>;
  readOnly: boolean;
  onChange: (node: RoutineNode) => void;
}) {
  const { t } = useLingui();
  const tools = useStepTools(node.botId);
  const tool = tools.data?.find((item) => item.name === node.tool);
  return (
    <>
      <BotField node={node} readOnly={readOnly} onChange={onChange} />
      <PanelField label={t`Action`}>
        {(id) => (
          <ToolPicker
            id={id}
            value={tool ? actionLabel(tool) : ""}
            tools={tools.data?.filter((item) => item.available !== false)}
            disabled={readOnly}
            onPick={(picked) =>
              onChange({
                ...node,
                tool: picked.name,
                args: {},
                askFirst: picked.effect !== "reads",
                name:
                  node.name === actionLabel(tool ?? { name: node.tool })
                    ? actionLabel(picked)
                    : node.name,
              })
            }
          />
        )}
      </PanelField>
      <ActionFields node={node} tool={tool} readOnly={readOnly} onChange={onChange} />
    </>
  );
}

function ToolPicker({
  id,
  value,
  tools,
  disabled,
  onPick,
}: {
  id: string;
  value: string;
  tools: readonly StepTool[] | undefined;
  disabled: boolean;
  onPick: (tool: StepTool) => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const groups = new Map<string, StepTool[]>();
  for (const tool of tools ?? []) {
    const heading = tool.app ? t`Connected apps` : (tool.group ?? t`Actions`);
    groups.set(heading, [...(groups.get(heading) ?? []), tool]);
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="outline"
            disabled={disabled}
            className="w-full min-w-0 justify-between font-normal"
          >
            <span className="truncate">{value || t`Pick an action`}</span>
            <ChevronsUpDown className="opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput placeholder={t`Search actions`} />
          <CommandList className="max-h-80">
            {tools ? (
              <CommandEmpty>
                <Trans>No action by that name</Trans>
              </CommandEmpty>
            ) : (
              <div className="flex justify-center p-4">
                <Spinner />
              </div>
            )}
            {[...groups].map(([heading, list]) => (
              <CommandGroup key={heading} heading={heading}>
                {list.map((tool) => (
                  <CommandItem
                    key={tool.name}
                    value={`${actionLabel(tool)} ${heading}`}
                    onSelect={() => {
                      onPick(tool);
                      setOpen(false);
                    }}
                  >
                    {actionLabel(tool)}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Start's settings: its schedules here, other starts in the bot's chat. */
function StartSettings({ routine, readOnly, onCrons }: StepPanelProps) {
  const otherStarts =
    routine.webhookEnabled ||
    routine.githubEnabled ||
    Boolean(routine.messageProvider) ||
    Boolean(routine.emailSenders) ||
    Boolean(routine.watch);
  return (
    <>
      {routine.watch || readOnly ? null : (
        <div className="flex flex-col gap-2">
          {routine.crons.map((cron, index) => (
            <RoutineSchedule
              key={`${index}:${cron}`}
              value={presetFromCron(cron)}
              onChange={(next) =>
                onCrons(routine.crons.map((old, at) => (at === index ? cronFromPreset(next) : old)))
              }
              onRemove={() =>
                routine.crons.length === 1 && !otherStarts
                  ? undefined
                  : onCrons(routine.crons.filter((_, at) => at !== index))
              }
            />
          ))}
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() => onCrons([...routine.crons, cronFromPreset(defaultCronPreset())])}
          >
            <Plus />
            <Trans>Add a schedule</Trans>
          </Button>
        </div>
      )}
      <Link
        to={`/app/${routine.botId}?routine=${routine.id}`}
        className="text-body-sm text-foreground underline underline-offset-4"
      >
        <Trans>Start from email, a webhook or a change</Trans>
      </Link>
    </>
  );
}
