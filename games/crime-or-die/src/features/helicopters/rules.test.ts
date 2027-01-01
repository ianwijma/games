/**
 * The helicopter step by step, over an empty sky: when it comes and from how far, how it flies, where its light goes, who stands in that, and
 * how it comes down. Everything stands right before or right behind the point where it begins to count. In a real street, with people and
 * police on the ground: `chopper.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import type { Guest } from "../../play/guest";
import type { File } from "../../play/policefile";
import { AT, carAt, codeOf, paperSky, type Sky, wanted } from "./testair";
import type { Flying } from "./types";

const air = ({ chopper }: Sky): Flying => {
  if (!chopper.flying) throw new Error("There is no helicopter");
  return chopper.flying;
};
/** It is there, and has them in its light. */
function lit(file: File, ...more: File[]) {
  const sky = paperSky(file, ...more);
  sky.until(() => sky.chopper.flying?.sees === true);
  return sky;
}
const row = ({ x, y, h, dir, lx, ly, sees }: Flying) => [x, y, h, dir, lx, ly, sees];
const short = (o: Flying) => row(o).map((v) => (typeof v === "number" ? Number(v.toFixed(2)) : v));
/** Where it is in every step of so many seconds, in one number. And at the end, to read. */
function flies(sky: Sky, seconds: number, each?: (k: number) => void) {
  const rows: ReturnType<typeof row>[] = [];
  sky.steps(Math.round(seconds / STEP), (k) => {
    if (sky.chopper.flying) rows.push(row(sky.chopper.flying));
    each?.(k);
  });
  return [codeOf(rows), sky.chopper.flying && short(sky.chopper.flying)];
}

describe("when it comes", () => {
  test("at heat 4 and not before, two seconds later, from 190 metres away", () => {
    const file = wanted(3);
    const sky = paperSky(file);
    sky.steps(600);
    expect(sky.chopper.flying).toBeNull();
    file.heat = 4;
    expect(sky.until(() => sky.chopper.flying !== null)).toBe(122);
    const own = air(sky);
    const far = Math.hypot(own.x - AT.x, own.y - AT.y);
    // It flew one step of 34 metres a second already.
    expect(far).toBeCloseTo(190 - 34 * STEP, 1);
    expect(own).toMatchObject({ h: 9, whole: 1, falls: false, army: false, gun: "off" });
    expect(short(own)).toEqual([651.33, 413.99, 9, 3.79, 651.44, 414.08, false]);
  });

  test("from somewhere else every time", () => {
    const sky = paperSky(wanted(4));
    sky.until(() => sky.chopper.flying !== null);
    const first = air(sky);
    sky.chopper.rest();
    sky.until(() => sky.chopper.flying !== null);
    expect(Math.hypot(air(sky).x - first.x, air(sky).y - first.y)).toBeGreaterThan(4);
  });

  test("whoever is not wanted that much for a moment begins to count again", () => {
    const file = wanted(4);
    const sky = paperSky(file);
    sky.steps(110);
    file.heat = 3;
    sky.steps(1);
    file.heat = 5;
    expect(sky.until(() => sky.chopper.flying !== null)).toBe(122);
  });

  test("for whoever they want most", () => {
    const [less, most, none] = [wanted(4), wanted(5, { x: 900 }), wanted(3, { x: 100 })];
    const sky = lit(less, most, none);
    const followed = (files: File[]) => files.map(({ who }) => sky.chopper.follows(who));
    expect(followed([less, most, none])).toEqual([false, true, false]);
    expect(Math.hypot(air(sky).lx - 900, air(sky).ly - AT.y)).toBeLessThan(7);
  });

  test("at heat 6 one of the army, and that of the police flies home first", () => {
    const file = wanted(5);
    const sky = lit(file);
    const old = air(sky);
    file.heat = 6;
    sky.steps(1);
    expect([old.sees, sky.chopper.follows(file.who)]).toEqual([false, false]);
    sky.until(() => sky.chopper.flying !== old);
    expect(sky.chopper.flying).toBeNull();
    sky.steps(1);
    expect(air(sky)).toMatchObject({ army: true, gun: "off" });
    // And the other way round.
    const army = air(sky);
    sky.until(() => army.sees);
    file.heat = 5;
    sky.until(() => sky.chopper.flying !== army);
    sky.steps(1);
    expect(air(sky).army).toBe(false);
  });
});

describe("how it flies", () => {
  test("to who it is after, and then round its light over who stands still", () => {
    const sky = paperSky(wanted(4));
    sky.until(() => sky.chopper.flying !== null);
    expect(flies(sky, 20)).toEqual([
      "1200 rows yryrr7",
      [502.47, 305.54, 9, 10.44, 500, 300, true],
    ]);
    const own = air(sky);
    // A circle of 6 metres, and a bit behind on that.
    const far = Math.hypot(own.x - own.lx, own.y - own.ly);
    expect(far).toBeGreaterThan(5);
    expect(far).toBeLessThan(6.1);
  });

  test("along with who runs, and wider round who drives, up to 11 metres", () => {
    const file = wanted(4);
    const { hero } = file.who;
    const sky = lit(file);
    const goes = (vx: number, vy: number) => () => {
      hero.x += vx * STEP;
      hero.y += vy * STEP;
      Object.assign(file.last, { x: hero.x, y: hero.y });
    };
    expect(flies(sky, 5, goes(5, 3))).toEqual([
      "300 rows 16g1ehr",
      [522.76, 307.14, 9, 7.5, 524.92, 314.95, true],
    ]);
    hero.car = carAt(hero.x, hero.y, 6, 0);
    expect(flies(sky, 5, goes(6, 0))).toEqual([
      "300 rows ntewoc",
      [558.91, 317.57, 9, 9.76, 554.9, 315, true],
    ]);
    // Somebody who sits beside the driver, and faster than it gets any wider.
    Object.assign(hero, { car: null, rides: carAt(hero.x, hero.y, 0, 20) });
    expect(flies(sky, 5, goes(0, 20))).toEqual([
      "300 rows 1sdmf2u",
      [549.64, 412.23, 9, 8.04, 555, 414.67, true],
    ]);
  });

  test("home, when nobody is wanted that much any more: gone at 170 metres from everybody", () => {
    const file = wanted(4);
    const sky = lit(file);
    const own = air(sky);
    file.heat = 3;
    expect(flies(sky, 2)).toEqual([
      "120 rows djd18a",
      [450.08, 295.98, 9, 3.34, 444.74, 295, false],
    ]);
    expect(sky.chopper.follows(file.who)).toBe(false);
    // Its light goes before it, 6 metres ahead. After that it flew one step.
    expect(Math.hypot(own.lx - own.x, own.ly - own.y)).toBeCloseTo(6 - 34 * STEP, 1);
    sky.until(() => sky.chopper.flying === null);
    const far = Math.hypot(own.x - AT.x, own.y - AT.y);
    expect(far).toBeGreaterThan(170);
    expect(far).toBeLessThan(170 + 34 * STEP);
  });
});

describe("its light", () => {
  /** Nobody sees them any more: they are somewhere else than where the police think. */
  function lost(hidden: number, circle: { r: number } | null) {
    const file = wanted(4);
    const sky = lit(file);
    sky.says.covered = true;
    Object.assign(file, { hidden, circle });
    return { file, sky };
  }

  test("goes to where they were last, when they are only just gone", () => {
    const { file, sky } = lost(1, null);
    Object.assign(file.last, { x: AT.x + 20, y: AT.y - 9 });
    expect(flies(sky, 0.5)).toEqual([
      "30 rows ms0gb1",
      [503.41, 304.5, 9, 3.99, 514.2, 296.01, false],
    ]);
    sky.steps(120);
    expect([air(sky).lx, air(sky).ly]).toEqual([AT.x + 20, AT.y - 9]);
    expect(air(sky).sees).toBe(false);
  });

  test("and then looks around there, wider and wider, but not wider than half of the circle", () => {
    const { file, sky } = lost(1.01, null);
    const hides = () => {
      file.hidden += STEP;
    };
    expect(flies(sky, 12, hides)).toEqual([
      "720 rows 1i596rc",
      [479.12, 300.23, 9, 11.16, 479.65, 289.24, false],
    ]);
    Object.assign(file, { circle: { r: 30 } });
    expect(flies(sky, 12, hides)).toEqual([
      "720 rows iw3459",
      [487.95, 297.65, 9, 7.69, 486.56, 309.14, false],
    ]);
  });

  test("hurries when that is 30 metres away or more", () => {
    const moved = (far: number, hidden: number) => {
      const { file, sky } = lost(hidden, null);
      Object.assign(air(sky), { lx: AT.x, ly: AT.y });
      Object.assign(file.last, { x: AT.x + far * 0.6, y: AT.y + far * 0.8 });
      sky.steps(1);
      return Math.hypot(air(sky).lx - AT.x, air(sky).ly - AT.y) / STEP;
    };
    expect(moved(30.1, 2)).toBeCloseTo(34, 6);
    expect(moved(29.9, 2)).toBeCloseTo(11, 6);
    expect(moved(30.1, 1.01)).toBeCloseTo(34, 6);
    // They were seen a moment ago.
    expect(moved(30.1, 1)).toBeCloseTo(24, 6);
  });

  test("goes to who stands in it, and not to where the rest of the police saw them last", () => {
    const file = wanted(4);
    const sky = lit(file);
    Object.assign(air(sky), { lx: AT.x, ly: AT.y });
    Object.assign(file.who.hero, { x: AT.x + 0.3, y: AT.y - 0.1 });
    Object.assign(file.last, { x: AT.x - 5 });
    sky.steps(1);
    expect([air(sky).lx, air(sky).ly]).toEqual([AT.x + 0.3, AT.y - 0.1]);
    // So close it does not move any more.
    Object.assign(file.who.hero, { x: AT.x + 0.3115 });
    sky.steps(1);
    expect(air(sky).lx).toBe(AT.x + 0.3115);
    Object.assign(file.who.hero, { x: AT.x + 0.3205 });
    sky.steps(1);
    expect(air(sky).lx).toBe(AT.x + 0.3115);
  });

  test("falls 7 metres round its middle, on who is out there and who they know", () => {
    const file = wanted(4);
    const { who } = file;
    const sky = lit(file);
    const { chopper, says } = sky;
    Object.assign(air(sky), { lx: AT.x, ly: AT.y });
    const at = (dx: number, dy: number) => {
      Object.assign(who.hero, { x: AT.x + dx, y: AT.y + dy });
      return chopper.sees(who);
    };
    expect([at(6.99, 0), at(7.01, 0), at(0, -6.99), at(0, -7.01)]).toEqual([
      ...[true, false, true, false],
    ]);
    expect([at(4.9, 4.9), at(5, 5)]).toEqual([true, false]);
    for (const not of ["away", "gone"]) {
      Object.assign(who, { [not]: true });
      expect(at(0, 0), not).toBe(false);
      Object.assign(who, { [not]: false });
    }
    for (const [what, is] of [
      ["hides", true],
      ["knows", false],
      ["covered", true],
    ] as const) {
      says[what] = is;
      expect(at(0, 0), what).toBe(false);
      says[what] = !is;
    }
    expect(at(0, 0)).toBe(true);
    who.hero.h = 3;
    sky.asked.length = 0;
    expect(at(1, 2)).toBe(true);
    expect(sky.asked).toEqual([
      ["hides", who],
      ["recognises", who],
      ["covered", who, AT.x + 1, AT.y + 2, 3],
    ]);
  });
});

/** What the gun itself does is in `gunshipsteps.test.ts`. */
describe("the gun of the army", () => {
  const isOff = (sky: Sky) => air(sky).gun === "off";

  test("is for who stands in its light, and for nobody who hides", () => {
    const sky = lit(wanted(6));
    expect(sky.until(() => !isOff(sky))).toBe(102);
    sky.says.covered = true;
    sky.steps(1);
    expect(isOff(sky)).toBe(true);
    sky.steps(600);
    expect(isOff(sky)).toBe(true);
    expect(sky.said).toEqual([]);
    sky.says.covered = false;
    sky.until(() => sky.said.length > 0);
    expect(sky.said).toEqual([["bang", air(sky).gx, air(sky).gy]]);
  });

  test("is not there on that of the police", () => {
    const sky = lit(wanted(5));
    sky.steps(900);
    expect([isOff(sky), sky.said]).toEqual([true, []]);
  });

  test("begins all over with the next one", () => {
    const sky = lit(wanted(6));
    sky.until(() => !isOff(sky));
    sky.steps(20);
    sky.chopper.rest();
    sky.until(() => sky.chopper.flying?.sees === true);
    expect(sky.until(() => !isOff(sky))).toBe(102);
  });
});

describe("shooting at it", () => {
  const by = wanted(0).who;

  test("takes what it can, says who did it, and goes on until there is nothing left", () => {
    const file = wanted(4);
    const sky = lit(file);
    const own = air(sky);
    sky.chopper.hit(60, by);
    expect(own).toMatchObject({ whole: 0.4, falls: false, sees: true });
    sky.chopper.hit(39, null);
    expect(own.whole).toBeCloseTo(0.01, 9);
    expect(own.falls).toBe(false);
    sky.chopper.hit(1, by);
    expect(own).toMatchObject({ whole: 0, falls: true, sees: false, gun: "off" });
    expect(sky.said).toEqual([
      ...[
        ["provoked", by],
        ["provoked", null],
        ["provoked", by],
      ],
      ["enraged", by],
    ]);
    // On its way down it is nobody's any more.
    sky.chopper.hit(50, file.who);
    expect(sky.said).toHaveLength(4);
    expect(sky.chopper.sees(file.who)).toBe(false);
  });

  test("more than it has left is not less than nothing, and half of it goes through that of the army", () => {
    const sky = lit(wanted(4));
    sky.chopper.hit(130, by);
    expect(air(sky).whole).toBe(0);
    const army = lit(wanted(6));
    army.chopper.hit(130, by);
    expect(air(army).whole).toBeCloseTo(0.35, 9);
    expect(air(army).falls).toBe(false);
  });

  test("hits nothing when there is none", () => {
    const sky = paperSky(wanted(3));
    sky.chopper.hit(50, by);
    expect(sky.said).toEqual([]);
    expect(sky.chopper.sees(wanted(3).who)).toBe(false);
  });

  test("brings it down in 1.7 seconds, round and round, and then it explodes", () => {
    const file = wanted(4);
    const sky = lit(file);
    // On its way, so it falls along.
    Object.assign(file.last, { x: AT.x + 200 });
    Object.assign(file.who.hero, { x: AT.x + 200 });
    sky.steps(90);
    const own = air(sky);
    sky.chopper.hit(100, by);
    sky.said.length = 0;
    expect(flies(sky, 1)).toEqual([
      "60 rows njekqb",
      [537.27, 297.44, 5.89, 12.78, 537.27, 297.44, false],
    ]);
    expect([own.lx, own.ly]).toEqual([own.x, own.y]);
    expect(sky.said).toEqual([]);
    expect(sky.until(() => sky.chopper.flying === null)).toBe(43);
    const bang = { wrecks: 6, pushes: 12, spreads: false, pays: 1000 };
    expect(sky.said).toEqual([["burst", { x: own.x, y: own.y, h: 0 }, bang, by, null]]);
    expect(own.h).toBe(0);
    expect(sky.chopper.follows(file.who)).toBe(false);
  });

  test("gives them a minute and a half, and 45 seconds with the army. The next one is whole again", () => {
    for (const [heat, seconds] of [
      [4, 90],
      [6, 45],
    ] as const) {
      const sky = lit(wanted(heat));
      sky.chopper.hit(200, by);
      const then = sky.police.now;
      sky.until(() => sky.chopper.flying === null);
      sky.until(() => sky.chopper.flying !== null, 9000);
      expect(sky.police.now - then, `heat ${heat}`).toBeCloseTo(seconds, 1);
      expect(air(sky)).toMatchObject({ whole: 1, falls: false, h: 9 });
      // And it falls from the beginning.
      sky.chopper.hit(200, null);
      sky.said.length = 0;
      expect(sky.until(() => sky.chopper.flying === null)).toBe(103);
      expect(sky.said).toMatchObject([["burst", {}, {}, null, null]]);
    }
  });
});

test("nobody is wanted any more: it is gone, and comes back as the first time", () => {
  const file = wanted(4);
  const sky = lit(file);
  const { chopper } = sky;
  const other = { ...file.who } as Guest;
  expect([chopper.follows(file.who), chopper.follows(other)]).toEqual([true, false]);
  chopper.rest();
  expect(chopper.flying).toBeNull();
  expect(chopper.follows(file.who)).toBe(false);
  expect(sky.until(() => chopper.flying !== null)).toBe(122);
});
