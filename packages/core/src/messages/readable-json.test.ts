import { describe, expect, it } from "vitest";
import { readableJsonText } from "./readable-json.js";

describe("readableJsonText", () => {
  it("reads a JSON result as lines and leaves other text alone", () => {
    expect(readableJsonText('{"tickets":[]}')).toBe("Tickets: none");
    expect(
      readableJsonText(
        '{"openTickets":[{"title":"Fix login","done":false}],"nextCursor":null,"tags":["a","b"]}',
      ),
    ).toBe("Open tickets:\n  - Title: Fix login; Done: no\nNext cursor: none\nTags: a, b");
    expect(readableJsonText("[1, 2]")).toBe("1, 2");
    expect(readableJsonText("No tickets {today}")).toBe("No tickets {today}");
    expect(readableJsonText("{not json")).toBe("{not json");
  });
});
