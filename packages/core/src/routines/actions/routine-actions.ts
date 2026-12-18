/**
 * Builtin tools a routine's Action step offers, with what the canvas shows for them: a label,
 * the group in the add-step menu, labels for the fields a card shows (in the tool's own input
 * names), and the output fields later steps may refer to. Outputs are the top level of what each
 * tool's handler returns, plus a few nested fields worth naming. Connected-app tools are not
 * here: they keep their own names and declare no outputs.
 */
type RoutineAction = {
  tool: string;
  group: string;
  label: string;
  fields: readonly { name: string; label: string }[];
  outputs: readonly { path: string; label: string }[];
};

const TICKET_OUTPUTS = [
  { path: "ticket", label: "Ticket" },
  { path: "ticket.ref", label: "Ticket number" },
  { path: "ticket.title", label: "Title" },
  { path: "ticket.status", label: "Status" },
] as const;

const ROUTINE_ACTIONS: readonly RoutineAction[] = [
  {
    tool: "board_tickets",
    group: "Tickets",
    label: "Find tickets",
    fields: [
      { name: "status", label: "Status" },
      { name: "ownerBotId", label: "Owner" },
    ],
    outputs: [{ path: "tickets", label: "Tickets" }],
  },
  {
    tool: "ticket_create",
    group: "Tickets",
    label: "Create a ticket",
    fields: [
      { name: "title", label: "Title" },
      { name: "description", label: "Details" },
      { name: "priority", label: "Priority" },
    ],
    outputs: TICKET_OUTPUTS,
  },
  {
    tool: "ticket_update",
    group: "Tickets",
    label: "Update a ticket",
    fields: [
      { name: "id", label: "Ticket" },
      { name: "status", label: "Status" },
      { name: "priority", label: "Priority" },
      { name: "title", label: "Title" },
      { name: "description", label: "Details" },
    ],
    outputs: TICKET_OUTPUTS,
  },
  {
    tool: "ticket_comment",
    group: "Tickets",
    label: "Comment on a ticket",
    fields: [
      { name: "id", label: "Ticket" },
      { name: "body", label: "Comment" },
    ],
    outputs: [
      { path: "comment", label: "Comment" },
      { path: "comment.body", label: "Text" },
    ],
  },
  {
    tool: "collections",
    group: "Collections",
    label: "Read a collection",
    fields: [
      { name: "collection_id", label: "Collection" },
      { name: "query", label: "Search for" },
      { name: "limit", label: "How many" },
    ],
    outputs: [
      { path: "collections", label: "Collections" },
      { path: "collection", label: "Collection" },
      { path: "records", label: "Records" },
    ],
  },
  {
    tool: "save_collection",
    group: "Collections",
    label: "Save to a collection",
    fields: [
      { name: "collection_id", label: "Collection" },
      { name: "records", label: "Records" },
    ],
    outputs: [
      { path: "collection", label: "Collection" },
      { path: "records", label: "Saved records" },
    ],
  },
  {
    tool: "read_email",
    group: "Mail",
    label: "Read email",
    fields: [
      { name: "query", label: "Search for" },
      { name: "since", label: "Since" },
      { name: "id", label: "Email" },
    ],
    outputs: [
      { path: "emails", label: "Emails" },
      { path: "email", label: "Email" },
      { path: "email.subject", label: "Subject" },
      { path: "email.from", label: "From" },
      { path: "email.text", label: "Text" },
    ],
  },
  {
    tool: "send_email",
    group: "Mail",
    label: "Send an email",
    fields: [
      { name: "to", label: "To" },
      { name: "subject", label: "Subject" },
      { name: "text", label: "Message" },
    ],
    outputs: [
      { path: "sent", label: "Sent" },
      { path: "id", label: "Email" },
    ],
  },
  {
    tool: "workspace_calendar",
    group: "Calendar",
    label: "Calendar",
    fields: [
      { name: "action", label: "What to do" },
      { name: "from", label: "From" },
      { name: "to", label: "To" },
      { name: "title", label: "Title" },
      { name: "starts_at", label: "Starts" },
    ],
    outputs: [
      { path: "entries", label: "Events" },
      { path: "entry", label: "Event" },
    ],
  },
  {
    tool: "save_page",
    group: "Pages",
    label: "Save a page",
    fields: [
      { name: "pageId", label: "Page" },
      { name: "title", label: "Title" },
      { name: "source", label: "Content" },
    ],
    outputs: [
      { path: "pageId", label: "Page" },
      { path: "title", label: "Title" },
    ],
  },
  {
    tool: "web_search",
    group: "Web",
    label: "Search the web",
    fields: [
      { name: "query", label: "Search for" },
      { name: "maxResults", label: "How many results" },
    ],
    outputs: [{ path: "results", label: "Results" }],
  },
  {
    tool: "web_fetch",
    group: "Web",
    label: "Read a web page",
    fields: [{ name: "url", label: "Address" }],
    outputs: [
      { path: "title", label: "Title" },
      { path: "text", label: "Text" },
      { path: "url", label: "Address" },
    ],
  },
  {
    tool: "place_call",
    group: "Phone",
    label: "Place a call",
    fields: [
      { name: "to", label: "Phone number" },
      { name: "name", label: "Who to call" },
      { name: "goal", label: "Goal" },
    ],
    outputs: [
      { path: "callId", label: "Call" },
      { path: "status", label: "Status" },
    ],
  },
  {
    tool: "post_to_group",
    group: "Groups",
    label: "Post to a group",
    fields: [
      { name: "group_name", label: "Group" },
      { name: "message", label: "Message" },
    ],
    outputs: [
      { path: "messageId", label: "Message" },
      { path: "group", label: "Group" },
    ],
  },
];

const BY_TOOL = new Map(ROUTINE_ACTIONS.map((action) => [action.tool, action]));

/** The catalog entry for a builtin tool; undefined for a connected app's tool. */
export function routineAction(tool: string): RoutineAction | undefined {
  return BY_TOOL.get(tool);
}
