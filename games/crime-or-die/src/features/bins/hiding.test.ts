/** Hiding in a big bin (feedback 356, decision 565). */
import { describe, expect, test, vi } from "vitest";
import { inBox } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { type City, SPOT, SPOT_STRIDE } from "../../map/types";
import { actionsOf } from "../../play/actions";
import { HIDES } from "../../play/law";
import { policeTown } from "../../play/testpolice";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity({
  ...defaults(),
  ...{ traffic: 0, walkers: 0, weather: "clear", railway: false },
});
/** Every big bin on the ground: where it stands and which way it is turned. */
const BINS = city.islands.flatMap((island) =>
  Array.from({ length: island.spotKind.length }, (_, s) => s)
    .filter((s) => island.spotKind[s] === SPOT.dumpster)
    .map((s) => {
      const at = (k: number) => island.spots[s * SPOT_STRIDE + k] as number;
      return { x: at(0), y: at(1), dx: at(2), dy: at(3), h: at(4) };
    })
    .filter((b) => b.h < 0.5),
);

/** Somebody who stands beside a bin with room around it. */
function begin(n = 0) {
  let k = n;
  for (const b of BINS.slice(n * 40)) {
    // A bit in front of it, on the open side of its lid.
    const spot = { x: b.x + b.dy * 1.3, y: b.y - b.dx * 1.3 };
    const own = policeTown(city, spot);
    const { me, run } = own;
    Object.assign(me.hero, { ...spot, h: 0 });
    run(0.1);
    const inWall = me.near.wallsAt(0).some((w) => inBox(w, spot.x, spot.y, 0.4));
    if (inWall || !me.hideout.here() || ++k < n) continue;
    const label = () => actionsOf(me).map((a) => a.label);
    return { ...own, bin: b, spot, label };
  }
  throw new Error("no bin with room around it");
}

describe("a big bin", () => {
  test("there are plenty of them", () => {
    expect(BINS.length).toBeGreaterThan(60);
  });

  test("you climb in with the key for everything, sit still, and climb out where you stood", () => {
    const { me, hero, run, bin, spot, label } = begin();
    expect(label()).toContain("Hide in the bin");
    actionsOf(me)
      .find((a) => a.label === "Hide in the bin")
      ?.act();
    expect(me.binned).toBe(true);
    expect(label()).toEqual(["Climb out of the bin"]);
    // Walking does nothing in there, and they cannot shoot.
    run(1, { push: 1, toward: 0, run: true });
    expect(Math.hypot(hero.x - bin.x, hero.y - bin.y)).toBeLessThan(0.01);
    expect(me.fight.ready).toBe(false);
    expect(me.fair).toBe(false);
    actionsOf(me)[0]?.act();
    run(0.2);
    expect(me.binned).toBe(false);
    expect(Math.hypot(hero.x - spot.x, hero.y - spot.y)).toBeLessThan(0.6);
    expect(label()).toContain("Hide in the bin");
    // The same with the key itself.
    expect(me.use()).toBe(true);
    expect(me.binned).toBe(true);
    expect(me.use()).toBe(true);
    expect(me.binned).toBe(false);
  });

  test("the police walk past somebody they did not see climb in, and lose them", () => {
    const { me, hero, police, run, patrol, spot } = begin();
    police.accuse(me, 1);
    run(0.3);
    const file = police.fileOf(me);
    // Nobody sees them now.
    file.seen = false;
    file.hidden = 2;
    me.hideout.climbsIn();
    run(0.2);
    expect(file.bin).toBe("hides");
    // An officer right beside it.
    const unit = patrol(6);
    unit.leaveCar();
    unit.onStreet.forEach((w) => {
      Object.assign(w, { x: spot.x + 1, y: spot.y + 1, dx: hero.x - spot.x, dy: hero.y - spot.y });
    });
    run(1.5);
    expect(file.seen).toBe(false);
    expect(me.grip ?? 0).toBeLessThan(0.1);
    run((HIDES[0] as number) + 4);
    expect(me.heat).toBe(0);
    expect(me.binned).toBe(true);
  });

  test("but one who saw them climb in arrests them there", () => {
    const { me, police, run, until, patrol, spot } = begin();
    police.accuse(me, 1);
    const unit = patrol(9);
    unit.leaveCar();
    unit.onStreet.forEach((w, k) => {
      Object.assign(w, { x: spot.x + 2 + k, y: spot.y, dx: -1, dy: 0 });
    });
    unit.chase(police.fileOf(me));
    run(0.4);
    expect(police.fileOf(me).seen).toBe(true);
    me.hideout.climbsIn();
    run(0.2);
    expect(police.fileOf(me).bin).toBe("found");
    expect(until(15, () => me.arrested)).toBeLessThan(15);
    expect(me.binned).toBe(false);
  });
});
