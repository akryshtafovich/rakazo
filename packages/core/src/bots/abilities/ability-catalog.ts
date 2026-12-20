import type { AbilityLevel, AskAbility } from "@rakazo/contracts";
import { isBuiltinToolName } from "@rakazo/contracts";

type AbilityAction = {
  /** Stable key stored with a bot's level, `<app>.<action>`. */
  id: string;
  label: string;
  effect: "reads" | "changes";
  defaultLevel: AbilityLevel;
  /** Built-in tool names and app action slugs this action covers, each in one action only. */
  tools: readonly string[];
  /**
   * The app tools a default Allow lets run without asking. Only these; the action's other tools
   * keep their usual approval until someone chooses Allow.
   */
  allowsByDefault?: readonly string[];
};

type AbilityApp = {
  id: string;
  name: string;
  /**
   * When the app is listed: once one of these providers is connected, when the bot has its own
   * email address, or always (built-ins every bot has).
   */
  shownWhen: { providers: readonly string[] } | "mailbox" | "always";
  actions: readonly AbilityAction[];
};

/**
 * What a bot can do, as plain actions per app. Reading and drafts default to Allow; sending,
 * deleting and buying to Ask; nothing to Off. The bot's own computer and browser are not gated
 * today, so their actions default to Allow. A tool in no action keeps its usual approval rules.
 */
export const ABILITY_CATALOG: readonly AbilityApp[] = [
  {
    id: "gmail",
    name: "Gmail",
    shownWhen: { providers: ["gmail"] },
    actions: [
      {
        id: "gmail.read",
        label: "Read email",
        effect: "reads",
        defaultLevel: "allow",
        tools: [
          "GMAIL_FETCH_EMAILS",
          "GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID",
          "GMAIL_FETCH_MESSAGE_BY_THREAD_ID",
          "GMAIL_LIST_THREADS",
          "GMAIL_LIST_MESSAGES",
          "GMAIL_LIST_LABELS",
          "GMAIL_LIST_DRAFTS",
          "GMAIL_GET_ATTACHMENT",
        ],
      },
      {
        id: "gmail.drafts",
        label: "Write drafts",
        effect: "changes",
        defaultLevel: "allow",
        tools: ["GMAIL_CREATE_EMAIL_DRAFT", "GMAIL_UPDATE_DRAFT", "GMAIL_DELETE_DRAFT"],
        // A new draft sends nothing; changing or deleting one can lose the person's own writing.
        allowsByDefault: ["GMAIL_CREATE_EMAIL_DRAFT"],
      },
      {
        id: "gmail.send",
        label: "Send email",
        effect: "changes",
        defaultLevel: "ask",
        tools: [
          "GMAIL_SEND_EMAIL",
          "GMAIL_SEND_DRAFT",
          "GMAIL_REPLY_TO_THREAD",
          "GMAIL_FORWARD_MESSAGE",
        ],
      },
      {
        id: "gmail.delete",
        label: "Delete email",
        effect: "changes",
        defaultLevel: "ask",
        tools: [
          "GMAIL_DELETE_MESSAGE",
          "GMAIL_BATCH_DELETE_MESSAGES",
          "GMAIL_DELETE_THREAD",
          "GMAIL_MOVE_TO_TRASH",
        ],
      },
    ],
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    shownWhen: { providers: ["googlecalendar", "google-calendar", "google_calendar"] },
    actions: [
      {
        id: "google-calendar.read",
        label: "See events",
        effect: "reads",
        defaultLevel: "allow",
        tools: [
          "GOOGLECALENDAR_FIND_EVENT",
          "GOOGLECALENDAR_EVENTS_LIST",
          "GOOGLECALENDAR_LIST_CALENDARS",
          "GOOGLECALENDAR_FIND_FREE_SLOTS",
        ],
      },
      {
        id: "google-calendar.write",
        label: "Create and move events",
        effect: "changes",
        // Events invite other people, so they ask like sending.
        defaultLevel: "ask",
        tools: [
          "GOOGLECALENDAR_CREATE_EVENT",
          "GOOGLECALENDAR_UPDATE_EVENT",
          "GOOGLECALENDAR_PATCH_EVENT",
          "GOOGLECALENDAR_QUICK_ADD",
          "GOOGLECALENDAR_DELETE_EVENT",
        ],
      },
    ],
  },
  {
    id: "bot-email",
    name: "Its email",
    shownWhen: "mailbox",
    actions: [
      {
        id: "bot-email.read",
        label: "Read email",
        effect: "reads",
        defaultLevel: "allow",
        tools: ["read_email"],
      },
      {
        id: "bot-email.send",
        label: "Send email",
        effect: "changes",
        defaultLevel: "ask",
        tools: ["send_email"],
      },
      {
        id: "bot-email.delete",
        label: "Delete email",
        effect: "changes",
        defaultLevel: "ask",
        tools: ["delete_email"],
      },
    ],
  },
  {
    id: "web",
    name: "The web",
    shownWhen: "always",
    actions: [
      {
        id: "web.read",
        label: "Search and read pages",
        effect: "reads",
        defaultLevel: "allow",
        tools: ["web_search", "web_fetch", "browser_navigate", "browser_snapshot"],
      },
      {
        id: "web.forms",
        label: "Fill in forms and sign in",
        effect: "changes",
        defaultLevel: "allow",
        tools: ["browser_act"],
      },
      {
        id: "web.buy",
        label: "Buy things",
        effect: "changes",
        defaultLevel: "ask",
        tools: ["request_purchase", "paid_request", "service_call"],
      },
    ],
  },
  {
    id: "computer",
    name: "Its computer",
    shownWhen: "always",
    actions: [
      {
        id: "computer.files",
        label: "Read and write files",
        effect: "changes",
        defaultLevel: "allow",
        tools: ["list_files", "read_file", "write_file"],
      },
      {
        id: "computer.commands",
        label: "Run commands",
        effect: "changes",
        defaultLevel: "allow",
        tools: ["shell", "sandbox"],
      },
    ],
  },
  {
    id: "user-computer",
    name: "Your computer",
    shownWhen: "always",
    actions: [
      {
        id: "user-computer.commands",
        label: "Run commands",
        effect: "changes",
        defaultLevel: "ask",
        tools: ["user_computer_shell"],
      },
      {
        id: "user-computer.apps",
        label: "Use apps",
        effect: "changes",
        defaultLevel: "ask",
        tools: ["user_computer_observe", "user_computer_act"],
      },
    ],
  },
];

const byTool = new Map<string, { app: AbilityApp; action: AbilityAction }>();
const byId = new Map<string, { app: AbilityApp; action: AbilityAction }>();
for (const app of ABILITY_CATALOG) {
  for (const action of app.actions) {
    byId.set(action.id, { app, action });
    for (const tool of action.tools) byTool.set(tool.toLowerCase(), { app, action });
  }
}

/** The action a tool belongs to, matched without case, or undefined when it is in none. */
function abilityForTool(toolName: string) {
  return byTool.get(toolName.toLowerCase());
}

/** The ability every tool of a call belongs to, for its approval card; none when they differ. */
export function askAbility(botId: string, toolNames: readonly string[]): AskAbility | undefined {
  const found = toolNames.map(abilityForTool);
  const first = found[0];
  if (!first || found.some((item) => item?.action.id !== first.action.id)) return undefined;
  return { botId, actionId: first.action.id, label: first.action.label, appName: first.app.name };
}

export function abilityAction(actionId: string) {
  return byId.get(actionId);
}

const STRICTNESS: Record<AbilityLevel, number> = { off: 0, ask: 1, allow: 2 };

/** Whether moving from one level to another lets the bot do more: toward Allow, or Off to Ask. */
export function loosensAbility(from: AbilityLevel, to: AbilityLevel): boolean {
  return STRICTNESS[to] > STRICTNESS[from];
}

/** Every action's tools are all built-ins or all app actions; Off on built-ins turns them off. */
export function isBuiltinAbility(action: AbilityAction): boolean {
  return action.tools.every(isBuiltinToolName);
}

/**
 * An action's level for a bot. A built-in action is Off when any tool it covers is in the bot's
 * disabled built-ins, the list Off writes and older settings wrote: a tool someone turned off
 * comes back only by a change that loosens the action, which the bot cannot make on its own.
 * Otherwise the level someone chose, else the default.
 */
export function abilityLevel(
  action: AbilityAction,
  chosen: AbilityLevel | undefined,
  disabledBuiltins: ReadonlySet<string>,
): { level: AbilityLevel; chosen: boolean } {
  if (isBuiltinAbility(action) && action.tools.some((tool) => disabledBuiltins.has(tool)))
    return { level: "off", chosen: true };
  if (chosen && chosen !== "off") return { level: chosen, chosen: true };
  if (chosen === "off" && !isBuiltinAbility(action)) return { level: "off", chosen: true };
  return { level: action.defaultLevel, chosen: false };
}
