/** The race of the tin crooks for real money: that it is fair whatever somebody does, and that no dollar comes or goes. */
import { asSeen, chancesNow, everybody, TICK } from "@games/race";
import { describe, expect, test, vi } from "vitest";
import { Rng } from "../map/num";
import {
  AGAIN,
  CHIP,
  Crooks,
  GATE,
  GO,
  jumpTo,
  leastOf,
  MOVE,
  mostOn,
  priceOf,
  raceOf,
  says,
  TAKE,
  taps,
  tricksFor,
  UNDO,
  worthOf,
} from "./crooks";
import type { CrooksView, Way } from "./crooksview";
import { FREE, House } from "./house";

vi.setConfig({ testTimeout: 60_000 });
const STEP = 1 / 30;
const RICH = 1e9;
/** A machine with so many people at it, and the wallet of each of them. */
function machine(way: Way, seed: number, seats = 1) {
  const house = new House(way === "jump" ? 2 : 1, FREE);
  const game = new Crooks(way, house, new Rng(seed, 5));
  const cash = Array.from({ length: seats }, () => 0);
  for (let s = 0; s < seats; s++) game.sit(s);
  const see = (seat = 0) => game.view(seat) as CrooksView;
  const ask = (seat: number, what: number, much = 0) => {
    const costs = game.ask(seat, what, much, RICH);
    cash[seat] = (cash[seat] ?? 0) - costs;
    return costs;
  };
  const runs = (seconds: number) => {
    for (let k = Math.round(seconds / STEP); k > 0; k--) {
      for (const { seat, much } of game.step(STEP)) cash[seat] = (cash[seat] ?? 0) + much;
    }
  };
  /** The tick on the screen, the race as they see it, and the chances. */
  const now = (seat = 0) => {
    const view = see(seat);
    const tick = Math.max(0, Math.floor((view.since ?? 0) / TICK));
    const seen = asSeen(raceOf(view), tick);
    return { view, tick, seen, chances: seen.first ? [] : chancesNow(seen) };
  };
  return { house, game, cash, see, ask, runs, now };
}
type Machine = ReturnType<typeof machine>;
/** One whole race. `does`: what somebody does at every tick of it. */
function race(m: Machine, who: number, chip: number, does?: (tick: number) => void) {
  expect(m.ask(0, says(CHIP + who), chip)).toBe(chip);
  m.ask(0, says(GO));
  m.runs(GATE + STEP * 2);
  for (let tick = 0; m.see().phase === "race"; tick++) {
    does?.(tick);
    m.runs(TICK);
  }
}
/** Somebody that a small chip fits on, another one every time. */
function pick(m: Machine, k: number): number {
  const { view, chances } = m.now();
  const [least = 1] = view.chips;
  const all = everybody.filter((who) => mostOn(chances[who] ?? 0, view) >= least);
  return all[k % all.length] as number;
}

describe("betting", () => {
  test("a bet lies on one crook, moves along, and comes back", () => {
    const m = machine("jump", 3);
    const [least = 1] = m.see().chips;
    const [a, b] = [pick(m, 0), pick(m, 1)];
    expect(m.ask(0, says(CHIP + a), least)).toBe(least);
    expect(m.see()).toMatchObject({ who: a, put: least, phase: "bet" });
    m.ask(0, says(MOVE + b));
    expect(m.see()).toMatchObject({ who: b, put: least });
    expect(m.ask(0, says(UNDO))).toBe(-least);
    expect(m.see().put).toBe(0);
    // Nothing on it: then nobody runs.
    m.ask(0, says(GO));
    m.runs(20);
    expect(m.see().phase).toBe("bet");
    expect(m.cash[0]).toBe(0);
  });
  test("a chip that does not exist, that somebody does not have, or that is too much, is refused", () => {
    const m = machine("jump", 4);
    const { chips, most } = m.see();
    const who = pick(m, 0);
    expect(m.game.ask(0, says(CHIP + who), 7, RICH)).toBe(0);
    expect(m.game.ask(0, says(CHIP + who), chips[1] as number, 1)).toBe(0);
    for (let k = 0; k < 40; k++) m.ask(0, says(CHIP + who), chips[0]);
    expect(m.see().put).toBeLessThanOrEqual(most);
    // A ticket never pays more than there is in the safe.
    const { chances, view } = m.now();
    expect(view.put / (chances[who] as number)).toBeLessThanOrEqual(view.pays);
  });
  test("with friends the clock runs, and the same bet again is one tap", () => {
    const m = machine("jump", 9, 2);
    const [least = 1] = m.see().chips;
    m.ask(0, says(CHIP + pick(m, 0)), least);
    expect(m.see(1).left).toBeGreaterThan(11);
    m.runs(12.2);
    expect(m.see().phase).toBe("race");
    // Who bet nothing only looks.
    expect(m.see(1).ticket).toBeNull();
    m.runs(60);
    expect(m.see().phase).toBe("bet");
    const { again } = m.see();
    if (again) expect(m.ask(0, says(AGAIN), again.much)).toBe(again.much);
  });
});

describe("while they run", () => {
  test("nobody can know more than what is on the screen: only a few ticks are drawn ahead", () => {
    const m = machine("jump", 6);
    race(m, pick(m, 0), m.see().chips[0] as number, () => {
      const { view, tick } = m.now();
      if (raceOf(view).first === null) expect(view.luck.length / 4).toBeLessThanOrEqual(tick + 5);
    });
  });
  test("jumping over costs nothing, and pays what stood on the button", () => {
    const m = machine("jump", 12);
    let jumped = 0;
    race(m, pick(m, 0), m.see().chips[0] as number, (tick) => {
      const { view, chances } = m.now();
      const { ticket } = view;
      if (tick % 6 !== 3 || !ticket || chances.length === 0) return;
      const to = ((ticket.who ?? 0) + 1) % everybody.length;
      const pays = jumpTo(ticket, to, chances, view.pays);
      const before = m.cash[0];
      m.ask(0, taps(tick, to));
      expect(m.cash[0]).toBe(before);
      const after = m.see().ticket;
      if (pays === null) expect(after).toEqual(ticket);
      else {
        expect(after?.pays).toBeCloseTo(pays, 6);
        expect(after?.who).toBe(to);
        jumped++;
      }
    });
    expect(jumped).toBeGreaterThan(1);
  });
  test("a tap that comes very late still counts, but only for a price of a moment ago", () => {
    // A page that is behind, one that lies about long ago, and one that claims to know what comes.
    for (const [k, claims] of [-3, -4, -9, 2, 5].entries()) {
      const m = machine("jump", 12 + k);
      race(m, pick(m, 0), m.see().chips[0] as number, (tick) => {
        const { view } = m.now();
        if (tick !== 12 || !view.ticket || raceOf(view).first) return;
        const then = chancesNow(asSeen(raceOf(view), tick - 3));
        m.ask(0, taps(tick + claims, TAKE));
        expect(m.see()).toMatchObject({
          over: true,
          won: Math.round(worthOf(view.ticket, then)),
        });
      });
    }
  });
  test("who takes their money has it at once, and only once", () => {
    const m = machine("jump", 21);
    const [least = 1] = m.see().chips;
    race(m, pick(m, 2), least, (tick) => {
      const { view, chances } = m.now();
      if (tick !== 8 || !view.ticket) return;
      const worth = Math.round(worthOf(view.ticket, chances));
      m.ask(0, taps(tick, TAKE));
      m.ask(0, taps(tick, TAKE));
      m.runs(STEP);
      expect(m.cash[0]).toBe(worth - least);
      expect(m.see()).toMatchObject({ over: true, won: worth });
    });
    const end = m.cash[0];
    m.runs(2);
    expect(m.cash[0]).toBe(end);
    expect(m.house.won).toBe(-(end as number));
  });
  test("a trick costs what it is worth, never more than what stood on the button, and there are only so many", () => {
    const m = machine("tricks", 31);
    const [least = 1] = m.see().chips;
    const own = pick(m, 1);
    let done = 0;
    race(m, own, least, (tick) => {
      const { view, seen } = m.now();
      if (tick % 5 !== 4) return;
      const at = tick % 2 === 0 ? own : (own + 1) % everybody.length;
      const price = priceOf(seen, at, own, view.all, leastOf(view.chips));
      if (price === null) return;
      expect(m.ask(0, taps(tick, at), price - 1)).toBe(0);
      const costs = m.ask(0, taps(tick, at), price + 50);
      expect(costs).toBe(view.tricks > 0 ? price : 0);
      if (costs > 0) done++;
    });
    expect(done).toBe(tricksFor(1));
  });
  test("a trick adds exactly what it costs, also when a friend has much more on that crook", () => {
    const m = machine("tricks", 5, 2);
    const seen: Record<string, number> = {};
    for (let k = 0; k < 9; k++) {
      while (m.see().phase !== "bet") m.runs(1);
      const own = pick(m, k);
      const [least = 1] = m.see().chips;
      for (let c = 0; c < 4; c++) m.ask(1, says(CHIP + own), least);
      m.ask(1, says(GO));
      race(m, own, least, (tick) => {
        const { view, chances, seen: before } = m.now();
        const down = before.ticks.at(-1)?.[own]?.down ?? 0;
        // In one race of three they save it for when their own lies there.
        if (k % 3 === 2 ? down === 0 : tick % 9 !== 3) return;
        const lane = k % 3 === 1 ? (own + 1) % everybody.length : own;
        const price = priceOf(before, lane, own, view.all, leastOf(view.chips));
        if (price === null || m.ask(0, taps(tick, lane), price) === 0) return;
        // The race goes on from this very moment with the trick in it: so nothing can happen in between that makes it a bargain.
        const after = chancesNow(asSeen(raceOf(m.see()), tick));
        const more = everybody.reduce(
          (sum, who) =>
            sum + (view.all[who] as number) * ((after[who] as number) - (chances[who] as number)),
          0,
        );
        expect(price).toBe(Math.max(leastOf(view.chips), Math.round(more)));
        const kind = lane !== own ? "banana" : down > 0 ? "lies" : "runs";
        seen[kind] = (seen[kind] ?? 0) + 1;
      });
    }
    expect(Object.keys(seen).sort()).toEqual(["banana", "lies", "runs"]);
  });
  test("in a race with tricks nobody sees who the others bet on", () => {
    const m = machine("tricks", 8, 2);
    const [least = 1] = m.see().chips;
    for (const s of [0, 1]) {
      m.ask(s, says(CHIP + pick(m, s)), least);
      m.ask(s, says(GO));
    }
    expect(m.see(0).others[0]?.who).toBeNull();
    m.runs(5);
    expect(m.see(0).others[0]?.who).toBeNull();
    while (m.see().phase === "race") m.runs(1);
    expect(m.see(0).others[0]?.who).not.toBeNull();
  });
  test("whoever leaves halfway takes exactly what their ticket is worth", () => {
    const m = machine("jump", 17);
    const [least = 1] = m.see().chips;
    m.ask(0, says(CHIP + pick(m, 0)), least);
    m.ask(0, says(GO));
    m.runs(GATE + 5);
    const { view, chances } = m.now();
    const worth = Math.round(worthOf(view.ticket as NonNullable<typeof view.ticket>, chances));
    expect(m.game.owed(0)).toBe(worth);
    expect(m.game.leave(0)).toBe(worth);
    expect(m.house.won).toBe(least - worth);
  });
});

/** What comes back for a dollar, and how sure that is. */
function backs(way: Way, races: number, plays: (m: Machine, tick: number) => void) {
  let [put, got, squares] = [0, 0, 0];
  const m = machine(way, 77);
  const chip = m.see().chips[1] as number;
  for (let k = 0; k < races; k++) {
    while (m.see().phase !== "bet") m.runs(1);
    const { view, chances } = m.now();
    const all = everybody.filter((who) => mostOn(chances[who] ?? 0, view) >= chip);
    const before = m.cash[0] as number;
    race(m, all[k % all.length] as number, chip, (tick) => plays(m, tick));
    const { put: cost } = m.see();
    const back = (m.cash[0] as number) - before + cost;
    [put, got, squares] = [put + cost, got + back, squares + (back - cost) ** 2];
  }
  // Not a dollar is lost on the way.
  expect(m.house.won).toBe(-(m.cash[0] as number));
  return { back: got / put, sure: Math.sqrt(squares) / put };
}
/** Enough to see a mistake such as a price of the wrong moment. `CROOKS=3000` looks closer, in a few minutes. */
const MANY = Number(process.env.CROOKS ?? 30);
describe("the house keeps nothing", () => {
  test("for who only bets, and for who always jumps to the best one", () => {
    const stays = backs("jump", MANY, () => {});
    expect(Math.abs(stays.back - 1)).toBeLessThan(3 * stays.sure);
    const jumps = backs("jump", MANY, (m, tick) => {
      if (tick % 7 !== 5) return;
      const { chances } = m.now();
      if (chances.length > 0) m.ask(0, taps(tick, chances.indexOf(Math.max(...chances))));
    });
    expect(Math.abs(jumps.back - 1)).toBeLessThan(3 * jumps.sure);
  }, 60_000);
  test("for who throws every banana at who is in front, and winds up their own", () => {
    const tricks = backs("tricks", MANY, (m, tick) => {
      if (tick % 9 !== 6) return;
      const { view, chances, seen } = m.now();
      if (view.who === null || chances.length === 0) return;
      const best = chances.indexOf(Math.max(...chances));
      const at = tick % 2 === 0 ? view.who : best;
      const price = priceOf(seen, at, view.who, view.all, leastOf(view.chips));
      if (price !== null) m.ask(0, taps(tick, at), price);
    });
    expect(Math.abs(tricks.back - 1)).toBeLessThan(3 * tricks.sure);
  }, 60_000);
});
