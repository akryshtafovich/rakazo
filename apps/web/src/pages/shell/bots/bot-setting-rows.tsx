import { Trans, useLingui } from "@lingui/react/macro";
import { Button, OptionSelect, Switch } from "@rakazo/ui-web";
import { ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";

export type BotSettingRow = {
  id: string;
  label: string;
  /** What that means; said under the row after a change, or when it cannot change. */
  meaning: string;
  on: boolean;
  /** The two values by name, off first, for a setting that is a choice rather than on or off. */
  options?: readonly [string, string];
  /** Cannot be changed here. */
  locked?: boolean;
  /** Why it cannot change, when there is something to say. */
  why?: string;
  flip: () => void;
  /** More to choose behind it. */
  more?: { label: string; open: () => void };
};

/** The bot's everyday settings as rows: a switch for on or off, a menu for a choice of two. */
export function BotSettingRows({ rows }: { rows: readonly BotSettingRow[] }) {
  const { t } = useLingui();
  const [before, setBefore] = useState<{ id: string; on: boolean } | null>(null);
  const change = (row: BotSettingRow, on: boolean) => {
    if (row.locked || on === row.on) return;
    setBefore({ id: row.id, on: row.on });
    row.flip();
  };
  return (
    <fieldset aria-label={t`Quick settings`} className="min-w-0 divide-y divide-border">
      {rows.map((row) => {
        const changed = before?.id === row.id && before.on !== row.on;
        const note = changed ? row.meaning : row.locked ? row.why : undefined;
        const labelId = `${row.id}-label`;
        return (
          <Fragment key={row.id}>
            <div className="flex min-h-11 items-center gap-2.5 px-1">
              <span id={labelId} className="min-w-0 flex-1 truncate text-body font-medium">
                {row.label}
              </span>
              {row.options ? (
                <span className="flex min-w-0 items-center gap-2">
                  <BotPick />
                  <OptionSelect
                    id={row.id}
                    aria-labelledby={labelId}
                    className="-me-2 w-fit min-w-0 border-transparent text-muted-foreground hover:bg-accent hover:text-foreground dark:bg-transparent dark:hover:bg-accent"
                    value={row.on ? "on" : "off"}
                    disabled={row.locked}
                    onValueChange={(next) => change(row, next === "on")}
                    options={[
                      { value: "off", label: row.options[0] },
                      { value: "on", label: row.options[1] },
                    ]}
                  />
                </span>
              ) : (
                <>
                  {row.more ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={row.more.label}
                      title={row.more.label}
                      onClick={row.more.open}
                      className="text-muted-foreground"
                    >
                      <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
                    </Button>
                  ) : null}
                  <Switch
                    id={row.id}
                    aria-labelledby={labelId}
                    checked={row.on}
                    disabled={row.locked}
                    onCheckedChange={(on) => change(row, on)}
                  />
                </>
              )}
            </div>
            {note ? (
              <div
                role="status"
                className="flex items-start justify-between gap-2.5 border-t-0! px-1 pb-2.5 text-label text-muted-foreground"
              >
                <p>{note}</p>
                {changed ? (
                  <button
                    type="button"
                    className="shrink-0 rounded-sm text-foreground underline underline-offset-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => {
                      setBefore(null);
                      row.flip();
                    }}
                  >
                    <Trans>Undo</Trans>
                  </button>
                ) : null}
              </div>
            ) : null}
          </Fragment>
        );
      })}
    </fieldset>
  );
}

/** The bot's thumbprint: marks what was picked for this bot, in its own clay. */
export function BotPick() {
  return <span aria-hidden className="size-2 shrink-0 rounded-full bg-(--clay-main)" />;
}
