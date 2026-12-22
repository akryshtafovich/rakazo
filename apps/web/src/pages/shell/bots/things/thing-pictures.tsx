import type { AbilityLevel } from "@rakazo/contracts";
import { ClayAvatar } from "@rakazo/ui-web";
import type { ReactNode } from "react";

/** Small drawings of a bot's things as they are now. The row says the same in words. */
function Picture({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 48 40" aria-hidden="true" className="clay-thing h-10 w-12" fill="none">
      {children}
    </svg>
  );
}

/** Lit while on, eyes closed while not; one behind it when other bots share it. */
export function ComputerPicture({ on, shared }: { on: boolean; shared: boolean }) {
  const x = shared ? 4 : 7;
  return (
    <Picture>
      {shared ? <rect x="13" y="3" width="33" height="23" rx="4" fill="var(--thing-back)" /> : null}
      <rect x={x} y="8" width="35" height="24" rx="4" fill="var(--thing)" />
      <rect
        x={x + 3}
        y="11"
        width="29"
        height="18"
        rx="2"
        fill={on ? "var(--paper)" : "var(--thing-screen)"}
      />
      {on ? (
        <path
          d={`M${x + 7} 16h12M${x + 7} 20h20M${x + 7} 24h16`}
          stroke="var(--paper-line)"
          strokeWidth="2"
        />
      ) : (
        <path
          d={`M${x + 12} 19.5q2.3 2 4.6 0M${x + 19} 19.5q2.3 2 4.6 0`}
          stroke="var(--paper-line)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
      <path d={`M${x + 12} 36h11`} stroke="var(--thing)" strokeWidth="3" strokeLinecap="round" />
    </Picture>
  );
}

/** A list with as many lines as there is work, up to three. */
export function WorkPicture({ count }: { count: number }) {
  return (
    <Picture>
      <rect x="8" y="5" width="32" height="31" rx="4" fill="var(--paper)" />
      <path d="M8 9a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v4H8z" fill="var(--clay-main)" />
      {[14, 10, 12].map((width, line) =>
        line < count ? (
          <path
            key={width}
            d={`M13 ${19 + line * 6}h4m3 0h${width}`}
            stroke="var(--paper-line)"
            strokeWidth="2.4"
          />
        ) : (
          <rect
            key={width}
            x="13.5"
            y={17.5 + line * 6}
            width="3"
            height="3"
            rx="1"
            stroke="var(--paper-fold)"
          />
        ),
      )}
    </Picture>
  );
}

/** A page filled as far as the instructions go; a pencil on an empty one. */
export function InstructionsPicture({ length }: { length: number }) {
  const lines = [9, 18, 14, 17, 11].slice(0, Math.ceil(length / 24));
  return (
    <Picture>
      <path d="M10 7a3 3 0 0 1 3-3h16l9 9v21a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" fill="var(--paper)" />
      <path d="M29 4l9 9h-6a3 3 0 0 1-3-3z" fill="var(--paper-fold)" />
      {lines.length ? (
        lines.map((width, line) => (
          <path
            key={width}
            d={`M15 ${14 + line * 4.6}h${width}`}
            stroke="var(--paper-line)"
            strokeWidth="2"
          />
        ))
      ) : (
        <path d="M15 31l1-4 8-8 3 3-8 8z" fill="var(--paper-line)" />
      )}
    </Picture>
  );
}

/** A dial turned to the thinking level, out of the levels the model offers. */
export function ModelPicture({ level, levels }: { level: number; levels: number }) {
  const at = (step: number) => ((-120 + (240 * step) / Math.max(1, levels - 1)) * Math.PI) / 180;
  const turn = levels ? at(level) : 0;
  return (
    <Picture>
      {Array.from({ length: levels }, (_, step) => (
        <circle
          key={step}
          cx={24 + 17 * Math.sin(at(step))}
          cy={21 - 17 * Math.cos(at(step))}
          r="1.8"
          fill={step <= level ? "var(--clay-main)" : "var(--thing-line)"}
        />
      ))}
      <circle cx="24" cy="21" r="12" fill="var(--thing)" />
      <path
        d={`M${24 + 4 * Math.sin(turn)} ${21 - 4 * Math.cos(turn)}L${24 + 9 * Math.sin(turn)} ${21 - 9 * Math.cos(turn)}`}
        stroke="var(--paper)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </Picture>
  );
}

/** One long message or two short ones, with sound coming off them when they are read aloud. */
export function RepliesPicture({ short, aloud }: { short: boolean; aloud: boolean }) {
  return (
    <Picture>
      <g transform={`translate(${aloud ? 4 : 9} 0)`}>
        {short ? (
          <>
            <rect y="6" width="22" height="12" rx="6" fill="var(--paper)" />
            <rect y="22" width="28" height="12" rx="6" fill="var(--paper)" />
            <path d="M6 12h10M6 28h15" stroke="var(--paper-line)" strokeWidth="2" />
          </>
        ) : (
          <>
            <path
              d="M0 11a5 5 0 0 1 5-5h20a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5H8l-6 5v-6a5 5 0 0 1-2-4z"
              fill="var(--paper)"
            />
            <path d="M7 13h16M7 18h16M7 23h10" stroke="var(--paper-line)" strokeWidth="2" />
          </>
        )}
      </g>
      {aloud ? (
        <path
          d="M38 14q4 5 0 10M42 10q7 9 0 18"
          stroke="var(--clay-main)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ) : null}
    </Picture>
  );
}

const DOTS = 8;

/** A mark for each action: full when allowed, a ring when it asks, a dash when off. */
export function AbilitiesPicture({ levels }: { levels: readonly AbilityLevel[] }) {
  const shown = levels.slice(0, DOTS);
  const top = shown.length > 4 ? 13 : 20;
  return (
    <Picture>
      {shown.map((level, index) => {
        const x = 8 + (index % 4) * 10.7;
        const y = top + Math.floor(index / 4) * 15;
        const key = `${x} ${y}`;
        return level === "allow" ? (
          <circle key={key} cx={x} cy={y} r="4.2" fill="var(--thing-lit)" />
        ) : level === "ask" ? (
          <circle key={key} cx={x} cy={y} r="3.4" stroke="var(--clay-main)" strokeWidth="2.2" />
        ) : (
          <path
            key={key}
            d={`M${x - 3.4} ${y}h6.8`}
            stroke="var(--thing-line)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        );
      })}
    </Picture>
  );
}

/** A stack of up to three notes, or the place for the first. */
export function MemoryPicture({ notes }: { notes: number }) {
  if (!notes)
    return (
      <Picture>
        <rect
          x="10"
          y="9"
          width="28"
          height="24"
          rx="4"
          stroke="var(--thing-line)"
          strokeWidth="1.6"
          strokeDasharray="3 3"
        />
      </Picture>
    );
  const behind = Math.min(3, notes) - 1;
  return (
    <Picture>
      {[2, 1].map((step) =>
        step <= behind ? (
          <rect
            key={step}
            x={11 + step * 3}
            y={10 - step * 3}
            width="27"
            height="24"
            rx="3.5"
            fill="var(--paper-fold)"
            stroke="var(--popover)"
          />
        ) : null,
      )}
      <rect
        x="11"
        y="10"
        width="27"
        height="24"
        rx="3.5"
        fill="var(--paper)"
        stroke="var(--popover)"
      />
      <path d="M16 17h16M16 22h16M16 27h9" stroke="var(--paper-line)" strokeWidth="2" />
    </Picture>
  );
}

/** Three people for everyone, two for the ones picked. */
export function PeoplePicture({ everyone }: { everyone: boolean }) {
  const places = everyone ? [13, 24, 35] : [18.5, 29.5];
  return (
    <Picture>
      {places.map((x, index) => (
        <g key={x} stroke="var(--popover)" strokeWidth="2">
          <path
            d={`M${x - 9} 35q0-12 9-12t9 12z`}
            fill={index % 2 ? "var(--thing)" : "var(--thing-lit)"}
          />
          <circle cx={x} cy="15" r="6.6" fill={index % 2 ? "var(--thing)" : "var(--paper)"} />
        </g>
      ))}
    </Picture>
  );
}

/** Two other bots, awake while this one may reach them. */
export function OtherBotsPicture({ reachable }: { reachable: boolean }) {
  const state = reachable ? "idle" : "asleep";
  return (
    <span
      aria-hidden="true"
      className={`flex items-center [&>*+*]:-ms-1.5 [&>*+*]:-mt-1 ${reachable ? "" : "opacity-50"}`}
    >
      <ClayAvatar identity="first" color="mint" size={27} state={state} />
      <ClayAvatar identity="second" color="blue" size={27} state={state} />
    </span>
  );
}
