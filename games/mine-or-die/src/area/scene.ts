/**
 * Things the runtime tests put into a started table's world: a dense chunk, a wide report, the
 * D5-like factory (running belts, ore in hands), and a digest of what a drop must not lose.
 */
import { rigFrom } from "../testing";
import type { DayReport, World } from "../types";
import { deltaOf } from "../world";
import { dataOf, invOf } from "../worldstate";
import type { TableRig } from "./harness";

/** The chunk under a seat's character. */
export function chunkOf(r: TableRig, seat: number): { cx: number; cy: number } {
  const p = r.head().players[r.idOf(seat)];
  return { cx: Math.floor((p?.x ?? 0) / 16), cy: Math.floor((p?.y ?? 0) / 16) };
}

/** Same as `chunkOf`, by the name the lifetime tests use. */
export const centreOfSeat = chunkOf;

/**
 * Fills chunk (cx, cy) with loaded belts, taken ore and trees on every tile, each belt put by an id
 * of the longest length the wire takes: the densest chunk. Returns nothing; read what was sent.
 */
export function denseChunk(r: TableRig, cx: number, cy: number): void {
  const rig = rigFrom(r.head(), r.world());
  const delta = deltaOf(r.world(), `${cx},${cy}`);
  const by = r.idOf(0).padEnd(64, "x");
  for (let ty = 0; ty < 16; ty++) {
    for (let tx = 0; tx < 16; tx++) {
      const x = cx * 16 + tx;
      const y = cy * 16 + ty;
      rig.put("belt", x, y, ((tx >> 1) + (ty >> 1)) % 4 === 0 ? 1 : 0, by);
      rig.fill(x, y, [
        ["iron-ore", 2],
        ["copper-ore", 2],
      ]);
      delta.taken = { ...delta.taken, [ty * 16 + tx]: 123_456 + ty * 16 + tx };
      delta.trees = { ...delta.trees, [ty * 16 + tx]: ty % 2 === 0 ? 0 : 1 };
    }
  }
}

/**
 * Gives the day `rows` more rows of 60 minutes of samples, so its report is as wide as 20 players
 * for an hour and more. The names are the head's: the report reads `head.names`.
 */
export function wideSamples(r: TableRig, rows: number, minutes = 60): void {
  const world = r.world();
  for (let i = 0; i < rows; i++) {
    world.samples.players[`x${String(i).padStart(10, "0")}`] = {
      from: 0,
      act: Array.from({ length: minutes }, (_, k) => 1000 + k),
      walk: Array.from({ length: minutes }, (_, k) => 100 + k),
    };
  }
  world.samples.money = Array.from({ length: minutes }, (_, k) => 100_000 + k);
}

/** The report `id` of the world as it is kept. */
export function reportOfWorld(world: World, id: number): DayReport {
  return JSON.parse(world.reports[String(id)] as string) as DayReport;
}

/** The encoded size of report `id`, bytes. */
export const reportBytes = (world: World, id: number): number =>
  new TextEncoder().encode(world.reports[String(id)] as string).length;

/**
 * The D5-like world: a mine on iron ore feeding a belt line into a chest, belts loaded and moving,
 * and every seat holding ore. Returns the places a drop must not change.
 */
export function factory(r: TableRig): void {
  const rig = rigFrom(r.head(), r.world());
  const spot = rig.mineSpot("iron-ore", 2);
  if (!spot) throw new Error("no mine spot");
  rig.put("mine", spot.x, spot.y, 0);
  for (let i = 0; i < 12; i++) rig.put("belt", spot.x + 2 + i, spot.y, 0);
  rig.put("chest", spot.x + 14, spot.y, 0);
  rig.fill(spot.x + 3, spot.y, [["iron-ore", 3]], 9);
  rig.fill(spot.x + 7, spot.y, [["coal", 1]], 9);
  const seats = r.head().seats;
  seats.forEach((id, i) => {
    invOf(r.world(), id)[0] = { item: "iron-ore", n: 5 + i };
  });
}

/** The whole world's data as JSON: every belt item, building and held item. A drop must not change it. */
export const digest = (r: TableRig): string =>
  unnamed(r.head().seats, JSON.stringify(dataOf(r.world())));

/** The same for a world and the seats noted earlier (the head is not reachable while the owner is gone). */
export const digestOf = (world: World, seats: readonly string[]): string =>
  unnamed(seats, JSON.stringify(dataOf(world)));

/** Seat ids are random per table: a run is compared by seat number. */
export function unnamed(seats: readonly string[], text: string): string {
  let out = text;
  seats.forEach((id, i) => {
    out = out.replaceAll(id, `S${i}`);
  });
  return out;
}

/** Advances in 10 ms steps until `done()`, at most `ms`; throws when it never holds. */
export async function until(r: TableRig, done: () => boolean, ms = 8_000): Promise<void> {
  for (let spent = 0; spent < ms && !done(); spent += 10) await r.t.advance(10);
  if (!done()) throw new Error(`not reached in ${ms} ms`);
}

/** The player id of session `j` (a late joiner has an index past the seats). */
export const meOf = (r: TableRig, j: number): string => {
  const me = r.t.sessions[j]?.getSnapshot().me;
  if (!me) throw new Error(`session ${j} has no seat`);
  return me;
};

/** Runs the table until its head is at `tick` (never past it). */
export async function runTo(r: TableRig, tick: number): Promise<void> {
  for (let i = 0; i < 4000 && r.round().tick < tick; i++) await r.t.advance(10);
  if (r.round().tick !== tick) throw new Error(`at tick ${r.round().tick}, wanted ${tick}`);
}
