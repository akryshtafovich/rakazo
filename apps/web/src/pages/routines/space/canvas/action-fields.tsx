import { Trans, useLingui } from "@lingui/react/macro";
import type { RoutineNode } from "@rakazo/contracts";
import { Button, Input, Label, OptionSelect, Switch } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useId, useState } from "react";
import { useSpaceQueries } from "../../../../lib/query/query";
import { toolLabel } from "../step-look";
import { RefField } from "./ref-field";

type ActionNode = Extract<RoutineNode, { kind: "action" }>;

type JsonSchema = {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

/** One tool a bot can call as a step, as `routines.stepTools` sends it. */
export type StepTool = {
  name: string;
  description: string;
  readOnly?: boolean;
  app: boolean;
  inputSchema: Record<string, unknown>;
  label?: string;
  group?: string;
  fields?: { name: string; label: string }[];
};

export function useStepTools(botId: string) {
  const queries = useSpaceQueries();
  return useQuery({
    ...queries.routines.stepTools.queryOptions({ input: { botId } }),
    staleTime: 5 * 60_000,
  });
}

/** How a tool reads in the menu and on its card: the catalog's label, else its own name. */
export function actionLabel(tool: Pick<StepTool, "name" | "label">): string {
  return tool.label ?? toolLabel(tool.name);
}

const nameLabel = (name: string) => {
  const words = name.replaceAll(/[_-]+/g, " ").replaceAll(/([a-z])([A-Z])/g, "$1 $2");
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
};

const typeOf = (schema: JsonSchema) =>
  (Array.isArray(schema.type) ? schema.type.find((type) => type !== "null") : schema.type) ??
  "string";

/** A labelled row inside a card: the label on the start, the control after it. */
export function CardRow({
  label,
  children,
  stacked = false,
}: {
  label: string;
  children: (id: string) => ReactNode;
  stacked?: boolean;
}) {
  const id = useId();
  return (
    <div
      className={
        stacked
          ? "flex flex-col gap-1 rounded-xl bg-muted px-3 py-2"
          : "grid min-h-9 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 rounded-xl bg-muted px-3 py-1"
      }
    >
      <Label htmlFor={id} className="font-normal text-body-sm text-muted-foreground leading-tight">
        {label}
      </Label>
      {children(id)}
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
  const { t } = useLingui();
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
        <ArgRow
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
          className="nodrag self-start text-muted-foreground"
          onClick={() => setMore(true)}
        >
          <ChevronDown />
          <Trans>More fields</Trans>
        </Button>
      ) : null}
      {tool && tool.readOnly !== true ? (
        <CardRow label={t`Ask me first`}>
          {(id) => (
            <Switch
              id={id}
              className="nodrag justify-self-end"
              size="sm"
              checked={node.askFirst}
              disabled={readOnly}
              onCheckedChange={(askFirst) => onChange({ ...node, askFirst })}
            />
          )}
        </CardRow>
      ) : null}
    </>
  );
}

function ArgRow({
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
      <CardRow label={label}>
        {(id) => (
          <OptionSelect
            id={id}
            size="sm"
            className="nodrag w-full"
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
      </CardRow>
    );
  if (type === "boolean")
    return (
      <CardRow label={label}>
        {(id) => (
          <Switch
            id={id}
            size="sm"
            className="nodrag justify-self-end"
            checked={value === true}
            disabled={readOnly}
            onCheckedChange={onChange}
          />
        )}
      </CardRow>
    );
  if (type === "number" || type === "integer")
    return (
      <CardRow label={label}>
        {(id) => (
          <Input
            id={id}
            size="sm"
            inputMode="numeric"
            className="nodrag border-0 bg-transparent px-0 shadow-none dark:bg-transparent"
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
      </CardRow>
    );
  const structured = type === "object" || type === "array";
  return (
    <CardRow label={label} stacked={structured}>
      {() => (
        <RefField
          nodeId={nodeId}
          label={label}
          placeholder={placeholder}
          multiline={structured}
          readOnly={readOnly}
          value={
            typeof value === "string" ? value : value === undefined ? "" : JSON.stringify(value)
          }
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
      )}
    </CardRow>
  );
}
