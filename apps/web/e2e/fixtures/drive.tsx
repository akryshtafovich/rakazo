import { I18nProvider } from "@lingui/react";
import type { ArtifactFolderSummary, ListedArtifact } from "@rakazo/contracts";
import { inferAttachmentMimeType } from "@rakazo/core";
import { TooltipProvider } from "@rakazo/ui-web";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { bootstrapI18n, i18n } from "../../src/lib/locale/i18n";
import { applyResolvedAppearance } from "../../src/lib/preferences/ui-appearance";
import { queryClient } from "../../src/lib/query/query";
import { AppRailLayout } from "../../src/pages/shell/app-rail";
import { DrivePage } from "../../src/pages/space/drive/drive-page";
import "../../src/styles.css";

// Drive over invented data, so it can be looked at without a backend.
// `?bots=1|3|15` sets how many there are, `&quiet` moves everything two days back,
// `&empty` takes every sent file away, `&at=` opens a path and `&theme=light` turns the light on.

const params = new URLSearchParams(location.search);
const botCount = Number(params.get("bots") ?? 15);
const quiet = params.has("quiet");
const empty = params.has("empty");
const MINUTE = 60_000;
const DAY = 86_400_000;
const NOW = new Date().setHours(17, 40, 0, 0);

const TEAL = "#1CC3B0";
const GOLD = "#FFAF38";
const BLUE = "#2A92FE";
const ORANGE = "#FF781C";
const PINK = "#FF5EB1";
const VIOLET = "#A97EFE";
/** Name, color, shape, and whether its computer runs. */
const ROSTER: [name: string, color: string, shape: number, awake: boolean][] = [
  ["Chief", TEAL, 0, true],
  ["Календула", GOLD, 4, true],
  ["Отдел Информации", BLUE, 2, true],
  ["Ledger", ORANGE, 3, true],
  ["Kiln", PINK, 6, true],
  ["Switchboard", VIOLET, 7, true],
  ["Night Shift", VIOLET, 5, false],
  ["Cartographer", TEAL, 1, false],
  ["Translation Bureau", BLUE, 3, true],
  ["Proofreader", GOLD, 2, false],
  ["Tinker", ORANGE, 0, true],
  ["Weather Desk", BLUE, 7, false],
  ["Librarian", VIOLET, 1, true],
  ["Postmaster", PINK, 4, false],
  ["Rookie", TEAL, 5, true],
];
const bots = ROSTER.slice(0, botCount).map(([name, color, shape], index) => ({
  id: `bot-${index}`,
  name,
  color: `${color}::shape_${shape}`,
  status: "idle",
  sectionId: null,
  archivedAt: null,
}));

const WEEK = `# Plan for the week

Three things matter. The rest can wait until Friday.

## 1. Close the spring menu

Calendula petals arrive Thursday, so the tasting moves to **Friday, 11:00**. Two recipes are still open: the honey cake and the cold tea.

## 2. Answer the landlord

The new lease adds 4% from March. Ledger checked it against the forecast: affordable, if the second oven waits until April.

## 3. Pick a poster

There are three drafts. I would print the orange one.

## Not this week

- Delivery partners, still waiting on their rates
- Staff handbook, the first draft is in the shared folder
- Window repair, booked for the 22nd

> If you only have ten minutes today, do number two.
`;
const BRIEF = `# Morning brief

## Overnight

- 14 orders came in, 2 need a reply
- The flour delivery moved to 13:00

## Today

| Time | What | Who |
|---|---|---|
| 10:00 | Tasting prep | Kitchen |
| 13:00 | Flour delivery | Back door |
| 16:30 | Poster sign-off | You |
`;
const DIGEST = `# Новости отрасли: главное за день

16 декабря

## Коротко

- Цены на масло снизились второй месяц подряд
- Городской рынок открывает приём заявок на весну
- Новые правила маркировки начнут действовать в апреле

## Что это значит для нас

Заявку на рынок лучше подать до **10 января**: в прошлом году места закончились за неделю.
`;
const CODE = `"""Turn the till export into a tidy weekly table."""
import csv
from collections import defaultdict
from pathlib import Path

SOURCE = Path("shared/till-export.csv")


def weekly(rows):
    totals = defaultdict(float)
    for row in rows:
        # The till writes refunds as negative sales
        totals[row["week"]] += float(row["total"])
    return dict(sorted(totals.items()))


if __name__ == "__main__":
    with SOURCE.open() as handle:
        print(weekly(csv.DictReader(handle)))
`;
const FORECAST = `Week,Orders,Average,Revenue,Flour kg\n${Array.from({ length: 26 }, (_, week) => {
  const orders = 212 + week * 4 + ((week * 37) % 23);
  const average = 18.4 + ((week * 7) % 9) / 10;
  return `2027-W${String(week + 1).padStart(2, "0")},${orders},${average.toFixed(2)},${Math.round(orders * average)},${Math.round(orders * 0.42)}`;
}).join("\n")}`;
const SUPPLIERS = `Supplier,Item,Price per kg,Lead days,Min kg
North Mill,Wheat flour,0.84,2,50
North Mill,Rye flour,0.96,2,25
Hillside Dairy,Butter,7.10,1,10
"Field, Fold and Co",Calendula petals,38.00,6,1
Bright Orchard,Honey,9.40,4,5
`;
const SALES = `Date,Item,Quantity,Total\n${Array.from({ length: 40 }, (_, day) => `2026-11-${String((day % 30) + 1).padStart(2, "0")},${["Rye loaf", "Honey cake", "Cold tea"][day % 3]},${3 + ((day * 7) % 40)},${(9 + day * 2.4).toFixed(2)}`).join("\n")}`;
const NOTE = `# Notes

The numbers held steady compared with the previous period. One delivery came late and is included in the next count.

## What changed

- Opening hours updated
- Two duplicates removed
- One question left for you

## Details

Most of the change comes from weekday mornings. Weekends look the same as last month.
`;
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 594]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj
4 0 obj<</Length 130>>stream
BT /F 26 Tf 40 520 Td (Lease comparison) Tj /F 12 Tf 0 -34 Td (Staying costs less over three years than either move.) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>
%%EOF`;

const petals = (count: number, radius: number, width: number, fill: string, turn: number) =>
  Array.from(
    { length: count },
    (_, at) =>
      `<ellipse cx="470" cy="${600 - radius}" rx="${width}" ry="${radius * 0.55}" fill="${fill}" transform="rotate(${(at * 360) / count + turn} 470 600)"/>`,
  ).join("");
const POSTER = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="#f3511f"/>${petals(18, 270, 52, "#ffb02e", 0)}${petals(16, 200, 44, "#ffcf5c", 10)}${petals(12, 120, 34, "#f78a1d", 4)}<circle cx="470" cy="600" r="72" fill="#5b1c10"/><g fill="#fff1dc" font-family="Arial" font-weight="700" font-size="150" letter-spacing="-9"><text x="44" y="158">Spring</text><text x="44" y="290">table</text></g></svg>`;
const GLAZES = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800"><rect width="1000" height="800" fill="#e8b7c3"/><rect y="560" width="1000" height="240" fill="#b7546f"/><path d="M170 600c-70-90-60-190 20-240v-60h90v60c80 50 90 150 20 240z" fill="#263a5e"/><path d="M410 600c-30-60-40-150-34-230h210c6 80-4 170-34 230z" fill="#f4ead9"/><path d="M376 370h210c1 26 0 50-2 74-60 30-140-20-206 6z" fill="#e2703a"/><path d="M690 600c-20-120-10-270 45-400h20c55 130 65 280 45 400z" fill="#3c8f7e"/></svg>`;
const DUNES = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800"><rect width="1000" height="800" fill="#f2b26b"/><circle cx="560" cy="300" r="110" fill="#fff4df"/>${[0, 1, 2, 3].map((at) => `<path d="M0 ${430 + at * 90}C240 ${350 + at * 95} 520 ${520 + at * 70} 1000 ${400 + at * 95}V800H0z" fill="#b5472a" opacity="${0.3 + at * 0.22}"/>`).join("")}</svg>`;

async function png(svg: string): Promise<string> {
  const image = new Image();
  image.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1]!;
}
const pictures = { poster: await png(POSTER), glazes: await png(GLAZES), dunes: await png(DUNES) };

function contentOf(name: string): string {
  const text = (value: string) => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
  if (/\.(png|jpe?g)$/.test(name)) {
    if (name.includes("poster") || name.includes("orange")) return pictures.poster;
    return name.includes("glazes") ? pictures.glazes : pictures.dunes;
  }
  if (name.endsWith(".pdf")) return btoa(PDF);
  if (name.endsWith(".csv"))
    return text(
      name.startsWith("revenue") ? FORECAST : name.startsWith("supplier") ? SUPPLIERS : SALES,
    );
  if (name.endsWith(".py")) return text(CODE);
  if (name.endsWith(".json")) return text('{\n  "name": "settings",\n  "enabled": true\n}\n');
  if (name.startsWith("plan")) return text(WEEK);
  if (name.startsWith("morning")) return text(BRIEF);
  return text(name.startsWith("Новости") ? DIGEST : NOTE);
}

const sent: ListedArtifact[] = [];
const fileNames = new Map<string, string>();
function send(
  bot: number | null,
  name: string,
  ago: number,
  description: string | null = null,
  more: Partial<ListedArtifact> = {},
) {
  if (empty || (bot !== null && bot >= botCount)) return;
  const id = `file-${sent.length}`;
  fileNames.set(id, name);
  sent.push({
    id,
    botId: bot === null ? null : `bot-${bot}`,
    groupId: null,
    runId: "run",
    name,
    description,
    mimeType: inferAttachmentMimeType(name) ?? "text/plain",
    size: Math.round(contentOf(name).length * 0.75),
    version: 1,
    versionCount: 1,
    createdAt: new Date(NOW - ago - (quiet ? 2 * DAY : 0)).toISOString(),
    ...more,
  });
}
send(
  0,
  "plan-for-the-week.md",
  12 * MINUTE,
  "Start with number two. The landlord wants an answer by tomorrow.",
  { version: 3, versionCount: 3 },
);
send(
  1,
  "spring-table-poster.png",
  38 * MINUTE,
  "The orange one, with the date made bigger like you asked.",
);
send(0, "revenue-forecast.csv", 74 * MINUTE, "26 weeks ahead. The second oven fits in from April.");
send(
  2,
  "Новости отрасли — главное за день.md",
  95 * MINUTE,
  "Подайте заявку на рынок до 10 января.",
);
send(0, "lease-comparison.pdf", 160 * MINUTE, "Staying is cheaper. Page one is enough.");
send(1, "menu-descriptions.md", 205 * MINUTE, "Twelve dishes, one line each.");
send(3, "supplier-prices.csv", 260 * MINUTE, "Butter went down again.");
send(4, "three-glazes.png", 310 * MINUTE, "Same clay, three glazes.");
send(0, "morning-brief.md", 590 * MINUTE, "Good morning. One decision for you at the end.");
send(5, "answered-questions-2026-12-15.csv", 1.1 * DAY);
send(6, "overnight-log-2026-12-15.md", 1.2 * DAY);
send(7, "delivery-zones-december-2026.png", 1.3 * DAY);
send(
  8,
  "spring-menu-descriptions-french-german-ukrainian-final-reviewed-2026-12-14.csv",
  2.2 * DAY,
  "Three languages side by side.",
);
send(9, "corrections-2026-12-15.md", 2.3 * DAY);
send(10, "weekly_totals.py", 2.4 * DAY);
send(11, "week-ahead-2026-12-15.md", 2.5 * DAY);
send(12, "reading-list-december-2026.pdf", 2.6 * DAY);
send(13, "mailing-december-2026.csv", 2.7 * DAY);
send(0, "supplier-terms.txt", 3 * DAY, null, { runId: null });
for (let at = 0; at < 34; at += 1)
  for (const bot of [0, 1, 2, 3].slice(0, at < 20 ? 4 : 1))
    send(bot, `daily-summary-${String(at + 1).padStart(2, "0")}.md`, (4 + at * 1.9) * DAY);
for (let at = 0; at < 3; at += 1)
  send(null, `shared-notes-${at + 1}.md`, (5 + at) * DAY, null, { groupId: "group-1" });
send(null, "old-price-list.csv", 60 * DAY);
sent.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

type Tree = { [name: string]: Tree | number };
const days = (prefix: string, count: number): Tree =>
  Object.fromEntries(
    Array.from({ length: count }, (_, at) => {
      const day = new Date(NOW - (at + 1) * DAY).toISOString().slice(0, 10);
      return [`${prefix}${day}.md`, 400 + at * 7];
    }),
  );
const CHIEF: Tree = {
  shared: { "staff-handbook-draft.md": 2100, "till-export.csv": 8200 },
  reports: {
    "2026": { daily: days("daily-", 132), monthly: days("month-", 11) },
    "2025": days("week-", 9),
    "how-reports-are-made.md": 740,
  },
  plans: {
    "week-50.md": 900,
    "spring-menu-plan-with-supplier-lead-times-and-tasting-dates-v4-approved.md": 1800,
    "second-oven.csv": 640,
  },
  ".cache": 10,
  "test.md": 68,
  "notes.md": 492,
  "settings.json": 164,
  "launch-video.mov": 1_400_000_000,
};
const OTHER: Tree = { shared: {}, work: days("work-", 14), "notes.md": 492, "run.sh": 120 };
function listFolder(bot: string, path: string) {
  let folder: Tree = bot === "bot-0" ? CHIEF : OTHER;
  for (const step of path ? path.split("/") : []) folder = folder[step] as Tree;
  return Object.entries(folder).map(([name, value]) => ({
    path: path ? `${path}/${name}` : name,
    kind: typeof value === "number" ? "file" : "dir",
    size: typeof value === "number" ? value : 0,
  }));
}

function inFolder(file: ListedArtifact, folder: { botId: string | null; groupId: string | null }) {
  return file.groupId === folder.groupId && file.botId === folder.botId;
}
function folderSummaries(since: string): ArtifactFolderSummary[] {
  const places = [
    ...bots.map((bot) => ({ botId: bot.id, groupId: null, name: bot.name, color: bot.color })),
    { botId: null, groupId: "group-1", name: "Spring menu crew", color: null },
    { botId: null, groupId: null, name: null, color: null },
  ];
  return places.flatMap((place) => {
    const files = sent.filter((file) => inFolder(file, place));
    const made = files.filter((file) => file.runId);
    const [newest] = files;
    if (!newest) return [];
    return {
      ...place,
      fileCount: files.length,
      latestName: newest.name,
      latestAt: newest.createdAt,
      made: {
        count: made.length,
        sinceCount: made.filter((file) => file.createdAt >= since).length,
        newest: made.slice(0, 3),
      },
    };
  });
}

type Input = {
  since: string;
  botId: string;
  path: string;
  familyId: string;
  artifactId: string;
  madeByBots?: boolean;
  cursor?: string;
  limit: number;
  folder?: { botId: string | null; groupId: string | null };
};
const answers: Record<string, (input: Input) => unknown> = {
  "artifacts/folders": ({ since }) => folderSummaries(since),
  "artifacts/listSpace": ({ folder, madeByBots, cursor = "0", limit }) => {
    const files = sent.filter(
      (file) => (!folder || inFolder(file, folder)) && (!madeByBots || file.runId),
    );
    const end = Number(cursor) + limit;
    return {
      items: files.slice(Number(cursor), end),
      nextCursor: end < files.length ? String(end) : null,
    };
  },
  "artifacts/listVersions": ({ familyId }) => {
    const file = sent.find(({ id }) => id === familyId);
    if (!file) return [];
    return Array.from({ length: file.versionCount }, (_, at) => ({
      ...file,
      id: at === file.versionCount - 1 ? familyId : `${familyId}~${at}`,
      version: file.versionCount - at,
      createdAt: new Date(Date.parse(file.createdAt) - at * DAY).toISOString(),
    }));
  },
  "artifacts/getById": ({ artifactId }) => {
    const [family = ""] = artifactId.split("~");
    const file = sent.find(({ id }) => id === family);
    return { ...file, id: artifactId, contentBase64: contentOf(fileNames.get(family) ?? "") };
  },
  "artifacts/remove": ({ artifactId }) => {
    sent.splice(
      sent.findIndex(({ id }) => id === artifactId),
      1,
    );
    return { ok: true };
  },
  "computer/files": ({ botId, path }) => listFolder(botId, path),
  "computer/downloadFile": ({ path }) => ({
    contentBase64: contentOf(path.slice(path.lastIndexOf("/") + 1)),
  }),
  "computer/status": ({ botId }) => ({
    botId,
    state: ROSTER[Number(botId.slice(4))]?.[3] ? "running" : "suspended",
  }),
  bootstrap: () => ({ bots, groups: [], me: { labs: [] } }),
};
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = new Request(input, init);
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith("/rpc/")) return realFetch(input, init);
  const answer = answers[pathname.slice("/rpc/".length)];
  if (!answer)
    return Response.json({ json: { message: "Not available in the fixture" } }, { status: 503 });
  const body = request.method === "POST" ? await request.text() : "";
  return Response.json({ json: answer(body ? JSON.parse(body).json : {}) });
};

await bootstrapI18n("en");
applyResolvedAppearance(params.get("theme") === "light" ? "light" : "dark");
createRoot(document.getElementById("root")!).render(
  <I18nProvider i18n={i18n}>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[params.get("at") ?? "/app/artifacts"]}>
          <div className="h-dvh">
            <Routes>
              <Route element={<AppRailLayout apps={[]} />}>
                <Route path="/app/artifacts/:artifactId?" element={<DrivePage />} />
              </Route>
              <Route path="*" element={null} />
            </Routes>
          </div>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </I18nProvider>,
);
