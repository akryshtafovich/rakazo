import { I18nProvider } from "@lingui/react";
import type {
  Bot,
  BotAbilities,
  BotChange,
  Me,
  MessageBlock,
  ThreadMessage,
} from "@rakazo/contracts";
import { foldPeerReplies } from "@rakazo/core";
import { TooltipProvider } from "@rakazo/ui-web";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createRef, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { pendingDecline } from "../../src/lib/chat/pending-decline";
import { bootstrapI18n, i18n } from "../../src/lib/locale/i18n";
import { applyResolvedAppearance } from "../../src/lib/preferences/ui-appearance";
import { queryClient } from "../../src/lib/query/query";
import { rpc } from "../../src/lib/query/rpc";
import { BotSettings } from "../../src/pages/shell/bots/bot-panel";
import { CreateBotDialog } from "../../src/pages/shell/bots/create-bot-dialog";
import { ChatHeader } from "../../src/pages/shell/chat/chat-header";
import { Transcript } from "../../src/pages/shell/chat/transcript";
import { Composer } from "../../src/pages/shell/composer/composer";
import { SidebarRoster } from "../../src/pages/shell/sidebar/sidebar-roster";
import { useSidebarView } from "../../src/pages/shell/sidebar/use-sidebar-view";
import "../../src/styles.css";

// The calm chats screen over invented chats, so it can be looked at without a backend.
// `?view=` picks a state (chat, working, approval, always, declined, settings, abilities,
// create) and `&theme=light` turns the light on.

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "chat";
const NOW = Date.now();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const noop = () => {};
const resolved = async () => {};

function bot(id: string, name: string, color: string, extra: Partial<Bot> = {}): Bot {
  return {
    id,
    spaceId: "space-1",
    name,
    title: "",
    description: "",
    instructions: "",
    color,
    notifyOnFinish: true,
    pinned: false,
    sectionId: null,
    archivedAt: null,
    unread: false,
    parentBotId: null,
    memoryScope: null,
    threadId: `thread-${id}`,
    preview: "",
    status: "idle",
    computerMode: "team",
    updatedAt: ago(60),
    createdAt: ago(60 * 24 * 30),
    voiceId: null,
    autoSpeak: false,
    replyMode: "chat",
    conversationMode: "shared",
    modelProvider: "openai",
    modelId: "gpt-4.1",
    thinkingLevel: null,
    teamChatAmbientEnabled: false,
    teamChatRules: "",
    webhookConfigured: false,
    spawnKey: null,
    runErrorId: null,
    fleetManagement: false,
    disabledBuiltinTools: [],
    ...extra,
  } as Bot;
}

const waiting = view === "approval" || view === "declined";
const juno = bot("bot-juno", "Juno", "#FF781C::shape_0", {
  instructions:
    "Keep my inbox and calendar in order.\n\n- Ask before sending anything.\n- Answer Lena's scheduling emails first.",
  preview: waiting ? "Send this email to Lena?" : "Sent. The review moved to 14:00.",
  updatedAt: ago(8),
  presence: waiting
    ? { state: "waiting", since: ago(8) }
    : view === "working"
      ? { state: "working", since: ago(0) }
      : { state: "ready" },
  ...(waiting ? { needsYou: { ask: "Send this email to Lena?", since: ago(8) } } : {}),
});
const bots: Bot[] = [
  juno,
  bot("bot-atlas", "Atlas", "#3E8BFF::shape_2", {
    preview: "Three new posts on the 2.0 release",
    unread: true,
    updatedAt: ago(40),
  }),
  bot("bot-pip", "Pip", "#00C972::shape_4", {
    preview: "No new pull requests need you",
    updatedAt: ago(60 * 26),
  }),
  bot("bot-wren", "Wren", "#FF5EB1::shape_6", {
    preview: "Your Lisbon hotel is confirmed",
    updatedAt: ago(60 * 24 * 3),
  }),
];
const me = { spaceId: "space-1" } as Me;

const abilities: BotAbilities = {
  botId: juno.id,
  canEdit: true,
  apps: [
    {
      id: "gmail",
      name: "Gmail",
      actions: [
        ["read", "Read email", "reads", "allow"],
        ["draft", "Write drafts", "changes", "allow"],
        ["send", "Send email", "changes", view === "abilities" ? "allow" : "ask"],
        ["delete", "Delete email", "changes", "ask"],
      ].map(([id, label, effect, level]) => ({
        id: `gmail.${id}`,
        label: label!,
        effect: effect as "reads" | "changes",
        level: level as "allow" | "ask",
        defaultLevel: effect === "reads" || id === "draft" ? "allow" : "ask",
        chosen: view === "abilities" && id === "send",
      })),
    },
    {
      id: "calendar",
      name: "Google Calendar",
      actions: [
        { id: "calendar.read", label: "Read events", effect: "reads", level: "allow" },
        { id: "calendar.move", label: "Move events", effect: "changes", level: "ask" },
      ].map((action) => ({
        ...action,
        effect: action.effect as "reads" | "changes",
        level: action.level as "allow" | "ask",
        defaultLevel: action.level as "allow" | "ask",
        chosen: false,
      })),
    },
  ],
};
const changes: BotChange[] = [
  {
    id: "change-1",
    changes: [
      {
        field: "instructions",
        before: "Keep my inbox and calendar in order.\n\n- Ask before sending anything.",
        after: juno.instructions,
      },
    ],
    source: "chat",
    messageId: "user-1",
    threadId: juno.threadId,
    versionId: "version-1",
    createdAt: ago(60 * 3),
  },
];

const answers: Record<string, unknown> = {
  "bots/abilities": abilities,
  "bots/changes": changes,
  "bots/suggestName": { name: "Morning Owl" },
  "models/credentials": [],
  "models/list": [],
  "voice/voices": [],
  "memory/list": [],
  "scratchpad/list": [],
  "agentSkills/list": [],
  "bots/emailAddress": null,
  "pages/list": { items: [], nextCursor: null },
  "bots/peopleWithAccess": [],
  me: null,
};
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.includes("/rpc/")) return realFetch(input, init);
  const path = new URL(url, location.origin).pathname.replace(/^\/rpc\//, "");
  return new Response(JSON.stringify({ json: path in answers ? answers[path] : [] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

const message = (
  id: string,
  role: "user" | "bot",
  blocks: MessageBlock[],
  minutesAgo: number,
): ThreadMessage => ({
  id,
  threadId: juno.threadId,
  seq: Number(id.replace(/\D/g, "")) || 1,
  role,
  blocks,
  ...(role === "bot" ? { botId: juno.id, runId: `run-${id}` } : {}),
  createdAt: ago(minutesAgo),
});
const text = (value: string): MessageBlock => ({ kind: "text", text: value });
const steps = (summary: string, labels: string[]): MessageBlock => ({
  kind: "steps",
  steps: labels.map((label) => ({ label, count: 1 })),
  durationMs: 9_400,
  summary,
});

const draftAnswer = view === "always" ? "always" : view === "chat" ? "allow" : null;
const draft: MessageBlock = {
  kind: "ask",
  text: "Gmail",
  approvalEffectId: "draft-effect",
  status: draftAnswer ? "answered" : "pending",
  ...(draftAnswer ? { answer: draftAnswer } : {}),
  actions: [
    { id: "allow", label: "Send" },
    { id: "always", label: "Always allow" },
    { id: "deny", label: "Discard" },
  ],
  ability: { botId: juno.id, actionId: "gmail.send", label: "Send email", appName: "Gmail" },
  outgoingDraft: {
    source: "Gmail",
    keys: { to: "recipient_email", subject: "subject", body: "body" },
    values: {
      kind: "email",
      to: "lena@example.test",
      subject: "Re: Friday design review",
      body: "Hi Lena,\n\n14:00 on Friday works. I'll move the invite now.\n\nAlex",
    },
  },
} as MessageBlock;

const messages: ThreadMessage[] = [
  message("user-1", "user", [text("Anything from Lena about Friday's review?")], 14),
  message(
    "bot-2",
    "bot",
    [
      steps("Read 4 emails and checked your calendar", [
        "Search email",
        "Read email",
        "Read events",
      ]),
      text(
        "Yes. Lena asked this morning to move Friday's design review from 10:00 to 14:00. The prototype won't be ready until noon.\n\nYou're free at 14:00 on Friday. Want me to reply that 14:00 works and move the event?",
      ),
    ],
    13,
  ),
  message("user-3", "user", [text("Yes, reply and move it")], 9),
  ...(view === "working"
    ? [
        message(
          "progress:4",
          "bot",
          [{ kind: "steps", steps: [{ label: "Write an email draft", count: 1 }] }],
          0,
        ),
      ]
    : [
        message(
          "bot-4",
          "bot",
          [
            steps("Wrote a reply to Lena", ["Write an email draft"]),
            text("Here's the reply. I'll move the event once it's sent."),
            draft,
          ],
          8,
        ),
      ]),
];

if (view === "declined")
  pendingDecline.set({
    threadKey: juno.id,
    target: { botId: juno.id },
    runId: "run-bot-4",
    messageId: "bot-4",
    botName: juno.name,
  } as Parameters<typeof pendingDecline.set>[0]);

function Sidebar() {
  const openSpaceChat = useRef(noop);
  const sidebar = useSidebarView({
    filter: null,
    setFilter: noop,
    userId: undefined,
    isMobile: false,
    bootstrapMe: me,
    spaces: [],
    bots,
    groups: [],
    botSections: [],
    searchQuery: "",
    now: NOW,
    openSpaceChat,
  });
  return (
    <aside className="flex w-[288px] shrink-0 flex-col border-e border-border bg-sidebar">
      <div className="flex h-14 items-center px-5 text-heading3 font-semibold">Chats</div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SidebarRoster
          inbox={sidebar.inbox}
          setFilter={noop}
          sidebarGroups={sidebar.sidebarGroups}
          collapsedSidebarSections={new Set()}
          bootstrapMe={me}
          botSections={[]}
          spaces={[]}
          rosterDropKey={null}
          setRosterDropKey={noop}
          rosterDropAction={() => null}
          applyRosterDrop={noop}
          openSpaceChat={noop}
          openSpaceSettings={noop}
          setRenameSectionTarget={noop}
          setDeleteSectionTarget={noop}
          toggleSidebarSection={noop}
          inGroup={false}
          active={juno}
          activeGroup={undefined}
          botsSidebarDensity="comfortable"
          dismissedRunErrorIds={new Set()}
          displayedRunError={null}
          draggedBotId={null}
          setDraggedBotId={noop}
          chatMenu={{ menu: null, setMenu: noop, content: null, has: () => false }}
          activeSnapshot={null}
        />
      </div>
    </aside>
  );
}

function Conversation() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const transcript = useMemo(() => foldPeerReplies(messages, { includePeerReceipts: true }), []);
  const answerable = useMemo(() => new Set(["bot-4"]), []);
  const running = view === "working";
  const member = { botId: juno.id, name: juno.name, color: juno.color };
  return (
    <section className="flex min-w-0 flex-1 flex-col bg-background">
      <ChatHeader
        inGroup={false}
        active={juno}
        activeGroup={undefined}
        activeSnapshot={null}
        panelOpen={view === "settings" || view === "abilities"}
        voiceCall={{ open: noop, active: false }}
        onOpenNavigation={noop}
        onTogglePanel={noop}
      />
      <Transcript
        rpc={rpc}
        scrollRef={scrollRef}
        scrollRequest={null}
        onScrollRequestHandled={noop}
        followRequest={0}
        callHoldsSpeaker={false}
        artifactTarget={{ botId: juno.id }}
        transcript={transcript}
        olderCursor={null}
        unreadAfterSeq={null}
        loadingOlder={false}
        answerableAskIds={answerable}
        dismissableAskIds={answerable}
        running={running}
        workingBots={running ? [member] : []}
        onLoadOlder={noop}
        onOpenBot={noop}
        onAnswer={async () => undefined}
        onReply={noop}
        onMarkUnread={noop}
        onQuote={noop}
        onReact={resolved}
        onJumpToMessage={noop}
        onOpenPeerMessages={noop}
        memberName={(botId) => (botId === juno.id ? juno.name : undefined)}
        peerBot={() => member}
        onRefresh={resolved}
        onBotChanged={resolved}
        onAddRoutine={noop}
        voiceReady={false}
        speakingMessageId={null}
        onSpeak={noop}
        onOpenComputer={noop}
        onReleaseComputer={resolved}
      />
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <Composer
          artifactTarget={{ botId: juno.id }}
          activeName={juno.name}
          placeholder={
            view === "declined" ? `Tell ${juno.name} why, or what to do instead` : undefined
          }
          running={running}
          pendingAttachments={[]}
          attachmentNotice={null}
          sendError={null}
          onOpenModels={noop}
          onOpenConnections={noop}
          onOpenBilling={noop}
          runError={null}
          runErrorId={null}
          onRunErrorPresented={noop}
          onDismissError={noop}
          sending={false}
          stopping={false}
          fileInputRef={createRef()}
          onAttachmentPick={() => true}
          onRemoveAttachment={noop}
          onSend={async () => true}
          onStop={resolved}
          draftKey={`bot:${juno.id}`}
          enterToSend
          mentionTargets={[]}
          agentSkills={[]}
        />
      </div>
    </section>
  );
}

function Panel() {
  const pageRequest = useMemo(
    () => (view === "abilities" ? { page: "abilities" as const } : null),
    [],
  );
  return (
    <aside className="rk-scroll w-[400px] shrink-0 overflow-y-auto border-s border-border bg-background px-5 pb-4">
      <BotSettings
        bot={juno}
        view="options"
        pageRequest={pageRequest}
        onSave={resolved}
        onExport={resolved}
        onClear={noop}
      />
    </aside>
  );
}

function Screen(): ReactNode {
  return (
    <main className="flex h-dvh text-foreground">
      <Sidebar />
      <Conversation />
      {view === "settings" || view === "abilities" ? <Panel /> : null}
      {view === "create" ? (
        <CreateBotDialog
          avatarSet="organic"
          bots={bots}
          spaces={[]}
          currentSpaceId={null}
          onCancel={noop}
          onCreate={resolved}
          onImport={noop}
        />
      ) : null}
    </main>
  );
}

applyResolvedAppearance(params.get("theme") === "light" ? "light" : "dark");
void bootstrapI18n("en").then(() => {
  createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider i18n={i18n}>
        <TooltipProvider>
          <MemoryRouter>
            <Screen />
          </MemoryRouter>
        </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
});
