import { clayRamps } from "@rakazo/ui-tokens/clay";
import { describe, expect, it } from "vitest";
import { SHIPPED_BOT_AVATAR_SHAPES } from "./bot-avatar-shapes.js";
import { CLAY_HAND_BODY, clayFur } from "./clay-materials.js";

describe("clayFur", () => {
  it.each([...Object.entries(SHIPPED_BOT_AVATAR_SHAPES), ["hand", CLAY_HAND_BODY]] as const)(
    "covers the %s and keeps every hair inside the avatar's box",
    (_, body) => {
      for (const coat of ["fine", "coarse"] as const) {
        const fur = clayFur(body, clayRamps.gold, coat);
        const hairs = fur.strokes.flatMap(({ d }) =>
          [...d.matchAll(/M(\S+) (\S+)q\S+ \S+ ([^ M]+) ([^ M]+)/g)].map((hair) => {
            const [x, y, dx, dy] = hair.slice(1).map(Number) as [number, number, number, number];
            return { x: x + dx, y: y + dy };
          }),
        );
        expect(hairs.length).toBeGreaterThan(60);
        for (const { x, y } of hairs) {
          expect(x).toBeGreaterThan(-26);
          expect(x).toBeLessThan(255);
          expect(y).toBeGreaterThan(-26);
          expect(y).toBeLessThan(255);
        }
      }
    },
  );
});
