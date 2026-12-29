/** What a page shows: everything ends where it belongs, and it never says more than what lies open. */
import { describe, expect, test } from "vitest";
import { type Dice, HIDDEN } from "../cards";
import { countOf } from "./count";
import { bestChoice } from "./odds";
import { placesFor } from "./places";
import { createShow, DEALER, handId, PACE, turnTime } from "./show";
import {
  bet,
  type Choice,
  choose,
  clear,
  deal,
  handOf,
  openTable,
  RULES,
  seatOf,
  sit,
  type Table,
  viewOf,
} from "./table";

function dice(seed: number): Dice {
  let s = seed;
  return {
    int(below) {
      s = (s * 48271) % 2147483647;
      return s % below;
    },
  };
}
const luck = dice(77);

function table(seats: number, cards: number[] = []): Table {
  const own = openTable(RULES, luck);
  for (let k = 0; k < seats; k++) sit(own, k);
  own.shoe.cards.push(...[...cards].reverse());
  return own;
}
const [TWO, FIVE, SIX, EIGHT, NINE, TEN, KING] = [1, 4, 5, 7, 8, 9, 12] as const;

describe("a round alone", () => {
  const own = table(1, [TEN, SIX, TWO, KING, FIVE, NINE]);
  const show = createShow(0);
  show.rest(viewOf(own), 0);
  bet(own, 0, 30);
  const betDone = show.next(viewOf(own), 1);
  deal(own, RULES, luck);
  const dealt = show.next(viewOf(own), betDone);

  test("a bet of 30 is two chips, and the cards come one after the other", () => {
    expect(show.at(betDone).filter((t) => t.kind === "chip")).toHaveLength(2);
    expect(dealt - betDone).toBeGreaterThan(3 * PACE.deal);
    expect(dealt - betDone).toBeLessThan(1.3);
    const cards = show.at(dealt).filter((t) => t.kind === "card");
    expect(cards.map((c) => c.face).sort((a, b) => a - b)).toEqual([HIDDEN, TWO, SIX, TEN]);
  });
  test("you read a card when it lies there, not before", () => {
    expect(show.said("0.0", betDone + 0.1).cards).toEqual([]);
    expect(show.said("0.0", dealt).cards).toEqual([TEN, TWO]);
    expect(show.said(DEALER, dealt).cards).toEqual([SIX]);
  });
  test("the dealer has 16 and you have 12: that card takes its time", () => {
    choose(own, RULES, 0, "stand", luck);
    expect(own.dealer).toEqual([SIX, KING, FIVE]);
    const done = show.next(viewOf(own), dealt + 1);
    expect(done - dealt).toBeGreaterThan(turnTime(0.9));
    let most = 0;
    for (let t = dealt; t < done; t += 0.05) most = Math.max(most, show.hush(t));
    expect(most).toBeGreaterThan(0.85);
    expect(show.hush(done)).toBe(0);
    expect(show.said("0.0", done).outcome).toBe("lost");
    expect(show.said(DEALER, done).cards).toEqual([SIX, KING, FIVE]);
    // The chips are gone.
    expect(show.at(done + 0.1).filter((t) => t.kind === "chip")).toHaveLength(0);
    clear(own);
    const empty = show.next(viewOf(own), done + 1);
    expect(show.at(empty + 0.1)).toEqual([]);
    expect(show.said("0.0", empty).cards).toEqual([]);
  });
});

test("bet and deal in one tap: the chips are there before the cards are", () => {
  const own = table(1);
  const show = createShow(0);
  show.next(viewOf(own), 0);
  bet(own, 0, 25);
  deal(own, RULES, luck);
  const done = show.next(viewOf(own), 1);
  expect(done).toBeLessThan(2.6);
  const chips = show.at(1.45).filter((t) => t.kind === "chip");
  expect(chips).toHaveLength(1);
  // On the cloth, and at most it still wobbles a bit.
  expect(chips[0]?.pose.y).toBeLessThan(0.2);
});

test("over 21: you hear it at once, and the chips do not wait", () => {
  const own = table(2, [TEN, TEN, SIX, SIX, TWO, TEN, KING]);
  const show = createShow(0);
  for (const k of [0, 1]) bet(own, k, 5);
  deal(own, RULES, luck);
  const dealt = show.next(viewOf(own), 0);
  // Yours are close by, and bigger there than those of a friend.
  const yours = (t: number) =>
    show.at(t).filter(({ kind, pose }) => kind === "chip" && pose.z > 5 && pose.size > 0.8);
  expect(yours(dealt)).toHaveLength(1);
  choose(own, RULES, 0, "hit", luck);
  expect(own.phase).toBe("turn");
  const done = show.next(viewOf(own), dealt);
  expect(show.said("0.0", done)).toEqual({ cards: [TEN, SIX, KING], outcome: "lost" });
  expect(show.at(done + 0.1).filter((t) => t.kind === "chip")).toHaveLength(1);
  // And they do not come back with the next view.
  choose(own, RULES, 1, "stand", luck);
  const end = show.next(viewOf(own), done + 1);
  for (let t = done + 1; t < end + 0.1; t += 0.05) expect(yours(t)).toEqual([]);
});

test("a split: two hands beside each other, with chips each", () => {
  const own = table(1, [EIGHT, SIX, EIGHT, TEN, TWO, NINE]);
  const show = createShow(0);
  bet(own, 0, 5);
  deal(own, RULES, luck);
  const dealt = show.next(viewOf(own), 0);
  choose(own, RULES, 0, "split", luck);
  const done = show.next(viewOf(own), dealt);
  expect(show.said("0.0", done).cards).toEqual([EIGHT, TWO]);
  expect(show.said("0.1", done).cards).toEqual([EIGHT, NINE]);
  // What is yours lies on this half of the table: the first hand on the left, with its chips.
  const yours = show.at(done).filter((t) => t.pose.z > 0);
  const lies = (on: (x: number) => boolean) =>
    yours.filter((t) => on(t.pose.x)).map((t) => [t.kind, t.face]);
  expect(lies((x) => x < 0)).toHaveLength(3);
  expect(lies((x) => x < 0)).toEqual(
    expect.arrayContaining([
      ["card", EIGHT],
      ["card", TWO],
      ["chip", 5],
    ]),
  );
  expect(lies((x) => x > 0)).toHaveLength(3);
  expect(lies((x) => x > 0)).toEqual(
    expect.arrayContaining([
      ["card", EIGHT],
      ["card", NINE],
      ["chip", 5],
    ]),
  );
});

test.each([1, 3, 5])("200 rounds with %i: what lies there is what the rules say", (seats) => {
  const fate = dice(seats * 1009);
  const own = openTable(RULES, fate);
  for (let k = 0; k < seats; k++) sit(own, k);
  const show = createShow(0);
  let now = 0;
  /** Now and then a page misses a view, or gets the next one while things still move. */
  const sees = () => {
    if (fate.int(6) === 0) return;
    const until = show.next(viewOf(own), now);
    expect(until - now).toBeLessThan(25);
    // The same table once more, soon after: there is nothing new to show.
    const plans = show.heard(now, until + 1).length;
    expect(show.next(viewOf(own), now + 0.1)).toBe(until);
    expect(show.heard(now, until + 1)).toHaveLength(plans);
    now = fate.int(4) === 0 ? now + 0.2 : until;
  };
  for (let round = 0; round < 200; round++) {
    for (let k = 0; k < seats; k++) if (fate.int(5) > 0 || k === 0) bet(own, k, 1 + fate.int(140));
    sees();
    deal(own, RULES, fate);
    sees();
    for (let k = 0; k < seats; k++) {
      for (let hand = handOf(seatOf(own, k)); hand; hand = handOf(seatOf(own, k))) {
        const wild: Choice[] = ["hit", "stand", "double", "split"];
        const what = fate.int(3) ? bestChoice(hand, own.dealer[0] ?? 0, RULES) : wild[fate.int(4)];
        choose(own, RULES, k, what ?? "stand", fate);
        sees();
      }
    }
    expect(own.phase).toBe("paid");
    now = Math.max(now, show.next(viewOf(own), now));
    expect(show.said(DEALER, now).cards).toEqual(own.dealer);
    for (const { seat, hands } of own.seats) {
      for (const [n, hand] of hands.entries()) {
        const said = show.said(handId(seat, n), now);
        expect(said).toEqual({ cards: hand.cards, outcome: hand.outcome });
        if (countOf(said.cards).sum > 21) expect(said.outcome).toBe("lost");
      }
    }
    const shown = show.at(now + 0.5);
    expect(shown.filter((t) => t.kind === "chip")).toEqual([]);
    const all = [...own.dealer, ...own.seats.flatMap((s) => s.hands.flatMap((h) => h.cards))];
    expect(shown.map((t) => t.face).sort()).toEqual(all.sort());
    clear(own);
    sees();
  }
});

test("a very big bet is a stack that fits, and it grows only when there is more on it", () => {
  const own = table(1);
  const show = createShow(0);
  bet(own, 0, 123_456);
  const done = show.next(viewOf(own), 0);
  const chips = () => show.at(done + 5).filter((t) => t.kind === "chip").length;
  const first = chips();
  expect(first).toBeLessThanOrEqual(14);
  show.next(viewOf(own), done + 1);
  expect(chips()).toBe(first);
});

test("a dealer with both cards open: nothing is hidden, and nothing is turned over", () => {
  const rules = { ...RULES, open: true, draws: false };
  const own = table(1, [TEN, SIX, TWO, KING, FIVE]);
  const show = createShow(0);
  bet(own, 0, 25);
  deal(own, rules, luck);
  const dealt = show.next(viewOf(own, rules), 0, rules);
  expect(show.said(DEALER, dealt).cards).toEqual([SIX, KING]);
  expect(show.at(dealt).some((t) => t.face === HIDDEN)).toBe(false);
  choose(own, rules, 0, "stand", luck);
  const done = show.next(viewOf(own, rules), dealt, rules);
  expect(show.said(DEALER, done).cards).toEqual([SIX, KING, FIVE]);
  // The third one hangs over it all, so that one is still slow.
  expect(done - dealt).toBeGreaterThan(turnTime(0.9));
});

test("the first chip after a round stays where it is, also when the same table comes again", () => {
  const own = table(1, [TEN, NINE, KING, EIGHT]);
  const show = createShow(0);
  bet(own, 0, 25);
  deal(own, RULES, luck);
  choose(own, RULES, 0, "stand", luck);
  const done = show.next(viewOf(own), 0);
  clear(own);
  bet(own, 0, 25);
  // The page lays it down at once. The answer of the host comes while the old cards still leave.
  show.next(viewOf(own), done + 1);
  const planned = show.heard(done + 1, done + 9);
  show.next(viewOf(own), done + 1.1);
  expect(show.heard(done + 1, done + 9)).toEqual(planned);
  for (let t = done + 1.6; t < done + 4; t += 0.05) {
    const chips = show.at(t).filter((c) => c.kind === "chip");
    expect(chips).toHaveLength(1);
    expect(chips[0]?.pose.z).toBeLessThan(5);
  }
});

test("after a reload everything lies there, without a sound", () => {
  const own = table(3);
  for (let k = 0; k < 3; k++) bet(own, k, 35);
  deal(own, RULES, luck);
  const [moved, lies] = [createShow(1), createShow(1)];
  const done = moved.next(viewOf(own), 100) + 1;
  lies.rest(viewOf(own), 100);
  expect(lies.at(100).length).toBe(moved.at(done).length);
  // On the same places too, but for the bit that nobody lays them down exactly alike.
  const [there, came] = [lies.at(100), moved.at(done)];
  for (const [k, { kind, face, pose }] of there.entries()) {
    const other = came[k];
    expect([kind, face]).toEqual([other?.kind, other?.face]);
    expect(Math.abs(pose.x - (other?.pose.x ?? 99))).toBeLessThan(0.3);
    expect(Math.abs(pose.z - (other?.pose.z ?? 99))).toBeLessThan(0.3);
  }
  expect(lies.heard(100, 200)).toEqual([]);
  expect(lies.said("1.0", 100)).toEqual(moved.said("1.0", done));
});

test("everything fits on the table, with one friend or with six", () => {
  for (const many of [1, 2, 3, 4, 5, 7]) {
    const seats = Array.from({ length: many }, (_, k) => k);
    const places = placesFor(0, seats);
    for (const seat of seats) {
      for (const hands of [1, 2]) {
        for (let n = 2; n <= 6; n++) {
          for (let k = 0; k < n; k++) {
            const { x, size = 1 } = places.card(seat, hands - 1, hands, k, n);
            expect(Math.abs(x) + 3.15 * size).toBeLessThan(18.2);
          }
        }
      }
    }
  }
});
