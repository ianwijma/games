import { describe, expect, it } from "vitest";
import { fall, LEAVES, type Track } from "./ball";
import { BALL, FRETS, POCKETS, pocketOf, RINGS } from "./bowl";
import { cos, luck, sin, TURN } from "./exact";
import { findSpin, onlyRolls, rollsFor, seekSpin, type Throw, wheelAt } from "./spin";

const dice = luck(3);
const thrown = (): Throw => ({
  ...{ angle: dice() * TURN, speed: 7 + dice() * 3, wheel: dice() * TURN, turn: -1.7 },
});
/** The pocket that this place is in, for a wheel that stands like this. */
const under = ({ x, z }: { x: number; z: number }, wheel: number) => {
  const k = Math.round(((Math.atan2(z, x) - wheel) / TURN) * POCKETS);
  return ((k % POCKETS) + POCKETS) % POCKETS;
};

describe("exact", () => {
  it("is as good as that of the browser", () => {
    for (let a = -20; a < 20; a += 0.137) {
      expect(sin(a)).toBeCloseTo(Math.sin(a), 13);
      expect(cos(a)).toBeCloseTo(Math.cos(a), 13);
    }
  });
});

describe("a ball that falls", () => {
  it("always ends in a pocket, and never goes through anything", () => {
    for (let n = 0; n < 40; n++) {
      const track: Track = { places: [], knocks: [] };
      const start = { angle: dice() * TURN, speed: LEAVES, wheel: dice() * TURN, turn: -1.7 };
      expect(fall(start, 9, track)).not.toBeNull();
      for (let i = 0; i < track.places.length; i += 3) {
        const [x = 0, y = 0, z = 0] = track.places.slice(i, i + 3);
        const r = Math.hypot(x, z);
        expect(y).toBeGreaterThan(BALL - 0.1);
        expect(r).toBeLessThan(RINGS.wall.from[0] - BALL + 0.1);
        expect(r).toBeGreaterThan(5);
      }
    }
  });

  it("is the same on every device", () => {
    // Worked out once. Another outcome here means that friends would not see the same ball.
    const track: Track = { places: [], knocks: [] };
    const end = fall({ angle: 1, speed: LEAVES, wheel: 0.5, turn: -1.7 }, 9, track);
    expect([end?.pocket, end?.seconds, track.places.length, track.knocks.length]).toEqual(
      SAME.ends,
    );
    expect(track.places.slice(-3)).toEqual(SAME.lies);
  });
});

describe("a spin", () => {
  it("ends in the number that was drawn, and goes round with it", () => {
    for (let n = 0; n < 24; n++) {
      const own = thrown();
      const number = Math.floor(dice() * POCKETS);
      const spin = findSpin(own, { number, seed: n, closed: rollsFor(own.speed) - 4 });
      for (const after of [0.1, 2, 7]) {
        const at = spin.at(spin.lies + after);
        expect(under(at, wheelAt(own, spin.lies + after))).toBe(pocketOf(number));
        expect(Math.hypot(at.x, at.z)).toBeGreaterThan(FRETS.from);
        expect(at.y).toBeLessThan(BALL + 0.3);
      }
    }
  });

  it("goes on from the ball that only rolled, whatever the number is", () => {
    const own = thrown();
    const closed = rollsFor(own.speed) - 4;
    const before = onlyRolls(own);
    for (const number of [0, 17, 32]) {
      const spin = findSpin(own, { number, seed: 5, closed });
      for (let t = 0; t <= closed; t += 0.05) {
        expect(spin.at(t)).toEqual(before.at(t));
        expect(spin.speedAt(t)).toBe(before.speedAt(t));
      }
    }
  });

  it("never jumps from one place to another", () => {
    const own = thrown();
    const spin = findSpin(own, { number: 8, seed: 2, closed: 3 });
    let last = spin.at(0);
    for (let t = 0.004; t < spin.lies + 1; t += 0.004) {
      const now = spin.at(t);
      const far = Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z);
      // Nothing in there goes faster than 5 metres a second.
      expect(far).toBeLessThan(2);
      last = now;
    }
  });

  it("finds the same ball bit by bit as in one go", () => {
    const own = thrown();
    const how = { number: 26, seed: 11, closed: 3 };
    const whole = findSpin(own, how);
    const seek = seekSpin(own, how);
    let found = null;
    while (!found) found = seek.look(1);
    expect(found.tried).toBe(whole.tried);
    expect(found.at(found.lies)).toEqual(whole.at(whole.lies));
  });

  it("takes as long for one number as for another", () => {
    // Or somebody could tell from the time that it is still rolling.
    const seconds = [0, 1].map((half) => {
      let sum = 0;
      for (let n = 0; n < 30; n++) {
        const own = { ...thrown(), speed: 8.5 };
        const number = half * 18 + Math.floor(dice() * 18);
        sum += findSpin(own, { number, seed: n + 100, closed: 4 }).lies;
      }
      return sum / 30;
    });
    expect(Math.abs((seconds[0] ?? 0) - (seconds[1] ?? 9))).toBeLessThan(0.6);
  });
});

/** As Chrome, Firefox, WebKit and Node all have it, to the last bit. */
const SAME = {
  ends: [8, 4.093, 3162, 19],
  lies: [13.182602998486486, 1.024132677619442, 18.442654753405627],
};
