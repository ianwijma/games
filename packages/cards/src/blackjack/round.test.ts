import { expect, test } from "vitest";
import { about, edgeOf, type Profile, sweep } from "../draw/round";
import { CARD } from "../motion/card";
import type { Spot } from "../motion/move";
import { chairOf, ROUND, roundPlaces } from "./round";
import { createShow, handId } from "./show";
import { bet, choose, deal, handOf, openTable, RULES, seatOf, sit, viewOf } from "./table";

const { abs, cos, hypot, max, min, PI, sin } = Math;
const seatsOf = (many: number) => Array.from({ length: many }, (_, k) => k);
interface At {
  x: number;
  z: number;
}
/** The corners of a card on the table, one after the other. */
const corners = ({ x, z, turn = 0, size = 1 }: Spot): At[] =>
  (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([a, b]) => {
    const [px, pz] = [(a * CARD.width * size) / 2, (b * CARD.long * size) / 2];
    return { x: x + px * cos(turn) + pz * sin(turn), z: z + pz * cos(turn) - px * sin(turn) };
  });
/** Do two cards lie on each other? They do not when there is a line between them. */
function touch(one: Spot, other: Spot): boolean {
  const [a, b] = [corners(one), corners(other)];
  return [one, other].every(({ turn = 0 }) =>
    [turn, turn + PI / 2].every((way) => {
      const far = (all: At[]) => all.map(({ x, z }) => x * cos(way) - z * sin(way));
      const [p, q] = [far(a), far(b)];
      return max(...p) > min(...q) && max(...q) > min(...p);
    }),
  );
}

test("who comes after you sits at your left hand, whoever looks", () => {
  expect(seatsOf(5).map((s) => chairOf(0, seatsOf(5), s))).toEqual([0, -1, -2, 2, 1]);
  for (const many of [2, 3, 4, 5, 7]) {
    const seats = seatsOf(many);
    for (const own of [...seats, null]) {
      const chairs = seats.map((s) => chairOf(own, seats, s));
      expect(new Set(chairs).size).toBe(many);
      for (const [k, chair] of chairs.entries()) {
        const next = chairs[(k + 1) % many] as number;
        // One further to the left, or all the way round to the right.
        expect((chair - next + many) % many).toBe(1 % many);
      }
      if (own !== null) expect(chairs[own]).toBe(0);
    }
  }
});

test("everything lies on the cloth, and on a phone in the picture", () => {
  for (const tall of [false, true]) {
    for (const many of [1, 2, 3, 4, 5]) {
      const seats = seatsOf(many);
      const places = roundPlaces(tall)(0, seats);
      for (const seat of seats) {
        for (const hands of [1, 2]) {
          for (let hand = 0; hand < hands; hand++) {
            const all = [2, 3, 4, 5, 6].flatMap((n) =>
              seatsOf(n).map((k) => places.card(seat, hand, hands, k, n)),
            );
            for (const { x, z } of [...all.flatMap(corners), places.bet(seat, hand, hands)]) {
              expect(z).toBeGreaterThan(ROUND.back);
              expect(hypot(x, max(0, z - ROUND.middle))).toBeLessThan(ROUND.half);
              if (tall) expect(abs(x)).toBeLessThan(18.2);
            }
          }
        }
      }
    }
  }
});

test("nobody's cards lie on those of somebody else, also when everybody splits", () => {
  for (const tall of [false, true]) {
    const seats = seatsOf(5);
    const places = roundPlaces(tall)(0, seats);
    for (const hands of [1, 2]) {
      const cards = seats.map((seat) =>
        seatsOf(hands).flatMap((hand) =>
          [2, 3, 4].flatMap((n) => seatsOf(n).map((k) => places.card(seat, hand, hands, k, n))),
        ),
      );
      const dealer = [2, 3, 4].flatMap((n) => seatsOf(n).map((k) => places.dealer(k, n)));
      const all = [...cards, dealer];
      for (const [k, own] of all.entries()) {
        for (const others of all.slice(k + 1)) {
          for (const a of own) for (const b of others) expect(touch(a, b)).toBe(false);
        }
      }
    }
  }
});

test("a bet lies closest to who made it, with their cards behind it and turned to them", () => {
  const seats = seatsOf(5);
  const places = roundPlaces(false)(2, seats);
  const far = ({ x, z }: Spot) => hypot(x, z - ROUND.middle);
  for (const seat of seats) {
    const [stake, card] = [places.bet(seat, 0, 1), places.card(seat, 0, 1, 0, 1)];
    expect(far(stake)).toBeGreaterThan(far(card) + 5);
    // The foot of the card looks away from the dealer.
    const [turn, l] = [card.turn ?? 0, far(card)];
    expect(sin(turn)).toBeCloseTo(card.x / l, 5);
    expect(cos(turn)).toBeCloseTo((card.z - ROUND.middle) / l, 5);
  }
});

test("a round with five at the official table ends with every card at its place", () => {
  let seed = 5;
  const dice = {
    int(n: number) {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    },
  };
  const seats = seatsOf(5);
  const layout = roundPlaces(false);
  const [places, table] = [layout(0, seats), openTable(RULES, dice)];
  const show = createShow(0, undefined, undefined, layout);
  for (const seat of seats) sit(table, seat);
  show.rest(viewOf(table), 0);
  for (const seat of seats) bet(table, seat, 25);
  let now = show.next(viewOf(table), 1);
  deal(table, RULES, dice);
  now = show.next(viewOf(table), now + 1);
  let doubled = 0;
  for (const seat of seats) {
    while (table.phase === "turn") {
      const own = seatOf(table, seat);
      if (!own || !handOf(own)) break;
      const may = own.hands[0]?.cards.length === 2;
      choose(table, RULES, seat, may ? "double" : "stand", dice);
      if (may) doubled++;
      if (table.phase === "turn") now = show.next(viewOf(table), now + 1);
    }
  }
  expect(doubled).toBeGreaterThan(2);
  const view = viewOf(table);
  const turned = createShow(0, undefined, undefined, layout);
  turned.rest(view, now + 1);
  const lie = turned.at(now + 2).filter((t) => t.kind === "card");
  for (const { seat, hands } of view.seats) {
    for (const [n, hand] of hands.entries()) {
      for (const [k, face] of hand.cards.entries()) {
        const spot = places.card(seat, n, hands.length, k, hand.cards.length);
        const near = lie.filter(
          ({ face: f, pose }) => f === face && hypot(pose.x - spot.x, pose.z - spot.z) < 0.4,
        );
        expect(near.length, handId(seat, n)).toBeGreaterThan(0);
        // The one card of a double lies across for who sits there, not for who looks.
        const across = hand.doubled && k === hand.cards.length - 1 ? PI / 2 : 0;
        const way = (spot.turn ?? 0) + across;
        expect(near.some(({ pose }) => abs(pose.turn - way) < 0.1)).toBe(true);
      }
    }
  }
});

test("a rail and a cup are closed to the outside: every triangle looks the way it should", () => {
  const rail: Profile = [
    [0, 0],
    [1, 2],
    [3, 2],
    [4, 0],
  ];
  const skin = { kind: "plain", colour: "#ffffff" } as const;
  for (const line of [edgeOf(ROUND, 12), about(3, 4, 12)]) {
    for (const smooth of [false, true]) {
      const { points, triangles } = sweep(line, rail, skin, smooth);
      const at = (i: number): number[] => {
        const first = (triangles[i] as number) * 6;
        return points.slice(first, first + 6);
      };
      let seen = 0;
      for (let i = 0; i < triangles.length; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
        const side = (p: number[], q: number[]) => [0, 1, 2].map((k) => (q[k] ?? 0) - (p[k] ?? 0));
        const [[e0 = 0, e1 = 0, e2 = 0], [f0 = 0, f1 = 0, f2 = 0]] = [side(a, b), side(a, c)];
        const way = [e1 * f2 - e2 * f1, e2 * f0 - e0 * f2, e0 * f1 - e1 * f0];
        // In the middle of a cup two points are the same.
        if (hypot(...way) < 1e-6) continue;
        seen++;
        const out = way.reduce((sum, w, k) => sum + w * ((a[k + 3] ?? 0) + (b[k + 3] ?? 0)), 0);
        expect(out).toBeGreaterThan(0);
      }
      expect(seen).toBeGreaterThan(30);
    }
  }
});
