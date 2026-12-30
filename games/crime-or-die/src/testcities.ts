/**
 * The cities that tests share. Making one takes over a second, and what the game works out from it (`WeakMap<City, …>`)
 * takes even longer. Test files share a process, so the few maps that most of them use are made once for all of them, with
 * all that was worked out from them.
 *
 * **Never change a city from here.** Its objects are frozen, so writing in them throws. Its lists of numbers cannot be
 * frozen: those are checked every time a city is handed out.
 *
 * **A shared city is warm: it is not what a fresh session starts with.** The game works out some things only when somebody
 * comes near. Here the yards are done already, so their workers, forklifts and dump trucks are there before anybody came.
 * And other files may have begun with the boats, the tractors and the stations.
 *
 * These tests make their own city with `makeCity`:
 * - One that writes in a city.
 * - One that has to see that the same settings give the same city.
 * - One about the first time that somebody comes near: yards, quarries, rounds of boats and tractors (`rounds.at`), and
 *   stations that get ready. In a shared city "the first tug" would be another one from run to run too.
 */
import { expect, vi } from "vitest";
import * as map from "./map/index";
// It tells the safehouses where their garage door is, as in the game. What is worked out for a shared city may not depend
// on which test file came first.
import "./play/chops";
import { PLAIN } from "./play/testspot";
import { settingsOf, tidyConfig } from "./room/config";
import { homesOf } from "./room/homes";
import { Flow } from "./traffic/flow";

const { defaults, LOOK_SETTINGS, withQuays } = map;
// Before `asShared` puts `cityOf` in its place.
const { makeCity } = map;

/** Traffic, people, the clock, the weather: they decide how you look at a map, never which map it is. */
const LOOKS = new Set(LOOK_SETTINGS.map((s) => s.name));
/** The same for all settings that give the same city. Null: a value in it cannot be written down, such as NaN. */
function keyOf(settings: map.Settings): string | null {
  const all = Object.entries(settings).filter(([name]) => !LOOKS.has(name));
  if (all.some(([, v]) => v === undefined || (typeof v === "number" && !Number.isFinite(v))))
    return null;
  return JSON.stringify(all.sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The maps that many files use. They stay as long as the process. */
const COMMON = new Set(
  [
    defaults(),
    { ...defaults(), ...PLAIN },
    { ...defaults(), railway: false },
    // Of the tests that play on the runtime: see `room/testtable.ts`.
    settingsOf(tidyConfig({ map: "One island", seed: "h" }), () => 0),
  ].map(keyOf),
);
interface Kept {
  city: map.City;
  /** All lists of numbers in it, and what was in them. */
  lists: ReadonlySet<ArrayBufferView>;
  print: number;
}
const common = new Map<string, Kept>();
/** All others stay as long as the test file that asked for them. */
const own = new Map<string, Kept>();
let file: string | undefined;

/** Freezes all objects in it, and gives the lists of numbers: those cannot be frozen. */
function freeze(it: unknown, lists = new Set<ArrayBufferView>(), seen = new Set<unknown>()) {
  if (typeof it !== "object" || it === null || seen.has(it)) return lists;
  seen.add(it);
  if (ArrayBuffer.isView(it)) return lists.add(it);
  Object.freeze(it);
  for (const part of Object.values(it)) freeze(part, lists, seen);
  return lists;
}
/** Another number when anything in these lists is another one. */
function printOf(lists: ReadonlySet<ArrayBufferView>): number {
  let h = 0x811c9dc5;
  for (const { buffer, byteOffset, byteLength } of lists) {
    const bytes = new Uint8Array(buffer, byteOffset, byteLength);
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ (bytes[i] as number), 0x01000193);
  }
  return h;
}

/**
 * It, the same city with its harbours, and what the game keeps of both in lists of its own: those are shared as well. Not
 * all of them: the rest takes too long to work out for who does not need it.
 */
function withAll(city: map.City): readonly unknown[] {
  return [city, withQuays(city)].flatMap((of) => {
    // Who works in the yards is worked out when somebody comes near, and then stands in line in that order. Now that is
    // the same whichever test file comes first.
    const { works } = new Flow(of, []);
    for (const _ of works.work());
    const harbours = [map.quaysOf(of), map.piersOf(of), map.ferriesOf(of), map.mooringsOf(of)];
    return [of, ...harbours, map.baysOf(of), homesOf(of), works.machines, works.crew];
  });
}

/** The city of these settings: the same one for every test that asks for it. */
export function cityOf(settings: map.Settings): map.City {
  const { testPath } = expect.getState();
  if (testPath !== file) own.clear();
  file = testPath;
  const key = keyOf(settings);
  if (key === null) return makeCity(settings);
  const kept = COMMON.has(key) ? common : own;
  const old = kept.get(key);
  if (old) {
    if (printOf(old.lists) === old.print) return old.city;
    throw new Error("A test changed a city that it shares with others: let it use `makeCity`");
  }
  const city = makeCity(settings);
  const lists = freeze(kept === common ? withAll(city) : city);
  kept.set(key, { city, lists, print: printOf(lists) });
  return city;
}

/** The game makes its city by itself, in `room/game.ts`. While this runs it gets the one that tests share. */
export function asShared<T>(run: () => T): T {
  const spy = vi.spyOn(map, "makeCity").mockImplementation(cityOf);
  try {
    return run();
  } finally {
    spy.mockRestore();
  }
}
