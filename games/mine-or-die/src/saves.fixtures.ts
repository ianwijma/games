/**
 * Builders of the checked-in saves under `test/saves/` (2B) and of worlds the save tests use. A
 * fixture is made here, printed by `saves.print.test.ts` (`PRINT_SAVE=1`) and stored as `.json`
 * (the spec names `.json.gz`; gzip is the shell's, the fixture is the envelope itself).
 */
import { createEnvelope, createRandom, type SaveEnvelope, type SaveGame } from "@games/game";
import { dayTicks } from "./day";
import { game } from "./game";
import { GENERATOR_VERSION } from "./gen";
import { bound, worldLimit } from "./limit";
import { joinPlayer, leavePlayer } from "./seats";
import { createRig, type Rig } from "./testing";
import type { Controls, Event, State } from "./types";

/** The part of the definition the save functions read. */
export const saveGame: SaveGame<State> = {
  id: game.id,
  version: game.version,
  saves: game.saves as NonNullable<typeof game.saves>,
};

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

const ctxOf = (rig: Rig) => ({
  tick: rig.tick,
  random: createRandom(rig.tick + 1),
  seats: rig.state.seats,
  emit: (_e: Event) => {},
  owner: rig.owner,
  keep: () => {},
});

/** Someone joins with `device` and leaves again: their character stays, unassigned, with its items. */
export function leaveACharacter(rig: Rig, id: string, name: string, device: string): void {
  rig.state.picks[id] = { c: null, device };
  joinPlayer(rig.state, { id, name }, ctxOf(rig));
  const p = rig.state.players[id];
  if (!p) throw new Error("no joiner");
  p.inv[0] = { item: "gear", n: 7 };
  leavePlayer(rig.state, id, ctxOf(rig));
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

/** The D4 world: day 4, mid-day, two players, a factory, an unassigned character, three kept days. */
export function buildD4(): SaveEnvelope {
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
    worldId: "00000000-0000-4000-8000-000000000004",
    name: "Fixture D4",
    createdAt: 1_700_000_000_000,
    savedAt: 1_700_000_100_000,
    kind: "background",
    ended: false,
    revision: 7,
    generatorVersion: GENERATOR_VERSION,
    run: { rng: 0x1234abcd, tick: rig.tick, round: 1, acts: { p1: { n: 3, ok: true } } },
    state: rig.state,
    kept: Object.fromEntries(rig.kept) as never,
  });
}

/**
 * The D4 world filled to the limit (for 2C): empty belts and then single felled trees until `bound`
 * is within 175 bytes of `worldLimitBytes`.
 */
export function buildD4AtLimit(): SaveEnvelope {
  const rig = rigInDay(4);
  leaveACharacter(rig, "p2", "Dana", "11111111-2222-4333-8444-555555555555");
  furnish(rig);
  walk(rig, 600);
  busy(rig);
  const limit = worldLimit();
  const seats = rig.state.seats;
  const side = rig.state.settings.side;
  // Belts first (big in the bound, small in the file), a row at a time on open ground.
  const spot = rig.mineSpot("iron-ore", 2);
  if (!spot) throw new Error("no mine spot");
  let y = spot.y + 3;
  let x = spot.x;
  while (bound(rig.state, seats) < limit - 600 && y < side - 2) {
    rig.put("belt", x, y, 0);
    x += 1;
    if (x >= side - 2) {
      x = spot.x;
      y += 1;
    }
  }
  // Single trees to land close under the limit: a record costs about nine bytes in the bound.
  let index = 0;
  while (bound(rig.state, seats) < limit - 90) {
    const cx = 0;
    const cy = 0;
    const key = `${cx},${cy}`;
    const delta = rig.state.chunks[key] ?? {};
    rig.state.chunks[key] = delta;
    delta.trees = { ...delta.trees, [String(index)]: 0 };
    index += 1;
  }
  return createEnvelope(saveGame, {
    worldId: "00000000-0000-4000-8000-0000000000d4",
    name: "Fixture D4 at the limit",
    createdAt: 1_700_000_000_000,
    savedAt: 1_700_000_200_000,
    kind: "dayEnd",
    ended: false,
    revision: 12,
    generatorVersion: GENERATOR_VERSION,
    run: { rng: 0x0badf00d, tick: rig.tick, round: 1, acts: {} },
    state: rig.state,
    kept: Object.fromEntries(rig.kept) as never,
  });
}
