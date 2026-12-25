/**
 * A table where everybody bets at the same time, and one result decides for all of them. What there is to bet on, and how the
 * result is drawn, is in `boards.ts`. Pure.
 */
import type { Rng } from "../map/index";
import { BOARDS, type Board, type BoardName } from "./boards";
import type { House } from "./house";
import type { Game, Own, Paid, View } from "./table";

/** What somebody can ask for. From `FIELD` on it is a chip on a field: the first one, the second one, and so on. */
export const [UNDO, GO, AGAIN, FIELD] = [0, 1, 2, 10] as const;
/** - bet: chips go on the table. shows: no more bets, everybody sees the result come. paid: who got what. */
export type BoardPhase = "bet" | "shows" | "paid";
/** Seconds to bet with friends, and to look at what everybody got. */
export const BOARD_BETS = 12;
const LOOKS = 3;
/** On so many different fields one player can bet, and so many results stay on the sign. */
const [SPREAD, SIGN] = [10, 8];

/** So many dollars on a field. */
export type Stake = [field: number, much: number];
interface Bettor {
  /** Every chip by itself, in the order they went down, so the last one can come back. */
  chips: Stake[];
  /** What they had the last time, for "Again". */
  last: Stake[];
  ready: boolean;
  /** They were in this round, and what comes back for them, with their own bets in it. */
  plays: boolean;
  won: number;
}
export interface BoardView extends View {
  game: BoardName;
  round: number;
  phase: BoardPhase;
  /** Seconds left to bet. Null: nobody is in a hurry. */
  left: number | null;
  chips: readonly number[];
  /** The most on something simple. Of a field: see `Board.part`. */
  most: number;
  mine: Stake[];
  others: { seat: number; bets: Stake[]; won: number; ready: boolean }[];
  /** What came out. Empty as long as they can still bet. */
  result: number[];
  /** The results before this one, the newest first. */
  before: number[][];
  ready: boolean;
  /** Dollars of the same bets as the last time, or 0. */
  again: number;
  /** What came back for them in this round, with their own bets in it. */
  won: number;
  plays: boolean;
}

const total = (all: readonly Stake[]) => all.reduce((sum, [, much]) => sum + much, 0);
/** Together, by field. */
function heaps(all: readonly Stake[]): Stake[] {
  const sums = new Map<number, number>();
  for (const [f, much] of all) sums.set(f, (sums.get(f) ?? 0) + much);
  return [...sums];
}
/** The most on one field: never less than the smallest chip. */
export function mostOn(
  board: Board,
  field: number,
  most: number,
  chips: readonly number[],
): number {
  return Math.max(chips[0] ?? 1, Math.floor(most * board.part(field)));
}

export class BoardGame implements Game {
  private readonly bettors = new Map<number, Bettor>();
  private phase: BoardPhase = "bet";
  private left = BOARD_BETS;
  private round = 0;
  private result: number[] = [];
  private readonly before: number[][] = [];
  private readonly board: Board;
  constructor(
    private readonly name: BoardName,
    private readonly house: House,
    private readonly rng: Rng,
  ) {
    this.board = BOARDS[name];
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) this.before.push(this.board.draw(rng));
  }
  private at(seat: number): Bettor {
    const old = this.bettors.get(seat);
    if (old) return old;
    const own = { chips: [], last: [], ready: false, plays: false, won: 0 };
    this.bettors.set(seat, own);
    return own;
  }
  private get alone(): boolean {
    return this.bettors.size < 2;
  }
  sit(seat: number) {
    this.at(seat);
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const b = this.at(seat);
    if (this.phase !== "bet") return 0;
    if (what === UNDO) {
      const [, back] = b.chips.pop() ?? [0, 0];
      b.ready = false;
      return -back;
    }
    if (what === GO) {
      if (b.chips.length > 0) b.ready = true;
      return 0;
    }
    if (b.ready) return 0;
    if (what === AGAIN) {
      const costs = total(b.last);
      if (b.chips.length > 0 || costs === 0 || costs !== much || costs > cash) return 0;
      this.begins();
      b.chips = b.last.map(([f, m]) => [f, m]);
      return costs;
    }
    return this.puts(b, what - FIELD, much, cash) ? much : 0;
  }
  /** One more chip on this field. */
  private puts(b: Bettor, field: number, much: number, cash: number): boolean {
    const { house, board } = this;
    if (!board.fields[field] || !house.chips.includes(much) || much > cash) return false;
    if (house.purse < 1) return false;
    const now = heaps(b.chips);
    const there = now.find(([f]) => f === field)?.[1] ?? 0;
    if (there === 0 && now.length >= SPREAD) return false;
    if (there + much > mostOn(board, field, house.most, house.chips)) return false;
    this.begins();
    b.chips.push([field, much]);
    return true;
  }
  /** The first chip starts the clock for all of them. */
  private begins() {
    if (![...this.bettors.values()].some((b) => b.chips.length > 0)) this.left = BOARD_BETS;
  }

  step(dt: number): Paid[] {
    if (this.phase === "bet") {
      const all = [...this.bettors.values()];
      if (!all.some((b) => b.chips.length > 0)) return [];
      if (!this.alone) this.left -= dt;
      if (this.left <= 0 || all.every((b) => b.ready)) this.close();
      return [];
    }
    this.left -= dt;
    if (this.left > 0) return [];
    if (this.phase === "paid") {
      this.clear();
      return [];
    }
    [this.phase, this.left] = ["paid", LOOKS];
    return [...this.bettors].flatMap(([seat, b]) =>
      b.plays && b.won > 0 ? [{ seat, much: b.won, bet: total(b.chips) }] : [],
    );
  }
  /** No more bets. What comes is drawn now, and nobody can change a thing any more. */
  private close() {
    const { board, house, rng } = this;
    this.round++;
    this.result = board.draw(rng);
    const all = [...this.bettors.values()];
    for (const b of all) {
      b.plays = b.chips.length > 0;
      b.won = 0;
      if (b.plays) b.last = heaps(b.chips);
      house.gets(total(b.chips));
    }
    const worth = (b: Bettor, part: (w: number) => number) =>
      b.chips.reduce((sum, [f, much]) => sum + much * part(board.worth(f, this.result)), 0);
    // Out of the purse at once. Their own bets come back first, and they share the rest when there is too little for all.
    for (const b of all) b.won = house.gives(worth(b, (w) => Math.min(1, w)));
    const more = all.map((b) => Math.floor(worth(b, (w) => Math.max(0, w - 1)) + 1e-6));
    const asks = more.reduce((sum, m) => sum + m, 0);
    const share = Math.min(1, house.purse / Math.max(1, asks));
    for (const [k, b] of all.entries()) b.won += house.gives(Math.floor((more[k] ?? 0) * share));
    [this.phase, this.left] = ["shows", board.shows];
  }
  private clear() {
    this.before.unshift(this.result);
    this.before.length = SIGN;
    this.result = [];
    for (const b of this.bettors.values()) {
      Object.assign(b, { chips: [], ready: false, plays: false, won: 0 });
    }
    [this.phase, this.left] = ["bet", BOARD_BETS];
  }

  /** Until "no more bets" their chips. After that what they won: it is decided, they only did not see it yet. */
  owed(seat: number): number {
    const b = this.bettors.get(seat);
    if (!b) return 0;
    return this.phase === "bet" ? total(b.chips) : this.phase === "shows" ? b.won : 0;
  }
  leave(seat: number): number {
    const much = this.owed(seat);
    this.bettors.delete(seat);
    return much;
  }
  view(seat: number): Own<BoardView> {
    const { phase, house, round, result, before } = this;
    const own = this.at(seat);
    const waits = phase === "bet" && !this.alone && this.left < BOARD_BETS;
    const others = [...this.bettors]
      .filter(([n]) => n !== seat)
      .sort(([p], [q]) => p - q)
      .map(([n, b]) => ({
        ...{ seat: n, bets: heaps(b.chips), ready: b.ready },
        won: phase === "paid" ? b.won : 0,
      }));
    return {
      ...{ game: this.name, round, phase, left: waits ? Math.max(0, this.left) : null },
      ...{ chips: house.chips, most: house.most, mine: heaps(own.chips), others },
      ...{ result: [...result], before: before.slice(0, SIGN), ready: own.ready },
      again: own.chips.length === 0 ? total(own.last) : 0,
      ...{ won: phase === "paid" ? own.won : 0, plays: own.plays },
    };
  }
}
