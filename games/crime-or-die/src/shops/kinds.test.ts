/**
 * Every kind of shop in its order, and every shop of three whole cities, as they were on the day somebody stored them.
 *
 * Which shop stands where is a roll over all kinds in their order. So one kind more, two that swap, or a weight that changes, and
 * other shops stand in every city. Shops are worked out from a finished city and are never stored in it: the code of a city and a
 * level file stay the same when all shops change. Only this test sees it.
 *
 * Red here means: every city that people know gets other shops. When that is what you want, store them again as
 * `map/testpins.ts` says.
 */
import { createHash } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults, type Settings } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { SHOP_KINDS } from "./kinds";
import type { Unit } from "./unit";
import { unitsOf } from "./units";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./kinds.json", import.meta.url));
const codeOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12);

/** What is in a kind, with the names of its fields in their order. JSON would leave some things out without a word. */
function written(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(written).join()}]`;
  if (v && typeof v === "object") {
    return `{${Object.entries(v).map(([name, one]) => `${name}:${written(one)}`)}}`;
  }
  if (typeof v === "string" || typeof v === "boolean") return JSON.stringify(v);
  if (typeof v === "number" && Number.isFinite(v)) return Object.is(v, -0) ? "-0" : `${v}`;
  throw new Error(`A kind of shop with ${String(v)} in it`);
}

/** Of every kind the things in it that a kind before it has too: the same thing, and not one that looks the same. */
function sharedIn(kinds: readonly { id: string }[]): Map<string, string[]> {
  const first = new Map<object, string>();
  const look = (v: unknown, at: string, found: string[]) => {
    if (!v || typeof v !== "object") return;
    const before = first.get(v);
    if (before) found.push(`${at} is ${before}`);
    else first.set(v, at);
    for (const [name, one] of Object.entries(v)) look(one, `${at}.${name}`, found);
  };
  return new Map(
    kinds.map((kind) => {
      const found: string[] = [];
      look(kind, kind.id, found);
      return [kind.id, found];
    }),
  );
}

describe("the kinds of shops", () => {
  test("are the same in the same order, with all that is in them", () => {
    holds(
      "kinds",
      SHOP_KINDS.map((kind) => `${kind.id} ${codeOf(written(kind))}`),
    );
  });

  test("share the same colours, lights and lists with each other", () => {
    const shared = [...sharedIn(SHOP_KINDS)].filter(([, found]) => found.length > 0);
    holds(
      "shared",
      shared.map(([id, found]) => `${id} ${found.length} ${codeOf(found.join())}`),
    );
  });

  test("a copy that looks the same is not the same thing", () => {
    const colours = [[1, 2, 3]];
    const [a, b] = [
      { id: "a", colours },
      { id: "b", colours: [[1, 2, 3]] },
    ];
    expect(written(a.colours)).toBe(written(b.colours));
    expect(sharedIn([a, b]).get("b")).toEqual([]);
    expect(sharedIn([a, { ...b, colours }]).get("b")).toEqual([
      "b.colours is a.colours",
      "b.colours.0 is a.colours.0",
    ]);
  });
});

/** All that is decided about one shop: what it is, where, how big, with which dice, and what it is called. */
const lineOf = ({ key, kind, title, x, y, ux, uy, wide, deep, seed, face, corner, mall }: Unit) =>
  JSON.stringify([
    ...[key, kind.id, x, y, ux, uy, wide, deep, seed, face, corner ?? null, mall?.level ?? null],
    ...[title.name, title.slogan, title.sign],
  ]);

const CITIES: Record<string, Settings> = {
  "the first city": {},
  "two islands": { seed: "7", "island-count": 2 },
  "five islands": { seed: "4242", "island-count": 5 },
};

describe("the shops of a whole city", () => {
  test.each(Object.entries(CITIES))("%s", (name, own) => {
    const city = makeCity({ ...defaults(), ...own });
    const islands = city.islands.map((): string[] => []);
    for (const house of finderOf(city).everyHouse()) {
      for (const unit of unitsOf(city, house)) islands[house.island]?.push(lineOf(unit));
    }
    holds(
      name,
      islands.map((shops, i) => `island ${i}: ${shops.length} shops ${codeOf(shops.join("\n"))}`),
    );
  });
});
