/** A table with the whole game on it, for the tests that play on the runtime. */
import type { RealtimeHandle } from "@games/realtime";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { expect, vi } from "vitest";
import * as maker from "../map/generate";
import { hashText } from "../map/num";
import type { City } from "../map/types";
import { aimed } from "../play/aimed";
import { whichOf } from "../play/wished";
import { shopId } from "../shops/company";
import { across, densOf } from "../shops/den";
import { onMapOf } from "../shops/units";
import type { LiveCity } from "./city";
import { type Config, tidyConfig } from "./config";
import { game } from "./game";
import type { Action, Head } from "./head";
import {
  type Controls,
  NEUTRAL,
  type Pose,
  type Report,
  type Snapshot,
  type TownEvent,
} from "./wire";

export type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, TownEvent>;
export type Handle = RealtimeHandle<Head, Controls, Action, Snapshot, TownEvent>;

export function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** The loose cars, without those that are parked somewhere because somebody wants them, or wants them gone. */
export const looseIn = (live: LiveCity) =>
  live.town.loose.filter((c) => whichOf(c.from) < 0 && aimed(c.from) < 0);
/**
 * The map of the last table, and with which settings. Nearly all tests ask for the same small one, and making it was most of their time. With one
 * other setting the game makes its own, as always. It keeps only one.
 *
 * Only the map is kept, and not what hangs on it. A lot is worked out once for a city and remembered by it (`WeakMap`), such as who works in the
 * yards that somebody came by. So every table gets a copy of its own, down to the last part, as a page gets one from its worker.
 */
let kept: { key: string; city: City } | null = null;
/** What `does` gives, and a city that is asked for in there is a copy of the one of before when that is the same one. */
function onKept<T>(does: () => T): T {
  const { makeCity } = maker;
  // Somebody has the map maker in their own hands: the test, or the table in which this one is made.
  if (vi.isMockFunction(makeCity)) return does();
  const spy = vi.spyOn(maker, "makeCity").mockImplementation((settings) => {
    const key = JSON.stringify(settings);
    if (kept?.key !== key) kept = { key, city: makeCity(settings) };
    return structuredClone(kept.city);
  });
  try {
    return does();
  } finally {
    spy.mockRestore();
  }
}
/** The game, the city its worker made last, and the head as that worker has it. */
export function tracked() {
  const made: LiveCity[] = [];
  const world = must(game.world);
  let last: Head | null = null;
  const own = {
    ...game,
    tick: (...now: Parameters<typeof game.tick>) => {
      last = now[0];
      game.tick(...now);
    },
    world: {
      ...world,
      create: (input: Parameters<typeof world.create>[0]) => {
        // A save has to find its city again: that is only tested when it is really made once more.
        const city = input.save ? world.create(input) : onKept(() => world.create(input));
        made.push(city);
        return city;
      },
    },
  };
  const city = () => must(made[made.length - 1]);
  return { own: own as typeof game, city, head: () => must(last) };
}
export async function open(players: number, more: Partial<Config> = {}) {
  const { own, city, head } = tracked();
  const t = (await createRealtimeTable(own, { players })) as Table;
  const config = tidyConfig({ map: "One island", seed: "h", ...more });
  await t.run(must(t.sessions[0]).configure(config));
  await t.start();
  await t.advance(400);
  return { t, city, head };
}
export const idOf = (t: Table, i: number) => must(t.sessions[i]?.getSnapshot().me);
export const pose = (x: number, y: number, more: Partial<Pose> = {}): Pose => {
  const still = { h: 0, z: 0, dir: 0, v: 0, shop: 0, burns: false, sprays: false, helmet: false };
  const vitals = { health: 100, armour: 0, left: 0, arm: 0, blows: 0, sound: 0 };
  return { x, y, state: "walk", ...still, ...vitals, ...more };
};
export const says = (p: Pose, n = 1, r: Report[] = []): Controls => ({ ...NEUTRAL, p, n, r });
export const runOf = (t: Table, i = 0) => must(must(t.game(i)).game.run);
/** They all say where the day has to begin, and it does. */
export const votes = async (t: Table, places: number[]) => {
  for (const [i, place] of places.entries()) {
    const h = must(t.sessions[i]).attach() as Handle;
    expect((await t.run(h.act({ type: "pick", place }))).outcome).toBe("accepted");
  }
  await t.advance(2600);
};
/** On their feet in the first safehouse: at the spot where the next day begins, or `a` and `b` metres into it. */
export const inDen = (city: City, a = 27, b = 6.4) => {
  const den = must(densOf(city)[0]);
  const [x, y] = onMapOf(den, across(den, a), b);
  return pose(x, y, { shop: shopId(hashText(den.key)), state: "inside" });
};
/** Everybody's device is in the city, so it is the first day, and they stand in the safehouse. */
export const wakes = async (players: number, more: Partial<Config> = {}) => {
  const own = await open(players, { mode: "quota", ...more });
  const { x, y } = own.city().home;
  for (let i = 0; i < players; i++) own.t.setControls(i, says(pose(x + i, y)));
  await own.t.advance(400);
  await votes(own.t, Array(players).fill(0));
  for (let i = 0; i < players; i++) own.t.setControls(i, says(inDen(own.city().city)));
  await own.t.advance(1500);
  return own;
};
/** The same, and then they go out, so the day begins. */
export const begun = async (players: number, more: Partial<Config> = {}) => {
  const own = await wakes(players, more);
  const { home } = own.city();
  for (let i = 0; i < players; i++) own.t.setControls(i, says(pose(home.x + i, home.y)));
  await own.t.advance(600);
  return own;
};
