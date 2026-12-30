/**
 * The ferry, at the moment that one leaves and another one comes in. At the first one the cars of the game drive on board, and so does
 * a guest with a car of their own, and then it sails. At the other one they drive off, until the owner of the room takes its wheel.
 */
import type { City } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { lands, own } from "./hands";

/** Seconds until the first one leaves: long enough to drive on, and no longer. Until the other one is there. And how exact that is. */
const [LEAVES, COMES, ABOUT] = [12.6, 1.2, 0.8] as const;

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
    const { CRAFT, onLanding, onMapFrom, waterOf } = door;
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

    // The other one is in by now, and lets its ramp down.
    const now = () => on.room.live.time;
    const there = ferries.all(now()).find((s) => comes.line.has(s.n) && s.at === comes.e);
    if (!there) throw new Error("No ferry came in");
    // Between them and the road there is only its ramp.
    const drivesOff = () =>
      on.town.flow.bodies.some((b) => b.h > 0.2 && Math.hypot(b.x - to.x, b.y - to.y) < 90);
    on.until("one of them drives off", 6, drivesOff);
    on.run(0.8);
    lands(on, door, 0, onMapFrom(ferries.at(there.n, now()), 0, 6), CRAFT.deck);
    on.run(0.2);
    on.does(0, "Take the wheel");
    on.wish(0, { gas: 1 });
    on.run(0.5);
    on.sure("it left its timetable", ferries.taken.has(there.n) && own(on, 0).long === CRAFT.long);

    const left = leaves.line.leaves(leaves.e, now())[0];
    on.run(Math.min(left, LEAVES) + 1.2);
    on.sure("the guest is at sea", ships.ferryUnder(car)?.at === null);
    const others = on.town.loose.filter((c) => c !== car && ships.ferryUnder(c)?.at === null);
    on.sure("and so are cars of the game", others.length > 0);
  },
};
