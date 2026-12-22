/**
 * A full belt run of 12 tiles ends at an arm that puts the items into a chest. A guest's page
 * (seat 1) keeps the belt's items from the owner's news; its net must hold what the owner's belt
 * held at that same tick, kind by kind and place by place, from the very first tick (the first 100
 * ticks are not left out: an arm taking off a full line, items 4 ticks apart, used to be matched to
 * the next item, so the page held one item too many for 23 ticks).
 *
 *   belt x0 .. x0 + 11 -> arm x0 + 12 -> chest x0 + 13
 *
 * "The same tick" has one exception: the owner tells a taken item at its next save tick, so for a
 * few ticks after a take the page still holds it (`SETTLE`).
 */
import { describe, expect, it } from "vitest";
import { LAG_TICKS } from "../client/beltruns";
import { ITEM_IDS, type ItemId } from "../items";
import { type Rig, rigFrom } from "../testing";
import { isPit, locate } from "../world";
import { runId } from "./beltnet";
import { advanceBelts, beltsOf } from "./guest";
import { openTable } from "./harness";

const LENGTH = 12;
const TILE_TICKS = 16;
const PER_TILE = 4;
const ITEMS = LENGTH * PER_TILE;
const TICKS = 1_200;
const SETTLE = 10;

interface Line {
  rig: Rig;
  x0: number;
  y: number;
  runStart: number;
}

function build(rig: Rig, seat: { x: number; y: number }, kindAt: (n: number) => ItemId): Line {
  const x0 = Math.floor(seat.x / 16) * 16;
  const y = Math.floor(seat.y) + 2;
  for (const x of [x0, x0 + 13]) expect(isPit(rig.world, x, y), `pit at ${x}`).toBe(false);
  for (let j = 0; j < LENGTH; j++) rig.put("belt", x0 + j, y, 0);
  rig.put("arm", x0 + 12, y, 0);
  rig.put("chest", x0 + 13, y, 0);
  // The items, front first: the end tile takes the first four, and so on back to the first tile.
  for (let j = 0; j < LENGTH; j++) {
    const here = Array.from({ length: PER_TILE }, (_, k) => kindAt(j * PER_TILE + k));
    rig.fill(
      x0 + LENGTH - 1 - j,
      y,
      here.map((i) => [i, 1] as [ItemId, number]),
    );
  }
  const { key, index } = locate(x0, y);
  const [cx, cy] = key.split(",").map(Number) as [number, number];
  return { rig, x0, y, runStart: runId(cx, cy, index) };
}

/** The owner's belt items as `[kind, ticks along the run]`, front first. */
function ownerItems(line: Line): [number, number][] {
  const out: [number, number][] = [];
  for (let j = 0; j < LENGTH; j++) {
    for (const [item, pos] of line.rig.beltAt(line.x0 + j, line.y)?.q ?? []) {
      out.push([ITEM_IDS.indexOf(item), j * TILE_TICKS + pos]);
    }
  }
  return out.sort((a, b) => b[1] - a[1]);
}

async function compare(
  kindAt: (n: number) => ItemId,
): Promise<{ wrong: string[]; compared: number; takes: number }> {
  const r = await openTable(2, { side: 512 });
  const rig = rigFrom(r.head(), r.world());
  const me = r.head().players[r.idOf(0)] as { x: number; y: number };
  const line = build(rig, me, kindAt);
  const cache = r.cacheOf(1);
  const hist = new Map<number, [number, number][]>();
  const takeTicks: number[] = [];
  const wrong: string[] = [];
  let compared = 0;
  let last = ITEMS;
  for (let i = 0; i < TICKS; i++) {
    await r.t.ticks(1);
    const tick = r.world().area.ticks;
    const items = ownerItems(line);
    hist.set(tick, items);
    hist.delete(tick - 60);
    if (items.length < last) takeTicks.push(tick);
    last = items.length;
    const store = beltsOf(r.cacheOf(1));
    advanceBelts(cache, Math.max(store.net.tick, tick - LAG_TICKS));
    const at = store.net.tick;
    const run = store.net.runs.get(line.runStart);
    const owner = hist.get(at);
    const settled = !takeTicks.some((t) => t > at - SETTLE && t <= at);
    if (run && owner && settled) {
      compared += 1;
      const page = run.items.map((it): [number, number] => [it.k, it.c]);
      if (JSON.stringify(page) !== JSON.stringify(owner) && wrong.length < 3) {
        wrong.push(`tick ${at}: page ${JSON.stringify(page)} owner ${JSON.stringify(owner)}`);
      }
    }
  }
  return { wrong, compared, takes: takeTicks.length };
}

describe("a full belt run, an arm and a chest over the real session", () => {
  it("the guest's belt is the owner's from the first tick, while the arm takes off the front", async () => {
    const out = await compare(() => "iron-ore");
    expect(out.wrong).toEqual([]);
    expect(out.compared).toBeGreaterThan(600);
    expect(out.takes).toBeGreaterThanOrEqual(20);
  }, 300_000);

  it("the same with two kinds mixed on the belt", async () => {
    const out = await compare((n) => (n % 3 === 2 ? "coal" : "iron-ore"));
    expect(out.wrong).toEqual([]);
    expect(out.compared).toBeGreaterThan(600);
  }, 300_000);
});
