/**
 * Every weapon that somebody can carry. The guest hits and shoots at people and a car, and at the same time the owner throws and
 * fires what flies or burns the other way. At the end the guest shoots the owner.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

/** In every round one of the first and one of the second. The bear lies there for a while, so it is not one of the last. */
const ROUNDS = [
  ["bat", "fists"],
  ["pistol", "molotov"],
  ["smg", "flamer"],
  ["shotgun", "fireworks"],
  ["revolver", "teddy"],
  ["rifle", "launcher"],
  ["sniper", "grenade"],
  ["minigun", "rocket"],
] as const;

export const WEAPONS: Scene = {
  name: "law/weapons",
  players: 2,
  world: QUIET,
  play(on, { arm, blowsOf, burning, bystander, inTheAir, withoutBuses }) {
    const { x, y } = on.spot;
    withoutBuses(on.town);
    on.put(0, x - 4, y);
    on.put(1, x + 4, y);
    const [east, west] = [on.car("mulligan", x + 16, y, 1.2), on.car("mulligan", x - 18, y, 1.2)];
    const seen = new Set<string>();
    let pools = 0;
    const looks = () => {
      for (const s of inTheAir(on.town)) seen.add(s.what);
      pools = Math.max(pools, burning(on.town).pools.length);
    };
    ROUNDS.forEach(([one, other], k) => {
      arm(on.me(1), one);
      arm(on.me(0), other);
      // Somebody new to hit in every other round. In between they shoot at the car.
      const people = k % 2 === 0;
      const there = people ? { x: x + (one === "bat" ? 5.4 : 11), y } : east;
      if (people) bystander(on.town, there.x, there.y);
      // A fist and a flame do not reach far.
      const far = other === "fists" ? 1.7 : other === "flamer" ? 6 : null;
      on.put(0, far === null ? x - 4 : west.x + far, y);
      const aim = far === null ? { x: west.x + 1.5, y: west.y } : west;
      if (k % 3 === 1) bystander(on.town, aim.x + 2, aim.y + 1);
      on.run(0.3);
      const before = [0, 1].map((n) => blowsOf(on.me(n)));
      on.wish(1, fires(on.me(1).hero, there));
      on.wish(0, fires(on.me(0).hero, aim));
      // The barrels of the last one have to turn first.
      on.run(one === "minigun" ? 1 : 0.4, looks);
      on.wish(1);
      on.wish(0);
      on.run(0.4, looks);
      for (const n of [0, 1]) {
        on.sure(`player ${n} used the ${n ? one : other}`, blowsOf(on.me(n)) !== before[n]);
      }
    });
    on.sure(`all kinds of them in the air, not only ${[...seen].join(", ")}`, seen.size === 6);
    on.sure("fire on the street", pools > 0);
    on.sure("both cars hit", east.damage > 0 && west.damage > 0);

    const { health } = on.me(0).vitals;
    arm(on.me(1), "shotgun");
    on.run(0.3);
    on.wish(1, fires(on.me(1).hero, on.me(0).hero));
    on.run(0.3);
    on.wish(1);
    on.until("a friend is hit", 1, () => on.me(0).vitals.health < health);
  },
};
