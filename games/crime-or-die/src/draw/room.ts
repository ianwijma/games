/** Draws a shop from the inside: floor, walls, what stands there and who is in it. */
import { DESIGNS } from "../map/index";
import type { Inside } from "../shops/inside";
import { type Placed, type Rect, WALL } from "../shops/layout";
import { drawPerson } from "./folk";
import { drawThing, MOVES } from "./shopthings";
import { type Colour, PATTERN, Solids } from "./solids";

/** Metres high: the walls you see, and the dark rest of the building round it. */
const [HIGH, REST] = [2.6, 2.5];
const DARK: Colour = [30, 27, 40];
const by = (c: readonly [number, number, number], k: number): Colour => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k),
];

/** Everything that never moves. Made once, when somebody comes near the door. */
export function roomSolids(inside: Inside, design: number, ground: number): Solids {
  const { unit, room } = inside;
  const { kind } = unit;
  const s = new Solids(() => ground);
  const here = () => s.at(unit.x, unit.y, unit.ux, unit.uy);
  const box = (r: Rect, z: [number, number], c: Colour, pattern: number = PATTERN.plain) =>
    here().box([r.a0, r.a1], [r.b0, r.b1], z, c, pattern);
  const { wide, deep, door, half, split } = room;

  rest(inside, design, s);
  const floor = kind.floor.colour as Colour;
  box({ a0: 0, a1: wide, b0: 0, b1: split }, [-0.4, 0.05], floor, PATTERN[kind.floor.pattern]);
  if (split < deep) {
    box({ a0: 0, a1: wide, b0: split, b1: deep }, [-0.4, 0.05], [104, 100, 106]);
  }
  // The mat, with light round it: that is the way out.
  box(
    { a0: door - half + 0.1, a1: door + half - 0.1, b0: 0, b1: 1.7 },
    [0.05, 0.07],
    by(kind.colours[1], 0.8),
    PATTERN.light,
  );
  box(
    { a0: door - half + 0.25, a1: door + half - 0.25, b0: 0, b1: 1.55 },
    [0.07, 0.09],
    [62, 56, 66],
  );

  const wall = by(kind.wall, 1);
  const cap = by(kind.wall, 1.25);
  for (const w of room.walls) {
    if (w.b1 <= WALL + 0.01) continue;
    box(w, [0, HIGH], wall);
    box(grow(w, -0.07), [HIGH, HIGH + 0.03], cap);
  }
  // The street side is glass on a low wall, so you see who comes.
  for (const [a0, a1] of [
    [0, door - half],
    [door + half, wide],
  ] as const) {
    box({ a0, a1, b0: 0, b1: WALL }, [0, 0.8], wall);
    box({ a0, a1, b0: 0.1, b1: 0.2 }, [0.8, 0.9], [176, 222, 236], PATTERN.light);
    for (const a of [a0, a1 - 0.2]) {
      box({ a0: a, a1: a + 0.2, b0: 0, b1: WALL }, [0, HIGH], cap);
    }
  }

  // Counters, with a light top and the till on it.
  const board = kind.colours[0];
  for (const c of room.counters) {
    box(c, [0, 0.95], by(board, 1.1));
    box(grow(c, -0.08), [0.95, 1.02], kind.till === "row" ? [66, 68, 78] : [206, 180, 148]);
  }
  for (const t of room.tills) {
    const [a, b] = [(t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2];
    box({ a0: a - 0.26, a1: a + 0.26, b0: b - 0.22, b1: b + 0.22 }, [1.02, 1.24], [48, 48, 58]);
    // The same green light in every shop: here you pay.
    box(
      { a0: a - 0.17, a1: a + 0.17, b0: b - 0.13, b1: b + 0.13 },
      [1.24, 1.28],
      [90, 255, 150],
      PATTERN.light,
    );
  }
  for (const t of room.things) if (!MOVES.has(t.thing)) thing(s, inside, t, 0);
  return s;
}

const grow = (r: Rect, by_: number): Rect => ({
  a0: r.a0 - by_,
  a1: r.a1 + by_,
  b0: r.b0 - by_,
  b1: r.b1 + by_,
});

/** The rest of the building, as dark blocks: other shops, stairs, whatever is not for you. */
function rest(inside: Inside, design: number, s: Solids) {
  const { unit, room } = inside;
  const { house } = unit;
  s.at(house.x, house.y, house.ux, house.uy);
  // The corner of the shop, from the middle of the building.
  const [dx, dy] = [unit.x - house.x, unit.y - house.y];
  const [u0, v0] = [dx * house.ux + dy * house.uy, dy * house.ux - dx * house.uy];
  const [u1, v1] = [u0 + room.wide, v0 + room.deep];
  const block = (a0: number, a1: number, b0: number, b1: number) => {
    if (a1 - a0 < 0.25 || b1 - b0 < 0.25) return;
    s.box([a0, a1], [b0, b1], [0, REST], DARK);
    s.box([a0 + 0.2, a1 - 0.2], [b0 + 0.2, b1 - 0.2], [REST, REST + 0.05], [42, 38, 54]);
  };
  for (const p of DESIGNS[design]?.parts ?? []) {
    if (p.z0 > 0 || p.low || (p.from && house.height < p.from)) continue;
    const [a0, a1] = [(p.x0 - 0.5) * house.width, (p.x1 - 0.5) * house.width];
    const [b0, b1] = [(p.y0 - 0.5) * house.depth, (p.y1 - 0.5) * house.depth];
    const over = a1 > u0 + 0.05 && a0 < u1 - 0.05 && b1 > v0 + 0.05 && b0 < v1 - 0.05;
    if (!over) {
      block(a0, a1, b0, b1);
      continue;
    }
    // What is left of it on the four sides of the shop.
    block(a0, u0, b0, b1);
    block(u1, a1, b0, b1);
    block(Math.max(a0, u0), Math.min(a1, u1), v1, b1);
    block(Math.max(a0, u0), Math.min(a1, u1), b0, v0);
  }
}

const TURNS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

function thing(s: Solids, inside: Inside, t: Placed, clock: number) {
  const [x, y] = inside.toMap((t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2);
  const [da, db] = TURNS[t.turn];
  const [dx, dy] = inside.wayOnMap(da, db);
  const size: [number, number] =
    t.turn % 2 === 0 ? [t.a1 - t.a0, t.b1 - t.b0] : [t.b1 - t.b0, t.a1 - t.a0];
  drawThing(t.thing, s.at(x, y, dx, dy, 0.05), size, t.dice, inside.unit.kind.tones, t.tone, clock);
}

/** What moves: the people, and things like televisions and a toy train. */
export function drawInside(s: Solids, inside: Inside, clock: number) {
  for (const t of inside.room.things) if (MOVES.has(t.thing)) thing(s, inside, t, clock);
  for (const p of inside.people) {
    const [x, y] = inside.toMap(p.a, p.b);
    const [dx, dy] = inside.wayOnMap(p.da, p.db);
    const state = p.v > 0.1 ? "walk" : "stand";
    drawPerson(s, p.look, { x, y, dx, dy, z: 0.05, steps: p.steps, pace: p.v, state, clock });
  }
}
