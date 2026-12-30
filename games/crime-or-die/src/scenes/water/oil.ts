/**
 * Oil: a guest shoots holes in a container ship, it leaks, the oil burns and the fire runs along the trail to the ship. That explodes,
 * breaks in two and leaves containers behind, and the guest pulls one open. The owner of the room swims in the fire for a moment.
 */
import type { Loose } from "../door";
import type { Scene } from "../kit";
import { boatAt, CALM, far, jumps, least, shipBeside, swims, takes } from "./hands";

export const OIL: Scene = {
  name: "water/oil",
  players: 2,
  world: CALM,
  play(on, door) {
    const { ROCKET, SHIP: HULL, waterOf } = door;
    const { oil } = waterOf(on.town);
    // As in a real game. A test room has none, and then nobody is wanted for anything.
    on.room.live.police = "normal";
    const ship = shipBeside(on, door, 70);
    const car = ship.car as Loose;
    const guest = on.guest(1);
    const out = (a: number, b: number) => {
      const [x, y] = ship.toMap(a, b);
      return { x, y };
    };
    takes(on, 1, boatAt(on, "splashback", out(-20, 74), car.dir));
    // Seven rockets of the guest: with that many holes it leaks.
    for (let k = 0; k < 7; k++) {
      on.town.burst({ ...out(25, HULL.wide / 2 + 3), h: 0 }, ROCKET, guest, null);
    }
    on.until("a trail of oil", 4, () => oil.all.length >= 3);
    const shows = (n: number) => waterOf(on.me(n).town).oil.all.length > 0;
    on.until("oil on both pages", 1, () => shows(0) && shows(1));
    const [first] = oil.all;
    if (!first) throw new Error("There is no oil");
    // An empty boat and the owner of the room are in it when it catches fire at its far end.
    const burns = boatAt(on, "bobber", first, 0);
    swims(on, 0, { x: first.x + 1, y: first.y });
    on.town.burst({ x: first.x, y: first.y, h: 0 }, { ...ROCKET, wrecks: 1 }, guest, null);
    on.until("the fire is at the ship", 4, () => Number.isFinite(car.fuse));
    on.sure("the fire ran along the trail", oil.all.filter((p) => p.lit >= 0).length > 1);
    on.sure("so does the boat", burns.damage > 0);
    on.sure("the owner is hurt", on.me(0).vitals.health < 100);
    swims(on, 0, out(-20, 78));
    // Nobody has to wait for the half minute that they have to jump off.
    car.fuse = 0.8;
    on.until("it breaks in two", 6, () => ship.car.damage >= 100 && floats().length > 0);
    on.sure("the guest is wanted for it", on.town.police.fileOf(guest).heat >= 4);
    on.sure("and paid for what broke", guest.money > 0);

    // The guest sails to the closest container.
    const box = least(floats(), (c) => far(c, guest.hero));
    const off = box.wide / 2 + 2.4;
    const beside = { x: box.x - Math.sin(box.dir) * off, y: box.y + Math.cos(box.dir) * off };
    jumps(on, 1, beside, box.dir);
    on.run(0.2);
    on.does(1, "Pull the container open");
    on.run(0.4);
    on.sure("it is gone", !on.town.loose.includes(box));

    function floats(): Loose[] {
      return on.town.loose.filter((c) => c.vehicle.name.startsWith("steelbox"));
    }
  },
};
