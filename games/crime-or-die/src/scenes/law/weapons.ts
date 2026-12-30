/**
 * Every weapon that somebody can carry. The guest hits and shoots at people and a car, and at the same time the owner throws and
 * fires what flies or burns the other way. At the end the guest shoots the owner.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

/** In every round one of the first and one of the second. */
const ROUNDS = [
  ["bat", "molotov"],
  ["pistol", "grenade"],
  ["smg", "fireworks"],
  ["shotgun", "launcher"],
  ["revolver", "rocket"],
  ["rifle", "flamer"],
  ["sniper", "teddy"],
  ["minigun", "fists"],
] as const;

export const WEAPONS: Scene = {
  name: "law/weapons",
  players: 2,
  world: QUIET,
  play(on, { arm, burning, bystander, inTheAir }) {
    const { x, y } = on.spot;
    on.put(0, x - 4, y);
    on.put(1, x + 4, y);
    const cars = [on.car("mulligan", x + 16, y, 1.2), on.car("mulligan", x - 17, y, 1.2)];
    const seen = new Set<string>();
    let pools = 0;
    ROUNDS.forEach(([one, other], k) => {
      arm(on.me(1), one);
      arm(on.me(0), other);
      // Somebody new to hit in every other round. In between they shoot at the car.
      const east = k % 2 === 0 ? { x: x + (one === "bat" ? 5.4 : 11), y } : (cars[0] ?? on.spot);
      const west = { x: x - 4 - (other === "flamer" ? 5 : 12), y: y + (k % 3) - 1 };
      if (k % 2 === 0) bystander(on.town, east.x, east.y);
      if (k % 3 === 0) bystander(on.town, west.x, west.y);
      on.run(0.3);
      const before = [0, 1].map((n) => on.me(n).fight.blows);
      on.wish(1, fires(on.me(1).hero, east));
      on.wish(0, fires(on.me(0).hero, west));
      // The barrels of the last one have to turn first.
      on.run(one === "minigun" ? 1 : 0.4);
      on.wish(1);
      on.wish(0);
      on.run(0.4, () => {
        for (const s of inTheAir(on.town)) seen.add(s.what);
        pools = Math.max(pools, burning(on.town).pools.length);
      });
      for (const n of [0, 1]) {
        on.sure(`player ${n} used the ${n ? one : other}`, on.me(n).fight.blows !== before[n]);
      }
    });
    on.sure(`all kinds of them in the air, not only ${[...seen].join(", ")}`, seen.size === 6);
    on.sure("fire on the street", pools > 0);
    on.sure("both cars hit", cars.every((c) => c.damage > 0));

    const { health } = on.me(0).vitals;
    arm(on.me(1), "shotgun");
    on.run(0.3);
    on.wish(1, fires(on.me(1).hero, on.me(0).hero));
    on.run(0.3);
    on.wish(1);
    on.until("a friend is hit", 1, () => on.me(0).vitals.health < health);
  },
};
