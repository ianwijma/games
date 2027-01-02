/**
 * A city that comes to a page with everything that a worker made for it: what the page then has is the same as when it makes all of that
 * itself. And the last part in bites: nobody sees a whole city before all of it is there.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity, stepsOf } from "../map/generate";
import { ferriesOf, piersOf, quaysOf, withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City, Step } from "../map/types";
import { PLAIN } from "../play/testspot";
import { type Given, Lister, memoryIn } from "./lister";
import { Slices } from "./slices";
import { Card, canvasOn, plainCanvas } from "./testcard";
import { codeOf } from "./testview";
import { CityView } from "./view";
import { metro } from "./viewbuild";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
/** Two small islands with hills, a bridge between them, a railway and everything on its lines. */
const SMALL = {
  ...{ "island-count": 2, "hub-size": 2.5, hilliness: "hilly", railway: true, seed: "k" },
  "transit-mix": "tram-and-express-and-metro",
};

/** A view, and a code for everything that went to its card since `sent` was empty. */
function viewOf() {
  const view = new CityView(canvasOn(new Card(), 640, 360));
  const sent: number[] = [];
  const { gl } = view;
  const { bufferData } = gl;
  gl.bufferData = (...all: unknown[]) => {
    const { buffer, byteOffset, byteLength } = all[1] as Uint8Array;
    sent.push(byteLength, codeOf(new Uint8Array(buffer, byteOffset, byteLength)));
    Reflect.apply(bufferData, gl, all);
  };
  return { view, sent };
}
/** Where everything lies, without what the card made of it. */
const placesOf = ({ laid }: CityView) =>
  JSON.stringify(laid, (key, v) => (key === "mesh" || key === "born" ? 0 : v));

let city: City;
/** How it comes to a page: copies, and what goes along without a copy. */
let parts: { step: Step; given: Given }[];
let own: ReturnType<typeof viewOf>;
const arrives = () => structuredClone(parts);
beforeAll(() => {
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("document", { createElement: plainCanvas });
  city = makeCity({ ...defaults(), ...PLAIN, ...SMALL });
  const lister = new Lister();
  parts = Array.from(stepsOf(city), (step) => {
    const given = lister.add(step);
    return structuredClone({ step, given }, { transfer: memoryIn(given) });
  });
  own = viewOf();
  own.view.addCity(structuredClone(city));
});
afterAll(() => void vi.unstubAllGlobals());

describe("a city with all that a worker made for it", () => {
  test("is the same on the card, list by list, and in the same places", () => {
    const { view, sent } = viewOf();
    for (const { step, given } of arrives()) view.add(step, given);
    expect(sent.length).toBeGreaterThan(400);
    expect(sent).toEqual(own.sent);
    expect(placesOf(view)).toBe(placesOf(own.view));
  });

  test("is the same when its rough coasts came first: nothing of those stays", () => {
    const { view, sent } = viewOf();
    const lister = new Lister();
    const [first] = stepsOf(city);
    if (first?.type !== "coast") throw new Error("That is no coast");
    // A whole island further on, so what follows from the wrong one shows.
    const aside = first.coasts.map((c) => ({ ...c, shore: c.shore.map((v) => v + 3000) }));
    const rough: Step = { ...first, coasts: aside, bridges: [], rough: true };
    view.add(rough, lister.add(rough));
    expect(view.laid.coasts).toHaveLength(aside.length);
    expect(view.bounds.x0).toBeGreaterThan(own.view.bounds.x0 + 2000);
    // The browser can take its memory right then.
    view.revive();
    expect(view.laid.coasts).toHaveLength(aside.length);
    sent.length = 0;
    for (const step of stepsOf(structuredClone(city))) view.add(step, lister.add(step));
    expect(sent).toEqual(own.sent);
    expect(placesOf(view)).toBe(placesOf(own.view));
    expect(view.bounds).toEqual(own.view.bounds);
  });

  test("has the same harbours, and the page did not make them", () => {
    const { view } = viewOf();
    const all = arrives();
    for (const { step, given } of all) view.add(step, given);
    const [mine, theirs] = [view.city, own.view.city] as [City, City];
    expect(mine).toEqual(theirs);
    for (const of of [quaysOf, piersOf, ferriesOf]) expect(of(mine)).toEqual(of(theirs));
    expect(quaysOf(mine).length).toBeGreaterThan(0);
    expect(quaysOf(mine)).toBe(all.at(-1)?.given.harbours?.quays);
    // The boats and the small things on the street follow from those.
    expect([...view.known.index]).toEqual([...own.view.known.index]);
    expect(view.flow?.ferries.many).toBe(own.view.flow?.ferries.many);
  });

  test("comes back after the browser took its memory: then the page makes the lists itself", () => {
    const { view, sent } = viewOf();
    for (const { step, given } of arrives()) view.add(step, given);
    metro(view);
    sent.length = 0;
    view.revive();
    metro(view);
    const other = viewOf();
    for (const step of stepsOf(structuredClone(city))) other.view.add(step);
    other.sent.length = 0;
    other.view.revive();
    metro(other.view);
    expect(sent).toEqual(other.sent);
    expect(placesOf(view)).toBe(placesOf(other.view));
  });

  test("who only wants the harbours gets nothing else", () => {
    const lister = new Lister(false);
    const all = Array.from(stepsOf(structuredClone(city)), (step) => lister.add(step));
    const last = all.pop();
    expect(all.every((given) => Object.keys(given).length === 0)).toBe(true);
    expect(Object.keys(last ?? {})).toEqual(["harbours"]);
    const whole = withQuays(structuredClone(city), structuredClone(last?.harbours));
    expect(whole).toEqual(own.view.city);
  });
});

describe("the last part, a bit at a time", () => {
  /** A view with everything but the last part, and that one. */
  const almost = () => {
    const made = viewOf();
    const all = arrives();
    const last = all.pop() as (typeof parts)[0];
    for (const { step, given } of all) made.view.add(step, given);
    return { ...made, last };
  };

  test("nobody sees a whole city before all of it is there", () => {
    const { view, sent, last } = almost();
    let bites = 0;
    for (const _ of view.adds(last.step, last.given)) {
      bites++;
      expect([view.city, view.flow, view.known.totals]).toEqual([null, null, null]);
    }
    expect(bites).toBeGreaterThan(200);
    expect(view.city).not.toBeNull();
    expect(sent).toEqual(own.sent);
  });

  test("the memory goes in the middle of it: then it still ends well", () => {
    const { view, last } = almost();
    const work = view.adds(last.step, last.given);
    for (let k = 0; k < 100; k++) work.next();
    view.revive();
    while (!work.next().done);
    expect(placesOf(view)).toBe(placesOf(own.view));
  });

  test("the memory goes between two bites of any part: nothing is there twice", () => {
    const { view } = viewOf();
    for (const { step, given } of arrives()) {
      const work = view.adds(step, given);
      work.next();
      view.revive();
      while (!work.next().done);
    }
    expect(placesOf(view)).toBe(placesOf(own.view));
  });

  test("another city comes in the middle of it: that one is there, and nothing of the first", () => {
    const { view, last } = almost();
    const work = view.adds(last.step, last.given);
    for (let k = 0; k < 100; k++) work.next();
    for (const { step, given } of arrives()) view.add(step, given);
    const { city: now, flow } = view;
    while (!work.next().done);
    expect([view.city === now, view.flow === flow]).toEqual([true, true]);
    expect(placesOf(view)).toBe(placesOf(own.view));
  });
});

describe("work in slices", () => {
  /** So many bites, each of 3 ms by the clock of this test. */
  let now = 0;
  function* bites(many: number, did: number[]): Generator<void> {
    for (let k = 0; k < many; k++) {
      now += 3;
      did.push(k);
      yield;
    }
  }
  const turn = () => new Promise((done) => setTimeout(done, 5));
  beforeAll(() => void vi.spyOn(performance, "now").mockImplementation(() => now));
  afterAll(() => vi.mocked(performance.now).mockRestore());

  test("what is short is done right away", () => {
    const [did, then] = [[] as number[], vi.fn()];
    new Slices().add(bites(2, did), then);
    expect([did, then.mock.calls.length]).toEqual([[0, 1], 1]);
  });
  test("what is long lets the page in after 8 ms, and is done in the end, once", async () => {
    const [did, then] = [[] as number[], vi.fn()];
    new Slices().add(bites(20, did), then);
    expect([did, then.mock.calls.length]).toEqual([[0, 1, 2], 0]);
    await vi.waitFor(() => expect(then).toHaveBeenCalled());
    await turn();
    expect([did.length, then.mock.calls.length]).toEqual([20, 1]);
  });
  test("one after the other, also what comes in while it is busy or from a `then`", async () => {
    const [slices, said] = [new Slices(), [] as string[]];
    const then = (name: string) => () => void said.push(name);
    slices.add(bites(9, []), () => {
      said.push("a");
      slices.add(bites(1, []), then("c"));
    });
    slices.add(bites(1, []), then("b"));
    expect(said).toEqual([]);
    await vi.waitFor(() => expect(said).toEqual(["a", "b", "c"]));
    slices.add(bites(1, []), then("d"));
    expect(said).toEqual(["a", "b", "c", "d"]);
  });
  test("who stops it hears nothing more of it, and can begin again", async () => {
    const [slices, did, then] = [new Slices(), [] as number[], vi.fn()];
    slices.add(bites(20, did), then);
    slices.add(bites(20, did), then);
    slices.stop();
    slices.stop();
    await turn();
    expect([did, then.mock.calls.length]).toEqual([[0, 1, 2], 0]);
    // From a `then` too: what was behind it does not come any more.
    const last = vi.fn();
    slices.add(bites(1, []), () => {
      slices.add(bites(20, did), then);
      slices.stop();
      slices.add(bites(1, []), last);
    });
    await turn();
    expect([did.length, then.mock.calls.length, last.mock.calls.length]).toEqual([3, 0, 1]);
    // And from the work itself, in the middle of it.
    const after = vi.fn();
    const stops = function* (): Generator<void> {
      slices.stop();
      yield;
      after();
    };
    slices.add(stops(), then);
    await turn();
    expect([after.mock.calls.length, then.mock.calls.length]).toEqual([0, 0]);
  });
  test("what comes out goes to its `then`", () => {
    const then = vi.fn();
    const makes = function* (): Generator<void, string> {
      yield;
      return "a map";
    };
    new Slices().add(makes(), then);
    expect(then.mock.calls).toEqual([["a map"]]);
  });
  test("a mistake ends it, and the next one is not held up", async () => {
    const [slices, then] = [new Slices(), vi.fn()];
    const wrong = function* (): Generator<void> {
      yield;
      throw new Error("no room");
    };
    expect(() => slices.add(wrong(), then)).toThrow("no room");
    slices.add(bites(1, []), then);
    expect(then).toHaveBeenCalledTimes(1);
  });
});
