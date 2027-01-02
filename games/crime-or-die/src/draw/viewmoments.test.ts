/**
 * Rare moments of `draw()` in `view.ts`: see `testmoments.ts` for what is in them, and `frames.test.ts` for the worlds. Behind them are
 * short tests for what a picture does beside drawing: whom the camera follows, what it leaves on the card, and when there is none.
 *
 * `viewmoments.json` has short numbers, as `viewlife.json`: `picture` is what the card was told, `boxes` every box near whoever plays. To
 * see what is another picture, print what the moment gives on both sides. When a change is meant, store them again as `map/testpins.ts`
 * says: `PINS=write npx vitest run src/draw/viewmoments.test.ts`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { testCity } from "../level/testcity";
import { makeCity, stepsOf } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { noGarage } from "../play/garage";
import { PLAIN, testSpot } from "../play/testspot";
import { onMapOf } from "../shops/units";
import { Rides } from "../traffic/rides";
import { smokeGoes } from "./breeze";
import { Card, canvasOn } from "./testcard";
import { explores, MOMENTS } from "./testmoments";
import { Studio } from "./testview";
import { CityView } from "./view";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const holds = pinsIn(new URL("./viewmoments.json", import.meta.url));

/** Two small islands with hills, a bridge between them, a railway and everything on its lines. */
const SMALL = {
  ...{ "island-count": 2, "hub-size": 2.5, hilliness: "hilly", railway: true, seed: "k" },
  "transit-mix": "tram-and-express-and-metro",
};
let city: City;
let studio: Studio;
beforeAll(() => {
  city = makeCity({ ...defaults(), ...PLAIN, ...SMALL });
  studio = new Studio(city);
  explores(studio, city);
});
beforeEach(() => studio.forgets());
afterAll(() => studio?.close());

const short = (lines: string[]) =>
  `${lines.length} lines, ${(hashText(lines.join("\n")) >>> 0).toString(36)}`;
const NOBODY = { "show-cars": false, "show-people": false };

describe("a rare moment", () => {
  test.each(Object.keys(MOMENTS) as (keyof typeof MOMENTS)[])("%s", (name) => {
    const { calls, boxes } = MOMENTS[name](studio, city);
    // What the picture before it left on the card is odd, old or nothing.
    expect(calls.filter((l) => /\bodd\b|\bODD\b|\bold\b|=nothing;/.test(l))).toEqual([]);
    holds(name, { picture: short(calls), boxes: short(boxes) });
  });
});

describe("a picture", () => {
  /** What the card is told by name, in the order in which it is told. */
  const spies = (...names: (keyof WebGL2RenderingContext)[]) => {
    const told: [string, unknown[]][] = [];
    const { gl } = studio.view;
    const back = names.map((name) => {
      const own = gl[name] as (...given: unknown[]) => unknown;
      const says = (...given: unknown[]) => {
        told.push([name, given]);
        return own.apply(gl, given);
      };
      Object.assign(gl, { [name]: says });
      return () => Object.assign(gl, { [name]: own });
    });
    const ends = () => {
      for (const plain of back) plain();
    };
    return { told, ends };
  };

  test("has room for four lights: first the bangs, then the houses on fire, and then the oil on the sea", () => {
    const { x, y } = testSpot(city);
    const { town } = studio.play(x, y, { ...NOBODY, weather: "clear" });
    studio.run(0.1);
    const pool = { h: 0, left: 5, by: null, shop: 0, wide: 2.6, behind: "wall", out: 0 } as const;
    for (const dy of [-9, 9]) town.systems.shells.pools.push({ ...pool, x, y: y + dy });
    for (const dx of [-25, 0, 25]) town.systems.oil.spill(x + dx, y, 3, { lit: 1 });
    /** Each light in its place: where it is, how high, and how far it reaches. That last one is another number for each kind. */
    const lights = () => {
      const said = studio.shoot(0).calls.join("\n");
      const all = said.matchAll(/uFlareAt\[(\d)\]=([^;\n]*)/g);
      return Object.values(Object.fromEntries([...all].map(([, k, at]) => [k, at])));
    };
    const houses = ["2.5 -9 2.4 19", "2.5 9 2.4 19"];
    expect(lights()).toEqual([...houses, "0 0 3.5 34", "-25 0 3.5 34"]);
    const bang = { kind: "blast", since: town.now - 0.3, size: 5 } as const;
    town.effects.push({ ...bang, x: x + 4, y });
    const [first, ...others] = lights();
    expect(first).toMatch(/^4 0 /);
    expect(others).toEqual([...houses, "0 0 3.5 34"]);
  });

  test("is not made without a card, or on a canvas that has no height", () => {
    const { view, card } = studio;
    const { x, y } = testSpot(city);
    studio.over(x, y, 100, NOBODY);
    studio.run(0.1);
    const { clock, stats } = view;
    const { clientHeight } = view.canvas;
    const isDrawn = (seconds: number) => {
      card.clear();
      view.draw((clock + seconds) * 1000);
      return card.read().length > 1;
    };
    Object.assign(view.canvas, { clientHeight: 0 });
    expect(isDrawn(1)).toBe(false);
    Object.assign(view.canvas, { clientHeight });
    const { isContextLost } = view.gl;
    Object.assign(view.gl, { isContextLost: () => true });
    expect(isDrawn(2)).toBe(false);
    // Time does not pass either, and what is known of the last one stays.
    expect(view.clock).toBe(clock);
    expect(view.stats).toBe(stats);
    Object.assign(view.gl, { isContextLost });
    expect(isDrawn(3)).toBe(true);
    // However low it is.
    Object.assign(view.canvas, { clientHeight: 1 });
    expect(isDrawn(4)).toBe(true);
    Object.assign(view.canvas, { clientHeight });
  });

  test("comes once the card has all its programs, and nobody waits for that", async () => {
    const card = new Card();
    const { gl } = card;
    let done = false;
    /** What somebody asked about a program before it was there: then a real card makes the page wait. */
    const early: unknown[] = [];
    const isLinked = gl.getProgramParameter.bind(gl);
    Object.assign(gl, {
      getExtension: (name: string) =>
        name === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR: "done" } : null,
      getProgramParameter: (p: WebGLProgram, what: unknown) => {
        if (what === "done") return done;
        if (!done) early.push(what);
        return isLinked(p, what as number);
      },
    });
    const view = new CityView(canvasOn(card, 640, 360));
    const isDrawn = () => {
      card.clear();
      view.draw(studio.now * 1000);
      return card.read().length > 1;
    };
    let can = false;
    const wait = view.canDraw().then(() => {
      can = true;
    });
    await new Promise((next) => setTimeout(next, 40));
    expect([isDrawn(), can, early]).toEqual([false, false, []]);
    done = true;
    await wait;
    expect(isDrawn()).toBe(true);
    // After the card lost everything it makes them all again.
    done = false;
    view.revive();
    expect([isDrawn(), early]).toEqual([false, []]);
    done = true;
    expect(isDrawn()).toBe(true);
    // A card that cannot make one of them says so to who waits for it.
    Object.assign(gl, { getProgramParameter: (_: unknown, what: unknown) => what === "done" });
    view.revive();
    expect([isDrawn(), isDrawn()]).toEqual([false, false]);
    await expect(view.canDraw()).rejects.toThrow(/^Shader: /);
    view.clear();
  });

  test("is there while the city still comes in, part by part", () => {
    // Always at the same time, whatever played before.
    studio.over(0, 0, 100, NOBODY);
    // A tiny one, on a card of its own.
    const [card, whole] = [new Card(), testCity()];
    const view = new CityView(canvasOn(card, 640, 360));
    view.spare = Number.POSITIVE_INFINITY;
    const draws = () => {
      card.clear();
      view.camera = { x: 60, y: 0, height: 300 };
      view.draw(studio.now * 1000);
      return short(card.read());
    };
    const all = { "nothing yet": draws() };
    for (const [k, step] of [...stepsOf(whole)].entries()) {
      view.add(step);
      Object.assign(all, { [`${k} ${step.type}`]: draws() });
    }
    holds("part by part", all);
  });

  test("has the tram in the middle that somebody follows", () => {
    const { view } = studio;
    const { x, y } = testSpot(city);
    studio.over(x, y, 200, NOBODY);
    view.follow = { service: 0, number: 0 };
    const places = [1, 2].map(() => {
      studio.run(1);
      return { x: view.camera.x, y: view.camera.y };
    });
    const rides = view.timetable;
    if (!(rides instanceof Rides)) throw new Error("nobody knows where they are");
    const at = rides.where(view.follow, view.clock);
    expect(places[1]).toEqual({ x: at?.x, y: at?.y });
    expect(places[1]).not.toEqual(places[0]);
    // There is none with this number: the camera stays.
    view.follow = { service: 0, number: 999 };
    studio.run(0.1);
    expect({ x: view.camera.x, y: view.camera.y }).toEqual(places[1]);
  });

  test("lies on a sea that is as big as the screen, and is only water", () => {
    const { view } = studio;
    studio.over(0, 0, 100, NOBODY);
    const { told, ends } = spies("bufferSubData");
    studio.run(0.05);
    ends();
    const [first] = told.map(([, given]) => given[2] as ArrayBuffer);
    if (!first || told.length !== 1) throw new Error("no sea, or more than one");
    const points = Array.from({ length: 6 }, (_, k) => ({
      at: [...new Float32Array(first, k * 12, 2)],
      surface: [...new Uint8Array(first, k * 12 + 8, 4)],
    }));
    for (const { surface } of points) expect(surface).toEqual([0, 255, 255, 0]);
    const [a, b, c, d, e, f] = points.map(({ at }) => at);
    // Two triangles, with the long side between them.
    expect([d, e]).toEqual([a, c]);
    const [x0, y0, x1, y1] = [...(a ?? []), ...(c ?? [])] as [number, number, number, number];
    expect([b, f]).toEqual([
      [x1, y0],
      [x0, y1],
    ]);
    const { height } = view.camera;
    expect(y1 - y0).toBeGreaterThanOrEqual(height);
    expect(x1 - x0).toBeGreaterThanOrEqual((height * 16) / 9 - 0.01);
  });

  test("leaves no shape on the card, or whoever makes a list next writes in it", () => {
    studio.over(0, 0, 100, NOBODY);
    const { told, ends } = spies("bindVertexArray");
    studio.run(0.05);
    ends();
    expect(told.length).toBeGreaterThan(5);
    expect(told.at(-1)?.[1]).toEqual([null]);
  });

  test("knows how big the page is, for the names that lie on it", () => {
    const { view } = studio;
    const { clientWidth, clientHeight } = view.canvas;
    studio.over(0, 0, 100, NOBODY);
    studio.run(0.05);
    expect(view.toScreen(0, 0)).toEqual([clientWidth / 2, clientHeight / 2]);
    Object.assign(view.canvas, { clientWidth: 200, clientHeight: 100 });
    // Nobody asks the browser in between two pictures.
    expect(view.toScreen(0, 0)).toEqual([clientWidth / 2, clientHeight / 2]);
    studio.run(0.05);
    expect(view.toScreen(0, 0)).toEqual([100, 50]);
    Object.assign(view.canvas, { clientWidth, clientHeight });
  });

  test("works out what comes later in the time that is left, and always a bit", () => {
    const { view } = studio;
    const { flow } = view;
    if (!flow) throw new Error("no traffic");
    studio.over(0, 0, 3000, NOBODY);
    let [asked, left] = [0, 5];
    studio.pretend(flow, "ahead", () => {
      asked++;
      // Every time takes a millisecond.
      studio.now += 0.001;
      return left-- > 0;
    });
    const asks = (spare: number) => {
      [asked, view.spare] = [0, spare];
      studio.run(0.05);
      return asked;
    };
    view.live.ready = null;
    expect([asks(0), asks(2.5), asks(50)]).toEqual([1, 3, 2]);
    // All is done, so nobody asks any more.
    expect(asks(50)).toBe(0);
  });

  test("lets those in a shop go on that somebody only looks into, a tenth of a second at most", () => {
    const { view } = studio;
    const unit = studio.known.open.find((u) => !u.mall);
    if (!unit) throw new Error("no shop");
    studio.over(unit.x, unit.y, 30, NOBODY);
    view.peek(unit);
    const { inside } = view.indoors.peeked ?? {};
    if (!inside) throw new Error("nobody looks into it");
    const step = vi.spyOn(inside, "step");
    const steps = [0.05, 0.05, 0.3, -1].map((seconds) => {
      studio.now += seconds;
      view.draw(studio.now * 1000);
      return step.mock.lastCall ?? [];
    });
    expect(steps.map(([passed]) => Number(passed?.toFixed(6)))).toEqual([0.1, 0.05, 0.1, 0]);
    expect(steps.at(-1)?.slice(1)).toEqual([null, view.clock, view.sky.hour]);
    expect(view.indoors.gone).toBeCloseTo(1);
  });
});

describe("what lives in the streets", () => {
  /** Draws the same moment once more. */
  const again = () => studio.view.draw(studio.now * 1000);

  test("goes on while somebody is in a station of the metro, and not for who only looks at one", () => {
    const { flow } = studio.view;
    if (!flow) throw new Error("no traffic");
    MOMENTS.begins(studio, city);
    studio.run(0.2);
    expect(flow.time).toBeCloseTo(studio.now);
    const { x, y } = studio.view.camera;
    studio.over(x, y, 120, { "show-level": "metro" });
    const { time } = flow;
    studio.run(0.2);
    expect(flow.time).toBe(time);
  });

  test("knows the wind of this moment", () => {
    const { x, y } = testSpot(city);
    const smoke = ["clear", "storm"].map((weather) => {
      studio.over(x, y, 100, { weather });
      studio.run(0.05);
      const { wind, swell = wind } = studio.view.sky.weather;
      expect(smokeGoes()).toEqual([swell[0] * 0.68, swell[1] * 0.68]);
      return smokeGoes();
    });
    expect(smoke[0]).not.toEqual(smoke[1]);
  });

  test("has nobody in it who is down in the station that they are in", () => {
    const { x, y } = testSpot(city);
    const { me, flow } = studio.play(x, y, { "show-cars": false, walkers: 60 });
    studio.run(1);
    if (flow.people.walkers.length === 0) throw new Error("nobody walks here");
    const { living } = studio.view.live;
    const all = living.count;
    Object.defineProperty(me, "hall", { value: { deep: true, hosts: () => true } });
    again();
    expect(living.count).toBeLessThan(all);
  });

  test("of a shop has everybody up to five metres outside of the screen", () => {
    const { view } = studio;
    const unit = studio.known.open.find((u) => !u.mall);
    if (!unit) throw new Error("no shop");
    studio.over(unit.x, unit.y, 30, NOBODY);
    // On flat land the screen shows exactly as much as the camera is high.
    const { terrain } = view.known;
    const up = new Float32Array(terrain.up.length);
    studio.pretend(view.known, "terrain", { ...terrain, up });
    view.peek(unit);
    studio.run(0.6);
    const { inside } = view.indoors.peeked ?? {};
    const [own] = inside?.people ?? [];
    if (!inside || !own) throw new Error("nobody works there");
    const [x, y] = inside.toMap(own.a, own.b);
    const boxesOf = (people: (typeof own)[]) => {
      inside.people.splice(0, inside.people.length, ...people);
      again();
      return view.live.inner.count;
    };
    for (const [sx, sy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const isSeen = [4.9, 5.1].map((off) => {
        const [wide, high] = [(15 * 16) / 9 + off, 15 + off];
        Object.assign(view.camera, { x: x + sx * wide, y: y + sy * high });
        return boxesOf([own]) > boxesOf([]);
      });
      expect(isSeen, `${sx}, ${sy}`).toEqual([true, false]);
    }
  });

  test("of a shop that is no safehouse has none of the cars that they keep", () => {
    const { view } = studio;
    const unit = studio.known.open.find((u) => !u.mall);
    if (!unit) throw new Error("no shop");
    const { hero, me, town } = studio.play(unit.x, unit.y, NOBODY);
    [hero.x, hero.y] = onMapOf(unit, unit.wide / 2, 3);
    studio.run(0.5);
    if (!me.inside) throw new Error("not in the shop");
    const before = view.live.inner.count;
    const places = [...noGarage()];
    places[0] = { name: "merrow", colour: [200, 60, 60], stands: "in" } as (typeof places)[0];
    town.garage = { places, day: false };
    again();
    expect(view.live.inner.count).toBe(before);
  });

  test("has drops that fly on with the time, a tenth of a second at most", () => {
    const { x, y } = testSpot(city);
    studio.play(x, y, NOBODY);
    studio.run(0.05);
    const { spray } = studio.view.live;
    const draws = vi.spyOn(spray, "draw");
    for (const seconds of [0.05, 0.3, 0]) {
      studio.now += seconds;
      again();
    }
    expect(draws.mock.calls.map(([, , , passed]) => Number(passed.toFixed(6)))).toEqual([
      0.05, 0.1,
    ]);
  });
});
