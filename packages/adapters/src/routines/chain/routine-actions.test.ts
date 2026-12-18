import { routineAction } from "@rakazo/core";
import { describe, expect, it } from "vitest";
import { builtinAgentTools } from "../../tools/builtin.tool-definition.js";

const CATALOG_TOOLS = [
  "board_tickets",
  "ticket_create",
  "ticket_update",
  "ticket_comment",
  "collections",
  "save_collection",
  "read_email",
  "send_email",
  "workspace_calendar",
  "save_page",
  "web_search",
  "web_fetch",
  "place_call",
  "post_to_group",
];

describe("routine actions catalog", () => {
  it.each(CATALOG_TOOLS)("names a builtin tool and only fields of its input: %s", (name) => {
    const action = routineAction(name);
    const tool = builtinAgentTools.find((item) => item.name === name);
    expect(action, `${name} is in the catalog`).toBeDefined();
    expect(tool, `${name} is a builtin tool`).toBeDefined();
    const properties = Object.keys(
      (tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties ?? {},
    );
    for (const field of action?.fields ?? []) expect(properties).toContain(field.name);
  });
});
