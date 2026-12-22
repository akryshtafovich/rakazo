import { useLingui } from "@lingui/react/macro";
import type { ComputerMode } from "@rakazo/contracts";
import { Button, ThingRow } from "@rakazo/ui-web";
import { ComputerAwake } from "../../../../components/computers/ComputerAwake";
import { ComputerHomeVersions } from "../../../../components/computers/ComputerHomeVersions";
import type { BotComputer } from "../../computers/bot-computer";
import { BotChoice } from "../bot-choice";
import { BrowserRoutingSetting } from "../browser-routing-setting";
import type { ThingState } from "./bot-things";
import { factLine } from "./facts";
import { ComputerPicture } from "./thing-pictures";

/** The bot's computer: its state and Wake or Open, then its screen, who shares it and its upkeep. */
export function ComputerThing({
  id,
  row,
  botId,
  computer,
  mode,
  onModeChange,
  canEdit,
  limited,
}: {
  id: string;
  row: ThingState;
  botId: string;
  computer: BotComputer | null;
  mode: ComputerMode;
  onModeChange: (mode: ComputerMode) => void;
  canEdit: boolean;
  /** Only selected people can use the bot, which takes a computer of its own. */
  limited: boolean;
}) {
  const { t } = useLingui();
  const state = computer?.state;
  const said =
    state === "asleep"
      ? t`Asleep`
      : state === "starting"
        ? t`Starting`
        : state === "on"
          ? t`On`
          : state === "failed"
            ? t`Needs attention`
            : state === "unavailable"
              ? t`Not available`
              : state === "yours"
                ? t`Your own computer`
                : state === "busy"
                  ? computer?.busyWith && t`${computer.busyWith} is using it`
                  : null;
  const lit = state === "on" || state === "busy" || state === "yours";
  const wakes = state === "asleep" || state === "unknown";
  return (
    <ThingRow
      {...row}
      picture={<ComputerPicture on={lit} shared={mode === "team"} />}
      name={t`Computer`}
      summary={factLine([said, mode === "team" ? t`shared with other bots` : t`not shared`])}
      action={
        computer?.onOpen ? (
          <Button
            variant="secondary"
            data-testid="computer-open"
            aria-label={wakes ? t`Wake computer` : t`Open computer`}
            onClick={computer.onOpen}
          >
            {wakes ? t`Wake` : t`Open`}
          </Button>
        ) : null
      }
    >
      <div className="space-y-3">
        {/* The live screen runs only while it can be seen. */}
        {row.open ? computer?.screen : null}
        <BotChoice<ComputerMode>
          id={`${id}-own-computer`}
          label={t`Computer`}
          value={mode}
          disabled={!canEdit || limited}
          options={[
            { value: "team", label: t`Shared with other bots` },
            { value: "dedicated", label: t`Its own` },
          ]}
          onChange={onModeChange}
          note={
            limited && canEdit ? t`Stays its own while only selected people can use it.` : undefined
          }
        />
        <div className="empty:hidden">
          {/* Its own padding is wider than the rows it stands with here. */}
          <div className="-mx-3 empty:hidden">
            {canEdit ? <ComputerAwake botId={botId} /> : null}
          </div>
          <ComputerHomeVersions botId={botId} />
          <BrowserRoutingSetting botId={botId} />
        </div>
      </div>
    </ThingRow>
  );
}
