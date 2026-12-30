/**
 * Three stars in a car: two patrol cars drive after the guest, ram and shoot out of the window. The owner rides along and shoots
 * back. The police put spikes on the road, and the guest drives over them. They close the bridge behind that.
 */
import type { Scene } from "../kit";
import { fires, QUIET, towards } from "./street";

export const CHASE: Scene = {
  name: "law/chase",
  players: 2,
  world: QUIET,
  play(on, door) {
    const { accuse, arm, beforeBridge, fileOn, policed, roadAhead, spikesIn, speedOf, squad } =
      door;
    policed(on.room);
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
    arm(on.me(0), "smg");
    on.run(0.4);
    on.does(1, `Steal ${car.vehicle.label}`);
    on.run(0.4);
    on.does(0, `Ride along in ${car.vehicle.label}`);
    const [first] = [-15, -26].map((d) => {
      return squad(on.town, "patrol", ["officer", "officer"], [...spot(d, 3), road.dir]);
    });
    accuse(on.town, on.guest(1), 3);
    const file = fileOn(on.town, on.guest(1));
    // Not only after eight seconds, or there is no time left to get there.
    file.strip = on.town.now + 1;
    let [rams, aim, closed, t] = [0, 0, 0, 0];
    on.run(10, () => {
      t += 1 / 60;
      const far = roadAhead(on.town, car, 14 + speedOf(car));
      // On their own half of the road: that is where the spikes are.
      const goal = far
        ? { x: far.x - (far.dy * far.half) / 2, y: far.y + (far.dx * far.half) / 2 }
        : { x: car.x + c * 9, y: car.y + s * 9 };
      // They slow down for a moment, so the first car gets close enough.
      const brake = t > 4 && t < 4.6 ? 1 : 0;
      on.wish(1, { toward: towards(car, goal), push: brake ? 0 : 0.8, brake });
      // Only after a while, or nobody is left to chase them.
      if (t > 6 && first?.car) on.wish(0, fires(car, first.car));
      if (file.ram > on.town.now) rams++;
      aim = Math.max(aim, file.guns.size);
      closed = Math.max(closed, spikesIn(on.town).closed.length);
    });
    on.sure("they rammed them", rams > 0);
    on.sure("they aimed at them", aim > 0);
    on.sure("a bridge is closed", closed > 0);
    on.sure("they drove over the spikes", car.flat === true);
  },
};
