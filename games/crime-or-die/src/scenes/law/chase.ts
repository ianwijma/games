/**
 * Three stars in a car: two patrol cars drive after the guest and ram them. The owner rides along and shoots back. The police close a
 * bridge and put spikes on the road before it. The guest drives over those and stops, and there a shot hits them.
 */
import type { Scene } from "../kit";
import { fires, QUIET, towards } from "./street";

export const CHASE: Scene = {
  name: "law/chase",
  players: 2,
  world: QUIET,
  play(on, door) {
    const { accuse, arm, beforeBridge, blowsOf, fileOn, roadAhead, spikesIn, speedOf, squad } =
      door;
    door.policed(on.room);
    door.withoutBuses(on.town);
    const road = beforeBridge(on.town, 260);
    const [c, s] = [Math.cos(road.dir), Math.sin(road.dir)];
    /** So many metres further on, and to the right. */
    const spot = (far: number, off = 0): [number, number] => [
      road.x + c * far - s * off,
      road.y + s * far + c * off,
    ];
    const car = on.car("merrow", ...spot(0, 3), road.dir);
    on.put(1, ...spot(0, 3 + car.wide / 2 + 0.6));
    on.put(0, ...spot(-1, 3 + car.wide / 2 + 0.6));
    for (const n of [0, 1]) arm(on.me(n), "smg");
    on.run(0.4);
    on.does(1, `Steal ${car.vehicle.label}`);
    const [first] = [-15, -26].map((d) => {
      return squad(on.town, "patrol", ["officer", "officer"], [...spot(d, 3), road.dir]);
    });
    // With a friend around, whoever drives cannot shoot.
    on.wish(1, { fire: true });
    on.run(0.4);
    on.sure("the driver does not shoot", blowsOf(on.me(1)) === 0);
    on.does(0, `Ride along in ${car.vehicle.label}`);
    accuse(on.town, on.guest(1), 3);
    const file = fileOn(on.town, on.guest(1));
    // Seven of the eight seconds before that go by at once, or there is no time left to get there.
    on.sure("spikes after 8 seconds", Math.abs(file.strip - on.town.now - 8) < 0.1);
    file.strip -= 7;
    let [rams, closed, t] = [0, 0, 0];
    const drives = () => {
      t += 1 / 60;
      const far = roadAhead(on.town, car, 14 + speedOf(car));
      // On their own half of the road: that is where the spikes are.
      const goal = far
        ? { x: far.x - (far.dy * far.half) / 2, y: far.y + (far.dx * far.half) / 2 }
        : { x: car.x + c * 9, y: car.y + s * 9 };
      // They slow down for a moment, so the first car gets close enough.
      const brake = t > 3 && t < 3.6 ? 1 : 0;
      on.wish(1, { toward: towards(car, goal), push: brake ? 0 : 1, brake });
      // Not for long, or nobody is left to chase them.
      on.wish(0, t > 5 && t < 5.6 && first?.car ? fires(car, first.car) : {});
      if (file.ram > on.town.now) rams++;
      closed = Math.max(closed, spikesIn(on.town).closed.length);
    };
    for (let k = 0; k < 100 && !car.flat; k++) on.run(0.1, drives);
    on.sure("they drove over the spikes", car.flat === true);
    on.sure("they rammed them", rams > 0);
    on.sure("the owner shot back", blowsOf(on.me(0)) > 0);
    on.sure("a bridge is closed", closed > 0);

    on.wish(1, { brake: 1 });
    on.until("they stop", 3, () => speedOf(car) < 1);
    on.wish(1, { hand: true });
    const { health } = on.me(1).vitals;
    const dents = car.damage;
    on.until("a shot hits them in their car", 5, () => on.me(1).vitals.health < health);
    on.sure("and the car too", car.damage > dents);
  },
};
