/**
 * The ferry, at the moment that one leaves and another one comes in. At the first one the cars of the game drive on board, and so does
 * a guest with a car of their own. At the other one they drive off, and the owner of the room looks on. Once the first one sails the
 * owner takes its wheel, with the guest on deck.
 */
import type { City } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { lands, own } from "./hands";

/**
 * Seconds until the first one leaves: a bit more than twelve, because after that no car of the game drives on any more. Until the other
 * one is there. And how exact that is.
 */
const [LEAVES, COMES, ABOUT] = [11.9, 1.2, 0.8] as const;

/**
 * The first moment for both, at landings with a road: only there are cars of the game. It has to be soon, because after a jump of the
 * clock the page of a guest plays all that was in between.
 */
function moment(on: Stage, { LIES, waterOf, withQuays }: Door) {
  const { islands }: City = withQuays(on.city);
  const ends = waterOf(on.town)
    .ferries.lines.filter((l) =>
      l.ferry.landings.every((o) => (islands[o.island]?.streets.edges.length ?? 0) > 0),
    )
    .flatMap((line) => ([0, 1] as const).map((e) => ({ line, e })));
  const now = on.room.live.time;
  for (let time = now; time < now + 300; time += 0.25) {
    const [leaves, comes] = [LEAVES, LIES + COMES].map((left) =>
      ends.find(({ line, e }) => Math.abs(line.leaves(e, time)[0] - left) < ABOUT),
    );
    if (leaves && comes && leaves.line !== comes.line) return { time, leaves, comes };
  }
  throw new Error("There is no such moment");
}

export const FERRY: Scene = {
  name: "water/ferry",
  players: 2,
  play(on, door) {
    const { CRAFT, onLanding, onMapFrom, speedOf, waterOf } = door;
    const { time, leaves, comes } = moment(on, door);
    // From a save of that moment the clock begins there.
    on.reload({ ...on.room.save(), time });
    on.run(0.1);
    const { ferries, ships } = waterOf(on.town);
    const [from, to] = [leaves, comes].map(({ line, e }) => line.ferry.landings[e]);
    if (!from || !to) throw new Error("There is no landing");
    // The lane on the right is for who plays.
    const [x, y] = onLanding(from, 3.3, 8);
    const car = on.car("merrow", x, y, Math.atan2(from.dy, from.dx));
    on.put(1, x - from.dy * 1.6, y + from.dx * 1.6);
    const [px, py] = onLanding(to, -14, 20);
    on.put(0, px, py);
    on.run(0.4);
    on.does(1, `Steal ${car.vehicle.label}`);
    on.wish(1, { gas: 1 });
    on.until("on board", 6, () => car.h > CRAFT.deck - 0.1);
    on.run(1);
    on.wish(1, { hand: true });

    // At the other one there is only its ramp between them and the road.
    const drivesOff = () =>
      on.town.flow.bodies.some((b) => b.h > 0.2 && Math.hypot(b.x - to.x, b.y - to.y) < 90);
    on.until("one of them drives off", 6, drivesOff);
    on.until("the guest stands still on deck", 3, () => speedOf(own(on, 1)) < 0.5);
    on.does(1, "Get out");
    on.wish(1);
    const now = () => on.room.live.time;
    const left = leaves.line.leaves(leaves.e, now())[0];
    on.run(Math.min(left, LEAVES) + 0.2);
    const sails = ships.ferryUnder(car);
    if (!sails) throw new Error("The car is not on a ferry");
    on.sure("it is at sea, with the guest", sails.at === null && on.guest(1).hero.h > 1);
    const others = on.town.loose.filter((c) => c !== car && ships.ferryUnder(c)?.n === sails.n);
    on.sure("and with cars of the game", others.length > 0);

    // Its wheel is on the strip for passengers.
    lands(on, door, 0, onMapFrom(ferries.at(sails.n, now()), 0, 6), CRAFT.deck);
    on.run(0.2);
    on.does(0, "Take the wheel");
    on.wish(0, { gas: 1, turn: 1 });
    on.run(0.8);
    on.sure("it left its timetable", ferries.taken.has(sails.n) && own(on, 0).long === CRAFT.long);
    on.sure("the guest still stands on it", on.guest(1).hero.h > 1 && !on.guest(1).hero.swims);
  },
};
