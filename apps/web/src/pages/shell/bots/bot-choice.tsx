import { FieldLabel } from "@rakazo/ui-web";
import { useId } from "react";

/** A few named values side by side, for a choice with every option worth seeing. */
export function BotChoice<T extends string>({
  id,
  label,
  value,
  options,
  disabled,
  note,
  onChange,
}: {
  id: string;
  /** What is chosen, for assistive tech; the options say it on screen. */
  label: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  disabled?: boolean;
  /** Why it cannot change. */
  note?: string;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset
      id={id}
      disabled={disabled}
      aria-describedby={note ? `${id}-note` : undefined}
      className="min-w-0"
    >
      <legend className="sr-only">{label}</legend>
      <div className={`flex rounded-xl bg-background p-0.5 ${disabled ? "opacity-60" : ""}`}>
        {options.map((option) => (
          <FieldLabel
            key={option.value}
            // Wide as its words, so a long name wraps only when short ones have no room to spare.
            className="flex min-h-9 min-w-0 flex-auto cursor-pointer items-center justify-center rounded-[10px] px-2 py-1.5 text-center text-body text-muted-foreground hover:text-foreground has-checked:bg-secondary has-checked:text-foreground has-disabled:cursor-default has-focus-visible:ring-2 has-focus-visible:ring-ring"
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
            {option.label}
          </FieldLabel>
        ))}
      </div>
      {note ? (
        <p id={`${id}-note`} className="px-1 pt-2 text-label text-muted-foreground">
          {note}
        </p>
      ) : null}
    </fieldset>
  );
}
