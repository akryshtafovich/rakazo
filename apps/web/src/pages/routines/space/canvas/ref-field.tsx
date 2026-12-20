import { Trans, useLingui } from "@lingui/react/macro";
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  cn,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { Plus } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCanvas } from "./canvas-context";
import type { ReferencePart } from "./canvas-refs";
import { referenceChoices, referenceParts } from "./canvas-refs";

const CHIP =
  "mx-px inline-flex max-w-full items-baseline gap-1 rounded-[7px] bg-foreground/9 px-1.5 align-baseline text-body-sm text-foreground";

function chipNode(part: Extract<ReferencePart, { token: string }>): HTMLElement {
  const chip = document.createElement("span");
  chip.contentEditable = "false";
  chip.dataset.ref = part.token;
  chip.className = cn(CHIP, !part.known && "text-muted-foreground line-through");
  // The step muted, then the field it names in full.
  const name = document.createElement("span");
  name.className = part.field ? "text-muted-foreground" : "";
  name.textContent = part.name;
  chip.append(name);
  if (part.field) {
    const field = document.createElement("span");
    field.textContent = part.field;
    chip.append(field);
  }
  return chip;
}

function paint(element: HTMLElement, parts: readonly ReferencePart[]) {
  element.replaceChildren(
    ...parts.map((part) => ("text" in part ? document.createTextNode(part.text) : chipNode(part))),
  );
}

/** What the chips of a text show, so a rename draws them again and typing does not. */
const chipsKey = (parts: readonly ReferencePart[]) =>
  JSON.stringify(parts.filter((part) => !("text" in part)));

/** The field's text with each chip back as the reference it stands for. */
function serialize(element: Node): string {
  let text = "";
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) text += child.textContent ?? "";
    else if (child instanceof HTMLElement) {
      if (child.dataset.ref) text += child.dataset.ref;
      else if (child.tagName === "BR") text += "\n";
      else text += (child.tagName === "DIV" && text ? "\n" : "") + serialize(child);
    }
  }
  return text;
}

/**
 * A text field of a step whose references to earlier steps show as chips with those steps' names.
 * "Insert a result", or typing `{`, offers the fields of the steps before this one.
 */
export function RefField({
  nodeId,
  value,
  onChange,
  label,
  placeholder,
  multiline = true,
  readOnly,
  className,
}: {
  nodeId: string;
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  multiline?: boolean;
  readOnly: boolean;
  className?: string;
}) {
  const { t } = useLingui();
  const canvas = useCanvas();
  const field = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const caret = useRef<Range | null>(null);
  const typedBrace = useRef(false);
  const [open, setOpen] = useState(false);
  const parts = useMemo(
    () => referenceParts(value, canvas.graph, canvas.outputs),
    [value, canvas.graph, canvas.outputs],
  );
  const chips = chipsKey(parts);
  const lastChips = useRef<string | null>(null);
  // The field keeps its own text while typing; it is drawn again when the value changes from
  // outside, or when a chip's name does.
  useLayoutEffect(() => {
    const element = field.current;
    if (!element || (shown.current === value && lastChips.current === chips)) return;
    paint(element, parts);
    shown.current = value;
    lastChips.current = chips;
  }, [value, parts, chips]);

  const emit = () => {
    const element = field.current;
    if (!element) return;
    const next = serialize(element);
    shown.current = next;
    lastChips.current = chipsKey(referenceParts(next, canvas.graph, canvas.outputs));
    onChange(next);
  };
  const saveCaret = () => {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    caret.current =
      range && field.current?.contains(range.startContainer) ? range.cloneRange() : null;
  };
  const insert = (token: string) => {
    const element = field.current;
    if (!element) return;
    const [part] = referenceParts(token, canvas.graph, canvas.outputs);
    if (!part || "text" in part) return;
    const range = caret.current ?? document.createRange();
    if (!caret.current) {
      range.selectNodeContents(element);
      range.collapse(false);
    }
    if (typedBrace.current && range.startContainer.nodeType === Node.TEXT_NODE) {
      const at = range.startOffset;
      if (range.startContainer.textContent?.charAt(at - 1) === "{")
        range.setStart(range.startContainer, at - 1);
    }
    range.deleteContents();
    const chip = chipNode(part);
    range.insertNode(chip);
    range.setStartAfter(chip);
    range.collapse(true);
    caret.current = range;
    typedBrace.current = false;
    emit();
    element.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  };

  const choices = open ? referenceChoices(canvas.graph, nodeId, canvas.outputs) : [];
  return (
    <div className={cn("group/ref relative flex flex-col gap-1.5", className)}>
      {/* biome-ignore lint/a11y/useSemanticElements: a textarea cannot hold the reference chips */}
      <div
        ref={field}
        role="textbox"
        tabIndex={readOnly ? -1 : 0}
        aria-label={label}
        aria-multiline={multiline}
        aria-readonly={readOnly}
        data-placeholder={placeholder}
        contentEditable={readOnly ? false : "plaintext-only"}
        suppressContentEditableWarning
        onInput={(event) => {
          const typed = (event.nativeEvent as InputEvent).data;
          emit();
          if (typed === "{") {
            saveCaret();
            typedBrace.current = true;
            setOpen(true);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !multiline) event.preventDefault();
        }}
        onBlur={saveCaret}
        className={cn(
          "nowheel max-h-72 min-w-0 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-input px-3 py-1.5 text-body leading-6 outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
          "empty:before:text-faint-foreground empty:before:content-[attr(data-placeholder)]",
          multiline ? "min-h-24" : "min-h-8",
          readOnly ? "cursor-default" : "cursor-text",
        )}
      />
      {readOnly ? null : (
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) typedBrace.current = false;
          }}
        >
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="xs"
                className={cn(
                  "self-start text-muted-foreground",
                  // A one-line field offers it only while it is being filled in.
                  !multiline &&
                    "hidden group-focus-within/ref:inline-flex group-hover/ref:inline-flex data-popup-open:inline-flex",
                )}
                onMouseDown={saveCaret}
              >
                <Plus />
                <Trans>Insert a result</Trans>
              </Button>
            }
          />
          <PopoverContent align="start" className="w-72 p-0">
            <Command>
              <CommandInput placeholder={t`Search results`} />
              <CommandList className="max-h-72">
                <CommandEmpty>
                  <Trans>Join this step after another to use its results</Trans>
                </CommandEmpty>
                {choices.map((choice) => (
                  <CommandGroup key={choice.nodeId} heading={choice.name}>
                    {choice.fields.map((option) => (
                      <CommandItem
                        key={option.token}
                        value={`${choice.name} ${option.label} ${option.token}`}
                        onSelect={() => {
                          setOpen(false);
                          insert(option.token);
                        }}
                      >
                        {option.label || t`Whole result`}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
