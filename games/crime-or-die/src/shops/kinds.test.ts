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
import { floorsOf, mallOf, mallRoom } from "./mall";
import type { Unit } from "./unit";
import { unitsOf } from "./units";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./kinds.json", import.meta.url));
const codeOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 12);

/**
 * What is in a kind, with the names of its fields in their order. Only what can be written out in full: of a `Map` or a class nothing
 * would show here, and in JSON some more things are left out without a word.
 */
function written(v: unknown, at: string): string {
  if (Array.isArray(v)) return `[${v.map((one) => written(one, at)).join()}]`;
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    return `{${Object.entries(v).map(([name, one]) => `${name}:${written(one, `${at}.${name}`)}`)}}`;
  }
  if (typeof v === "string" || typeof v === "boolean") return JSON.stringify(v);
  if (typeof v === "number" && Number.isFinite(v)) return Object.is(v, -0) ? "-0" : `${v}`;
  throw new Error(`${at} is ${Object.prototype.toString.call(v)}: say here how to write that`);
}

/** Of every kind the things in it that a kind before it has too: the same thing, and not one that looks the same. */
function sharedIn(kinds: readonly { id: string }[]) {
  const first = new Map<object, string>();
  const look = (v: unknown, at: string, found: string[]) => {
    if (!v || typeof v !== "object") return;
    const before = first.get(v);
    if (before) found.push(`${at} is ${before}`);
    else first.set(v, at);
    for (const [name, one] of Object.entries(v)) look(one, `${at}.${name}`, found);
  };
  return kinds.map((kind) => {
    const found: string[] = [];
    look(kind, kind.id, found);
    return { id: kind.id, found };
  });
}

describe("the kinds of shops", () => {
  test("are the same in the same order, with all that is in them", () => {
    holds(
      "kinds",
      SHOP_KINDS.map((kind) => `${kind.id} ${codeOf(written(kind, kind.id))}`),
    );
  });

  test("share the same colours, lights and lists with each other", () => {
    const shared = sharedIn(SHOP_KINDS).filter(({ found }) => found.length > 0);
    holds(
      "shared",
      shared.map(({ id, found }) => `${id} ${found.length} ${codeOf(found.join())}`),
    );
  });

  test("something in a kind that cannot be written out does not pass for nothing", () => {
    for (const odd of [new Map([[1, 2]]), new Set([1]), new Date(0), () => 1, undefined, null, NaN])
      expect(() => written({ goods: [odd] }, "guns")).toThrow(/^guns\.goods is /);
  });

  test("a copy that looks the same is not the same thing", () => {
    const colours = [[1, 2, 3]];
    const [a, b] = [
      { id: "a", colours },
      { id: "b", colours: [[1, 2, 3]] },
    ];
    expect(written(a.colours, "a")).toBe(written(b.colours, "b"));
    expect(sharedIn([a, b])[1]?.found).toEqual([]);
    expect(sharedIn([a, { ...b, colours }])[1]?.found).toEqual([
      "b.colours is a.colours",
      "b.colours.0 is a.colours.0",
    ]);
  });
});

/** All that is decided about one shop: what it is, where, how big, with which dice, and what it is called. */
const lineOf = ({ key, kind, title, x, y, ux, uy, wide, deep, seed, face, corner }: Unit) =>
  JSON.stringify([
    ...[key, kind.id, x, y, ux, uy, wide, deep, seed, face, corner ?? null],
    ...[title.name, title.slogan, title.sign],
  ]);
const codeOfAll = (shops: readonly Unit[]) =>
  `${shops.length} shops ${codeOf(shops.map(lineOf).join("\n"))}`;

const CITIES: Record<string, Settings> = {
  "the first city": {},
  "two islands": { seed: "7", "island-count": 2 },
  "five islands": { seed: "4242", "island-count": 5 },
};

describe("the shops of a whole city", () => {
  test.each(Object.entries(CITIES))("%s", (name, own) => {
    const city = makeCity({ ...defaults(), ...own });
    const islands = city.islands.map(() => ({ street: [] as Unit[], malls: [] as Unit[] }));
    for (const house of finderOf(city).everyHouse()) {
      const own = islands[house.island];
      own?.street.push(...unitsOf(city, house));
      // A mall rolls for its shops itself, with dice of its own.
      const mall = mallOf(city, house);
      for (const floor of mall ? floorsOf(mall) : []) {
        own?.malls.push(...(mallRoom(floor).halls?.stalls ?? []).map(({ unit }) => unit));
      }
    }
    holds(
      name,
      islands.map(({ street, malls }, i) => {
        return `island ${i}: ${codeOfAll(street)}, in malls ${codeOfAll(malls)}`;
      }),
    );
  });
});
