/** What a machine and a table in a casino sound like. */
import { describe, expect, test } from "vitest";
import { TURNS } from "../casino/slots";
import type { TableView } from "../casino/table";
import type { Hear, Speaker } from "./mixer";
import { Tables } from "./tables";

const sits = { sum: 0, mates: [] };
type Of<G> = Extract<TableView, { game: G }>;
const machine = (more: Partial<Of<"slots">>): TableView => ({
  ...{ game: "slots", ...sits, bets: [1, 5], safe: 100, round: 0, reels: [0, 0, 0] },
  ...{ bet: 5, won: 0, ...more },
});
const cards = (dealer: number[], own: number[], more: Partial<Of<"blackjack">> = {}): TableView => {
  const hand = { seat: 1, bet: 10, cards: own, done: false, outcome: null, got: 0 };
  const chips = { chips: [5], most: 100, seat: 1, ready: true, last: 0, left: null };
  const phase = "play" as Of<"blackjack">["phase"];
  return { game: "blackjack", ...sits, round: 3, phase, ...chips, dealer, hands: [hand], ...more };
};

/** What they hear in so many seconds. `steps`: what lies on the table from when on. */
function hears(until: number, ...steps: (readonly [at: number, table: TableView | null])[]) {
  const played: { name: string; at: number }[] = [];
  let now = 0;
  const out: Speaker = {
    play: (name: string, _how?: Hear) => void played.push({ name, at: now }),
    keep: () => {},
  };
  const tables = new Tables(out);
  let table: TableView | null = null;
  for (; now < until; now += 1 / 60) {
    for (const [at, next] of steps) if (now >= at) table = next;
    tables.listen(table, now);
  }
  return played;
}
const names = (all: { name: string }[]) => all.map((p) => p.name);

describe("in a casino", () => {
  test("sitting down is no sound, whatever lies there already", () => {
    expect(hears(1, [0, machine({ round: 7, won: 50 })])).toEqual([]);
    expect(hears(1, [0, cards([1, 2], [3, 4])])).toEqual([]);
  });
  test("a pull: the reels turn, and only when they stand still they hear what they won", () => {
    const all = hears(5, [0, machine({})], [0.5, machine({ round: 1, won: 50 })]);
    expect(names(all).filter((n) => n === "reel").length).toBeGreaterThan(20);
    const win = all.find((p) => p.name === "win");
    expect(win?.at).toBeGreaterThan(0.5 + TURNS);
    expect(all.filter((p) => p.name === "reel").every((p) => p.at < 0.5 + TURNS)).toBe(true);
    // Their own bet back is no reason for a party.
    const less = hears(5, [0, machine({})], [0.5, machine({ round: 1, won: 5 })]);
    expect(names(less)).toContain("coin");
    expect(names(less)).not.toContain("win");
  });
  test("every card is heard by itself", () => {
    const all = hears(2, [0, cards([1], [2])], [0.2, cards([1, 5], [2, 3])]);
    expect(names(all)).toEqual(["card", "card"]);
    expect((all[1]?.at ?? 0) - (all[0]?.at ?? 0)).toBeGreaterThan(0.08);
  });
  test("who gets up hears no more of it", () => {
    const all = hears(5, [0, machine({})], [0.5, machine({ round: 1, won: 50 })], [1, null]);
    expect(names(all)).not.toContain("win");
  });
});
