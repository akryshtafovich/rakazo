import { expect, it } from "vitest";
import { isNumberColumn, parseCsv } from "./csv";

it("reads quoted commas, quotes and line breaks as part of one value", () => {
  expect(parseCsv('name,note\r\n"Rye, dark","say ""hi""\nthen go"\n\nPlain,\n')).toEqual([
    ["name", "note"],
    ["Rye, dark", 'say "hi"\nthen go'],
    ["Plain", ""],
  ]);
});

it("treats a column as numbers only when every filled value is one", () => {
  const rows = [
    ["a", "1.5"],
    ["2", ""],
    ["3", "-4"],
  ];
  expect(isNumberColumn(rows, 0)).toBe(false);
  expect(isNumberColumn(rows, 1)).toBe(true);
});
