import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineNode } from "@rakazo/contracts";
import {
  BotAvatar,
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  cn,
  Input,
  OptionSelect,
  Spinner,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import type { NodeProps } from "@xyflow/react";
import { Handle, NodeToolbar, Position } from "@xyflow/react";
import { ChevronsUpDown, CircleAlert, Copy, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import type { StepTool } from "./action-fields";
import { ActionFields, actionLabel, CardRow, useStepTools } from "./action-fields";
import { useCanvas } from "./canvas-context";
import type { Port } from "./canvas-edit";
import { KIND_ICON, useCanvasWords } from "./canvas-words";
import { RefField } from "./ref-field";
import { AskAnswer, RunState } from "./run-state";
import { StartContent } from "./start-card";

export const CARD_WIDTH = 300;

const HANDLE =
  "size-3! rounded-full! border-2! border-popover! bg-muted-foreground! transition-colors hover:bg-foreground!";

/** One step on the canvas: its name over the card, its settings on the card, its ports beside it. */
export function StepCard({ id, selected }: NodeProps) {
  const { t } = useLingui();
  const words = useCanvasWords();
  const canvas = useCanvas();
  const node = canvas.graph.nodes.find((item) => item.id === id);
  if (!node) return null;
  const state = canvas.run?.states[id];
  const issues = canvas.run ? [] : (canvas.issues.get(id) ?? []);
  const readOnly = canvas.readOnly || canvas.run !== null;
  const Icon = KIND_ICON[node.kind];
  const status = state?.status;
  const waiting = status === "waiting" && node.kind === "ask" && canvas.run;
  return (
    <div style={{ width: CARD_WIDTH }} className="group/card">
      {readOnly || node.kind === "start" ? null : (
        <NodeToolbar position={Position.Top} align="end" offset={4} className="flex gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Duplicate ${node.name}`}
            className="bg-background"
            onClick={() => canvas.onDuplicate(id)}
          >
            <Copy />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Delete ${node.name}`}
            className="bg-background text-muted-foreground hover:text-destructive"
            onClick={() => canvas.onDelete(id)}
          >
            <Trash2 />
          </Button>
        </NodeToolbar>
      )}
      <div className="mb-1.5 flex h-5 items-center gap-1.5 px-1 text-body-sm text-muted-foreground">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.75} />
        {node.kind === "start" || readOnly ? (
          <span className="truncate">
            {node.kind === "start" ? words.kind("start") : node.name}
          </span>
        ) : (
          <NameInput
            name={node.name}
            label={t`Double-click to rename`}
            onSave={(name) => canvas.onChange({ ...node, name })}
          />
        )}
      </div>
      <div
        data-step={id}
        className={cn(
          "relative flex flex-col gap-1.5 rounded-2xl border bg-popover p-1.5 shadow-sm transition-colors",
          selected ? "border-foreground/50" : "border-border",
          issues.length && "border-warning/60",
          status === "running" && "border-foreground/60",
          waiting && "border-foreground",
          status === "failed" && "border-destructive/70",
          (status === "skipped" || status === "blocked" || (canvas.run && !state)) && "opacity-60",
        )}
      >
        {node.kind === "start" ? null : (
          <Handle
            type="target"
            position={Position.Left}
            className={HANDLE}
            isConnectable={!readOnly}
          />
        )}
        <CardBody node={node} readOnly={readOnly} />
        {node.kind === "condition" ? (
          <ConditionPorts readOnly={readOnly} />
        ) : (
          <Handle
            type="source"
            id="out"
            position={Position.Right}
            className={HANDLE}
            isConnectable={!readOnly}
          />
        )}
        {waiting && canvas.run ? (
          <AskAnswer
            chainRunId={canvas.run.run.id}
            nodeId={id}
            question={node.kind === "ask" ? node.question : ""}
            shown={outputShown(state?.output)}
          />
        ) : canvas.run ? (
          <RunState state={state} />
        ) : null}
        {issues.length ? (
          <p className="flex items-start gap-1.5 px-1.5 pb-0.5 text-body-sm text-warning">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {issues[0]?.message}
              {issues.length > 1 ? <Trans> (and {issues.length - 1} more)</Trans> : null}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

const outputShown = (output: unknown) =>
  output && typeof output === "object" && "text" in output && typeof output.text === "string"
    ? output.text
    : "";

/** A step's name over its card; it drags the card, and a double click renames it. */
function NameInput({
  name,
  label,
  onSave,
}: {
  name: string;
  label: string;
  onSave: (name: string) => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  if (value === null)
    return (
      <button
        type="button"
        title={label}
        className="min-w-0 flex-1 cursor-grab truncate rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        // A click drags or selects the card; a double click, or Enter from the keyboard, renames.
        onClick={(event) => event.detail === 0 && setValue(name)}
        onDoubleClick={() => setValue(name)}
      >
        {name}
      </button>
    );
  return (
    <input
      aria-label={label}
      value={value}
      maxLength={60}
      // biome-ignore lint/a11y/noAutofocus: the field opens on a double click to be typed in
      autoFocus
      className="nodrag min-w-0 flex-1 rounded-sm bg-transparent text-foreground outline-none"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        const next = value.trim();
        if (next && next !== name) onSave(next);
        setValue(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setValue(null);
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

function ConditionPorts({ readOnly }: { readOnly: boolean }) {
  const port = (which: Exclude<Port, "out">, label: ReactNode) => (
    <div className="relative flex h-7 items-center rounded-xl bg-muted px-3 text-body-sm">
      {label}
      <Handle
        type="source"
        id={which}
        position={Position.Right}
        className={cn(HANDLE, "-right-[13px]!")}
        isConnectable={!readOnly}
      />
    </div>
  );
  return (
    <>
      {port("yes", <Trans>Yes</Trans>)}
      {port("no", <Trans>No</Trans>)}
    </>
  );
}

/** A card's settings for its kind. */
function CardBody({ node, readOnly }: { node: RoutineNode; readOnly: boolean }) {
  const { t } = useLingui();
  const words = useCanvasWords();
  const { onChange, routine } = useCanvas();
  switch (node.kind) {
    case "start":
      return <StartContent />;
    case "bot":
      return (
        <>
          <BotRow node={node} readOnly={readOnly} always />
          <Well>
            <RefField
              nodeId={node.id}
              label={t`What it does`}
              placeholder={t`Say what this step should do`}
              value={node.instruction}
              readOnly={readOnly}
              onChange={(instruction) => onChange({ ...node, instruction })}
            />
          </Well>
        </>
      );
    case "action":
      return <ActionBody node={node} readOnly={readOnly} />;
    case "condition":
      return (
        <>
          <BotRow node={node} readOnly={readOnly} />
          <Well>
            <RefField
              nodeId={node.id}
              label={t`What it checks`}
              placeholder={t`Is the email about an order?`}
              value={node.question}
              readOnly={readOnly}
              onChange={(question) => onChange({ ...node, question })}
            />
          </Well>
        </>
      );
    case "ask":
      return (
        <>
          <Well>
            <RefField
              nodeId={node.id}
              label={t`What to show you`}
              placeholder={t`Pick a result with {}`}
              value={node.show}
              readOnly={readOnly}
              onChange={(show) => onChange({ ...node, show })}
            />
          </Well>
          <CardRow label={t`Question`}>
            {(id) => (
              <Input
                id={id}
                size="sm"
                value={node.question}
                readOnly={readOnly}
                placeholder={t`Does this look right?`}
                className="nodrag border-0 bg-transparent px-0 shadow-none dark:bg-transparent"
                onChange={(event) => onChange({ ...node, question: event.target.value })}
              />
            )}
          </CardRow>
        </>
      );
    case "send":
      return (
        <>
          <CardRow label={t`Send to`}>
            {(id) => (
              <OptionSelect<typeof node.to>
                id={id}
                size="sm"
                className="nodrag w-full"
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
          </CardRow>
          {node.to === "chat" ? null : (
            <CardRow label={node.to === "notify" ? t`Title` : t`Subject`}>
              {() => (
                <RefField
                  nodeId={node.id}
                  label={t`Title`}
                  multiline={false}
                  value={node.title}
                  readOnly={readOnly}
                  onChange={(title) => onChange({ ...node, title })}
                />
              )}
            </CardRow>
          )}
          <Well>
            <RefField
              nodeId={node.id}
              label={t`What to send`}
              placeholder={t`Say what to send, or pick a result with {}`}
              value={node.text}
              readOnly={readOnly}
              onChange={(text) => onChange({ ...node, text })}
            />
          </Well>
        </>
      );
  }
}

function Well({ children }: { children: ReactNode }) {
  return <div className="rounded-xl bg-muted px-3 py-2">{children}</div>;
}

/** Which bot does the step's work. Shown for Bot steps, and elsewhere only when there is a choice. */
function BotRow({
  node,
  readOnly,
  always = false,
}: {
  node: Extract<RoutineNode, { botId: string }>;
  readOnly: boolean;
  always?: boolean;
}) {
  const { t } = useLingui();
  const { bots, onChange } = useCanvas();
  const bot = bots.find((item) => item.id === node.botId);
  if (!always && bots.length < 2) return null;
  return (
    <CardRow label={t`Bot`}>
      {(id) => (
        <div className="flex min-w-0 items-center gap-1.5">
          {bot ? (
            <BotAvatar color={bot.color} avatarSet={bot.avatarSet} identity={bot.id} size={18} />
          ) : null}
          <OptionSelect
            id={id}
            size="sm"
            className="nodrag min-w-0 flex-1"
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
    </CardRow>
  );
}

function ActionBody({
  node,
  readOnly,
}: {
  node: Extract<RoutineNode, { kind: "action" }>;
  readOnly: boolean;
}) {
  const { t } = useLingui();
  const { onChange } = useCanvas();
  const tools = useStepTools(node.botId);
  const tool = tools.data?.find((item) => item.name === node.tool);
  return (
    <>
      <BotRow node={node} readOnly={readOnly} />
      <CardRow label={t`Action`}>
        {(id) => (
          <ToolPicker
            id={id}
            value={tool ? actionLabel(tool) : node.tool}
            tools={tools.data}
            disabled={readOnly}
            onPick={(picked) =>
              onChange({
                ...node,
                tool: picked.name,
                args: {},
                askFirst: picked.readOnly !== true,
                name:
                  node.name === actionLabel(tool ?? { name: node.tool })
                    ? actionLabel(picked)
                    : node.name,
              })
            }
          />
        )}
      </CardRow>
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
  const groups = actionGroups(tools ?? [], t`Connected apps`);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="ghost"
            size="sm"
            disabled={disabled}
            className="nodrag -ms-2 min-w-0 justify-between font-normal"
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
            {groups.map(([heading, list]) => (
              <CommandGroup key={heading} heading={heading}>
                {list.map((tool) => (
                  <CommandItem
                    key={tool.name}
                    value={`${actionLabel(tool)} ${tool.name}`}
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

/** The actions a step may take, in the catalog's groups, then each connected app's tools. */
export function actionGroups(
  tools: readonly StepTool[],
  appsHeading: string,
): [string, StepTool[]][] {
  const groups = new Map<string, StepTool[]>();
  for (const tool of tools) {
    const heading = tool.app ? appsHeading : tool.group;
    if (!heading) continue;
    groups.set(heading, [...(groups.get(heading) ?? []), tool]);
  }
  return [...groups].sort(([a], [b]) => Number(a === appsHeading) - Number(b === appsHeading));
}
