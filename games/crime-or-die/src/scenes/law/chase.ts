/**
 * Three stars in a car: two patrol cars drive after the guest, ram and shoot out of the window. The owner rides along and shoots
 * back. Further on they close a bridge and put spikes on the road.
 */
import type { Scene } from "../kit";
import { fires, QUIET, towards } from "./street";

export const CHASE: Scene = {
  name: "law/chase",
  players: 2,
  world: QUIET,
  play(on, door) {
    const { accuse, arm, fileOn, policed, roadAhead, spikesIn, speedOf, squad, withoutBuses } =
      door;
    const { x, y } = on.spot;
    policed(on.room);
    withoutBuses(on.town);
    const car = on.car("merrow", x + 6, y);
    on.put(1, x + 6, y + car.wide / 2 + 0.6);
    on.put(0, x + 5, y + car.wide / 2 + 0.6);
    arm(on.me(0), "smg");
    on.run(0.4);
    on.does(1, `Steal ${car.vehicle.label}`);
    on.run(0.4);
    on.does(0, `Ride along in ${car.vehicle.label}`);
    const units = [-9, -20].map((d) => {
      return squad(on.town, "patrol", ["officer", "officer"], [x + d, y, 0]);
    });
    accuse(on.town, on.guest(1), 3);
    const file = fileOn(on.town, on.guest(1));
    let [rams, aim, t] = [0, 0, 0];
    on.run(11, () => {
      t += 1 / 60;
      const goal = roadAhead(on.town, car, 14 + speedOf(car)) ?? { x: car.x + 9, y: car.y };
      // They slow down for a moment, so the first car gets close enough.
      const brake = t > 4 && t < 4.6 ? 1 : 0;
      on.wish(1, { toward: towards(car, goal), push: brake ? 0 : 0.8, brake });
      const [unit] = units;
      // Only after a while, or nobody is left to chase them.
      if (t > 6 && unit?.car) on.wish(0, fires(car, unit.car));
      if (file.ram > on.town.now) rams++;
      aim = Math.max(aim, file.guns.size);
    });
    on.sure("they rammed them", rams > 0);
    on.sure("they aimed at them", aim > 0);
    on.sure("spikes on the road", spikesIn(on.town).strips.length > 0);
  },
};
