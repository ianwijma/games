/**
 * A shop burns. The guest throws bottles into it, the fire creeps over the floor, and the fire brigade goes in with hoses. The owner
 * has a fire engine too, and puts out a bottle that broke on the street.
 */
import type { Scene } from "../kit";
import { fires, QUIET, shopWithGlass } from "./street";

export const FIRE: Scene = {
  name: "law/fire",
  players: 2,
  world: QUIET,
  from(city, door) {
    const { shop, mid } = shopWithGlass(city, door);
    return door.outside(shop, 6, mid);
  },
  play(on, door) {
    const { arm, burning, firefightersIn, outside, setsAlight, withoutBuses } = door;
    const { shop, mid } = shopWithGlass(on.city, door);
    withoutBuses(on.town);
    const back = outside(shop, -shop.deep * 0.6, mid);
    setsAlight(on.town, shop, back.x, back.y);
    const lit = () => burning(on.town).floors.length;
    on.sure("a flame in the shop", lit() === 1);
    // Along the street, with its nose to where the bottle comes down.
    const own = outside(shop, 8, mid + 17);
    const engine = on.car("fire-engine", own.x, own.y, Math.atan2(-shop.uy, -shop.ux));
    const seat = outside(shop, 8 + engine.wide / 2 + 0.6, mid + 17);
    on.put(0, seat.x, seat.y);
    on.put(1, on.spot.x, on.spot.y);
    arm(on.me(1), "smg");
    on.run(0.5);
    on.does(0, `Steal ${engine.vehicle.label}`);
    // Without a hole in the front no bottle gets in there.
    on.wish(1, fires(on.me(1).hero, outside(shop, 0, mid)));
    on.run(0.4);
    on.wish(1);
    arm(on.me(1), "molotov");
    on.run(0.3);
    for (const at of [outside(shop, -3, mid), outside(shop, 8, mid + 8)]) {
      on.wish(1, fires(on.me(1).hero, at));
      on.run(0.1);
      on.wish(1);
      on.run(0.9);
    }
    const { pools } = burning(on.town);
    const street = pools.at(-1);
    on.wish(0, { special: true });
    on.until(
      "the bottle on the street is out",
      3,
      () => street !== undefined && !pools.includes(street),
    );
    // Or it throws the firefighters over.
    on.wish(0);
    const inside = () => firefightersIn(on.town).filter((w) => w.indoors);
    on.until("the fire brigade goes in", 9, () => inside().length > 0);
    const most = lit();
    on.until("they put some of it out", 5, () => lit() < most);
    on.run(0.3);
  },
};
