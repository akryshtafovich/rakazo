import { useLingui } from "@lingui/react/macro";
import { buttonVariants } from "@rakazo/ui-web";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { WindowChrome } from "../../../components/WindowChrome";
import { desktopBridge } from "../../../lib/platform/desktop";
import { useAppRail } from "../../shell/app-rail";

/** The section's top bar. Without the rail, Back leads to `back` or to the chats. */
export function PageBar({
  title,
  back,
  children,
}: {
  title: ReactNode;
  back?: { to: string; label: string };
  children?: ReactNode;
}) {
  const { t } = useLingui();
  const rail = useAppRail();
  const way = back ?? (rail ? null : { to: "/app", label: t`Chats` });
  return (
    <header className="app-drag flex h-14 shrink-0 items-center gap-2 border-border border-b px-4">
      {desktopBridge() ? <WindowChrome besideRail={rail} /> : null}
      {way ? (
        <Link
          to={way.to}
          aria-label={way.label}
          className={`app-no-drag ${buttonVariants({ variant: "ghost", size: "icon" })}`}
        >
          <ChevronLeft className="rtl:rotate-180" />
        </Link>
      ) : null}
      <div className="app-no-drag flex min-w-0 flex-1 items-center gap-2">
        {typeof title === "string" ? (
          <div className="min-w-0 truncate">
            <h1>{title}</h1>
          </div>
        ) : (
          title
        )}
      </div>
      <div className="app-no-drag flex shrink-0 items-center gap-2">{children}</div>
    </header>
  );
}
