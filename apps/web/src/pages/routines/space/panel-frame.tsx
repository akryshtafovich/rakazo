import { useLingui } from "@lingui/react/macro";
import { Button } from "@rakazo/ui-web";
import { X } from "lucide-react";
import type { ReactNode } from "react";

/** The panel beside the canvas: a title, its actions, and what it is about under them. */
export function PanelFrame({
  label,
  title,
  actions,
  onClose,
  children,
}: {
  label: string;
  title: ReactNode;
  actions?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <aside
      aria-label={label}
      className="flex w-[400px] shrink-0 flex-col overflow-y-auto border-border border-s bg-card"
    >
      <div className="flex min-h-14 items-center gap-1 ps-6 pe-3 pt-3">
        <div className="min-w-0 flex-1">{title}</div>
        {actions}
        {onClose ? (
          <Button variant="ghost" size="icon" aria-label={t`Close`} onClick={onClose}>
            <X />
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-5 px-6 pt-3 pb-6">{children}</div>
    </aside>
  );
}
