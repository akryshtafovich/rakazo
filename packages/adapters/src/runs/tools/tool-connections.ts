import type { LabFeature } from "@rakazo/contracts";
import { hasLab, resolveLabs } from "@rakazo/contracts";
import type { PrismaClient } from "@rakazo/db";
import type { PhoneCallService } from "../../phone-calls/phone-call-service.js";
import { placeCallsConnected } from "../../phone-calls/phone-call-tool-access.js";

/** What some built-ins need connected to this install or bot before a run is offered them. */
export type ToolConnections = {
  /** The bot's own inbox may be read. */
  mailbox?: boolean;
  /** This server sends email. */
  emailSend?: boolean;
  calendar?: boolean;
  placeCalls?: boolean;
  /** A group the bot can post into. */
  groups?: boolean;
};

const inbox = {
  needs: (c: ToolConnections) => Boolean(c.mailbox),
  missing: "This bot has no email address",
};

/**
 * The built-ins a run is offered only once something is connected, what each needs, and what the
 * routine editor says without it. Tool selection and the editor both read this table.
 */
const TOOL_CONNECTIONS: Record<
  string,
  { needs: (c: ToolConnections) => boolean; missing: string }
> = {
  read_email: inbox,
  delete_email: inbox,
  send_email: {
    needs: (c) => Boolean(c.mailbox && c.emailSend),
    missing: "This bot has no email address it can send from",
  },
  workspace_calendar: { needs: (c) => Boolean(c.calendar), missing: "The calendar is not on" },
  place_call: { needs: (c) => Boolean(c.placeCalls), missing: "Phone calls are not set up" },
  post_to_group: { needs: (c) => Boolean(c.groups), missing: "This bot is in no group" },
};

/** Why a built-in cannot run with these connections; undefined when it can. */
export function toolConnectionMissing(name: string, connections: ToolConnections) {
  const gate = Object.hasOwn(TOOL_CONNECTIONS, name) ? TOOL_CONNECTIONS[name] : undefined;
  return gate && !gate.needs(connections) ? gate.missing : undefined;
}

/** Whether the bot is in a group other than `exceptGroupId`, which post_to_group can post into. */
export async function botHasGroup(
  prisma: Pick<PrismaClient, "chatGroup">,
  bot: { spaceId: string; botId: string; exceptGroupId?: string | null },
): Promise<boolean> {
  const group = await prisma.chatGroup.findFirst({
    where: {
      spaceId: bot.spaceId,
      archivedAt: null,
      thread: { isNot: null },
      members: { some: { botId: bot.botId } },
      ...(bot.exceptGroupId ? { id: { not: bot.exceptGroupId } } : {}),
    },
    select: { id: true },
  });
  return group !== null;
}

/**
 * What this install and the bot have connected, outside any run: the routine editor's view of
 * which built-ins its steps could run. The run itself adds conditions of its own (whose chat, which
 * group), which are not connections.
 */
export async function botToolConnections(
  deps: {
    prisma: PrismaClient;
    inboundEmailDomain?: string | null;
    emailSend: boolean;
    phoneCalls?: Pick<PhoneCallService, "enabled">;
    deploymentLabs?: readonly LabFeature[];
  },
  bot: { id: string; spaceId: string; userId: string },
): Promise<ToolConnections> {
  const [address, owner, groups, placeCalls] = await Promise.all([
    deps.inboundEmailDomain
      ? deps.prisma.botEmailAddress.findUnique({ where: { botId: bot.id }, select: { name: true } })
      : null,
    deps.prisma.user.findUnique({ where: { id: bot.userId }, select: { labs: true } }),
    botHasGroup(deps.prisma, { spaceId: bot.spaceId, botId: bot.id }),
    placeCallsConnected(deps, { userId: bot.userId, spaceId: bot.spaceId }),
  ]);
  return {
    mailbox: Boolean(address),
    emailSend: deps.emailSend,
    calendar: hasLab(resolveLabs(owner?.labs, deps.deploymentLabs), "calendar"),
    placeCalls,
    groups,
  };
}
