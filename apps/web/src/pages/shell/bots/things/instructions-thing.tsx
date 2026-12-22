import { useLingui } from "@lingui/react/macro";
import type { ListedBot } from "@rakazo/contracts";
import { ThingRow } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { useSpaceQueries } from "../../../../lib/query/query";
import { InstructionSettings } from "../instruction-settings";
import type { ThingState } from "./bot-things";
import { InstructionsPicture } from "./thing-pictures";

/** The bot's instructions, begun in the person's own words on the row. */
export function InstructionsThing({
  row,
  bot,
  canEdit,
}: {
  row: ThingState;
  bot: ListedBot;
  canEdit: boolean;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  // The list of bots may leave instructions out; the bot's own record has them.
  const detail = useQuery(queries.bots.get.queryOptions({ input: { botId: bot.id } })).data;
  const text = (bot.instructions || detail?.instructions || "").trim();
  const known = text !== "" || detail !== undefined;
  return (
    <ThingRow
      {...row}
      picture={<InstructionsPicture length={text.length} />}
      name={t`Instructions`}
      summary={text.slice(0, 200) || (known ? t`Not written` : null)}
    >
      <InstructionSettings bot={bot} canEdit={canEdit} />
    </ThingRow>
  );
}
