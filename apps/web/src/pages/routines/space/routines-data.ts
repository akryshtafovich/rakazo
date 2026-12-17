import type { Routine, RoutineStep } from "@rakazo/contracts";
import { useQuery } from "@tanstack/react-query";
import { takeInitialBootstrap } from "../../../lib/bootstrap";
import { useSpaceQueries } from "../../../lib/query/query";

const NO_BOTS: never[] = [];

/** The space's bots and the person's time zone, as the shell last loaded them. */
export function useSpaceBots() {
  const queries = useSpaceQueries();
  const bootstrap = useQuery({
    queryKey: queries.bootstrap.queryKey({ input: {} }),
    queryFn: () => takeInitialBootstrap(),
  }).data;
  return {
    bots: bootstrap?.bots ?? NO_BOTS,
    timezone: bootstrap?.me?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

export function useSpaceRoutines() {
  const queries = useSpaceQueries();
  return useQuery(queries.routines.space.queryOptions({ input: {} }));
}

export function useWaitingRuns() {
  const queries = useSpaceQueries();
  return useQuery(queries.routines.waiting.queryOptions({ input: {} }));
}

/** What the builder edits: the draft when there is one, else the live steps. */
export function editedSteps(routine: Routine): RoutineStep[] {
  return routine.draftSteps ?? routine.steps ?? [];
}

export function hasUnpublishedDraft(routine: Routine): boolean {
  return routine.draftSteps != null;
}

/** Every bot a routine's steps use, its own bot first. */
export function routineBotIds(routine: Routine): string[] {
  const ids = new Set<string>([routine.botId]);
  const visit = (steps: readonly RoutineStep[]) => {
    for (const step of steps) {
      if (step.kind === "bot") ids.add(step.botId);
      if (step.kind === "condition") {
        visit(step.yes);
        visit(step.no);
      }
    }
  };
  visit(editedSteps(routine));
  return [...ids];
}
