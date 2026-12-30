/**
 * Every weapon that somebody can carry but the bear, which is in `law/fall`. The guest shoots the owner once. Then they hit and shoot at
 * people and a car, and at the same time the owner throws and fires what flies or burns the other way. Each weapon has to do
 * something to its own target before the next one comes, and what flies has to do that at the moment it lands.
 */
import type { Loose, Walker } from "../door";
import type { Scene } from "../kit";
import { fires, QUIET, type Spot } from "./street";

/** Whom or what somebody aims at, and whether something happened to that. */
interface Target {
  at: Spot;
  done: () => boolean;
}
/** A weapon, where they stand with it, and its target. That one only comes when it is its turn. */
type Turn = readonly [weapon: string, from: Spot, target: () => Target];

const FLIES = new Set(["molotov", "fireworks", "launcher", "grenade", "rocket"]);
const lies = (w: Walker) => w.state === "fly" || w.state === "lie";

export const WEAPONS: Scene = {
  name: "law/weapons",
  players: 2,
  world: QUIET,
  play(on, { arm, blowsOf, burning, bystander, inTheAir, isOnFire, withoutBuses }) {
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
    // For the flame and the rocket: by then the other one is a wreck.
    let fresh = west;
    /** Somebody a bit aside of the way to the car, so both of them get it. */
    const inTheFlame = (): Target => {
      fresh = on.car("mulligan", x - 10, y, 1.2);
      const w = bystander(on.town, x - 7.5, y + 0.8);
      return { at: fresh, done: () => burns(w) && fresh.damage > 0 };
    };
    const [guest, owner] = [
      { x: x + 4, y },
      { x: x - 5, y },
    ];
    // First a friend, when nothing burns or explodes that could hurt them too.
    on.put(0, owner.x, owner.y);
    on.put(1, guest.x, guest.y);
    arm(on.me(1), "pistol");
    on.run(0.25);
    on.wish(1, fires(on.me(1).hero, on.me(0).hero));
    on.run(0.05);
    on.wish(1);
    on.until("a friend is hit", 1, () => on.me(0).vitals.health < 100);

    const lists: Turn[][] = [
      [
        ["fists", { x: west.x + 1.7, y }, dents(west)],
        ["fireworks", owner, person(-15, lies)],
        ["launcher", owner, person(-15, lies)],
        ["grenade", owner, person(-15, lies)],
        // From here on it burns there for seven seconds, so the last two have their target further this way.
        ["molotov", owner, person(-16, (w) => burns(w) && burning(on.town).pools.length > 0)],
        ["flamer", { x: x - 4, y }, inTheFlame],
        ["rocket", { x: x + 1, y }, () => dents(fresh)()],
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
    /** Holds the button until something happens. */
    function* holds(n: number, weapon: string, { at, done }: Target) {
      const begun = on.town.now;
      while (!done()) {
        on.sure(`the ${weapon} does something`, on.town.now - begun < 4);
        on.wish(n, fires(on.me(n).hero, at));
        yield;
      }
      on.wish(n);
    }
    /** Lets one go, and nothing else may happen to the target until it lands. Only the owner has something that flies. */
    function* sends(n: number, weapon: string, { at, done }: Target) {
      const before = blowsOf(on.me(n));
      const flies = () => inTheAir(on.town).length > 0;
      for (let k = 0; k < 60 && !flies(); k++) {
        on.wish(n, blowsOf(on.me(n)) === before && k < 6 ? fires(on.me(n).hero, at) : {});
        yield;
      }
      on.wish(n);
      on.sure(`the ${weapon} is on its way`, flies());
      while (flies()) {
        on.sure(`nothing but the ${weapon} gets its target`, !done());
        yield;
      }
      on.sure(`the ${weapon} does something where it lands`, done());
    }
    /** Goes through a list, and stops for a moment wherever time has to pass. */
    function* uses(n: number, list: readonly Turn[]) {
      for (const [weapon, from, target] of list) {
        on.put(n, from.x, from.y);
        arm(on.me(n), weapon as Parameters<typeof arm>[1]);
        // Nobody shoots sooner by changing.
        for (let k = 0; k < 13; k++) yield;
        yield* (FLIES.has(weapon) ? sends : holds)(n, weapon, target());
      }
    }
    const both = lists.map((list, n) => uses(n, list));
    while (both.map((one) => one.next().done).some((done) => !done)) on.run(1 / 60);
  },
};
