/** The two cloths and the chips on them: nothing overlaps, jumps, or stays behind. */
import { describe, expect, it } from "vitest";
import { FIELDS, RED } from "../roulette/bets";
import { luck } from "../roulette/exact";
import { CHIP, createChips, layChips, type Pile, type Stake, type TableOf } from "./chips";
import { type ClothPlan, HIGH_CLOTH, LOW_CLOTH } from "./cloth";

const CLOTHS: [string, ClothPlan][] = [
  ["high", HIGH_CLOTH],
  ["low", LOW_CLOTH],
];
/** What you tapped, or the biggest chips first and not too many of them. */
const pile: Pile = (much, own, taps) => {
  if (own && taps.length > 0 && taps.reduce((a, b) => a + b, 0) === much) return taps;
  const chips: number[] = [];
  let left = much;
  for (const value of [1000, 100, 50, 25, 10]) {
    for (; left >= value; left -= value) chips.push(value);
  }
  return chips.slice(0, own ? 8 : 4);
};
const at = (plan: ClothPlan): TableOf => ({ me: 0, plan, pile });
const MINE: Stake[] = [
  [RED, 60],
  [17, 35],
];
/** A full table: twenty of them, on one to five places each. */
function crowd(seed: number, much = 100): { bets: Stake[][] } {
  const dice = luck(seed);
  const int = (n: number) => Math.floor(dice() * n);
  const theirs = Array.from({ length: 19 }, () => {
    const fields = new Set(Array.from({ length: 1 + int(5) }, () => int(FIELDS.length)));
    return [...fields].map((f): Stake => [f, Math.ceil(much / fields.size / 10) * 10]);
  });
  return { bets: [MINE, ...theirs] };
}

describe.each(CLOTHS)("the %s cloth", (_, plan) => {
  const { boxes, places } = plan;
  it("has a place for every field, and no two over each other", () => {
    expect(boxes.length).toBe(FIELDS.length);
    let area = 0;
    for (const [k, a] of boxes.entries()) {
      area += (a.x1 - a.x0) * (a.z1 - a.z0);
      expect(Math.max(Math.abs(a.x0), Math.abs(a.x1))).toBeLessThanOrEqual(plan.x + 1e-9);
      expect(Math.max(Math.abs(a.z0), Math.abs(a.z1))).toBeLessThanOrEqual(plan.z + 1e-9);
      for (const b of boxes.slice(k + 1)) {
        const wide = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const deep = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
        expect(Math.min(wide, deep)).toBeLessThan(1e-9);
      }
    }
    // Beside the zero and the columns there is nothing, on both ends.
    expect(area).toBeGreaterThan(plan.x * plan.z * 4 * 0.94);
  });

  it("keeps every stack on its own field, also those of a crowd", () => {
    for (const [field, { own, others }] of places.entries()) {
      const { x0, x1, z0, z1 } = boxes[field] as (typeof boxes)[number];
      const all = [
        { ...own, r: CHIP.radius * plan.sizes.own },
        ...others.map((o) => ({ ...o, r: CHIP.radius * plan.sizes.others })),
      ];
      for (const [k, { x, z, r }] of all.entries()) {
        const over = Math.max(x0 - (x - r), x + r - x1, z0 - (z - r), z + r - z1);
        expect(over, FIELDS[field]?.says).toBeLessThan(0.1);
        for (const b of all.slice(k + 1)) {
          expect(Math.hypot(b.x - x, b.z - z), FIELDS[field]?.says).toBeGreaterThan(r + b.r - 0.1);
        }
      }
    }
  });

  it.each([100, 7430])(
    "has chips that lie on each other, never in each other, with $%i",
    (much) => {
      const lies = layChips(crowd(3, much), at(plan));
      expect(lies.length).toBeGreaterThan(40);
      expect(new Set(lies.map((c) => c.id)).size).toBe(lies.length);
      for (const [k, a] of lies.entries()) {
        for (const b of lies.slice(k + 1)) {
          const far = Math.hypot(a.spot.x - b.spot.x, a.spot.z - b.spot.z);
          if (far > 1) continue;
          const thick = CHIP.thick * Math.min(a.spot.size ?? 1, b.spot.size ?? 1);
          expect(Math.abs((a.spot.y ?? 0) - (b.spot.y ?? 0))).toBeGreaterThan(thick - 0.01);
        }
      }
    },
  );

  it("lets them go where they belong and nothing jumps, whatever happens in between", () => {
    const table = at(plan);
    const chips = createChips(table);
    const dice = luck(4);
    let now = 0;
    let last = new Map<string, { x: number; y: number; z: number }>();
    const run = (seconds: number) => {
      for (const until = now + seconds; now < until; now += 1 / 120) {
        const next = new Map(chips.at(now).map(({ id, pose }) => [id, pose]));
        for (const [id, p] of next) {
          const before = last.get(id);
          if (!before) continue;
          const far = Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z);
          expect(far, `${id} at ${now.toFixed(2)}`).toBeLessThan(8);
        }
        last = next;
      }
    };
    const cloth = crowd(5);
    chips.next(cloth, now);
    run(0.4);
    // Somebody changes their mind again and again, also while chips are still in the air.
    for (let k = 0; k < 12; k++) {
      const [field, much] = [Math.floor(dice() * 49), 10 * (1 + Math.floor(dice() * 9))];
      cloth.bets[0] = dice() < 0.5 ? [[field, much]] : [];
      chips.next(cloth, now);
      run(0.05 + dice() * 0.3);
    }
    run(3);
    const want = layChips(cloth, table);
    const there = new Map(chips.at(now).map(({ id, pose }) => [id, pose]));
    expect([...there.keys()].sort()).toEqual(want.map((c) => c.id).sort());
    for (const { id, spot } of want) {
      expect(there.get(id)?.x).toBeCloseTo(spot.x, 5);
      expect(there.get(id)?.z).toBeCloseTo(spot.z, 5);
      expect(there.get(id)?.y).toBeCloseTo(spot.y ?? 0, 5);
    }
    chips.settle((field) => field === RED, now);
    run(4);
    expect(chips.at(now)).toEqual([]);
  });
});

describe("chips", () => {
  it("are the ones that you chose", () => {
    const taps: Stake[] = [
      [RED, 25],
      [17, 10],
      [RED, 50],
    ];
    const cloth = { bets: [[[RED, 75] as Stake, [17, 10] as Stake]], taps };
    expect(layChips(cloth, at(LOW_CLOTH)).map((c) => c.worth)).toEqual([25, 50, 10]);
  });

  it("do not mind a stool where nobody sits", () => {
    const bets: Stake[][] = [];
    bets[2] = [[RED, 10]];
    expect(layChips({ bets }, at(LOW_CLOTH)).map((c) => c.seat)).toEqual([2]);
  });

  it("are not all heard at once when a whole table bets", () => {
    const chips = createChips(at(HIGH_CLOTH));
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
    const [a, b] = [createChips(at(LOW_CLOTH)), createChips(at(LOW_CLOTH))];
    for (const chips of [a, b]) chips.next(crowd(9), 0);
    expect(a.at(1.2)).toEqual(b.at(1.2));
  });
});
