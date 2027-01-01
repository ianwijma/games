/** Somebody sends off a rocket, a grenade or a burning bottle. What it does where it comes down is for the town to say. */
import { reachOf } from "../../play/flying";
import { carOf } from "../../play/guest";
import type { Handlers } from "../../room/handler";

export const SHELLS = {
  launch(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, arm, x, y, h, dir, far] = r;
    const reach = reachOf(arm);
    // Only what they have, from where they are, and no further than it goes.
    if (!v.hasArm(arm)) return;
    // Out of a shop it begins at the window.
    const out = host.isOut(v, x, y);
    const begun = Math.hypot(x - hero.x, y - hero.y);
    if (begun > (out ? reach : host.armOf(v))) return;
    const from = { x, y, h, dir };
    const car = carOf(hero);
    const goes = Math.min(far, reach - (out ? begun : 0) + (car ? car.long / 2 : 0));
    town.systems.shells.shoots(v, arm, from, goes, out);
    const what = { arm, far: goes, shop: out ? 0 : v.shop, car: car?.id ?? 0 };
    town.events.push({ k: "shell", by: v.id, ...what, ...from });
  },
} satisfies Partial<Handlers>;
