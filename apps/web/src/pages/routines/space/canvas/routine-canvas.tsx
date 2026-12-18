import "@xyflow/react/dist/base.css";
import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineGraphLayout } from "@rakazo/contracts";
import { Button, toast } from "@rakazo/ui-web";
import type {
  Connection,
  Edge,
  EdgeChangeset,
  EdgeProps,
  FinalConnectionState,
  Node,
  NodeChangeset,
} from "@xyflow/react";
import {
  Background,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import { Maximize, Minus, Plus } from "lucide-react";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { StepTool } from "./action-fields";
import type { AddChoice } from "./add-step-menu";
import { AddStepMenu } from "./add-step-menu";
import type { AddIntent, CanvasState } from "./canvas-context";
import { CanvasContext, useCanvas } from "./canvas-context";
import type { Port } from "./canvas-edit";
import { joinRefusal } from "./canvas-edit";
import { useCanvasWords } from "./canvas-words";
import { CARD_WIDTH, StepCard } from "./step-card";

const NODE_TYPES = { step: StepCard };
const EDGE_TYPES = { line: Line };
const FIT = { padding: 48, maxZoom: 1 };

/** The canvas's own colours, from the app's tokens, so both themes follow. */
const THEME = {
  "--xy-background-color": "var(--color-background)",
  "--xy-background-pattern-dots-color":
    "color-mix(in oklab, var(--color-foreground) 18%, transparent)",
  "--xy-edge-stroke": "color-mix(in oklab, var(--color-foreground) 35%, transparent)",
  "--xy-edge-stroke-selected": "var(--color-foreground)",
  "--xy-edge-stroke-width": "1.5",
  "--xy-connectionline-stroke": "var(--color-foreground)",
  "--xy-connectionline-stroke-width": "1.5",
  "--xy-selection-background-color": "color-mix(in oklab, var(--color-foreground) 6%, transparent)",
  "--xy-selection-border":
    "1px solid color-mix(in oklab, var(--color-foreground) 30%, transparent)",
  "--xy-attribution-background-color": "transparent",
} as CSSProperties;

type RoutineCanvasProps = {
  state: Omit<CanvasState, "onAdd">;
  layout: RoutineGraphLayout;
  tools: readonly StepTool[] | undefined;
  /** Positions while a step is dragged; `done` once it is let go. */
  onMove: (moved: RoutineGraphLayout, done: boolean) => void;
  onJoin: (from: string, port: Port, to: string) => void;
  onRemove: (nodeIds: string[], edgeIds: string[]) => void;
  onAdd: (choice: AddChoice, intent: AddIntent, at: { x: number; y: number }) => void;
  /** A step to bring into view, such as the first one with an issue. */
  focus: { id: string; at: number } | null;
};

export function RoutineCanvas(props: RoutineCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

type Menu = { intent: AddIntent; left: number; top: number; flow: { x: number; y: number } };

function Canvas({
  state,
  layout,
  tools,
  onMove,
  onJoin,
  onRemove,
  onAdd,
  focus,
}: RoutineCanvasProps) {
  const { t } = useLingui();
  const words = useCanvasWords();
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [measured, setMeasured] = useState<Record<string, { width: number; height: number }>>({});
  const [menu, setMenu] = useState<Menu | null>(null);
  const editable = !state.readOnly && !state.run;
  const { graph } = state;

  /** Opens the menu at a point on screen; the step lands there, or at `place` when given. */
  const openMenu = (
    intent: AddIntent,
    client: { x: number; y: number },
    place?: { x: number; y: number },
  ) => {
    const box = wrapper.current?.getBoundingClientRect();
    if (!box) return;
    const left = Math.min(Math.max(client.x - box.left, 8), Math.max(8, box.width - 328));
    const top = Math.min(Math.max(client.y - box.top, 8), Math.max(8, box.height - 400));
    setMenu({ intent, left, top, flow: flow.screenToFlowPosition(place ?? client) });
  };
  const context = useMemo<CanvasState>(
    () => ({ ...state, onAdd: openMenu }),
    // openMenu reads only refs and stable setters.
    [state],
  );

  const nodes = useMemo<Node[]>(
    () =>
      graph.nodes.map((node) => ({
        id: node.id,
        type: "step",
        className:
          "rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring/60",
        position: layout[node.id] ?? { x: 0, y: 0 },
        data: {},
        selected: selected.has(node.id),
        deletable: editable && node.kind !== "start",
        ...(measured[node.id] ? { measured: measured[node.id] } : {}),
      })),
    [graph.nodes, layout, selected, measured, editable],
  );
  const edges = useMemo<Edge[]>(
    () =>
      graph.edges.map((edge) => ({
        id: edge.id,
        type: "line",
        source: edge.from,
        sourceHandle: edge.port,
        target: edge.to,
        selected: selected.has(edge.id),
        deletable: editable,
      })),
    [graph.edges, selected, editable],
  );

  const onNodesChange = (changes: NodeChangeset<Node>) => {
    const moved: RoutineGraphLayout = {};
    let done = false;
    const nextSelected = new Set(selected);
    const sized: typeof measured = {};
    for (const change of changes) {
      if (change.type === "position" && change.position) {
        moved[change.id] = change.position;
        if (change.dragging === false) done = true;
      } else if (change.type === "position" && change.dragging === false) done = true;
      else if (change.type === "select") {
        if (change.selected) nextSelected.add(change.id);
        else nextSelected.delete(change.id);
      } else if (change.type === "dimensions" && change.dimensions)
        sized[change.id] = change.dimensions;
    }
    if (Object.keys(moved).length || done) onMove(moved, done);
    if (Object.keys(sized).length) setMeasured((now) => ({ ...now, ...sized }));
    if (changes.getByType("select").length) setSelected(nextSelected);
  };
  const onEdgesChange = (changes: EdgeChangeset<Edge>) => {
    const select = changes.getByType("select");
    if (!select.length) return;
    setSelected((now) => {
      const next = new Set(now);
      for (const change of select) {
        if (change.selected) next.add(change.id);
        else next.delete(change.id);
      }
      return next;
    });
  };
  const valid = (connection: Edge | Connection) =>
    joinRefusal(
      graph,
      connection.source,
      (connection.sourceHandle ?? "out") as Port,
      connection.target,
    ) === null;
  const onConnectEnd = (event: MouseEvent | TouchEvent, connection: FinalConnectionState) => {
    if (!("fromNode" in connection) || !connection.fromNode || connection.isValid) return;
    const from = connection.fromNode.id;
    const port = (connection.fromHandle?.id ?? "out") as Port;
    if (connection.toNode) {
      const refusal = joinRefusal(graph, from, port, connection.toNode.id);
      if (refusal) toast.error(words.refusal(refusal));
      return;
    }
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    if (point) openMenu({ kind: "after", from, port }, { x: point.clientX, y: point.clientY });
  };

  const pick = (choice: AddChoice) => {
    if (!menu) return;
    const { flow: at, intent } = menu;
    setMenu(null);
    onAdd(choice, intent, { x: at.x, y: at.y - 24 });
  };

  return (
    <CanvasContext.Provider value={context}>
      <div ref={wrapper} className="relative h-full min-h-0 w-full" style={THEME}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={(connection) =>
            onJoin(connection.source, (connection.sourceHandle ?? "out") as Port, connection.target)
          }
          onConnectEnd={onConnectEnd}
          isValidConnection={valid}
          onDelete={({ nodes: gone, edges: cut }) =>
            onRemove(
              gone.map((node) => node.id),
              cut.map((edge) => edge.id),
            )
          }
          nodesDraggable={!state.readOnly}
          nodesConnectable={editable}
          connectOnClick={false}
          deleteKeyCode={editable ? ["Backspace", "Delete"] : null}
          minZoom={0.25}
          maxZoom={1.5}
          fitView
          fitViewOptions={FIT}
          zoomOnDoubleClick={false}
          proOptions={{ hideAttribution: false }}
          attributionPosition="bottom-right"
        >
          <Background gap={20} size={1.2} />
          <ZoomControls />
          {editable ? (
            <Panel position="bottom-center" className="m-4!">
              <Button
                variant="floating"
                size="lg"
                onClick={(event) => {
                  const box = wrapper.current?.getBoundingClientRect();
                  if (!box) return;
                  const middle = box.left + box.width / 2;
                  openMenu(
                    { kind: "free" },
                    { x: middle - 160, y: event.currentTarget.getBoundingClientRect().top - 408 },
                    { x: middle - CARD_WIDTH / 2, y: box.top + box.height / 3 },
                  );
                }}
              >
                <Plus />
                <Trans>Add step</Trans>
              </Button>
            </Panel>
          ) : null}
          <FocusOn focus={focus} />
        </ReactFlow>
        {menu ? (
          <>
            <button
              type="button"
              aria-label={t`Close`}
              tabIndex={-1}
              className="absolute inset-0 z-40 cursor-default"
              onClick={() => setMenu(null)}
            />
            <div
              role="dialog"
              aria-label={t`Add step`}
              className="absolute z-50"
              style={{ left: menu.left, top: menu.top }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setMenu(null);
              }}
            >
              <AddStepMenu tools={tools} onPick={pick} />
            </div>
          </>
        ) : null}
      </div>
    </CanvasContext.Provider>
  );
}

/** Brings a step into view when asked, such as the first step with an issue. */
function FocusOn({ focus }: { focus: { id: string; at: number } | null }) {
  const flow = useReactFlow();
  useEffect(() => {
    if (focus) void flow.fitView({ ...FIT, nodes: [{ id: focus.id }], duration: 200 });
  }, [focus, flow]);
  return null;
}

function ZoomControls() {
  const { t } = useLingui();
  const flow = useReactFlow();
  const { zoom } = useViewport();
  return (
    <Panel
      position="bottom-left"
      className="m-4! flex items-center gap-0.5 rounded-xl border border-border bg-card p-0.5 shadow-sm"
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t`Zoom out`}
        onClick={() => void flow.zoomOut()}
      >
        <Minus />
      </Button>
      <span className="w-11 text-center text-body-sm tabular-nums text-muted-foreground">
        {Math.round(zoom * 100)}%
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t`Zoom in`}
        onClick={() => void flow.zoomIn()}
      >
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t`Fit to screen`}
        onClick={() => void flow.fitView(FIT)}
      >
        <Maximize />
      </Button>
    </Panel>
  );
}

/** A line between steps, with a "+" in its middle that puts a step on it. */
function Line({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  target,
}: EdgeProps) {
  const { t } = useLingui();
  const canvas = useCanvas();
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const reached = canvas.run?.states[target]?.status;
  const lit = reached && reached !== "skipped" && reached !== "blocked";
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={16}
        style={lit ? { stroke: "var(--color-foreground)" } : undefined}
      />
      {canvas.readOnly || canvas.run ? null : (
        <EdgeLabelRenderer>
          <button
            type="button"
            aria-label={t`Add a step on this line`}
            className="nodrag nopan group/plus absolute flex size-6 items-center justify-center rounded-full"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
            }}
            onClick={(event) =>
              canvas.onAdd({ kind: "edge", edgeId: id }, { x: event.clientX, y: event.clientY })
            }
          >
            <span
              className={`flex size-5 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-opacity group-hover/plus:text-foreground ${selected ? "opacity-100" : "opacity-0 group-hover/plus:opacity-100 group-focus-visible/plus:opacity-100"}`}
            >
              <Plus className="size-3" />
            </span>
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
