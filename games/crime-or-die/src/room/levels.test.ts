/** Cities that a device keeps, and that a saved world opens from. */
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { openLevel, packLevel } from "../level/index";
import { generate, makeCity } from "../map/generate";
import { GENERATOR_VERSION, MAKER, type Maker, toQuery } from "../map/link";
import { defaults } from "../map/settings";
import { LiveCity } from "./city";
import { tidyConfig } from "./config";
import { game } from "./game";
import type { Head } from "./head";
import { keptCityOf, PATIENCE } from "./keptcity";
import { isOld, keepCity, keepLevel, keptLevel, MOST_LEVELS, opens, readyCity } from "./levels";
import { newParts } from "./roundparts";
import type { SavedWorld } from "./saved";
import { type Scope, waits } from "./waits";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type Bytes = Uint8Array<ArrayBuffer>;
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const settings = { ...defaults(), "island-count": 1, seed: "old" };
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
const OLD = { generator: 18, release: null };

describe("the cities a device keeps", () => {
  test("one comes back as it was, and what is not there is not there", async () => {
    expect(await keptLevel("ABCDEF")).toBeNull();
    expect(await keepLevel("ABCDEF", small(7))).toBe(true);
    expect([...must(await keptLevel("ABCDEF"))]).toEqual([7, 7, 7]);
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

  test("without storage nothing breaks", async () => {
    // As in a private window of some browsers.
    storage(undefined);
    expect(await keepLevel("ABCDEF", small(1))).toBe(false);
    expect(await keptLevel("ABCDEF")).toBeNull();
  });

  test("a city is kept as a file that opens as exactly that city", async () => {
    expect(await keepCity(settings, city.code)).toBe(true);
    const level = await openLevel(must(await keptLevel(city.code)));
    expect(level.city.code).toBe(city.code);
    // The settings make another city than they play in: that is of no use.
    expect(await keepCity(settings, "ZZZZZZ")).toBe(false);
    expect(await keptLevel("ZZZZZZ")).toBeNull();
  });
  test("whenever they leave, nothing is kept after that", async () => {
    let asked = 0;
    expect(await keepCity(settings, city.code, async () => ++asked > 0)).toBe(true);
    const times = asked;
    // After every step of the map, and once more when the file is packed.
    expect(times).toBe([...generate(settings)].length + 1);
    // After the first step, and after the very last moment that it asks: the file is packed then.
    for (const last of [1, times]) {
      storage(new IDBFactory());
      asked = 0;
      expect(await keepCity(settings, city.code, async () => ++asked < last)).toBe(false);
      expect(asked).toBe(last);
      expect(await keptLevel(city.code)).toBeNull();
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
  const saveOf = (live: LiveCity, maker?: Maker) => {
    const [police, ammo, breaks] = ["normal", "normal", "walls"] as const;
    const rules = { friendly: true, wait: 3, police, ammo, breaks, later: 0, sky: null, run: null };
    const city = { map: "", code: "", start: 0, since: 0, dice: null, home: null };
    const head = { ...city, ...rules, ...newParts(), players: {} };
    const data = world.toSave(head, live) as unknown as { head: Head; world: SavedWorld };
    const map = toQuery(live.settings, { changedOnly: true, maker });
    return { head: { ...data.head, map }, world: data.world };
  };
  const load = (save: object) => ({ t: "load", world: { seed: 1, save } });

  test("of this release opens from its file, with everything where it was", async () => {
    const live = new LiveCity(city, settings, 100);
    const lamp = must(live.town.stands.kerbsNear(live.home.x, live.home.y)[0]);
    live.town.stands.take(lamp.key, lamp.x, lamp.y);
    const save = saveOf(live);
    expect(readyCity(city.code)).toBeNull();
    await keepLevel(city.code, file);
    // In a preview, and here, another push can make another city under the same name. So there nobody opens the file.
    expect(keptCityOf(load(save))).toBeNull();
    await keptCityOf(load(save), true);
    // It is there, so nobody makes it once more.
    const ready = must(readyCity(city.code));
    const again = world.create({ config, seed: 1, save: save as never });
    expect(again.city.islands[0]?.buildings).toBe(ready.islands[0]?.buildings);
    expect(again.city.code).toBe(city.code);
    expect(again.town.stands.taken.has(lamp.key)).toBe(true);
  });

  test("of this release is made when its file is not here", async () => {
    const small = { ...settings, seed: "not kept" };
    const save = saveOf(new LiveCity(makeCity(small), small, 100));
    await keptCityOf(load(save), true);
    expect(readyCity(save.head.code)).toBeNull();
    const again = world.create({ config, seed: 1, save: save as never });
    expect(again.city.code).toBe(save.head.code);
  });

  test("waits no longer than it takes to make the city, when the storage never answers", async () => {
    const save = saveOf(new LiveCity(city, settings, 100));
    vi.useFakeTimers();
    try {
      // As a browser that waits for another tab, and says nothing.
      storage({ open: () => ({}) } as unknown as IDBFactory);
      let goesOn = false;
      const waited = must(keptCityOf(load(save), true)).then(() => {
        goesOn = true;
      });
      await vi.advanceTimersByTimeAsync(PATIENCE - 1);
      expect(goesOn).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await waited;
      expect(goesOn).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  test("of another release, or one that is still to be made, does not wait for a file", () => {
    expect(keptCityOf({ t: "start" }, true)).toBeNull();
    expect(keptCityOf({ t: "load", world: { seed: 1, save: null } }, true)).toBeNull();
    const live = new LiveCity(city, settings, 100);
    expect(keptCityOf(load(saveOf(live, OLD)), true)).toBeNull();
    const { head, world: own } = saveOf(live);
    expect(keptCityOf(load({ head: { ...head, code: "" }, world: own }), true)).toBeNull();
  });
});
