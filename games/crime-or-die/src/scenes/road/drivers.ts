/**
 * Whoever sits in a car that somebody hits. A guest drives into one who is stunned and drives on later, into one who races off, and into
 * one who gets out and goes for the car of the guest. The owner of the room shoots at a fourth one.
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
    const moodOf = (car: Loose) => driversIn(town).moodOf(car);
    const own = takes(on, 1, on.car("merrow", x, y - 2));
    on.put(0, x - 12, y);
    arm(on.me(0), "pistol");
    const sits = (temper: string, tool: string, at: number, side = 0, dir = 0) => {
      const car = on.car("tamsin", x + at, y + side, dir);
      // Only now, or they would get out of a car that just stands there.
      return Object.assign(car, { aboard: [whoIs(door, temper, tool)], driven: true, next: 9 });
    };
    // In a row to the east, so nobody who drives on meets the next one. The one of the owner looks aside: they shoot through its boot.
    const [stares, runs] = [sits("stares", "fists", 16, 3), sits("runs", "fists", 34, -3)];
    const [fights, shot] = [sits("fights", "bat", 50, 3), sits("stares", "fists", -5, 1.4, 1.57)];
    on.run(0.3);
    /** The guest is right behind it at once, and drives into it. */
    const rams = (car: Loose) => {
      goes(own, car.x - 7, car.y, 0, 11);
      on.until("the guest hits it", 1.5, () => car.damage > 0);
    };
    rams(stares);
    on.sure("one sits there stunned", moodOf(stares) === "stays");
    on.wish(0, { fire: true, exact: true, aim: 0 });
    rams(runs);
    on.sure("one races off", moodOf(runs) === "races");
    rams(fights);
    on.sure("one wants to get out", moodOf(fights) === "gets out");
    on.wish(1, { brake: 1 });
    on.until("the one who was shot at does something", 1, () => moodOf(shot) !== null);
    on.wish(0);
    on.until("the guest stands still", 2, () => speedOf(own) < 0.5);
    on.wish(1);
    const before = own.damage;
    on.until("the guest sees somebody angry", 4, () =>
      on.me(1).flow.people.walkers.some((w) => w.state === "fight"),
    );
    on.until("the car of the guest gets a blow", 5, () => own.damage > before);
    on.until("the first one drives on", 6, () => moodOf(stares) === "drives");
    on.sure("the other one is gone or far away", Math.abs(runs.x - x - 34) > 20);
    on.run(1);
    on.sure("it really drives", speedOf(stares) > 1);
  },
};
