import { Trans, useLingui } from "@lingui/react/macro";
import type { ComputerMode, ConversationMode, ThinkingLevel } from "@rakazo/contracts";
import {
  BOT_COMPUTER_MODES,
  BOT_DESCRIPTION_MAX_LENGTH,
  BUILTIN_TOOL_NAMES,
} from "@rakazo/contracts";
import type { ChatModelChoice, ConnectableCliProvider } from "@rakazo/core";
import { thinkingLevelLabel } from "@rakazo/i18n/thinking-level";
import {
  Button,
  Field,
  FieldLabel,
  OptionSelect,
  SectionHeading,
  Switch,
  Textarea,
  Toggle,
} from "@rakazo/ui-web";
import { X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { ChatModelPicker } from "../chat/chat-model-picker";
import { BotChoice } from "./bot-choice";

export function ComputerModePicker({
  value,
  onChange,
}: {
  value: ComputerMode;
  onChange: (value: ComputerMode) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {BOT_COMPUTER_MODES.map((mode) => (
        <Toggle
          key={mode}
          variant="outline"
          pressed={value === mode}
          onPressedChange={(pressed) => {
            if (pressed) onChange(mode);
          }}
          className="capitalize aria-pressed:border-foreground/40 aria-pressed:text-foreground"
        >
          {mode === "team" ? <Trans>Team</Trans> : <Trans>Private</Trans>}
        </Toggle>
      ))}
    </div>
  );
}

/** A panel section: its label, an optional control beside it, then its content. */
export function PanelSection({
  label,
  action,
  children,
}: {
  label: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section>
      <SectionHeading variant="label" className="mb-2 flex min-h-6 items-center justify-between">
        {label}
        {action}
      </SectionHeading>
      {children}
    </section>
  );
}

/** Rows of one card. */
export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border rounded-xl bg-muted/50 px-4 empty:hidden">
      {children}
    </div>
  );
}

/** A menu that reads as the row's value until it is pointed at. */
export const VALUE_SELECT =
  "-me-2 w-fit min-w-0 shrink-0 border-transparent text-muted-foreground hover:bg-accent hover:text-foreground dark:bg-transparent dark:hover:bg-accent";

/** A row: what is set, what it means when the name alone does not say, and its control. */
export function ControlRow({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="py-2">
      <Field orientation="horizontal" className="min-h-8 justify-between gap-3">
        <FieldLabel htmlFor={id} className="min-w-0 cursor-pointer font-normal text-foreground">
          {label}
        </FieldLabel>
        {children}
      </Field>
      {hint ? (
        <p id={`${id}-hint`} className="pe-12 pb-1 text-label text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SwitchRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <ControlRow id={id} label={label} hint={hint}>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onCheckedChange={onChange}
      />
    </ControlRow>
  );
}

function humanizeTool(name: string) {
  const words = name.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** More levels than this do not fit beside each other in a narrow panel. */
const THINKING_SIDE_BY_SIDE = 5;

/** The model row and, when the model offers levels, a thinking row under it. */
export function ModelRow({
  ids,
  containerRef,
  locked,
  choices,
  connectProviders,
  onConnectProvider,
  value,
  onModelChange,
  thinkingOptions,
  thinkingLevel,
  onThinkingLevelChange,
  disabled,
}: {
  ids: string;
  containerRef: RefObject<HTMLDivElement | null>;
  /** The model the Space runs every bot on, shown in place of the bot's own. */
  locked?: string;
  choices: readonly ChatModelChoice[];
  connectProviders?: readonly ConnectableCliProvider[];
  onConnectProvider?: (provider: string) => void;
  value: string;
  onModelChange: (key: string) => void;
  thinkingOptions: ThinkingLevel[];
  /** The level in use, the model's default while none is saved. */
  thinkingLevel: ThinkingLevel;
  onThinkingLevelChange: (level: string) => void;
  disabled?: boolean;
}) {
  const levels = thinkingOptions.map((level) => ({
    value: level,
    label: thinkingLevelLabel(level),
  }));
  return (
    <>
      <div ref={containerRef} className="rounded-[14px] px-3 hover:bg-secondary">
        <ChatModelPicker
          id={`${ids}-model`}
          choices={choices}
          connectProviders={connectProviders}
          onConnectProvider={onConnectProvider}
          value={value}
          onChange={onModelChange}
          disabled={locked !== undefined || disabled}
          selectedLabel={locked}
        />
      </div>
      {!thinkingOptions.length || locked !== undefined ? null : thinkingOptions.length >
        THINKING_SIDE_BY_SIDE ? (
        <div className="px-3">
          <ControlRow id={`${ids}-thinking`} label={<Trans>Thinking</Trans>}>
            <OptionSelect
              id={`${ids}-thinking`}
              className={VALUE_SELECT}
              value={thinkingLevel}
              disabled={disabled}
              onValueChange={onThinkingLevelChange}
              options={levels}
            />
          </ControlRow>
        </div>
      ) : (
        <BotChoice
          id={`${ids}-thinking`}
          label={<Trans>Thinking</Trans>}
          value={thinkingLevel}
          disabled={disabled}
          onChange={onThinkingLevelChange}
          options={levels}
        />
      )}
    </>
  );
}

/** Asked before everyone's next message goes to a different chat than their last one. */
export function ConversationModeConfirm({
  next,
  onCancel,
  onConfirm,
}: {
  next: ConversationMode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLingui();
  return (
    <ConfirmDialog
      variant="default"
      onCancel={onCancel}
      title={next === "private" ? t`Make chats private?` : t`Make chats shared?`}
      description={
        next === "private"
          ? t`Each member gets their own chat and computer.`
          : t`Private chats stay private.`
      }
      confirmLabel={next === "private" ? t`Make private` : t`Make shared`}
      onConfirm={onConfirm}
    />
  );
}

export function DescriptionGroup({
  ids,
  description,
  onDescriptionChange,
  onCommit,
  disabled,
}: {
  ids: string;
  description: string;
  onDescriptionChange: (description: string) => void;
  /** Saves the description when the field loses focus. */
  onCommit: () => void;
  disabled?: boolean;
}) {
  const { t } = useLingui();
  return (
    <PanelSection label={t`How other bots see it`}>
      <Textarea
        id={`${ids}-description`}
        aria-label={t`How other bots see it`}
        value={description}
        maxLength={BOT_DESCRIPTION_MAX_LENGTH}
        disabled={disabled}
        onChange={(e) => onDescriptionChange(e.target.value)}
        onBlur={onCommit}
        placeholder={t`What this bot is for`}
        rows={2}
        className="min-h-16 max-h-96 resize-none field-sizing-content"
      />
    </PanelSection>
  );
}

export function ToolsGroup({
  ids,
  disabledBuiltinTools,
  onDisable,
  onEnable,
  disabled,
}: {
  ids: string;
  disabledBuiltinTools: string[];
  onDisable: (name: string) => void;
  onEnable: (name: string) => void;
  disabled?: boolean;
}) {
  const { t } = useLingui();
  return (
    <section data-testid="bot-settings-tools">
      <div className="space-y-2 [&>*]:mt-0">
        <div>
          <OptionSelect
            id={`${ids}-disabled-tools`}
            aria-label={t`Disable a tool`}
            value=""
            disabled={disabled}
            onValueChange={(name) => {
              if (name) onDisable(name);
            }}
            options={[
              { value: "", label: t`Disable a tool` },
              ...BUILTIN_TOOL_NAMES.filter((name) => !disabledBuiltinTools.includes(name)).map(
                (name) => ({ value: name, label: humanizeTool(name) }),
              ),
            ]}
          />
        </div>
        {disabledBuiltinTools.map((toolName) => (
          <div
            key={toolName}
            className="flex min-h-11 items-center justify-between gap-3 text-body"
          >
            <span>{humanizeTool(toolName)}</span>
            <Button
              id={`${ids}-disabled-${toolName}`}
              variant="ghost"
              size="icon-xs"
              aria-label={t`Enable ${humanizeTool(toolName)}`}
              title={t`Enable ${humanizeTool(toolName)}`}
              disabled={disabled}
              onClick={() => onEnable(toolName)}
            >
              <X className="size-4" />
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
