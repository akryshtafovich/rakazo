import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@rakazo/ui-web";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import { useId, useState } from "react";

export type BotSettingTile = {
  id: string;
  icon: LucideIcon;
  label: string;
  /** What is set now, in a word or two. */
  value: string;
  /** What that means; shown under the tiles for the one being looked at. */
  meaning: string;
  on: boolean;
  /** Cannot be changed here; `meaning` then says why when there is something to say. */
  locked?: boolean;
  flip: () => void;
  /** More to choose behind it. */
  more?: { label: string; open: () => void };
};

/** One tap changes a setting; after a change, the line under the tiles says what it means and takes it back. */
export function BotSettingTiles({ tiles }: { tiles: readonly BotSettingTile[] }) {
  const { t } = useLingui();
  const ids = useId();
  const [last, setLast] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [before, setBefore] = useState<{ id: string; on: boolean } | null>(null);
  const shown = tiles.find((tile) => tile.id === (over ?? last));
  const changed =
    before && shown?.id === before.id && shown.on !== before.on && !shown.locked ? shown : null;
  return (
    <div className="@container">
      <fieldset
        aria-label={t`Quick settings`}
        className="grid min-w-0 grid-cols-2 gap-2 @lg:grid-cols-3"
      >
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.id}
              data-on={tile.on}
              className="group/tile relative flex min-w-0 last:odd:col-span-2 @lg:last:odd:col-span-1 rounded-2xl bg-background transition-colors data-[on=true]:bg-secondary"
              onPointerEnter={(event) => event.pointerType === "mouse" && setOver(tile.id)}
              onPointerLeave={() => setOver(null)}
            >
              <button
                type="button"
                role="switch"
                id={tile.id}
                aria-checked={tile.on}
                aria-disabled={tile.locked || undefined}
                aria-labelledby={`${ids}-${tile.id}-label`}
                aria-describedby={`${ids}-${tile.id}-value`}
                className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-2.5 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-default aria-disabled:opacity-60"
                onFocus={() => setLast(tile.id)}
                onClick={() => {
                  setLast(tile.id);
                  if (tile.locked) return;
                  setBefore({ id: tile.id, on: tile.on });
                  tile.flip();
                }}
              >
                <span
                  aria-hidden
                  className="grid @max-[19rem]:hidden size-8.5 shrink-0 place-items-center rounded-full text-muted-foreground ring-1 ring-border transition-colors ring-inset group-data-[on=true]/tile:bg-primary group-data-[on=true]/tile:text-primary-foreground group-data-[on=true]/tile:ring-0"
                >
                  <Icon className="size-4.5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0">
                  <span
                    id={`${ids}-${tile.id}-label`}
                    className="block truncate text-body font-semibold text-foreground"
                  >
                    {tile.label}
                  </span>
                  <span
                    id={`${ids}-${tile.id}-value`}
                    className="block truncate text-label text-muted-foreground"
                  >
                    {tile.value}
                  </span>
                </span>
              </button>
              {tile.more ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tile.more.label}
                  title={tile.more.label}
                  onClick={tile.more.open}
                  className="me-1 self-center text-muted-foreground"
                >
                  <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
                </Button>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <div className="flex min-h-6 items-start justify-between gap-2.5 px-1 pt-2 text-label text-muted-foreground empty:hidden">
        <p role="status">
          {changed ? (
            changed.meaning
          ) : shown?.locked && shown.meaning ? (
            shown.meaning
          ) : tiles.every((tile) => tile.locked) ? (
            <Trans>Only people who can edit this bot can change these.</Trans>
          ) : null}
        </p>
        {changed ? (
          <button
            type="button"
            className="shrink-0 rounded-sm text-foreground underline underline-offset-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
              setBefore(null);
              changed.flip();
            }}
          >
            <Trans>Undo</Trans>
          </button>
        ) : null}
      </div>
    </div>
  );
}
