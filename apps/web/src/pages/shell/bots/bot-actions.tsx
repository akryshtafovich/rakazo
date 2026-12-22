import { Trans, useLingui } from "@lingui/react/macro";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@rakazo/ui-web";
import { Ellipsis } from "lucide-react";

/** What can be done with the whole bot or its chat: rare, so behind one button beside Close. */
export function BotActions({
  onExport,
  onShare,
  onClear,
}: {
  onExport: () => void;
  onShare?: () => void;
  onClear?: () => void;
}) {
  const { t } = useLingui();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            data-testid="bot-actions"
            variant="floating"
            size="icon-lg"
            aria-label={t`More`}
            title={t`More`}
          />
        }
      >
        <Ellipsis className="size-4.5" strokeWidth={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onExport}>
          <Trans>Export</Trans>
        </DropdownMenuItem>
        {onShare ? (
          <DropdownMenuItem onClick={onShare}>
            <Trans>Share as template</Trans>
          </DropdownMenuItem>
        ) : null}
        {onClear ? (
          <DropdownMenuItem variant="destructive" onClick={onClear}>
            <Trans>Clear conversation</Trans>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
