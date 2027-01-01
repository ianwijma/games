/**
 * Health, hospital and lives. A car runs a guest down, and a friend helps them up. They go down again, and this time they give up:
 * there is a bill for that life, their cash lies in a bag, and they wake up in a bed.
 */
import type { Scene } from "../kit";
import { QUIET } from "./ways";

export const HOSPITAL: Scene = {
  name: "indoors/hospital",
  players: 2,
  world: QUIET,
  play(on, { bagsIn, HELP_TIME, HOSPITAL: away }) {
    const { x, y } = on.spot;
    const own = on.car("merrow", x - 6, y);
    on.put(0, x - 6, y + own.wide / 2 + 0.6);
    on.put(1, x + 2, y);
    on.run(0.4);
    on.does(0, `Steal ${own.vehicle.label}`);
    on.run(0.2);
    on.wish(0, { gas: 1 });
    on.until("a guest who is run down", 4, () => on.me(1).vitals.health < 100);
    on.wish(0, { hand: true });
    on.run(0.2);
    // What was left of them.
    on.me(1).hurt(200, "car");
    on.until("a guest who lies still", 3, () => on.guest(1).pose?.state === "down");
    on.me(0).use();
    on.run(0.2);
    on.put(0, on.me(1).hero.x + 1, on.me(1).hero.y);
    on.wish(0, { help: true });
    on.until("a friend who helped them up", HELP_TIME + 1, () => on.guest(1).helped > 0);
    on.wish(0);
    on.run(0.3);
    on.sure("on their feet, and not that well", on.me(1).vitals.condition === "up");
    const { money } = on.guest(1);
    on.me(1).hurt(200, "fall");
    on.run(0.2);
    on.sure("they give up", on.me(1).giveUp());
    on.run(0.4);
    on.sure("a bill for that life", on.me(1).bill !== null && on.guest(1).stats.lives === 1);
    on.sure(
      "a bag with their cash",
      bagsIn(on.town).some((b) => b.much === money),
    );
    on.until("awake in the hospital", away, () => on.me(1).vitals.condition === "up");
    on.sure("in a bed", on.me(1).inside?.unit.mall?.civic?.site.what === "hospital");
    on.run(0.2);
  },
};
