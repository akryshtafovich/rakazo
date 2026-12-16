import type { ClayRamp } from "@rakazo/ui-tokens/clay";
import { clay } from "@rakazo/ui-tokens/clay";
import type { AvatarEyes } from "./avatar-shape.js";
import { hexToOklch, oklchToHex, shippedRandom } from "./bot-avatar-colors.js";
import { CLAY_STAGE_SIZE } from "./clay.js";

/** What a bot of the shared shapes is made of. Shapes, colors, states and hands stay the same. */
export type ClayMaterial = "clay" | "fuzz" | "gummy";

export function clayMaterial(avatarSet: string | null | undefined): ClayMaterial {
  return avatarSet === "fuzz" || avatarSet === "gummy" ? avatarSet : "clay";
}

/** The shadow of a bot's color: deep fur, and the eyes inside a gummy. */
export function clayShade(ramp: ClayRamp, by = 0.24): string {
  const [lightness, chroma, hue] = hexToOklch(ramp.deep);
  return oklchToHex(Math.max(0.12, lightness - by), chroma * 0.8, hue);
}

function mixed(from: string, to: string, amount: number): string {
  const channel = (hex: string, at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) =>
      Math.round(channel(from, at) * (1 - amount) + channel(to, at) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export interface ClayEyes extends AvatarEyes {
  readonly fill: string;
  /** The wet spot on each eye, from its centre. */
  readonly glint: { readonly dx: number; readonly dy: number; readonly r: number };
}

/** Open eyes of the materials that do not wear the plain clay bars. */
export function clayEyes(
  material: Exclude<ClayMaterial, "clay">,
  ramp: ClayRamp,
  size: number,
): ClayEyes {
  // Small eyes are drawn heavier, so a face still reads in a list.
  const extra = size >= CLAY_STAGE_SIZE ? 0 : 8;
  return material === "fuzz"
    ? {
        width: 32 + extra,
        height: 42 + extra,
        leftCx: 84,
        rightCx: 144,
        cy: 105,
        fill: clay.eye,
        glint: { dx: -5, dy: -9, r: 5.5 },
      }
    : {
        width: 20 + extra,
        height: 52 + extra / 2,
        leftCx: 90,
        rightCx: 138,
        cy: 104,
        fill: clayShade(ramp, 0.4),
        glint: { dx: -3, dy: -14, r: 4.5 },
      };
}

type Point = readonly [x: number, y: number];

/** The shipped shapes use only these commands; curves are walked in short steps. */
function walk(path: string): Point[] {
  const points: Point[] = [];
  let at: Point = [0, 0];
  const curve = (controls: Point[]) => {
    const from = at;
    const all = [from, ...controls];
    for (let step = 1; step <= 12; step++) {
      let level: Point[] = all;
      const t = step / 12;
      while (level.length > 1)
        level = level.slice(1).map(([x, y], i) => {
          const [px, py] = level[i]!;
          return [px + (x - px) * t, py + (y - py) * t] as const;
        });
      points.push(level[0]!);
    }
    at = controls.at(-1)!;
  };
  for (const [, command = "", rest = ""] of path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const numbers = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const size = { M: 2, L: 2, Q: 4, C: 6, Z: 0 }[command.toUpperCase()] ?? 0;
    const relative = command !== command.toUpperCase();
    for (let i = 0; size > 0 && i + size <= numbers.length; i += size) {
      const origin = at;
      const group: Point[] = [];
      for (let j = i; j < i + size; j += 2)
        group.push([
          numbers[j]! + (relative ? origin[0] : 0),
          numbers[j + 1]! + (relative ? origin[1] : 0),
        ]);
      if (command.toUpperCase() === "M" && i === 0) {
        at = group[0]!;
        points.push(at);
      } else curve(group);
    }
  }
  return points;
}

/** The outline as points an equal step apart, so fur is as thick on a curve as on a side. */
function evenly(points: readonly Point[], count: number): Point[] {
  const closed = [...points, points[0]!];
  const lengths = closed
    .slice(1)
    .map(([x, y], i) => Math.hypot(x - closed[i]![0], y - closed[i]![1]));
  const step = lengths.reduce((sum, length) => sum + length, 0) / count;
  const out: Point[] = [];
  let covered = 0;
  lengths.forEach((length, i) => {
    const [x, y] = closed[i]!;
    const [nextX, nextY] = closed[i + 1]!;
    while (out.length < count && out.length * step <= covered + length && length > 0) {
      const t = (out.length * step - covered) / length;
      out.push([x + (nextX - x) * t, y + (nextY - y) * t]);
    }
    covered += length;
  });
  return out;
}

interface Coat {
  layers: number;
  hairs: number;
  /** Shortest hair, and how much longer some are. */
  length: readonly [number, number];
  width: number;
  tones: number;
}

const COATS = {
  fine: { layers: 13, hairs: 160, length: [18, 14], width: 5.5, tones: 7 },
  coarse: { layers: 5, hairs: 44, length: [26, 6], width: 13, tones: 4 },
  hand: { layers: 4, hairs: 44, length: [34, 20], width: 12, tones: 5 },
} as const satisfies Record<string, Coat>;

type ClayCoat = keyof typeof COATS;

/** Fur reaches past the outline, so its roots start inside and the whole bot keeps its box. */
const ROOTS = 0.86;
const coats = new Map<string, readonly { tone: number; d: string }[]>();
const px = (value: number) => Math.round(value * 10) / 10;

/** Hairs of one body, outer ones first. The same for every bot of a shape, so drawn once. */
function hairs(body: string, kind: ClayCoat): readonly { tone: number; d: string }[] {
  const key = `${kind}:${body}`;
  const known = coats.get(key);
  if (known) return known;
  const { layers, hairs: most, length, tones }: Coat = COATS[kind];
  const random = shippedRandom(body.length);
  const outline = evenly(walk(body), most);
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = (Math.max(...ys) - Math.min(...ys)) / 2;
  const coat: { tone: number; d: string }[] = [];
  for (let layer = 0; layer < layers; layer++) {
    const scale = ROOTS * (1 - (layer * 0.97) / layers);
    const count = Math.max(8, Math.round((most * scale) / ROOTS));
    const byTone = new Map<number, string[]>();
    for (let i = 0; i < count; i++) {
      const [x, y] = outline[Math.floor(((i + random() * 0.9) / count) * outline.length)]!;
      const dx = x - cx;
      const dy = y - cy;
      const rootX = cx + dx * scale + (random() - 0.5) * 8;
      const rootY = cy + dy * scale + (random() - 0.5) * 8;
      const angle = Math.atan2(dy, dx) + (random() - 0.5) * 0.9 + 0.22;
      const reach = (length[0] + random() * length[1]) * (0.65 + 0.45 * scale);
      // One lamp, top left, as on clay.
      const lit = (((-dx * 0.5 - dy * 0.86) / half) * scale + 1) / 2 + (random() - 0.5) * 0.28;
      const tone = Math.min(tones - 1, Math.max(0, Math.round(lit * (tones - 1))));
      const strokes = byTone.get(tone) ?? [];
      byTone.set(tone, strokes);
      strokes.push(
        `M${px(rootX)} ${px(rootY)}q${px(Math.cos(angle) * reach * 0.6 - 3)} ${px(Math.sin(angle) * reach * 0.6)} ${px(Math.cos(angle + 0.25) * reach)} ${px(Math.sin(angle + 0.25) * reach + 3)}`,
      );
    }
    for (const [tone, strokes] of [...byTone].sort(([a], [b]) => a - b))
      coat.push({ tone, d: strokes.join("") });
  }
  coats.set(key, coat);
  return coat;
}

/** Fur over a body, as strokes to draw in order with round caps. */
export function clayFur(
  body: string,
  ramp: ClayRamp,
  kind: ClayCoat,
): { width: number; strokes: readonly { d: string; color: string }[] } {
  const { tones, width } = COATS[kind];
  const shade = clayShade(ramp);
  const colors = Array.from({ length: tones }, (_, tone) => {
    const t = tone / (tones - 1);
    if (t < 0.35) return mixed(shade, ramp.deep, 0.35 + (t / 0.35) * 0.65);
    if (t < 0.7) return mixed(ramp.deep, ramp.main, (t - 0.35) / 0.35);
    return mixed(ramp.main, ramp.light, (t - 0.7) / 0.3);
  });
  return {
    width,
    strokes: hairs(body, kind).map(({ tone, d }) => ({ d, color: colors[tone]! })),
  };
}

/** A hand of any material, in the avatar's own view box. */
export const CLAY_HAND_BODY =
  "M114 60C160 60 200 84 200 116C200 148 160 170 114 170C68 170 28 148 28 116C28 84 68 60 114 60Z";

/** What light does inside and on top of a gummy. */
export const GUMMY_SHINE = {
  color: clay.paperRaised,
  handArc: "M62 92q26 -22 62 -20",
  arc: "M50 94C56 68 70 51 92 42",
  dot: { cx: 112, cy: 37, r: 6.5 },
  bubbles: [
    { cx: 170, cy: 166, r: 9 },
    { cx: 150, cy: 186, r: 5 },
    { cx: 62, cy: 174, r: 6 },
    { cx: 180, cy: 136, r: 4 },
  ],
} as const;

/** A gummy glows where the light leaves it, low on the far side. */
export function gummyStops(ramp: ClayRamp) {
  return [
    { offset: 0, color: mixed(ramp.light, "#ffffff", 0.45), opacity: 0.95 },
    { offset: 0.35, color: mixed(ramp.light, ramp.main, 0.55), opacity: 0.92 },
    { offset: 1, color: ramp.main, opacity: 0.94 },
  ] as const;
}
