import type {
  Routine,
  RoutineChainRun,
  RoutineGraph,
  RoutineGraphIssue,
  RoutineNode,
  RoutineNodeStates,
} from "@rakazo/contracts";
import { createContext, useContext } from "react";
import type { SpaceBot } from "../step-look";
import type { Port } from "./canvas-edit";
import type { NodeOutputs } from "./canvas-refs";

/** Where the add-step menu opens and what the step it adds joins. */
export type AddIntent =
  | { kind: "free" }
  | { kind: "after"; from: string; port: Port }
  | { kind: "edge"; edgeId: string };

/** What every card on the canvas reads: the graph it is part of and what it may do to it. */
export type CanvasState = {
  routine: Routine;
  graph: RoutineGraph;
  bots: readonly SpaceBot[];
  outputs: NodeOutputs;
  issues: ReadonlyMap<string, RoutineGraphIssue[]>;
  /** A run on screen: its states, read only. */
  run: { run: RoutineChainRun; states: RoutineNodeStates } | null;
  readOnly: boolean;
  startText: string;
  onChange: (node: RoutineNode) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onCrons: (crons: string[]) => void;
  /** Opens the add-step menu at a point on screen. */
  onAdd: (intent: AddIntent, at: { x: number; y: number }) => void;
};

export const CanvasContext = createContext<CanvasState | null>(null);

export function useCanvas(): CanvasState {
  const value = useContext(CanvasContext);
  if (!value) throw new Error("A canvas card is drawn outside its canvas");
  return value;
}
