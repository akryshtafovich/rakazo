import { useLingui } from "@lingui/react/macro";
import type { ConversationMode } from "@rakazo/contracts";
import { Field, FieldLabel, SectionHeading, Switch } from "@rakazo/ui-web";
import type { ReactNode } from "react";
import { ConfirmDialog } from "../../../components/ConfirmDialog";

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
    <div className="px-1 py-1.5">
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
