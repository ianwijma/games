/**
 * How often everybody wins, for a page that shows it while they play. It goes by what the table has shown, never by
 * what the page knows already, and it counts a bit for every picture, so a slow phone does not stutter.
 */
import type { Dice } from "../cards";
import { openOdds } from "./odds";
import type { SeatSaid, TableSaid } from "./show";
import type { PokerView } from "./table";

/** What has to be counted now: everybody who still plays, and the cards that somebody can know. */
export interface OddsQuestion {
  hand: number;
  seats: number[];
  /** In the order of the seats. Null: they hide them, so it may be any two. */
  hands: (number[] | null)[];
  board: number[];
}

/**
 * For who sits at `seat`. Null when there is nothing to say: they are out while the others still hide their cards,
 * or everybody can see who wins. Pure.
 */
export function oddsQuestion(
  table: PokerView,
  seat: number,
  hud: { seats: Partial<Record<number, SeatSaid>>; table: TableSaid },
): OddsQuestion | null {
  if (table.phase === "rest" || hud.table.told) return null;
  const alive = table.seats.filter((s) => s.plays && hud.seats[s.seat]?.did !== "out");
  const hands = alive.map((s) => {
    const cards = s.seat === seat ? s.cards : (hud.seats[s.seat]?.cards ?? []);
    return cards.length === 2 && cards.every((c) => c >= 0) ? [...cards] : null;
  });
  const open = hands.every((h) => h !== null);
  const mine = alive.findIndex((s) => s.seat === seat);
  if (alive.length < 2 || (!open && (mine < 0 || !hands[mine]))) return null;
  // The first three come together: one or two of them say nothing yet.
  const board = hud.table.board.length < 3 ? [] : [...hud.table.board];
  if (open && board.length === 5) return null;
  return { hand: table.hand, seats: alive.map((s) => s.seat), hands, board };
}

/** So long (ms) it may count for each picture. */
const WORKS = 4;

/**
 * Counts it, and tells how often everybody wins, in hundreds, by seat: only the one at `seat`, and the others when all
 * cards lie open. Or it would say something about cards that nobody can see. Gives back how to stop it.
 */
export function countOdds(
  { seats, hands, board }: OddsQuestion,
  seat: number,
  dice: Dice,
  tell: (often: Record<number, number>) => void,
): () => void {
  const odds = openOdds(hands, board, dice);
  const open = hands.every((h) => h !== null);
  let frame = 0;
  const work = () => {
    const until = performance.now() + WORKS;
    let done = false;
    while (!done && performance.now() < until) done = odds.more(10);
    if (!done) {
      frame = requestAnimationFrame(work);
      return;
    }
    const often = odds.often();
    const all = seats.map((s, k) => [s, often[k] ?? 0] as const);
    tell(Object.fromEntries(all.filter(([s]) => open || s === seat)));
  };
  frame = requestAnimationFrame(work);
  return () => cancelAnimationFrame(frame);
}
