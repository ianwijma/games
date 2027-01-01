/** For the tests of three dice under a dome, `dome*.test.ts`: a table with people at it. */
import { Rng } from "../map/num";
import { type DomeTable, type DomeWay, sum, timed } from "./dome";
import { Liar } from "./domeliar";
import type { LiarView } from "./domeliarview";
import { OpenUp } from "./domeopen";
import type { OpenView } from "./domeopenview";
import { Streak } from "./domestreak";
import type { StreakView } from "./domestreakview";
import type { Paid } from "./game";
import { FREE, House, type Level } from "./house";
import type { DomeTableView } from "./table";


const WAYS = { liar: [Liar, 0], streak: [Streak, 1], open: [OpenUp, 2] } as const;
type Views = { liar: LiarView; streak: StreakView; open: OpenView };
/** A table in its own kind of house, where everybody begins with so many dollars on them. */
export function sits<W extends DomeWay>(way: W, many: number, seed = 1, cash = 1e6) {
  const [Kind, level] = WAYS[way];
  const house = new House(level as Level, FREE);
  const game: DomeTable = new Kind(house, new Rng(seed, 5, 71)) as never;
  const bags = Array.from({ length: many }, () => cash);
  for (let seat = 0; seat < many; seat++) game.sit(seat);
  const view = (seat = 0) => game.view(seat) as unknown as Views[W];
  const ask = (seat: number, what: number, much = 0) => {
    const costs = game.ask(seat, what, much, Math.floor(bags[seat] ?? 0));
    bags[seat] = (bags[seat] ?? 0) - costs;
    return costs;
  };
  /** About the dice that lie there now. */
  const now = (seat: number, what: number) =>
    ask(seat, timed(what, view(seat) as unknown as DomeTableView));
  const step = (seconds: number) => {
    const paid: Paid[] = [];
    for (let t = 0; t < seconds - 1e-9; t += 0.1) {
      for (const p of game.step(0.1)) {
        bags[p.seat] = (bags[p.seat] ?? 0) + p.much;
        paid.push(p);
      }
    }
    return paid;
  };
  const leaves = (seat: number) => {
    const much = game.leave(seat);
    bags[seat] = (bags[seat] ?? 0) + much;
    return much;
  };
  /** What everybody has together, with what the house won. */
  const all = () => sum(bags) + house.won;
  return { game, house, bags, view, ask, now, step, leaves, all };
}
export type Table = ReturnType<typeof sits>;
/** The dice that lie there: only the table knows them. */
export const eyesOf = (t: { game: DomeTable }) => (t.game as unknown as { eyes: number[] }).eyes;
