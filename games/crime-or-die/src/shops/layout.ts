/**
 * Furnishes a shop. The way from the door to the till and to the back comes first and is kept free; what
 * is for sale stands beside it, so nothing can ever block it. Everything lies on a grid of half a metre.
 * Pure, and fast enough to do when somebody walks up to the door.
 */
import { Rng } from "../map/index";
import { type Belt, beltIn } from "./belt";
import { casinoFloor, guardPosts, type Tables } from "./casino";
import { DINING_TABLES, dine, diningOf, KITCHEN } from "./dining";
import type { Fixture, Rgb, ShopKind } from "./kinds";
import { THING_SIZE, type ThingName } from "./kinds";
import type { Halls } from "./mall";
import { putTastings, tastingsOf } from "./samples";
import type { Unit } from "./units";

/** Which way the front of a thing looks: 0 the street, 1 the right, 2 the back, 3 the left. */
export type Turn = 0 | 1 | 2 | 3;
/** A rectangle in the shop: `a` metres along the front from the left, `b` metres inwards. */
export interface Rect {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}
/** A wall of a shop. With `glass` it is a pane of its window, by that name, and it can break. */
export interface Side extends Rect {
  glass?: string;
  /** The colour of the shop it belongs to. */
  tone?: Rgb;
  /** The big door of a warehouse, as long as it is shut. */
  gate?: boolean;
  /** Round a vault: fire does nothing to it. */
  steel?: boolean;
}
export interface Placed extends Rect {
  thing: ThingName;
  turn: Turn;
  high: number;
  dice: number;
  tone: number | undefined;
  /** Stands in the room behind the shop. */
  behind: boolean;
}
export interface Point {
  a: number;
  b: number;
}
/** Somewhere to stand, and what to look at. */
export interface Stand extends Point {
  da: number;
  db: number;
  /** The toilet they came for: the middle of the bowl. They stand in the stall, right before it. */
  uses?: Point;
}
export interface Till extends Rect {
  /** Where a customer pays, and where the one behind it stands. */
  pay: Stand;
  serve: Stand;
  /** In a mall: whose till it is. */
  of?: Unit;
}
export interface Room {
  kind: ShopKind;
  wide: number;
  deep: number;
  /** The middle of the front door, and half its width. */
  door: number;
  half: number;
  /** Where the shop ends and the back room begins, and the middle of the door between them. */
  split: number;
  inner: number;
  walls: Side[];
  counters: Rect[];
  tills: Till[];
  things: Placed[];
  /** Spots where a customer can look at something, all within reach of the door. */
  spots: Stand[];
  grid: Grid;
  /** For a sushi train. */
  belt?: Belt;
  /** For a casino: who works and plays at its tables. For a restaurant: who sits there. */
  tables?: Tables;
  /** For a floor of a mall: its shops, escalators and doors. */
  halls?: Halls;
  /** A counter in a food court: no glass and no door, you stand before it. */
  open?: boolean;
}

export const WALL = 0.3;
export const CELL = 0.5;
export const [FREE, SOLID, KEPT] = [0, 1, 2];

/** Half metres of floor: free, taken, or kept free to walk. */
export class Grid {
  readonly cols: number;
  readonly rows: number;
  /** Where the first cell begins. What is left over goes to both walls. */
  readonly a0: number;
  readonly b0 = WALL;
  readonly cells: Uint8Array;
  constructor(wide: number, deep: number) {
    this.cols = Math.floor((wide - 2 * WALL) / CELL + 1e-6);
    this.rows = Math.floor((deep - 2 * WALL) / CELL + 1e-6);
    this.a0 = (wide - this.cols * CELL) / 2;
    this.cells = new Uint8Array(this.cols * this.rows);
  }
  at(i: number, j: number): number {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return SOLID;
    return this.cells[j * this.cols + i] as number;
  }
  set(i: number, j: number, value: number) {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return;
    this.cells[j * this.cols + i] = value;
  }
  /** True when every cell of a rectangle passes. Outside the shop is solid. */
  all(i0: number, j0: number, i1: number, j1: number, ok: (cell: number) => boolean): boolean {
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) if (!ok(this.at(i, j))) return false;
    return true;
  }
  fill(i0: number, j0: number, i1: number, j1: number, value: number, over = true) {
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) if (over || this.at(i, j) === FREE) this.set(i, j, value);
    }
  }
  col = (a: number) => Math.floor((a - this.a0) / CELL + 1e-6);
  row = (b: number) => Math.floor((b - this.b0) / CELL + 1e-6);
  /** Whether nothing stands on this spot. */
  isOpen = (a: number, b: number) => this.at(this.col(a), this.row(b)) !== SOLID;
  /** The middle of a cell in metres. */
  a = (i: number) => this.a0 + (i + 0.5) * CELL;
  b = (j: number) => this.b0 + (j + 0.5) * CELL;

  /**
   * The shortest way over free floor for somebody a metre wide, as spots between two cells. `null` when
   * there is none. It begins and ends beside who goes and where to, as close as there is room. `clear`: whether nothing
   * stands between two spots, or that could be on the other side of a wall.
   */
  path(
    from: Point,
    to: Point,
    clear: (p: Point, q: Point) => boolean = () => true,
  ): Point[] | null {
    const [start, goal] = [this.beside(from, clear), this.beside(to, clear)];
    if (!start || !goal) return null;
    return this.search(start, (i, j) => i === goal[0] && j === goal[1]);
  }
  /** The same to the first spot that is good enough, whichever they get to first. */
  pathTo(from: Point, good: (p: Point) => boolean): Point[] | null {
    const start = this.beside(from, () => true);
    return start && this.search(start, (i, j) => good(this.corner(i, j)));
  }
  /** Where four cells meet: somebody a metre wide stands there when all four are free. */
  private corner = (i: number, j: number): Point => ({
    a: this.a0 + i * CELL,
    b: this.b0 + j * CELL,
  });
  private isFree(i: number, j: number): boolean {
    return (
      this.at(i - 1, j - 1) !== SOLID &&
      this.at(i, j - 1) !== SOLID &&
      this.at(i - 1, j) !== SOLID &&
      this.at(i, j) !== SOLID
    );
  }
  /** The closest one of those to a spot. Null: something stands in between. */
  private beside(p: Point, clear: (p: Point, q: Point) => boolean): [number, number] | null {
    const { cols, rows } = this;
    const node: [number, number] = [
      Math.max(1, Math.min(cols - 1, Math.round((p.a - this.a0) / CELL))),
      Math.max(1, Math.min(rows - 1, Math.round((p.b - this.b0) / CELL))),
    ];
    const at = this.closest(node, (i, j) => this.isFree(i, j) && clear(p, this.corner(i, j)));
    return clear(p, this.corner(...at)) ? at : null;
  }
  /** Further and further from a spot, until one is what they look for. The way there, or null. */
  private search(
    [si, sj]: [number, number],
    isGoal: (i: number, j: number) => boolean,
  ): Point[] | null {
    const { cols, rows } = this;
    const width = cols + 1;
    const came = new Int32Array(width * (rows + 1)).fill(-1);
    const start = sj * width + si;
    came[start] = start;
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const n = queue[head] as number;
      const [i, j] = [n % width, Math.floor(n / width)];
      if (isGoal(i, j)) {
        const out: Point[] = [];
        for (let k = n; ; k = came[k] as number) {
          out.push(this.corner(k % width, Math.floor(k / width)));
          if (k === start) return out.reverse();
        }
      }
      for (const [di, dj] of STEPS) {
        const m = (j + dj) * width + i + di;
        if (i + di < 1 || j + dj < 1 || i + di >= cols || j + dj >= rows) continue;
        if (came[m] !== -1 || !this.isFree(i + di, j + dj)) continue;
        came[m] = n;
        queue.push(m);
      }
    }
    return null;
  }
  /** The free spot closest to one that may be taken. */
  private closest(
    [i, j]: [number, number],
    open: (i: number, j: number) => boolean,
  ): [number, number] {
    for (let r = 0; r < 5; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          if (open(i + di, j + dj)) return [i + di, j + dj];
        }
      }
    }
    return [i, j];
  }

  /** Every cell somebody a metre wide can reach. */
  reach(from: Point): Uint8Array {
    const { cols, rows } = this;
    const seen = new Uint8Array(cols * rows);
    const open = (i: number, j: number) => this.at(i, j) !== SOLID;
    const wideEnough = (i: number, j: number) =>
      open(i, j) && open(i + 1, j) && open(i, j + 1) && open(i + 1, j + 1);
    const [si, sj] = this.closest([this.col(from.a), this.row(from.b)], wideEnough);
    const queue = [sj * cols + si];
    const done = new Uint8Array(cols * rows);
    if (wideEnough(si, sj)) done[queue[0] as number] = 1;
    else queue.length = 0;
    for (let head = 0; head < queue.length; head++) {
      const n = queue[head] as number;
      const [i, j] = [n % cols, Math.floor(n / cols)];
      for (const [di, dj] of FOUR) seen[(j + dj) * cols + i + di] = 1;
      for (const [di, dj] of STEPS) {
        const [p, q] = [i + di, j + dj];
        if (p < 0 || q < 0 || p >= cols - 1 || q >= rows - 1) continue;
        const m = q * cols + p;
        if (done[m] || !wideEnough(p, q)) continue;
        done[m] = 1;
        queue.push(m);
      }
    }
    return seen;
  }
}
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const FOUR = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

/** How many of these are in the room. */
const countOf = (room: Room, names: readonly ThingName[]) =>
  room.things.filter((t) => names.includes(t.thing)).length;

/** Furnishes one shop. The same numbers always give the same room. */
export function layoutOf(kind: ShopKind, wide: number, deep: number, seed: number): Room {
  const front = doorOf(kind, wide, seed);
  // Now and then the dice make a room where the way is blocked. Then they are thrown again.
  let [spare, most] = [null as Room | null, -1];
  const tries = kind.things.some((f) => f.same) ? 30 : 8;
  for (let k = 0; k < tries; k++) {
    const room = attempt(kind, wide, deep, front, new Rng(seed, 2, k), 1);
    if (!passes(room)) continue;
    // The same when something that has to be there did not fit. If it never does, then the one that has the most of it.
    const has = kind.things.filter(({ same, least = 1 }) => !same || countOf(room, same) >= least);
    if (has.length === kind.things.length) return room;
    if (has.length > most) [spare, most] = [room, has.length];
  }
  if (spare) return spare;
  return attempt(kind, wide, deep, front, new Rng(seed, 2, 99), 0);
}

export interface Front {
  /** The middle of the door, and half its width. */
  door: number;
  half: number;
  /** The plan the other way round. */
  mirror: boolean;
}
/** Where the door is. The street shows it long before anybody needs the room behind it. */
export function doorOf(kind: ShopKind, wide: number, seed: number): Front {
  const rng = new Rng(seed, 3);
  const mirror = rng.next() < 0.5;
  const half = wide > 24 ? 1.8 : 1.2;
  const share = kind.till === "side" ? 0.72 : ([0.26, 0.5, 0.74][rng.int(3)] as number);
  const edge = half + WALL + 0.5;
  const door = Math.min(wide - edge, Math.max(edge, wide * (mirror ? 1 - share : share)));
  return { door, half, mirror };
}

/** Can everybody get where they have to be? */
export function passes(room: Room): boolean {
  const { grid } = room;
  const seen = grid.reach({ a: room.door, b: 1.2 });
  const there = (p: Point) => {
    const [i, j] = [grid.col(p.a), grid.row(p.b)];
    for (const [di, dj] of [[0, 0], ...STEPS] as const) {
      if (seen[(j + dj) * grid.cols + i + di]) return true;
    }
    return false;
  };
  if (!room.tills.every((t) => there(t.pay))) return false;
  return room.split >= room.deep || there({ a: room.inner, b: room.split - 0.7 });
}

export class Furnisher {
  readonly things: Placed[] = [];
  readonly grid: Grid;
  constructor(
    readonly room: Room,
    readonly rng: Rng,
  ) {
    this.grid = room.grid;
  }

  /** Puts a thing on the grid when the floor is free, and in front of it too. */
  try(
    f: Fixture,
    i: number,
    j: number,
    turn: Turn,
    clear: { front: number; round: number },
    keep = false,
  ): boolean {
    const { grid } = this;
    const [long, deep, high] = THING_SIZE[f.thing];
    const [w, d] = turn % 2 === 0 ? [long, deep] : [deep, long];
    const [n, m] = [Math.round(w / CELL), Math.round(d / CELL)];
    if (!grid.all(i, j, i + n, j + m, (c) => c === FREE || (keep && c === KEPT))) return false;
    const { front, round } = clear;
    if (round > 0) {
      const notSolid = (c: number) => c !== SOLID;
      if (!grid.all(i - round, j - round, i + n + round, j + m + round, notSolid)) return false;
    }
    if (front > 0) {
      const strip = (
        [
          [i, j - front, i + n, j],
          [i + n, j, i + n + front, j + m],
          [i, j + m, i + n, j + m + front],
          [i - front, j, i, j + m],
        ] as const
      )[turn];
      if (!grid.all(...strip, (c) => c !== SOLID)) return false;
      grid.fill(...strip, KEPT, false);
    }
    grid.fill(i, j, i + n, j + m, SOLID);
    const [a0, b0] = [grid.a0 + i * CELL, grid.b0 + j * CELL];
    this.things.push({
      thing: f.thing,
      turn,
      a0,
      a1: a0 + w,
      b0,
      b1: b0 + d,
      high,
      dice: this.rng.next(),
      tone: f.tone,
      behind: b0 > this.room.split,
    });
    return true;
  }
}

function attempt(
  kind: ShopKind,
  wide: number,
  deep: number,
  { door, half, mirror }: Front,
  rng: Rng,
  busy: number,
): Room {
  const grid = new Grid(wide, deep);
  const snap = (v: number) => WALL + Math.round((v - WALL) / CELL) * CELL;
  // Without room for it there is nothing behind the shop.
  const plan = busy > 0 && !kind.belt ? diningOf(kind) : null;
  const behind = rng.range(...kind.back);
  const want = snap(plan ? Math.min(KITCHEN.back, behind) : behind);
  // An oven needs more room round it than a coffee machine.
  const cooks = kind.things.some((t) => t.rule === "kitchen");
  const least = cooks ? KITCHEN.oven : KITCHEN.staff;
  const staffRoom = plan ? Math.min(least, kind.staffRoom) : kind.staffRoom;
  const split = deep - want > Math.max(6, deep * 0.45) ? snap(deep - want) : deep;
  const room: Room = {
    kind,
    wide,
    deep,
    door,
    half,
    split,
    inner: 0,
    walls: [],
    counters: [],
    tills: [],
    things: [],
    spots: [],
    grid,
  };
  const salesRows = grid.row(split);
  const cell = (r: Rect): [number, number, number, number] => [
    grid.col(r.a0 + 0.01),
    grid.row(r.b0 + 0.01),
    grid.col(r.a1 - 0.01) + 1,
    grid.row(r.b1 - 0.01) + 1,
  ];
  const f = new Furnisher(room, rng);
  room.things = f.things;

  // 1. The counter.
  const counter = (r: Rect, taken = r) => {
    room.counters.push(r);
    grid.fill(...cell(taken), SOLID);
  };
  /** Where the staff walks, so nothing else goes there. */
  let staff: Rect = { a0: 0, a1: 0, b0: 0, b1: 0 };
  let staffTurn: Turn = 0;
  if (kind.till === "back") {
    const b1 = snap(split - Math.min(staffRoom, split * 0.4));
    const gap = 1.5;
    const [l, r] = mirror ? [grid.a0 + gap, wide - grid.a0] : [grid.a0, wide - grid.a0 - gap];
    const [a0, a1] = [snapA(grid, l), snapA(grid, r)];
    counter({ a0, a1, b0: b1 - 1, b1 });
    staff = { a0: grid.a0, a1: wide - grid.a0, b0: b1, b1: split };
    // Every till has a way to it, and a dining room has better use for that floor.
    const many = plan ? 1 : Math.max(1, Math.min(3, Math.round((a1 - a0) / 8)));
    const behind = Math.min(0.8, (split - b1) / 2);
    for (let k = 0; k < many; k++) {
      const a = a0 + ((a1 - a0) * (k + 0.5)) / many;
      room.tills.push({
        a0: a - 0.4,
        a1: a + 0.4,
        b0: b1 - 0.9,
        b1: b1 - 0.1,
        pay: { a, b: b1 - 1.6, da: 0, db: 1 },
        serve: { a, b: b1 + behind, da: 0, db: -1 },
      });
    }
  } else if (kind.till === "side") {
    // Along the side away from the door, so you see it as soon as you come in.
    const long = Math.max(2.5, Math.min(split * 0.55, 9));
    const from = WALL + 1.5;
    const [s0, s1] = [grid.a0, grid.a0 + kind.staffRoom];
    const [c0, c1] = [snapA(grid, s1), snapA(grid, s1) + 1];
    const r = turnRound({ a0: c0, a1: c1, b0: snap(from), b1: snap(from + long) }, wide, mirror);
    counter(r);
    staff = turnRound({ a0: s0, a1: c0, b0: WALL, b1: snap(from + long) }, wide, mirror);
    staffTurn = mirror ? 3 : 1;
    const way = mirror ? -1 : 1;
    const b = snap(from) + Math.min(1.5, long / 2);
    const mid = (r.a0 + r.a1) / 2;
    room.tills.push({
      a0: mid - 0.4,
      a1: mid + 0.4,
      b0: b - 0.4,
      b1: b + 0.4,
      pay: { a: mid + way * 1.1, b, da: -way, db: 0 },
      serve: { a: mid - way * (0.5 + kind.staffRoom / 2), b, da: way, db: 0 },
    });
  } else {
    // A row of tills across the front. You come in on one side of them.
    const count = Math.max(1, Math.min(9, Math.floor((wide - 9) / 3.4)));
    const left = room.door > wide / 2;
    for (let k = 0; k < count; k++) {
      const a = snapA(grid, left ? grid.a0 + 2 + k * 3 : wide - grid.a0 - 3 - k * 3);
      const r = { a0: a, a1: a + 1, b0: snap(3.3), b1: snap(6.3) };
      if (Math.abs(a + 0.5 - room.door) < half + 1.5) continue;
      counter(r);
      room.tills.push({
        a0: a + 0.1,
        a1: a + 0.9,
        b0: r.b0 + 0.6,
        b1: r.b0 + 1.4,
        pay: { a: a + 1.6, b: r.b0 + 1, da: -1, db: 0 },
        serve: { a: a - 0.5, b: r.b0 + 1, da: 1, db: 0 },
      });
      grid.fill(...cell({ a0: a - 1, a1: a + 2, b0: r.b0 - 1, b1: r.b1 + 1 }), KEPT, false);
    }
  }

  // In a sushi train the belt goes in the middle, and everybody walks round it.
  if (kind.belt) {
    const end = kind.till === "back" ? staff.b0 - 1 : split;
    const free = { a0: grid.a0 + 2, a1: wide - grid.a0 - 2, b0: WALL + 3, b1: end - 2.4 };
    const belt = beltIn({ ...free, a0: snapA(grid, free.a0), b1: snap(free.b1) }, rng);
    if (belt) {
      room.belt = belt;
      for (const c of belt.cells) grid.fill(...cell(c), SOLID);
    }
  }

  // 2. The wall to the back room, with a door on the side of the staff.
  if (split < deep) {
    const side = kind.till === "back" ? (mirror ? 0.3 : 0.7) : rng.range(0.25, 0.75);
    room.inner = snapA(grid, wide * side);
    grid.fill(0, salesRows, grid.cols, salesRows + 1, SOLID);
    const g = grid.col(room.inner);
    grid.fill(g - 2, salesRows, g + 2, salesRows + 1, KEPT);
    room.walls.push(
      { a0: WALL, a1: room.inner - 1, b0: split, b1: split + CELL },
      { a0: room.inner + 1, a1: wide - WALL, b0: split, b1: split + CELL },
    );
  } else room.inner = wide / 2;
  shell(room);

  // The tables of a casino come before the way, which goes round them.
  if (kind.casino && busy > 0) {
    room.tables = casinoFloor(
      f,
      kind.casino,
      door,
      kind.till === "back" ? grid.row(staff.b0 - 1) : salesRows,
    );
  }

  // 3. The way: from the door to every till and to the back, wide enough for two.
  const keep = (p: Point, r: number) => {
    const [i, j] = [grid.col(p.a), grid.row(p.b)];
    grid.fill(i - r, j - r, i + r + 1, j + r + 1, KEPT, false);
  };
  const enter = { a: room.door, b: 1 };
  grid.fill(
    ...cell({ a0: room.door - half, a1: room.door + half, b0: WALL, b1: 2.3 }),
    KEPT,
    false,
  );
  const walk = (from: Point, to: Point) => {
    for (const p of grid.path(from, to) ?? []) keep(p, 1);
  };
  for (const t of room.tills) walk(enter, t.pay);
  if (split < deep) {
    const inside = { a: room.inner, b: Math.min(deep - 1, split + 1.6) };
    walk(room.tills[0]?.pay ?? enter, { a: room.inner, b: split - 0.8 });
    walk({ a: room.inner, b: split - 0.8 }, inside);
  }
  if (kind.till === "back") {
    // The flap at the end of the counter, and the aisle of the staff.
    const g = mirror ? grid.a0 : wide - grid.a0 - 1.5;
    const [b0, b1] = [staff.b0 - 1.5, staff.b0 + 1];
    grid.fill(...cell({ a0: g, a1: g + 1.5, b0, b1 }), KEPT, false);
    grid.fill(...cell({ ...staff, b1: staff.b0 + 1 }), KEPT, false);
  } else if (kind.till === "side") {
    // Next to the counter they walk. What is left is for what stands against the wall.
    const [a0, a1] = mirror ? [staff.a0, staff.a0 + 1] : [staff.a1 - 1, staff.a1];
    grid.fill(...cell({ a0, a1, b0: staff.b0, b1: staff.b1 + 1 }), KEPT, false);
    grid.fill(...cell({ ...staff, b0: staff.b1, b1: staff.b1 + 1 }), KEPT, false);
  }

  // 4. What stands there, in the order of the list.
  const sales = { j0: 0, j1: kind.till === "back" ? grid.row(staff.b0 - 1) : salesRows };
  for (const thing of kind.things) {
    if (busy === 0 && thing.rule !== "wall" && thing.rule !== "staff") continue;
    if (plan && DINING_TABLES.has(thing.thing)) continue;
    // Along those walls stand tables.
    if (plan?.wall && thing.thing === "highbar") continue;
    furnish(f, thing, sales, staff, staffTurn, salesRows, cell);
  }
  // The tables of a place where you eat take the floor that is left.
  if (plan) room.tables = { rugs: [], dealers: [], players: dine(f, plan, sales.j1) };
  // Its guards stand where nothing else does.
  if (kind.casino && room.tables) {
    room.tables.guards = guardPosts(grid, door, half, sales.j1);
  }
  // Whoever comes for the belt sits down at it.
  room.spots = room.belt ? room.belt.stools : lookSpots(room);
  // With nothing to look at everybody stands in line.
  if (room.spots.length === 0) room.spots = room.tills.map((t) => t.pay);
  return room;
}

const snapA = (g: Grid, a: number) => g.a0 + Math.round((a - g.a0) / CELL) * CELL;
const turnRound = (r: Rect, wide: number, mirror: boolean): Rect =>
  mirror ? { a0: wide - r.a1, a1: wide - r.a0, b0: r.b0, b1: r.b1 } : r;

/** Metres a pane of a shop window is wide at most. Shorter pieces than the second one are wall. */
const [PANE, NO_PANE] = [3.2, 0.7];
/** A piece of wall as a window of panes next to each other, named from `name` on. */
export function panesOf(r: Rect, name: string, tone: Rgb): Side[] {
  const flat = r.a1 - r.a0 > r.b1 - r.b0;
  const long = flat ? r.a1 - r.a0 : r.b1 - r.b0;
  if (long < NO_PANE) return long > 0.01 ? [r] : [];
  const count = Math.ceil(long / PANE);
  return Array.from({ length: count }, (_, k): Side => {
    const [from, to] = [(long * k) / count, (long * (k + 1)) / count];
    const own = flat
      ? { a0: r.a0 + from, a1: r.a0 + to, b0: r.b0, b1: r.b1 }
      : { a0: r.a0, a1: r.a1, b0: r.b0 + from, b1: r.b0 + to };
    return { ...own, glass: `${name}${k}`, tone };
  });
}

/** The four walls. The front one is glass, with a gap for the door. */
function shell(room: Room) {
  const { wide, deep, door, half } = room;
  const tone = room.kind.wall;
  room.walls.push(
    ...panesOf({ a0: 0, a1: door - half, b0: 0, b1: WALL }, "f", tone),
    ...panesOf({ a0: door + half, a1: wide, b0: 0, b1: WALL }, "g", tone),
    { a0: 0, a1: WALL, b0: WALL, b1: deep - WALL },
    { a0: wide - WALL, a1: wide, b0: WALL, b1: deep - WALL },
    { a0: 0, a1: wide, b0: deep - WALL, b1: deep },
  );
}

function furnish(
  f: Furnisher,
  thing: Fixture,
  sales: { j0: number; j1: number },
  staff: Rect,
  staffTurn: Turn,
  salesRows: number,
  cell: (r: Rect) => [number, number, number, number],
) {
  const { grid, rng } = f;
  const [long, deep] = THING_SIZE[thing.thing];
  const [n, m] = [Math.round(long / CELL), Math.round(deep / CELL)];
  const { cols } = grid;
  const { count, per, same } = thing;
  let wanted = Number.POSITIVE_INFINITY;
  if (count && per) {
    const floor = cols * (sales.j1 - sales.j0) * CELL * CELL;
    wanted = Math.min(count[1], Math.max(count[0], Math.floor(floor / per)));
  } else if (count) wanted = count[0] + rng.int(count[1] - count[0] + 1);
  if (same) wanted -= countOf(f.room, same);
  if (wanted <= 0) return;
  const fill = thing.fill ?? 1;
  let done = 0;
  /** Side by side with their backs to a wall. */
  const along = (sides: Turn[], j0: number, j1: number, front: number) => {
    // Few things are spread over the walls, many begin at a corner.
    const spread = Number.isFinite(wanted);
    for (const turn of shuffle(sides, rng)) {
      const flat = turn % 2 === 0;
      const room = flat ? cols : j1 - j0;
      let at = spread ? rng.int(Math.max(1, room - n)) : 0;
      for (let k = 0; k + n <= room && done < wanted; ) {
        const [i, j] = flat ? [at, turn === 0 ? j1 - m : j0] : [turn === 1 ? 0 : cols - m, j0 + at];
        const fits = at + n <= room;
        const put = fits && rng.next() < fill && f.try(thing, i, j, turn, { front, round: 0 });
        if (put) done++;
        const step = put ? n : 1;
        k += step;
        at = at + step + n > room && spread ? 0 : at + step;
        if (put && spread && rng.next() < 0.55) break;
      }
    }
  };
  const drop = (
    [i0, j0, i1, j1]: [number, number, number, number],
    round: number,
    front: number,
    tries: number,
  ) => {
    for (let k = 0; k < tries && done < wanted; k++) {
      const turn = rng.int(4) as Turn;
      const [w, d] = turn % 2 === 0 ? [n, m] : [m, n];
      const i = i0 + rng.int(Math.max(1, i1 - i0 - w + 1));
      const j = j0 + rng.int(Math.max(1, j1 - j0 - d + 1));
      if (i + w > i1 || j + d > j1) continue;
      if (f.try(thing, i, j, turn, { front, round })) done++;
    }
  };
  switch (thing.rule) {
    case "wall": {
      for (let round = 0; round < (Number.isFinite(wanted) ? 4 : 1) && done < wanted; round++) {
        along([1, 3, ...(f.room.kind.till === "back" ? [] : [0 as Turn])], sales.j0, sales.j1, 2);
      }
      // Under the windows only what is low.
      if (THING_SIZE[thing.thing][2] < 1.3 && done < wanted) along([2], 0, sales.j1, 2);
      return;
    }
    case "staff": {
      if (staffTurn === 0) along([0], grid.row(staff.b0), salesRows, 0);
      else along([staffTurn], 0, grid.row(staff.b1 - 0.01) + 1, 0);
      return;
    }
    case "kitchen": {
      const [i0, , i1] = cell(staff);
      const j = Math.round((grid.row(staff.b0) + 2 + salesRows - 2) / 2 - m / 2);
      for (let i = i0 + 2; i + n <= i1 - 3 && done < wanted; i += n) {
        if (f.try(thing, i, j, 0, { front: 0, round: 1 })) done++;
      }
      return;
    }
    case "corner": {
      const [r, b] = [cols, sales.j1];
      const spots: [number, number, Turn][] = [
        [0, b - m, 0],
        [r - n, b - m, 0],
        [0, 0, 2],
        [r - n, 0, 2],
      ];
      for (const [i, j, turn] of shuffle(spots, rng)) {
        if (done < wanted && f.try(thing, i, j, turn, { front: 1, round: 0 })) done++;
      }
      return;
    }
    case "counter": {
      // On the side of the customers, close to where you pay.
      const pay = f.room.tills[0]?.pay;
      if (!pay) return;
      if (thing.thing === "stool") return stools(f, thing, wanted);
      const [i, j] = [grid.col(pay.a), grid.row(pay.b)];
      for (const r of [6, 10, 16]) {
        drop([Math.max(0, i - r), Math.max(0, j - r), Math.min(cols, i + r), sales.j1], 1, 0, 24);
      }
      return;
    }
    case "back": {
      if (f.room.split >= f.room.deep) return;
      along([0, 1, 3], salesRows + 1, grid.rows, 1);
      drop([0, salesRows + 1, cols, grid.rows], 0, 1, 30);
      return;
    }
    case "tasting":
      return putTastings(f, thing, wanted, sales.j1);
    case "island": {
      // What has to be there looks longer for a place.
      const tries = same ? 150 : Number.isFinite(wanted) ? wanted * 16 : 60;
      return drop([1, 2, cols - 1, sales.j1 - 1], 2, 0, tries);
    }
    case "rows": {
      const aisle = Math.round((thing.aisle ?? 1.5) / CELL);
      const [i0, i1] = [2, cols - 2];
      const [j0, j1] = [f.room.kind.till === "row" ? 14 : 3, sales.j1 - 3];
      const across = thing.across ?? false;
      const [w, d] = across ? [n, m] : [m, n];
      // Pushed to the middle, so the aisles along both walls are the same.
      const pitch = across ? d + aisle : w + aisle;
      const room = across ? j1 - j0 : i1 - i0;
      const lines = Math.floor((room + aisle) / pitch);
      const off = Math.floor((room - (lines * pitch - aisle)) / 2);
      // Big shops have a wide aisle across after every few shelves.
      const run = across ? i1 - i0 : j1 - j0;
      const every = Math.max(1, Math.floor(18 / (across ? w : d)));
      const block = every * (across ? w : d) + 4;
      for (let k = 0; k < lines; k++) {
        for (let t = 0; t < run; ) {
          const at = t % block;
          const size = across ? w : d;
          if (at + size > block - 4 || t + size > run) {
            t += 1;
            if (at + size > block - 4) t += block - at - 1;
            continue;
          }
          const [i, j] = across ? [i0 + t, j0 + off + k * pitch] : [i0 + off + k * pitch, j0 + t];
          if (done >= wanted) return;
          const turn = (across ? (k % 2 === 0 ? 0 : 2) : k % 2 === 0 ? 1 : 3) as Turn;
          if (rng.next() < fill && besides(grid, i, j, w, d, across, aisle)) {
            if (f.try(thing, i, j, turn, { front: 0, round: 0 })) {
              done++;
              t += size;
              continue;
            }
          }
          t += rng.next() < fill ? 1 : size;
        }
      }
    }
  }
}

/** Is there an aisle on both long sides of a shelf? */
function besides(
  g: Grid,
  i: number,
  j: number,
  w: number,
  d: number,
  across: boolean,
  aisle: number,
): boolean {
  const a = Math.min(aisle, 3);
  const ok = (c: number) => c !== SOLID;
  return across
    ? g.all(i, j - a, i + w, j, ok) && g.all(i, j + d, i + w, j + d + a, ok)
    : g.all(i - a, j, i, j + d, ok) && g.all(i + w, j, i + w + a, j + d, ok);
}

/** Stools along the front of the counter, but not where you pay. */
function stools(f: Furnisher, thing: Fixture, wanted: number) {
  const { grid, room } = f;
  const c = room.counters[0];
  const pay = room.tills[0]?.pay;
  if (!c || !pay) return;
  const flat = c.a1 - c.a0 > c.b1 - c.b0;
  const long = flat ? c.a1 - c.a0 : c.b1 - c.b0;
  let done = 0;
  for (let t = 0.5; t < long - 0.5 && done < wanted; t += 1) {
    const p = flat
      ? { a: c.a0 + t, b: c.b0 - 0.25 }
      : { a: pay.da < 0 ? c.a1 + 0.25 : c.a0 - 0.25, b: c.b0 + t };
    if (Math.abs(p.a - pay.a) < 1.3 && Math.abs(p.b - pay.b) < 1.3) continue;
    if (f.try(thing, grid.col(p.a), grid.row(p.b), 0, { front: 0, round: 0 }, true)) done++;
  }
}

function shuffle<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Whether the door of a toilet stands open, by its dice. Behind a closed one somebody else sits. */
export const isFree = (dice: number): boolean => dice < 0.6;
/**
 * Metres from the front of a stall to where somebody stands, and to the middle of the bowl. They stay in the door, or
 * from above you would not see that they hit it.
 */
const STALL = { stand: 0.05, bowl: 0.95 } as const;

/** In front of everything you would look at, where you can get. */
function lookSpots(room: Room): Stand[] {
  const { grid } = room;
  const seen = grid.reach({ a: room.door, b: 1.2 });
  const out: Stand[] = [];
  const there = (a: number, b: number) => {
    const [i, j] = [grid.col(a), grid.row(b)];
    return i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && seen[j * grid.cols + i] === 1;
  };
  const end = room.kind.till === "back" ? (room.counters[0]?.b0 ?? room.split) : room.split;
  for (const t of room.things) {
    // At a stand with free samples they come to the front of it: see below.
    if (t.behind || t.b1 > end || t.thing === "samples") continue;
    const [a, b] = [(t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2];
    const sides = [
      { a, b: t.b0 - 0.5, da: 0, db: 1 },
      { a: t.a1 + 0.5, b, da: -1, db: 0 },
      { a, b: t.b1 + 0.5, da: 0, db: -1 },
      { a: t.a0 - 0.5, b, da: 1, db: 0 },
    ] as const;
    if (t.thing === "stall") {
      // Nobody only looks at a toilet (feedback 174). They go in, if nobody is in there yet.
      const { a: fa, b: fb, da, db } = sides[t.turn];
      if (!isFree(t.dice) || !there(fa, fb)) continue;
      const on = (far: number) => ({ a: fa + da * (0.5 + far), b: fb + db * (0.5 + far) });
      out.push({ ...on(STALL.stand), da, db, uses: on(STALL.bowl) });
      continue;
    }
    const s = sides.find((p, k) => (k + 4 - t.turn) % 2 === 0 && there(p.a, p.b));
    if (s) out.push(s);
  }
  // What is free draws more people than anything else: a few beside each other.
  for (const { take } of tastingsOf(room)) {
    for (const off of [-0.55, 0, 0.55, 0]) {
      const p = { ...take, a: take.a - take.db * off, b: take.b + take.da * off };
      if (there(p.a, p.b)) out.push(p);
    }
  }
  return out;
}
