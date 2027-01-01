/**
 * The gun of the helicopter of the army step by step: how long its ring is only red, how it creeps after somebody, where each bullet comes
 * down, and when the next burst is. In a real street: `gunship.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { Gunship } from "./rules-gun";
import { AT, carAt, codeOf, paperSky, wanted } from "./testair";
import type { Flying } from "./types";

function armed({ x = AT.x + 8, y = AT.y - 6 } = {}) {
  const { who } = wanted(6);
  const sky = paperSky();
  const gun = new Gunship(sky.police);
  const own = { x, y, gun: "off", gx: 0, gy: 0 } as Flying;
  const steps = (many: number, sees = true, each?: () => void) => {
    for (let k = 0; k < many; k++) {
      gun.tick(own, sees ? who : null, STEP);
      each?.();
    }
  };
  /** After how many steps it does this. */
  const until = (does: Flying["gun"], sees = true): number => {
    for (let k = 0; k < 2000; k++) {
      if (own.gun === does) return k;
      steps(1, sees);
    }
    throw new Error(`It never ${does}`);
  };
  return { ...sky, hero: who.hero, own, steps, until };
}

describe("its gun", () => {
  test("waits 1.7 seconds, aims for 0.9, fires for 1.6, and waits again: never as long as before", () => {
    const { until, steps, said } = armed();
    const took = [until("aims"), until("fires"), until("off")];
    steps(1);
    took.push(until("aims"), until("fires"), until("off"), until("aims"));
    expect(took).toEqual([103, 54, 97, 219, 54, 97, 236]);
    // One bang for each burst.
    expect(said.filter(([what]) => what === "bang")).toHaveLength(2);
  });

  test("loses who it does not see, at once, and begins all over", () => {
    const { own, until, steps } = armed();
    until("aims");
    steps(20);
    steps(1, false);
    expect(own.gun).toBe("off");
    expect(until("aims")).toBe(103);
    until("fires");
    steps(1, false);
    expect(own.gun).toBe("off");
    // While it sees nobody the time stands still.
    steps(50);
    steps(300, false);
    expect(until("aims")).toBe(53);
  });
});

describe("the spot", () => {
  test("begins 4.5 metres from them, on the side of the helicopter", () => {
    const { own, until } = armed();
    until("aims");
    expect(own.gx).toBeCloseTo(AT.x + 3.6, 9);
    expect(own.gy).toBeCloseTo(AT.y - 2.7, 9);
  });

  test("or right on them, when that hangs straight above", () => {
    const { own, until } = armed(AT);
    until("aims");
    expect([own.gx, own.gy]).toEqual([AT.x, AT.y]);
  });

  test("creeps 6 metres a second after who walks, and 17 after a car, and stops on them", () => {
    const { hero, own, until, steps } = armed();
    until("aims");
    Object.assign(own, { gx: AT.x - 30, gy: AT.y + 40 });
    steps(1);
    expect(Math.hypot(own.gx - AT.x + 30, own.gy - AT.y - 40)).toBeCloseTo(6 * STEP, 9);
    expect(own.gx - AT.x + 30).toBeCloseTo(0.06, 9);
    hero.car = carAt(AT.x + 30, AT.y + 40);
    Object.assign(own, { gx: AT.x, gy: AT.y });
    steps(1);
    expect(own.gx - AT.x).toBeCloseTo(17 * STEP * 0.6, 9);
    expect(own.gy - AT.y).toBeCloseTo(17 * STEP * 0.8, 9);
    hero.car = null;
    Object.assign(own, { gx: AT.x + 0.05, gy: AT.y });
    steps(1);
    expect([own.gx, own.gy]).toEqual([AT.x, AT.y]);
    // So close it does not move at all.
    Object.assign(own, { gx: AT.x + 0.009, gy: AT.y });
    steps(1);
    expect(own.gx).toBe(AT.x + 0.009);
    Object.assign(own, { gx: AT.x + 0.0115, gy: AT.y });
    steps(1);
    expect(own.gx).toBe(AT.x);
  });
});

test("its bullets come down round the spot, up to 0.8 metres from it, eight a second", () => {
  const { own, hero, said, until, steps } = armed();
  hero.rides = carAt(AT.x, AT.y);
  until("fires");
  expect(said).toEqual([["bang", own.gx, own.gy]]);
  const shots: [step: number, a: number, b: number][] = [];
  let k = 0;
  steps(95, true, () => {
    k++;
    for (const [what, x, y] of said.splice(0)) {
      if (what === "rains") shots.push([k, (x as number) - own.gx, (y as number) - own.gy]);
    }
  });
  const far = shots.map(([, a, b]) => Math.hypot(a, b));
  expect(Math.max(...far)).toBeLessThan(0.8);
  expect(Math.max(...far)).toBeGreaterThan(0.6);
  expect(shots.map(([at]) => at)).toEqual([1, 8, 15, 22, 29, 37, 44, 51, 58, 65, 73, 80, 87, 94]);
  expect(codeOf(shots)).toBe("14 rows 1tbbwot");
});
