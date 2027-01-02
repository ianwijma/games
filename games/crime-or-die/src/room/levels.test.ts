/** Cities of an older map maker: kept on this device, opened from there, and sent to a friend. */
import "fake-indexeddb/auto";
import { GameError } from "@games/game";
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { IDBFactory } from "fake-indexeddb";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { openLevel, packLevel } from "../level/index";
import { generate, makeCity } from "../map/generate";
import { fromQuery, GENERATOR_VERSION, toQuery } from "../map/link";
import { defaults } from "../map/settings";
import { LiveCity } from "./city";
import { type Config, tidyConfig } from "./config";
import { game } from "./game";
import type { Action, Gone, Head } from "./head";
import {
  fromText,
  Incoming,
  isOld,
  keepCity,
  keepLevel,
  keptLevel,
  LEVEL_PIECE,
  MOST_LEVELS,
  opens,
  toText,
} from "./levels";
import { oldCityOf } from "./oldcity";
import { newParts } from "./roundparts";
import type { SavedWorld } from "./saved";
import { type Scope, waits } from "./waits";
import { type Controls, NEUTRAL, type Snapshot, type TownEvent } from "./wire";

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
const OLD = GENERATOR_VERSION - 1;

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

test("only a city of another version comes from a file", () => {
  expect(isOld(toQuery(settings))).toBe(false);
  expect(isOld(toQuery(settings, { generator: OLD }))).toBe(true);
  expect(opens(GENERATOR_VERSION)).toBe(true);
  // From before cities were kept, and from a version this one does not know.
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

describe("a save of an older map maker", () => {
  const world = must(game.world);
  /** As a save of that version has it. */
  const saveOf = (live: LiveCity, code = live.city.code) => {
    const [police, ammo, breaks] = ["normal", "normal", "walls"] as const;
    const rules = { friendly: true, wait: 3, police, ammo, breaks, later: 0, sky: null, run: null };
    const city = { map: "", code: "", start: 0, since: 0, dice: null, home: null };
    const data = written({ ...city, ...rules, ...newParts(), players: {} }, live);
    const map = toQuery(live.settings, { changedOnly: true, generator: OLD });
    return { head: { ...data.head, map, code }, world: data.world };
  };
  const written = (head: Head, live: LiveCity) =>
    world.toSave(head, live) as unknown as { head: Head; world: SavedWorld };
  const load = (save: object) => ({ t: "load", world: { seed: 1, save } });

  test("opens from its file, with everything where it was, and stays an old city", async () => {
    const live = new LiveCity(city, settings, 100);
    const lamp = must(live.town.stands.kerbsNear(live.home.x, live.home.y)[0]);
    live.town.stands.take(lamp.key, lamp.x, lamp.y);
    const save = saveOf(live);
    await keepLevel(city.code, file);
    await oldCityOf(load(save));
    const config = tidyConfig({ map: "One island" });
    const again = world.create({ config, seed: 1, save: save as never });
    expect(again.city.code).toBe(city.code);
    expect(again.town.stands.taken.has(lamp.key)).toBe(true);
    // The next save says the same, so it opens in the version after this one too.
    const next = written(save.head, again);
    expect(fromQuery(next.head.map).generator).toBe(OLD);
    expect(next.head.code).toBe(city.code);
  });

  test("without its file it says why it does not open", async () => {
    const other = saveOf(new LiveCity(city, settings, 100), "QQQQQQ");
    await oldCityOf(load(other));
    const config = tidyConfig({ map: "One island" });
    const make = () => world.create({ config, seed: 1, save: other as never });
    // Only the text of a GameError reaches the owner's screen.
    expect(make).toThrow(GameError);
    expect(make).toThrow(/older version/);
  });

  test("nothing waits for a new round or a save of this version", () => {
    expect(oldCityOf({ t: "start" })).toBeNull();
    expect(oldCityOf({ t: "load", world: { seed: 1, save: null } })).toBeNull();
    const map = toQuery(settings);
    expect(oldCityOf(load({ head: { map, code: city.code }, world: {} }))).toBeNull();
  });

  test("a friend who does not have it gets it from the owner, whole", async () => {
    const own = {
      ...game,
      world: {
        ...world,
        create: () => new LiveCity(city, settings, 100, { bytes: file, generator: OLD }),
      },
    } as typeof game;
    type Table = RealtimeTable<Head, Controls, Action, Config, Snapshot, TownEvent>;
    const t = (await createRealtimeTable(own, { players: 2 })) as Table;
    await t.start();
    await t.advance(400);
    const head = must(t.game(1)).game;
    expect(isOld(head.map)).toBe(true);
    const cache = () => must(t.sessions[1]).area?.get() as Gone;
    // Who does not ask for it gets nothing: they have it already.
    await t.advance(2000);
    expect(cache().file).toBeNull();
    expect(cache().whole).toBe(true);
    t.setControls(1, { ...NEUTRAL, want: true });
    let seconds = 0;
    while (!cache().file?.whole && seconds < 200) {
      await t.advance(1000);
      seconds++;
    }
    const got = must(cache().file?.whole);
    expect(got.length).toBe(file.length);
    expect((await openLevel(got)).code).toBe(head.code);
    // Fast enough: at least 20 KB of the file a second.
    expect(file.length / 1024 / seconds).toBeGreaterThan(20);
  });
});

test("a file goes in pieces as text, and a piece that is missing is noticed", () => {
  const bytes = file.subarray(0, LEVEL_PIECE * 2 + 100);
  const text = toText(bytes.subarray(0, LEVEL_PIECE));
  expect(text.length).toBeLessThan(7400);
  expect([...fromText(text)]).toEqual([...bytes.subarray(0, LEVEL_PIECE)]);
  const incoming = new Incoming(bytes.length);
  expect(incoming.add(0, text)).toBe(true);
  expect(incoming.add(LEVEL_PIECE * 2, toText(bytes.subarray(LEVEL_PIECE * 2)))).toBe(false);
  expect(incoming.whole).toBeNull();
  incoming.add(LEVEL_PIECE, toText(bytes.subarray(LEVEL_PIECE, LEVEL_PIECE * 2)));
  incoming.add(LEVEL_PIECE * 2, toText(bytes.subarray(LEVEL_PIECE * 2)));
  expect([...must(incoming.whole)]).toEqual([...bytes]);
});
