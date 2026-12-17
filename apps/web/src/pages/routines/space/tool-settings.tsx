import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineToolStep } from "@rakazo/contracts";
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  OptionSelect,
  Spinner,
  Switch,
  Textarea,
} from "@rakazo/ui-web";
import { Popover, PopoverContent, PopoverTrigger } from "@rakazo/ui-web/components/ui/popover";
import { useQuery } from "@tanstack/react-query";
import { Braces, ChevronsUpDown } from "lucide-react";
import { useId, useState } from "react";
import { useSpaceQueries } from "../../../lib/query/query";
import type { SpaceBot } from "./step-look";
import { toolLabel } from "./step-look";

type JsonSchema = {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

const fieldLabel = (name: string) => {
  const words = name.replaceAll(/[_-]+/g, " ").replaceAll(/([a-z])([A-Z])/g, "$1 $2");
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
};

/** A tool step's settings: whose tool, which one, and what goes into it. */
export function ToolSettings({
  step,
  bots,
  readOnly,
  onChange,
}: {
  step: RoutineToolStep;
  bots: readonly SpaceBot[];
  readOnly: boolean;
  onChange: (next: RoutineToolStep) => void;
}) {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const tools = useQuery(queries.routines.stepTools.queryOptions({ input: { botId: step.botId } }));
  const chosen = tools.data?.find((tool) => tool.name === step.tool);
  const schema = chosen?.inputSchema as JsonSchema | undefined;
  const required = new Set(schema?.required ?? []);
  const properties = Object.entries(schema?.properties ?? {}).sort(
    ([a], [b]) => Number(required.has(b)) - Number(required.has(a)),
  );
  const setArg = (name: string, value: unknown) => {
    const args = { ...step.args };
    if (value === undefined || value === "") delete args[name];
    else args[name] = value as RoutineToolStep["args"][string];
    onChange({ ...step, args });
  };
  return (
    <>
      <SettingsField label={t`Bot`}>
        {(id) => (
          <OptionSelect
            id={id}
            value={step.botId}
            disabled={readOnly}
            options={bots.map((bot) => ({ value: bot.id, label: bot.name }))}
            onValueChange={(botId) => onChange({ ...step, botId, tool: "", args: {} })}
          />
        )}
      </SettingsField>
      <SettingsField label={t`Tool`}>
        {(id) => (
          <ToolPicker
            id={id}
            value={step.tool}
            tools={tools.data}
            disabled={readOnly}
            onPick={(tool) => onChange({ ...step, tool, args: {} })}
          />
        )}
      </SettingsField>
      {chosen?.description ? (
        <p className="line-clamp-4 text-body-sm text-muted-foreground">{chosen.description}</p>
      ) : null}
      {properties.map(([name, property]) => (
        <ArgField
          key={`${step.tool}:${name}`}
          label={required.has(name) ? fieldLabel(name) : t`${fieldLabel(name)} (optional)`}
          schema={property}
          value={step.args[name]}
          disabled={readOnly}
          onChange={(value) => setArg(name, value)}
        />
      ))}
    </>
  );
}

function SettingsField({
  label,
  children,
}: {
  label: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-body-sm text-muted-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

type StepTool = { name: string; description: string; readOnly?: boolean; app: boolean };

function ToolPicker({
  id,
  value,
  tools,
  disabled,
  onPick,
}: {
  id: string;
  value: string;
  tools: readonly StepTool[] | undefined;
  disabled: boolean;
  onPick: (name: string) => void;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const groups: [string, StepTool[]][] = [
    [t`The bot's own`, tools?.filter((tool) => !tool.app) ?? []],
    [t`Connected apps`, tools?.filter((tool) => tool.app) ?? []],
  ];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="secondary"
            disabled={disabled}
            className="w-full justify-between font-normal"
          >
            <span className="truncate">{value ? toolLabel(value) : t`Pick a tool`}</span>
            <ChevronsUpDown className="opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput placeholder={t`Search tools`} />
          <CommandList className="max-h-80">
            {tools ? (
              <CommandEmpty>
                <Trans>No tool by that name</Trans>
              </CommandEmpty>
            ) : (
              <div className="flex justify-center p-4">
                <Spinner />
              </div>
            )}
            {groups.map(([heading, list]) =>
              list.length ? (
                <CommandGroup key={heading} heading={heading}>
                  {list.map((tool) => (
                    <CommandItem
                      key={tool.name}
                      value={`${toolLabel(tool.name)} ${tool.name} ${tool.description}`}
                      onSelect={() => {
                        onPick(tool.name);
                        setOpen(false);
                      }}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{toolLabel(tool.name)}</span>
                        <span className="truncate text-body-sm text-muted-foreground">
                          {tool.readOnly === false ? t`Changes things` : tool.description}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null,
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const typeOf = (schema: JsonSchema) =>
  (Array.isArray(schema.type) ? schema.type.find((type) => type !== "null") : schema.type) ??
  "string";

/** One input of the tool, drawn for its type; text inputs take the run's values too. */
function ArgField({
  label,
  schema,
  value,
  disabled,
  onChange,
}: {
  label: string;
  schema: JsonSchema;
  value: unknown;
  disabled: boolean;
  onChange: (value: unknown) => void;
}) {
  const { t } = useLingui();
  const type = typeOf(schema);
  if (schema.enum?.every((option) => typeof option === "string"))
    return (
      <SettingsField label={label}>
        {(id) => (
          <OptionSelect
            id={id}
            value={typeof value === "string" ? value : null}
            disabled={disabled}
            placeholder={t`Choose`}
            options={(schema.enum as string[]).map((option) => ({ value: option, label: option }))}
            onValueChange={onChange}
          />
        )}
      </SettingsField>
    );
  if (type === "boolean")
    return (
      <SettingsField label={label}>
        {(id) => (
          <Switch id={id} checked={value === true} disabled={disabled} onCheckedChange={onChange} />
        )}
      </SettingsField>
    );
  return (
    <TextArg label={label} schema={schema} value={value} disabled={disabled} onChange={onChange} />
  );
}

function TextArg({
  label,
  schema,
  value,
  disabled,
  onChange,
}: {
  label: string;
  schema: JsonSchema;
  value: unknown;
  disabled: boolean;
  onChange: (value: unknown) => void;
}) {
  const type = typeOf(schema);
  const structured = type === "object" || type === "array";
  const shown =
    typeof value === "string" || value === undefined
      ? (value ?? "")
      : JSON.stringify(value, null, 2);
  // A list or object stays as typed while it is not yet valid JSON.
  const [draft, setDraft] = useState(shown);
  const text = structured ? draft : shown;
  const commit = (next: string) => {
    setDraft(next);
    const number = Number(next);
    if ((type === "number" || type === "integer") && next.trim() && Number.isFinite(number))
      return onChange(number);
    if (structured) {
      try {
        return onChange(JSON.parse(next));
      } catch {}
    }
    onChange(next);
  };
  return (
    <SettingsField label={label}>
      {(id) => (
        <div className="flex items-start gap-1">
          {structured || type === "string" ? (
            <Textarea
              id={id}
              rows={structured ? 4 : 1}
              value={text}
              readOnly={disabled}
              placeholder={schema.description}
              onChange={(event) => commit(event.target.value)}
            />
          ) : (
            <Input
              id={id}
              value={text}
              readOnly={disabled}
              placeholder={schema.description}
              onChange={(event) => commit(event.target.value)}
            />
          )}
          {disabled ? null : <InsertValue onInsert={(token) => commit(`${text}${token}`)} />}
        </div>
      )}
    </SettingsField>
  );
}

/** Puts one of the run's values into an input: the result before the step, or what started it. */
function InsertValue({ onInsert }: { onInsert: (token: string) => void }) {
  const { t } = useLingui();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={t`Insert a value from the run`}>
            <Braces />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onInsert("{{previous}}")}>
          <Trans>Result before this step</Trans>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onInsert("{{start}}")}>
          <Trans>What started the routine</Trans>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
