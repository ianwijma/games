/**
 * What of a building can break: its walls in pieces of about a metre and a half, and everything that stands in it (feedback
 * 187 and 188). Each has a name that is the same on every device, made of where it stands. See
 * docs/crime-or-die/driving-in.md. No screen.
 */
import type { FenceKind } from "../drive/fencekind";
import { THING_SIZE, type ThingName } from "./kind";
import { LIFT } from "./mall";
import type { Room } from "./room";
import type { Lock } from "./roomparts";
import type { Rect, Side } from "./spots";
import type { Unit } from "./unit";
import { onMapOf } from "./units";

/**
 * What of a building a car can go through (row 375): its walls and its windows, only windows and doors, or nothing. A setting
 * of the world.
 */
export const BREAKS = ["walls", "windows", "nothing"] as const;
export type Breaks = (typeof BREAKS)[number];

/** How a car gets through it: see `FenceKind`. High enough that nothing drives over it. */
const sort = (
  name: FenceKind["name"],
  breaks: number,
  keeps: number,
  more: Pick<FenceKind, "solid"> = {},
): FenceKind => ({ name, high: 3, half: 0.15, breaks, keeps, climb: 0, ...more });
export const SORTS = {
  wall: sort("wall", 11, 0.66, { solid: true }),
  /** Thin, between two rooms. */
  inner: sort("wall", 7, 0.8, { solid: true }),
  glass: sort("glass", 3, 0.95),
  counter: sort("boards", 5, 0.86),
  light: sort("boards", 2, 0.97),
  stock: sort("boards", 3.5, 0.92),
  tough: sort("metal", 6, 0.8),
  /** The big door of a warehouse: thin steel, and very loud. */
  gate: sort("metal", 8, 0.72, { solid: true }),
  /** Nothing breaks it. */
  fixed: sort("wall", Number.POSITIVE_INFINITY, 1, { solid: true }),
} as const;
type SortName = keyof typeof SORTS;
/** What stands in a shop, when it is not stock on a shelf. */
const TOUGH = new Set<ThingName>([
  ...(["oven", "washer", "dryer", "engine", "safe", "crane", "boxwall", "forklift"] as const),
  ...(["fountain", "rack", "gunwall", "atm", "escalator"] as const),
]);
const LIGHT = new Set<ThingName>([
  ...(["dummy", "cafe", "stool", "chairs", "plant", "rail", "screen", "lamps", "rugs"] as const),
  ...(["playpen", "gnomes", "tuba", "owl", "ballpit", "tent"] as const),
]);

/**
 * What it takes to break one with a weapon, in what the weapon does to a car (`Arm.car`): a bat does 7 a blow, a pistol 6 a
 * bullet, an SMG 2.5. Without a number only a car or an explosion breaks it. To be tuned by playing: with more than this a
 * whole magazine broke almost nothing.
 */
const TAKES: Partial<Record<SortName, number>> = { counter: 24, light: 2.5, stock: 10, tough: 50 };
/** Dollars for whoever breaks one, by the first word of its name. */
const PAYS: Readonly<Record<string, number>> = {
  ...{ front: 100, wall: 20, stuff: 15, glass: 5 },
  // A piece of the front of a house or an office: see `play/bites.ts`.
  bite: 60,
};
/** What breaking the piece with this name pays. 0: it is something else. */
export const paysFor = (name: string): number => PAYS[name.slice(0, name.indexOf(":"))] ?? 0;

/** One piece, in the measures of the room. */
export interface Piece extends Rect {
  key: string;
  kind: FenceKind;
  /** Part of a wall. Otherwise it stands in the room. */
  wall: boolean;
  /** Part of the outside of the building, or of the shop when that is a part of a mall. */
  outer: boolean;
  /** So much of its edge is not in the way: chairs round a table. */
  less: number;
  /** Metres. A wall is higher than anybody. */
  high: number;
  /** See `TAKES`. */
  takes: number;
  /** The door of a hotel room, that can be open too. */
  lock?: Lock;
  /** A pane of a shop window: the wall it is. */
  pane?: Side;
  /** A rope between two posts, that whoever plays steps over. */
  rope?: boolean;
  /** A piece of the big door of a warehouse. */
  gate?: boolean;
  /** Fire does nothing to it. */
  steel?: boolean;
}

/** Metres of one piece of a wall, and how high a counter is. */
const [LONG, COUNTER] = [1.6, 1.05];
/** A long wall in equal pieces, so it does not matter from which end you count. */
export function cut<T extends Rect>(r: T): T[] {
  const flat = r.a1 - r.a0 > r.b1 - r.b0;
  const long = flat ? r.a1 - r.a0 : r.b1 - r.b0;
  const count = Math.max(1, Math.round(long / LONG));
  if (count === 1) return [r];
  return Array.from({ length: count }, (_, k): T => {
    const [from, to] = [(long * k) / count, (long * (k + 1)) / count];
    return flat
      ? { ...r, a0: r.a0 + from, a1: r.a0 + to }
      : { ...r, b0: r.b0 + from, b1: r.b0 + to };
  });
}

/** A name for what stands with its middle there. On a grid that nothing in a room is ever exactly on the edge of. */
const spot = (u: Unit, r: Rect): string => {
  const [x, y] = onMapOf(u, (r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2);
  const step = (v: number) => Math.floor(v * 5 + 0.0713);
  return `${step(x)}_${step(y)}`;
};
/** With what the name of something begins that is a part of a building, or stands in there. */
const BUILT = new Set(["front", "wall", "stuff", "glass", "bite"]);
/** The building a name belongs to, as `island:number`. Null: it is about something else. */
export function homeOf(name: string): string | null {
  const [what, a, b, c] = name.split(":");
  if (!BUILT.has(what as string)) return null;
  return a === "mall" ? `${b}:${c}` : `${a}:${b}`;
}
/** Somebody drove into it, so it is open to the street. */
export const frontKey = (u: Pick<Unit, "key">): string => `front:${u.key}`;
/** Somebody opened its big door, so that did not break: see `warehouse.ts`. */
export const liftKey = (u: Pick<Unit, "key">): string => `lift:${u.key}`;
/** The same thing, but it burned: then ash lies there. */
export const ashKey = (stuff: string): string => stuff.replace(/^\w+:/, "ash:");
/** An explosion on the street blew the glass of its windows so many metres into this shop, and there it lies: see `features/glass/rules.ts`. */
export const blownKey = (u: Pick<Unit, "key">, metres: number): string =>
  `blown:${u.key}:${metres}`;
/** The most of those metres. */
export const BLOWN = 12;
/** `u`: whose measures the rectangle is in. In a mall that can be one of its shops, and `of` is the whole floor. */
export const wallKey = (of: Pick<Unit, "key">, u: Unit, r: Side): string =>
  `wall:${of.key}:${spot(u, r)}`;
export const stuffKey = (of: Pick<Unit, "key">, u: Unit, r: Rect): string =>
  `stuff:${of.key}:${spot(u, r)}`;

/** Every piece of a room on the ground floor. */
export function piecesOf(unit: Unit, room: Room): Piece[] {
  const out: Piece[] = [];
  const seen = new Set<string>();
  const add = (
    key: string,
    { a0, a1, b0, b1 }: Rect,
    what: SortName,
    more: Partial<Omit<Piece, "key" | "kind" | "takes" | keyof Rect>> = {},
  ) => {
    // Two walls on the same spot are one.
    if (seen.has(key)) return;
    seen.add(key);
    const plain = { wall: false, outer: false, less: 0, high: COUNTER };
    // In a safehouse nothing breaks: it has to be there again every night.
    const sort = unit.mall?.den ? "fixed" : what;
    const takes = TAKES[sort] ?? Number.POSITIVE_INFINITY;
    out.push({ key, a0, a1, b0, b1, kind: SORTS[sort], takes, ...plain, ...more });
  };
  const { wide, deep } = room;
  for (const w of room.walls) {
    const outer = w.a0 < 0.05 || w.b0 < 0.05 || w.a1 > wide - 0.05 || w.b1 > deep - 0.05;
    const more = { wall: true, outer, high: 9, ...(w.steel && { steel: true }) };
    if (w.glass) {
      add(`glass:${unit.key}:${w.glass}`, w, "glass", { ...more, pane: w });
      continue;
    }
    if (w.gate) {
      for (const p of cut(w)) add(wallKey(unit, unit, p), p, "gate", { ...more, gate: true });
      continue;
    }
    for (const p of cut(w)) add(wallKey(unit, unit, p), p, outer ? "wall" : "inner", more);
  }
  for (const d of (room.halls?.dark ?? []).filter(isThin)) {
    for (const p of cut(d)) add(wallKey(unit, unit, p), p, "inner", { wall: true, high: 9 });
  }
  for (const lock of room.halls?.locks ?? []) {
    add(stuffKey(unit, unit, lock), lock, "stock", { high: 9, lock });
  }
  // Stairs and escalators are concrete: nobody would get to the next floor any more.
  const stairs = (room.halls?.lifts ?? []).map(({ a, b, da }): Rect => {
    const [from, to] = [a + da * 1.2, a + da * (LIFT.long - 0.2)];
    const mid = b - da * LIFT.lane;
    return { a0: Math.min(from, to), a1: Math.max(from, to), b0: mid - 0.5, b1: mid + 0.5 };
  });
  for (const c of [...room.counters, ...(room.belt?.cells ?? [])]) {
    const fixed = stairs.some((s) => c.a0 < s.a1 && c.a1 > s.a0 && c.b0 < s.b1 && c.b1 > s.b0);
    if (fixed) add(stuffKey(unit, unit, c), c, "fixed");
    else for (const p of cut(c)) add(stuffKey(unit, unit, p), p, "counter");
  }
  for (const t of room.things) {
    const small = (THING_SIZE[t.thing]?.[0] ?? 1) < 0.8;
    const what = TOUGH.has(t.thing) ? "tough" : small || LIGHT.has(t.thing) ? "light" : "stock";
    // Of a table with chairs only the table is in the way.
    const less = t.thing === "cafe" ? 0.5 : 0.06;
    const rope = t.thing === "pitrope";
    add(stuffKey(unit, unit, t), t, what, { less, high: t.high, rope });
  }
  return out;
}

/** A rectangle without some others: what is left of it, in rectangles again. */
export function minus(from: readonly Rect[], holes: readonly Rect[]): Rect[] {
  let left = [...from];
  for (const h of holes) {
    left = left.flatMap((r) => {
      const over = h.a0 < r.a1 && h.a1 > r.a0 && h.b0 < r.b1 && h.b1 > r.b0;
      if (!over) return [r];
      const [b0, b1] = [Math.max(r.b0, h.b0), Math.min(r.b1, h.b1)];
      return [
        { ...r, b1: b0 },
        { ...r, b0: b1 },
        { a0: r.a0, a1: h.a0, b0, b1 },
        { a0: h.a1, a1: r.a1, b0, b1 },
      ].filter((o) => o.a1 - o.a0 > 0.05 && o.b1 - o.b0 > 0.05);
    });
  }
  return left;
}
/** A closed strip this thin between two walls is a part of them: it breaks with them. */
const isThin = (r: Rect) => Math.min(r.a1 - r.a0, r.b1 - r.b0) < 1.7;
/** Storerooms and such, where nobody ever comes. */
export const shutIn = (room: Room): Rect[] => (room.halls?.dark ?? []).filter((r) => !isThin(r));
/** Where somebody can be on this floor. What belongs to other shops, or is no floor at all, does not count. */
export const floorIn = (room: Room): Rect[] =>
  minus(
    [{ a0: 0, a1: room.wide, b0: 0, b1: room.deep }],
    [...(room.halls?.others ?? []), ...shutIn(room)],
  );
