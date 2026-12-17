import { useParams } from "react-router-dom";
import { RoutineBuilder } from "./routine-builder";
import { RoutinesHome } from "./routines-home";

/** The Routines section: every routine, or one open in the builder. */
export function RoutinesPage() {
  const { routineId } = useParams<{ routineId?: string }>();
  return routineId ? <RoutineBuilder routineId={routineId} /> : <RoutinesHome />;
}
