/**
 * The checks world: one prepared world for browser checks, so a tester finds everything within a few
 * steps of the start and builds nothing by script. It is made the way the demo world is (`demoRig`
 * and `buildDemo` in `saves.fixtures.ts`) and printed by `saves.print.test.ts` (`PRINT_SAVE=1`,
 * `@@checks.json`).
 *
 * Seed 5, side 128. Day 1 of 30 minutes, easy, the quota 100 (one ore sold into the pit). Two
 * players: Ola (owner) and Gus. The pit (63..65) is about 45 tiles away; there is no mine in this world (a mine
 * whose belt runs into the pit is only possible near the pit). The ground is open, with no tree, ore
 * or mountain, from x 80 to 97 and y 105 to 114, and the shore of a lake runs along y 116 (water
 * from x 88). Tile coordinates; the map, x across, y down:
 *
 *      82 83 84 85 86 87 88 89 90 91 92 93 94 95 96 97 98
 *  105  .  =  =  =  >  A  A  .  .  =  =  =  >  B  B  .  .     = a belt, east       > an arm, east
 *  106  .  .  .  .  .  A  A  T  .  t  .  .  .  B  B  .  .     A B C D  the four kilns (smelters)
 *  107  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .     S the splitter (89, 111), two lanes
 *  108  .  =  =  =  >  C  C  .  .  =  =  =  >  D  D  .  .     c a chest
 *  109  .  =  =  =  >  C  C  .  @  =  =  =  >  D  D  .  .     T a full grown tree  t a young one
 *  110  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .     f the planting row, water south of it
 *  111  .  .  .  c  >  =  =  S  =  >  c  .  .  .  .  .  .     ~ water
 *  112  .  .  .  .  .  .  .  S  =  >  c  .  .  .  .  .  .     @ Ola (90.5, 109.5)  g Gus (90.5, 113.5)
 *  113  .  .  .  .  .  .  .  .  g  .  .  .  .  .  .  .  .
 *  114  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
 *  115  .  .  .  .  .  .  f  f  f  f  f  f  f  f  .  .  .
 *  116  .  .  .  .  .  .  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~  ~
 *
 *  - A (87, 105): a kiln with one mixed belt, ore and coal one to one, coal at the front, ending at its
 *    arm (86, 105). The coal slot is full, the ore slot empty: it stands still and says "Too much
 *    coal" within a few seconds after loading, with ore stuck behind.
 *  - B (95, 105): the other way round. No coal in the kiln, the ore slot full, ore at the front of
 *    the mixed belt, coal stuck behind: "Too much ore".
 *  - C (87, 108): two separate belts and two arms (86, 108) and (86, 109). The ore belt (row 108) is
 *    full, the coal belt (row 109) empty, the ore slot full: it keeps "No coal".
 *  - D (95, 108): the same with the ore belt (row 109) empty and the coal belt (row 108) full, the
 *    coal slot full: no label, and "Waiting for iron ore" in the panel.
 *  - E: a splitter at (89, 111) with a belt in and two belts out, running. A chest (85, 111) of ore, an
 *    arm, two belts in; out of lane 0 a belt (90, 111), an arm (91, 111) and a chest (92, 111); out
 *    of lane 1 (89, 112) the same at (90, 112), (91, 112), (92, 112).
 *  - F: the row (88 to 95, 115) of free ground; the water is the row south of it (88 to 95, 116).
 *  - G: a full grown planted tree at (89, 106) and a young one at (91, 106), 20 seconds of play
 *    before it is full.
 *
 * Ola has the iron axe and pickaxe and carries 5 saplings, 10 belts, 2 arms, 1 splitter, 1 mine and
 * 1 chest, with free slots; Gus has the iron axe and 3 saplings. No two stations are more than 12 tiles apart, everything is
 * reachable on foot and nobody is shut in (`saves.checks.test.ts` checks all of it).
 */
import { createEnvelope, type SaveEnvelope } from "@games/game";
import { plantTree } from "./edit";
import { GENERATOR_VERSION } from "./gen";
import type { ItemId } from "./items";
import { captureOf, saveGame } from "./saves.fixtures";
import { createRig, type Rig } from "./testing";
import { TICK_RATE } from "./tuning";
import type { MachineState } from "./types";

type Pt = readonly [number, number];

/** Where everything stands. */
export const CHECKS = {
  seed: 5,
  /** The kilns' top left tile (a kiln is 2 x 2); the arm of its line is just west of it. */
  kilns: { a: [87, 105], b: [95, 105], c: [87, 108], d: [95, 108] },
  /** The splitter's first lane; the second lane is the tile south of it. */
  splitter: [89, 111],
  /** The chest that feeds the splitter, and the two it ends in. */
  feed: [85, 111],
  chests: [
    [92, 111],
    [92, 112],
  ],
  /** The planting row: free ground from x0 to x1 at y, water at y + 1. */
  row: { x0: 88, x1: 95, y: 115 },
  trees: { grown: [89, 106], young: [91, 106] },
  /** Ola's and Gus's start (tile middles). */
  spots: [
    [90.5, 109.5],
    [90.5, 113.5],
  ],
} as const;

/** Ticks of play before the young tree is full: about 20 seconds. */
export const CHECKS_YOUNG_TICKS = 20 * TICK_RATE;

const ORE: ItemId = "iron-ore";
const COAL: ItemId = "coal";

/** A tile of four items, one to one, `first` at the front. */
const mixed = (first: ItemId, second: ItemId): ItemId[] => [first, second, first, second];
/** A tile of four of one item. */
const full = (item: ItemId): ItemId[] => [item, item, item, item];
const three = <T>(tile: T): T[] => [tile, tile, tile];

/**
 * A line of belts east, ending at an arm that faces the kiln at x: `tiles` are the belt tiles from the
 * arm back, each with its items front first. A full tile and a full tile behind it cannot move.
 */
function line(rig: Rig, [x, y]: Pt, tiles: ItemId[][]): void {
  rig.put("arm", x - 1, y, 0);
  tiles.forEach((items, i) => {
    const at = x - 2 - i;
    rig.put("belt", at, y, 0);
    if (items.length > 0) {
      rig.fill(
        at,
        y,
        items.map((item): [ItemId, number] => [item, 1]),
      );
    }
  });
}

/** A kiln making iron plates at (x, y), with what `patch` says in its slots. */
function kiln(rig: Rig, [x, y]: Pt, patch: Partial<MachineState>): void {
  rig.put("smelter", x, y, 0);
  const m = rig.machineAt(x, y);
  if (!m) throw new Error(`no kiln at ${x}, ${y}`);
  Object.assign(m, { r: "iron-plate", ...patch });
}

/** The checks world, day 1, as a tester finds it. Nothing needs to run first. */
export function checksRig(): Rig {
  const rig = createRig(2, {
    seed: CHECKS.seed,
    config: { dayMinutes: 30, difficulty: "easy", priceMode: "fixed" },
  });
  rig.state.names.p0 = "Ola";
  rig.state.names.p1 = "Gus";
  rig.state.plays.p0 = { c: "c1", name: "Ola", device: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
  rig.state.plays.p1 = { c: "c2", name: "Gus", device: "" };
  // The quota is one ore sold into the pit: easy to meet.
  rig.head.quota = 100;
  rig.place(0, CHECKS.spots[0][0], CHECKS.spots[0][1]);
  rig.place(1, CHECKS.spots[1][0], CHECKS.spots[1][1]);

  const { a, b, c, d } = CHECKS.kilns;
  // A: coal slot full, ore slot empty; the belt gives coal at the front and ore behind it.
  kiln(rig, a, { in: [0], f: 20 });
  line(rig, a, [mixed(COAL, ORE), mixed(COAL, ORE), mixed(COAL, ORE)]);
  // B: no coal, ore slot full; the belt gives ore at the front and coal behind it.
  kiln(rig, b, { in: [20] });
  line(rig, b, [mixed(ORE, COAL), mixed(ORE, COAL), mixed(ORE, COAL)]);
  // C: no coal, ore slot full; the ore belt is full, the coal belt empty.
  kiln(rig, c, { in: [20] });
  line(rig, c, three(full(ORE)));
  line(rig, [c[0], c[1] + 1], three([]));
  // D: no ore, coal slot full; the coal belt is full, the ore belt empty.
  kiln(rig, d, { in: [0], f: 20 });
  line(rig, d, three(full(COAL)));
  line(rig, [d[0], d[1] + 1], three([]));

  // E: chest -> arm -> two belts -> splitter -> a belt, an arm and a chest on each lane.
  const [sx, sy] = CHECKS.splitter;
  rig.put("chest", sx - 4, sy, 0);
  const feed = rig.chestAt(sx - 4, sy);
  if (!feed) throw new Error("no feed chest");
  for (let i = 0; i < 3; i++) feed[i] = { item: ORE, n: 20 };
  rig.put("arm", sx - 3, sy, 0);
  rig.put("belt", sx - 2, sy, 0);
  rig.put("belt", sx - 1, sy, 0);
  rig.fill(sx - 2, sy, [[ORE, 2]], 8);
  rig.put("splitter", sx, sy, 0);
  for (const y of [sy, sy + 1]) {
    rig.put("belt", sx + 1, y, 0);
    rig.put("arm", sx + 2, y, 0);
    rig.put("chest", sx + 3, y, 0);
  }

  // G: a full grown tree and a young one, 20 seconds of play from full.
  rig.plant(CHECKS.trees.grown[0], CHECKS.trees.grown[1]);
  plantTree(rig.world, CHECKS.trees.young[0], CHECKS.trees.young[1], CHECKS_YOUNG_TICKS);

  // The iron tools they have, and what they carry.
  Object.assign(rig.head.players[rig.ids[0] as string] as object, { axe: true, pickaxe: true });
  Object.assign(rig.head.players[rig.ids[1] as string] as object, { axe: true });
  for (const [item, n] of [
    ["sapling", 5],
    ["belt", 10],
    ["arm", 2],
    ["splitter", 1],
    ["mine", 1],
    ["chest", 1],
  ] as const) {
    rig.give(0, item, n);
  }
  rig.give(1, "sapling", 3);
  return rig;
}

/** The checks save: printed by `saves.print.test.ts` (`@@checks.json`), to import in the page. */
export function buildChecks(): SaveEnvelope {
  const rig = checksRig();
  return createEnvelope(saveGame, {
    worldId: "00000000-0000-4000-8000-00000000001a",
    name: "Mine or Die checks",
    createdAt: 1_700_000_000_000,
    savedAt: 1_700_000_100_000,
    kind: "background",
    ended: false,
    revision: 1,
    generatorVersion: GENERATOR_VERSION,
    run: { rng: 0x2345bcde, tick: rig.tick, round: 1, acts: {} },
    state: captureOf(rig),
  });
}
