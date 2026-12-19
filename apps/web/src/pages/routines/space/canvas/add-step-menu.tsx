import { Trans, useLingui } from "@lingui/react/macro";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Spinner,
} from "@rakazo/ui-web";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { StepKind } from "./canvas-edit";
import { KIND_ICON, useCanvasWords } from "./canvas-words";
import type { StepTool } from "./step-tools";
import { actionLabel } from "./step-tools";

export type AddChoice = { kind: Exclude<StepKind, "action"> } | { kind: "action"; tool: StepTool };

const VERBS = ["bot", "ask", "condition", "send"] as const;

/** Where the connection an unavailable tool needs is set up; none where no page sets it up. */
function connectHref(tool: StepTool, botId: string): string | null {
  switch (tool.name) {
    case "read_email":
    case "delete_email":
    case "send_email":
      return `/app/${botId}`;
    case "workspace_calendar":
      return "/app?settings=labs";
    case "place_call":
      return "/app?settings=voice";
    default:
      return null;
  }
}

/** Available actions in the server's groups, connected apps' tools last. */
function actionGroups(tools: readonly StepTool[], appsHeading: string): [string, StepTool[]][] {
  const groups = new Map<string, StepTool[]>();
  for (const tool of tools) {
    const heading = tool.app ? appsHeading : tool.group;
    if (!heading || tool.available === false) continue;
    groups.set(heading, [...(groups.get(heading) ?? []), tool]);
  }
  return [...groups].sort(([a], [b]) => Number(a === appsHeading) - Number(b === appsHeading));
}

/**
 * What can be added: what to have done first, then the actions by what they work on. Actions
 * this install or bot cannot run yet are listed last with where to connect them.
 */
export function AddStepMenu({
  tools,
  botId,
  onPick,
}: {
  tools: readonly StepTool[] | undefined;
  botId: string;
  onPick: (choice: AddChoice) => void;
}) {
  const { t } = useLingui();
  const words = useCanvasWords();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = (...texts: string[]) =>
    !query || texts.some((text) => text.toLowerCase().includes(query));
  const verbs = VERBS.filter((kind) => matches(words.verb(kind)));
  const ActionIcon = KIND_ICON.action;
  const unavailable = (tools ?? []).filter(
    (tool) => tool.available === false && matches(actionLabel(tool), tool.group ?? ""),
  );
  return (
    <Command
      aria-label={t`Add step`}
      shouldFilter={false}
      className="w-80 rounded-[18px]! p-1.5 shadow-lg ring-1 ring-foreground/10"
    >
      <CommandInput autoFocus value={search} onValueChange={setSearch} placeholder={t`Search`} />
      <CommandList className="max-h-[26rem]">
        {unavailable.length ? null : (
          <CommandEmpty>
            <Trans>Nothing by that name</Trans>
          </CommandEmpty>
        )}
        {verbs.length ? (
          <CommandGroup>
            {verbs.map((kind) => {
              const Icon = KIND_ICON[kind];
              return (
                <CommandItem key={kind} value={kind} onSelect={() => onPick({ kind })}>
                  <Icon strokeWidth={1.75} />
                  {words.verb(kind)}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ) : null}
        {tools ? (
          actionGroups(tools, t`Connected apps`).map(([heading, all]) => {
            const list = all.filter((tool) => matches(actionLabel(tool), heading));
            return list.length ? (
              <CommandGroup key={heading} heading={heading}>
                {list.map((tool) => (
                  <CommandItem
                    key={tool.name}
                    value={`${heading} ${tool.name}`}
                    onSelect={() => onPick({ kind: "action", tool })}
                  >
                    <ActionIcon strokeWidth={1.75} />
                    {actionLabel(tool)}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null;
          })
        ) : (
          <div className="flex justify-center p-4">
            <Spinner />
          </div>
        )}
        {unavailable.length ? (
          <CommandGroup heading={t`Not connected yet`}>
            {unavailable.map((tool) => {
              const href = connectHref(tool, botId);
              return (
                <div
                  key={tool.name}
                  className="flex h-8 items-center gap-2 rounded-md px-2 text-body text-faint-foreground"
                >
                  <ActionIcon aria-hidden className="size-4" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1 truncate">{actionLabel(tool)}</span>
                  {href ? (
                    <Link
                      to={href}
                      className="text-body-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      <Trans>Connect</Trans>
                    </Link>
                  ) : null}
                </div>
              );
            })}
          </CommandGroup>
        ) : null}
      </CommandList>
    </Command>
  );
}
