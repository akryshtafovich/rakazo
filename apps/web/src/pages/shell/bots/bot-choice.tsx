import { FieldLabel } from "@rakazo/ui-web";
import type { ReactNode } from "react";
import { useId } from "react";

/** A few named values side by side; the picked one is filled with the bot's color. */
export function BotChoice<T extends string>({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: ReactNode;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const name = useId();
  const picked = options.findIndex((option) => option.value === value);
  return (
    <fieldset id={id} disabled={disabled} className="min-w-0 disabled:opacity-60">
      <legend className="px-3 pb-1 text-label text-muted-foreground">{label}</legend>
      <div className="relative grid auto-cols-fr grid-flow-col rounded-[14px] [--along:100%] rtl:[--along:-100%]">
        {picked < 0 ? null : (
          <span
            aria-hidden
            className="clay-fill absolute inset-y-0 start-0 rounded-[14px] motion-safe:transition-transform motion-safe:duration-150"
            style={{
              width: `${100 / options.length}%`,
              transform: `translateX(calc(var(--along) * ${picked}))`,
            }}
          />
        )}
        {options.map((option) => (
          <FieldLabel
            key={option.value}
            title={option.label}
            className="relative flex min-h-10 w-full min-w-0 cursor-pointer items-center justify-center rounded-[14px] px-1.5 text-body text-muted-foreground hover:text-foreground has-checked:font-semibold has-checked:text-(--on-bot) has-disabled:cursor-default has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="truncate">{option.label}</span>
          </FieldLabel>
        ))}
      </div>
    </fieldset>
  );
}
