/** What the baccarat table says and shows: never more than what lies open, always short, and what the tips claim is true. */
import { afterEdges, HIDDEN, LONGSIDE, SHORT } from "@games/cards/baccarat";
import { describe, expect, test } from "vitest";
import {
  AGAINST,
  BANK,
  BaccaratGame,
  type BaccaratView,
  bendAt,
  CARD,
  choiceFor,
  LOOKED,
  ON,
  STAY,
  TAKE,
  type Way,
} from "../../casino/baccarat";
import { FIELD, GO } from "../../casino/board";
import { FREE, House } from "../../casino/house";
import { Rng } from "../../map/index";
import { layOf, pilesOf } from "./lay";
import { type Now, newsFrom, newsNow, newsText } from "./news";
import { goodFor, lineOf, overOf, plateOf, totalOf } from "./words";

const NOBODY: ReadonlySet<string> = new Set();
/** Three of them play for a while. `each`: what every one of them sees, all the time. */
function plays(way: Way, each: (view: BaccaratView, seat: number) => void, steps = 5000, many = 3) {
  const game = new BaccaratGame(way, new House(2, FREE), new Rng(12, 3, 71));
  for (let seat = 0; seat < many; seat++) game.sit(seat);
  for (let k = 0; k < steps; k++) {
    const seat = k % many;
    const view = game.view(seat) as BaccaratView;
    each(view, seat);
    const ask = (what: number, much = 0) => game.ask(seat, what, much, 1e6);
    const { phase, bend } = view;
    if (phase === "bet" || phase === "dare") {
      ask(FIELD + ((k >> 3) % 2), view.chips[0]);
      if (k % 5 === 0) ask(GO);
    } else if (phase === "look") ask(LOOKED);
    else if (phase === "choose") ask(k % 4 < 2 ? CARD : STAY);
    else if (phase === "hold") ask(k % 3 ? ON : TAKE);
    else if (bend?.turner === seat) {
      const edge = bend.edges === 0 ? SHORT : (bend.edges & LONGSIDE) === 0 ? LONGSIDE : 0;
      ask(bendAt(bend.id, edge));
    }
    game.step(0.3);
  }
}
const says = (view: BaccaratView) =>
  lineOf(view, {
    nameAt: (seat) => ["Alexandra", "Mo", "Samantha"][seat] ?? "Kit",
    much: 0,
    waits: false,
  });

describe("what it says", () => {
  test("is short, and there is always something while somebody can do something", () => {
    for (const way of ["squeeze", "bank"] as const) {
      const all = new Set<string>();
      plays(way, (view) => {
        const line = says(view);
        all.add(line);
        expect(line.length, line).toBeLessThan(44);
        expect(line).not.toMatch(/undefined|null|NaN/);
        if (view.phase !== "show") expect(line, view.phase).not.toBe("");
      });
      expect(all.size).toBeGreaterThan(20);
    }
  });

  test("the end is what the cards say, with what it brought", () => {
    let seen = 0;
    plays("squeeze", (view) => {
      if (view.phase !== "told") return expect(plateOf(view)).toBeNull();
      seen++;
      const [a, b] = [totalOf(view, AGAINST) ?? 0, totalOf(view, BANK) ?? 0];
      const line = says(view);
      const who = a === b ? "Both have" : a > b ? "Player wins" : "Bank wins";
      expect(line.startsWith(who), line).toBe(true);
      expect(plateOf(view)?.text).toBe(a === b ? "Draw" : a > b ? "Player" : "Bank");
      const gain = view.got - view.put;
      if (gain !== 0) expect(line.includes(gain > 0 ? "+$" : "-$"), line).toBe(true);
    });
    expect(seen).toBeGreaterThan(40);
  });
});

describe("what it shows", () => {
  test("no number of your own cards before you have bent both of them open", () => {
    let dark = 0;
    plays("bank", (view, seat) => {
      const side = view.holder === seat ? BANK : view.leader === seat ? AGAINST : null;
      if (view.phase !== "look" || side === null || view.looked[side]) return;
      dark++;
      // This page knows them already.
      expect(view.hands[side].every(({ card }) => card !== HIDDEN)).toBe(true);
      expect(totalOf(view, side)).toBeNull();
      expect(overOf(view)).toBeNull();
      const { scene, hand } = layOf(view, NOBODY);
      const own = view.hands[side].map(({ id }) => `c${id}`);
      for (const card of scene.cards) expect(card.card).toBe(HIDDEN);
      // The first one is in your hand, and after it the second one.
      expect(hand).toMatchObject({ id: own[0], yours: true, known: true });
      expect(layOf(view, new Set([own[0] ?? ""])).hand?.id).toBe(own[1]);
      expect(layOf(view, new Set(own)).hand).toBeNull();
    });
    expect(dark).toBeGreaterThan(10);
  });

  test("every dollar on the table, once", () => {
    for (const way of ["squeeze", "bank"] as const) {
      plays(way, (view) => {
        const { phase, mine, others, pot, house } = view;
        if (phase === "told" || phase === "hold") return;
        const bets = [mine, ...others.map((o) => o.bet)];
        const lies = bets.reduce(
          (sum, bet) => sum + (bet && bet.took === null ? bet.much + (bet.more?.much ?? 0) : 0),
          0,
        );
        // The chips of the holder are the bank itself, as soon as they are in it.
        if (way === "bank" && phase === "bet") return;
        const against = phase === "dare" ? 0 : house;
        const all = pilesOf(view).reduce((sum, { much }) => sum + much, 0);
        expect(all, `${way} ${phase}`).toBe(way === "bank" ? lies + against + pot : lies);
      });
    }
  });

  test("which card you hope for: with 5 against 7 a 3 is a win, a 2 a draw, and a 5 is nothing", () => {
    const card = (n: number, id: number) => ({ id, card: n - 1 });
    const view = {
      ...{ way: "squeeze", phase: "bend", seat: 0, holder: 0, leader: null },
      hands: [
        [card(2, 1), card(3, 2), { id: 5, card: HIDDEN }],
        [card(3, 3), card(4, 4)],
      ],
      bend: { id: 5, turner: 0, edges: 0 },
      mine: { side: 0, much: 50, more: null, took: null },
    } as unknown as BaccaratView;
    const good = goodFor(view, afterEdges(5, 0));
    expect([1, 2, 3, 4, 5, 9, 0].map((w) => good?.get(w))).toEqual([
      ...(["lose", "tie", "win", "win", "lose", "lose", "lose"] as const),
    ]);
    // Only what is still possible.
    expect([...(goodFor(view, [4, 5])?.keys() ?? [])]).toEqual([4, 5]);
    expect(goodFor({ ...view, mine: null }, [4, 5])).toBeNull();
  });
});

describe("the tips", () => {
  const now: Now = {
    ...{ way: "squeeze" as const, bets: false, bends: false, chooses: false, holds: false },
    ...{ prices: false, sum: 0, over: null },
  };
  test("come one at a time, when it is there to do, and never again", () => {
    expect(newsNow([], { ...now, bets: true })).toBe("side");
    expect(newsNow([], { ...now, way: "bank", bets: true })).toBe("bank");
    expect(newsNow([], { ...now, bets: true, sum: 50 })).toBeNull();
    expect(newsNow([], { ...now, bends: true, prices: true })).toBe("bend");
    expect(newsNow(["bend"], { ...now, bends: true, prices: true })).toBe("price");
    expect(newsNow(["bend", "price"], { ...now, bends: true, prices: true })).toBeNull();
    expect(newsNow([], { ...now, bends: true, over: 1 })).toBe("count");
    expect(newsNow([], now)).toBeNull();
    expect(newsFrom('["bend","hack",3]')).toEqual(["bend"]);
    expect([newsFrom("{"), newsFrom(null), newsFrom("7")]).toEqual([[], [], []]);
  });
  test("say what is true: the last digit, and when one more card is better", () => {
    expect(newsText("count", { sum: 15, left: 5 })[1]).toContain("This is 15, so 5");
    const value = ({ win, tie }: { win: number; tie: number }) => win * 2 + tie;
    const right = { few: [0, 0], many: [0, 0] };
    plays("bank", (view) => {
      const choice = choiceFor(view);
      if (!choice || choice.has === 5) return;
      const own = choice.has < 5 ? right.few : right.many;
      own[1] = (own[1] ?? 0) + 1;
      const better = value(choice.card) >= value(choice.stay);
      if (better === choice.has < 5) own[0] = (own[0] ?? 0) + 1;
    });
    for (const [good = 0, all = 0] of Object.values(right)) {
      expect(all).toBeGreaterThan(20);
      expect(good / all).toBeGreaterThan(0.8);
    }
  });
});
