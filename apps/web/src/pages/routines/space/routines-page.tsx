import { followStream } from "@rakazo/core";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useSpaceQueries } from "../../../lib/query/query";
import { spaceChanged } from "../../../lib/query/space-changes";
import { RoutineBuilder } from "./routine-builder";
import { RoutinesHome } from "./routines-home";

/** The Routines section: every routine, or one open in the builder. */
export function RoutinesPage() {
  const { routineId } = useParams<{ routineId?: string }>();
  const queryClient = useQueryClient();
  const queries = useSpaceQueries();
  // The chats' own stream is closed here, so this section follows the routine signal itself.
  useEffect(
    () =>
      followStream(
        (signal) => queries.notifications.subscribe.call(undefined, { signal }),
        (frame) => {
          if (frame.type === "routines" || frame.type === "runs")
            void spaceChanged(frame.type, queryClient);
        },
      ),
    [queryClient, queries],
  );
  return routineId ? <RoutineBuilder routineId={routineId} /> : <RoutinesHome />;
}
