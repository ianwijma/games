/**
 * Every machine and table that somebody can play at: which game it is, what the button says, and where they sit or stand. Friends see each
 * other on those stools, and the drawing puts a stool at the same spot, so none of them may move by itself. Stored in `places.json`.
 */
import { describe, expect, test } from "vitest";
import { PaperHouse } from "../features/casino/testcasino";
import { BETS, PLAYED } from "../shops/games/played";
import type { ThingName } from "../shops/kind";
import type { Point, Stand, Turn } from "../shops/spots";
import pins from "./places.json";
import { besideStool, dealersOf, placesOf } from "./seats";

/** To the millimetre, and without a nothing that is below nothing. */
const round = (v: number) => Math.round(v * 1000) / 1000 + 0;
const middleOf = ({ thing }: { thing: { a0: number; a1: number; b0: number; b1: number } }) => ({
  a: (thing.a0 + thing.a1) / 2,
  b: (thing.b0 + thing.b1) / 2,
});
/** What one thing is to who wants to play there. Everything from its own middle. */
function placeAt(thing: ThingName, turn: Turn = 0) {
  const { room } = new PaperHouse("casino", [thing], { turn });
  const [place] = placesOf(room);
  if (!place) return null;
  const mid = middleOf(place);
  const from = ({ a, b }: Point) => [round(a - mid.a), round(b - mid.b)];
  const { game, label, stands } = place;
  const stools = place.stools.map((s: Stand) => [...from(s), round(s.da), round(s.db)]);
  return { game, label, stands, stools, dealer: dealersOf(room).map(from) };
}
const things = Object.keys(pins) as (keyof typeof pins)[];

test("all of them are where they always were", () => {
  expect(Object.fromEntries(things.map((thing) => [thing, placeAt(thing)]))).toEqual(pins);
});
test("nobody forgot one that a casino or an arcade always has", () => {
  const always = [...BETS, ...PLAYED].flat();
  expect(always.filter((thing) => placeAt(thing) === null)).toEqual([]);
  expect(always.filter((thing) => !(thing in pins))).toEqual([]);
});

describe("in a room", () => {
  test("what stands the other way has its stools round it the same way", () => {
    for (const thing of things) {
      const { stools, dealer } = pins[thing];
      for (const turn of [1, 2, 3] as const) {
        const [c, s] = [Math.cos((turn * Math.PI) / 2), Math.sin((turn * Math.PI) / 2)];
        const turned = ([a = 0, b = 0]: readonly number[]) => [a * c - b * s, a * s + b * c];
        const is = placeAt(thing, turn);
        for (const [k, [a, b, da, db]] of (stools as number[][]).entries()) {
          const own = [...turned([a ?? 0, b ?? 0]), ...turned([da ?? 0, db ?? 0])];
          for (const [i, v] of own.entries()) {
            expect(is?.stools[k]?.[i], `${thing}, turn ${turn}, stool ${k}`).toBeCloseTo(v, 2);
          }
        }
        expect(is?.dealer.length).toBe(dealer.length);
        for (const [k, spot] of (dealer as number[][]).entries()) {
          for (const [i, v] of turned(spot).entries()) {
            expect(is?.dealer[k]?.[i], `${thing}, turn ${turn}, dealer`).toBeCloseTo(v, 2);
          }
        }
      }
    }
  });
  test("a place has the number of its thing in the room, whatever else stands there", () => {
    const all = ["bar", "slot", "bar", "bar", "roulette", "blackjack"] as ThingName[];
    const { room } = new PaperHouse("casino", all);
    expect(placesOf(room).map((p) => [p.n, p.game])).toEqual([
      [1, "slots"],
      [4, "roulette"],
      [5, "blackjack"],
    ]);
    expect(placesOf(room).every((p) => p.thing === room.things[p.n])).toBe(true);
    expect(dealersOf(room).map((d) => d.place)).toEqual(placesOf(room).slice(1));
    // The same list every time: every picture asks for it.
    expect(placesOf(room)).toBe(placesOf(room));
    expect(dealersOf(room)).toBe(dealersOf(room));
  });
  test("whoever gets up stands behind their stool, away from what they looked at", () => {
    const up = besideStool({ a: 4, b: 9, da: 0.6, db: -0.8 });
    expect([round(up.a), round(up.b)]).toEqual([3.628, 9.496]);
  });
});
