/** Cities that a device keeps, and that a saved world opens from. */
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { packLevel } from "../level/index";
import { mapPart } from "../level/mapparts";
import { generate, makeCity } from "../map/generate";
import { fromQuery, GENERATOR_VERSION, MAKER, toQuery } from "../map/link";
import { harboursOf, piersOf, withQuays } from "../map/quays";
import { defaults, MAP_SETTINGS, type Settings } from "../map/settings";
import { LiveCity } from "./city";
import { newSettings, settingsOf, tidyConfig } from "./config";
import { game } from "./game";
import type { Head } from "./head";
import { keptCityOf } from "./keptcity";
import {
  isOld,
  keepCity,
  keepLevel,
  keepShown,
  keptCity,
  keptLevel,
  MOST_LEVELS,
  madeBy,
  opens,
  PATIENCE,
  putReady,
  takeReady,
} from "./levels";
import { newParts } from "./roundparts";
import type { SavedWorld } from "./saved";
import { type Scope, waits } from "./waits";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type Bytes = Uint8Array<ArrayBuffer>;
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const settings: Settings = { ...defaults(), "island-count": 1, seed: "old" };
const city = makeCity(settings);
let file: Bytes;
beforeAll(async () => {
  file = (await packLevel(city, { name: "x", settings })) as Bytes;
});
/** Another storage, or none at all. */
const storage = (value: IDBFactory | undefined) =>
  Object.defineProperty(globalThis, "indexedDB", { value, configurable: true, writable: true });
beforeEach(() => {
  storage(new IDBFactory());
});
const small = (n: number) => Uint8Array.from([n, n, n]) as Bytes;
/** The name of the code, as in a release. Here it has none. */
const BUILD = "0.9.0";
const goesOn = async () => true;
const OLD = { generator: 18, release: null };

describe("the cities a device keeps", () => {
  test("those of before, under their map code, are thrown away once", async () => {
    const opens = (version: number, make?: (db: IDBDatabase) => void) =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("crime-or-die:levels", version);
        request.onupgradeneeded = () => make?.(request.result);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const old = await opens(1, (db) => {
      const store = db.createObjectStore("levels", { keyPath: "code" });
      store.createIndex("used", "used");
      store.put({ code: city.code, bytes: small(1), used: 5 });
    });
    old.close();
    expect(await keepLevel("new", small(7))).toBe(true);
    expect([...must(await keptLevel("new")).bytes]).toEqual([7, 7, 7]);
    const now = await opens(2);
    expect([...now.objectStoreNames]).toEqual(["made"]);
    now.close();
    // A page of before that is still open somewhere cannot use it any more. It does without, as in a private window.
    await expect(opens(1)).rejects.toThrow();
  });

  test("one comes back as it was, and what is not there is not there", async () => {
    expect(await keptLevel("ABCDEF")).toBeNull();
    expect(await keepLevel("ABCDEF", small(7))).toBe(true);
    expect([...must(await keptLevel("ABCDEF")).bytes]).toEqual([7, 7, 7]);
  });

  test("the one that was used longest ago goes", async () => {
    let now = 1000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now++);
    for (let k = 0; k < MOST_LEVELS; k++) await keepLevel(`CITY${k}`, small(k));
    // Somebody plays in the first one again.
    await keptLevel("CITY0");
    await keepLevel("NEWEST", small(99));
    expect(await keptLevel("CITY0")).not.toBeNull();
    expect(await keptLevel("CITY1")).toBeNull();
    expect(await keptLevel("NEWEST")).not.toBeNull();
    clock.mockRestore();
  });

  test("when the storage answers, nobody goes on waiting for it", async () => {
    // Only these two: the storage of the tests has a clock of its own.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      expect(await keepLevel("ABCDEF", small(7))).toBe(true);
      expect(await keptLevel("ABCDEF")).not.toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test("without storage nothing breaks", async () => {
    // As in a private window of some browsers.
    storage(undefined);
    expect(await keepLevel("ABCDEF", small(1))).toBe(false);
    expect(await keepShown(settings, withQuays(city), goesOn, BUILD)).toBe(false);
    expect(await keptLevel("ABCDEF")).toBeNull();
  });

  test("a city is kept as a file that opens as exactly that city", async () => {
    // The settings make another city than they play in: that is of no use.
    expect(await keepCity(settings, "ZZZZZZ", goesOn, BUILD)).toBe(false);
    expect(await keptCity(settings, BUILD)).toBeNull();
    expect(await keepCity(settings, city.code, goesOn, BUILD)).toBe(true);
    expect(must(await keptCity(settings, BUILD)).city).toEqual(city);
  });

  test("its harbours lie beside it, and nobody works them out again", async () => {
    const whole = withQuays(city);
    const own = must(harboursOf(whole));
    expect(own.piers.length).toBeGreaterThan(0);
    await keepCity(settings, city.code, goesOn, BUILD);
    const kept = must(await keptCity(settings, BUILD));
    expect(kept.harbours).toEqual(own);
    // The city itself is still the one that was made, and with them it is the same as anybody makes it.
    expect(kept.city).toEqual(city);
    expect(withQuays(kept.city)).toEqual(whole);

    // With one pier less it shows whether they are taken from here.
    const made = madeBy(settings, BUILD);
    const fewer = { ...own, piers: own.piers.slice(1) };
    await keepLevel(made, file, fewer);
    const level = must(await keptCity(settings, BUILD));
    expect(piersOf(withQuays(level.city))).toHaveLength(own.piers.length - 1);
    // Those of another city are never used, and without any they are worked out.
    for (const odd of [{ ...fewer, code: "ZZZZZZ" }, undefined]) {
      await keepLevel(made, file, odd);
      const { city: bare } = must(await keptCity(settings, BUILD));
      expect(piersOf(withQuays(bare))).toEqual(own.piers);
    }
  });

  describe("the one that the lobby shows", () => {
    const whole = withQuays(city);
    const shown = (seed: string) => keepShown({ ...settings, seed }, whole, goesOn, BUILD);
    const eight = Array.from({ length: MOST_LEVELS }, (_, k) => `${k}`);
    /** Which of these seeds are here. */
    const names = async () => {
      const found: string[] = [];
      for (const seed of ["a", "b", "old", ...eight]) {
        if (await keptLevel(madeBy({ ...settings, seed }, BUILD))) found.push(seed);
      }
      return found;
    };
    const plays = (seed: string) => keepLevel(madeBy({ ...settings, seed }, BUILD), small(1));

    test("opens as exactly that city, with its harbours beside it", async () => {
      expect(await shown("old")).toBe(true);
      const kept = must(await keptCity(settings, BUILD));
      expect(kept.city).toEqual(city);
      expect(kept.harbours).toEqual(harboursOf(whole));
    });
    test("has one place, and pushes out none that they played in", async () => {
      for (const seed of eight) await plays(seed);
      for (const seed of ["a", "b"]) expect(await shown(seed)).toBe(true);
      expect(await names()).toEqual(["b", ...eight]);
    });
    test("becomes one of those when they play in it, as it is and not made again", async () => {
      await shown("old");
      let asked = 0;
      const counts = async () => ++asked > 0;
      expect(await keepCity(settings, city.code, counts, BUILD)).toBe(true);
      expect(asked).toBe(0);
      // The next seed in the lobby does not take its place any more.
      await shown("a");
      expect(await names()).toEqual(["a", "old"]);
      expect(must(await keptCity(settings, BUILD)).harbours).toEqual(harboursOf(whole));
      // And it counts as one of the eight: the last one goes when there are so many newer ones.
      for (const seed of eight) await plays(seed);
      expect(await names()).not.toContain("old");
    });
    test("is not kept when nobody waits for it, without a name for this code, or when it cannot be packed", async () => {
      expect(await keepShown(settings, whole, async () => false, BUILD)).toBe(false);
      expect(await keepShown(settings, whole, goesOn, null)).toBe(false);
      const odd = { ...city, code: "ZZZZZZ" };
      expect(await keepShown(settings, odd, goesOn, BUILD)).toBe(false);
      expect(await names()).toEqual([]);
    });
    test("a broken one is thrown away", async () => {
      await keepLevel(`lobby ${madeBy(settings, BUILD)}`, small(3));
      expect(await keptCity(settings, BUILD)).toBeNull();
      expect(await names()).toEqual([]);
    });
  });

  test("it is found by how it was made, and never by anything else", async () => {
    await keepLevel(madeBy(settings, BUILD), file);
    const finds = async (own: Settings, build: string | null = BUILD) =>
      (await keptCity(own, build))?.code ?? null;
    expect(await finds(settings)).toBe(city.code);
    // The same city, seen in another way, and out of the link of a save.
    expect(await finds({ ...settings, weather: "rain", "day-length": 7 })).toBe(city.code);
    expect(await finds(fromQuery(toQuery(settings, { changedOnly: true })).settings)).toBe(
      city.code,
    );
    expect(await finds({ seed: "old", "island-count": 1 })).toBe(city.code);
    // Every setting of the map counts.
    for (const { name } of MAP_SETTINGS) {
      const v = settings[name];
      const other = typeof v === "number" ? v + 1 : typeof v === "boolean" ? !v : `${v}x`;
      expect(await finds({ ...settings, [name]: other }), name).toBeNull();
    }
    // Another release, another push to the same preview, and a build that has no name.
    for (const build of ["0.9.1", "0.9.0-pr-12-abcdef1", "", null]) {
      expect(await finds(settings, build), String(build)).toBeNull();
    }
  });

  test("without a name for this code nothing is kept", async () => {
    let asked = 0;
    const counts = async () => ++asked > 0;
    expect(await keepCity(settings, city.code, counts, null)).toBe(false);
    expect(asked).toBe(0);
  });

  test("a broken file is thrown away, and a whole one can come in its place", async () => {
    const made = madeBy(settings, BUILD);
    for (const broken of [small(3), file.slice(0, file.length / 2), new Uint8Array() as Bytes]) {
      await keepLevel(made, broken);
      expect(await keptCity(settings, BUILD)).toBeNull();
      expect(await keptLevel(made)).toBeNull();
    }
    await keepLevel(made, file);
    expect(must(await keptCity(settings, BUILD)).code).toBe(city.code);
  });

  test("whenever they leave, nothing is kept after that", async () => {
    let asked = 0;
    expect(await keepCity(settings, city.code, async () => ++asked > 0, BUILD)).toBe(true);
    const times = asked;
    // After every step of the map, and once more when the file is packed, and when the harbours are there.
    expect(times).toBe([...generate(settings)].length + 2);
    // After the first step, and after the very last moment that it asks.
    for (const last of [1, times]) {
      storage(new IDBFactory());
      asked = 0;
      expect(await keepCity(settings, city.code, async () => ++asked < last, BUILD)).toBe(false);
      expect(asked).toBe(last);
      expect(await keptLevel(madeBy(settings, BUILD))).toBeNull();
    }
  });
});

test("the city of another release is another one", () => {
  expect(isOld(toQuery(settings))).toBe(false);
  expect(isOld(toQuery(settings, { maker: OLD }))).toBe(true);
  expect(isOld(toQuery(settings, { maker: { ...MAKER, release: "0.1.0" } }))).toBe(true);
  // Without the name of its release nobody knows.
  expect(isOld(toQuery(settings, { maker: { ...MAKER, release: null } }))).toBe(true);
  expect(opens(GENERATOR_VERSION)).toBe(true);
  // From long ago, and from a version this one does not know.
  expect(opens(9)).toBe(false);
  expect(opens(GENERATOR_VERSION + 1)).toBe(false);
});

describe("a worker that waits for a file", () => {
  /** A thread to talk to, and what the runtime in it heard. */
  function thread(before: (m: unknown) => Promise<void> | null) {
    const heard: unknown[] = [];
    let say: (event: { data: unknown }) => void = () => {};
    const scope: Scope = {
      postMessage() {},
      addEventListener: (_type, listener) => {
        say = listener;
      },
    };
    waits(scope, before).addEventListener("message", (e) => heard.push(e.data));
    return { heard, say: (data: unknown) => say({ data }) };
  }
  const tick = () => new Promise((r) => setTimeout(r));

  test("everything goes on at once when there is nothing to wait for", () => {
    const { heard, say } = thread(() => null);
    say(1);
    say(2);
    expect(heard).toEqual([1, 2]);
  });

  test("what comes after it waits as well, and the order stays", async () => {
    const goOn: (() => void)[] = [];
    const { heard, say } = thread((m) =>
      String(m).startsWith("slow") ? new Promise((r) => goOn.push(r)) : null,
    );
    for (const m of ["a", "slow 1", "b", "slow 2", "c"]) say(m);
    expect(heard).toEqual(["a"]);
    goOn[0]?.();
    await tick();
    expect(heard).toEqual(["a", "slow 1", "b"]);
    say("d");
    goOn[1]?.();
    await tick();
    expect(heard).toEqual(["a", "slow 1", "b", "slow 2", "c", "d"]);
  });

  test("a file that does not open holds nothing up", async () => {
    const { heard, say } = thread(() => Promise.reject(new Error("no")));
    say("a");
    await tick();
    expect(heard).toEqual(["a"]);
  });
});

describe("a saved world", () => {
  const world = must(game.world);
  const config = tidyConfig({ map: "One island" });
  const saveOf = (live: LiveCity) => {
    const [police, ammo, breaks] = ["normal", "normal", "walls"] as const;
    const rules = { friendly: true, wait: 3, police, ammo, breaks, later: 0, sky: null, run: null };
    const city = { map: "", code: "", start: 0, since: 0, dice: null, home: null };
    const head = { ...city, ...rules, ...newParts(), players: {} };
    const data = world.toSave(head, live) as unknown as { head: Head; world: SavedWorld };
    const map = toQuery(live.settings, { changedOnly: true });
    return { head: { ...data.head, map }, world: data.world };
  };
  const load = (save: object) => ({ t: "load", world: { seed: 1, save } });

  /** Waits for the file, and says whether it was there. The city stays ready for the world. */
  const opened = async (message: object, own: Settings) => {
    await keptCityOf(message, BUILD);
    const found = takeReady(own);
    if (found) putReady(own, found);
    return found;
  };

  test("opens from its file, with everything where it was", async () => {
    const live = new LiveCity(city, settings, 100);
    const lamp = must(live.town.stands.kerbsNear(live.home.x, live.home.y)[0]);
    live.town.stands.take(lamp.key, lamp.x, lamp.y);
    const save = saveOf(live);
    await keepLevel(madeBy(settings, BUILD), file);
    // Here the code has no name, so nobody looks.
    expect(keptCityOf(load(save))).toBeNull();
    const ready = must(await opened(load(save), settings));
    const again = world.create({ config, seed: 1, save: save as never });
    // It is there, so nobody makes it once more.
    expect(again.city.islands[0]?.buildings).toBe(ready.islands[0]?.buildings);
    expect(again.city.code).toBe(city.code);
    expect(again.town.stands.taken.has(lamp.key)).toBe(true);
    // The world has it now, and nobody else holds it.
    expect(takeReady(settings)).toBeNull();
  });

  test("is made when its file is not here", async () => {
    const small = { ...settings, seed: "not kept" };
    const save = saveOf(new LiveCity(makeCity(small), small, 100));
    expect(await opened(load(save), small)).toBeNull();
    const again = world.create({ config, seed: 1, save: save as never });
    expect(again.city.code).toBe(save.head.code);
  });

  test("a new one opens from the file of the same city, whichever way it begins", async () => {
    // The city of a tiny map under the name of theirs. So it shows whether `create` took what was opened, and asked for the same settings.
    for (const seed of ["old", ""]) {
      const own = tidyConfig({ map: "One island", mode: "quota", seed });
      const theirs = newSettings(own, 41);
      await keepLevel(madeBy(theirs, BUILD), file);
      for (const message of [
        { t: "start", config: own, seed: 41 },
        { t: "load", config: own, world: { seed: 41, save: null } },
      ]) {
        const ready = must(await opened(message, theirs));
        const live = world.create({ config: own, seed: 41, save: null });
        expect(live.city.islands[0]?.buildings).toBe(ready.islands[0]?.buildings);
        expect(live.settings).toEqual(theirs);
      }
    }
  });

  test("a new one opens from the city that the lobby showed, in both modes", async () => {
    for (const mode of ["roam", "quota"] as const) {
      const own = tidyConfig({ map: "One island", mode, seed: "old" });
      // What the lobby asks for: see `WorldMap`. Here the city of a tiny map goes under that name.
      const asked = mapPart(settingsOf(own, () => 0));
      expect(await keepShown(asked, withQuays(city), goesOn, BUILD)).toBe(true);
      const ready = await opened({ t: "start", config: own, seed: 41 }, newSettings(own, 41));
      expect(must(ready).code, mode).toBe(city.code);
      takeReady(newSettings(own, 41));
    }
  });

  test("waits no longer than it takes to make the city, when the storage never answers", async () => {
    const save = saveOf(new LiveCity(city, settings, 100));
    vi.useFakeTimers();
    try {
      // As a browser that waits for another tab, and says nothing.
      storage({ open: () => ({}) } as unknown as IDBFactory);
      let goesOn = false;
      const waited = must(keptCityOf(load(save), BUILD)).then(() => {
        goesOn = true;
      });
      await vi.advanceTimersByTimeAsync(PATIENCE - 1);
      expect(goesOn).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await waited;
      expect(goesOn).toBe(true);
      // And only once: after that nobody asks it any more.
      expect(await keptCity(settings, BUILD)).toBeNull();
      expect(await keepLevel("x", small(1))).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test("no other message waits for a file", () => {
    const odd = [{ head: {} }, { head: { map: 3 } }, {}, 7].map((save) => load(save as object));
    for (const m of [null, "load", { t: "controls" }, { t: "load", sim: 2 }, ...odd]) {
      expect(keptCityOf(m, BUILD), JSON.stringify(m)).toBeNull();
    }
  });
});
