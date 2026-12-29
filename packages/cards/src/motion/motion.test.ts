/** Things move without jumps, never go through the table, and end where they have to lie. */
import { describe, expect, test } from "vitest";
import { CARD, shiftCard, slideCard, sweepCard, turnCard } from "./card";
import { CHIP, chipsFor, higher, pushChip, tossChip } from "./chip";
import { lie, type Move, PI, type Spot } from "./move";
import { onCard, onChip } from "./shape";

const SHOE: Spot = { x: 13, z: -20, turn: 0.6, faceDown: true };
const HERE: Spot = { x: -3, z: 17, turn: 0.02, size: 1.4 };
const DOWN: Spot = { x: 4, z: -14, turn: -PI, faceDown: true };

const CORNERS = [-0.5, 0, 0.5].flatMap((u) => [-0.5, -0.2, 0.2, 0.5].map((v) => [u, v] as const));
const cardPoints = (move: Move, s: number) => CORNERS.map(([u, v]) => onCard(move.at(s), u, v, 1));
/** Round the bottom of a chip. */
const RIM = Array.from({ length: 12 }, (_, k) => (k * PI) / 6).map(
  (a) => [CHIP.radius * Math.cos(a), -CHIP.thick / 2, CHIP.radius * Math.sin(a)] as const,
);
const chipPoints = (move: Move, s: number) => RIM.map((p) => onChip(move.at(s), CHIP.thick, ...p));

const cards: [string, Move, Spot][] = [
  ["out of the shoe, face up", slideCard({ from: SHOE, to: HERE }), SHOE],
  ["out of the shoe, face down", slideCard({ from: SHOE, to: DOWN }), SHOE],
  ["turned over quickly", turnCard(DOWN, 0.4), DOWN],
  ["turned over slowly", turnCard(DOWN, 1.8, 1), DOWN],
  ["makes room", shiftCard(HERE, { ...HERE, x: 4 }), HERE],
  ["taken away", sweepCard(HERE, { x: -13, z: -20, faceDown: true }), HERE],
];
const chips: [string, Move, Spot][] = [
  ["on the cloth", tossChip({ from: { x: 5, z: 26 }, to: { x: 0, z: 8 } }), { x: 5, z: 26 }],
  ["on a stack", tossChip({ from: { x: 5, z: 26 }, to: { x: 0, z: 8, y: 1.32 } }), { x: 5, z: 26 }],
  ["pushed", pushChip({ x: 0, z: -20 }, { x: 0, z: 8 }, 6), { x: 0, z: -20 }],
];

describe.each([
  ...cards.map(([name, move, from]) => [`card: ${name}`, move, from, cardPoints] as const),
  ...chips.map(([name, move, from]) => [`chip: ${name}`, move, from, chipPoints] as const),
])("%s", (_, move, from, points) => {
  const steps = Array.from({ length: 241 }, (_, k) => (k / 240) * (move.lasts + 0.05));
  test("begins and ends where it has to", () => {
    const near = (a: number[], b: number[]) =>
      a.forEach((v, k) => {
        expect(v).toBeCloseTo(b[k] as number, 1);
      });
    const lies = (spot: Spot): Move => ({ ...move, at: () => lie(spot) });
    points(move, 0).forEach((p, k) => {
      near(p, points(lies(from), 0)[k] as number[]);
    });
    points(move, move.lasts + 0.5).forEach((p, k) => {
      near(p, points(lies(move.ends), 0)[k] as number[]);
    });
  });
  test("never goes through the table", () => {
    for (const s of steps) for (const [, y] of points(move, s)) expect(y).toBeGreaterThan(-0.12);
  });
  test("never jumps", () => {
    let last = points(move, 0);
    const step = (move.lasts + 0.05) / 240;
    for (const s of steps) {
      const now = points(move, s);
      now.forEach((p, k) => {
        const far = Math.hypot(...p.map((v, n) => v - ((last[k] as number[])[n] as number)));
        // Nothing on a table goes faster than five metres a second.
        expect(far).toBeLessThan(500 * step + 0.12);
      });
      last = now;
    }
  });
  test("is there in time", () => {
    expect(move.there).toBeLessThanOrEqual(move.lasts);
    for (const hit of move.hits) expect(hit.after).toBeLessThanOrEqual(move.lasts);
  });
});

test("a card keeps its size while it bends and is rolled over", () => {
  for (const move of [turnCard(DOWN, 1, 0.5), slideCard({ from: SHOE, to: DOWN })]) {
    for (let s = 0; s < move.lasts; s += 0.02) {
      const pose = move.at(s);
      let long = 0;
      for (let k = 0; k < 40; k++) {
        const a = onCard(pose, 0, -0.5 + k / 40, 0);
        const b = onCard(pose, 0, -0.5 + (k + 1) / 40, 0);
        long += Math.hypot(...a.map((v, n) => v - (b[n] as number)));
      }
      expect(long).toBeCloseTo(CARD.long, 0);
    }
  }
});

test("a card is picked up at the edge near you", () => {
  const pose = turnCard(DOWN, 1).at(0.35);
  const points = [-0.5, 0.5].map((v) => onCard(pose, 0, v, 0)).sort((a, b) => b[2] - a[2]);
  // It lies half turned round, so near you is the edge with v = -0.5. That one is in the air.
  expect(onCard(pose, 0, -0.5, 0)[1]).toBeGreaterThan(1);
  expect(onCard(pose, 0, 0.5, 0)[1]).toBeLessThan(0.2);
  expect(points).toHaveLength(2);
});

test("a tense card shows only its edge for most of the time", () => {
  const slow = turnCard(DOWN, 2, 1);
  expect(slow.at(1.2).peel).toBeLessThan(0.42);
  expect(slow.at(1.2).peel).toBeGreaterThan(0.3);
  expect(turnCard(DOWN, 2, 0).at(1.2).peel).toBeGreaterThan(0.45);
});

test("chips for an amount, the biggest at the bottom", () => {
  expect(chipsFor(136)).toEqual([100, 25, 5, 5, 1]);
  expect(chipsFor(0)).toEqual([]);
  expect(chipsFor(499999, 5)).toHaveLength(5);
  expect([higher(0), higher(12), higher(40)]).toEqual([1, 2, 2]);
});
