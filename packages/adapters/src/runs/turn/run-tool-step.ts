import type { ConnectorTool } from "@rakazo/adapter-kit";
import type { RoutineNodeState } from "@rakazo/contracts";
import { ROUTINE_STEP_TEXT_MAX_LENGTH } from "@rakazo/contracts";
import { redactSecrets, routineAction, routineActionTestOutput } from "@rakazo/core";
import { isToolPauseResult } from "../../approvals/approval-effect.js";
import { redactConnectorPayload } from "../../integrations/connector-safety.js";
import type { RoutineToolCall } from "../../routines/chain/step-runs.js";
import { declaredRead } from "../../routines/routine-watch.js";
import { toolResultText } from "../../routines/routine-watch-reading.js";
import type { RunContext } from "../assembly/run-context.js";
import { READ_ONLY_AGENT_TOOLS } from "../tools/run-tool-selection.js";
import { applyTool } from "../tools/run-tools.js";
import {
  appendToolCompletionAudit,
  toolCompletionFromResult,
  toolCompletionOutcome,
} from "./tool-completion-audit.js";
import { refusalCode } from "./tool-refusal.js";
import { toolResultError } from "./tool-result-error.js";
import { keepToolStepResult } from "./tool-step-calls.js";

/** What a tool handed back, under the envelope some results arrive in. */
function toolPayload(result: unknown): unknown {
  const envelope = result as { kind?: unknown; details?: unknown } | null;
  return envelope?.kind === "agent_tool_result" && envelope.details !== undefined
    ? envelope.details
    : result;
}

/**
 * Whether a call of a tool reads or changes something, as a test decides whether to make it: a
 * connected app's tool by what it declares, a built-in by the read-only set. Undefined when an
 * app's tool declares neither.
 */
export function toolEffect(
  name: string,
  connectorTool: ConnectorTool | undefined,
): "reads" | "changes" | undefined {
  if (!connectorTool) return READ_ONLY_AGENT_TOOLS.has(name) ? "reads" : "changes";
  const reads = declaredRead(connectorTool);
  return reads === true ? "reads" : reads === false ? "changes" : undefined;
}

/** What a test's stubbed call would have sent: its fields by label, and the action it is. */
function stubPreview(call: RoutineToolCall, secrets: string[]): RoutineNodeState["preview"] {
  const labels = new Map(routineAction(call.tool)?.fields.map((f) => [f.name, f.label]));
  const text = Object.entries(call.args)
    .map(([name, value]) => {
      const shown = typeof value === "string" ? value : JSON.stringify(value);
      return `${labels.get(name) ?? name}: ${shown}`;
    })
    .join("\n");
  return {
    text: redactSecrets(text, secrets).slice(0, ROUTINE_STEP_TEXT_MAX_LENGTH),
    to: call.label ?? call.tool,
  };
}

/**
 * A routine tool step's turn: its one fixed call, through the same gate, approvals and audit as
 * a model's call, with no model. The tool's text becomes the step's result and `output` what the
 * tool returned, redacted. `paused` when the call waits for the owner's approval (`approval`) or a
 * secret; the run makes the same call again once it is answered. A test calls only a tool declared
 * to read; any other it describes with the arguments it would get: that line is its `summary` and
 * its text, its `preview` the fields it would send, and its output a stand-in of the fields the
 * tool declares, so the steps after it still run.
 */
export async function runFixedToolCall(
  ctx: RunContext,
  call: RoutineToolCall,
): Promise<
  | { paused: true; approval: boolean }
  | {
      paused: false;
      output: unknown;
      summary?: string;
      preview?: RoutineNodeState["preview"];
    }
> {
  const { deps, run, runId, bot, thread } = ctx;
  const { reply } = ctx.state;
  if (call.kept) {
    // The call was made before this run was requeued: it is not made again.
    const text = call.kept.summary ?? redactSecrets(toolResultText(call.kept.output), ctx.secrets);
    reply.assembled = text;
    reply.currentTextSegment = text;
    const { output, summary } = call.kept;
    return { paused: false, output, ...(summary !== undefined ? { summary } : {}) };
  }
  const connectorTool = ctx.tools.connector.get(call.tool);
  if (call.test && toolEffect(call.tool, connectorTool) !== "reads") {
    const text = redactSecrets(
      `Would run ${call.label ?? call.tool} with ${JSON.stringify(call.args)}`,
      ctx.secrets,
    );
    reply.assembled = text;
    reply.currentTextSegment = text;
    return {
      paused: false,
      output: routineActionTestOutput(call.tool),
      summary: text,
      preview: stubPreview(call, ctx.secrets),
    };
  }
  const executionId = `routine-step:${runId}`;
  const startedAt = Date.now();
  const audit = { spaceId: run.spaceId, threadId: thread.id, botId: bot.id, runId };
  const base = { name: call.tool, executionId };
  let result: unknown;
  try {
    result = await applyTool(ctx, call.tool, call.args, executionId, undefined, undefined, {
      askFirst: call.askFirst === true,
    });
  } catch (error) {
    reply.toolOutcomes.set(executionId, "failed");
    await appendToolCompletionAudit(
      deps,
      audit,
      { ...base, durationMs: Date.now() - startedAt, error },
      ctx.secrets,
    );
    throw error;
  }
  const completion = toolCompletionFromResult(
    { ...base, durationMs: Date.now() - startedAt },
    result,
  );
  const outcome = toolCompletionOutcome(completion);
  if (outcome) reply.toolOutcomes.set(executionId, outcome);
  keepToolStepResult(reply, completion, ctx.secrets);
  await appendToolCompletionAudit(deps, audit, completion, ctx.secrets, {
    refused: refusalCode(result) !== undefined,
  });
  if (isToolPauseResult(result))
    return {
      paused: true,
      approval: (result.details as { approval?: unknown }).approval === "paused",
    };
  const failure = toolResultError(result);
  if (failure !== undefined)
    throw new Error(
      `${call.tool} failed: ${typeof failure === "string" ? failure : JSON.stringify(failure)}`,
    );
  const payload = toolPayload(result);
  const text = redactSecrets(toolResultText(payload), ctx.secrets);
  reply.assembled = text;
  reply.currentTextSegment = text;
  return { paused: false, output: redactConnectorPayload(payload, ctx.secrets) };
}
