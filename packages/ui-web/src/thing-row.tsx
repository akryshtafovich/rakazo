import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import { ChevronDown } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { useState } from "react";

/**
 * One thing something has: a small picture, its name, a line that says how it is now, and
 * everything about it, opened in place. The picture is decorative, so the line carries all it
 * shows. A direct action sits beside the row's button, never inside it.
 */
export function ThingRow({
  ref,
  picture,
  name,
  summary,
  action,
  open,
  onOpenChange,
  children,
  "data-testid": testId,
}: {
  ref?: Ref<HTMLDivElement>;
  /** Drawn in 48 by 40. */
  picture: ReactNode;
  name: ReactNode;
  summary: ReactNode;
  action?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  "data-testid"?: string;
}) {
  // Drawn on the first opening and kept after it: costly reads wait, and drafts stay.
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return (
    <CollapsiblePrimitive.Root
      ref={ref}
      data-slot="thing-row"
      data-testid={testId}
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      className="relative not-first:before:absolute not-first:before:start-20 not-first:before:end-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center">
        {/* Spans the action's column too, so every chevron stands in one line. */}
        <CollapsiblePrimitive.Trigger className="group/thing col-span-full row-start-1 grid min-h-16 grid-cols-subgrid items-center rounded-xl py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <span className="flex min-w-0 items-center gap-3 ps-5 pe-2">
            <span aria-hidden="true" className="grid h-10 w-12 shrink-0 place-items-center">
              {picture}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold text-foreground">{name}</span>
              <span className="line-clamp-2 text-body-sm wrap-anywhere text-muted-foreground empty:hidden group-hover/thing:text-foreground">
                {/* A person's own words read their way while the line stays under the name. */}
                {summary ? <bdi>{summary}</bdi> : null}
              </span>
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="col-start-3 me-4 ms-2 size-4 text-muted-foreground transition-transform duration-150 group-hover/thing:text-foreground group-aria-expanded/thing:rotate-180 motion-reduce:transition-none"
          />
        </CollapsiblePrimitive.Trigger>
        {action ? <div className="z-1 col-start-2 row-start-1">{action}</div> : null}
      </div>
      <CollapsiblePrimitive.Panel keepMounted={opened}>
        <div className="mx-3 mb-3 rounded-xl bg-card p-3">{children}</div>
      </CollapsiblePrimitive.Panel>
    </CollapsiblePrimitive.Root>
  );
}
