/**
 * Seeded random factories for the belt tests (2C, "Belts on guests"): three lines that cross chunk
 * edges, with mines of several ores, a splitter, a line that joins another, arms at the end and in the
 * middle, chests and items of mixed kinds on the belts, and changes made while it runs. `play` runs
 * one through a seat's page (`beltprobe.ts`). The random numbers are made from the seed, so a
 * failure names a seed to replay. Not a test itself.
 */
import { touchBuildings } from "../factory";
import { type ItemId, ORE_ITEMS } from "../items";
import type { Rig } from "../testing";
import { locate, terrainOf } from "../world";
import { changed, type Group, newRig, type Probe, probe, reconnect, run } from "./beltprobe";

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rand = () => number;
export const int = (rand: Rand, from: number, to: number): number =>
  from + Math.floor(rand() * (to - from + 1));
const KINDS: ItemId[] = ["iron-ore", "coal", "copper-ore"];

export const row = (from: number, to: number, y: number): Group =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, y]);

/** Gives the four tiles of a mine at (x, y) `ore` to take, plenty of it. */
export function giveOre(rig: Rig, x: number, y: number, ore: ItemId): void {
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ] as const) {
    const tx = x + dx;
    const ty = y + dy;
    const chunk = terrainOf(rig.world, Math.floor(tx / 16), Math.floor(ty / 16));
    const index = (ty % 16) * 16 + (tx % 16);
    chunk.overlay[index] = ORE_ITEMS.indexOf(ore) + 1;
    chunk.amount[index] = 60000;
  }
}

/** Takes the belt at (x, y) away, with what is on it. */
export function removeBelt(rig: Rig, x: number, y: number): void {
  const { key, index } = locate(x, y);
  const delta = rig.world.chunks[key];
  if (delta?.b) delete delta.b[index];
  if (delta?.belt) delete delta.belt[index];
  touchBuildings(rig.world);
}

interface Line {
  y: number;
  x0: number;
  x1: number;
  /** The end the line has. */
  end: "open" | "chest" | "arm" | "splitter" | "join";
  /** Columns of its arms. */
  arms: number[];
}

export interface Factory {
  groups: Group[];
  lines: Line[];
}

/** Builds a factory of three lines from `rand`. */
export function build(rig: Rig, rand: Rand): Factory {
  const lines: Line[] = [];
  const groups: Group[] = [];
  for (let k = 0; k < 3; k++) {
    const y = 66 + 5 * k;
    const before = lines[k - 1];
    const x0 = int(rand, 40, 52);
    let x1 = x0 + int(rand, 18, 38);
    let end = (["open", "chest", "arm", "splitter", "join"] as const)[
      int(rand, 0, 4)
    ] as Line["end"];
    if (end === "join") {
      // Into the line above, from below, at a column its arms do not use.
      const cols = before ? row(before.x0 + 3, before.x1 - 3, y).map(([x]) => x as number) : [];
      const free = cols.filter(
        (x) => x >= x0 + 4 && !before?.arms.some((a) => Math.abs(a - x) <= 1),
      );
      if (free.length === 0) end = "open";
      else x1 = free[int(rand, 0, free.length - 1)] as number;
    }
    const line: Line = { y, x0, x1, end, arms: [] };
    lines.push(line);
    // The belts, with items of mixed kinds on some.
    for (let x = x0; x <= x1; x++) {
      rig.put("belt", x, y, end === "join" && x === x1 ? 3 : 0);
      if (rand() < 0.5) {
        const n = int(rand, 1, 4);
        const items = Array.from({ length: n }, (): [ItemId, number] => [
          KINDS[int(rand, 0, 2)] as ItemId,
          1,
        ]);
        rig.fill(x, y, items, 16);
      }
    }
    groups.push(row(x0, x1, y));
    // Mines above the line, each of an ore of its own, putting onto the belt below.
    const mines = int(rand, 0, 4);
    for (let i = 0; i < mines; i++) {
      const x = x0 + 1 + 3 * i;
      if (x + 2 > x1 - (end === "join" ? 3 : 0)) break;
      const ore = ORE_ITEMS[int(rand, 0, Math.min(2, ORE_ITEMS.length - 1))] as ItemId;
      giveOre(rig, x, y - 2, ore);
      rig.put("mine", x, y - 2, 1);
      const mine = rig.mineAt(x, y - 2);
      if (mine) mine.ore = ore as never;
    }
    // Arms in the middle of the line, each into a chest below.
    const arms = int(rand, 0, 2);
    for (let i = 0; i < arms; i++) {
      const x = int(rand, x0 + 2, x1 - 2);
      if (line.arms.some((a) => Math.abs(a - x) < 2) || (end === "join" && Math.abs(x - x1) < 2)) {
        continue;
      }
      line.arms.push(x);
      rig.put("arm", x, y + 1, 1);
      rig.put("chest", x, y + 2, 0);
    }
    switch (end) {
      case "chest":
        rig.put("chest", x1 + 1, y, 0);
        break;
      case "arm":
        rig.put("arm", x1 + 1, y, 0);
        rig.put("chest", x1 + 2, y, 0);
        break;
      case "splitter":
        rig.put("splitter", x1 + 1, y, 0);
        rig.put("belt", x1 + 2, y, 0);
        rig.put("belt", x1 + 3, y, 0);
        rig.put("chest", x1 + 4, y, 0);
        groups.push(row(x1 + 2, x1 + 3, y));
        break;
      case "join": {
        const up: Group = [];
        for (let j = 1; j <= 4; j++) {
          rig.put("belt", x1, y - j, 3);
          up.push([x1, y - j]);
        }
        groups.push(up);
        break;
      }
      default:
    }
  }
  return { groups, lines };
}

/** A change to the running factory: a belt taken away, put back, turned, or a line made longer. */
export function change(rig: Rig, f: Factory, rand: Rand): void {
  const line = f.lines[int(rand, 0, 2)] as Line;
  const x = int(rand, line.x0 + 1, line.x1 - 1);
  switch (int(rand, 0, 3)) {
    case 0:
      removeBelt(rig, x, line.y);
      break;
    case 1:
      rig.put("belt", x, line.y, 0);
      break;
    case 2:
      rig.put("belt", x, line.y, 2);
      break;
    default:
      if (line.end === "open") {
        rig.put("belt", line.x1 + 1, line.y, 0);
        line.x1 += 1;
      }
  }
}

/** Puts every belt of the lines back as it should lie: the lines whole again, facing the way they did. */
export function mend(rig: Rig, f: Factory): void {
  for (const line of f.lines) {
    for (let x = line.x0; x <= line.x1; x++) {
      const at = locate(x, line.y);
      const b = rig.world.chunks[at.key]?.b?.[at.index];
      const rot = line.end === "join" && x === line.x1 ? 3 : 0;
      if (!b || b.rot !== rot) rig.put("belt", x, line.y, rot);
    }
  }
}

/**
 * Plays one seed: on time with changes made to the running factory (compared), then late, skipped
 * and merged updates, a change and a reconnect (not compared while they last), then on time again
 * (compared: the page is the host's once more). An update is on its way for up to `late` ticks:
 * 10 is within the page's lag (`LAG_TICKS`), more is later than the page waits for.
 */
export function play(seed: number, late = 10): Probe {
  const rand = mulberry32(seed);
  const rig = newRig();
  const f = build(rig, rand);
  const p = probe(rig, 64, 72, f.groups);
  run(p, 90, { after: 60 });
  for (let e = 0; e < 3; e++) {
    run(p, int(rand, 40, 80));
    change(rig, f, rand);
    changed(p);
  }
  run(p, 120);
  const chaos = { after: 1e9, skip: () => rand() < 0.3, delay: () => int(rand, 0, late) };
  run(p, 100, chaos);
  change(rig, f, rand);
  run(p, 60, chaos);
  reconnect(p);
  run(p, 100, chaos);
  mend(rig, f);
  run(p, 90, { after: 1e9 });
  p.bad.length = 0;
  p.skip.push([rig.world.beltTick, rig.world.beltTick + 100]);
  run(p, 200); // the skipped 100 ticks, then 100 of plain comparison
  return p;
}
