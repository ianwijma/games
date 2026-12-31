/** Draws a shop from the inside: floor, walls, what stands there and who is in it. */
import { DESIGNS } from "../map/designs";
import type { Dolls } from "../play/dolls";
import type { Mess } from "../play/mess";
import { STRIP } from "../play/nearby";
import { type Belt, onBelt } from "../shops/belt";
import { WALL } from "../shops/grid";
import type { Inside } from "../shops/inside";
import { LIFT } from "../shops/mall";
import type { Person } from "../shops/person";
import { minus, type Piece, stuffKey } from "../shops/pieces";
import type { Halls, Lift, Room } from "../shops/room";
import type { Lock } from "../shops/roomparts";
import { tastingsOf } from "../shops/samples";
import type { Placed, Rect, Stand } from "../shops/spots";
import type { Square } from "../shops/squares";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { bankSolids } from "./bankthings";
import { flames } from "./blast";
import { civicSolids } from "./civicparts";
import { denSolids } from "./den";
import { depotSolids } from "./depot";
import { drawDoll } from "./doll";
import { drawPerson, fleeOf, type Pose } from "./folk";
import { drawThing, MOVES } from "./shopthings";
import { dotsOf } from "./signs";
import { type Colour, PATTERN, Solids } from "./solids";

/** Metres high: the walls you see, and the dark rest of the building round it. */
const [HIGH, REST] = [2.6, 2.5];
const DARK: Colour = [30, 27, 40];
/** What costs nothing. */
const GIFT: Colour = [255, 214, 90];
const by = (c: readonly [number, number, number], k: number): Colour => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k),
];

/** Everything that never moves. Made once when somebody comes near the door, and again when something in there broke. */
export function roomSolids(inside: Inside, ground: number): Solids {
  const { unit, room } = inside;
  const s = new Solids(() => ground);
  const lost = lostIn(inside);
  if (room.halls) {
    hall(s, unit, room, room.halls, lost(unit));
    for (const stall of room.halls.stalls) {
      paint(s, stall.unit, stall.room, lost(stall.unit));
      nameOnFloor(s, stall.unit, stall.room);
    }
  } else paint(s, unit, room, lost(unit));
  scorch(s, unit, room, inside.scorched);
  rubble(s, unit, inside.broken, inside.isAsh);
  return s;
}

/** The floor where it burns or burned: black with an edge that is not straight, and grey spots of ash on it (feedback 224). */
function scorch(s: Solids, u: Unit, { wide, deep }: Room, squares: readonly Square[]) {
  if (squares.length === 0) return;
  const box = boxesIn(s, u);
  const dice = (q: Square, k: number) => {
    const v = Math.sin(q.col * 12.9 + q.row * 78.2 + k * 37.7) * 43758.5;
    return v - Math.floor(v);
  };
  /** A bit further than the square itself, but not through the outside of the building. */
  const spot = ({ a0, a1, b0, b1 }: Rect, z: number, c: Colour) =>
    box(
      {
        ...{ a0: Math.max(WALL, a0), a1: Math.min(wide - WALL, a1) },
        ...{ b0: Math.max(WALL, b0), b1: Math.min(deep - WALL, b1) },
      },
      [0.045, z],
      c,
    );
  const row = new Map(squares.map((q) => [`${q.col}:${q.row}`, q]));
  for (const q of squares) {
    // Squares beside each other are one strip.
    if (!row.has(`${q.col - 1}:${q.row}`)) {
      let last = q;
      for (let next = row.get(`${last.col + 1}:${q.row}`); next; ) {
        last = next;
        next = row.get(`${last.col + 1}:${q.row}`);
      }
      const more = [0, 1, 2, 3].map((k) => 0.08 + dice(k % 2 ? last : q, k) * 0.32);
      const [l, r, f, b] = more as [number, number, number, number];
      spot({ a0: q.a0 - l, a1: last.a1 + r, b0: q.b0 - f, b1: q.b1 + b }, 0.058, [44, 39, 41]);
    }
    for (let k = 0; k < 2; k++) {
      const [a, b] = [q.a0 + dice(q, k + 4) * 1.6, q.b0 + dice(q, k + 7) * 1.6];
      const [long, far] = [0.25 + dice(q, k + 9) * 0.6, 0.2 + dice(q, k + 12) * 0.5];
      const c = ASH[k === 0 ? 1 : 2] as Colour;
      spot({ a0: a, a1: a + long, b0: b, b1: b + far }, 0.062 + k * 0.002, c);
    }
  }
}

/** What is broken in a shop, for one of the shops in there, in the measures of that one. */
interface Lost {
  holes: readonly Rect[];
  /** Whether this thing is gone. */
  gone: (r: Rect) => boolean;
}
const NOTHING: Lost = { holes: [], gone: () => false };
/** Worked out once for every list of what is broken: that is another list as soon as something else breaks. */
const LOST = new WeakMap<readonly Piece[], Map<Unit, Lost>>();
function lostIn({ unit, broken }: Inside): (u: Unit) => Lost {
  if (broken.length === 0) return () => NOTHING;
  const known = LOST.get(broken) ?? new Map<Unit, Lost>();
  LOST.set(broken, known);
  return (u) => {
    const old = known.get(u);
    if (old) return old;
    const names = new Set(broken.map((p) => p.key));
    const own = (a: number, b: number) => {
      const [x, y] = onMapOf(unit, a, b);
      const [dx, dy] = [x - u.x, y - u.y];
      return [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy] as const;
    };
    const holes = broken.map((r): Rect => {
      const [p, q] = [own(r.a0, r.b0), own(r.a1, r.b1)];
      return {
        ...{ a0: Math.min(p[0], q[0]) - 0.01, a1: Math.max(p[0], q[0]) + 0.01 },
        ...{ b0: Math.min(p[1], q[1]) - 0.01, b1: Math.max(p[1], q[1]) + 0.01 },
      };
    });
    const lost = { holes, gone: (r: Rect) => names.has(stuffKey(unit, u, r)) };
    known.set(u, lost);
    return lost;
  };
}

/** Boxes in the measures of a room. Out of what stands higher than the floor everything broken is cut. */
const boxesIn =
  (s: Solids, u: Unit, { holes }: Lost = NOTHING) =>
  (r: Rect, z: [number, number], c: Colour, pattern: number = PATTERN.plain) => {
    const over = z[1] > 0.12 ? holes.filter((h) => meets(h, r)) : [];
    for (const { a0, a1, b0, b1 } of over.length > 0 ? minus([r], over) : [r]) {
      s.at(u.x, u.y, u.ux, u.uy).box([a0, a1], [b0, b1], z, c, pattern);
    }
  };
const meets = (p: Rect, q: Rect) => p.a0 < q.a1 && p.a1 > q.a0 && p.b0 < q.b1 && p.b1 > q.b0;

/** What a piece leaves behind on the floor: stones of a wall, planks, and bits of metal. */
const BITS: Partial<Record<Piece["kind"]["name"], readonly Colour[]>> = {
  wall: [
    [168, 160, 156],
    [132, 124, 124],
    [196, 188, 180],
  ],
  boards: [
    [150, 112, 78],
    [112, 82, 60],
    [196, 170, 130],
  ],
  metal: [
    [122, 126, 138],
    [88, 92, 104],
    [160, 164, 174],
  ],
};
const ASH: readonly Colour[] = [
  [34, 31, 34],
  [56, 51, 52],
  [24, 22, 26],
];
/** What lies where those pieces were. Flat, so a car drives over it. `isAsh`: that one burned. */
function rubble(s: Solids, u: Unit, broken: readonly Piece[], isAsh?: (p: Piece) => boolean) {
  const z = 0;
  for (const piece of broken) {
    // Of a big door that went up or fell in nothing is left on the ground.
    if (piece.gate) continue;
    const { a0, a1, b0, b1, kind, less, wall, key } = piece;
    const ash = isAsh?.(piece) === true;
    const colours = ash ? ASH : BITS[kind.name];
    if (!colours) continue;
    if (ash) {
      // The floor below it is black.
      const more = 0.25;
      const spot = { a0: a0 - more, a1: a1 + more, b0: b0 - more, b1: b1 + more };
      boxesIn(s, u)(spot, [0.05, 0.065], [44, 39, 41]);
    }
    const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
    const [wide, deep] = [a1 - a0 - less * 2, b1 - b0 - less * 2];
    const seed = key.length * 7.3 + a * 12.9 + b * 78.2;
    const dice = (k: number) => {
      const v = Math.sin(seed + k * 37.7) * 43758.5;
      return v - Math.floor(v);
    };
    const count = Math.min(9, 3 + Math.round(wide * deep * 1.5 + (wall ? 3 : 0)));
    for (let k = 0; k < count; k++) {
      const [x, y] = onMapOf(
        u,
        a + (dice(k) - 0.5) * (wide + (wall ? 0.9 : 0.2)),
        b + (dice(k + 20) - 0.5) * (deep + (wall ? 0.9 : 0.2)),
      );
      const turn = dice(k + 40) * Math.PI;
      const [l, d] = [0.08 + dice(k + 60) * (wall ? 0.16 : 0.34), 0.05 + dice(k + 80) * 0.1];
      const high = z + 0.07 + dice(k + 99) * (wall ? 0.2 : 0.1);
      const o = s.at(x, y, Math.cos(turn), Math.sin(turn));
      o.box([-l, l], [-d, d], [z + 0.04, high], colours[k % colours.length] as Colour);
    }
  }
}

/** The hall of a mall: floor, outer walls, storerooms, the doors to the street and the escalators. */
function hall(s: Solids, unit: Unit, room: Room, halls: Halls, lost: Lost) {
  const box = boxesIn(s, unit, lost);
  const { kind, wide, deep } = unit;
  const letters = kind.colours[1] as Colour;
  for (const r of halls.floor ?? [{ a0: 0, a1: wide, b0: 0, b1: deep }])
    box(r, [-0.4, 0.04], kind.floor.colour as Colour, PATTERN[kind.floor.pattern]);
  for (const r of halls.rugs ?? [])
    box(r, [0.04, 0.05], r.colour as Colour, PATTERN[r.pattern ?? "plain"]);
  for (const w of room.walls.slice(0, halls.outer)) {
    box(w, [0, HIGH], by(kind.wall, 1));
    // A thin wall inside the building keeps a top you can see.
    const less = Math.min(0.07, (w.a1 - w.a0) * 0.2, (w.b1 - w.b0) * 0.2);
    box(grow(w, -less), [HIGH, HIGH + 0.03], by(kind.wall, 1.2));
  }
  for (const l of halls.locks ?? []) roomNumber(s, unit, l);
  if (halls.bank) bankSolids(box, s, unit, room, halls.bank, HIGH);
  if (halls.civic) civicSolids(box, unit, halls.civic, HIGH);
  if (halls.depot) depotSolids(box, unit, room, halls.depot, HIGH);
  if (halls.den) {
    const write = (text: string, a: number, b: number, dot: number, c: Colour) =>
      onFloor(s, unit, text, a, b, dot, c);
    denSolids(box, s, unit, room, halls.den, HIGH, write);
  }
  if (halls.cabin) {
    const c = halls.cabin;
    box(c, [0.04, 0.08], [120, 124, 138], PATTERN.tiles);
    box(grow(c, -0.25), [0.08, 0.1], [92, 96, 110]);
    // A line of light where its doors are. The one on the other side lies in the wall.
    const mid = (c.a0 + c.a1) / 2;
    for (const b of [c.b0 - 0.2, c.b1 + 0.1]) {
      box(
        { a0: mid - 0.9, a1: mid + 0.9, b0: b, b1: b + 0.1 },
        [0.05, 0.07],
        letters,
        PATTERN.light,
      );
    }
  }
  if (halls.desk) {
    box(halls.desk, [0, 0.98], by(halls.desk.colour, 1.1));
    box(grow(halls.desk, -0.08), [0.98, 1.05], [216, 190, 156]);
    for (const t of room.tills) {
      const [a, b] = [(t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2];
      const screen = { a0: a - 0.22, a1: a + 0.22, b0: b - 0.26, b1: b + 0.26 };
      box(screen, [1.05, 1.24], [48, 48, 58]);
      box(grow(screen, -0.09), [1.24, 1.28], [90, 255, 150], PATTERN.light);
    }
  }
  for (const d of halls.dark) {
    box(d, [0, REST], DARK);
    box(grow(d, -0.2), [REST, REST + 0.05], [42, 38, 54]);
  }
  for (const e of halls.exits) {
    // A lit mat with an arrow: here you get out. Before a garage door it is no wider than somebody needs.
    const half = halls.civic ? Math.min(e.half, 1.5) : e.half;
    const [w, d] = e.da === 0 ? [half, 1.2] : [1.2, half];
    const [a, b] = [e.a - e.da * 1.2, e.b - e.db * 1.2];
    box({ a0: a - w, a1: a + w, b0: b - d, b1: b + d }, [0.04, 0.06], letters, PATTERN.light);
    const inner = { a0: a - w + 0.2, a1: a + w - 0.2, b0: b - d + 0.2, b1: b + d - 0.2 };
    box(inner, [0.06, 0.08], [58, 52, 66]);
    arrow(s, unit, { a, b, da: e.da, db: e.db }, letters);
  }
  for (const l of halls.lifts) {
    const up = l.to > (unit.mall?.level ?? 0);
    const c: Colour = up ? [120, 240, 160] : [255, 170, 90];
    const mat = { a0: l.a - 0.9, a1: l.a + 0.9, b0: l.b - 0.85, b1: l.b + 0.85 };
    box(mat, [0.04, 0.06], [46, 42, 56]);
    arrow(s, unit, { ...l, a: l.a - l.da * 0.2 }, c);
    // The sides of it: up they rise with the steps, down they stand round a pit.
    const [from, end] = [l.a + l.da * 0.5, l.a + l.da * (0.5 + LIFT.long)];
    const mid = l.b - l.da * LIFT.lane;
    const [a0, a1] = [Math.min(from, end), Math.max(from, end)];
    if (!up)
      box({ a0, a1, b0: mid - LIFT.wide / 2, b1: mid + LIFT.wide / 2 }, [0.04, 0.05], [16, 14, 22]);
    const [x, y] = onMapOf(unit, from, mid);
    for (const b of [-LIFT.wide / 2, 0, LIFT.wide / 2]) {
      const o = s.at(x, y, l.da * unit.ux, l.da * unit.uy);
      const rise = up ? LIFT.high : 0;
      o.beam([0, b, 0.95], [LIFT.long, b, 0.95 + rise], 0.16, [226, 190, 96]);
      o.beam([0, b, 0.45], [LIFT.long, b, 0.45 + rise], 0.1, [150, 190, 210], PATTERN.plain, 0.9);
    }
  }
  for (const t of halls.things) if (!MOVES.has(t.thing) && !lost.gone(t)) thing(s, unit, t, 0);
}

function arrow(s: Solids, u: Unit, p: Stand, c: Colour) {
  const [x, y] = onMapOf(u, p.a, p.b);
  const o = s.at(x, y, p.da * u.ux - p.db * u.uy, p.da * u.uy + p.db * u.ux);
  for (const b of [-0.75, 0.75]) o.beam([-0.4, b, 0.1], [0.45, 0, 0.1], 0.26, c, PATTERN.light);
}

/**
 * Letters of dots flat on the floor, their middle at (a, b), always the right way up on the screen. `level`: also when the shop
 * itself is not, so nobody has to tilt their head.
 */
function onFloor(
  s: Solids,
  u: Unit,
  text: string,
  a: number,
  b: number,
  dot: number,
  c: Colour,
  level = false,
) {
  const rows = dotsOf(text);
  const across = Math.max(...rows.map((r) => r.length));
  const back = Math.abs(u.ux) > 0.3 ? u.ux < 0 : u.uy < 0;
  const [x, y] = onMapOf(u, a, b);
  const [dx, dy] = level ? [1, 0] : back ? [-u.ux, -u.uy] : [u.ux, u.uy];
  const o = s.at(x, y, dx, dy);
  rows.forEach((row, j) => {
    for (const run of row.matchAll(/#+/g)) {
      const p = (run.index - across / 2) * dot;
      const q = (j - rows.length / 2) * dot * 1.3;
      o.box([p, p + run[0].length * dot], [q, q + dot * 1.3], [0.07, 0.1], c, PATTERN.light);
    }
  });
}

/** The number of a hotel room, on the carpet before its door. */
function roomNumber(s: Solids, u: Unit, l: Lock) {
  const { a, b, db } = l.before;
  onFloor(s, u, String(l.number), a, b + db * 0.05, 0.075, [250, 226, 160]);
}

/** The doors of the rooms: shut with a red light, green when it is yours, or open against the wall. */
function roomDoors(s: Solids, inside: Inside, locks: readonly Lock[]) {
  const box = boxesIn(s, inside.unit);
  const { gone } = lostIn(inside)(inside.unit);
  const wood = by(inside.unit.kind.colours[0], 1.1);
  for (const l of locks) {
    const { db } = l.before;
    const how = inside.opened.get(l.number);
    if (gone(l)) continue;
    if (!inside.isOpen(l)) {
      box(l, [0, 2.3], wood);
      box(grow(l, -0.03), [2.3, 2.64], by(wood, 1.25));
      const at = l.a1 - 0.22;
      const b = (l.b0 + l.b1) / 2;
      box(
        { a0: at - 0.1, a1: at + 0.1, b0: b - 0.1, b1: b + 0.1 },
        [2.64, 2.7],
        [255, 70, 60],
        PATTERN.light,
      );
      continue;
    }
    if (how === "kicked") {
      // It lies in the room, in two pieces.
      const from = db > 0 ? l.b1 + 0.2 : l.b0 - 1.9;
      box({ a0: l.a0 + 0.1, a1: l.a0 + 0.75, b0: from, b1: from + 1.7 }, [0.05, 0.12], wood);
      box(
        { a0: l.a0 + 0.8, a1: l.a1 - 0.05, b0: from + 0.3, b1: from + 1.5 },
        [0.05, 0.14],
        by(wood, 0.8),
      );
      continue;
    }
    const [b0, b1] = db > 0 ? [l.b1, l.b1 + 1.1] : [l.b0 - 1.1, l.b0];
    box({ a0: l.a0, a1: l.a0 + 0.1, b0, b1 }, [0, 2.3], by(wood, 1.25));
    if (how === "key") {
      const mat = { a0: l.a0, a1: l.a1, b0: l.b0 - 0.1, b1: l.b1 + 0.1 };
      box(mat, [0.05, 0.08], [90, 255, 130], PATTERN.light);
    }
  }
}

/** What a shop in a mall is called, in lit letters on the floor before it. */
function nameOnFloor(s: Solids, u: Unit, room: Room) {
  const { wide, door, half, open } = room;
  const [left, right] = [door - half - 0.3, wide - door - half - 0.3];
  // A counter has it over its whole width.
  const [from, to] = open
    ? [0.15, wide - 0.15]
    : left > right
      ? [0.2, left]
      : [door + half + 0.3, wide - 0.2];
  const rows = dotsOf(u.title.sign);
  const across = Math.max(...rows.map((r) => r.length));
  const dot = Math.min(open ? 0.15 : 0.2, (to - from - 0.4) / across);
  const [mid, high] = [(from + to) / 2, open ? 1.25 : 1.8];
  const [board, letters] = u.kind.colours as unknown as [Colour, Colour];
  boxesIn(s, u)({ a0: from, a1: to, b0: -high, b1: -0.1 }, [0.04, 0.07], board);
  onFloor(s, u, u.title.sign, mid, -high / 2 - 0.05, dot, letters);
}

/** One shop: what you see when you stand in it. */
function paint(s: Solids, unit: Unit, room: Room, lost: Lost) {
  const { kind } = unit;
  const box = boxesIn(s, unit, lost);
  const { wide, deep, door, half, split } = room;
  const floor = kind.floor.colour as Colour;
  box({ a0: 0, a1: wide, b0: 0, b1: split }, [-0.4, 0.05], floor, PATTERN[kind.floor.pattern]);
  if (split < deep) {
    box({ a0: 0, a1: wide, b0: split, b1: deep }, [-0.4, 0.05], [104, 100, 106]);
  }
  for (const r of room.tables?.rugs ?? []) {
    box(r, [0.05, 0.06], by(r.colour, 1.5));
    box(grow(r, -0.15), [0.06, 0.07], r.colour as Colour);
  }
  if (room.open) {
    // A counter in its own colour, with a line of light along it, and the menu over the kitchen.
    const [sign, light] = [by(kind.colours[0], 1.2), by(kind.colours[1], 1)];
    box({ a0: 0, a1: wide, b0: 0.1, b1: 0.3 }, [0, 1], sign);
    box({ a0: 0, a1: wide, b0: 0.1, b1: 0.24 }, [1, 1.06], light, PATTERN.light);
    box({ a0: 0.4, a1: wide - 0.4, b0: deep - 0.55, b1: deep - 0.3 }, [2.1, 2.5], sign);
    box(
      { a0: 0.6, a1: wide - 0.6, b0: deep - 0.5, b1: deep - 0.36 },
      [2.5, 2.54],
      light,
      PATTERN.light,
    );
  } else {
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
  }

  const wall = by(kind.wall, 1);
  const cap = by(kind.wall, 1.25);
  for (const w of room.walls) {
    // What is glass can break, so that is drawn with what moves: see `panes`.
    if (w.glass) continue;
    box(w, [0, HIGH], wall);
    box(grow(w, -0.07), [HIGH, HIGH + 0.03], cap);
  }

  // Counters, with a light top and the till on it.
  const board = kind.colours[0];
  for (const c of room.counters) {
    box(c, [0, 0.95], by(board, 1.1));
    box(grow(c, -0.08), [0.95, 1.02], kind.till === "row" ? [66, 68, 78] : [206, 180, 148]);
    if (!kind.casino) continue;
    // The cage: brass bars, with an opening at every till.
    const mid = (c.b0 + c.b1) / 2;
    const brass: Colour = [226, 186, 92];
    for (let a = c.a0 + 0.1; a < c.a1; a += 0.3) {
      if (room.tills.some((t) => a > t.a0 - 0.1 && a < t.a1 + 0.1)) continue;
      box({ a0: a - 0.03, a1: a + 0.03, b0: mid - 0.03, b1: mid + 0.03 }, [1.02, 2.1], brass);
    }
    box({ ...c, b0: mid - 0.06, b1: mid + 0.06 }, [2.1, 2.2], brass);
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
  if (room.belt) beltSolids(s, unit, room.belt, lost);
  // You read it from the other end of the shop: a stand alone could be any table. Not where somebody stands on it.
  for (const { take } of tastingsOf(room)) {
    onFloor(s, unit, "FREE", take.a - take.da * 1.05, take.b - take.db * 1.05, 0.09, GIFT, true);
  }
  for (const t of room.things) if (!MOVES.has(t.thing) && !lost.gone(t)) thing(s, unit, t, 0);
}

/** The island of a sushi train: a counter all round with the belt on it, the kitchen in it, and stools. */
function beltSolids(s: Solids, u: Unit, belt: Belt, lost: Lost) {
  const box = boxesIn(s, u, lost);
  const board = u.kind.colours[0] as Colour;
  for (const c of belt.cells) box(c, [0.05, 0.08], [120, 116, 120], PATTERN.tiles);
  belt.path.forEach((p, k) => {
    const q = belt.path[(k + 1) % belt.path.length] as typeof p;
    const line: Rect = {
      a0: Math.min(p.a, q.a),
      a1: Math.max(p.a, q.a),
      b0: Math.min(p.b, q.b),
      b1: Math.max(p.b, q.b),
    };
    box(grow(line, 0.5), [0, 0.9], by(board, 1.05));
    box(grow(line, 0.46), [0.9, 0.95], [214, 186, 146]);
    box(grow(line, 0.24), [0.95, 0.98], [52, 52, 60]);
  });
  for (const c of belt.stools) {
    const r = 0.19;
    const [a, b] = [c.a - c.da * 0.05, c.b - c.db * 0.05];
    box({ a0: a - r, a1: a + r, b0: b - r, b1: b + r }, [0, 0.55], by(board, 0.8));
  }
}

const PLATES: Colour[] = [
  [214, 50, 50],
  [240, 200, 80],
  [70, 130, 200],
  [240, 240, 240],
  [90, 170, 110],
];
const TOPS: Colour[] = [
  [250, 140, 90],
  [230, 70, 70],
  [250, 220, 90],
  [250, 200, 180],
  [40, 60, 50],
];
/** The plates that ride along. */
function plates(s: Solids, u: Unit, belt: Belt, clock: number) {
  const count = Math.floor(belt.long / 0.72);
  for (let k = 0; k < count; k++) {
    // Somebody took some of them already.
    if ((k * 7 + (u.seed % 5)) % 9 === 0) continue;
    const p = onBelt(belt, (k / count) * belt.long + clock * 0.38);
    const [x, y] = onMapOf(u, p.a, p.b);
    const o = s.at(x, y, p.da * u.ux - p.db * u.uy, p.da * u.uy + p.db * u.ux, 0.98);
    o.round(0, 0, 0.21, [0, 0.05], PLATES[(k * 3) % PLATES.length] as Colour);
    for (const b of [-0.08, 0.08]) {
      o.box([-0.12, 0.12], [b - 0.055, b + 0.055], [0.05, 0.12], [250, 250, 244]);
      o.box(
        [-0.12, 0.12],
        [b - 0.05, b + 0.05],
        [0.12, 0.17],
        TOPS[(k * 2) % TOPS.length] as Colour,
      );
    }
  }
}

const grow = (r: Rect, by_: number): Rect => ({
  a0: r.a0 - by_,
  a1: r.a1 + by_,
  b0: r.b0 - by_,
  b1: r.b1 + by_,
});

/**
 * The rest of the building, as dark blocks: other shops, stairs, whatever is not for you. `beside`: the shops next door that you
 * look into, so there it is not dark.
 */
export function restSolids(
  inside: Inside,
  beside: readonly Inside[],
  design: number,
  ground: number,
): Solids {
  const s = new Solids(() => ground);
  const { house, mall } = inside.unit;
  // A safehouse is not in its building, but below it.
  if (mall?.den) return s;
  s.at(house.x, house.y, house.ux, house.uy);
  // Two corners of a shop, from the middle of the building. It can be on any side of it.
  const floors = [inside, ...beside].map(({ unit, room }): Rect => {
    const spot = (a: number, b: number) => {
      const [x, y] = onMapOf(unit, a, b);
      const [dx, dy] = [x - house.x, y - house.y];
      return [dx * house.ux + dy * house.uy, dy * house.ux - dx * house.uy] as const;
    };
    const [p, q] = [spot(0, 0), spot(room.wide, room.deep)];
    return {
      ...{ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]) },
      ...{ b0: Math.min(p[1], q[1]), b1: Math.max(p[1], q[1]) },
    };
  });
  // Between two shops without a wall between them nothing is left either: see `Stands.hollow`.
  const least = beside.length > 0 ? STRIP : 0.25;
  let blocks = (DESIGNS[design]?.parts ?? [])
    .filter((p) => p.z0 <= 0 && !p.low && !(p.from && house.height < p.from))
    .map(
      (p): Rect => ({
        ...{ a0: (p.x0 - 0.5) * house.width, a1: (p.x1 - 0.5) * house.width },
        ...{ b0: (p.y0 - 0.5) * house.depth, b1: (p.y1 - 0.5) * house.depth },
      }),
    );
  for (const f of floors) {
    blocks = blocks.flatMap((r) => {
      const { a0, a1, b0, b1 } = r;
      if (a1 <= f.a0 + 0.05 || a0 >= f.a1 - 0.05) return [r];
      if (b1 <= f.b0 + 0.05 || b0 >= f.b1 - 0.05) return [r];
      // What is left of it on the four sides of the shop.
      const mid = { a0: Math.max(a0, f.a0), a1: Math.min(a1, f.a1) };
      return [
        { a0, a1: f.a0, b0, b1 },
        { a0: f.a1, a1, b0, b1 },
        { ...mid, b0: f.b1, b1 },
        { ...mid, b0, b1: f.b0 },
      ];
    });
  }
  for (const { a0, a1, b0, b1 } of blocks) {
    if (a1 - a0 < least || b1 - b0 < least) continue;
    s.box([a0, a1], [b0, b1], [0, REST], DARK);
    s.box([a0 + 0.2, a1 - 0.2], [b0 + 0.2, b1 - 0.2], [REST, REST + 0.05], [42, 38, 54]);
  }
  return s;
}

const TURNS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

function thing(s: Solids, u: Unit, t: Placed, clock: number) {
  const [x, y] = onMapOf(u, (t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2);
  const [da, db] = TURNS[t.turn];
  const [dx, dy] = [da * u.ux - db * u.uy, da * u.uy + db * u.ux];
  const size: [number, number] =
    t.turn % 2 === 0 ? [t.a1 - t.a0, t.b1 - t.b0] : [t.b1 - t.b0, t.a1 - t.a0];
  drawThing(t.thing, s.at(x, y, dx, dy, 0.05), size, t.dice, u.kind.tones, t.tone, clock);
}

/** The moving steps of an escalator, on both halves: one goes up and the other comes down. */
function steps(s: Solids, u: Unit, l: Lift, clock: number) {
  const up = l.to > (u.mall?.level ?? 0);
  const mid = l.b - l.da * LIFT.lane;
  const [x, y] = onMapOf(u, l.a + l.da * 0.5, mid);
  const o = s.at(x, y, l.da * u.ux, l.da * u.uy);
  const each = 0.5;
  for (const half of [1, -1]) {
    // Stairs stand still.
    const go = l.stairs ? 0 : (((clock * 1.5 * half) % each) + each) % each;
    // The half you take lies on the side the mat is on.
    const b = half * LIFT.lane;
    for (let a = go; a < LIFT.long - 0.05; a += each) {
      const part = a / LIFT.long;
      // Up it climbs and stays light. Down it sinks away in the dark.
      const k = up ? 1 - part * 0.35 : 1 - part * 0.85;
      const z = up ? part * LIFT.high : 0.05;
      const c: Colour = l.stairs ? [176 * k, 128 * k, 92 * k] : [132 * k, 134 * k, 150 * k];
      const end = Math.min(LIFT.long, a + each * 0.86);
      o.box([a, end], [b - 0.78, b + 0.78], [Math.max(0, z - 0.3), z + 0.06], c);
      o.box(
        [end - 0.07, end],
        [b - 0.78, b + 0.78],
        [z + 0.06, z + 0.08],
        [230 * k, 200 * k, 80 * k],
      );
    }
  }
}

const PANE: Colour = [176, 222, 236];
/** Pieces of glass that stay: along the frame of a broken pane, and on the floor on both sides of it. */
function shards(s: Solids, x: number, y: number, dx: number, dy: number, long: number, z: number) {
  const o = s.at(x, y, dx, dy, z);
  const dice = (k: number) => {
    const v = Math.sin(x * 12.9 + y * 78.2 + k * 37.7) * 43758.5;
    return v - Math.floor(v);
  };
  const count = Math.round(long * 7);
  for (let k = 0; k < count; k++) {
    const a = (dice(k) - 0.5) * long;
    const b = (dice(k + 50) - 0.5) * 2.3;
    const r = 0.04 + dice(k + 99) * 0.09;
    const c: Colour = dice(k + 150) < 0.4 ? [226, 246, 252] : [150, 196, 212];
    o.box([a - r, a + r], [b - r * 0.7, b + r * 0.7], [0.05, 0.08], c);
  }
}
/** What an explosion on the street blew in through this window (feedback 273): most of it close by, and a few pieces far in. */
function blown(s: Solids, u: Unit, w: Rect, flat: boolean, far: number) {
  const seed = (w.a0 + u.x) * 12.9 + (w.b0 + u.y) * 78.2;
  const dice = (k: number) => {
    const v = Math.sin(seed + k * 37.7) * 43758.5;
    return v - Math.floor(v);
  };
  const long = flat ? w.a1 - w.a0 : w.b1 - w.b0;
  // Away from the outside it is in.
  const way = flat ? (w.b0 < u.deep / 2 ? 1 : -1) : w.a0 < u.wide / 2 ? 1 : -1;
  const [a, b] = [(w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2];
  const box = boxesIn(s, u);
  for (let k = 0; k < Math.min(70, long * far * 3); k++) {
    const d = 0.4 + dice(k) ** 1.6 * far;
    const along = (dice(k + 200) - 0.5) * (long + d * 0.6);
    const [ga, gb] = flat ? [a + along, b + d * way] : [a + d * way, b + along];
    const r = 0.05 + dice(k + 400) * 0.1;
    const edge = WALL + r;
    if (ga < edge || ga > u.wide - edge || gb < edge || gb > u.deep - edge) continue;
    const c: Colour = dice(k + 600) < 0.45 ? [226, 246, 252] : [150, 196, 212];
    box({ a0: ga - r, a1: ga + r, b0: gb - r * 0.7, b1: gb + r * 0.7 }, [0.05, 0.08], c);
  }
}
/** The windows of the shops: glass on a low wall, so you see who comes, or what is left of it. */
function panes(s: Solids, inside: Inside, seen: (x: number, y: number) => boolean) {
  const { unit: u, room, strewn } = inside;
  for (const w of room.walls) {
    if (!w.glass) continue;
    const [x, y] = onMapOf(u, (w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2);
    if (!seen(x, y)) continue;
    const flat = w.a1 - w.a0 > w.b1 - w.b0;
    const [dx, dy] = flat ? [u.ux, u.uy] : [-u.uy, u.ux];
    const long = flat ? w.a1 - w.a0 : w.b1 - w.b0;
    const [half, thick] = [long / 2, (flat ? w.b1 - w.b0 : w.a1 - w.a0) / 2];
    const tone = w.tone ?? u.kind.wall;
    const o = s.at(x, y, dx, dy);
    // The posts on both sides of it stay.
    for (const a of [-half, half - 0.12])
      o.box([a, a + 0.12], [-thick, thick], [0, HIGH], by(tone, 1.25));
    if (!inside.isBroken(w)) {
      o.box([-half, half], [-thick, thick], [0, 0.8], by(tone, 1));
      o.box([-half, half], [-0.05, 0.05], [0.8, 0.9], PANE, PATTERN.light);
      continue;
    }
    // A step to get over, with teeth of glass in it.
    o.box([-half, half], [-thick, thick], [0, 0.14], by(tone, 0.8));
    for (let a = -half + 0.2; a < half - 0.2; a += 0.34) {
      const high = 0.16 + Math.abs(Math.sin(a * 9 + x)) * 0.22;
      o.box([a - 0.05, a + 0.05], [-0.03, 0.03], [0.14, high], PANE, PATTERN.light);
    }
    shards(s, x, y, dx, dy, long, 0);
    const outer = w.a0 < 0.05 || w.b0 < 0.05 || w.a1 > u.wide - 0.05 || w.b1 > u.deep - 0.05;
    if (outer && strewn > 0) blown(s, u, w, flat, strewn);
  }
}
/**
 * The same from the street: dark holes in the front of the building, with stones before them where a wall was. The rest of it
 * is not there then.
 */
export function drawHoles(s: Solids, u: Unit, broken: readonly Piece[]) {
  for (const w of broken) {
    if (!w.outer || (w.pane && u.mall)) continue;
    const flat = w.a1 - w.a0 > w.b1 - w.b0;
    const [mid, across] = [(w.a0 + w.a1) / 2, (w.b0 + w.b1) / 2];
    // The spot on the outside of that wall.
    const out = flat ? [mid, w.b0 < 1 ? 0 : u.deep] : [w.a0 < 1 ? 0 : u.wide, across];
    const [x, y] = onMapOf(u, out[0] as number, out[1] as number);
    const [dx, dy] = flat ? [u.ux, u.uy] : [-u.uy, u.ux];
    const half = (flat ? w.a1 - w.a0 : w.b1 - w.b0) / 2;
    const o = s.at(x, y, dx, dy);
    if (!w.pane) {
      o.box([-half - 0.02, half + 0.02], [-0.2, 0.2], [0, 2.5 + (mid % 0.4)], [20, 17, 28]);
      continue;
    }
    o.box([-half, half], [-0.16, 0.16], [0.15, 2.3], [20, 17, 28]);
    for (let a = -half + 0.15; a < half; a += 0.3) {
      const high = 0.2 + Math.abs(Math.sin(a * 9 + x)) * 0.35;
      o.box([a - 0.06, a + 0.06], [-0.2, 0.2], [0.15, 0.15 + high], PANE);
      o.box([a - 0.05, a + 0.05], [-0.2, 0.2], [2.3 - high, 2.3], PANE);
    }
    shards(s, x, y, dx, dy, half * 2, 0.02);
  }
  const walls = broken.filter((p) => p.outer && !p.pane);
  if (walls.length > 0) rubble(s, u, walls);
}

/** How somebody in a shop or a station is drawn now. */
export function stateIn({ down, v, pose, up, rush, look, duty }: Person): Pose["state"] {
  if (down > 0) return "lie";
  if (up) return "surrender";
  // Hands in cuffs stay on the back, also on the way.
  if (pose === "cuffs") return pose;
  if (v > 0.1) return v <= 2.5 ? "walk" : rush > 0 && !duty ? fleeOf(look) : "run";
  return pose && pose !== "gone" ? pose : "stand";
}

/** Seconds of one blow with a stick. */
const SWINGS = 0.4;
/** What who fights in there has in their hands, or the stick of a guard of a hospital who goes after somebody (feedback 268). */
function stickOf({ duty, down, nerve }: Person): Pick<Pose, "tool" | "blow"> {
  if (nerve?.does === "fights" && down <= 0) {
    const { tool, side } = nerve;
    const on = nerve.swung / SWINGS;
    return { tool, blow: on < 1 ? { part: on, side } : null };
  }
  if (duty?.crew.who !== "guard" || duty.hunts <= 0 || down > 0) return {};
  const part = duty.swung / SWINGS;
  return { tool: "bat", blow: part < 1 ? { part, side: 1 } : null };
}

const [PEE, FOAM]: [Colour, Colour] = [
  [255, 196, 34],
  [255, 226, 120],
];
/** From somebody before a toilet into the bowl, `far` metres on, with drops that jump up from it (feedback 174). */
function stream(s: Solids, p: Pick<Pose, "x" | "y" | "dx" | "dy">, far: number, clock: number) {
  const o = s.at(p.x, p.y, p.dx, p.dy, 0.05);
  const [from, z0, z1, parts] = [0.2, 0.8, 0.44, 9];
  // Nobody holds it perfectly still.
  const sway = Math.sin(clock * 1.7) * 0.05;
  const at = (t: number): [number, number, number] => [
    from + (far - from) * t,
    sway * t,
    z0 + 0.34 * t - (z0 + 0.34 - z1) * t * t,
  ];
  for (let k = 0; k < parts; k++) {
    // Thicker and thinner pieces run along it, so you see that it flows.
    const run = (k / parts - clock * 2.4) % 1;
    const thick = 0.07 + 0.04 * Math.abs(Math.sin(run * Math.PI * 3));
    o.beam(at(k / parts), at((k + 1) / parts), thick, PEE, PATTERN.light);
  }
  for (let k = 0; k < 4; k++) {
    const t = (clock * 2.6 + k * 0.25) % 1;
    const angle = k * 1.9 + Math.floor(clock * 2.6 + k * 0.25) * 2.4;
    const [a, b] = [far + Math.cos(angle) * t * 0.16, sway + Math.sin(angle) * t * 0.16];
    const z = z1 + t * 0.5 - t * t * 0.5;
    o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [z, z + 0.05], FOAM, PATTERN.light);
  }
}

/** What moves: the people, and things like televisions and a toy train. */
export function drawInside(
  s: Solids,
  inside: Inside,
  clock: number,
  /** Whether a spot is close enough to the screen. */
  seen: (x: number, y: number) => boolean,
  /** For who was hit just now. */
  mess: Mess | null = null,
  dolls: Dolls | null = null,
) {
  const { unit, room } = inside;
  const lost = lostIn(inside);
  const moving = (u: Unit, things: readonly Placed[], belt?: Belt) => {
    const { gone, holes } = lost(u);
    for (const t of things) {
      if (!MOVES.has(t.thing) || gone(t)) continue;
      if (seen(...onMapOf(u, t.a0, t.b0))) thing(s, u, t, clock);
    }
    const [mid] = belt?.cells ?? [];
    // With a piece out of it no belt runs any more.
    const runs = belt?.cells.every((c) => !holes.some((h) => meets(h, c)));
    if (belt && mid && runs && seen(...onMapOf(u, mid.a0, mid.b0))) plates(s, u, belt, clock);
  };
  if (room.halls) {
    moving(unit, room.halls.things);
    for (const l of room.halls.lifts) steps(s, unit, l, clock);
    roomDoors(s, inside, room.halls.locks ?? []);
    for (const { unit: u, room: own } of room.halls.stalls) moving(u, own.things, own.belt);
  } else moving(unit, room.things, room.belt);
  panes(s, inside, seen);
  for (const p of inside.people) {
    const [x, y] = inside.toMap(p.a, p.b);
    if (!seen(x, y)) continue;
    const [dx, dy] = inside.wayOnMap(p.da, p.db);
    const bowl = inside.relief(p);
    if (bowl) stream(s, { x, y, dx, dy }, Math.hypot(bowl.a - p.a, bowl.b - p.b), clock);
    const state = bowl ? "relief" : stateIn(p);
    const pose = { x, y, dx, dy, z: 0.05, steps: p.steps, pace: p.v, state, clock } as const;
    const doll = dolls?.of(p);
    // Stars for who gets up again soon.
    if (doll) drawDoll(s, p.look, doll, false, doll.asleep && !p.hurt ? clock : null);
    else {
      // An officer who shoots (feedback 197).
      const gun = p.duty && p.duty.aims > 0 && p.down <= 0 ? { tool: "pistol" as const } : {};
      const arms = { ...gun, ...stickOf(p) };
      drawPerson(s, p.look, { ...pose, ...arms, out: p.hurt, flinch: mess?.flinching(p) ?? 0 });
    }
    if (p.burns > 0) flames(s.at(x, y, 1, 0), 0.3, 0.7, clock);
  }
}
