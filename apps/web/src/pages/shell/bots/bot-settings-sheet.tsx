import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ListedBot } from "@rakazo/contracts";
import { isEmptyBotMemory } from "@rakazo/contracts/bot-memory";
import { Button, FieldLabel } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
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
    <Trans>Other bots</Trans>
  ) : page === "email" ? (
    <Trans>Email address</Trans>
  ) : (
    <Trans>Voice</Trans>
  );
}

/** The bot's instructions as the sheet of paper they are written on; opens them to read and edit. */
export function InstructionsCard({ bot, onOpen }: { bot: ListedBot; onOpen: () => void }) {
  const { t } = useLingui();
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
      data-theme="light"
      onClick={onOpen}
      className="clay-paper group w-full rounded-2xl px-4 pt-3 pb-3.5 text-start text-body outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-semibold underline-offset-3 group-hover:underline">
          <Trans>Instructions</Trans>
        </span>
        {lines.length ? (
          <span className="shrink-0 text-label text-muted-foreground">
            {t`${plural(lines.length, { one: "# line", other: "# lines" })}`}
          </span>
        ) : null}
      </span>
      <span className="mt-0.5 line-clamp-2 min-h-10 break-words text-muted-foreground" dir="auto">
        {lines.length ? (
          lines.slice(0, 4).join(" ")
        ) : known ? (
          <Trans>Nothing yet. Tell it what to do and how.</Trans>
        ) : null}
      </span>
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
      <span className="shrink-0 font-medium underline-offset-3 group-hover:underline">
        <BotSettingPageTitle page={page} />
      </span>
      <span className="min-w-0 flex-1 truncate text-end text-muted-foreground" dir="auto">
        {value}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
    </button>
  );
}

/** What can be done with the whole bot or its chat, last in the settings. */
export function BotActions({
  onExport,
  onShare,
  onClear,
}: {
  onExport: () => void;
  onShare?: () => void;
  onClear?: () => void;
}) {
  return (
    <div
      data-testid="bot-actions"
      className="flex flex-wrap gap-2 pt-1 *:h-10 *:flex-auto *:rounded-[14px]"
    >
      <Button variant="secondary" onClick={onExport}>
        <Trans>Export</Trans>
      </Button>
      {onShare ? (
        <Button variant="secondary" onClick={onShare}>
          <Trans>Share as template</Trans>
        </Button>
      ) : null}
      {onClear ? (
        <Button variant="secondary" className="text-destructive" onClick={onClear}>
          <Trans>Clear conversation</Trans>
        </Button>
      ) : null}
    </div>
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
