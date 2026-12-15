import { cn } from "@rakazo/ui-web";
import type { MouseEvent, ReactNode } from "react";
import { Link } from "react-router-dom";

export type DriveItem = {
  id: string;
  name: string;
  detail?: string;
  to: string;
  icon: (view: DriveView) => ReactNode;
};
export type DriveView = "grid" | "list";

/**
 * Folders or files. With the details pane on screen a first click selects and a second opens, so a
 * double click opens too; without it there is nothing to select for, and one click opens.
 */
export function DriveItems({
  items,
  view,
  selectedId,
  onSelect,
}: {
  items: DriveItem[];
  view: DriveView;
  selectedId: string | null;
  /** Null while the details pane is hidden. */
  onSelect: ((id: string) => void) | null;
}) {
  const grid = view === "grid";
  return (
    <div
      className={
        grid
          ? "grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-x-3 gap-y-4"
          : "flex flex-col gap-0.5"
      }
    >
      {items.map((item) => {
        const selected = item.id === selectedId;
        const select = (event: MouseEvent) => {
          if (!onSelect || selected || event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          onSelect(item.id);
        };
        return (
          <Link
            key={item.id}
            to={item.to}
            onClick={select}
            aria-current={selected ? "true" : undefined}
            className={cn(
              "min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              selected ? "bg-accent" : "hover:bg-accent/50",
              grid
                ? "flex flex-col items-center gap-0.5 rounded-2xl px-2 pt-3.5 pb-3 text-center"
                : "flex min-h-11 items-center gap-3 rounded-lg px-3 py-1.5",
            )}
          >
            <span
              aria-hidden="true"
              className={
                grid ? "mb-1.5 grid h-20 place-items-center" : "grid w-8 place-items-center"
              }
            >
              {item.icon(view)}
            </span>
            <span
              className={cn(
                "text-body font-medium text-foreground",
                grid ? "line-clamp-2 max-w-full wrap-anywhere" : "min-w-0 flex-1 truncate",
              )}
            >
              {item.name}
            </span>
            {item.detail ? (
              <span className="shrink-0 text-label text-muted-foreground">{item.detail}</span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}
