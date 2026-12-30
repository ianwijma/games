/**
 * Every weapon that somebody can carry but the bear, which is in `law/fall`. The guest hits and shoots at people and a car, and at the
 * same time the owner throws and fires what flies or burns the other way. Each weapon has to do something to its own target before
 * the next one comes. At the end the guest shoots the owner.
 */
import type { Loose, Walker } from "../door";
import type { Scene } from "../kit";
import { fires, QUIET, type Spot } from "./street";

/** Whom or what somebody aims at, and whether it had its effect on that. */
interface Target {
  at: Spot;
  done: () => boolean;
}
/** A weapon, where they stand with it, and its target. That one only comes when it is its turn. */
type Turn = readonly [weapon: string, from: Spot, target: () => Target];

const ONCE = new Set(["molotov", "fireworks", "launcher", "grenade", "rocket"]);
const lies = (w: Walker) => w.state === "fly" || w.state === "lie";

export const WEAPONS: Scene = {
  name: "law/weapons",
  players: 2,
  world: QUIET,
  play(on, { arm, blowsOf, burning, bystander, isOnFire, withoutBuses }) {
    const { x, y } = on.spot;
    withoutBuses(on.town);
    const [east, west] = [on.car("mulligan", x + 16, y, 1.2), on.car("mulligan", x - 18, y, 1.2)];
    const burns = (w: Walker) => isOnFire(on.town, w);
    const person = (far: number, done: (w: Walker) => boolean, off = 0) => {
      return (): Target => {
        const w = bystander(on.town, x + far, y + off);
        return { at: w, done: () => done(w) };
      };
    };
    const dents = (car: Loose) => (): Target => {
      const before = car.damage;
      return { at: car, done: () => car.damage > before };
    };
    const [guest, owner] = [
      { x: x + 4, y },
      { x: x - 5, y },
    ];
    const lists: Turn[][] = [
      [
        ["fists", { x: west.x + 1.7, y }, dents(west)],
        // Somebody a bit aside of the way to the car, so both of them get it.
        ["flamer", { x: west.x + 6, y }, person(-15.5, (w) => burns(w) && west.damage > 1, 0.8)],
        ["molotov", owner, person(-15, (w) => burns(w) && burning(on.town).pools.length > 0)],
        ["fireworks", owner, person(-15, lies)],
        ["launcher", owner, person(-15, lies)],
        ["grenade", owner, person(-15, lies)],
        ["rocket", owner, dents(west)],
      ],
      [
        ["bat", guest, person(5.4, lies)],
        ["pistol", guest, dents(east)],
        ["smg", guest, person(12, (w) => w.bruises > 0)],
        ["shotgun", guest, dents(east)],
        ["revolver", guest, person(12, lies)],
        ["rifle", guest, dents(east)],
        ["sniper", guest, person(12, lies)],
        ["minigun", guest, dents(east)],
      ],
    ];
    /** Goes through a list, and stops for a moment wherever time has to pass. */
    function* uses(n: number, list: readonly Turn[]) {
      for (const [weapon, from, target] of list) {
        on.put(n, from.x, from.y);
        arm(on.me(n), weapon as Parameters<typeof arm>[1]);
        // Nobody shoots sooner by changing.
        for (let k = 0; k < 13; k++) yield;
        const { at, done } = target();
        const [before, begun] = [blowsOf(on.me(n)), on.town.now];
        while (!done()) {
          on.sure(`the ${weapon} does something`, on.town.now - begun < 4);
          // Of what flies one is enough, and what they throw goes when they let go of the button.
          const holds = blowsOf(on.me(n)) === before && on.town.now - begun < 0.1;
          on.wish(n, holds || !ONCE.has(weapon) ? fires(on.me(n).hero, at) : {});
          yield;
        }
        on.wish(n);
      }
    }
    const both = lists.map((list, n) => uses(n, list));
    while (both.map((one) => one.next().done).some((done) => !done)) on.run(1 / 60);

    on.put(0, owner.x, owner.y);
    const { health } = on.me(0).vitals;
    arm(on.me(1), "shotgun");
    on.run(0.25);
    on.wish(1, fires(on.me(1).hero, on.me(0).hero));
    on.until("a friend is hit", 1, () => on.me(0).vitals.health < health);
    on.wish(1);
  },
};
