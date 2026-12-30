/**
 * Both kinds of cell. The guest hits somebody before the eyes of a patrol, is caught, rides along in the back to the police station
 * and wakes up there. The owner goes down with five stars, wakes up in the prison and walks out of its gate.
 */
import type { Scene } from "../kit";
import { QUIET } from "./street";

export const CELLS: Scene = {
  name: "law/cells",
  players: 2,
  world: QUIET,
  // Just too far away to be there already, so the ride is short.
  from: (city, { nearStation }) => nearStation(city, 40),
  play(on, { accuse, bystander, farFromStation, policed, squad }) {
    const { x, y } = on.spot;
    policed(on.room);
    const unit = squad(on.town, "patrol", ["officer", "officer"], [x - 6, y, 0]);
    bystander(on.town, x + 4.2, y);
    on.put(1, x + 3, y);
    on.sure("nobody gives up on their feet", !on.me(0).giveUp());
    on.sure("nobody walks out of a cell they are not in", !on.me(0).discharge());
    accuse(on.town, on.guest(0), 5);
    on.run(0.1);
    on.me(0).hurt(500);
    on.run(0.2);
    on.me(0).giveUp();
    on.wish(1, { fire: true, aim: 0 });
    on.until("one star", 2, () => on.me(1).heat === 1);
    on.wish(1);
    on.until("in the back of their car", 9, () => on.me(1).law.cuffs);
    on.sure("they still have to drive there", farFromStation(on.town, unit.spot) > 28);
    on.until("the owner in the prison", 7, () => on.me(0).gown === "suit");
    on.me(0).discharge();
    on.wish(0, { toward: 0, push: 1 });
    on.until("at the station", 9, () => on.me(1).arrested);
    on.sure("they drove there", farFromStation(on.town, unit.spot) < 26);
    on.wish(0);
    on.until("in a cell", 7, () => on.me(1).gown === "suit");
    on.sure("no star left", on.me(1).heat === 0 && on.me(0).heat === 0);
  },
};
