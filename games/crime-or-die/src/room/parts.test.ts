/**
 * The lists of the message: what the compiler says about them, and their orders with the names written out. That the bytes are the same,
 * and in the same order: `packets.test.ts`. What the owner's device tells of each: `gathers.test.ts`.
 */
import { expect, test } from "vitest";
import type { TellPart, WirePart } from "./part";
import { GATHERING, HEARING, PARTS, type Wrong } from "./parts";
import { openSea } from "./testsea";
import type { Near } from "./wire";
import { NearReader, type Packs } from "./wire/near";

test("a list of the message does not compile when something that a page has to know is in no part of it", () => {
  type Others = Packs<Exclude<keyof Near, "race">>;
  // @ts-expect-error: the race is missing. When this line is an error, nobody hears any more what they forgot.
  const forgot: Record<Wrong<readonly [Others]>, never> = {};
  const packed: Record<Wrong<readonly [Others, Packs<"race">]>, never> = {};
  const moved: Record<Wrong<readonly [WirePart<"race">, Others]>, never> = {};
  expect([forgot, packed, moved]).toEqual([{}, {}, {}]);
});

test("and not when it is in two of them", () => {
  type All = Packs<keyof Near>;
  // @ts-expect-error: the race is there twice.
  const twice: Record<Wrong<readonly [All, WirePart<"race">]>, never> = {};
  // @ts-expect-error: and here with one in between.
  const apart: Record<
    Wrong<readonly [Packs<"race">, Packs<Exclude<keyof Near, "race">>, Packs<"race">]>,
    never
  > = {};
  const once: Record<Wrong<readonly [All]>, never> = {};
  expect([twice, apart, once]).toEqual([{}, {}, {}]);
});

test("the same goes for a part without bytes of its own", () => {
  type Others = TellPart<Exclude<keyof Near, "rafts" | "oil">>;
  // @ts-expect-error: the oil is missing.
  const forgot: Record<Wrong<readonly [Others, TellPart<"rafts">]>, never> = {};
  // @ts-expect-error: the rafts are there twice.
  const twice: Record<
    Wrong<readonly [Others, TellPart<"rafts">, WirePart<"rafts" | "oil">]>,
    never
  > = {};
  const both: Record<Wrong<readonly [Others, TellPart<"rafts">, TellPart<"oil">]>, never> = {};
  // What it only reads on the page is no name of its own.
  const reads: Record<
    Wrong<readonly [Others, TellPart<"rafts", "ack">, TellPart<"oil">]>,
    never
  > = {};
  expect([forgot, twice, both, reads]).toEqual([{}, {}, {}, {}]);
});

/** The names that each part of a list fills in, on the owner's device. */
function namesIn(list: typeof GATHERING): string[] {
  const { live, ann } = openSea();
  const around = {
    ...{ x: 0, y: 0, inside: () => false, closest: () => [], looks: () => false },
  } as never;
  return list.map((part) => {
    const near = {} as Near;
    part.near(live, ann, near, around);
    return Object.keys(near).join(" ");
  });
}
const PLAYER = "ack money health armour helped asks gear ups car along load x y";
/** In which order one part fills in its own names does not matter here. */
const sorted = (names: string) => names.split(" ").sort().join(" ");

/** The bytes have no more than that: so this asks what each part reads out of a message with nothing in it. */
test("the order of the bytes", () => {
  const read = PARTS.map((part) => {
    const near = {} as Near;
    part.read(new NearReader(btoa("\0".repeat(200))), near);
    return sorted(Object.keys(near).join(" "));
  });
  const names = [
    ...[PLAYER, "law jails", "table", "job", "race", "locked", "barred", "watched", "rafts oil"],
    ...["cars", "trailers", "fires", "jets", "cranes", "missing", "drops", "pools", "hoses"],
    ...["strips", "closed", "bags", "air", "bodies", "walkers"],
  ];
  expect(read).toEqual(names.map(sorted));
});

test("the order in which the owner's device looks round a player", () => {
  expect(namesIn(GATHERING)).toEqual([
    // The traffic and the people get their numbers here, in this order.
    ...["bodies", "walkers", "cars", "rafts", "oil", "fires", "pools", PLAYER, "law jails"],
    ...["trailers", "jets", "cranes", "missing", "drops", "hoses", "strips", "closed", "bags"],
    ...["air", "table", "watched", "barred", "job", "locked", "race"],
  ]);
});

test("the order in which a page takes it in, with its own steps in between", () => {
  const names = new Map(namesIn(GATHERING).map((name, k) => [GATHERING[k] as object, name]));
  // What is not a part is about the page itself. What each of those does: `pagehears.test.ts`.
  expect(HEARING.map((part) => names.get(part) ?? "- itself")).toEqual([
    ...["- itself", "law jails", "- itself", "strips", "closed", "air", PLAYER, "table", "watched"],
    ...["barred", "job", "locked", "missing", "jets", "hoses", "bodies", "walkers", "- itself"],
    ...["rafts", "oil", "cars", "cranes", "trailers", "fires", "drops", "bags", "pools"],
    ...["- itself", "race"],
  ]);
});

test("a part that reads what another one brought has to say so in its type", () => {
  const said: WirePart<"table", "ack">["hear"] = (_page, { table, ack }) => [table, ack];
  // @ts-expect-error: this one does not say it. When this line is an error, all features can lean on each other unseen.
  const unsaid: WirePart<"table">["hear"] = (_page, { table, ack }) => [table, ack];
  expect([said, unsaid]).toHaveLength(2);
});
