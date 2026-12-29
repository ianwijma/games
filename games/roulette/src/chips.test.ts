/** The cloth and the chips on it: nothing overlaps, jumps, or stays behind. */
import { createRandom } from "@games/game";
import { FIELDS, RED } from "@games/wheels";
import { describe, expect, it } from "vitest";
import { CHIP, type Cloth, createChips, layChips, pileOf } from "./chips";
import { BIG, BOXES, CLOTH, PLACES, SMALL } from "./cloth";
import { CREW, guestBets, type Stake } from "./crew";
import { COLOURS } from "./look";
import { endText, lettersFor, short } from "./words";

const MINE: Stake[] = [
  [RED, 65],
  [17, 35],
];
/** A full table, where everybody puts down so much. */
const crowd = (seed: number, much = 100): Cloth & { bets: Stake[][] } => {
  const random = createRandom(seed);
  const theirs = CREW.map((guest) => guestBets(guest, much, 10, random));
  return { bets: [MINE, ...theirs], least: 10 };
};

describe("the cloth", () => {
  it("has a place for every field, and no two over each other", () => {
    expect(BOXES.length).toBe(FIELDS.length);
    let area = 0;
    for (const [k, a] of BOXES.entries()) {
      area += (a.x1 - a.x0) * (a.z1 - a.z0);
      expect(Math.max(Math.abs(a.x0), Math.abs(a.x1))).toBeLessThanOrEqual(CLOTH.x + 1e-9);
      expect(Math.max(Math.abs(a.z0), Math.abs(a.z1))).toBeLessThanOrEqual(CLOTH.z + 1e-9);
      for (const b of BOXES.slice(k + 1)) {
        const wide = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const deep = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
        expect(Math.min(wide, deep)).toBeLessThan(1e-9);
      }
    }
    // Beside the zero and the columns there is nothing, on both ends.
    expect(area).toBeGreaterThan(CLOTH.x * CLOTH.z * 4 * 0.94);
  });

  it("keeps every stack on its own field, also those of a crowd", () => {
    for (const [field, { own, others }] of PLACES.entries()) {
      const { x0, x1, z0, z1 } = BOXES[field] as (typeof BOXES)[number];
      const all = [
        { ...own, r: CHIP.radius * BIG },
        ...others.map((o) => ({ ...o, r: CHIP.radius * SMALL })),
      ];
      for (const [k, { x, z, r }] of all.entries()) {
        const over = Math.max(x0 - (x - r), x + r - x1, z0 - (z - r), z + r - z1);
        expect(over, FIELDS[field]?.says).toBeLessThan(0.1);
        for (const b of all.slice(k + 1)) {
          expect(Math.hypot(b.x - x, b.z - z)).toBeGreaterThan(r + b.r - 0.1);
        }
      }
    }
  });
});

describe("chips", () => {
  it("are the ones that you chose, until the stack gets too high", () => {
    expect(pileOf(75, 10, [25, 50])).toEqual([25, 50]);
    expect(pileOf(30, 10, [10, 10, 10])).toEqual([10, 10, 10]);
    // What was left was no chip.
    expect(pileOf(65, 10, [65]).reduce((a, b) => a + b, 0)).toBe(65);
    const ten = Array.from({ length: 10 }, () => 10);
    expect(pileOf(100, 10, ten)).toEqual([100]);
    // Somebody else put it there, or it was a reload.
    expect(pileOf(60, 10)).toEqual([50, 10]);
    const lies = layChips(
      {
        bets: [[[RED, 75]]],
        least: 10,
        taps: [
          [RED, 25],
          [RED, 50],
        ],
      },
      0,
    );
    expect(lies.map((c) => c.worth)).toEqual([25, 50]);
  });

  it.each([100, 7430, 250_000])("lie on each other, never in each other, with $%i each", (much) => {
    const lies = layChips(crowd(3, much), 0);
    expect(lies.length).toBeGreaterThan(40);
    expect(lies.length).toBeLessThan(260);
    expect(new Set(lies.map((c) => c.id)).size).toBe(lies.length);
    for (const [k, a] of lies.entries()) {
      for (const b of lies.slice(k + 1)) {
        const far = Math.hypot(a.spot.x - b.spot.x, a.spot.z - b.spot.z);
        if (far > 1) continue;
        const thick = CHIP.thick * Math.min(a.spot.size ?? 1, b.spot.size ?? 1);
        expect(Math.abs((a.spot.y ?? 0) - (b.spot.y ?? 0))).toBeGreaterThan(thick - 0.01);
      }
    }
  });

  it("go where they belong and nothing jumps, whatever happens in between", () => {
    const chips = createChips(0);
    const random = createRandom(4);
    let now = 0;
    let last = new Map<string, { x: number; y: number; z: number }>();
    const run = (seconds: number) => {
      for (const until = now + seconds; now < until; now += 1 / 120) {
        const at = new Map(chips.at(now).map(({ id, pose }) => [id, pose]));
        for (const [id, p] of at) {
          const before = last.get(id);
          if (!before) continue;
          const far = Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z);
          expect(far, `${id} at ${now.toFixed(2)}`).toBeLessThan(8);
        }
        last = at;
      }
    };
    const cloth = crowd(5);
    chips.next(cloth, now);
    run(0.4);
    // Somebody changes their mind again and again, also while chips are still in the air.
    for (let k = 0; k < 12; k++) {
      const mine: Stake[] = random.int(2) ? [[random.int(49), 10 * (1 + random.int(9))]] : [];
      cloth.bets[0] = mine;
      chips.next(cloth, now);
      run(0.05 + random.next() * 0.3);
    }
    run(3);
    const want = layChips(cloth, 0);
    const at = new Map(chips.at(now).map(({ id, pose }) => [id, pose]));
    expect([...at.keys()].sort()).toEqual(want.map((c) => c.id).sort());
    for (const { id, spot } of want) {
      expect(at.get(id)?.x).toBeCloseTo(spot.x, 5);
      expect(at.get(id)?.z).toBeCloseTo(spot.z, 5);
      expect(at.get(id)?.y).toBeCloseTo(spot.y ?? 0, 5);
    }
    chips.settle((field) => field === RED, now);
    run(4);
    expect(chips.at(now)).toEqual([]);
  });

  it("are not all heard at once when a whole table bets", () => {
    const chips = createChips(0);
    chips.next(crowd(6), 0);
    let most = 0;
    for (let t = 0; t < 3; t += 0.1) {
      const loud = chips.heard(t, t + 0.1).filter((h) => h.loud > 0.25);
      most = Math.max(most, loud.length);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(26);
  });

  it("say nothing about who wins before the ball lies still", () => {
    // What is heard and seen until `settle` depends on the bets alone.
    const [a, b] = [createChips(0), createChips(0)];
    for (const chips of [a, b]) chips.next(crowd(9), 0);
    expect(a.at(1.2)).toEqual(b.at(1.2));
  });
});

describe("everybody", () => {
  it("has a colour and letters of their own", () => {
    expect(new Set(COLOURS).size).toBeGreaterThanOrEqual(20);
    const names = CREW.map((g) => g.name);
    expect(new Set(lettersFor(names)).size).toBe(names.length);
    expect(lettersFor(["Sam", "Sam", "sam", "S"])[0]).toBe("S");
    expect(lettersFor([""])).toEqual(["?"]);
  });

  it("reads who has won", () => {
    expect(endText([10, 40, 20], 1, ["a", "b", "c"])).toBe("You have the most");
    expect(endText([10, 40, 20], 0, ["a", "b", "c"])).toBe("b has the most");
    expect(endText([40, 40, 20], 0, ["a", "b", "c"])).toBe("You share the first place");
    expect(endText([1240], 0, ["a"])).toBe("You have $1,240");
  });

  it("reads short amounts, never more than there is", () => {
    const all = [5, 250, 999, 1000, 2500, 2590, 73_480, 99_990, 100_000, 1_234_567].map(short);
    const right = ["5", "250", "999", "1k", "2.5k", "2.5k", "73.4k", "99.9k", "100k", "1234k"];
    expect(all).toEqual(right);
  });
});
