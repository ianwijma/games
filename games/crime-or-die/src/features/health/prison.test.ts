/** The prison for who plays (rows 541 and 542): you wake up there after a lot of heat, you walk out, and no car gets on its ferry. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { ferriesOf, withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import { SPOT, SPOT_STRIDE } from "../../map/types";
import { HOSPITAL } from "../../people/health";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city = withQuays(makeCity({ ...defaults(), ...PLAIN, "prison-island": true }));
const HERE = testSpot(city);
/** Shot down with this much heat, until they wake up. */
function down(heat: number) {
  const own = policeTown(city, HERE);
  const { me, police, run } = own;
  me.score = 400;
  if (heat > 0) police.accuse(me, heat);
  run(0.1);
  expect(me.heat).toBe(heat);
  me.hurt(500);
  run(0.1);
  me.giveUp();
  const off = me.sentenced;
  run(HOSPITAL + 0.3);
  return { ...own, off };
}
const siteOf = (me: ReturnType<typeof down>["me"]) => me.inside?.unit.mall?.civic?.site.id;

describe("the prison", () => {
  test.each([5, 6])("whoever goes down with heat %i wakes up in one of its cells", (heat) => {
    const { me, off } = down(heat);
    expect(off).toBe(true);
    expect(siteOf(me)).toBe("prison");
    expect(me.gown).toBe("suit");
    expect(me.inBed).not.toBeNull();
    expect(me.whereabouts().shop?.room).toMatch(/^(Cell|Hole)/);
    // They start again without heat, and as good as new. Their bag still lies where they fell.
    expect(me.heat).toBe(0);
    expect(me.vitals.condition).toBe("up");
    expect(me.sentenced).toBe(false);
    expect(me.lost).toBe(400);
  });

  test.each([0, 4])("and with heat %i in a hospital, as always", (heat) => {
    const { me, off } = down(heat);
    expect(off).toBe(false);
    expect(me.gown).not.toBe("suit");
    expect(siteOf(me)).not.toBe("prison");
  });

  test("outside at once is outside of its wall, in their own clothes", () => {
    const { me, run } = down(5);
    const cell = { x: me.hero.x, y: me.hero.y };
    expect(me.discharge()).toBe(true);
    run(0.1);
    expect(me.inside).toBeNull();
    expect(me.gown).toBeNull();
    const [gate] = me.prisons.filter((u) => u.mall?.civic?.site.id === "prison-gate");
    if (!gate) throw new Error("No gate");
    // On the side of the sea: further from the cells than the lodge itself.
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - cell.x, p.y - cell.y);
    expect(far(me.hero)).toBeGreaterThan(far(gate.house));
    expect(Math.hypot(me.hero.x - gate.house.x, me.hero.y - gate.house.y)).toBeLessThan(14);
  });

  test("no car gets to the ramp of its ferry, and on the other lines nothing stands in the way", () => {
    const isle = city.islands.findIndex((i) => i.far?.parts.includes("prison"));
    for (const { landings } of ferriesOf(city)) {
      const onFoot = landings.some((l) => l.island === isle);
      for (const l of landings) {
        const { spots, spotKind } = city.islands[l.island] as (typeof city.islands)[number];
        const near: [number, number][] = [];
        for (let k = 0; k < spotKind.length; k++) {
          if (spotKind[k] !== SPOT.carstop) continue;
          const at = [spots[k * SPOT_STRIDE], spots[k * SPOT_STRIDE + 1]] as [number, number];
          if (Math.hypot(at[0] - l.x, at[1] - l.y) < 30) near.push(at);
        }
        expect(near.length > 0).toBe(onFoot);
        if (!onFoot) continue;
        // Between two of them there is room for people, and none for a car.
        const row = near.filter(([x, y]) => (l.x - x) * l.dx + (l.y - y) * l.dy > 8);
        row.sort((p, q) => (p[0] - q[0]) * -l.dy + (p[1] - q[1]) * l.dx);
        expect(row.length).toBeGreaterThan(7);
        for (let k = 1; k < row.length; k++) {
          const [p, q] = [row[k - 1], row[k]] as [[number, number], [number, number]];
          const gap = Math.hypot(p[0] - q[0], p[1] - q[1]) - 1.6;
          expect(gap).toBeGreaterThan(0.7);
          expect(gap).toBeLessThan(1.2);
        }
      }
    }
  });
});
