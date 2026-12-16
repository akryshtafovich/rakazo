import { useLingui } from "@lingui/react/macro";
import { cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@rakazo/ui-web";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { isNumberColumn } from "./csv";

export const MAX_TABLE_ROWS = 2_000;

/** Comma-separated values as a table. A click on a column sorts by it, a second one turns it over. */
export function CsvTable({ rows }: { rows: readonly string[][] }) {
  const { i18n } = useLingui();
  const [sort, setSort] = useState<{ column: number; down: boolean } | null>(null);
  const [head = [], ...body] = rows;
  const numeric = useMemo(
    () => head.map((_, column) => isNumberColumn(rows.slice(1), column)),
    [rows],
  );
  const shown = useMemo(() => {
    if (!sort) return body;
    const { column, down } = sort;
    const compare = numeric[column]
      ? (a: string, b: string) => Number(a) - Number(b)
      : new Intl.Collator(i18n.locale, { numeric: true }).compare;
    return body.toSorted((a, b) => compare(a[column] ?? "", b[column] ?? "") * (down ? -1 : 1));
  }, [rows, sort, numeric, i18n.locale]);
  return (
    <div
      data-file-preview-body
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Focus the file body for keyboard selection.
      tabIndex={0}
      className="h-full outline-none *:data-[slot=table-container]:h-full"
    >
      <Table className="tabular-nums">
        <TableHeader>
          <TableRow>
            {head.map((name, column) => {
              const sorted = sort?.column === column ? sort : null;
              const Arrow = sorted?.down ? ArrowDown : ArrowUp;
              return (
                <TableHead
                  key={column}
                  aria-sort={sorted ? (sorted.down ? "descending" : "ascending") : "none"}
                  className="sticky top-0 bg-popover p-0 shadow-[inset_0_-1px_0_var(--border)]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort((now) => ({
                        column,
                        down: now?.column === column ? !now.down : false,
                      }))
                    }
                    className={cn(
                      "flex w-full items-center gap-1 px-4.5 py-3 font-medium outline-none hover:bg-accent focus-visible:bg-accent",
                      numeric[column] && "justify-end",
                    )}
                  >
                    {name}
                    {sorted ? <Arrow className="size-3.5" aria-hidden="true" /> : null}
                  </button>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row, index) => (
            <TableRow key={index}>
              {head.map((_, column) => (
                <TableCell
                  key={column}
                  className={cn("px-4.5 py-2.5 whitespace-nowrap", numeric[column] && "text-end")}
                >
                  {row[column]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
