import { Trans, useLingui } from "@lingui/react/macro";
import type { AbilityLevel, BotAbilities } from "@rakazo/contracts";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useSave, useSpaceQueries } from "../../../lib/query/query";

/** The apps a bot can use, for the row that opens them. */
export function useBotAbilities(botId: string, enabled: boolean) {
  const options = useSpaceQueries().bots.abilities.queryOptions({ input: { botId } });
  return { options, query: useQuery({ ...options, enabled }) };
}

/** What the bot may do in each app it can use: Off, Ask first, or Allow without asking. */
export function BotAbilitiesPage({
  botId,
  abilities,
  staleKey,
}: {
  botId: string;
  abilities: BotAbilities | undefined;
  staleKey: readonly unknown[];
}) {
  const { t } = useLingui();
  const ids = useId();
  // A level shows as chosen at once and goes back if saving it fails.
  const [chosen, setChosen] = useState<Record<string, AbilityLevel>>({});
  const save = useSave({
    save: (input: { actionId: string; level: AbilityLevel }, rpc) =>
      rpc.bots.setAbility({ botId, ...input }),
    stale: [staleKey],
    failed: t`Could not change what it can do`,
    onFailed: (_error, input) => setChosen(({ [input.actionId]: _, ...rest }) => rest),
  });
  if (!abilities) return null;
  const levels: { level: AbilityLevel; label: string }[] = [
    { level: "off", label: t`Off` },
    { level: "ask", label: t`Ask` },
    { level: "allow", label: t`Allow` },
  ];
  return (
    <div data-testid="bot-abilities" className="space-y-5">
      {abilities.apps.map((app) => (
        <section key={app.id} aria-labelledby={`${ids}-${app.id}`}>
          <h3 id={`${ids}-${app.id}`} className="px-1 pb-1 text-body-sm text-muted-foreground">
            {app.name}
          </h3>
          <ul className="divide-y divide-border">
            {app.actions.map((action) => {
              const level = chosen[action.id] ?? action.level;
              const disabled = !abilities.canEdit;
              return (
                <li
                  key={action.id}
                  className="flex min-h-12 items-center justify-between gap-3 px-1 py-1.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-body">{action.label}</span>
                    {action.blockedByRule ? (
                      <span className="block truncate text-label text-muted-foreground">
                        <Trans>Blocked by an approval rule</Trans>
                      </span>
                    ) : null}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={action.label}
                    aria-disabled={disabled || undefined}
                    className="grid shrink-0 grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5"
                  >
                    {levels.map((option) => (
                      <label
                        key={option.level}
                        className="flex h-7 cursor-pointer items-center justify-center rounded-md px-2.5 text-body-sm text-muted-foreground transition-colors has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm has-disabled:cursor-default has-disabled:opacity-60 has-focus-visible:ring-2 has-focus-visible:ring-ring dark:has-checked:bg-input/50"
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={`${ids}-${action.id}`}
                          value={option.level}
                          checked={level === option.level}
                          disabled={disabled}
                          onChange={() => {
                            setChosen((current) => ({ ...current, [action.id]: option.level }));
                            save.run({ actionId: action.id, level: option.level });
                          }}
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
