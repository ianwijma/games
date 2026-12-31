/**
 * Beds of a hospital. Two friends are patched up: the owner gets up too soon, the guest stays until it is done, and asks again at the desk.
 * Then both of them wake up in there, in a gown. One gets up by walking, and the other goes home at once.
 */
import type { Scene } from "../kit";
import { first, QUIET, stands } from "./ways";

export const WARD: Scene = {
  name: "indoors/ward",
  players: 2,
  world: QUIET,
  play(on, door) {
    const [owner, guest] = [on.me(0), on.me(1)];
    const hall = first("hospital", guest.hospitals);
    if (!hall.mall) return on.sure("a hospital with floors", false);
    const floor = first("floor with beds", door.levelsOf(hall.mall), (u) => {
      return door.roomOf(u).halls?.care?.beds.some((b) => b.mends) === true;
    });
    const { beds = [], desks = [] } = door.roomOf(floor).halls?.care ?? {};
    const bed = first("bed", beds, (b) => b.mends);
    const desk = first("desk", desks);
    for (const n of [0, 1]) {
      on.guest(n).earned(200);
      on.put(n, ...door.onMapOf(hall, door.roomOf(hall).door, -2));
    }
    on.until("they have some cash", 1, () => owner.score > 400 && guest.score > 400);
    // Whoever is well is not asked.
    for (const me of [owner, guest]) me.goesInto(floor);
    stands(on, door, 1, floor, bed.outs[0]);
    on.run(0.1);
    on.sure("nobody patches up who is well", guest.offer() === null);
    guest.vitals.health = 30;
    on.sure("into a bed", guest.buy(0) && guest.inBed !== null);
    const theirs = guest.inBed?.bed;
    on.run(0.3);
    on.sure("nothing for sale in bed", guest.offer() === null);

    // At the same spot, so it has to be another one.
    owner.vitals.health = 40;
    stands(on, door, 0, floor, bed.outs[0]);
    on.run(0.1);
    on.sure("into another bed", owner.buy(0) && owner.inBed !== null && owner.inBed.bed !== theirs);
    // Whoever is patched up does not get up by walking.
    on.wish(0, { toward: 0, push: 1 });
    on.run(1.2);
    on.sure("the owner still lies there", owner.inBed !== null);
    on.wish(0);
    on.sure("and gets up before it is done", owner.getOutOfBed(1, 0));
    on.run(0.1);
    on.sure("only a bit better", owner.vitals.health > 40 && owner.vitals.health < 60);
    on.sure("nobody gets up twice", !owner.getOutOfBed());
    // Of the ten seconds the last one is enough.
    if (guest.inBed) guest.inBed.t = 9.6;
    on.until("the guest as good as new", 1, () => guest.inBed === null);
    on.sure("all of it", guest.vitals.health === 100);

    guest.vitals.health = 70;
    stands(on, door, 1, floor, { a: (desk.a0 + desk.a1) / 2, b: desk.b0 - 0.6 });
    on.run(0.1);
    on.sure("the desk sends them to a bed", guest.buy(0) && guest.inBed !== null);
    on.run(0.2);
    guest.getOutOfBed(0, 1);
    on.run(0.1);
    on.sure("nobody goes home in their own clothes", !guest.discharge());

    // Brought in, both of them. Whoever is brought in wakes up as good as new, as in the game.
    owner.vitals.wake();
    on.sure("they wake up", owner.wakeIn(hall));
    on.run(0.2);
    guest.vitals.wake();
    on.sure("in two beds", guest.wakeIn(hall) && guest.inBed?.bed !== owner.inBed?.bed);
    on.sure("in a gown", owner.gown === "gown" && guest.gown === "gown");
    on.wish(1, { toward: 2, push: 1 });
    on.run(0.4);
    on.sure("too drowsy to get up at once", guest.inBed !== null);
    on.until("the guest on their feet", 1, () => guest.inBed === null);
    on.run(0.3);
    on.wish(1);
    on.sure("the owner goes home", owner.discharge() && owner.inside === null);
    on.run(0.3);
    on.sure("in their own clothes", owner.gown === null);
  },
};
