/**
 * Four stars: a helicopter finds the guest with its light and follows them, and the FBI comes. The owner shoots at it, and a rocket
 * brings it down.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

export const HELICOPTER: Scene = {
  name: "law/helicopter",
  players: 2,
  world: QUIET,
  play(on, { accuse, arm, flyingOver, policed }) {
    policed(on.room);
    arm(on.me(0), "rifle");
    accuse(on.town, on.guest(1), 4);
    on.until("it has them in its light", 10, () => flyingOver(on.town)?.sees === true);
    // It comes along when they walk.
    on.wish(1, { toward: 0, push: 0.6 });
    on.run(1);
    const shoots = (seconds: number) => {
      on.run(seconds, () => {
        const it = flyingOver(on.me(0).town);
        on.wish(0, it && !it.falls ? fires(on.me(0).hero, it) : {});
      });
    };
    shoots(1);
    on.sure("it is hit", (flyingOver(on.town)?.whole ?? 1) < 1);
    arm(on.me(0), "rocket");
    on.wish(0);
    on.run(0.3);
    for (let k = 0; k < 4 && flyingOver(on.town)?.falls === false; k++) shoots(0.6);
    on.wish(0);
    on.sure("it comes down", flyingOver(on.town)?.falls ?? true);
    on.until("it is gone", 3, () => flyingOver(on.town) === null);
    on.sure("whoever did that is wanted too", on.guest(0).law.heat >= 2);
    on.run(0.5);
  },
};
