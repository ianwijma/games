/**
 * Five stars: a riot truck and a van of the FBI come, and a helicopter finds the guest with its light and follows them. The owner
 * shoots at it, and a rocket brings it down.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

export const HELICOPTER: Scene = {
  name: "law/helicopter",
  players: 2,
  world: QUIET,
  play(on, { accuse, arm, flyingOver, policed, squadsIn }) {
    policed(on.room);
    arm(on.me(0), "rifle");
    accuse(on.town, on.guest(1), 5);
    on.until("it has them in its light", 10, () => flyingOver(on.town)?.sees === true);
    // It comes along when they walk.
    on.wish(1, { toward: 0, push: 0.6 });
    const shoots = (seconds: number) => {
      on.run(seconds, () => {
        const it = flyingOver(on.me(0).town);
        on.wish(0, it && !it.falls ? fires(on.me(0).hero, it) : {});
      });
    };
    const whole = () => flyingOver(on.town)?.whole ?? 1;
    for (let k = 0; k < 30 && whole() > 0.5; k++) shoots(0.1);
    on.sure("it is hit", whole() <= 0.5);
    arm(on.me(0), "rocket");
    on.wish(0);
    on.run(0.3);
    for (let k = 0; k < 20 && flyingOver(on.town)?.falls === false; k++) shoots(0.1);
    on.wish(0);
    on.sure("it comes down", flyingOver(on.town)?.falls ?? true);
    on.until("it is gone", 3, () => flyingOver(on.town) === null);
    on.sure("whoever did that is wanted too", on.guest(0).law.heat >= 2);
    const came = squadsIn(on.town).map((u) => u.name);
    on.sure("a riot truck and a van", came.includes("patrol-riot") && came.includes("patrol-van"));
    on.run(0.5);
  },
};
