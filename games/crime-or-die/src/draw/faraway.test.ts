/**
 * Far from home a picture is the same as close to it. The graphics card has 32 bits, so what it hears counts from a middle close by, and
 * nothing in there knows how far from home that is: see `map/middle.ts`.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { GRAIN, HOME, type Middle } from "../map/middle";
import { defaults } from "../map/settings";
import { PLAIN } from "../play/testspot";
import { type Bounds, makeMesh } from "./gl";
import { steps } from "./skyshaders";
import { type Picture, Studio } from "./testview";
import { friend, parking } from "./testworlds";
import { GROUND_FIELDS, SOLID_FIELDS } from "./viewfields";
import { Waves } from "./water";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

/** So far from home, in metres: 302.4 km. */
const FAR = 360 * GRAIN;
/** Open sea beside the city, where everything still counts from its middle. */
const SEA = { x: 6000, y: 6000 };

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
      const program = { handle: {}, at: (name: string) => name };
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
    const coast = makeMesh(gl, new Uint8Array(36), GROUND_FIELDS, undefined, other);
    const stone = makeMesh(gl, new Uint8Array(44), SOLID_FIELDS, kit.box, other);
    // Between those of the city, so there is something after it too.
    laid.coasts.unshift({ mesh: coast, bounds: AROUND });
    laid.bigs.unshift({ mesh: stone, bounds: AROUND });
    laid.coasts.push({ mesh: makeMesh(gl, new Uint8Array(36), GROUND_FIELDS), bounds: AROUND });
    laid.bigs.push({
      mesh: makeMesh(gl, new Uint8Array(44), SOLID_FIELDS, kit.box),
      bounds: AROUND,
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
    studio.shoot();
    Object.assign(gl, real);
    for (const list of [laid.coasts, laid.bigs]) {
      list.shift();
      list.pop();
    }

    const { x: seenX, y: seenY } = view.play?.hero ?? camera;
    let [elsewhere, atHome] = [0, 0];
    for (const { of, array: which, told: knew } of drawn) {
      // The rain works out its own places.
      if (of === "FALL") continue;
      const isOther = which === coast.array || which === stone.array;
      const from = isOther ? other : HOME;
      if (isOther) elsewhere++;
      else atHome++;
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
    // The coast once, the stone and its shadow. What they look through is drawn a second time, and that is the stone again.
    expect(elsewhere).toBeGreaterThanOrEqual(3);
    expect(atHome).toBeGreaterThan(5);
  });

  test("a pattern that does not fit in the steps of a middle is refused, or there would be a seam in the sea", () => {
    expect(steps(7, 2)).toBe("ivec2(uFrom) * ivec2(120, 420)");
    expect(steps(1.6)).toBe("ivec2(uFrom) * ivec2(525, 525)");
    expect(() => steps(11)).toThrow("11 m does not fit");
  });
});
