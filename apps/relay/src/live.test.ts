import { describe, expect, it } from "vitest";
import { decideDrain } from "./live";

const NOW = Date.parse("2026-12-03T21:00:00Z");
const file = (live: unknown, draining?: unknown) =>
  JSON.stringify({ live, ...(draining !== undefined && { draining }) });

describe("decideDrain", () => {
  it("is live when the file names this version", () => {
    expect(decideDrain(file("0.2.4"), "0.2.4", NOW)).toEqual({ kind: "live" });
    // Listed as draining too: live wins.
    expect(decideDrain(file("0.2.4", { "0.2.4": "2026-12-03T21:40:00Z" }), "0.2.4", NOW)).toEqual({
      kind: "live",
    });
  });

  it("drains until the listed time", () => {
    const text = file("0.2.5", {
      "0.2.4": "2026-12-03T21:40:00Z",
      "0.2.3": "2026-12-03T21:05:00Z",
    });
    expect(decideDrain(text, "0.2.4", NOW)).toEqual({
      kind: "drain",
      at: Date.parse("2026-12-03T21:40:00Z"),
    });
    expect(decideDrain(text, "0.2.3", NOW)).toEqual({
      kind: "drain",
      at: Date.parse("2026-12-03T21:05:00Z"),
    });
  });

  it("serves normally when this version is not mentioned (a new relay before the pointer moves)", () => {
    expect(decideDrain(file("0.2.4"), "0.2.5", NOW)).toEqual({ kind: "live" });
    expect(decideDrain(file("0.2.4", {}), "0.2.5", NOW)).toEqual({ kind: "live" });
    expect(decideDrain(file("0.2.4", { "0.2.3": "2026-12-03T21:05:00Z" }), "0.2.5", NOW)).toEqual({
      kind: "live",
    });
  });

  it("keeps a deadline that has passed (the caller closes everything)", () => {
    const at = Date.parse("2026-12-03T20:00:00Z");
    expect(decideDrain(file("0.2.5", { "0.2.4": "2026-12-03T20:00:00Z" }), "0.2.4", NOW)).toEqual({
      kind: "drain",
      at,
    });
  });

  it("does not mistake prototype keys for versions", () => {
    expect(decideDrain(file("0.2.5", {}), "constructor", NOW)).toEqual({ kind: "live" });
    expect(
      decideDrain(file("0.2.5", { constructor: "2026-12-03T21:05:00Z" }), "constructor", NOW).kind,
    ).toBe("drain");
    expect(decideDrain(file("0.2.5", {}), "__proto__", NOW)).toEqual({ kind: "live" });
  });

  it("reports unusable files and decides nothing", () => {
    for (const text of [
      "",
      "{",
      "null",
      "[]",
      "{}",
      file(5),
      file(""),
      file("0.2.5", []),
      file("0.2.5", null),
      file("0.2.5", { "0.2.4": "yesterday" }),
      file("0.2.5", { "0.2.4": 12 }),
    ]) {
      expect(decideDrain(text, "0.2.4", NOW).kind, text).toBe("invalid");
    }
  });
});
