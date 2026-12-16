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
  return (
    <fieldset id={id} disabled={disabled} className="min-w-0 disabled:opacity-60">
      <legend className="px-3 pb-1 text-label text-muted-foreground">{label}</legend>
      <div className="flex">
        {options.map((option) => (
          <FieldLabel
            key={option.value}
            title={option.label}
            // Wide as its words, so a long name is not cut while short ones have room to spare.
            className={`flex min-h-10 min-w-0 flex-auto cursor-pointer items-center justify-center rounded-[14px] px-1.5 text-body has-disabled:cursor-default has-focus-visible:ring-2 has-focus-visible:ring-ring ${option.value === value ? "clay-fill font-semibold" : "text-muted-foreground hover:text-foreground"}`}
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
