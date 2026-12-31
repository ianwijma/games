/**
 * Before a shop: the guest shoots a window. The owner fires a rocket at a car: that is a wreck, explodes and takes the rest of the
 * glass with it. Then the guest drives another car through the front.
 */
import type { Scene } from "../kit";
import { fires, QUIET, shopWithGlass } from "./street";

export const GLASS: Scene = {
  name: "law/glass",
  players: 2,
  world: QUIET,
  from(city, door) {
    const { shop, mid } = shopWithGlass(city, door);
    return door.outside(shop, 9, mid);
  },
  play(on, door) {
    const { arm, goneIn, outside, speedOf, withoutBuses } = door;
    const { shop, mid } = shopWithGlass(on.city, door);
    withoutBuses(on.town);
    /** How many pieces of this shop, by what they are. */
    const gone = (what: string) => {
      return [...goneIn(on.town)].filter((k) => k.startsWith(`${what}:${shop.key}`)).length;
    };
    const puts = (n: number, out: number, a: number) => {
      const { x, y } = outside(shop, out, mid + a);
      on.put(n, x, y);
    };
    puts(1, 9, 1.5);
    puts(0, 9, 14);
    const at = outside(shop, 2.5, mid + 4);
    const wreck = on.car("mulligan", at.x, at.y, at.dir + Math.PI / 2);
    arm(on.me(1), "smg");
    arm(on.me(0), "rocket");
    on.run(0.5);
    on.wish(1, fires(on.me(1).hero, outside(shop, 0, mid)));
    on.until("a broken window", 1, () => gone("glass") > 0);
    on.wish(1);
    const before = gone("glass");

    // Out of its reach.
    puts(1, 9, -9);
    on.wish(0, fires(on.me(0).hero, wreck));
    on.run(0.3);
    on.wish(0);
    on.until("a wreck", 2, () => wreck.damage >= 100);
    on.until("it explodes", 3, () => wreck.fuse < 0);
    on.run(0.3);
    on.sure("that takes more glass along", gone("glass") > before);

    const road = outside(shop, 9, mid);
    const own = on.car("merrow", road.x, road.y, road.dir);
    puts(1, 9, own.wide / 2 + 0.6);
    on.run(0.3);
    on.does(1, `Steal ${own.vehicle.label}`);
    on.wish(1, { gas: 1 });
    on.until("into the front", 4, () => own.damage > 0);
    on.run(0.4);
    on.wish(1, { hand: true });
    on.until("it stands still", 3, () => speedOf(own) < 1);
    on.wish(1);
    on.sure("a hole in the front", gone("front") > 0);
    on.run(0.5);
  },
};
