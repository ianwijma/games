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
import { toSave } from "./saves";
import { joinPlayer, leavePlayer } from "./seats";
import { createRig, type Rig } from "./testing";
import type { Controls, Head } from "./types";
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
    run: { rng: 0x2345bcde, tick: rig.tick, round: 1, acts: { p1: { n: 0, ok: true } } },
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
