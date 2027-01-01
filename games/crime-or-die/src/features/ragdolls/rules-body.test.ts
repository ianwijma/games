/** The physics of one limp body, without a city around it. */
import { describe, expect, test } from "vitest";
import { CAR, PART, WALL } from "../../play/limp";
import { BOX, Doll, PARTS } from "./rules-body";

const STEP = 1 / 60;

/** Somebody who is thrown that way, `up` metres per second high. */
function thrown(vx: number, vy: number, up: number, over = -3): Doll {
  const d = new Doll();
  Object.assign(d.root, { vx, vy });
  d.stand();
  for (let i = 0; i < PARTS; i++) d.push(i, 0, 0, up);
  if (over !== 0) d.spin(1, 0, over, 1.5);
  return d;
}
/** Lets it go its own way: the spot everybody agrees on goes along. */
function run(d: Doll, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += STEP) {
    Object.assign(d.root, { x: d.x, y: d.y, moves: false });
    d.step(STEP);
    each?.();
  }
}
function put(d: Doll, x: number, half: number, top: number, what: number, vx = 0) {
  d.boxes.set([x, 0, 1, 0, half, 1, what === CAR ? 0.42 : -99, top, vx, 0, what], d.count * BOX);
  d.count++;
}

describe("a limp body", () => {
  test("falls over, stays in one piece, lies flat and goes to sleep", () => {
    const d = thrown(3, 0, 1, 1.5);
    let worst = 0;
    run(d, 4, () => {
      worst = Math.max(worst, d.strain);
      for (let i = 0; i < PARTS; i++) expect(d.p[i * 3 + 2]).toBeGreaterThan(0);
    });
    expect(worst, "no limb gets a third longer").toBeLessThan(0.33);
    expect(d.strain).toBeLessThan(0.05);
    expect(d.z).toBeLessThan(0.45);
    expect(d.p[PART.head * 3 + 2]).toBeLessThan(0.6);
    expect(d.asleep).toBe(true);
  });

  test("flies in an arc like anything else, and slides on", () => {
    const d = thrown(12, 0, 4);
    let highest = 0;
    run(d, 0.41, () => {
      highest = Math.max(highest, d.z);
    });
    // Half a second up at 4 m/s is 0.8 metres.
    expect(highest - 1.06).toBeGreaterThan(0.6);
    expect(highest - 1.06).toBeLessThan(1);
    run(d, 5);
    expect(d.x).toBeGreaterThan(8);
    expect(d.x).toBeLessThan(26);
  });

  test("never ends up in a wall, however fast it comes", () => {
    for (const v of [6, 14, 28]) {
      const d = thrown(v, 0, 2);
      put(d, 6, 1, 99, WALL);
      let hardest = 0;
      run(d, 3, () => {
        hardest = Math.max(hardest, d.hit.v);
        for (let i = 0; i < PARTS; i++) {
          const y = Math.abs(d.p[i * 3 + 1] as number);
          if (y < 1) expect(d.p[i * 3], `at ${v} m/s`).toBeLessThan(5.02);
        }
      });
      expect(hardest).toBeGreaterThan(v * 0.4);
    }
  });

  test("a car takes the legs first, and the head falls back onto the bonnet", () => {
    const d = new Doll();
    d.stand();
    d.become("limp");
    put(d, -2.6, 2.2, 1.4, CAR, 10);
    let most = 0;
    run(d, 0.8, () => {
      d.boxes[0] = (d.boxes[0] as number) + 10 * STEP;
      const [head, hip] = [d.p[PART.head * 3], d.p[PART.hipL * 3]] as [number, number];
      most = Math.max(most, hip - head);
    });
    expect(most).toBeGreaterThan(0.4);
    expect(d.x).toBeGreaterThan(3);
  });

  test("comes along to the spot everybody agrees on", () => {
    const d = thrown(5, 0, 1);
    for (let t = 0; t < 4; t += STEP) {
      Object.assign(d.root, { x: 6, y: 2, vx: 0, vy: 0, moves: false });
      d.step(STEP);
    }
    expect(Math.hypot(d.x - 6, d.y - 2)).toBeLessThan(0.65);
    expect(d.strain).toBeLessThan(0.05);
  });

  test("a blow goes through who stays up, and they stand straight again", () => {
    const d = new Doll();
    d.stand();
    const before = d.p.slice();
    d.become("flinch");
    d.push(PART.head, 8, 0, 0);
    let most = 0;
    for (let t = 0; t < 0.6; t += STEP) {
      d.step(STEP);
      most = Math.max(most, d.p[0] as number);
      expect(d.p[PART.footL * 3 + 2]).toBeLessThan(0.3);
    }
    expect(most).toBeGreaterThan(0.12);
    for (let k = 0; k < before.length; k++) {
      expect(Math.abs((d.p[k] as number) - (before[k] as number))).toBeLessThan(0.12);
    }
  });

  test("gets up without a jump, and stands on the spot itself", () => {
    const d = thrown(4, 0, 1);
    run(d, 3);
    Object.assign(d.root, { x: d.x + 0.3, y: d.y, dx: 0, dy: 1 });
    d.become("rise");
    let last = d.p.slice();
    let jump = 0;
    for (let t = 0; t < 0.6; t += STEP) {
      d.step(STEP);
      for (let k = 0; k < last.length; k++) {
        jump = Math.max(jump, Math.abs((d.p[k] as number) - (last[k] as number)));
      }
      last = d.p.slice();
    }
    expect(jump).toBeLessThan(0.16);
    expect(d.p[2]).toBeCloseTo(1.62, 1);
    expect(d.x).toBeCloseTo(d.root.x, 1);
  });
});

describe("bodies on each other", () => {
  /** All of them fall on one spot, half a second after each other, and lie there for a while. */
  function pile(count: number, seconds: number, each?: (all: Doll[]) => void): Doll[] {
    const all: Doll[] = [];
    for (let t = 0; t < seconds; t += STEP) {
      if (all.length < count && t >= all.length * 0.8) {
        const d = thrown(0.2, 0, 1, 1.5);
        d.shift(0, 0, 0.4 * all.length);
        all.push(d);
      }
      for (const d of all) if (d.sags) d.wake();
      for (const d of all) d.round();
      all.forEach((a, k) => {
        for (const b of all.slice(k + 1)) Doll.press(a, b, true);
      });
      for (const d of all) d.step(STEP);
      each?.(all);
    }
    return all;
  }

  test("they lie over one another, in one piece, and all go to sleep", () => {
    for (const count of [2, 3, 5]) {
      let top = 0;
      const all = pile(count, 14, (now) => {
        for (const d of now) top = Math.max(top, d.z);
      });
      const heights = all.map((d) => d.z).sort((a, b) => a - b);
      expect(heights[0], `${count}: the lowest is on the street`).toBeLessThan(0.45);
      // Alone on the street that is 0.16. Two can lie half beside each other.
      expect(heights.at(-1), `${count}: the highest is on somebody`).toBeGreaterThan(0.22);
      all.forEach((a, k) => {
        for (const b of all.slice(k + 1)) {
          const apart = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
          expect(apart, `${count}: not in each other`).toBeGreaterThan(0.22);
        }
      });
      expect(top, `${count}: nobody is shot up`).toBeLessThan(3.2);
      for (const d of all) {
        expect(d.asleep, `${count}: asleep`).toBe(true);
        expect(d.strain).toBeLessThan(0.12);
      }
    }
  });

  test("who lies on top falls down when the lowest one gets up", () => {
    const all = pile(2, 9);
    const [low, high] = [...all].sort((a, b) => a.z - b.z) as [Doll, Doll];
    expect(high.on).toBe(low);
    low.become("rise");
    expect(high.sags).toBe(true);
    high.wake();
    run(high, 4);
    expect(high.z).toBeLessThan(0.45);
    expect(high.asleep).toBe(true);
  });
});
