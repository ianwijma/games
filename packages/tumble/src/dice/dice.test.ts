import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type Engine, loadEngine } from "../engine";
import { alike, times } from "../turn";
import { DIE, EYES, isFlat, lying, numbered, topOf } from "./die";
import { createDiceShow, type DiceShow } from "./show";
import { type Flight, fly, LIMITS, reach, readThrown, swing, TABLE, type Thrown } from "./throw";

let engine: Engine;
beforeAll(async () => {
  const file = readFileSync(new URL("../engine.wasm", import.meta.url));
  engine = await loadEngine(new Uint8Array(file));
});
const thrown = (seed: number, more: Partial<Thrown> = {}): Thrown => ({
  ...{ from: [((seed * 7) % 9) - 4, 6, 13 - (seed % 8)], aside: ((seed % 11) - 5) * 0.1 },
  ...{ speed: 130 + ((seed * 37) % 300), seed },
  ...more,
});
/** The same luck in every run. */
const luck = (seed: number) => {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 2 ** 32;
  };
};

describe("a die", () => {
  it("has seven on two sides across, and 1, 2, 3 to the left around their corner", () => {
    for (const k of [0, 2, 4]) expect((EYES[k] as number) + (EYES[k + 1] as number)).toBe(7);
    // +x, +y and +z go round to the left when you look at the corner between them.
    expect([EYES[0], EYES[2], EYES[4]]).toEqual([1, 2, 3]);
  });

  it("lies with any number on top", () => {
    for (let eyes = 1; eyes <= 6; eyes++) {
      const { turn } = lying(eyes, [0, 0.95, 0], 0.7);
      expect(topOf(turn)).toBe(eyes);
      expect(isFlat(turn)).toBe(true);
    }
  });

  it("gets the drawn number on top by putting its numbers on other sides", () => {
    for (let seed = 0; seed < 40; seed++) {
      const path = fly(engine, thrown(seed));
      const [body, end] = [path.at(0, 0).turn, path.at(0, 99).turn];
      for (let eyes = 1; eyes <= 6; eyes++) {
        const sits = numbered(body, end, eyes, [0, 0, 0, 1]);
        expect(topOf(times(end, sits))).toBe(eyes);
      }
      // Without a number it can look almost as it did.
      const looks = times(body, numbered(body, end, null, [0, 0, 0, 1]));
      expect(alike(looks, [0, 0, 0, 1])).toBeGreaterThan(0.85);
    }
  });
});

describe("a throw", () => {
  const edge = DIE.size / 2;
  it("ends with both dice flat on the cloth, within two seconds", () => {
    for (let seed = 0; seed < 200; seed++) {
      const path = fly(engine, thrown(seed));
      expect(path.seconds).toBeGreaterThan(0.2);
      expect(path.seconds).toBeLessThan(2);
      for (const die of [0, 1]) {
        const { at, turn } = path.at(die, path.seconds + 1);
        expect(isFlat(turn)).toBe(true);
        expect(at[1]).toBeCloseTo(edge, 1);
        expect(Math.abs(at[0])).toBeLessThan(TABLE.wide - edge + 0.1);
        expect(Math.abs(at[2])).toBeLessThan(TABLE.deep - edge + 0.1);
      }
    }
  });

  it("begins where the hand is, and goes where the hand says", () => {
    const right = fly(engine, thrown(3, { from: [0, 6, 10], aside: 0.5, speed: 300 }));
    const [a, b] = [right.at(0, 0).at, right.at(1, 0).at];
    expect((a[0] + b[0]) / 2).toBeCloseTo(0, 0);
    expect((a[2] + b[2]) / 2).toBeCloseTo(10, 0);
    const later = right.at(0, 0.03).at;
    expect(later[0]).toBeGreaterThan(a[0] + 3);
    expect(later[2]).toBeLessThan(a[2] - 5);
  });

  it("hits the cloth, the walls and the other die, and says when", () => {
    const against = { cloth: 0, wall: 0, die: 0 };
    for (let seed = 0; seed < 60; seed++) {
      const { hits, seconds } = fly(engine, thrown(seed));
      for (const hit of hits) against[hit.against]++;
      expect(hits.every((h, k) => h.at >= (hits[k - 1]?.at ?? 0) && h.at < seconds + 0.3)).toBe(
        true,
      );
    }
    expect(against.cloth).toBeGreaterThan(600);
    expect(against.wall).toBeGreaterThan(80);
    expect(against.die).toBeGreaterThan(15);
  });

  it("ends the same every time, and the same as on the day it was made", () => {
    const mark = (path: Flight) => {
      const all = [0, 1].flatMap((die) => {
        const { at, turn } = path.at(die, 99);
        return [...at, ...turn];
      });
      const bits = new Uint32Array(new Float32Array(all).buffer);
      return bits.reduce((m, b) => (Math.imul(m, 31) + b) >>> 0, 0);
    };
    const all = Array.from({ length: 50 }, (_, seed) => mark(fly(engine, thrown(seed))));
    expect(Array.from({ length: 50 }, (_, seed) => mark(fly(engine, thrown(seed))))).toEqual(all);
    // Another number means that a page of today and one of tomorrow see other dice in the same room.
    const whole = all.reduce((m, b) => (Math.imul(m, 31) + b) >>> 0, 0);
    expect(whole.toString(16)).toMatchInlineSnapshot(`"6459203e"`);
  });

  it("never begins inside a wall or in each other, wherever the hand is", () => {
    for (let seed = 0; seed < 300; seed++) {
      const [x, z] = [(seed % 2) * 60 - 30, ((seed >> 1) % 3) * 40 - 40];
      const from = reach([x, seed % 20, z]);
      const { aside, speed } = swing({ aside: ((seed >> 3) % 5) - 2, speed: seed * 9 });
      const path = fly(engine, { from, aside, speed, seed });
      const [a, b] = [path.at(0, 0).at, path.at(1, 0).at];
      // However it is turned, a corner is this far from the middle.
      const corner = (DIE.size / 2) * Math.sqrt(3);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(2 * corner);
      for (const at of [a, b]) {
        expect(Math.abs(at[0]) + corner).toBeLessThan(TABLE.wide);
        expect(Math.abs(at[2]) + corner).toBeLessThan(TABLE.deep);
        expect(at[1]).toBeGreaterThan(corner);
      }
      expect(readThrown({ from, aside, speed, seed })).not.toBeNull();
    }
  });

  it("reads what comes from another page, and refuses what can not be a throw", () => {
    const good = thrown(5, { aside: 0.2, speed: 200, from: [1, 6, 9] });
    expect(readThrown(JSON.parse(JSON.stringify(good)))).toEqual(good);
    const [slow, fast] = LIMITS.speed;
    for (const bad of [
      null,
      "throw",
      { ...good, speed: fast + 1 },
      { ...good, speed: slow - 1 },
      { ...good, speed: Number.NaN },
      { ...good, aside: 1 },
      { ...good, from: [0, 6] },
      { ...good, from: [10.5, 6, 9] },
      { ...good, from: [0, 6, 40] },
      { ...good, seed: 1.5 },
      { ...good, seed: "1" },
    ]) {
      expect(readThrown(bad)).toBeNull();
    }
  });
});

describe("the show", () => {
  const dt = 1 / 60;
  const until = (show: DiceShow, done: () => boolean, each = () => {}, most = 900) => {
    let n = 0;
    for (; !done() && n < most; n++) {
      show.step(dt);
      each();
    }
    expect(n).toBeLessThan(most);
    return n;
  };
  const shaken = (seed: number) => {
    const show = createDiceShow(engine, { random: luck(seed) });
    show.take([0, 6, 12]);
    for (let n = 0; n < 40; n++) {
      show.take([Math.sin(n) * 3, 6, 11 + Math.cos(n)]);
      show.step(dt);
    }
    return show;
  };
  const eyesOf = (show: DiceShow) => show.dice.map((d) => topOf(d.turn));

  it("ends on the drawn numbers, whenever they come", () => {
    for (let k = 0; k < 24; k++) {
      const show = shaken(k + 1);
      const eyes = [1 + (k % 6), 1 + ((k * 5) % 6)];
      // At once, or so many pictures later.
      const late = [0, 3, 9, 40][k % 4] as number;
      show.go(show.offer({ aside: 0.1, speed: 160 + k * 10 }), late === 0 ? eyes : null);
      for (let n = 0; n < late; n++) show.step(dt);
      if (late > 0) show.tell(eyes);
      until(show, () => show.state === "lies");
      expect(eyesOf(show)).toEqual(eyes);
      expect(show.dice.every((d) => isFlat(d.turn))).toBe(true);
      expect(readThrown(show.offer({ aside: 9, speed: 0 }))).not.toBeNull();
    }
  });

  it("never comes to rest without its numbers", () => {
    const show = shaken(9);
    show.go(show.offer({ aside: 0, speed: 250 }), null);
    for (let n = 0; n < 600; n++) show.step(dt);
    expect(show.state).toBe("flies");
    expect(show.time).toBeLessThan((show.flight as Flight).seconds * 0.61);
    show.tell([6, 6]);
    until(show, () => show.state === "lies");
    expect(eyesOf(show)).toEqual([6, 6]);
  });

  it("goes on smoothly when the hand lets go: nothing jumps, and nothing hangs still", () => {
    for (let k = 0; k < 20; k++) {
      const show = shaken(100 + k);
      const thrown = show.offer({ aside: 0, speed: 240 });
      let was = show.dice;
      show.go(thrown, [3, 4]);
      for (let n = 0; n < 6; n++) {
        show.step(dt);
        for (const [i, die] of show.dice.entries()) {
          const before = was[i] as (typeof was)[number];
          const far = Math.hypot(...die.at.map((v, a) => v - (before.at[a] as number)));
          // At 240 cm/s and 1.5 times slower it goes 2.7 cm in a picture.
          expect(far).toBeGreaterThan(1.2);
          expect(far).toBeLessThan(4.2);
        }
        was = show.dice;
      }
    }
  });

  it("says before how long it will take", () => {
    for (let k = 0; k < 10; k++) {
      const show = shaken(40 + k);
      const thrown = show.offer({ aside: 0.2, speed: 200 + k * 20 });
      show.go(thrown, [1, 2]);
      const pictures = until(show, () => show.state === "lies");
      expect(pictures * dt).toBeCloseTo(show.lasts(thrown), 0);
    }
  });

  it("clicks in the hand, and harder when it is shaken harder", () => {
    const hard = (wide: number) => {
      const show = createDiceShow(engine, { random: luck(3) });
      const heard: number[] = [];
      for (let n = 0; n < 120; n++) {
        show.take([Math.sin(n * 0.9) * wide, 6, 12]);
        heard.push(...show.step(dt).map((h) => h.hard));
      }
      expect(heard.length).toBeGreaterThan(5);
      return heard.reduce((a, b) => a + b, 0) / heard.length;
    };
    expect(hard(5)).toBeGreaterThan(hard(0.1) * 1.8);
  });

  it("takes a throw back that does not count, and the next one goes as always", () => {
    const show = shaken(12);
    show.go(show.offer({ aside: 0, speed: 260 }), null);
    for (let n = 0; n < 20; n++) show.step(dt);
    show.stop();
    expect(show.state).toBe("lies");
    let was = show.dice;
    for (let n = 0; n < 40; n++) {
      show.step(dt);
      for (const [k, die] of show.dice.entries()) {
        const before = was[k] as (typeof was)[number];
        expect(Math.hypot(...die.at.map((v, a) => v - (before.at[a] as number)))).toBeLessThan(4.2);
      }
      was = show.dice;
    }
    expect(show.dice.every((d) => d.at[2] > TABLE.deep - 6 && d.at[1] < 1.2)).toBe(true);
    show.go(show.offer({ aside: 0, speed: 260 }), [2, 5]);
    until(show, () => show.state === "lies");
    expect(eyesOf(show)).toEqual([2, 5]);
  });

  it("lays them down for who comes later, and pushes them to the front for the next one", () => {
    const show = createDiceShow(engine);
    show.lay([5, 2]);
    expect(eyesOf(show)).toEqual([5, 2]);
    show.fetch();
    for (let n = 0; n < 40; n++) show.step(dt);
    expect(eyesOf(show)).toEqual([5, 2]);
    expect(show.dice.every((d) => d.at[2] > TABLE.deep - 6)).toBe(true);
  });
});
