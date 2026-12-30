/**
 * Both kinds of cell. The guest hits somebody before the eyes of a patrol, is caught, rides along in the back and wakes up at the
 * police station. The owner goes down with five stars, wakes up in the prison and walks out of its gate.
 */
import type { Scene } from "../kit";
import { QUIET } from "./street";

export const CELLS: Scene = {
  name: "law/cells",
  players: 2,
  world: QUIET,
  play(on, { accuse, bystander, policed, speedOf, squad }) {
    const { x, y } = on.spot;
    policed(on.room);
    accuse(on.town, on.guest(0), 5);
    on.run(0.2);
    on.me(0).hurt(500);
    on.run(0.2);
    on.me(0).giveUp();
    on.run(0.2);

    const unit = squad(on.town, "patrol", ["officer", "officer"], [x - 14, y, 0]);
    bystander(on.town, x + 4.2, y);
    on.put(1, x + 3, y);
    on.run(0.3);
    on.wish(1, { fire: true, aim: 0 });
    on.until("one star", 2, () => on.me(1).heat === 1);
    on.wish(1);
    on.until("in the back of their car", 9, () => on.me(1).law.cuffs);
    on.until("on the way", 5, () => unit.car !== null && speedOf(unit.car) > 3);
    // They do not want to wait for the whole ride.
    on.me(1).giveUp();

    on.sure("the owner in the prison", on.me(0).gown === "suit");
    on.me(0).discharge();
    on.wish(0, { toward: 0, push: 1 });
    on.until("in a cell", 7, () => on.me(1).gown === "suit");
    on.wish(0);
    on.sure("no star left", on.me(1).heat === 0 && on.me(0).heat === 0);
    on.run(0.3);
  },
};
