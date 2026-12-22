import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Skeleton, ThingRow } from "@rakazo/ui-web";
import type { useBotAbilities } from "../bot-abilities";
import { BotAbilitiesList } from "../bot-abilities";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { AbilitiesPicture } from "./thing-pictures";

/** What the bot may do in its apps, and how much of it waits for a person's yes. */
export function AbilitiesThing({
  row,
  botId,
  abilities,
}: {
  row: ThingState;
  botId: string;
  abilities: ReturnType<typeof useBotAbilities>;
}) {
  const { t } = useLingui();
  const { data } = abilities.query;
  const levels = (data?.apps ?? [])
    .flatMap((app) => app.actions)
    .map((action) => (action.blockedByRule ? "off" : action.level));
  const all = levels.length;
  const asks = levels.filter((level) => level === "ask").length;
  const off = levels.filter((level) => level === "off").length;
  return (
    <ThingRow
      {...row}
      picture={<AbilitiesPicture levels={levels} />}
      name={t`What it can do`}
      summary={
        data
          ? factLine([
              asks > 0
                ? t`asks before ${asks} of ${plural(all, { one: "# action", other: "# actions" })}`
                : t`never asks first`,
              off > 0 && t`${off} off`,
            ])
          : null
      }
    >
      {data ? (
        <BotAbilitiesList botId={botId} abilities={data} staleKey={abilities.options.queryKey} />
      ) : abilities.query.isError ? (
        <p className="text-body-sm text-muted-foreground">{t`Could not load`}</p>
      ) : (
        <Skeleton className="h-9 w-full" />
      )}
    </ThingRow>
  );
}
