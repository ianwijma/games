/**
 * The guest breaks a window and throws a bottle into the shop. The fire creeps over the floor, the fire brigade goes in with hoses
 * and puts all of it out. The owner has a fire engine too, and puts out a bottle that broke on the street. Another one burns there while the
 * guest stands in the shop, between the flames and the hoses.
 */
import type { Scene } from "../kit";
import { between, fires, QUIET, shopWithGlass } from "./street";

export const FIRE: Scene = {
  name: "law/fire",
  players: 2,
  world: QUIET,
  from(city, door) {
    const { shop, mid } = shopWithGlass(city, door);
    return door.outside(shop, 6, mid);
  },
  play(on, door) {
    const { arm, burning, burnsLonger, firefightersIn, goneIn, outside, withoutBuses } = door;
    const { goesIn, onMapOf } = door;
    const { shop, mid } = shopWithGlass(on.city, door);
    withoutBuses(on.town);
    const lit = () => burning(on.town).floors.length;
    // Along the street, with its nose to where the bottle comes down.
    const own = outside(shop, 8, mid + 17);
    const engine = on.car("fire-engine", own.x, own.y, Math.atan2(-shop.uy, -shop.ux));
    const seat = outside(shop, 8 + engine.wide / 2 + 0.6, mid + 17);
    const beside = outside(shop, 6, mid + 2);
    on.put(0, beside.x, beside.y);
    on.put(1, on.spot.x, on.spot.y);
    arm(on.me(0), "smg");
    arm(on.me(1), "molotov");
    on.run(0.2);
    const pane = () => [...goneIn(on.town)].some((k) => k.startsWith(`glass:${shop.key}`));
    on.sure("a whole window", !pane());
    on.wish(0, fires(on.me(0).hero, outside(shop, 0, mid)));
    on.until("a broken window", 1, pane);
    on.wish(0);
    on.wish(1, fires(on.me(1).hero, outside(shop, -1.5, mid)));
    on.put(0, seat.x, seat.y);
    on.run(0.1);
    on.wish(1);
    on.does(0, `Steal ${engine.vehicle.label}`);
    on.sure("nothing burns yet", lit() === 0);
    on.until("the bottle lights the shop", 4, () => lit() > 0);
    // Nearly all of the time before somebody calls goes by at once.
    const [blaze] = burning(on.town).blazes;
    on.sure("somebody calls after 75 seconds", blaze?.calls === 75);
    burnsLonger(on.town, 74.9);

    const street = outside(shop, 8, mid + 8);
    on.wish(1, fires(on.me(1).hero, street));
    on.run(0.1);
    on.wish(1);
    const { pools } = burning(on.town);
    const onStreet = () => pools.some((p) => between(p, street) < 1);
    on.until("a fire on the street", 2, onStreet);
    on.wish(0, { special: true });
    on.until("the owner puts that out", 3, () => !onStreet());
    // Or it throws the firefighters over.
    on.wish(0);
    const inside = () => firefightersIn(on.town).filter((w) => w.indoors);
    on.until("the fire brigade goes in", 9, () => inside().length > 0);

    // One more on the street, and then the guest stands in the shop. So each of them gets another list of the same fires, with a hose in the
    // same message: the owner that bottle, and smoke. The guest the floor around them, and nothing of the street.
    const last = outside(shop, 7, mid - 7);
    on.wish(1, fires(on.me(1).hero, last));
    on.run(0.1);
    on.wish(1);
    on.until("another fire on the street", 2, () => pools.some((p) => between(p, last) < 1));
    on.put(1, ...onMapOf(shop, shop.wide / 2, shop.deep - 1.5));
    goesIn(on.me(1), shop);
    const seenBy = (n: number) => {
      const { town } = on.me(n);
      const shown = burning(town).pools;
      return {
        floors: shown.filter((p) => !p.behind && p.shop !== 0).length,
        street: shown.some((p) => !p.behind && between(p, last) < 1),
        smoke: shown.some((p) => p.behind),
        hoses: town.systems.fire.hosesFor(on.me(n)).length,
      };
    };
    // The first message after they went in is still about the street.
    on.until("the guest sees the floor burn around a hose, and nothing of the street", 1, () => {
      const { floors, hoses, street, smoke } = seenBy(1);
      return floors > 0 && hoses > 0 && !street && !smoke;
    });
    const owner = seenBy(0);
    on.sure("the owner sees the bottle, and smoke", owner.street && owner.smoke);
    on.sure("but no floor", owner.floors === 0 && owner.hoses > 0);
    on.until("they put all of it out", 7, () => lit() === 0);
  },
};
