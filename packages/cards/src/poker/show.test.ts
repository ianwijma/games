/** The show of a poker table: everything comes where it belongs, and nothing tells a secret. */
import { describe, expect, test } from "vitest";
import type { Dice } from "../cards";
import { createPokerShow, type PokerPiece, type PokerShow } from "./show";
import {
  alive,
  clearPoker,
  dealPoker,
  openPoker,
  type PokerChoice,
  type PokerTable,
  pick,
  pokerSeat,
  pokerView,
  showCards,
  sitDown,
} from "./table";

const luck = (seed: number): Dice => {
  let s = seed;
  return {
    int(below) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * below);
    },
  };
};
function sits(many: number, seed = 1): PokerTable {
  const table = openPoker();
  for (let k = 0; k < many; k++) sitDown(table, k);
  dealPoker(table, [...Array(many).keys()], 5, luck(seed));
  return table;
}
/** A page for everybody at the table. `see`: they get the table as it is, and time goes by. */
function pages(table: PokerTable, seats: readonly (number | null)[]) {
  const empty = openPoker();
  for (const { seat } of table.seats) sitDown(empty, seat);
  const shows = seats.map((seat) => {
    const show = createPokerShow(seat);
    show.rest(pokerView(empty, seat), 0);
    return show;
  });
  return {
    shows,
    see(now: number) {
      for (const [k, seat] of seats.entries()) shows[k]?.next(pokerView(table, seat), now);
      return Math.max(...shows.map((s) => s.until));
    },
  };
}
const isOver = (table: PokerTable) => table.phase === "show";
const asks = (table: PokerTable) => table.seats.filter((s) => s.asked && s.choice === null);
const all = (table: PokerTable, what: PokerChoice) => {
  for (const s of asks(table)) pick(table, s.seat, what);
};
const cards = (show: PokerShow, now: number) => show.at(now).filter((p) => p.kind === "card");
const round = (v: number) => Math.round(v * 1000) / 1000;
/** What a camera would see: no names, and only the faces that are not face down. */
const seen = (all_: readonly PokerPiece[]) =>
  all_.map(({ kind, face, pose }) => {
    const up = kind !== "card" || Math.cos(pose.roll) > 0 || pose.peel > 0;
    return [kind, up ? face : -1, ...Object.values(pose).map(round)].join();
  });

describe("a hand on the page", () => {
  test("yours lie open for you, and those of others do not", () => {
    const table = sits(4);
    const { shows, see } = pages(table, [1]);
    const end = see(1);
    const show = shows[0] as PokerShow;
    const open = cards(show, end).filter((c) => c.face >= 0);
    expect(open.map((c) => c.face).sort()).toEqual([...(pokerSeat(table, 1)?.cards ?? [])].sort());
    expect(open.every((c) => c.pose.roll === 0)).toBe(true);
    expect(show.seat(1, end).cards).toHaveLength(2);
    expect(show.seat(0, end)).toMatchObject({ did: "thinks", cards: [] });
    expect(show.table(end)).toMatchObject({ pot: 20, board: [] });
  });

  test("step by step: what you read is what the rules say, and the chips are where they belong", () => {
    for (let seed = 1; seed < 40; seed++) {
      const dice = luck(seed * 31);
      const many = 2 + (seed % 5);
      const table = sits(many, seed);
      const { shows, see } = pages(table, [0, null]);
      let now = see(0) + 0.1;
      while (!isOver(table)) {
        const [next] = asks(table);
        if (!next) break;
        const roll = dice.int(8);
        const choice = roll === 0 ? "out" : roll < 6 ? "stay" : "double";
        // Whoever cannot double any more stays.
        if (pick(table, next.seat, choice) === null) pick(table, next.seat, "stay");
        now = see(now) + 0.1;
        for (const show of shows) {
          expect(show.table(now).board).toEqual(table.board);
          for (const s of table.seats) {
            const { did } = show.seat(s.seat, now);
            if (s.out) expect(did).toBe("out");
            else if (!isOver(table)) {
              expect(did).toBe(s.choice ? "chose" : s.asked ? "thinks" : "double");
            } else expect(did).toBe(s.got > 0 ? "won" : "lost");
          }
        }
      }
      for (const show of shows) {
        expect(show.table(now).told).toBe(true);
        const left = alive(table).length === 0;
        expect(show.table(now).pot).toBe(left ? table.left : 0);
        expect(show.at(now).some((p) => p.kind === "chip")).toBe(left);
        // The five cards, two for everybody who is still in it, and yours. And the deck.
        const mine = show === shows[0] && pokerSeat(table, 0)?.out ? 2 : 0;
        expect(cards(show, now)).toHaveLength(
          7 + table.board.length + alive(table).length * 2 + mine,
        );
      }
    }
  });

  test("a new hand takes everything away, and what nobody won stays", () => {
    const table = sits(3);
    const { shows, see } = pages(table, [0]);
    const show = shows[0] as PokerShow;
    let now = see(0);
    all(table, "out");
    now = see(now) + 0.1;
    expect(show.table(now)).toMatchObject({ pot: 15, told: true });
    clearPoker(table);
    now = see(now) + 0.1;
    expect(cards(show, now + 1)).toHaveLength(7);
    dealPoker(table, [0, 1, 2], 5, luck(2));
    now = see(now) + 0.1;
    expect(show.table(now)).toMatchObject({ pot: 30, told: false });
    expect(show.at(now).filter((p) => p.kind === "chip")).toHaveLength(6);
  });

  test("a page that missed some, or was loaded again, ends the same", () => {
    const table = sits(4, 5);
    const { shows, see } = pages(table, [0]);
    see(0);
    for (const _ of [1, 2, 3]) all(table, "stay");
    expect(table.phase).toBe("show");
    const now = see(5) + 1;
    const again = createPokerShow(0);
    again.rest(pokerView(table, 0), now);
    const [one, two] = [shows[0] as PokerShow, again];
    for (const s of [0, 1, 2, 3]) expect(two.seat(s, now)).toEqual(one.seat(s, now));
    expect(two.table(now)).toEqual(one.table(now));
    const faces = (show: PokerShow) =>
      cards(show, now)
        .map((c) => c.face)
        .sort((a, b) => a - b);
    expect(faces(two)).toEqual(faces(one));
    expect(two.heard(now - 0.001, now + 10)).toEqual([]);
  });

  test("somebody shows a bluff afterwards", () => {
    const table = sits(3);
    const { shows, see } = pages(table, [0]);
    let now = see(0);
    pick(table, 1, "double");
    all(table, "stay");
    all(table, "out");
    now = see(now) + 0.1;
    const show = shows[0] as PokerShow;
    // 15 before the cards, a double of 10, and two who stayed for 5.
    expect(show.seat(1, now)).toMatchObject({ did: "won", cards: [], got: 35 });
    showCards(table, 1);
    showCards(table, 2);
    now = see(now) + 0.1;
    for (const s of [1, 2]) expect(show.seat(s, now).cards).toEqual(pokerSeat(table, s)?.cards);
  });

  test("all in: first all hands open, and only then the rest of the cards comes", () => {
    const table = openPoker();
    for (const k of [0, 1, 2]) sitDown(table, k);
    const { shows, see } = pages(table, [0, null]);
    const has = [15, 200, 200];
    dealPoker(table, [0, 1, 2], 10, luck(4), (s) => has[s] as number);
    let now = see(0) + 0.1;
    pick(table, 0, "stay", 5);
    pick(table, 1, "stay", 190);
    pick(table, 2, "out", 190);
    expect(table).toMatchObject({ phase: "show", ran: 0 });
    const end = see(now);
    for (const show of shows) {
      const moments = Array.from({ length: 200 }, (_, k) => now + ((end - now) * k) / 199);
      const opened = moments.find((t) => show.seat(1, t).cards.length === 2) as number;
      const came = moments.find((t) => show.table(t).board.length > 0) as number;
      expect(opened).toBeLessThan(came);
      expect(show.table(end).board).toEqual(table.board);
      expect(show.seat(0, came)).toMatchObject({ did: "all" });
      expect(show.seat(2, came)).toMatchObject({ did: "out" });
      expect(show.at(end + 1).some((p) => p.kind === "chip")).toBe(false);
    }
    now = end;
    // Who came later sees the same end.
    const late = createPokerShow(null);
    late.rest(pokerView(table, null), now);
    expect(late.seat(0, now)).toEqual((shows[1] as PokerShow).seat(0, now + 1));
  });

  test("in a hand that teaches, all cards lie open from the beginning", () => {
    const table = sits(3, 8);
    for (const s of table.seats) s.open = true;
    const { shows, see } = pages(table, [0]);
    const show = shows[0] as PokerShow;
    let now = see(0) + 0.1;
    expect(show.ready).toBeLessThanOrEqual(now);
    for (const s of table.seats) expect(show.seat(s.seat, now).cards).toEqual(s.cards);
    for (const _ of [1, 2, 3]) {
      all(table, "stay");
      now = see(now) + 0.1;
    }
    expect(show.table(now).told).toBe(true);
    expect(cards(show, now).filter((c) => c.face >= 0 && c.pose.roll === 0)).toHaveLength(11);
  });

  test("the same view twice moves nothing", () => {
    const table = sits(4, 6);
    const { shows, see } = pages(table, [0]);
    const show = shows[0] as PokerShow;
    let now = see(0) + 0.1;
    const still = () => {
      const before = [show.until, show.heard(now, now + 100)];
      see(now);
      expect([show.until, show.heard(now, now + 100)]).toEqual(before);
    };
    still();
    for (const what of ["double", "stay", "stay", "out"] as const) {
      const [next] = asks(table);
      if (next) pick(table, next.seat, what);
      now = see(now) + 0.1;
      still();
    }
    while (!isOver(table)) all(table, "stay");
    now = see(now) + 0.1;
    still();
    clearPoker(table);
    see(now);
    // Also while the cards are still on their way out.
    still();
  });

  test("with a finger: they wait until you lift them", () => {
    const table = sits(2);
    const show = createPokerShow(0, { lift: true });
    const end = show.next(pokerView(table, 0), 0) + 0.5;
    expect(show.waits(end)).toBe(true);
    expect(show.seat(0, end).cards).toEqual([]);
    const lifted = show.at(end, 0.5).filter((p) => p.pose.peel > 0);
    expect(lifted).toHaveLength(2);
    show.look(end);
    expect(show.waits(end + 1)).toBe(false);
    expect(show.seat(0, end + 1).cards).toHaveLength(2);
  });
});

describe("nothing tells a secret", () => {
  /** Two worlds that differ in one thing. Everybody else has to see and hear the same in both. */
  const worlds = (
    make: (which: 0 | 1) => PokerTable,
    does: (t: PokerTable, which: 0 | 1) => void,
  ) =>
    ([0, 1] as const).map((which) => {
      const table = make(which);
      const { shows, see } = pages(table, [0, 1, 2, null]);
      const from = see(0) + 0.1;
      does(table, which);
      see(from);
      return { shows, from };
    });

  test("a choice: not in what you see, what you hear or how long it takes, also on their own phone", () => {
    for (const [a, b] of [
      ["out", "double"],
      ["out", "stay"],
      ["stay", "double"],
    ] as const) {
      const [one, two] = worlds(
        () => sits(4, 3),
        (t, which) => pick(t, 1, which ? a : b),
      ) as [ReturnType<typeof worlds>[0], ReturnType<typeof worlds>[0]];
      for (const [k, show] of one.shows.entries()) {
        const other = two.shows[k] as PokerShow;
        expect(show.until).toBe(other.until);
        for (let t = one.from; t < show.until + 1; t += 0.05) {
          expect(seen(show.at(t))).toEqual(seen(other.at(t)));
          expect(show.heard(t, t + 0.05)).toEqual(other.heard(t, t + 0.05));
          expect(show.seat(1, t)).toEqual(other.seat(1, t));
        }
      }
    }
  });

  test("your cards: how long everything takes, and what is heard, never depends on them", () => {
    const heard = (own: number[]) => {
      const table = sits(3, 4);
      (pokerSeat(table, 1) as { cards: number[] }).cards = own;
      const { shows, see } = pages(table, [0, 1, 2]);
      let now = see(0);
      const out = [now];
      for (const _ of [1, 2]) {
        all(table, "stay");
        now = see(now);
        out.push(now);
      }
      return { out, sounds: shows.map((s) => s.heard(0, now)) };
    };
    // Four of a kind on their hand, or nothing at all.
    const { board } = (() => {
      const t = sits(3, 4);
      for (const _ of [1, 2]) all(t, "stay");
      return t;
    })();
    const same = board[0] as number;
    const pair = [(same + 13) % 52, (same + 26) % 52];
    expect(heard(pair)).toEqual(heard([1, 19]));
  });

  test("friends beside each other hear the same at the same moment", () => {
    for (let seed = 1; seed < 20; seed++) {
      const table = sits(4, seed);
      const { shows, see } = pages(table, [0, 1, 2, 3]);
      let now = see(0);
      const until = () => new Set(shows.map((s) => round(s.until))).size;
      expect(until()).toBe(1);
      while (!isOver(table)) {
        pick(table, asks(table)[0]?.seat as number, seed % 3 ? "stay" : "double");
        const from = now;
        now = see(now);
        expect(until()).toBe(1);
        // At the end all cards are open, and yours do not have to be turned over for you.
        if (isOver(table)) break;
        const what = shows.map((s) =>
          s
            .heard(from, now)
            .map((h) => `${h.what} ${round(h.after)}`)
            .sort(),
        );
        for (const each of what) expect(each).toEqual(what[0]);
      }
    }
  });
});
