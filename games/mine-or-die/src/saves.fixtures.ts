/**
 * Builders of worlds the save tests use and of the checked-in step 2 save under `test/saves/` (2C).
 * The version 15 fixtures of 2B (`d4.json`, `d4-at-limit.json`) are checked-in files: this build
 * writes version 16 saves, so it cannot make them again. The step 2 fixture is made here, printed
 * by `saves.print.test.ts` (`PRINT_SAVE=1`) and stored as `.json` (the spec names `.json.gz`; gzip is
 * the shell's, the fixture is the envelope itself).
 */
import { createEnvelope, type GameSaves, type SaveEnvelope, type SaveGame } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { dayTicks } from "./day";
import { game } from "./game";
import { GENERATOR_VERSION } from "./gen";
import type { ItemId } from "./items";
import type { RecipeId } from "./recipes";
import { toSave } from "./saves";
import { joinPlayer, leavePlayer } from "./seats";
import { createRig, type Rig } from "./testing";
import type { BuildingKind, Controls, Head, Rot } from "./types";
import { invOf } from "./worldstate";

/** The part of the definition the save functions read. */
export const saveGame: SaveGame<WorldSave<Head>> = {
  id: game.id,
  version: game.version,
  // `defineRealtimeGame` derives the hooks over the capture (head and world data); its type says `Head`.
  saves: game.saves as unknown as GameSaves<WorldSave<Head>>,
};

/** What the worker's capture hands the page: the head and the world's save data, from one tick. */
export function captureOf(rig: Rig): WorldSave<Head> {
  return { head: structuredClone(rig.head), world: toSave(rig.head, rig.world) };
}

/** Ends today's day with the quota met and starts the next one (what the owner does). */
export function finishDay(rig: Rig): void {
  rig.state.earned = rig.state.quota;
  rig.state.dayTick = dayTicks(rig.state.settings.dayMinutes) - 1;
  rig.step();
  if (rig.state.phase !== "shift") throw new Error("the day did not end");
  rig.act(0, { type: "continueDay" });
}

/** A rig in day `day`, as the owner would have played to it. */
export function rigInDay(day: number, players = 2, seed = 2024): Rig {
  const rig = createRig(players, { seed, config: { dayMinutes: 10 } });
  while (rig.state.day < day) finishDay(rig);
  return rig;
}

/** Someone joins with `device` and leaves again: their character stays, unassigned, with its items. */
export function leaveACharacter(rig: Rig, id: string, name: string, device: string): void {
  rig.head.picks[id] = { c: null, device };
  joinPlayer(rig.head, rig.world, { id, name }, rig.ctx());
  if (!rig.head.players[id]) throw new Error("no joiner");
  invOf(rig.world, id)[0] = { item: "gear", n: 7 };
  leavePlayer(rig.head, rig.world, id, rig.ctx());
}

/** A small factory, items in hands and a job and a craft in progress, and a minute walked. */
export function furnish(rig: Rig): void {
  const spot = rig.mineSpot("iron-ore", 2);
  if (!spot) throw new Error("no mine spot");
  rig.put("mine", spot.x, spot.y, 0);
  for (let i = 0; i < 4; i++) rig.put("belt", spot.x + 2 + i, spot.y, 0);
  rig.put("chest", spot.x + 6, spot.y, 0);
  rig.fill(spot.x + 3, spot.y, [["iron-ore", 3]], 9);
  rig.give(0, "plank", 12);
  rig.give(0, "gear", 3);
}

/** A hand job and a craft in progress: the world is saved in the middle of work. */
export function busy(rig: Rig): void {
  rig.give(1, "wood", 8);
  rig.act(1, { type: "craft", recipe: "plank", n: 5 });
  const ore = rig.find((t) => t.ore !== null);
  if (!ore) throw new Error("no ore");
  rig.place(0, ore.x + 0.5 - 1, ore.y + 0.5);
  rig.act(0, { type: "work", x: ore.x, y: ore.y });
  rig.run(20);
}

/** Walks both players for `ticks` ticks. */
export function walk(rig: Rig, ticks: number): void {
  const controls: Controls[] = [
    { x: 0.5, y: 0 },
    { x: 0, y: -0.5 },
  ];
  rig.run(ticks, controls);
}

/**
 * The step 3 world (3A): demand prices mid-recovery (stone sold most on day 1, now in stage 1,
 * copper ore already sold today), and a chain at work next to the pit: a chest feeds a smelter by
 * an arm, a second arm carries its plates into a crafter that makes gears, and a third arm puts
 * the gears in a second chest. It is saved with the smelter and the crafter mid-craft and an arm
 * mid-swing, so a load has to carry all three on. This is the live rig the fixture is saved from.
 */
export function step3Rig(): Rig {
  const rig = createRig(2, { seed: 2024, config: { dayMinutes: 10, priceMode: "demand" } });
  rig.state.names.p0 = "Bo";
  rig.state.names.p1 = "Cy";
  rig.state.plays.p0 = { c: "c1", name: "Bo", device: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
  rig.state.plays.p1 = { c: "c2", name: "Cy", device: "" };
  // Day 1: the pit takes 5 stone, the most sold of the day. Day 3: stone is back to stage 1.
  rig.place(0, 64.5, 62.5);
  rig.give(0, "stone", 5);
  rig.act(0, { type: "sell", slot: 0 });
  finishDay(rig);
  finishDay(rig);
  rig.give(0, "copper-ore", 2);
  rig.act(0, { type: "sell", slot: 0 });
  // The chain, east of the pit where the start area is clear.
  rig.place(0, 74.5, 63.5);
  rig.put("chest", 70, 60, 0);
  rig.put("arm", 71, 60, 0);
  rig.put("smelter", 72, 60, 0);
  rig.put("arm", 74, 60, 0);
  rig.put("crafter-2", 75, 60, 0);
  rig.put("arm", 78, 60, 0);
  rig.put("chest", 79, 60, 0);
  const feed = rig.chestAt(70, 60);
  if (!feed) throw new Error("no chest");
  feed[0] = { item: "iron-ore", n: 20 };
  feed[1] = { item: "coal", n: 10 };
  rig.act(0, { type: "machineRecipe", x: 72, y: 60, recipe: "iron-plate" });
  rig.act(0, { type: "machineRecipe", x: 75, y: 60, recipe: "gear" });
  const busy = (): boolean =>
    rig.machineAt(72, 60)?.w === 1 &&
    rig.machineAt(75, 60)?.w === 1 &&
    [71, 74, 78].some((x) => rig.armAt(x, 60)?.p === 1);
  for (let i = 0; i < 1000 && !busy(); i++) rig.step();
  if (!busy()) throw new Error("the chain never worked at once");
  return rig;
}

/** The step 3 fixture (`test/saves/step3.json`), made by `step3Rig`. */
export function buildStep3(): SaveEnvelope {
  const rig = step3Rig();
  return createEnvelope(saveGame, {
    worldId: "00000000-0000-4000-8000-000000000017",
    name: "Fixture step 3",
    createdAt: 1_700_000_000_000,
    savedAt: 1_700_000_100_000,
    kind: "background",
    ended: false,
    revision: 9,
    generatorVersion: GENERATOR_VERSION,
    run: { rng: 0x2345bcde, tick: rig.tick, round: 1, acts: {} },
    state: captureOf(rig),
  });
}

// -- the demo world (3A) ------------------------------------------------------------------------

/**
 * A machine of the demo world: where it stands, what it makes and what its slots hold when the
 * warm-up starts (`demoRig` runs the chain on from there).
 */
export interface DemoMachine {
  name: string;
  kind: BuildingKind;
  x: number;
  y: number;
  recipe: RecipeId;
  /** Items in each input slot. */
  in: number[];
  /** Coal in the fuel slot (smelters). */
  f?: number;
  /** Items in the output slot. */
  out: number;
}

/** A chest of the demo world and its stacks (a chest has 3 slots). */
export interface DemoChest {
  x: number;
  y: number;
  stacks: [ItemId, number][];
}

/**
 * The demo world: the whole 3A chain, from ore to machine kit to the pit, running by itself. Tile
 * coordinates; the pit is at 63..65 on both axes (seed 2024, side 128: open ground with no tree and
 * no ore from x 61 to 78 and y 58 to 73, checked in `demo.test.ts`). Stand at (71.5, 66.5) for the
 * best view of a phone (see `DEMO_SPOTS`). The map, x across, y down:
 *
 *      62 63 64 65 66 67 68 69 70 71 72 73 74 75 76 77
 *  58   .  .  o  >  ~  ~  ~  ~  ~  ~  ~  .  .  .  .  .     > v < ^  an arm, the way it faces
 *  59   .  .  .  .  .  .  .  .  .  .  v  .  .  .  .  .     ~        a belt
 *  60   .  .  P  P  P  .  C  C  C  .  I  I  .  G  G  G     #        the pit (63..65 x 63..65)
 *  61   w  >  P  P  P  >  C  C  C  <  I  I  >  G  G  G     o w s c  chests of ore, wood, stone, copper
 *  62   .  .  P  P  P  .  C  C  C  .  .  .  .  G  G  G     a b z    chests of X (z takes its kits)
 *  63   .  #  #  #  .  .  .  v  s  >  B  B  .  .  v  .     P plank crafter (Crafter I)
 *  64   .  #  #  #  .  .  K  K  K  <  B  B  .  M  M  M     G gear crafter (Crafter I)
 *  65   .  #  #  #  ~  <  K  K  K  <  ~  ~  <  M  M  M     W wire crafter (Crafter I)
 *  66   .  .  .  .  .  .  K  K  K  .  .  .  .  M  M  M     C crate crafter (Crafter II)
 *  67   .  .  .  .  .  .  .  .  .  .  .  .  .  .  ^  .     M motor crafter (Crafter II)
 *  68   .  .  .  .  .  .  .  .  .  .  .  .  .  W  W  W     K the kit crafter (Crafter III)
 *  69   .  .  .  .  .  .  .  .  c  >  U  U  >  W  W  W     X an extra Crafter III, for the walk
 *  70   a  >  X  X  X  .  .  .  .  .  U  U  .  W  W  W     I iron plates, U copper plates, B bricks
 *  71   b  >  X  X  X  .  .  .  .  .  .  .  .  .  .  .     (smelters)
 *  72   z  <  X  X  X  .  .  .  .  .  .  .  .  .  .  .
 *
 * What flows where:
 *  - iron: the mixed belt (13 ore to 1 coal, 7 tiles of it filled; chest `o` adds ore by an arm)
 *    runs along y 58 and turns down at x 72 into the arm at (72, 59), which feeds the iron smelter.
 *    Its plates go by two arms: west into the crate crafter C, east into the gear crafter G.
 *  - crates: chest `w` -> arm -> P (planks) -> arm -> C -> arm (69, 63) -> K.
 *  - motors: chest `c` -> arm -> U -> arm -> W (wire) -> arm (76, 67) -> M; G -> arm (76, 63) -> M;
 *    M -> arm (74, 65) -> a 2 tile belt -> arm (71, 65) -> K.
 *  - bricks: chest `s` -> arm -> B -> arm (71, 64) -> K.
 *  - kits: K -> arm (67, 65) -> a belt tile (66, 65) -> the pit.
 *  - X has 3 free tiles on its north, east and south and its chests and arms on the west only:
 *    chests a and b (crates, motors, bricks) feed it by two arms, an arm puts its kits in chest z.
 *
 * Smelters hold coal (the iron one also gets it from the belt); nothing is lit or fed by hand.
 */
export const DEMO_MACHINES: readonly DemoMachine[] = [
  { name: "iron", kind: "smelter", x: 72, y: 60, recipe: "iron-plate", in: [10], f: 6, out: 16 },
  { name: "copper", kind: "smelter", x: 72, y: 69, recipe: "copper-plate", in: [3], f: 8, out: 3 },
  { name: "brick", kind: "smelter", x: 72, y: 63, recipe: "brick", in: [4], f: 8, out: 6 },
  { name: "plank", kind: "crafter-1", x: 64, y: 60, recipe: "plank", in: [1], out: 10 },
  { name: "gear", kind: "crafter-1", x: 75, y: 60, recipe: "gear", in: [1], out: 4 },
  { name: "wire", kind: "crafter-1", x: 75, y: 68, recipe: "wire", in: [1], out: 10 },
  { name: "crate", kind: "crafter-2", x: 68, y: 60, recipe: "crate", in: [2, 1], out: 14 },
  { name: "motor", kind: "crafter-2", x: 75, y: 64, recipe: "motor", in: [1, 2], out: 4 },
  { name: "kit", kind: "crafter-3", x: 68, y: 64, recipe: "machine-kit", in: [2, 4, 2], out: 0 },
  { name: "extra", kind: "crafter-3", x: 64, y: 70, recipe: "machine-kit", in: [2, 2, 2], out: 0 },
];

/** The arms: x, y and the way they face (0: +x, 1: +y, 2: -x, 3: -y). Each takes from its back tile. */
export const DEMO_ARMS: readonly (readonly [number, number, Rot])[] = [
  [65, 58, 0], // iron ore chest -> the mixed belt
  [72, 59, 1], // the mixed belt -> iron smelter
  [63, 61, 0], // wood chest -> plank crafter
  [67, 61, 0], // planks -> crate crafter
  [71, 61, 2], // iron plates -> crate crafter
  [74, 61, 0], // iron plates -> gear crafter
  [69, 63, 1], // crates -> kit crafter
  [76, 63, 1], // gears -> motor crafter
  [71, 63, 0], // stone chest -> brick smelter
  [71, 64, 2], // bricks -> kit crafter
  [71, 65, 2], // the motor belt -> kit crafter
  [74, 65, 2], // motors -> the motor belt
  [76, 67, 3], // wire -> motor crafter
  [74, 69, 0], // copper plates -> wire crafter
  [71, 69, 0], // copper chest -> copper smelter
  [67, 65, 2], // kits -> the kit belt
  [63, 70, 0], // chest a -> the extra crafter
  [63, 71, 0], // chest b -> the extra crafter
  [63, 72, 2], // the extra crafter -> chest z
];

/** The belts: x, y and the way they flow. */
export const DEMO_BELTS: readonly (readonly [number, number, Rot])[] = [
  ...[66, 67, 68, 69, 70, 71].map((x): [number, number, Rot] => [x, 58, 0]),
  [72, 58, 1], // the mixed belt turns down into the arm at (72, 59)
  [73, 65, 2], // the motor belt
  [72, 65, 2],
  [66, 65, 2], // the kit belt: one tile, into the pit
];

/** The mixed belt, from its front tile back, and the tiles of its run. */
const ORE_BELT: readonly (readonly [number, number])[] = [
  [72, 58],
  ...[71, 70, 69, 68, 67, 66].map((x): [number, number] => [x, 58]),
];

/** 3 stacks of 20 of one item. */
const threeOf = (item: ItemId): [ItemId, number][] => [
  [item, 20],
  [item, 20],
  [item, 20],
];

const crates: [ItemId, number][] = [
  ["crate", 20],
  ["motor", 20],
  ["brick", 20],
];

/** The chests, filled beforehand: 3 stacks of 20 each. */
export const DEMO_CHESTS: readonly DemoChest[] = [
  { x: 64, y: 58, stacks: threeOf("iron-ore") },
  { x: 62, y: 61, stacks: threeOf("wood") },
  { x: 70, y: 63, stacks: threeOf("stone") },
  { x: 70, y: 69, stacks: threeOf("copper-ore") },
  { x: 62, y: 70, stacks: crates },
  { x: 62, y: 71, stacks: crates },
  { x: 62, y: 72, stacks: [] },
];

/**
 * Where the two players stand. Ola's spot is the best view of a phone (844 x 390 at zoom 1: a tile
 * is 52 x 26 px, so the view covers 16.2 tiles either way along x - y and 15 along x + y): from
 * (71.5, 66.5) every machine, the pit, the walk and all but the top left corner of the belt are in
 * view. Gus stands next to the pit.
 */
export const DEMO_SPOTS: readonly (readonly [number, number])[] = [
  [71.5, 66.5],
  [65.5, 66.5],
];

/** The mixed belt's items, front first: 13 ore, a coal, 13 ore, a coal ... */
const mixAt = (n: number): ItemId => (n % 14 === 13 ? "coal" : "iron-ore");

/**
 * The demo world: a 30 minute day, half over, with the chain of `DEMO_MACHINES` built and warmed up
 * until every machine has crafted and all four kinds (smelter, Crafter I, II and III) are in the
 * middle of a craft. Nobody builds or feeds anything by hand: arms do it all.
 */
export function demoRig(): Rig {
  const rig = createRig(2, { seed: 2024, config: { dayMinutes: 30, priceMode: "fixed" } });
  rig.state.names.p0 = "Ola";
  rig.state.names.p1 = "Gus";
  rig.state.plays.p0 = { c: "c1", name: "Ola", device: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
  rig.state.plays.p1 = { c: "c2", name: "Gus", device: "" };
  rig.run(dayTicks(30) / 2);
  rig.place(0, DEMO_SPOTS[0]?.[0] ?? 0, DEMO_SPOTS[0]?.[1] ?? 0);
  rig.place(1, DEMO_SPOTS[1]?.[0] ?? 0, DEMO_SPOTS[1]?.[1] ?? 0);
  for (const [x, y, rot] of DEMO_ARMS) rig.put("arm", x, y, rot);
  for (const [x, y, rot] of DEMO_BELTS) rig.put("belt", x, y, rot);
  for (const c of DEMO_CHESTS) {
    rig.put("chest", c.x, c.y, 0);
    const slots = rig.chestAt(c.x, c.y) ?? [];
    c.stacks.forEach(([item, n], i) => {
      slots[i] = { item, n };
    });
  }
  for (const m of DEMO_MACHINES) {
    rig.put(m.kind, m.x, m.y, 0);
    const state = rig.machineAt(m.x, m.y);
    if (!state) throw new Error(`no ${m.name}`);
    Object.assign(state, { r: m.recipe, in: [...m.in], out: m.out, ...(m.f ? { f: m.f } : {}) });
  }
  // The mixed belt: 7 full tiles, 28 items, front first (13 ore, a coal, 13 ore, a coal).
  ORE_BELT.forEach(([x, y], j) => {
    rig.fill(
      x,
      y,
      [0, 1, 2, 3].map((k) => [mixAt(4 * j + k), 1] as [ItemId, number]),
    );
  });
  // Warm-up: run until every machine has made something and the four kinds are mid-craft at once.
  const made = new Map<string, number>();
  const was = new Map<string, boolean>();
  const kinds: BuildingKind[] = ["smelter", "crafter-1", "crafter-2", "crafter-3"];
  for (let i = 0; i < 6000; i++) {
    rig.step();
    for (const m of DEMO_MACHINES) {
      const w = rig.machineAt(m.x, m.y)?.w === 1;
      if (was.get(m.name) && !w) made.set(m.name, (made.get(m.name) ?? 0) + 1);
      was.set(m.name, w);
    }
    const kit = rig.machineAt(68, 64);
    const ready =
      DEMO_MACHINES.every((m) => (made.get(m.name) ?? 0) >= 1) &&
      (made.get("kit") ?? 0) >= 2 &&
      (kit?.t ?? 0) >= 60 &&
      kinds.every((k) =>
        DEMO_MACHINES.some((m) => m.kind === k && rig.machineAt(m.x, m.y)?.w === 1),
      );
    if (ready) return rig;
  }
  throw new Error("the demo chain never settled");
}

/** The demo save: printed by `saves.print.test.ts` (`@@demo.json`), for the designer's script. */
export function buildDemo(): SaveEnvelope {
  const rig = demoRig();
  return createEnvelope(saveGame, {
    worldId: "00000000-0000-4000-8000-000000000018",
    name: "Mine or Die demo",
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

/**
 * The step 2 world (the first release's save, which 3A and 3B migrate from): the D4 world of 2B
 * made again by this build: day 4, mid-day, two players, a factory, an unassigned character, three
 * reports in the world.
 */
export function buildStep2(): SaveEnvelope {
  const rig = rigInDay(4);
  leaveACharacter(rig, "p2", "Dana", "11111111-2222-4333-8444-555555555555");
  rig.state.names.p0 = "Bo";
  rig.state.names.p1 = "Cy";
  rig.state.plays.p0 = { c: "c1", name: "Bo", device: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
  rig.state.plays.p1 = { c: "c2", name: "Cy", device: "" };
  furnish(rig);
  walk(rig, 2400);
  busy(rig);
  return createEnvelope(saveGame, {
    worldId: "00000000-0000-4000-8000-000000000016",
    name: "Fixture step 2",
    createdAt: 1_700_000_000_000,
    savedAt: 1_700_000_100_000,
    kind: "background",
    ended: false,
    revision: 7,
    generatorVersion: GENERATOR_VERSION,
    run: { rng: 0x1234abcd, tick: rig.tick, round: 1, acts: { p1: { n: 3, ok: true } } },
    state: captureOf(rig),
  });
}
