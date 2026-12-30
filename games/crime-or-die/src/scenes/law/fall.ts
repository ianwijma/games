/**
 * Bodies that fall. The guest punches somebody over, and drives into a few others: one is hit, and the rest jump aside. A bear with
 * something in it throws the owner over. Who is not hurt gets up again. Somebody saw the punch and calls the police.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

export const FALL: Scene = {
  name: "law/fall",
  players: 2,
  world: QUIET,
  play(on, { arm, bystander, dollsOn, policed, speedOf, squadsIn }) {
    const { x, y } = on.spot;
    const lies = (w: { state: string }) => w.state === "fly" || w.state === "lie";
    policed(on.room);
    const punched = bystander(on.town, x - 5, y);
    const saw = bystander(on.town, x - 14, y + 3);
    on.put(1, x - 6.2, y);
    on.put(0, x + 20, y + 2);
    on.run(0.3);
    on.wish(1, { fire: true, aim: 0 });
    on.until("somebody goes over", 4, () => lies(punched));
    on.wish(1);
    on.until("somebody calls the police", 2, () => saw.state === "call");
    on.sure(
      "a body on both pages",
      [0, 1].every((n) => dollsOn(on.me(n)).all.size > 0),
    );

    const hit = [12, 14, 17].map((d) => bystander(on.town, x + d, y));
    const car = on.car("merrow", x, y);
    on.put(1, x, y + car.wide / 2 + 0.6);
    on.run(0.3);
    on.does(1, `Steal ${car.vehicle.label}`);
    on.wish(1, { gas: 1 });
    on.until("one is run down, and the others jump aside", 4, () => hit.some(lies));
    on.wish(1, { brake: 1 });
    on.until("it stands still", 3, () => speedOf(car) < 1);
    on.wish(1);

    arm(on.me(0), "teddy");
    on.run(0.3);
    on.wish(0, fires(on.me(0).hero, { x: x + 13, y }));
    on.run(0.1);
    on.wish(0);
    on.until("the owner is thrown over", 5, () => on.me(0).hero.down > 0);
    on.run(1);
    on.until("who was punched is up again", 4, () => !lies(punched));
    on.sure(
      "a car on its way because of the call",
      squadsIn(on.town).some((u) => u.place),
    );
  },
};
