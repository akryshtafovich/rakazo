import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineNode } from "@rakazo/contracts";
import { BotAvatar, cn } from "@rakazo/ui-web";
import type { NodeProps } from "@xyflow/react";
import { Handle, Position } from "@xyflow/react";
import { Check, CircleAlert, Plus, TriangleAlert } from "lucide-react";
import { nodeRunWords } from "../runs/run-words";
import { useCanvas } from "./canvas-context";
import { NODE_WIDTH } from "./canvas-layout";
import { KIND_ICON } from "./canvas-words";
import { stepSummary } from "./step-summary";
import { useStepTools } from "./step-tools";

const PORT =
  "size-2! min-w-0! min-h-0! rounded-full! border! border-card! bg-muted-foreground/70! transition-colors hover:bg-foreground!";

/** One step on the canvas: its mark, its name and one line of what it does or did. */
export function StepNode({ id, selected }: NodeProps) {
  const canvas = useCanvas();
  const node = canvas.graph.nodes.find((item) => item.id === id);
  if (!node) return null;
  const run = canvas.run;
  const state = run?.states[id];
  const finished = run ? !["running", "waiting"].includes(run.run.status) : false;
  const words = run
    ? nodeRunWords(node, state, { finished, declared: canvas.outputs(id) ?? null })
    : null;
  const issues = run ? [] : (canvas.issues.get(id) ?? []);
  const warnings = run ? [] : (canvas.warnings.get(id) ?? []);
  const editable = !canvas.readOnly && !run;
  const sink = !canvas.graph.edges.some((edge) => edge.from === id);
  return (
    <div style={{ width: NODE_WIDTH }} className="relative">
      <div
        data-step={id}
        className={cn(
          "grid min-h-14 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-[14px] border bg-card py-2 ps-3 pe-3.5 transition-colors",
          selected ? "border-foreground ring-1 ring-foreground ring-inset" : "border-border",
          !selected && "hover:border-foreground/20",
          words?.tone === "failed" && !selected && "border-destructive/60",
          words?.tone === "quiet" && "opacity-55",
        )}
      >
        {node.kind === "start" ? null : (
          <Handle type="target" position={Position.Top} className={PORT} isConnectable={editable} />
        )}
        <StepMark node={node} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-body">
            {node.kind === "start" ? canvas.start.title : node.name}
          </span>
          <StepLine node={node} words={words} />
        </span>
        <span className="flex items-center text-faint-foreground">
          {words?.tone === "done" ? <Check aria-hidden className="size-4" /> : null}
          {words?.tone === "failed" ? (
            <CircleAlert aria-hidden className="size-4 text-destructive" />
          ) : null}
          {issues.length ? (
            <CircleAlert aria-label={issues[0]?.message} className="size-4 text-warning" />
          ) : warnings.length ? (
            <TriangleAlert aria-label={warnings[0]?.message} className="size-4 text-warning" />
          ) : null}
        </span>
        {node.kind === "condition" ? (
          <ConditionPorts editable={editable} />
        ) : (
          <Handle
            type="source"
            id="out"
            position={Position.Bottom}
            className={PORT}
            isConnectable={editable}
          />
        )}
      </div>
      {editable && sink && node.kind !== "condition" ? <AddBelow from={id} /> : null}
    </div>
  );
}

function StepMark({ node }: { node: RoutineNode }) {
  const { bots } = useCanvas();
  if (node.kind === "bot" || node.kind === "action") {
    const bot = bots.find((item) => item.id === node.botId);
    if (bot)
      return (
        <span className="flex size-6 items-center justify-center">
          <BotAvatar color={bot.color} avatarSet={bot.avatarSet} identity={bot.id} size={20} />
        </span>
      );
  }
  const Icon = KIND_ICON[node.kind];
  return (
    <span className="flex size-6 items-center justify-center text-muted-foreground">
      <Icon aria-hidden className="size-4" strokeWidth={1.75} />
    </span>
  );
}

/** The line under the name: the run's words for this step, else what it does. */
function StepLine({
  node,
  words,
}: {
  node: RoutineNode;
  words: ReturnType<typeof nodeRunWords> | null;
}) {
  const canvas = useCanvas();
  const tools = useStepTools(node.kind === "action" ? node.botId : null);
  if (words)
    return (
      <span
        className={cn(
          "block truncate text-body-sm",
          words.tone === "waiting" ? "font-medium text-foreground" : "text-muted-foreground",
        )}
      >
        {node.kind === "start" && words.tone === "done" ? canvas.start.summary : words.text}
      </span>
    );
  const text =
    node.kind === "start"
      ? canvas.start.summary
      : stepSummary(node, {
          graph: canvas.graph,
          outputs: canvas.outputs,
          tool:
            node.kind === "action"
              ? tools.data?.find((tool) => tool.name === node.tool)
              : undefined,
        });
  return text ? (
    <span className="block truncate text-body-sm text-muted-foreground">{text}</span>
  ) : null;
}

/** A Condition's two ports, Yes on the left and No on the right, each named under it. */
function ConditionPorts({ editable }: { editable: boolean }) {
  const port = (which: "yes" | "no", left: string) => (
    <>
      <Handle
        type="source"
        id={which}
        position={Position.Bottom}
        className={PORT}
        style={{ left }}
        isConnectable={editable}
      />
      <span
        className="pointer-events-none absolute top-full mt-1 -translate-x-1/2 text-faint-foreground text-label"
        style={{ left }}
      >
        {which === "yes" ? <Trans>Yes</Trans> : <Trans>No</Trans>}
      </span>
    </>
  );
  return (
    <>
      {port("yes", "30%")}
      {port("no", "70%")}
    </>
  );
}

/** The "+" under a step nothing follows yet: a step added there goes under it, joined. */
function AddBelow({ from }: { from: string }) {
  const { t } = useLingui();
  const canvas = useCanvas();
  return (
    <div className="absolute start-1/2 top-full flex -translate-x-1/2 flex-col items-center rtl:translate-x-1/2">
      <span aria-hidden className="h-4 w-px bg-foreground/25" />
      <button
        type="button"
        aria-label={t`Add a step after this one`}
        className="nodrag nopan flex size-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={(event) => {
          event.stopPropagation();
          canvas.onAdd(
            { kind: "after", from, port: "out" },
            { x: event.clientX, y: event.clientY },
          );
        }}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
