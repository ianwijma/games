/**
 * What pays, as whoever did it sees it: how long a car has to be in the air before that is a jump, and a combo that runs out. A guest
 * drives off nothing at all, a few metres above the street, and lands again.
 */
import { says } from "../ifs";
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, quietRoad, takes } from "./moves";

/** Seconds that a combo waits for the next thing that pays, and how many payouts somebody sees at most. */
const [WAITS, MOST] = [4, 8];

export const JUMPS: Scene = {
  name: "road/jumps",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: quietRoad,
  play(on) {
    const me = on.me(1);
    const { x, y } = on.spot;
    says(on, "nothing paid yet", [me.gained, me.combo], [[], null]);
    const own = on.car("merrow", x + 6, y);
    on.run(0.3);
    const car = takes(on, 1, own);
    /** It comes down from so many metres, and a moment later the town told what that pays. */
    const falls = (high: number, more: object = {}) => {
      const before = me.gained.length;
      goes(car, x, y, 0, 9);
      Object.assign(car, { h: high, ...more });
      on.run(1.2);
      return me.gained.slice(before).map((g) => g.much);
    };
    says(on, "a low one is no jump", falls(0.9), []);
    says(on, "twice a low one is no high one", falls(0.9), []);
    says(on, "just long enough", falls(1.75), [20]);
    const [first] = me.gained;
    on.sure("it floats up from where it was", first !== undefined && Math.abs(first.y - y) < 3);
    says(on, "the friend sees nothing of that", on.me(0).gained.length, 0);

    // They stand still, so nothing else pays from here on. What the town tells them, one after the other:
    goes(car, x, y, 0);
    on.run(0.4);
    const gains = (much: number, times: number, left = WAITS) =>
      me.gains({ much, times, left, bored: false }, x + much, y);
    gains(1, 1);
    says(on, "one thing is no combo", me.combo, null);
    gains(2, 1.5);
    says(on, "the second one is", [me.combo?.times, me.combo?.part.toFixed(6)], [1.5, "1.000000"]);
    says(on, "where it was", me.gained.at(-1)?.x, x + 2);
    on.run(1);
    const { part } = me.combo ?? { part: 0 };
    on.sure(`three quarters of the time is left: ${part}`, Math.abs(part - 0.75) < 0.02);
    on.run(2.9);
    on.sure("it still waits", me.combo !== null);
    on.run(0.2);
    says(on, "and then it is over", me.combo, null);
    gains(1, 2, WAITS / 2);
    says(on, "the town says how long is left", me.combo?.part.toFixed(6), "0.500000");
    for (let k = 1; k <= MOST + 3; k++) gains(k, 1);
    const last = Array.from({ length: MOST }, (_, k) => k + 4);
    says(
      on,
      "only the newest",
      me.gained.map((g) => g.much),
      last,
    );
    // The last thing: a wreck explodes a moment later, and that pays for itself.
    falls(2.4, { damage: 100 });
    says(
      on,
      "a wreck does not jump",
      me.gained.map((g) => g.much),
      last,
    );
  },
};
