/**
 * The helper by itself: which job is next, what a dropped one still says, and when the worker goes. And the worker that it starts: that a city
 * is the same in one that made others before, and that a dropped job stops. With the pages that use it: `maker/making.test.tsx`.
 */
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { type LandMade, listsFor } from "../draw/landhelp";
import type { Given } from "../draw/lister";
import { type Level, packLevel } from "../level/index";
import { Assembly, makeCity, stepsOf } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import { KnownLand } from "../map/lands";
import { PRESETS } from "../map/presets";
import { type Harbours, harboursOf, withQuays } from "../map/quays";
import { defaults, type Settings } from "../map/settings";
import type { City } from "../map/types";
import { PLAIN } from "../play/testspot";
import type { Answer, FromWorker, Job, ToWorker } from "./cityworker";
import { Helper, LandHelper, PATIENCE, SILENT, STAYS } from "./helper";
import * as levels from "./levels";
import { cityWorker } from "./testcityworker";

const SMALL: Settings = {
  ...{ ...defaults(), ...PLAIN, "island-count": 1, "islet-count": 0, "hub-size": 2 },
  ...{ "nature-island": false, "boat-islands": "none", "prison-island": false },
};

describe("who asks", () => {
  /** A worker that writes down what it is told, and says only what the test says. */
  class Told {
    onmessage: ((e: { data: FromWorker }) => void) | null = null;
    onerror: ((e: { message: string }) => void) | null = null;
    readonly told: ToWorker[] = [];
    gone = false;
    constructor() {
      workers.push(this);
    }
    postMessage(m: ToWorker) {
      this.told.push(m);
    }
    terminate() {
      this.gone = true;
    }
    says(data: FromWorker) {
      this.onmessage?.({ data });
    }
    /** The number of the job that it was given last. */
    get n() {
      return this.told.flatMap((m) => ("job" in m ? [m.n] : [])).at(-1) as number;
    }
  }
  const workers: Told[] = [];
  const last = () => workers.at(-1) as Told;
  let phone = false;
  let helper: Helper;
  const jobOf = (seed: string): Job => ({ keep: {}, code: seed });
  const codeOf = (w: Told) => {
    const all = w.told.flatMap((m) => ("job" in m ? [m.job] : []));
    return (all.at(-1) as { code: string }).code;
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", Told);
    vi.stubGlobal("matchMedia", () => ({ matches: phone }));
    workers.length = 0;
    phone = false;
    helper = new Helper();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("one job at a time, in the order in which they were asked, all by the same worker", () => {
    const [a, b] = [vi.fn(), vi.fn()];
    helper.ask(jobOf("a"), a);
    helper.ask(jobOf("b"), b);
    expect(codeOf(last())).toBe("a");
    last().says({ n: last().n, says: { kept: true } });
    expect(a).toHaveBeenCalledWith({ kept: true });
    expect(codeOf(last())).toBe("a");
    last().says({ n: last().n, over: true });
    expect(codeOf(last())).toBe("b");
    expect(b).not.toHaveBeenCalled();
    expect(workers).toHaveLength(1);
  });
  test("a dropped job says nothing more, and the next one waits until it stopped", () => {
    const [hears, fails] = [vi.fn(), vi.fn()];
    const drop = helper.ask(jobOf("a"), hears, fails);
    const { n } = last();
    drop();
    drop();
    helper.ask(jobOf("b"), vi.fn());
    expect(last().told).toEqual([{ n, job: jobOf("a") }, { drop: n }]);
    last().says({ n, says: { kept: true } });
    last().says({ n, over: true });
    expect(codeOf(last())).toBe("b");
    expect([hears, fails].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    // It stopped in time, so the one that is busy now is left alone.
    vi.advanceTimersByTime(PATIENCE * 2);
    expect(last().gone).toBe(false);
  });
  test("one that is dropped before its turn never begins", () => {
    helper.ask(jobOf("a"), vi.fn());
    const drop = helper.ask(jobOf("b"), vi.fn());
    helper.ask(jobOf("c"), vi.fn());
    drop();
    last().says({ n: last().n, over: true });
    expect(codeOf(last())).toBe("c");
  });
  test("to drop a job that is over does nothing", () => {
    const drop = helper.ask(jobOf("a"), vi.fn());
    last().says({ n: last().n, over: true });
    helper.ask(jobOf("b"), vi.fn());
    drop();
    expect(last().told.filter((m) => "drop" in m)).toEqual([]);
  });
  test("a dropped job that does not stop: another worker does the next one", () => {
    const hears = vi.fn();
    helper.stay();
    helper.ask(jobOf("a"), hears)();
    const [first] = workers as [Told];
    const { n } = first;
    helper.ask(jobOf("b"), hears);
    vi.advanceTimersByTime(PATIENCE - 1);
    expect(first.gone).toBe(false);
    vi.advanceTimersByTime(1);
    expect([first.gone, workers.length, codeOf(last())]).toEqual([true, 2, "b"]);
    // What was still on its way from the first one.
    first.says({ n, says: { kept: true } });
    first.says({ n, over: true });
    first.onerror?.({ message: "late" });
    expect(hears).not.toHaveBeenCalled();
    expect([workers.length, last().gone]).toEqual([2, false]);
  });
  test("after a mistake another worker does the rest", () => {
    const fails = vi.fn();
    helper.stay();
    helper.ask(jobOf("a"), vi.fn(), fails);
    helper.ask(jobOf("b"), vi.fn(), fails);
    last().says({ n: last().n, over: true, error: "why" });
    expect(fails.mock.calls).toEqual([["why"]]);
    expect([workers[0]?.gone, workers.length, codeOf(last())]).toEqual([true, 2, "b"]);
    // It breaks, and the browser does not say why.
    last().onerror?.({ message: "" });
    expect(fails.mock.calls).toEqual([["why"], [""]]);
    // Nobody waits, so there is no other one yet.
    expect([last().gone, workers.length]).toEqual([true, 2]);
  });
  test("who hears that it went wrong can ask again at once", () => {
    const again = vi.fn(() => void helper.ask(jobOf("b"), vi.fn()));
    helper.ask(jobOf("a"), vi.fn(), again);
    last().says({ n: last().n, over: true, error: "why" });
    expect([workers.length, codeOf(last())]).toEqual([2, "b"]);
  });
  test("the browser starts no worker: everybody hears it, and who asks later gets another try", () => {
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new Error("not here");
        }
      },
    );
    const fails = vi.fn();
    helper.ask(jobOf("a"), vi.fn(), fails)();
    helper.ask(jobOf("b"), vi.fn(), fails);
    expect(fails.mock.calls).toEqual([["not here"], ["not here"]]);
    vi.stubGlobal("Worker", Told);
    helper.ask(jobOf("c"), vi.fn(), fails);
    expect(codeOf(last())).toBe("c");
  });
  test("it stays as long as a screen uses it, and a moment longer", () => {
    const [lobby, game] = [helper.stay(), helper.stay()];
    helper.ask(jobOf("a"), vi.fn());
    last().says({ n: last().n, over: true });
    lobby();
    lobby();
    vi.advanceTimersByTime(STAYS * 2);
    expect(last().gone).toBe(false);
    game();
    vi.advanceTimersByTime(STAYS - 1);
    const maker = helper.stay();
    vi.advanceTimersByTime(STAYS * 2);
    expect(last().gone).toBe(false);
    maker();
    vi.advanceTimersByTime(STAYS);
    expect(last().gone).toBe(true);
    // And who comes after that gets another.
    helper.ask(jobOf("b"), vi.fn());
    expect(workers).toHaveLength(2);
  });
  test("all screens are gone while it is busy: it finishes that first", () => {
    const leave = helper.stay();
    helper.ask(jobOf("a"), vi.fn());
    leave();
    vi.advanceTimersByTime(STAYS * 2);
    expect(last().gone).toBe(false);
    last().says({ n: last().n, over: true });
    vi.advanceTimersByTime(STAYS);
    expect(last().gone).toBe(true);
  });
  describe("about a land beside the city", () => {
    const LAND = { key: "moon", seed: 1, middle: { x: 0, y: 0 }, reach: 100 };
    const piece = (i: number) => ({ land: LAND, of: { level: 0, i, j: 0 } });
    const made = { lists: {} } as Extract<LandMade, { lists: unknown }>;
    const jobIn = (w: Told) => w.told.flatMap((m) => ("job" in m ? [m.job] : [])).at(-1);
    const answers = (w = last()) => {
      const { n } = w;
      w.says({ n, says: made });
      w.says({ n, over: true });
    };
    let lands: LandHelper;
    beforeEach(() => {
      lands = new LandHelper();
    });

    test("never waits for a city: that has another worker", () => {
      const hears = vi.fn();
      helper.ask(jobOf("a"), vi.fn());
      lands.ask(piece(1), hears, vi.fn());
      expect(workers.map(jobIn)).toEqual([jobOf("a"), piece(1)]);
      answers();
      expect(hears.mock.calls).toEqual([[made]]);
    });
    test("its worker stays as long as somebody is close to a land, and on a phone not a moment longer", () => {
      for (phone of [false, true]) {
        workers.length = 0;
        for (const i of [1, 2]) {
          lands.ask(piece(i), vi.fn(), vi.fn());
          answers();
          // They stand still there, and nothing new is asked.
          vi.advanceTimersByTime(STAYS * 3 + SILENT);
          expect(workers.map((w) => w.gone)).toEqual([false]);
        }
        lands.rests();
        expect(last().gone).toBe(phone);
        vi.advanceTimersByTime(STAYS);
        expect(last().gone).toBe(true);
      }
    });
    test("it breaks: another worker gets the same piece, and the one that waited behind it", () => {
      const [one, two, fails] = [vi.fn(), vi.fn(), vi.fn()];
      lands.ask(piece(1), one, fails);
      lands.ask(piece(2), two, fails);
      last().onerror?.({ message: "no memory" });
      expect([workers.length, workers[0]?.gone]).toEqual([2, true]);
      const asked = [jobIn(last())];
      answers();
      asked.push(jobIn(last()));
      answers();
      expect(asked).toEqual(expect.arrayContaining([piece(1), piece(2)]));
      expect([one, two, fails].map((f) => f.mock.calls.length)).toEqual([1, 1, 0]);
      expect(workers).toHaveLength(2);
    });
    test("it hangs: the same, and what the first one still says is not heard", () => {
      const [hears, fails] = [vi.fn(), vi.fn()];
      lands.ask(piece(1), hears, fails);
      vi.advanceTimersByTime(SILENT - 1);
      expect(last().told).toHaveLength(1);
      vi.advanceTimersByTime(1 + PATIENCE);
      expect([workers.length, workers[0]?.gone, jobIn(last())]).toEqual([2, true, piece(1)]);
      answers(workers[0]);
      expect(hears).not.toHaveBeenCalled();
      answers();
      vi.advanceTimersByTime(SILENT * 2);
      expect([hears, fails].map((f) => f.mock.calls.length)).toEqual([1, 0]);
    });
    test("twice is enough: then the page hears it, once, and nothing stays behind", () => {
      const fails = vi.fn();
      lands.ask(piece(1), vi.fn(), fails);
      last().says({ n: last().n, over: true, error: "first" });
      expect(fails).not.toHaveBeenCalled();
      last().says({ n: last().n, over: true, error: "second" });
      vi.advanceTimersByTime(SILENT * 2);
      expect(fails.mock.calls).toEqual([["second"]]);
      expect(workers.map((w) => w.gone)).toEqual([true, true]);
      // The browser starts none at all.
      vi.stubGlobal(
        "Worker",
        class {
          constructor() {
            throw new Error("not here");
          }
        },
      );
      lands.ask(piece(1), vi.fn(), fails)();
      expect(fails.mock.calls).toEqual([["second"], ["not here"]]);
    });
    test("after that the last worker does what was asked already, and goes", () => {
      const [hears, fails] = [vi.fn(), vi.fn()];
      lands.ask(piece(1), vi.fn(), fails);
      last().says({ n: last().n, over: true, error: "first" });
      lands.ask(piece(2), hears, vi.fn());
      last().says({ n: last().n, over: true, error: "second" });
      expect([fails.mock.calls.length, jobIn(last())]).toEqual([1, piece(2)]);
      answers();
      expect(hears).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(STAYS);
      expect(workers.map((w) => w.gone)).toEqual([true, true, true]);
    });
    test("the browser starts a worker only the second time: that one can be dropped too", () => {
      let starts = 0;
      vi.stubGlobal(
        "Worker",
        class extends Told {
          constructor() {
            if (++starts === 1) throw new Error("not yet");
            super();
          }
        },
      );
      const drop = lands.ask(piece(1), vi.fn(), vi.fn());
      drop();
      expect([starts, last().told.at(-1)]).toEqual([2, { drop: last().n }]);
    });
    test("what nobody needs is not asked again: before its turn, while it is busy, and the second time", () => {
      const [hears, fails] = [vi.fn(), vi.fn()];
      const first = lands.ask(piece(1), hears, fails);
      lands.ask(piece(2), hears, fails)();
      last().says({ n: last().n, over: true, error: "why" });
      expect(jobIn(last())).toEqual(piece(1));
      first();
      answers();
      vi.advanceTimersByTime((SILENT + PATIENCE) * 3);
      expect(workers.flatMap((w) => w.told.filter((m) => "job" in m))).toHaveLength(2);
      expect([hears, fails].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    });
  });
  test("somebody plays: on a phone it goes when it is done, and elsewhere it stays", () => {
    helper.stay();
    for (phone of [false, true]) {
      helper.ask(jobOf("a"), () => helper.plays());
      last().says({ n: last().n, says: { kept: true } });
      expect(last().gone).toBe(false);
      last().says({ n: last().n, over: true });
      expect(last().gone).toBe(phone);
    }
    // For the next city there is another, that stays until that one is there.
    helper.ask(jobOf("b"), vi.fn());
    last().says({ n: last().n, over: true });
    expect([workers.length, last().gone]).toEqual([2, false]);
    // Somebody asks for something more before it went: it does that first, and goes then.
    helper.ask(jobOf("c"), vi.fn());
    helper.plays();
    helper.ask(jobOf("d"), vi.fn());
    last().says({ n: last().n, over: true });
    expect([codeOf(last()), last().gone]).toEqual(["d", false]);
    last().says({ n: last().n, over: true });
    expect(last().gone).toBe(true);
  });
});

describe("the worker", () => {
  let serves: Awaited<ReturnType<typeof cityWorker>>;
  let said: FromWorker[] = [];
  let hears: (m: FromWorker) => void = () => {};
  beforeEach(async () => {
    serves = await cityWorker();
    said = [];
    hears = () => {};
    vi.stubGlobal("postMessage", (m: FromWorker, give: ArrayBuffer[] = []) => {
      // With what it gives away: whoever uses that after this has nothing any more.
      const copy = structuredClone(m, { transfer: give });
      said.push(copy);
      hears(copy);
    });
  });
  afterEach(() => void vi.unstubAllGlobals());
  const stepsIn = (all: FromWorker[]) =>
    all.flatMap((m) => ("says" in m ? [(m.says as Answer<{ make: Settings }>).step] : []));
  const cityIn = (all: FromWorker[]): City | null => {
    const parts = new Assembly();
    return stepsIn(all).reduce<City | null>((_, step) => parts.add(step), null);
  };

  test("a city is the same in a worker that made others, and gave those away", async () => {
    const named = (name: string) => ({
      ...defaults(),
      ...PRESETS.find((p) => p.name === name)?.settings,
    });
    const first = named("Dusk City");
    const all = [first, SMALL, named("Port of call"), { ...SMALL, seed: "b" }, first];
    const made: (City | null)[] = [];
    for (const [i, make] of all.entries()) {
      said = [];
      await serves({ data: { n: i + 1, job: { make } } });
      expect(said.at(-1)).toEqual({ n: i + 1, over: true });
      made.push(cityIn(said));
    }
    expect(made.map((city) => city?.code)).toEqual(all.map((s) => makeCity(s).code));
    expect(made[4]).toEqual(made[0]);
  });
  test("who draws it gets the lists and the harbours along, with the same city", async () => {
    const own = withQuays(makeCity(SMALL));
    await serves({ data: { n: 1, job: { make: SMALL, with: "lists" } } });
    const all = said.flatMap((m) =>
      "says" in m ? [m.says as Answer<{ make: Settings; with: "lists" }>] : [],
    );
    expect(cityIn(said)).toEqual(makeCity(SMALL));
    expect(all.every(({ given }) => given?.lists)).toBe(true);
    const harbours = all.map(({ given }) => given?.harbours);
    expect(harbours.slice(0, -1).every((h) => h === undefined)).toBe(true);
    expect(harbours.at(-1)).toEqual(harboursOf(own));
    said = [];
    await serves({ data: { n: 2, job: { make: SMALL, with: "harbours" } } });
    expect(withQuays(cityIn(said) as City, lastGiven().harbours)).toEqual(own);
    expect(lastGiven().lists).toBeUndefined();
  });
  test("who wants the rough coasts hears them first, and then the same city", async () => {
    await serves({ data: { n: 1, job: { make: SMALL, with: "lists", rough: true } } });
    const [first, second] = stepsIn(said);
    expect([first, second]).toMatchObject([{ type: "coast", rough: true }, { type: "coast" }]);
    expect(second).not.toHaveProperty("rough");
    const [own] = said.flatMap((m) => ("says" in m ? [m.says as { given?: Given }] : []));
    expect(own?.given?.lists?.some(({ to }) => to === "coasts")).toBe(true);
    expect(cityIn(said)).toEqual(makeCity(SMALL));
  });
  /** What came along with the last part. */
  const lastGiven = (): Given => {
    const all = said.flatMap((m) => ("says" in m ? [m.says as { given?: Given }] : []));
    return all.at(-1)?.given ?? {};
  };
  describe("when this device kept the city", () => {
    const BUILD = "0.9.0";
    const real = levels.keptCity;
    /** Another city in the file of this one. So it shows where a city comes from. */
    const other = makeCity({ ...SMALL, seed: "another" });
    let found: unknown[] = [];
    beforeEach(async () => {
      vi.stubGlobal("indexedDB", new IDBFactory());
      found = [];
      // Here the code has no name, and then nobody looks.
      vi.spyOn(levels, "keptCity").mockImplementation(async (settings) => {
        const level = await real(settings, BUILD);
        found.push(level?.code ?? null);
        return level;
      });
      const bytes = await packLevel(other, { name: "x", settings: SMALL });
      await levels.keepLevel(levels.madeBy(SMALL, BUILD), bytes as Uint8Array<ArrayBuffer>);
    });
    afterEach(() => void vi.restoreAllMocks());

    test("who asks to make it gets that one, in the same parts and with the same along", async () => {
      for (const more of [undefined, "harbours", "lists"] as const) {
        said = [];
        // Out of a file the exact coasts are there as soon as rough ones would be.
        await serves({ data: { n: 1, job: { make: SMALL, with: more, rough: true } } });
        expect(said.at(-1)).toEqual({ n: 1, over: true });
        const city = cityIn(said) as City;
        expect(city).toEqual(other);
        expect(stepsIn(said).map((s) => s.type)).toEqual([...stepsOf(other)].map((s) => s.type));
        if (more) expect(withQuays(city, lastGiven().harbours)).toEqual(withQuays(other));
        expect(lastGiven().lists !== undefined).toBe(more === "lists");
      }
      expect(found).toEqual([other.code, other.code, other.code]);
    });

    test("the harbours that lie beside the file go along, and are not worked out again", async () => {
      const own = harboursOf(withQuays(other)) as Harbours;
      // One pier less: so it shows where they come from.
      const fewer = { ...own, piers: own.piers.slice(1) };
      expect(own.piers.length).toBeGreaterThan(0);
      const bytes = await packLevel(other, { name: "x", settings: SMALL });
      const made = levels.madeBy(SMALL, BUILD);
      await levels.keepLevel(made, bytes as Uint8Array<ArrayBuffer>, fewer);
      for (const more of ["harbours", "lists"] as const) {
        said = [];
        await serves({ data: { n: 1, job: { make: SMALL, with: more } } });
        expect(cityIn(said)).toEqual(other);
        expect(lastGiven().harbours).toEqual(fewer);
      }
    });

    test("the one that the lobby shows is kept behind its last part, and the game opens it", async () => {
      const real = levels.keepShown;
      const keeps = vi
        .spyOn(levels, "keepShown")
        .mockImplementation((settings, city, goesOn) => real(settings, city, goesOn, BUILD));
      const make = { ...SMALL, seed: "in the lobby" };
      const own = makeCity(make);
      await serves({ data: { n: 1, job: { make, with: "harbours", shown: true } } });
      expect(said.at(-1)).toEqual({ n: 1, over: true });
      expect(cityIn(said)).toEqual(own);
      said = [];
      await serves({ data: { n: 2, job: { make, with: "lists" } } });
      expect(found).toEqual([null, own.code]);
      expect(cityIn(said)).toEqual(own);
      // One that is here already is not packed again, and nor is one that no lobby shows.
      await serves({ data: { n: 3, job: { make, with: "harbours", shown: true } } });
      await serves({ data: { n: 4, job: { make: { ...make, seed: "x" }, with: "harbours" } } });
      expect(keeps).toHaveBeenCalledTimes(1);
    });

    test("other settings are made, and so is one whose file is broken", async () => {
      const seed = { ...SMALL, seed: "not kept" };
      await serves({ data: { n: 1, job: { make: seed } } });
      expect(cityIn(said)?.code).toBe(makeCity(seed).code);
      const broken = Uint8Array.from([1, 2, 3]);
      await levels.keepLevel(levels.madeBy(SMALL, BUILD), broken);
      said = [];
      await serves({ data: { n: 2, job: { make: SMALL } } });
      expect(cityIn(said)?.code).toBe(makeCity(SMALL).code);
      expect(found).toEqual([null, null]);
    });

    test("dropped while the file is read: nothing of it is said", async () => {
      sends({ drop: 1 });
      await serves({ data: { n: 1, job: { make: SMALL } } });
      expect(said).toEqual([{ n: 1, over: true }]);
    });
  });
  test("a level from a file, for who draws it: first the city, and then what goes along with each part of it", async () => {
    const whole = makeCity(SMALL);
    const level = await packLevel(whole, { name: "Small", settings: SMALL });
    const open = new Blob([level as BlobPart]);
    await serves({ data: { n: 1, job: { open, with: "lists" } } });
    expect(said.at(-1)).toEqual({ n: 1, over: true });
    const [first, ...rest] = said.flatMap((m) => ("says" in m ? [m.says] : []));
    const { city } = (first as { level: Level }).level;
    expect(city).toEqual(whole);
    expect(rest).toHaveLength([...stepsOf(city)].length);
    expect(rest.every((m) => (m as { given: Given }).given.lists)).toBe(true);
    // The page has to do nothing for its harbours, and they are those of this city.
    expect(lastGiven().harbours?.code).toBe(city.code);
    expect(withQuays(city, lastGiven().harbours)).toEqual(withQuays(whole));
  });
  test("a land beside the city: its plan and its pieces, and the page gets all memory of those but not that of the plan", async () => {
    vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
    const land = jungleBy(makeCity(SMALL));
    const at = { level: 1, i: 2, j: 0 };
    await serves({ data: { n: 1, job: { land, of: "plan" } } });
    await serves({ data: { n: 2, job: { land, of: at } } });
    await serves({ data: { n: 3, job: { land, of: "plan" } } });
    await serves({ data: { n: 4, job: { land: { ...land, key: "moon" }, of: at } } });
    vi.unstubAllEnvs();
    const plan = jungleMaker.plan(land);
    const own = new KnownLand(land, jungleMaker);
    expect(said).toEqual([
      ...[
        { n: 1, says: { plan } },
        { n: 1, over: true },
      ],
      ...[
        { n: 2, says: { lists: listsFor(own, at) } },
        { n: 2, over: true },
      ],
      // After a piece went to the page the plan is still whole.
      ...[
        { n: 3, says: { plan } },
        { n: 3, over: true },
      ],
      { n: 4, over: true, error: expect.stringContaining("moon") },
    ]);
  });
  test("who drops it while the lists are made is not sent all of them", async () => {
    hears = (m) => {
      if (m.n === 1 && said.length === 2) sends({ drop: 1 });
    };
    const level = await packLevel(makeCity(SMALL), { name: "Small", settings: SMALL });
    await serves({
      data: { n: 1, job: { open: new Blob([level as BlobPart]), with: "lists" } },
    });
    expect(said.at(-1)).toEqual({ n: 1, over: true });
    expect(said.length).toBeLessThan(5);
  });
  /** A message to a real worker: it comes in when nothing runs there, and not before. */
  const sends = (data: ToWorker) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      void serves({ data });
    };
    port2.postMessage(null);
  };
  test("a dropped job stops before its end, and the next one is whole", async () => {
    hears = (m) => {
      if (m.n === 1 && stepsIn(said).length === 1) sends({ drop: 1 });
    };
    await serves({ data: { n: 1, job: { make: SMALL } } });
    expect(stepsIn(said).map((s) => s.type)).not.toContain("done");
    expect(said.at(-1)).toEqual({ n: 1, over: true });
    said = [];
    await serves({ data: { n: 2, job: { make: SMALL } } });
    expect(cityIn(said)?.code).toBe(makeCity(SMALL).code);
  });
  test("a level that is dropped while its file is read is not opened", async () => {
    const level = await packLevel(makeCity(SMALL), { name: "Small", settings: SMALL });
    const open = new Blob([level as BlobPart]);
    await serves({ data: { n: 1, job: { open } } });
    expect(said).toEqual([
      { n: 1, says: expect.objectContaining({ level: expect.anything() }) },
      { n: 1, over: true },
    ]);
    said = [];
    sends({ drop: 2 });
    await serves({ data: { n: 2, job: { open } } });
    expect(said).toEqual([{ n: 2, over: true }]);
  });
  test("a file that is no level: why, and that it is over", async () => {
    await serves({ data: { n: 1, job: { open: new Blob(["a film of a few gigabytes"]) } } });
    expect(said).toEqual([{ n: 1, over: true, error: expect.any(String) }]);
  });
});
