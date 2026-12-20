import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineNode } from "@rakazo/contracts";
import { Button, Input, Label, OptionSelect, Switch } from "@rakazo/ui-web";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useId, useState } from "react";
import { RefField } from "./ref-field";
import type { JsonSchema, StepTool } from "./step-tools";
import { nameLabel } from "./step-tools";

type ActionNode = Extract<RoutineNode, { kind: "action" }>;

const typeOf = (schema: JsonSchema) =>
  (Array.isArray(schema.type) ? schema.type.find((type) => type !== "null") : schema.type) ??
  "string";

/** One setting in a step's panel: its label over its control. */
export function PanelField({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="font-normal text-body-sm text-muted-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

/** A setting whose control is a text field with reference chips, which a label cannot point at. */
export function PanelTextField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-body-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/** An action's inputs: the ones the catalog names first, the rest of the tool's inputs on request. */
export function ActionFields({
  node,
  tool,
  readOnly,
  onChange,
}: {
  node: ActionNode;
  tool: StepTool | undefined;
  readOnly: boolean;
  onChange: (node: ActionNode) => void;
}) {
  const [more, setMore] = useState(false);
  const schema = tool?.inputSchema as JsonSchema | undefined;
  const required = new Set(schema?.required ?? []);
  const named = new Map((tool?.fields ?? []).map((field) => [field.name, field.label]));
  const all = Object.entries(schema?.properties ?? {});
  const rank = (name: string) =>
    named.has(name) ? [...named.keys()].indexOf(name) : required.has(name) ? 100 : 200;
  const sorted = all.sort(([a], [b]) => rank(a) - rank(b));
  const main = sorted.filter(
    ([name]) => named.has(name) || required.has(name) || name in node.args,
  );
  const rest = sorted.filter((entry) => !main.includes(entry));
  const shown = more ? sorted : main;
  const setArg = (name: string, value: unknown) => {
    const args = { ...node.args };
    if (value === undefined || value === "") delete args[name];
    else args[name] = value as ActionNode["args"][string];
    onChange({ ...node, args });
  };
  return (
    <>
      {shown.map(([name, property]) => (
        <ArgField
          key={name}
          nodeId={node.id}
          label={named.get(name) ?? nameLabel(name)}
          required={required.has(name)}
          schema={property}
          value={node.args[name]}
          readOnly={readOnly}
          onChange={(value) => setArg(name, value)}
        />
      ))}
      {rest.length && !more && !readOnly ? (
        <Button
          variant="ghost"
          size="xs"
          className="self-start text-muted-foreground"
          onClick={() => setMore(true)}
        >
          <ChevronDown />
          <Trans>More fields</Trans>
        </Button>
      ) : null}
      {tool && tool.effect !== "reads" ? (
        <SwitchRow
          label={<Trans>Ask me first</Trans>}
          checked={node.askFirst}
          disabled={readOnly}
          onChange={(askFirst) => onChange({ ...node, askFirst })}
        />
      ) : null}
    </>
  );
}

function SwitchRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: ReactNode;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="mt-2 flex items-center justify-between gap-4 border-border border-t pt-3.5">
      <Label htmlFor={id} className="font-normal text-body">
        {label}
      </Label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function ArgField({
  nodeId,
  label,
  required,
  schema,
  value,
  readOnly,
  onChange,
}: {
  nodeId: string;
  label: string;
  required: boolean;
  schema: JsonSchema;
  value: unknown;
  readOnly: boolean;
  onChange: (value: unknown) => void;
}) {
  const { t } = useLingui();
  const type = typeOf(schema);
  const placeholder = required ? undefined : t`Optional`;
  if (schema.enum?.every((option) => typeof option === "string"))
    return (
      <PanelField label={label}>
        {(id) => (
          <OptionSelect
            id={id}
            className="w-full"
            value={typeof value === "string" ? value : null}
            disabled={readOnly}
            placeholder={t`Any`}
            options={(schema.enum as string[]).map((option) => ({
              value: option,
              label: nameLabel(option),
            }))}
            onValueChange={onChange}
          />
        )}
      </PanelField>
    );
  if (type === "boolean")
    return (
      <SwitchRow label={label} checked={value === true} disabled={readOnly} onChange={onChange} />
    );
  if (type === "number" || type === "integer")
    return (
      <PanelField label={label}>
        {(id) => (
          <Input
            id={id}
            inputMode="numeric"
            placeholder={placeholder}
            value={
              typeof value === "number" ? String(value) : typeof value === "string" ? value : ""
            }
            readOnly={readOnly}
            onChange={(event) => {
              const next = event.target.value;
              const number = Number(next);
              onChange(next.trim() && Number.isFinite(number) ? number : next);
            }}
          />
        )}
      </PanelField>
    );
  const structured = type === "object" || type === "array";
  return (
    <PanelTextField label={label}>
      <RefField
        nodeId={nodeId}
        label={label}
        placeholder={placeholder}
        multiline={structured}
        readOnly={readOnly}
        value={typeof value === "string" ? value : value === undefined ? "" : JSON.stringify(value)}
        onChange={(text) => {
          if (structured && !/^\s*\{\{[^}]*\}\}\s*$/.test(text)) {
            try {
              return onChange(JSON.parse(text));
            } catch {
              // Kept as typed until it is valid JSON.
            }
          }
          onChange(text);
        }}
      />
    </PanelTextField>
  );
}
