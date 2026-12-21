/**
 * Mines and belts for one tick (spec 1B "Rules", "Mine output tile", "Belt order"). Pure and
 * deterministic: the order of everything is fixed by the chunk keys and tile indexes.
 *
 * Belts work by pulling: each belt tile, in one fixed order, sells its front item if it points
 * into the pit, then takes from the belt behind it, the one on its left and the one on its right
 * (in that order), then from a mine that outputs onto it, while it has room.
 */
import { sellStack } from "./day";
import { takeOre } from "./edit";
import type { ItemId } from "./items";
import { DIRS } from "./move";
import { TICK_RATE, TUNING } from "./tuning";
import type {
  BeltTile,
  Building,
  Event,
  MineState,
  MineStatus,
  Rot,
  Scratch,
  State,
} from "./types";
import { isPit, tileAt } from "./world";

const MINE_TICKS = TUNING.mineSecondsPerOre * TICK_RATE;
/** A belt picture is sent at most every 0.5 s per tile. */
const BELT_EVENT_TICKS = TICK_RATE / 2;
/** An unchanged picture is sent again at least this often (4 s), a few tiles per tick. */
export const PICTURE_REFRESH_TICKS = TICK_RATE * 4;

/** The tile in front of a mine's output side (spec "Mine output tile"). */
export function outputTile(b: Building): { x: number; y: number } {
  switch (b.rot) {
    case 0:
      return { x: b.x + 2, y: b.y };
    case 1:
      return { x: b.x + 1, y: b.y + 2 };
    case 2:
      return { x: b.x - 1, y: b.y + 1 };
    default:
      return { x: b.x, y: b.y - 1 };
  }
}

/** The four tiles of a mine or the one of a belt, row by row. */
export function footprint(
  kind: Building["kind"],
  x: number,
  y: number,
): { x: number; y: number }[] {
  if (kind === "belt") return [{ x, y }];
  return [
    { x, y },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x + 1, y: y + 1 },
  ];
}

interface BeltRef {
  b: Building;
  belt: BeltTile;
  id: string;
  key: string;
  index: number;
}

interface MineRef {
  b: Building;
  mine: MineState;
  id: string;
  key: string;
  index: number;
}

/** Chunk keys, `cy` then `cx` ascending. */
export function chunkOrder(chunks: State["chunks"]): string[] {
  return Object.keys(chunks).sort((a, b) => {
    const [ax = 0, ay = 0] = a.split(",").map(Number);
    const [bx = 0, by = 0] = b.split(",").map(Number);
    return ay - by || ax - bx;
  });
}

const numeric = (a: string, b: string): number => Number(a) - Number(b);

function collect(state: State): { belts: BeltRef[]; mines: MineRef[] } {
  const belts: BeltRef[] = [];
  const mines: MineRef[] = [];
  for (const key of chunkOrder(state.chunks)) {
    const delta = state.chunks[key];
    if (!delta?.b) continue;
    for (const i of Object.keys(delta.b).sort(numeric)) {
      const b = delta.b[i] as Building;
      const index = Number(i);
      const id = `${key}:${i}`;
      if (b.kind === "belt") {
        const belt = delta.belt?.[i];
        if (belt) belts.push({ b, belt, id, key, index });
      } else {
        const mine = delta.mine?.[i];
        if (mine) mines.push({ b, mine, id, key, index });
      }
    }
  }
  return { belts, mines };
}

const total = (t: BeltTile): number => t.q.reduce((n, [, c]) => n + c, 0);
const eligible = (t: BeltTile): boolean => t.q.length > 0 && t.t >= TUNING.beltTicksPerItem;

function popFront(t: BeltTile): ItemId {
  const run = t.q[0] as [ItemId, number];
  const item = run[0];
  run[1] -= 1;
  if (run[1] <= 0) t.q.shift();
  t.t = 0;
  return item;
}

function pushBack(t: BeltTile, item: ItemId): void {
  if (t.q.length === 0) t.t = 0; // a new front item has not moved yet
  const last = t.q[t.q.length - 1];
  if (last && last[0] === item) last[1] += 1;
  else t.q.push([item, 1]);
}

/** The ore tile under a mine with the most left, the first of equals. */
function fullestOre(state: State, b: Building): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let most = 0;
  for (const t of [
    { x: b.x, y: b.y },
    { x: b.x + 1, y: b.y },
    { x: b.x, y: b.y + 1 },
    { x: b.x + 1, y: b.y + 1 },
  ]) {
    const left = tileAt(state, t.x, t.y).left;
    if (left > most) {
      most = left;
      best = t;
    }
  }
  return best;
}

function statusOf(state: State, m: MineRef): MineStatus {
  if (m.mine.held !== null) return "waiting";
  if (m.mine.t >= MINE_TICKS && fullestOre(state, m.b) === null) return "empty";
  return "working";
}

/** One tick of every mine's progress; a mine whose output is the pit sells at once. */
function advanceMine(state: State, m: MineRef, emit: (e: Event) => void): void {
  const mine = m.mine;
  if (mine.held === null) {
    mine.t = Math.min(MINE_TICKS, mine.t + 1);
    if (mine.t >= MINE_TICKS) {
      const at = fullestOre(state, m.b);
      const item = at ? tileAt(state, at.x, at.y).ore : null;
      if (at && item) {
        takeOre(state, at.x, at.y, emit);
        mine.held = item;
        mine.t = 0;
      }
    }
  }
  if (mine.held !== null) {
    const out = outputTile(m.b);
    if (isPit(state, out.x, out.y)) {
      sellStack(state, { item: mine.held, n: 1 });
      mine.held = null;
    }
  }
}

/** One tick of the factory: mines, then belts. Emits the throttled pictures. */
export function stepFactory(
  state: State,
  scratch: Scratch,
  tick: number,
  emit: (e: Event) => void,
): void {
  const { belts, mines } = collect(state);
  if (belts.length === 0 && mines.length === 0) return;
  const side = state.settings.side;
  const at = (x: number, y: number): number => y * side + x;

  for (const r of belts)
    if (r.belt.q.length > 0) r.belt.t = Math.min(TUNING.beltTicksPerItem, r.belt.t + 1);
  for (const m of mines) advanceMine(state, m, emit);

  const byTile = new Map<number, BeltRef>();
  for (const r of belts) byTile.set(at(r.b.x, r.b.y), r);
  const mineInto = new Map<number, MineRef[]>();
  for (const m of mines) {
    const o = outputTile(m.b);
    if (o.x < 0 || o.y < 0 || o.x >= side || o.y >= side) continue; // off the map: no output
    const list = mineInto.get(at(o.x, o.y)) ?? [];
    list.push(m);
    mineInto.set(at(o.x, o.y), list);
  }

  const feeder = (x: number, y: number, rot: Rot): BeltRef | undefined => {
    if (x < 0 || y < 0 || x >= side || y >= side) return undefined;
    const f = byTile.get(at(x, y));
    return f && f.b.rot === rot ? f : undefined;
  };

  for (const d of belts) {
    const rot = d.b.rot;
    const [dx, dy] = DIRS[rot] as readonly [number, number];
    const here = d.belt;
    // Into the pit: the front item is sold when its turn comes.
    if (isPit(state, d.b.x + dx, d.b.y + dy) && eligible(here)) {
      sellStack(state, { item: popFront(here), n: 1 });
    }
    // Feeders in order: straight behind, left, right (looking along the tile).
    const behind = feeder(d.b.x - dx, d.b.y - dy, rot);
    const left = feeder(d.b.x + dy, d.b.y - dx, ((rot + 1) % 4) as Rot);
    const right = feeder(d.b.x - dy, d.b.y + dx, ((rot + 3) % 4) as Rot);
    for (const f of [behind, left, right]) {
      if (!f || total(here) >= TUNING.beltCap || !eligible(f.belt)) continue;
      pushBack(here, popFront(f.belt));
    }
    // A mine's output counts as a feeder after the belts, unless this belt faces back at it.
    for (const m of mineInto.get(at(d.b.x, d.b.y)) ?? []) {
      if (m.mine.held === null || total(here) >= TUNING.beltCap) continue;
      if (rot === (m.b.rot + 2) % 4) continue;
      pushBack(here, m.mine.held);
      m.mine.held = null;
    }
  }

  // Every picture is also sent again about every `PICTURE_REFRESH_TICKS`, one tile at a time
  // (staggered by its place in the order), so a guest that reloaded and holds a picture the host
  // never changes again is put right. The host cannot tell when a guest joins.
  belts.forEach((r, n) => {
    const front = r.belt.q[0];
    const item = front ? front[0] : null;
    const moving = !eligible(r.belt);
    const sig = `${item ?? ""}|${moving ? 1 : 0}`;
    const last = scratch.belts.get(r.id);
    const same = (last ? last.sig : "|1") === sig;
    if (same && (n + tick) % PICTURE_REFRESH_TICKS !== 0) return;
    if (!same && last && tick - last.tick < BELT_EVENT_TICKS) return;
    scratch.belts.set(r.id, { tick, sig });
    emit({ t: "belt", k: r.key, i: r.index, item, moving });
  });
  mines.forEach((m, n) => {
    const status = statusOf(state, m);
    if (
      (scratch.mines.get(m.id) ?? "working") === status &&
      (n + tick) % PICTURE_REFRESH_TICKS !== 0
    ) {
      return;
    }
    scratch.mines.set(m.id, status);
    emit({ t: "mine", k: m.key, i: m.index, status });
  });
}
