/** The scene to copy: a guest takes a car and drives into another one, in the traffic, while the owner of the room looks on. */
import { speedOf } from "./door";
import type { Scene } from "./kit";

export const EXAMPLE: Scene = {
  name: "example/crash",
  players: 2,
  play(on) {
    const { x, y } = on.spot;
    const own = on.car("merrow", x + 6, y);
    const other = on.car("mulligan", x + 24, y, 0.4);
    on.put(1, x + 6, y + own.wide / 2 + 0.6);
    on.run(0.5);
    on.does(1, `Steal ${own.vehicle.label}`);
    // A bit to the left and back, so steering counts too.
    on.wish(1, { gas: 1, turn: -1 });
    on.run(0.4);
    on.wish(1, { gas: 1, turn: 1 });
    on.run(0.4);
    on.wish(1, { gas: 1 });
    on.until("a crash", 4, () => own.damage > 0 && other.damage > 0);
    on.sure("the guest at the wheel", on.guest(1).hero.car === own);
    // The brake would drive it backwards once it stands.
    on.wish(1, { hand: true });
    on.until("a car that stands still", 4, () => speedOf(own) < 0.5);
    on.wish(1);
    on.run(0.5);
  },
};
