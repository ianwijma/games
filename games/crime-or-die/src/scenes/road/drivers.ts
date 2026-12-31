/**
 * Whoever sits in a car that somebody hits, and all that can become of them. A guest drives into two at once who race off and are gone,
 * into two who are stunned, into one whose car is nearly a wreck and into one who gets out with a bat, and only nudges another one. The
 * owner of the room shoots at two of them: one cannot get away, and one has a gun too. And they pull out one who sits there stunned.
 */
import type { Loose } from "../door";
import { type Door, PLAIN, type Scene } from "../kit";
import { goes, must, quietRoad, takes } from "./moves";

/** Somebody who is like that, with this in their hands when they get out. */
function whoIs({ FOLK, lookOf, temperOf, toolOf }: Door, temper: string, tool: string) {
  const kind = must(
    "walker",
    FOLK.find((k) => k.name === "walker"),
  );
  for (let k = 0; k < 256; k++) {
    const look = { ...lookOf(kind, 5), dice: k / 255 };
    if (temperOf(look) === temper && toolOf(look) === tool) return look;
  }
  throw new Error(`Nobody ${temper} with ${tool}`);
}

export const DRIVERS: Scene = {
  name: "road/drivers",
  players: 2,
  // No traffic: that would drive into it at another moment for every small change. Hardly anybody walks there, so whoever gets out stays.
  world: { ...PLAIN, traffic: 0, walkers: 1 },
  from: quietRoad,
  play(on, door) {
    const { arm, driversIn, speedOf } = door;
    const { x, y } = on.spot;
    const { town } = on;
    const [owner, guest] = [on.me(0), on.me(1)];
    const moodOf = (car: Loose) => driversIn(town).moodOf(car);
    const own = takes(on, 1, on.car("merrow", x, y - 2));
    /** A car with somebody in it, so many metres further on. Only now, or they would get out of one that just stands there. */
    const sits = (temper: string, at: number, side: number, dir = 0, tool = "fists") => {
      const car = on.car("tamsin", x + at, y + side, dir);
      return Object.assign(car, { aboard: [whoIs(door, temper, tool)], driven: true, next: 9 });
    };
    // Whoever drives off first is in front, so nobody runs into the next one. The two who are shot at look aside: it goes through the boot.
    const pair = [sits("runs", 50, -1.3), sits("runs", 50, 1.3)] as const;
    const [stunned, pulled] = [sits("stares", 40, 3.2), sits("stares", 34, -3.2)];
    const [nudged, wreck] = [sits("stares", 28, 3.2), sits("runs", 22, -3.2)];
    const [fights, armed] = [sits("fights", 16, 3.2, 0, "bat"), sits("stares", 4, 1.4, 1.57)];
    const stuck = sits("stares", -6, 1.4, 1.57);
    // Right between two tanks, that do not give way. With some room it would rock, and that counts as getting on.
    for (const side of [-1, 1]) {
      const tank = on.car("army-tank", stuck.x, stuck.y + side * 9);
      tank.y = stuck.y + (side * (stuck.long + tank.wide)) / 2;
    }
    wreck.damage = 60;
    arm(owner, "pistol");
    on.run(0.3);

    /** The guest is right behind it at once, and drives into it. */
    const rams = (car: Loose, side = car.y) => {
      const before = car.damage;
      goes(own, car.x - 7, side, 0, 11);
      on.until("the guest hits it", 1.5, () => car.damage > before);
    };
    /** The same with one that stands still, so slowly that whoever sits in it only looks up. */
    const nudges = (car: Loose) => {
      goes(own, car.x - (car.long + own.long) / 2 - 0.1, car.y, 0, 1.5);
      on.run(0.2);
    };
    /** The owner hits a car with what they hold, so many times. */
    const hits = (car: Loose, aim: number, times = 1) => {
      on.wish(0, { fire: true, exact: true, aim });
      for (let k = 0; k < times; k++) {
        const before = car.damage;
        on.until("the owner hits it", 1, () => car.damage > before);
      }
      on.wish(0);
    };
    const shoots = (car: Loose, times?: number) => {
      on.put(0, car.x - 7, y);
      hits(car, 0, times);
    };

    // The second shot changes nothing: they are off already.
    shoots(stuck, 2);
    on.sure("one who is shot at races off", moodOf(stuck) === "races");
    rams(stunned);
    const since = town.now;
    // So long that the two are hit between the same two looks. Then they pick their way in the same one, with the same dice.
    on.run(0.05);
    rams(pair[0], y);
    on.until("two more do", 0.5, () => pair.every((car) => moodOf(car) === "races"));
    shoots(armed);
    on.until("one has a gun too, and gets out", 0.5, () => !armed.driven && !armed.scared);
    arm(owner, "fists");
    rams(pulled);
    on.sure("one sits there stunned", moodOf(stunned) === "stays");
    on.sure("and so does another one", moodOf(pulled) === "stays");
    nudges(nudged);
    on.sure("one looks up", moodOf(nudged) === "stays");
    rams(wreck);
    // Once more so soon is nothing new, and neither is a fist, though that is somebody else. The guest is out of the way first.
    nudges(nudged);
    goes(own, own.x - 4, own.y, 0);
    on.put(0, nudged.x, nudged.y - nudged.wide / 2 - 0.7);
    hits(nudged, Math.PI / 2);
    on.sure("and only looks up again", moodOf(nudged) === "stays");
    takes(on, 0, pulled);
    on.sure("they pulled one out", moodOf(pulled) === null && !pulled.driven);
    on.sure("everybody is out of the wreck", moodOf(wreck) === null && wreck.scared);
    // But a nudge a while after the first blow is enough for the other one.
    on.until("it is a while ago", 2, () => town.now - since > 2.6);
    on.sure("one still sits there stunned", moodOf(stunned) === "stays");
    nudges(stunned);
    on.sure("and has enough of it", moodOf(stunned) === "races");
    rams(fights);
    on.sure("one wants to get out", moodOf(fights) === "gets out");
    on.wish(1, { brake: 1 });
    on.until("the guest stands still", 2, () => speedOf(own) < 0.5);
    on.wish(1);
    const before = own.damage;
    on.until("the guest sees somebody angry", 4, () =>
      guest.flow.people.walkers.some((w) => w.state === "fight"),
    );
    on.until("the car of the guest gets a blow", 5, () => own.damage > before);
    on.until("one gives up, because they do not get past", 5, () => moodOf(stuck) === null);
    on.until("the two are out of sight, and gone", 5, () =>
      pair.every((car) => !town.loose.includes(car)),
    );
    on.sure("who was only nudged drives on", moodOf(nudged) === "drives" && speedOf(nudged) > 5);
  },
};
