/**
 * Far from home a picture is the same as close to it. The graphics card has 32 bits, so what it hears counts from a middle close by, and
 * nothing in there knows how far from home that is: see `map/middle.ts`.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { landsOf } from "../map/lands";
import { GRAIN, HOME, type Middle } from "../map/middle";
import { defaults } from "../map/settings";
import { Sea, SWELLS } from "../play/sea";
import { PLAIN } from "../play/testspot";
import { TEST_LAND, testMaker } from "../tools/testland";
import { rampSolids } from "./garage";
import { type Bounds, boundsIn, makeMesh } from "./gl";
import { steps } from "./skyshaders";
import { SOLID_BYTES } from "./solids";
import { type Picture, Studio } from "./testview";
import { friend, parking } from "./testworlds";
import { BUILDING_FIELDS, GROUND_FIELDS, SOLID_FIELDS } from "./viewfields";
import type { Patch } from "./viewstate";
import { Waves } from "./water";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

/** So far from home, in metres: 302.4 km. */
const FAR = 360 * GRAIN;
/** Open sea beside the city, where everything still counts from its middle. */
const SEA = { x: 6000, y: 6000 };

/** A program of a card that draws nothing. */
const PROGRAM = { handle: {}, isReady: () => true, check() {} };

let studio: Studio;
beforeAll(() => {
  const small = { "island-count": 1, "hub-size": 2.5 };
  studio = new Studio(makeCity({ ...defaults(), ...PLAIN, ...small, seed: "h" }));
});
afterAll(() => studio.close());

/**
 * Somebody in a fast boat at night, in the rain, with another boat and somebody who swims beside them. `flat`: without waves, and without
 * the current that keeps them close to the city. Both are about where they are, and this is not.
 */
function sails(x: number, y: number, flat = false): Picture {
  studio.forgets();
  const set = studio.play(x, y, { "show-cars": false, "time-of-day": 22, weather: "rain" });
  const { sea, ground } = set.town;
  if (flat) {
    Object.defineProperty(sea, "awake", { get: () => [], set: () => {} });
    Object.assign(ground, { out: () => ({ x: 0, y: 0 }) });
  }
  const car = parking(set, { x, y });
  const boat = car("tunnel-vision", 0, 0, 0.5, { h: -1.1 });
  set.hero.car = boat;
  studio.run(0.3);
  Object.assign(boat, { vx: Math.cos(0.5) * 14, vy: Math.sin(0.5) * 14 });
  const mate = car("sea-ya", -4, -9, 2, { h: -1.1 });
  studio.view.others = [
    friend(1, mate.x, mate.y, { state: "drive", car: mate.id }),
    friend(2, x + 5, y + 4, { state: "swim", h: -1.1 }),
  ];
  studio.run(0.6);
  return studio.shoot(20);
}
/** What may differ: how far it is from home, the hills of the city, and where a wave begins. */
const ELSEWHERE = /u(?:From|LandBox|Shelter|Swell\[\d+\])=[^;]*;/g;
const told = ({ calls }: Picture) => calls.join(" ").replace(ELSEWHERE, "").split(/\s+/);

describe("302.4 km from home", () => {
  test("the card hears the same as close to home, and every box lies in the same place", () => {
    const [near, far] = [sails(SEA.x, SEA.y, true), sails(SEA.x + FAR, SEA.y - FAR, true)];
    expect(near.calls.join()).toContain("uFrom=0 0;");
    expect(far.calls.join()).toContain("uFrom=360 -360;");
    expect(told(far)).toEqual(told(near));
    expect(far.boxes).toEqual(near.boxes);
    // The boats, who sails them, the wakes and the lamps.
    expect(near.boxes.length).toBeGreaterThan(50);
    expect(near.calls.join()).toMatch(/GROUND.*triangles/);
  });

  test("a wave has its top in the same place, whoever counts", () => {
    sails(SEA.x, SEA.y);
    const sea = studio.view.play?.town.sea;
    if (!sea) throw new Error("no sea");
    /** How high the first wave is at a spot in the world, as a shader works that out that counts from there. */
    const high = (from: Middle, x: number, y: number) => {
      let all: number[] = [];
      const hears = (at: string, ...given: number[]) => {
        if (at === "uSwell[0]") all = given;
      };
      const gl = new Proxy({}, { get: (_, name) => (name === "uniform4f" ? hears : () => {}) });
      const program = { ...PROGRAM, at: (name: string) => name };
      const nowhere = { x0: 0, y0: 0, x1: 0, y1: 0 };
      new Waves(gl as never).tell(program, sea, nowhere, 50, (_, tell) => tell(from));
      const [kx = 0, ky = 0, begins = 0, top = 0] = all;
      expect(top).toBeGreaterThan(0);
      return top * Math.sin(kx * (x - from.x) + ky * (y - from.y) + begins);
    };
    const away = { x: FAR, y: -3 * GRAIN };
    for (const [x, y] of [
      [FAR + 12.5, 40],
      [FAR - 900, -2000],
    ] as const) {
      expect(high(away, x, y)).toBeCloseTo(high(HOME, x, y), 6);
    }
  });

  test("a land that joins far away does not make the sea flat here, not even for one picture", () => {
    const world = { islands: [] };
    const sea = new Sea(world);
    let card = new Uint8Array();
    const gives = (...given: unknown[]) => {
      card = (given.at(-1) as Uint8Array<ArrayBuffer>).slice();
    };
    const gl = new Proxy({}, { get: (_, name) => (name === "texSubImage2D" ? gives : () => {}) });
    const waves = new Waves(gl as never);
    const program = { ...PROGRAM, at: (name: string) => name };
    // So much of it that it takes three pictures to work it all out.
    const view = { x0: 0, y0: 0, x1: 320, y1: 240 };
    const picture = () => waves.tell(program, sea, view, 50, () => {});
    for (let k = 0; k < 4; k++) picture();
    const before = card;
    expect(before.filter((much) => much === 255).length).toBeGreaterThan(600);
    landsOf(world).join(TEST_LAND, testMaker);
    for (let k = 0; k < 4; k++) {
      picture();
      expect(card).toEqual(before);
    }
  });
});

describe("what counts from somewhere else", () => {
  const AROUND: Bounds = {
    ...{ x0: Number.NEGATIVE_INFINITY, y0: Number.NEGATIVE_INFINITY },
    ...{ x1: Number.POSITIVE_INFINITY, y1: Number.POSITIVE_INFINITY },
  };

  test("is drawn with all places told from there, and the next thing from its own again", () => {
    sails(SEA.x, SEA.y);
    const { view } = studio;
    const other: Middle = { x: 8 * GRAIN, y: 7 * GRAIN };
    const { gl, kit, laid, camera } = view;
    const coastOf = (from = HOME) =>
      makeMesh(gl, new Uint8Array(36), GROUND_FIELDS, undefined, from);
    const stoneOf = (from = HOME) => makeMesh(gl, new Uint8Array(44), SOLID_FIELDS, kit.box, from);
    const houseOf = (from = HOME) =>
      makeMesh(gl, new Uint8Array(48), BUILDING_FIELDS, kit.box, from);
    const [coast, stone, house] = [coastOf(other), stoneOf(other), houseOf(other)];
    // Between two of the city, so there is something before it and after it.
    const born = Number.NEGATIVE_INFINITY;
    const lists = [
      { list: laid.coasts, now: [coastOf(), coast, coastOf()] },
      { list: laid.bigs, now: [stoneOf(), stone, stoneOf()] },
      { list: laid.buildings, now: [houseOf(), house, houseOf()] },
    ].map(({ list, now }) => {
      const were = list.splice(0);
      (list as Patch[]).push(...now.map((mesh) => ({ mesh, bounds: AROUND, born })));
      return () => void (list as Patch[]).splice(0, list.length, ...(were as Patch[]));
    });
    // Somebody drove a hole into a house.
    const bite = { x: SEA.x + 3, y: SEA.y - 2, dir: 1, long: 3, wide: 2, high: 3, through: false };
    Object.defineProperty(view.live, "bites", {
      get: () => [bite],
      set: () => {},
      configurable: true,
    });

    // What each program knows, and what of that it knew when something was drawn.
    const known = new Map<string, Map<string, number[]>>();
    let on = new Map<string, number[]>();
    let array: unknown = null;
    const drawn: { of: string; array: unknown; told: Map<string, number[]> }[] = [];
    const real = { ...gl } as Record<string, unknown>;
    const spies: Record<string, (...given: never[]) => void> = {
      useProgram: (p: { name: string }) => {
        on = known.get(p.name) ?? new Map();
        known.set(p.name, on);
        array = null;
      },
      bindVertexArray: (a: unknown) => {
        array = a;
      },
    };
    for (const how of ["uniform2f", "uniform3f", "uniform4f"]) {
      spies[how] = (at: { name: string } | null, ...v: number[]) => at && on.set(at.name, v);
    }
    for (const how of ["drawArrays", "drawArraysInstanced"]) {
      spies[how] = () => {
        const of = [...known].find(([, all]) => all === on)?.[0] ?? "";
        drawn.push({ of, array, told: new Map(on) });
      };
    }
    for (const [name, spy] of Object.entries(spies)) {
      Object.assign(gl, {
        [name]: (...given: never[]) => {
          spy(...given);
          return (real[name] as (...all: never[]) => unknown)(...given);
        },
      });
    }
    // Two pictures: what the first one leaves behind may not show in the second.
    studio.shoot();
    studio.shoot();
    Object.assign(gl, real);
    Object.defineProperty(view.live, "bites", { value: [], writable: true, configurable: true });
    for (const back of lists) back();

    const { x: seenX, y: seenY } = view.play?.hero ?? camera;
    const sea = view.play?.town.sea;
    const wave = SWELLS[sea?.awake[0] ?? -1];
    if (!sea || !wave) throw new Error("no waves");
    const elsewhere: string[] = [];
    let [atHome, waves, bites] = [0, 0, 0];
    // Only the last picture: in the first one the boat was somewhere else.
    for (const { of, array: which, told: knew } of drawn.slice(drawn.length / 2)) {
      // The rain works out its own places.
      if (of === "FALL") continue;
      const isOther = [coast, stone, house].some((m) => m.array === which);
      const from = isOther ? other : HOME;
      if (isOther) elsewhere.push(of);
      else atHome++;
      if (of === "GROUND") {
        const [kx = 0, ky = 0, begins = 0] = knew.get("uSwell[0]") ?? [];
        // Where this wave is at home, however far that is from where it was told.
        const home = begins - kx * from.x - ky * from.y;
        expect(Math.sin(home), of).toBeCloseTo(Math.sin(wave.at - wave.om * sea.now), 6);
        waves++;
      }
      if (of === "BUILDING") {
        const [bx = 0, by = 0] = knew.get("uBites[0]") ?? [];
        expect([bx + from.x, by + from.y], of).toEqual([bite.x, bite.y]);
        bites++;
      }
      const [ex = 0, ey = 0] = knew.get("uEye") ?? [];
      expect([ex + from.x, ey + from.y], of).toEqual([camera.x, camera.y]);
      if (knew.has("uFrom")) {
        expect(knew.get("uFrom"), of).toEqual([from.x / GRAIN, from.y / GRAIN]);
        const [, fx = 0, fy = 0] = knew.get("uFogMore") ?? [];
        expect([fx + from.x, fy + from.y], of).toEqual([seenX, seenY]);
      }
      const { terrain } = view.known;
      const [lx = 0, ly = 0] = knew.get("uLandBox") ?? [];
      expect([lx + from.x, ly + from.y], of).toEqual([terrain.x, terrain.y]);
      const [sx = 0, sy = 0, , reach = 0] = knew.get("uSeer") ?? [];
      if (reach > 0) expect([sx + from.x, sy + from.y], of).toEqual([seenX, seenY]);
      else expect([sx, sy], of).toEqual([0, 0]);
    }
    for (const of of ["GROUND", "SOLID", "BUILDING"]) expect(elsewhere).toContain(of);
    expect(elsewhere.join()).toContain("SHADOW");
    expect([atHome > 10, waves > 3, bites >= 3]).toEqual([true, true, true]);
  });

  test("a building and all that is in it count from a middle close to it", () => {
    const [x, y] = [FAR + 300, 20];
    const house = { x, y, ux: 1, uy: 0, width: 40, depth: 30 };
    const garage = { house, a0: 5, a1: 20, strip: 6, storey: 3, floors: 2 };
    const ramp = { ...garage, toMap: (a: number, b: number) => [x + a, y + b] };
    const { out } = rampSolids(ramp as never, 0, 0);
    expect(out.from).toEqual({ x: FAR, y: 0 });
    const { x0, x1 } = boundsIn(out.done(), SOLID_BYTES);
    expect([x0 > 250, x1 < 350]).toEqual([true, true]);
  });

  test("a pattern that does not fit in the steps of a middle is refused, or there would be a seam in the sea", () => {
    expect(steps(7, 2)).toBe("ivec2(uFrom) * ivec2(120, 420)");
    expect(steps(1.6)).toBe("ivec2(uFrom) * ivec2(525, 525)");
    expect(() => steps(11)).toThrow("11 m does not fit");
  });
});
