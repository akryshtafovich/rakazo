import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ListedBot } from "@rakazo/contracts";
import { isEmptyBotMemory } from "@rakazo/contracts/bot-memory";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FieldLabel,
} from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import { useId } from "react";
import { useSpaceQueries } from "../../../lib/query/query";

/** A setting with a page of its own, one step in from the sheet. */
export type BotSettingPage =
  | "instructions"
  | "people"
  | "memory"
  | "abilities"
  | "bots"
  | "email"
  | "voice";

export function BotSettingPageTitle({
  page,
  botName,
}: {
  page: BotSettingPage;
  /** Names the bot in a page's own title, as "What Juno can do". */
  botName?: string;
}) {
  return page === "instructions" ? (
    <Trans>Instructions</Trans>
  ) : page === "people" ? (
    <Trans>Who can use it</Trans>
  ) : page === "memory" ? (
    <Trans>Memory</Trans>
  ) : page === "abilities" ? (
    botName ? (
      <Trans>What {botName} can do</Trans>
    ) : (
      <Trans>What it can do</Trans>
    )
  ) : page === "bots" ? (
    <Trans>How other bots see it</Trans>
  ) : page === "email" ? (
    <Trans>Email address</Trans>
  ) : (
    <Trans>Voice</Trans>
  );
}

/** The bot's instructions in the person's own words, first in the settings; opens them to read and edit. */
export function InstructionsRow({ bot, onOpen }: { bot: ListedBot; onOpen: () => void }) {
  const queries = useSpaceQueries();
  // The list of bots may leave instructions out; the bot's own record has them.
  const detail = useQuery(queries.bots.get.queryOptions({ input: { botId: bot.id } })).data;
  const lines = (bot.instructions || detail?.instructions || "")
    .split("\n")
    .filter((line) => line.trim());
  const known = bot.instructions.length > 0 || detail !== undefined;
  return (
    <button
      type="button"
      data-testid="bot-instructions-open"
      onClick={onOpen}
      className="group flex min-h-11 w-full items-center gap-2.5 rounded-sm px-1 py-2.5 text-start text-body outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2.5">
          <span className="font-medium">
            <Trans>Instructions</Trans>
          </span>
          {known && !lines.length ? (
            <span className="text-muted-foreground group-hover:text-foreground">
              <Trans>Not written</Trans>
            </span>
          ) : null}
        </span>
        {lines.length ? (
          <span
            className="mt-1 line-clamp-2 break-words text-muted-foreground group-hover:text-foreground"
            dir="auto"
          >
            {lines.slice(0, 4).join(" ")}
          </span>
        ) : null}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
    </button>
  );
}

/** How much the bot remembers, for the row that opens it. */
export function MemorySize({ botId }: { botId: string }) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const list = queries.memory.list.queryOptions({ input: { botId, scope: "bot" } });
  const docs = useQuery({ ...list, refetchOnMount: "always" }).data;
  if (!docs) return null;
  const notes = docs.filter((doc) => !isEmptyBotMemory(doc)).length;
  return notes ? t`${plural(notes, { one: "# note", other: "# notes" })}` : <Trans>Empty</Trans>;
}

/** A row that leads to a setting's own page and says what is set there. */
export function SettingPageRow({
  page,
  value,
  onOpen,
}: {
  page: BotSettingPage;
  value: ReactNode;
  onOpen: (page: BotSettingPage) => void;
}) {
  return (
    <button
      type="button"
      data-testid={`bot-setting-${page}`}
      onClick={() => onOpen(page)}
      className="group flex min-h-11 w-full items-center gap-2.5 rounded-sm px-1 text-start text-body outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="shrink-0 font-medium">
        <BotSettingPageTitle page={page} />
      </span>
      <span
        className="min-w-0 flex-1 truncate text-end text-muted-foreground group-hover:text-foreground"
        dir="auto"
      >
        {value}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
    </button>
  );
}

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

/** Every voice in one list, the account's own first. */
export function VoiceList({
  voices,
  voiceId,
  onVoiceIdChange,
  disabled,
}: {
  voices: ReadonlyArray<{ id: string; label: string }>;
  voiceId: string;
  onVoiceIdChange: (voiceId: string) => void;
  disabled?: boolean;
}) {
  const { t } = useLingui();
  const name = useId();
  return (
    <fieldset aria-label={t`Voice`} disabled={disabled} className="divide-y divide-border">
      {[{ id: "", label: t`Account default` }, ...voices].map((voice) => (
        <FieldLabel
          key={voice.id}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-1 text-body has-checked:font-semibold has-disabled:cursor-default has-disabled:opacity-60 has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type="radio"
            name={name}
            value={voice.id}
            checked={voice.id === voiceId}
            onChange={() => onVoiceIdChange(voice.id)}
            className="sr-only"
          />
          <span className="min-w-0 truncate">{voice.label}</span>
          {voice.id === voiceId ? <Check aria-hidden className="size-4 shrink-0" /> : null}
        </FieldLabel>
      ))}
    </fieldset>
  );
}
