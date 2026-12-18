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
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { StepTool } from "./action-fields";
import { actionLabel } from "./action-fields";
import type { StepKind } from "./canvas-edit";
import { KIND_ICON, useCanvasWords } from "./canvas-words";
import { actionGroups } from "./step-card";

export type AddChoice = { kind: Exclude<StepKind, "action"> } | { kind: "action"; tool: StepTool };

/**
 * What can be added: Work (Bot, the actions), Flow (Condition, Ask me) and Finish (Send).
 * Actions sit one level down until a search reaches them.
 */
export function AddStepMenu({
  tools,
  onPick,
}: {
  tools: readonly StepTool[] | undefined;
  onPick: (choice: AddChoice) => void;
}) {
  const { t } = useLingui();
  const words = useCanvasWords();
  const [search, setSearch] = useState("");
  const [actions, setActions] = useState(false);
  const query = search.trim().toLowerCase();
  const matches = (...texts: string[]) =>
    !query || texts.some((text) => text.toLowerCase().includes(query));
  const showActions = actions || query !== "";
  const kindItem = (kind: Exclude<StepKind, "action">) => {
    const Icon = KIND_ICON[kind];
    if (!matches(words.kind(kind))) return null;
    return (
      <CommandItem key={kind} value={words.kind(kind)} onSelect={() => onPick({ kind })}>
        <Icon strokeWidth={1.75} />
        {words.kind(kind)}
      </CommandItem>
    );
  };
  const ActionIcon = KIND_ICON.action;
  return (
    <Command
      aria-label={t`Add step`}
      shouldFilter={false}
      className="w-80 rounded-xl! shadow-lg ring-1 ring-foreground/10"
      onKeyDown={(event) => {
        if (event.key === "Backspace" && actions && !search) setActions(false);
      }}
    >
      <CommandInput
        autoFocus
        value={search}
        onValueChange={setSearch}
        placeholder={t`Search steps and actions`}
      />
      <CommandList className="max-h-96">
        <CommandEmpty>
          <Trans>Nothing by that name</Trans>
        </CommandEmpty>
        {actions && !query ? (
          <CommandItem value="back" onSelect={() => setActions(false)}>
            <ChevronLeft className="rtl:rotate-180" />
            <Trans>All steps</Trans>
          </CommandItem>
        ) : null}
        {actions && !query
          ? null
          : (
              [
                [t`Work`, ["bot"]],
                [t`Flow`, ["condition", "ask"]],
                [t`Finish`, ["send"]],
              ] as const
            ).map(([heading, kinds]) => {
              const items = kinds.map(kindItem).filter(Boolean);
              const drill = heading === t`Work` && !query;
              return items.length || drill ? (
                <CommandGroup key={heading} heading={heading}>
                  {items}
                  {drill ? (
                    <CommandItem value={words.kind("action")} onSelect={() => setActions(true)}>
                      <ActionIcon strokeWidth={1.75} />
                      {words.kind("action")}
                      <ChevronRight className="ms-auto rtl:rotate-180" />
                    </CommandItem>
                  ) : null}
                </CommandGroup>
              ) : null;
            })}
        {showActions ? (
          tools ? (
            actionGroups(tools, t`Connected apps`).map(([heading, all]) => {
              const list = all.filter((tool) => matches(actionLabel(tool), heading));
              return list.length ? (
                <CommandGroup key={heading} heading={heading}>
                  {list.map((tool) => (
                    <CommandItem
                      key={tool.name}
                      value={`${actionLabel(tool)} ${heading} ${tool.name}`}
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
          )
        ) : null}
      </CommandList>
    </Command>
  );
}
