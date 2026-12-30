/**
 * The cities that tests share. Making one takes over a second, and what the game works out from it (`WeakMap<City, …>`)
 * takes even longer. Test files share a process, so the few maps that most of them use are made once for all of them, with
 * all that was worked out from them.
 *
 * **Never change a city from here.** Its objects are frozen, so writing in them throws. Its lists of numbers cannot be
 * frozen: those are checked every time a city is handed out.
 *
 * These tests make their own with `makeCity`:
 * - One that writes in a city.
 * - One that has to see that the same settings give the same city.
 * - One about what is worked out bit by bit, such as the rounds of the boats. Here another file may have begun with that.
 *   What comes out is the same, but the order of a list can be another one.
 */
import { expect, vi } from "vitest";
import * as map from "./map/index";
// It tells the safehouses where their garage door is, as in the game. What is worked out for a shared city may not depend
// on which test file came first.
import "./play/chops";
import { PLAIN } from "./play/testspot";
import { settingsOf, tidyConfig } from "./room/config";

const { codeOf, defaults, LOOK_SETTINGS } = map;
// Before `asShared` puts `cityOf` in its place.
const { makeCity } = map;

/** Traffic, people, the clock, the weather: they decide how you look at a map, never which map it is. */
const LOOKS = new Set(LOOK_SETTINGS.map((s) => s.name));
/** The same for all settings that give the same city. */
const keyOf = (settings: map.Settings): string =>
  JSON.stringify(
    Object.entries(settings)
      .filter(([name]) => !LOOKS.has(name))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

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
const common = new Map<string, map.City>();
/** All others stay as long as the test file that asked for them. */
const own = new Map<string, map.City>();
let file: string | undefined;

/** Freezes all objects in it. Lists of numbers cannot be frozen. */
function freeze(it: unknown) {
  if (typeof it !== "object" || it === null || ArrayBuffer.isView(it) || Object.isFrozen(it))
    return;
  Object.freeze(it);
  for (const part of Object.values(it)) freeze(part);
}

/** The city of these settings: the same one for every test that asks for it. */
export function cityOf(settings: map.Settings): map.City {
  const { testPath } = expect.getState();
  if (testPath !== file) own.clear();
  file = testPath;
  const key = keyOf(settings);
  const kept = COMMON.has(key) ? common : own;
  const old = kept.get(key);
  if (old) {
    if (codeOf(old) === old.code) return old;
    throw new Error("A test changed a city that it shares with others: let it use `makeCity`");
  }
  const city = makeCity(settings);
  freeze(city);
  kept.set(key, city);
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
