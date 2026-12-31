/** What the poker table says: who has the pot, what stands under a name, and that no word tells what is still hidden. */
import { priceOf } from "@games/cards/poker";
import { describe, expect, test } from "vitest";
import { FREE, House } from "../../casino/house";
import { entryOf, IN, Poker, STAY } from "../../casino/poker";
import { GUESTS } from "../../casino/pokerguests";
import type { PokerView } from "../../casino/pokerview";
import { Rng } from "../../map/num";
import {
  costText,
  doubledText,
  endText,
  foreseePick,
  handOf,
  hasWon,
  nameAt,
  underName,
  withSeats,
} from "./words";

const FRIENDS = [{ id: "b", name: "Samantha" }];
/** Hands that somebody stayed in until the end, as both pages see them. */
function ends(seed: number): PokerView[] {
  const table = new Poker(new House(1, FREE), new Rng(seed, 3), 1);
  for (const seat of [0, 1]) table.sit(seat);
  const mates: [number, string][] = [
    [1, "b"],
    [0, "a"],
  ];
  const view = (seat: number) =>
    ({ ...table.view(seat), sum: 0, mates: [mates[seat]] }) as unknown as PokerView;
  for (const seat of [0, 1]) table.ask(seat, IN, entryOf(view(seat), 5000), 5000);
  for (let k = 0; k < 20 && view(0).cards.phase !== "show"; k++) {
    for (const seat of [0, 1]) {
      const price = priceOf(view(seat).cards, seat, "stay", 5000);
      if (price !== null) table.ask(seat, STAY, price, 5000);
    }
  }
  return [view(0), view(1)];
}
const HANDS = Array.from({ length: 60 }, (_, k) => ends(k + 1));

describe("who has the pot", () => {
  test("it always says something, and it fits on one line of a phone", () => {
    for (const both of HANDS) {
      for (const view of both) {
        const text = endText(view, FRIENDS);
        expect(text.length, text).toBeGreaterThan(5);
        // 336 px wide on the smallest phone, where a letter is about 9 px.
        expect(text.length, text).toBeLessThan(46);
      }
    }
  });
  test("who won reads what they won, and the other who it was", () => {
    const won = HANDS.map(([a, b]) => [a, b] as [PokerView, PokerView]).filter(([a]) => hasWon(a));
    expect(won.length).toBeGreaterThan(5);
    for (const [a, b] of won) {
      const own = a.cards.seats.find((s) => s.seat === 0);
      expect(endText(a, FRIENDS)).toContain(`+$${(own?.got ?? 0) - (own?.put ?? 0)}`);
      if (b.cards.seats.filter((s) => s.got > 0).length === 1) {
        expect(endText(b, [{ id: "a", name: "Jo" }])).toMatch(/^Jo/);
      }
    }
  });
});

test("a friend has their own name, and a guest that of the house", () => {
  const [view] = HANDS[0] as [PokerView];
  expect(nameAt(view, FRIENDS, 1)).toBe("Samantha");
  for (const [seat, who] of view.guests) {
    expect(nameAt(view, FRIENDS, seat)).toBe(GUESTS[who]?.name);
  }
});

describe("under a name", () => {
  const seat = (more = {}) => ({
    ...{ seat: 1, plays: true, out: false, all: false, cards: [], choice: null, under: null },
    ...{ asked: true, doubled: false, put: 20, got: 0, back: 0, open: false, chose: true, ...more },
  });
  const said = (did: Parameters<typeof underName>[1]["did"], more = {}) =>
    ({ did, got: 0, cards: [], ...more }) as unknown as Parameters<typeof underName>[1];
  test("who put their cup down is ready, whatever is under it", () => {
    expect(underName(seat(), said("chose"), [])).toBe("ready");
    expect(underName(seat({ doubled: true }), said("chose"), [])).toBe("ready");
    expect(underName(seat({ out: true }), said("chose"), [])).toBe("ready");
  });
  test("what they have, only when their cards lie open and three are on the table", () => {
    const pair = { cards: [0, 13] };
    expect(underName(seat(), said("stay", pair), [])).toBe("stays");
    expect(underName(seat(), said("stay", pair), [2, 18, 33])).toMatch(/pair/i);
    expect(underName(seat(), said("stay"), [2, 18, 33])).toBe("stays");
    expect(underName(seat(), said("won", { got: 100 }), [])).toBe("+$80");
  });
  test("who does not play looks on, and before the first hand nobody does anything", () => {
    expect(underName(seat({ plays: false }), said(""), [])).toBe("looks on");
    expect(underName(seat({ plays: false }), said(""), [], true)).toBe("");
  });
});

test("the picture keeps its seats when somebody comes or goes in the middle of a hand", () => {
  const [view] = HANDS[0] as [PokerView];
  const { seats } = withSeats(view.cards, [0, 1, 5]);
  expect(seats.map((s) => s.seat)).toEqual([0, 1, 5]);
  expect(seats[2]).toMatchObject({ plays: false, put: 0 });
});

test("their own cup goes down at once, and only when somebody asked them", () => {
  const table = new Poker(new House(1, FREE), new Rng(1, 3), 1);
  table.sit(0);
  const cards = () => (table.view(0) as PokerView).cards;
  expect(foreseePick(cards(), 0, "stay").seats.find((s) => s.seat === 0)?.choice).toBeNull();
  table.ask(0, IN, entryOf(table.view(0) as PokerView, 5000), 5000);
  const next = foreseePick(cards(), 0, "double").seats;
  expect(next.find((s) => s.seat === 0)).toMatchObject({ choice: "double", chose: true });
  // Of the others nothing changes.
  expect(next.filter((s) => s.seat !== 0)).toEqual(cards().seats.filter((s) => s.seat !== 0));
});

test("what a hand costs, and what somebody has", () => {
  expect(costText(5)).toBe("In for $5. A hand costs $75 at most");
  expect(handOf([-1, -1], [1, 2, 3])).toBe("");
  expect(handOf([0], [])).toBe("");
  const [view] = HANDS[0] as [PokerView];
  const doubled = (...who: number[]): PokerView => ({
    ...view,
    cards: {
      ...view.cards,
      seats: view.cards.seats.map((s) => ({ ...s, doubled: who.includes(s.seat) })),
    },
  });
  expect(doubledText(doubled(1), FRIENDS)).toBe("Samantha doubled. Follow, or go?");
  expect(doubledText(doubled(1, ...view.guests.map(([s]) => s)), FRIENDS)).toMatch(/^3 of them/);
});
