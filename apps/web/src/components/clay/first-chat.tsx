import { Trans, useLingui } from "@lingui/react/macro";
import { Button, clayVars } from "@rakazo/ui-web";
import { X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Notice } from "../Notice";
import type { BotLook } from "./bot-face";
import { BotFace } from "./bot-face";
import "./chat-clay.css";

/** A bot's opening question on the empty chat, with what to start from under it. */
export function FirstChatQuestion({
  question,
  options = [],
  disabled = false,
  error,
  onChoose,
  onDismiss,
}: {
  question?: ReactNode;
  options?: readonly { id: string; label: ReactNode }[];
  disabled?: boolean;
  error?: string | null;
  onChoose?: (id: string) => void;
  onDismiss?: () => void;
}) {
  const { t } = useLingui();
  return (
    <section className="first-chat" data-testid="first-chat">
      <h1>{question ?? <Trans>What do you want me on first?</Trans>}</h1>
      {options.length ? (
        <div className="first-chat-options">
          {options.map((option) => (
            <Button
              key={option.id}
              variant="outline"
              disabled={disabled}
              onClick={() => onChoose?.(option.id)}
              className="h-auto min-h-11 justify-start rounded-[13px] border-input bg-card px-3.5 py-2.5 text-start whitespace-normal"
            >
              {option.label}
            </Button>
          ))}
          {onDismiss ? (
            <Button
              variant="text"
              size="sm"
              disabled={disabled}
              onClick={onDismiss}
              className="justify-self-start px-1"
            >
              <X aria-hidden />
              {t`Dismiss`}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </section>
  );
}

const LEAN_SIZE = 230;

/** The bot behind the composer of its first chat, holding its edge. */
export function ComposerLean({ bot }: { bot: BotLook }) {
  return (
    <div
      aria-hidden="true"
      data-testid="composer-lean"
      className="composer-lean"
      style={{ ...clayVars(bot.color, bot.id) } as CSSProperties}
    >
      <BotFace bot={bot} size={LEAN_SIZE} />
    </div>
  );
}
