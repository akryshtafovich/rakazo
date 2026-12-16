import { BOT_COLOR_LIST } from "@rakazo/contracts";
import type { ClayState } from "@rakazo/ui-web";
import { BotAvatar, Button, ClayAvatar, ClayHeld, ClayPocket } from "@rakazo/ui-web";
import { createRoot } from "react-dom/client";
import "../../src/styles.css";

const STATES: ClayState[] = [
  "idle",
  "thinking",
  "reading",
  "writing",
  "computer",
  "working",
  "waiting",
  "error",
  "asleep",
  "done",
];
document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get("theme") ?? "dark";

/** Every clay piece on one page: open with `?theme=light` for the other theme. */
function Clay() {
  return (
    <main className="mx-auto grid max-w-5xl gap-10 bg-background p-10 text-foreground">
      <div className="@container">
        <h1 className="text-stage">Nine things made for you today</h1>
      </div>
      <section className="flex flex-wrap gap-5">
        {STATES.map((state, index) => (
          <figure key={state} className="grid justify-items-center gap-2">
            <ClayAvatar identity={`bot-${index}`} size={84} state={state} />
            <ClayAvatar identity={`bot-${index}`} size={38} state={state} />
            <figcaption className="text-label text-muted-foreground">{state}</figcaption>
          </figure>
        ))}
      </section>
      <section className="flex flex-wrap gap-3">
        {BOT_COLOR_LIST.map((color, index) => (
          <BotAvatar key={color.id} color={`${color.hex}::shape_${index % 8}`} size={64} />
        ))}
      </section>
      <section className="grid grid-cols-2 gap-4">
        <ClayPocket
          identity="chief"
          color="#1CC3B0::shape_0"
          name="Chief"
          line="Start with number two. The landlord wants an answer by tomorrow."
          fresh
          sheets={
            <>
              <div className="clay-sheet p-3 text-body-sm">plan-for-the-week.md</div>
              <div className="clay-sheet p-3 text-body-sm">revenue.csv</div>
            </>
          }
        />
        <ClayPocket identity="night" name="Night Shift" line="Asleep" state="asleep" size="md" />
        <ClayPocket identity="sm" color="#FF781C" name="Ledger" line="Two files" size="sm" fresh />
      </section>
      <section className="grid max-w-lg gap-6">
        <ClayHeld identity="chief" color="#1CC3B0::shape_0" state="waiting">
          <div data-theme="light" className="clay-paper grid gap-3 rounded-2xl p-5">
            <h2 className="text-heading3 font-semibold">Send this?</h2>
            <p>We would like to stay, and the new rent works for us.</p>
            <div className="flex gap-2">
              <Button>Send</Button>
              <Button variant="outline">Edit</Button>
              <Button variant="ghost">Do not send</Button>
            </div>
          </div>
        </ClayHeld>
      </section>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Clay />);
