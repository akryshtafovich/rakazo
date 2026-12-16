import { I18nProvider } from "@lingui/react";
import type { ArtifactFolderSummary, Bot, CalendarEntry, Me, Ticket } from "@rakazo/contracts";
import { BotAvatarActivityProvider, TooltipProvider } from "@rakazo/ui-web";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "../../src/styles.css";

// The real app over invented data, so the look of any screen can be checked without a backend:
// ?path=/app/mail&theme=light, with &guest, &first-run, &empty, &asleep, &call, &incoming or &survey.
const options = new URLSearchParams(location.search);
const on = (name: string) => options.has(name);
const guest = on("guest");
const empty = on("empty");

const now = new Date();
const at = (day: number, hour: number, minute = 0) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hour, minute).toISOString();

const me = {
  labs: ["mail", "calendar", "collections", "board"],
  labsAvailable: [],
  ticketBoardEnabled: true,
  navLinks: [],
  meetingsEnabled: true,
  phoneCallsEnabled: true,
  userId: "user-demo",
  email: "ada@example.test",
  name: "Ada",
  spaceId: "space-demo",
  isDeploymentOwner: false,
  isAdmin: false,
  needsModel: on("first-run"),
  needsSignupSurvey: on("survey"),
  onboardingWalkthrough: on("walkthrough"),
  defaultProvider: "atlas",
  defaultModel: "atlas-large",
  hostCredentialProvider: null,
  hostCredentialSource: null,
  computerHost: "docker",
  canChooseHostComputer: false,
  sandboxProvider: "docker",
  mcpStdioEnabled: false,
  avatarStyle: "organic",
  botAvatarSet: "rakazo",
  billingEnabled: false,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  locale: "en",
} as unknown as Me;

function bot(id: string, name: string, color: string, extra: Partial<Bot> = {}): Bot {
  return {
    id,
    spaceId: "space-demo",
    name,
    title: "",
    description: "",
    instructions: "",
    color,
    avatarSet: "organic",
    notifyOnFinish: true,
    pinned: false,
    sectionId: null,
    archivedAt: null,
    unread: false,
    parentBotId: null,
    memoryScope: null,
    threadId: `thread-${id}`,
    preview: "Short version is at the top.",
    status: "idle",
    computerMode: "dedicated",
    updatedAt: at(0, 9),
    createdAt: at(-30, 9),
    voiceId: null,
    autoSpeak: false,
    replyMode: "chat",
    conversationMode: "shared",
    modelProvider: null,
    modelId: null,
    thinkingLevel: null,
    teamChatAmbientEnabled: false,
    teamChatRules: "",
    webhookConfigured: false,
    spawnKey: null,
    runErrorId: null,
    fleetManagement: true,
    disabledBuiltinTools: [],
    canEdit: true,
    ...extra,
  } as Bot;
}

const bots = empty
  ? []
  : [
      bot("chief", "Chief", "#1CC3B0::shape_0", {
        unread: true,
        preview: "Start with number two. The landlord wants an answer by tomorrow.",
        description: "Plans the week, keeps the others moving, brings you decisions.",
      }),
      bot("ledger", "Ledger", "#FF781C::shape_3"),
      bot("marigold", "Marigold", "#FFAF38::shape_4", {
        incomingCall: on("incoming")
          ? {
              callId: "11111111-1111-4111-8111-111111111111",
              reason: "The printer needs a yes before noon.",
              opening: "",
              expiresAt: at(1, 9),
            }
          : null,
      }),
      bot("kiln", "Kiln", "#FF5EB1::shape_6", { avatarSet: "rakazo" }),
      bot("long", "Translation Bureau for Menus and Posters", "#2A92FE::shape_2"),
    ];

const spaces = [
  {
    id: "space-demo",
    name: "Home",
    isDefault: true,
    hasContent: !empty,
    bots: [],
    groups: [],
    externalConversations: [],
    botSections: [],
  },
];
const computer = {
  botId: "chief",
  mode: "dedicated",
  kind: "linux",
  state: on("asleep") ? "suspended" : "running",
  controlHolder: "none",
  controlBotId: null,
  takeoverRequested: false,
  screenAvailable: false,
  screenWidth: 1280,
  screenHeight: 800,
  homeRevision: null,
  busyBotName: null,
  canUpdate: true,
  terminalAvailable: false,
};
const thread = (id: string) => ({
  threadId: `thread-${id}`,
  spaceId: "space-demo",
  botId: id,
  cursor: 2,
  olderCursor: null,
  run: null,
  computer,
  messages: [
    {
      id: "m1",
      threadId: `thread-${id}`,
      seq: 1,
      role: "user",
      blocks: [{ kind: "text", text: "What should I do first?" }],
      createdAt: at(0, 9),
    },
    {
      id: "m2",
      threadId: `thread-${id}`,
      seq: 2,
      role: "bot",
      botId: id,
      blocks: [{ kind: "text", text: "Start with number two." }],
      createdAt: at(0, 9, 5),
    },
  ],
});
const routines = empty
  ? []
  : [
      {
        id: "routine-1",
        botId: "chief",
        name: "Morning brief",
        prompt: "Read the calendar and the inbox. Write one page.",
        crons: ["30 7 * * 1-5"],
        timezone: "UTC",
        active: true,
        notify: true,
        inChat: false,
        webhookEnabled: false,
        githubEnabled: false,
        messageProvider: null,
        emailSenders: null,
        eventFilters: {},
        modelProvider: null,
        modelId: null,
        thinkingLevel: null,
        watch: null,
        watchState: null,
        endsAt: null,
        createdAt: at(-9, 9),
        nextRunAt: at(1, 7, 30),
        lastRunAt: null,
      },
    ];
const ticket = (number: number, title: string, status: string, priority: string, who: string) =>
  ({
    id: `ticket-${number}`,
    boardId: "board",
    spaceId: "space-demo",
    number,
    ref: `HOME-${number}`,
    title,
    description: null,
    status,
    priority,
    assigneeBotId: who,
    createdByBotId: null,
    createdByUserId: "user-demo",
    createdAt: at(-2, 9),
    updatedAt: at(-1, 9),
    completedAt: null,
    archivedAt: null,
  }) as Ticket;
const entry = (
  id: string,
  title: string,
  day: number,
  source: CalendarEntry["source"],
  botId: string | null,
) => ({
  id,
  source,
  title,
  startsAt: at(day, 10),
  endsAt: null,
  allDay: false,
  status: null,
  notes: null,
  editable: false,
  collectionId: null,
  recordId: null,
  routineId: null,
  botId,
  meetingSessionId: null,
});
const mailThread = (id: string, fromName: string, subject: string, unread: boolean) => ({
  id,
  mailboxId: "mailbox",
  subject,
  snippet: "Please find our renewal offer for the ground floor unit.",
  fromAddress: "lettings@example.test",
  fromName,
  participants: [fromName],
  lastMessageId: `${id}-1`,
  lastMessageAt: at(0, 8),
  messageCount: 1,
  unread,
  archived: false,
  hasSent: false,
  hasAttachments: false,
  labelIds: [],
});
const collection = {
  id: "contacts",
  spaceId: "space-demo",
  name: "Contacts",
  icon: null,
  iconColor: null,
  createdByBotId: null,
  createdByUserId: "user-demo",
  memberUserId: null,
  kind: "contacts",
  fields: [
    { id: "name", name: "Name", type: "text", primary: true },
    {
      id: "stage",
      name: "Stage",
      type: "select",
      options: [
        { id: "new", label: "New", color: "blue" },
        { id: "won", label: "Won", color: "green" },
      ],
    },
  ],
  views: [{ id: "table", name: "Table", type: "table" }],
  archivedAt: null,
  createdAt: at(-3, 9),
  updatedAt: at(-1, 9),
  recordCount: empty ? 0 : 2,
};
const record = (id: string, name: string, stage: string) => ({
  id,
  collectionId: "contacts",
  spaceId: "space-demo",
  values: { name, stage },
  startsAt: null,
  endsAt: null,
  allDay: false,
  keys: [],
  createdByBotId: "chief",
  createdByUserId: null,
  archivedAt: null,
  createdAt: at(-3, 9),
  updatedAt: at(-1, 9),
});
const file = {
  id: "file-1",
  botId: "chief",
  groupId: null,
  runId: "run-1",
  name: "plan-for-the-week.md",
  description: null,
  mimeType: "text/markdown",
  size: 711,
  version: 1,
  createdAt: at(on("old") ? -2 : 0, 8),
  versionCount: 1,
};
const providers = [
  { id: "atlas", name: "Atlas", model: "Atlas Large" },
  { id: "openai", name: "OpenAI", model: "GPT" },
  { id: "anthropic", name: "Anthropic", model: "Claude" },
  { id: "openai-compatible", name: "OpenAI-compatible", model: "Custom" },
];

const data: Record<string, unknown> = {
  me,
  bootstrap: {
    me,
    bots,
    groups: [],
    botSections: [],
    archivedBots: [],
    archivedGroups: [],
    thread: empty ? null : thread("chief"),
    routines,
    spaces,
    firstBotDue: false,
  },
  health: { ok: true },
  "bots/list": bots,
  "spaces/list": { spaces, currentSpaceId: "space-demo", firstBotDue: false },
  "routines/list": routines,
  "routines/history": { runs: [], nextCursor: null },
  "marketplace/catalog": { entries: [], unavailableRegistries: [], skippedEntries: 0 },
  "computer/status": computer,
  "computer/screenUrl": { url: null },
  "voice/status": { configured: true, ready: true, transcribe: true },
  "billing/status": { funding: null, status: "none", canManage: false },
  "spacePolicy/get": { model: null, membersCreateBots: true, allowedTools: null, canEdit: true },
  "bots/emailAddress": null,
  "memory/budget": { limitBytes: 1, usedBytes: 0, documents: [], omitted: [] },
  "botAvatars/generation": { available: false },
  "pages/list": { items: [], nextCursor: null },
  "artifacts/listSpace": { items: empty || on("no-file") ? [] : [file], nextCursor: null },
  "artifacts/folders": [] satisfies ArtifactFolderSummary[],
  "onboarding/checklist": { items: [], dismissed: true },
  "boards/list": [{ id: "board", spaceId: "space-demo", name: "Tasks", ticketPrefix: "HOME" }],
  "boards/get": { id: "board", spaceId: "space-demo", name: "Tasks", ticketPrefix: "HOME" },
  "tickets/list": {
    tickets: empty
      ? []
      : [
          ticket(1, "Pick a name for the cold tea", "todo", "low", "marigold"),
          ticket(2, "Tall vase in three glazes", "doing", "normal", "kiln"),
          ticket(3, "Reply to the landlord", "review", "urgent", "chief"),
          ticket(4, "Check the menu before print", "blocked", "high", "long"),
        ],
  },
  "calendar/range": empty
    ? []
    : [
        entry("c1", "Tasting prep", 0, "routine", "chief"),
        entry("c2", "Supplier meeting", 1, "meeting", "ledger"),
        entry("c3", "Window repair", 2, "collection", null),
        entry("c4", "Poster sign-off", -3, "routine", "marigold"),
      ],
  "mail/mailboxes": empty
    ? []
    : [
        {
          id: "mailbox",
          provider: "bot",
          address: "chief@example.test",
          displayName: "Chief",
          botId: "chief",
          botColor: "#1CC3B0::shape_0",
          unreadCount: 2,
        },
      ],
  "mail/labels": [],
  "mail/thread": {
    id: "t2",
    mailboxId: "mailbox",
    subject: "Lease renewal from March",
    labels: [],
    messages: [
      {
        id: "t2-1",
        threadId: "t2",
        mailboxId: "mailbox",
        messageId: null,
        references: [],
        fromAddress: "lettings@example.test",
        fromName: "Example Lettings",
        to: ["chief@example.test"],
        cc: [],
        subject: "Lease renewal from March",
        text: "Good afternoon,\n\nPlease find our renewal offer for the ground floor unit.",
        sent: false,
        verified: true,
        readAt: null,
        archivedAt: null,
        receivedAt: at(0, 8),
        attachments: [],
        labelIds: [],
      },
    ],
  },
  "mail/threads": {
    threads: [
      mailThread("t1", "A guest", "Long table on Saturday?", true),
      mailThread("t2", "Example Lettings", "Lease renewal from March", true),
      mailThread("t3", "Print shop", "Re: 60 posters, A2", false),
    ],
  },
  "collections/list": empty ? [] : [collection],
  "collections/get": collection,
  "collections/records/list": [
    record("r1", "Grace Example", "new"),
    record("r2", "Linus Example", "won"),
  ],
  "meetings/list": { enabled: true, meetings: [] },
  "models/list": providers.map(({ id, name, model }) => ({
    provider: id,
    providerName: name,
    id: model.toLowerCase().replaceAll(" ", "-"),
    label: model,
    billing: "API key",
  })),
  "models/forRole": providers.slice(0, 1).map(({ id, name, model }) => ({
    provider: id,
    providerName: name,
    id: "atlas-large",
    label: model,
    billing: "API key",
  })),
  "models/role": { primary: null, backups: [] },
  "models/media": {
    image: { options: [], selected: null },
    video: { options: [], selected: null },
  },
  "models/credentials": on("first-run")
    ? []
    : [
        {
          id: "cred",
          provider: "atlas",
          label: "Atlas",
          hasKey: true,
          isDefault: true,
          modelId: "atlas-large",
        },
      ],
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
  if (url.pathname.startsWith("/rpc/")) {
    const path = url.pathname.slice(5);
    if (/subscribe/i.test(path))
      return new Response(new ReadableStream(), {
        headers: { "content-type": "text/event-stream" },
      });
    if (path === "threads/get") return json({ json: thread("chief") });
    if (!(path in data)) console.info(`No fixture data for ${path}`);
    return json({ json: data[path] ?? [] });
  }
  if (url.pathname === "/api/auth/capabilities")
    return json({
      sso: null,
      providers: on("providers")
        ? [
            { id: "google", name: "Google" },
            { id: "github", name: "GitHub" },
          ]
        : [],
      passwordAuth: true,
      passwordReset: true,
      resetUrl: "https://example.test/reset-password",
      registrationOpen: true,
    });
  if (url.pathname.startsWith("/api/auth/get-session"))
    return json(
      guest
        ? null
        : {
            user: {
              id: "user-demo",
              email: "ada@example.test",
              name: "Ada",
              emailVerified: true,
              createdAt: at(-30, 9),
              updatedAt: at(-30, 9),
            },
            session: {
              id: "session",
              userId: "user-demo",
              token: "demo",
              expiresAt: at(30, 9),
              createdAt: at(0, 1),
              updatedAt: at(0, 1),
            },
          },
    );
  if (url.pathname.startsWith("/api/")) return json([]);
  return realFetch(input, init);
};

history.replaceState(null, "", options.get("path") ?? "/app/chief");

// The auth client keeps the fetch it finds when it loads, so the app loads after the one above.
async function start() {
  const [app, activity, calls, locale, appearance, query] = await Promise.all([
    import("../../src/App"),
    import("../../src/lib/bots/logo-avatar-activity"),
    import("../../src/lib/calls/call-session"),
    import("../../src/lib/locale/i18n"),
    import("../../src/lib/preferences/ui-appearance"),
    import("../../src/lib/query/query"),
  ]);
  appearance.applyResolvedAppearance(options.get("theme") === "light" ? "light" : "dark");
  await locale.bootstrapI18n("en");
  createRoot(document.getElementById("root")!).render(
    <I18nProvider i18n={locale.i18n}>
      <BrowserRouter useTransitions={false}>
        <QueryClientProvider client={query.queryClient}>
          <TooltipProvider delay={500}>
            <BotAvatarActivityProvider source={activity.webLogoAvatarActivity}>
              <app.App />
            </BotAvatarActivityProvider>
          </TooltipProvider>
        </QueryClientProvider>
      </BrowserRouter>
    </I18nProvider>,
  );
  if (on("call"))
    setTimeout(
      () =>
        calls.startCall({ botId: "marigold", botName: "Marigold", botColor: "#FFAF38::shape_4" }),
      800,
    );
}

void start();
