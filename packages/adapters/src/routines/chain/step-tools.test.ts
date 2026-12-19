import type { PrismaClient } from "@rakazo/db";
import { describe, expect, it } from "vitest";
import { lazyCatalogTools } from "../../tools/lazy-tool-catalog.js";
import { routineStepTools } from "./step-tools.js";

describe("routineStepTools", () => {
  it("leaves out a connected app's catalog tools and keeps its own", async () => {
    // A bot with no email address and in no group, on an install without phone calls.
    const prisma = {
      user: { findUnique: async () => ({ labs: [] }) },
      chatGroup: { findFirst: async () => null },
    } as unknown as PrismaClient;
    const apps = [
      ...lazyCatalogTools("crm", "crm", "CRM"),
      { name: "crm_add", description: "Add a contact", inputSchema: {}, readOnly: false },
    ];
    const tools = await routineStepTools(
      { prisma, emailSend: false },
      { id: "bot", spaceId: "space", userId: "user", disabledBuiltinTools: [] },
      apps,
    );
    expect(tools.filter((tool) => tool.app).map((tool) => tool.name)).toEqual(["crm_add"]);
    expect(tools.find((tool) => tool.name === "crm_add")).toMatchObject({
      available: true,
      effect: "changes",
    });
  });
});
