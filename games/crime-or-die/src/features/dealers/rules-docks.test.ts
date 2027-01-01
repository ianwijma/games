/**
 * Where somebody buys boats, along a quay on paper: how much water and room that needs, which pier it is, and where whoever sells there
 * steps off. The quay lies at a slant. What the town says of its own piers: `town/boats.test.ts`. In real cities: `docks.test.ts`.
 */
import { expect, test } from "vitest";
import type { Kerb } from "../../play/kerb";
import { type Dock, docksOf, type Waters } from "./rules-docks";

/** To the land, and along the quay. */
const [NX, NY] = [0.6, 0.8];
/** So many metres along the quay, and so many onto the land. Below zero: on the water. */
const spot = (along: number, deep: number) => ({
  ...{ x: 5000 - NY * along + NX * deep, y: 3000 + NX * along + NY * deep },
});
const from = (x: number, y: number): [along: number, deep: number] => {
  const [ex, ey] = [x - 5000, y - 3000];
  return [ey * NX - ex * NY, ex * NX + ey * NY];
};
/** A boat that lies there, two metres from the quay, on this island. */
const boat = (along: number, island = 0): Kerb =>
  ({ key: `moor:${island}:${along}`, ...spot(along, -2) }) as Kerb;

interface Quay {
  /** What is water, and where somebody is at work, by metres along the quay and onto the land. */
  wet?: (along: number, deep: number) => boolean;
  blocked?: (along: number, deep: number) => boolean;
  berth?: (k: Kerb) => ReturnType<Waters["berth"]>;
  foot?: (along: number, deep: number) => { x: number; y: number } | null;
}
const isWet = (_: number, deep: number) => deep < 0;
/** Who buys boats there: metres along the quay and onto the land of each, and of where they stand. */
function buys(moored: Kerb[], { wet = isWet, blocked, berth, foot }: Quay = {}) {
  const turns: number[] = [];
  const all: Dock[] = docksOf({
    moored,
    wet: (x, y) => wet(...from(x, y)),
    blocked: (x, y) => blocked?.(...from(x, y)) ?? false,
    berth: berth ?? ((k) => spot(from(k.x, k.y)[0], 1)),
    foot: (x, y, dir) => {
      turns.push(dir);
      const [along, deep] = from(x, y);
      return foot ? foot(along, deep) : spot(along, 0.5);
    },
  });
  const short = (o: { x: number; y: number }) =>
    from(o.x, o.y).map((v) => Math.round(v * 1e6) / 1e6 + 0);
  return { all, at: all.map(short), feet: all.map((d) => short(d.foot)), turns };
}

test("it lies in line with the boats, as close to one as there is room, and the land is before it", () => {
  const { all, at, feet, turns } = buys([boat(0)]);
  expect(at).toEqual([[8, -2]]);
  // Three metres further than the edge.
  expect(feet).toEqual([[8, 3.5]]);
  const [dock] = all;
  expect([dock?.dx, dock?.dy]).toEqual([expect.closeTo(NX, 9), expect.closeTo(NY, 9)]);
  // A boat lies along the quay there.
  for (const dir of turns) expect(Math.cos(dir) * NX + Math.sin(dir) * NY).toBeCloseTo(0, 9);
  expect(Object.keys(dock ?? {}).sort()).toEqual(["dx", "dy", "foot", "x", "y"]);
});

test("seven metres from every boat, first the one way along the quay and then the other", () => {
  expect(buys([boat(0), boat(14.9)]).at).toEqual([[-8, -2]]);
  expect(buys([boat(0), boat(15.1)]).at).toEqual([[8, -2]]);
  // Not further along than 24 metres.
  const blocked = (until: number) => (along: number) => Math.abs(along) < until;
  expect(buys([boat(0)], { blocked: blocked(23.9) }).at).toEqual([[24, -2]]);
  expect(buys([boat(0)], { blocked: blocked(24.1) }).at).toEqual([]);
});

test("there is water all around it: five metres to both sides, and thirteen away from the quay", () => {
  /** Whether it lies there, when this one spot is dry. Counted from its middle. */
  const isFree = (a: number, b: number) => {
    const wet = (along: number, deep: number) =>
      isWet(along, deep) && Math.hypot(along - 8 - a, deep + 2 - b) > 0.1;
    return buys([boat(0)], { wet }).at[0]?.[0] === 8;
  };
  for (const a of [-5, 0, 5]) {
    for (const b of [-13, -3.4, 0]) expect(isFree(a, b), `${a}, ${b}`).toBe(false);
  }
  expect([isFree(0, -13.3), isFree(5.3, 0), isFree(-5.3, -13)]).toEqual([true, true, true]);
});

test("whoever sells there steps off onto the quay before them, and not at the end of another one", () => {
  // Nobody can stand there, or it is too far to one side.
  expect(buys([boat(0)], { foot: () => null }).at).toEqual([]);
  const aside = (much: number) => (along: number) => spot(along + much, 2);
  // Four metres to the land. Three aside is just straight enough.
  expect(buys([boat(0)], { foot: aside(2.99) }).at).toEqual([[8, -2]]);
  expect(buys([boat(0)], { foot: aside(3.01) }).at).toEqual([]);
  expect(buys([boat(0)], { foot: aside(-2.99) }).at).toEqual([[8, -2]]);
  expect(buys([boat(0)], { foot: aside(-3.01) }).at).toEqual([]);
  expect(buys([boat(0)], { foot: (along) => spot(along, -4) }).at).toEqual([]);
});

test("they stand as far onto the land as there is room: three metres, two, one, or on the edge", () => {
  const feet = (blocked: (deep: number) => boolean, wet = isWet) =>
    buys([boat(0)], { wet, blocked: (_, deep) => blocked(deep) }).feet;
  expect(feet((deep) => deep > 3)).toEqual([[8, 2.5]]);
  expect(feet((deep) => deep > 2)).toEqual([[8, 1.5]]);
  expect(feet((deep) => deep > 1)).toEqual([[8, 0.5]]);
  // Behind a narrow pier there is water again.
  const pier = (along: number, deep: number) => isWet(along, deep) || deep > 3;
  expect(feet(() => false, pier)).toEqual([[8, 2.5]]);
});

test("first where the most boats lie, up to 70 metres from each other", () => {
  const [lonely, busy] = [[0], [1000, 1060, 1120]].map((all) =>
    all.map((a) => boat(a, a === 0 ? 1 : 2)),
  );
  // The middle one has both of the others close by.
  expect(buys([...(lonely ?? []), ...(busy ?? [])]).at).toEqual([
    [1068, -2],
    [8, -2],
  ]);
  // In one line and as many: then the first of the map.
  expect(buys([boat(0, 1), boat(2000, 2)]).at.map(([a]) => a)).toEqual([8, 2008]);
});

test("those 70 metres count along both ways of the map, and not along the quay", () => {
  // The second pier has two boats beside each other. The first one has as many when the other one there is close enough.
  const second = [boat(3000), boat(3010)];
  const isFirst = (dx: number, dy: number) => {
    const one = boat(0);
    const other = { ...boat(1), x: one.x + dx, y: one.y + dy };
    return (buys([one, other, ...second]).at[0]?.[0] ?? 0) < 1000;
  };
  expect([isFirst(69, 69), isFirst(-69, -69)]).toEqual([true, true]);
  expect([isFirst(71, 0), isFirst(-71, 0), isFirst(0, 71), isFirst(0, -71)]).toEqual([
    ...[false, false, false, false],
  ]);
});

test("more than 650 metres from the next one, and two at the most on an island", () => {
  expect(buys([boat(0), boat(657)]).at).toHaveLength(1);
  // That one counts from where the first one lies, eight metres further.
  expect(buys([boat(0), boat(659)]).at.map(([a]) => a)).toEqual([8, 667]);
  // Also when it is another island.
  expect(buys([boat(0, 1), boat(600, 2)]).at).toHaveLength(1);
  expect(buys([boat(0), boat(1000), boat(2000)]).at.map(([a]) => a)).toEqual([8, 1008]);
  expect(buys([boat(0), boat(1000), boat(2000, 1)]).at.map(([a]) => a)).toEqual([8, 1008, 2008]);
});

test("a boat that nobody can step into says nothing about where the quay is", () => {
  const berth = (k: Kerb) => (k.key === "moor:0:0" ? null : spot(from(k.x, k.y)[0], 1));
  expect(buys([boat(0), boat(1000)], { berth }).at).toEqual([[1008, -2]]);
  // One that lies right on the spot where they step in: then there is no way to the land.
  const on = { berth: (k: Kerb) => ({ x: k.x, y: k.y }) };
  expect(() => buys([boat(0)], on)).not.toThrow();
  expect(buys([boat(0)], on).at).toEqual([]);
});
