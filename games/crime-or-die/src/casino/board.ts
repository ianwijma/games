/**
 * A table where everybody bets at the same time, and one result decides for all of them. What there is to bet on, and how the
 * result is drawn, is in `boards.ts`. Pure.
 */
import { seekSpin } from "@games/wheels";
import { PACE } from "@games/wheels/table";
import type { Rng } from "../map/index";
import {
  type Board,
  type BoardName,
  boardOf,
  type PanelName,
  type State,
  type Thrown,
} from "./boards";
import type { House } from "./house";
import type { Game, Own, Paid, View } from "./table";

/**
 * What somebody can ask for. `LATE`: a chip on what came out already, while nobody looks. From `FIELD` on it is a chip on a
 * field: the first one, the second one, and so on.
 */
export const [UNDO, GO, AGAIN, LATE, FIELD] = [0, 1, 2, 3, 10] as const;
/** - bet: chips go on the table. shows: no more bets, everybody sees the result come. paid: who got what. */
export type BoardPhase = "bet" | "shows" | "paid";
/** Seconds to bet with friends, and between two throws, when most of the bets stay where they are. */
export const [BOARD_BETS, BETWEEN] = [12, 7] as const;
/** Seconds to look at what everybody got, and at a throw that decided nothing. And so many more when the dealer looks away. */
const [LOOKS, GLANCE, SLOW] = [3, 1.6, 2.5] as const;
/** On so many different fields one player can bet, and so many results stay on the sign. */
export const SPREAD = 10;
const SIGN = 8;
/** A real ball has to be looked for: so many are tried in one step. It is found long before it leaves the rim. */
const TRIES = 2;
/** So many seconds after the ball lies still the money comes. Never before it: a page may be a bit later. */
const AFTER = 0.1;

/** So many dollars on a field. */
export type Stake = [field: number, much: number];
interface Bettor {
  /** Every chip by itself, in the order they went down, so the last one can come back. */
  chips: Stake[];
  /** What the results until now did not decide. It stays until one does. */
  stays: Stake[];
  /** In this round: all they had on the table, and how much of that is decided now. */
  on: Stake[];
  decided: number;
  /** What they put down the last time, for "Again". */
  last: Stake[];
  ready: boolean;
  /** What comes back for them, with their own bets in it. */
  won: number;
  /** They put down a chip too late in this round. */
  late: boolean;
}
export interface BoardView<Name extends BoardName = BoardName> extends View {
  game: Name;
  round: number;
  phase: BoardPhase;
  /** Seconds left to bet, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most on something simple. Of a field: see `Board.part`. */
  most: number;
  state: number[];
  mine: Stake[];
  /** So many dollars of that they cannot take back any more. */
  stays: number;
  others: { seat: number; bets: Stake[]; won: number; ready: boolean }[];
  /** What came out. Empty as long as they can still bet. */
  result: number[];
  /** The ball that brings it, and how many seconds ago it was "no more bets". */
  roll?: Thrown & { since: number };
  /** The results before this one, the newest first. */
  before: number[][];
  ready: boolean;
  /** Dollars of the same bets as the last time, or 0. */
  again: number;
  /** What came back for them in this round, and what they had on the fields that were decided. */
  won: number;
  decided: number;
  /** Who has the dice, and which seat is theirs. Null: nobody throws here. */
  thrower: number | null;
  seat: number;
  /** Nobody looks: on this field a chip still fits, of so much at most. */
  late?: Stake;
}

/** Of one of them. Roulette has a real table on the page, and the others share a panel. */
export type AnyBoardView = BoardView<"roulette"> | BoardView<PanelName>;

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
  state: State = [],
): number {
  return Math.max(chips[0] ?? 1, Math.floor(most * board.part(field, state)));
}

export class BoardGame implements Game {
  private readonly bettors = new Map<number, Bettor>();
  private phase: BoardPhase = "bet";
  private left: number = BOARD_BETS;
  private round = 0;
  private result: number[] = [];
  private state: number[] = [];
  private thrower: number | null = null;
  private readonly before: number[][] = [];
  private readonly board: Board;
  constructor(
    private readonly name: BoardName,
    private readonly house: House,
    private readonly rng: Rng,
  ) {
    const { before } = this;
    const board = boardOf(name);
    this.board = board;
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) {
      before.unshift(board.draw(rng, board.begin?.(rng, before[0] ?? null) ?? []));
    }
    this.state = board.begin?.(rng, null) ?? [];
  }
  private at(seat: number): Bettor {
    const old = this.bettors.get(seat);
    if (old) return old;
    const own = {
      ...{ chips: [], stays: [], on: [], decided: 0, last: [], ready: false, won: 0, late: false },
    };
    this.bettors.set(seat, own);
    return own;
  }
  private get alone(): boolean {
    return this.bettors.size < 2;
  }
  /** Seconds to bet, now. */
  private get time(): number {
    return [...this.bettors.values()].some((b) => b.stays.length > 0) ? BETWEEN : BOARD_BETS;
  }
  /** Somebody has something on the table. */
  private get busy(): boolean {
    return [...this.bettors.values()].some((b) => b.chips.length + b.stays.length > 0);
  }
  sit(seat: number) {
    this.at(seat);
    this.thrower ??= seat;
  }

  blind = false;
  /** Money for who was too late, and quick enough. */
  private readonly slipped: Paid[] = [];
  /** The best field of what came out, and the biggest chip that fits on it. Null: nothing wins, or somebody looks. */
  private get slip(): Stake | null {
    const { board, house, phase, result, state } = this;
    if (phase !== "paid" || !this.blind) return null;
    const worth = board.fields.map((_, f) => board.worth(f, result) ?? 0);
    const best = Math.max(...worth);
    if (best <= 1) return null;
    const field = worth.indexOf(best);
    const most = mostOn(board, field, house.most, house.chips, state);
    return [field, house.chips.filter((c) => c <= most).at(-1) ?? 1];
  }
  /** One more chip, on what won already. */
  private late(seat: number, b: Bettor, much: number, cash: number): number {
    const { house, slip } = this;
    if (!slip || b.late || much > slip[1] || much > cash || !house.chips.includes(much)) return 0;
    const [field] = slip;
    b.late = true;
    house.gets(much);
    const won = house.gives(Math.floor(much * (this.board.worth(field, this.result) ?? 0)));
    b.on = heaps([...b.on, [field, much]]);
    [b.decided, b.won] = [b.decided + much, b.won + won];
    this.slipped.push({ seat, much: won, bet: much });
    return much;
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const b = this.at(seat);
    if (what === LATE) return this.late(seat, b, much, cash);
    // They have seen it. When all of them have, the next round begins at once.
    if (what === GO && this.phase === "paid") b.ready = true;
    if (this.phase !== "bet") return 0;
    if (what === UNDO) {
      const [, back] = b.chips.pop() ?? [0, 0];
      b.ready = false;
      return -back;
    }
    if (what === GO) {
      if (b.chips.length + b.stays.length > 0) b.ready = true;
      return 0;
    }
    if (b.ready) return 0;
    if (what === AGAIN) {
      const same = this.same(b);
      const costs = total(same);
      if (costs === 0 || costs !== much || costs > cash) return 0;
      this.begins();
      b.chips = same;
      return costs;
    }
    return this.puts(b, what - FIELD, much, cash) ? much : 0;
  }
  /** What they had the last time, as far as it fits now. */
  private same(b: Bettor): Stake[] {
    if (b.chips.length > 0) return [];
    return b.last.filter(([f, much]) => this.fits(b, f, much)).map(([f, much]) => [f, much]);
  }
  private fits(b: Bettor, field: number, much: number): boolean {
    const { house, board, state } = this;
    if (board.open?.(field, state) === false) return false;
    const now = heaps([...b.stays, ...b.chips]);
    const there = now.find(([f]) => f === field)?.[1] ?? 0;
    if (there === 0 && now.length >= SPREAD) return false;
    return there + much <= mostOn(board, field, house.most, house.chips, state);
  }
  /** One more chip on this field. */
  private puts(b: Bettor, field: number, much: number, cash: number): boolean {
    const { house, board } = this;
    if (!board.fields[field] || !house.chips.includes(much) || much > cash) return false;
    if (!this.fits(b, field, much)) return false;
    this.begins();
    b.chips.push([field, much]);
    return true;
  }
  /** The first chip starts the clock for all of them. */
  private begins() {
    if (!this.busy) this.left = BOARD_BETS;
  }

  step(dt: number): Paid[] {
    if (this.phase === "bet") {
      if (!this.busy) return [];
      if (!this.alone) this.left -= dt;
      const all = [...this.bettors.values()];
      if (this.left <= 0 || all.every((b) => b.ready)) this.close();
      return [];
    }
    this.left -= dt;
    this.since += dt;
    this.seeks();
    const slipped = this.slipped.splice(0);
    const all = [...this.bettors.values()];
    const seen = this.phase === "paid" && all.every((b) => b.ready);
    if ((this.left > 0 && !seen) || slipped.length > 0) return slipped;
    if (this.phase === "paid") {
      this.clear();
      return [];
    }
    const some = all.some((b) => b.decided > 0);
    // A real ball lies in a wheel away from the cloth, and the page has to go back there first.
    const looks = this.roll ? PACE.done : some ? LOOKS : GLANCE;
    [this.phase, this.left] = ["paid", looks + (this.blind ? SLOW : 0)];
    return [...this.bettors].flatMap(([seat, b]) =>
      b.won > 0 ? [{ seat, much: b.won, bet: b.decided }] : [],
    );
  }
  /** The ball that rolls now, and the search for it. */
  private roll: Thrown | null = null;
  private seek: ReturnType<typeof seekSpin> | null = null;
  /** Seconds since "no more bets". */
  private since = 0;
  /** Looks for the ball that falls in the number, as every page does. It is the same one, so here it lies still when it does there. */
  private seeks() {
    if (!this.seek) return;
    const spin = this.seek.look(TRIES);
    // Not found yet: then it cannot be over either.
    if (!spin) this.left = Math.max(this.left, 1);
    else [this.seek, this.left] = [null, PACE.lead + spin.lies + AFTER - this.since];
  }
  /** No more bets. What comes is drawn now, and nobody can change a thing any more. */
  private close() {
    const { board, house, rng } = this;
    this.round++;
    this.result = board.draw(rng, this.state);
    this.since = 0;
    this.roll = board.throws?.(rng) ?? null;
    if (this.roll) {
      const { thrown, seed } = this.roll;
      this.seek = seekSpin(thrown, { number: this.result[0] ?? 0, seed, closed: 0 });
    }
    const all = [...this.bettors.values()];
    for (const b of all) {
      if (b.chips.length > 0) b.last = heaps(b.chips);
      b.on = heaps([...b.stays, ...b.chips]);
      b.stays = b.on.filter(([f]) => board.worth(f, this.result) === null);
      b.decided = total(b.on) - total(b.stays);
      b.chips = [];
      // From here on it says whether they have seen it.
      b.ready = false;
      // What stays is still theirs, so the house does not have it yet.
      house.gets(b.decided);
      // Nothing was decided about those that are null.
      const worth = b.on.map(([f, much]) => much * (board.worth(f, this.result) ?? 0));
      b.won = house.gives(Math.floor(worth.reduce((sum, w) => sum + w, 0) + 1e-6));
    }
    [this.phase, this.left] = ["shows", board.shows];
  }
  private clear() {
    const { board, before, result, rng } = this;
    before.unshift(result);
    before.length = SIGN;
    this.state = board.begin?.(rng, result) ?? [];
    if (board.passes?.(result)) this.passes();
    [this.result, this.roll] = [[], null];
    for (const b of this.bettors.values()) {
      Object.assign(b, { on: [], decided: 0, ready: false, won: 0, late: false });
    }
    [this.phase, this.left] = ["bet", this.time];
  }
  /** The dice go to the next seat round the table. */
  private passes() {
    const seats = [...this.bettors.keys()].sort((p, q) => p - q);
    const now = this.thrower ?? -1;
    this.thrower = seats.find((s) => s > now) ?? seats[0] ?? null;
  }

  /**
   * Until "no more bets" their chips. After that what they won: it is decided, they only did not see it yet. And half of what
   * nothing was decided about: whoever could take all of that would only stay when the dice are good.
   */
  owed(seat: number): number {
    const b = this.bettors.get(seat);
    if (!b) return 0;
    const open = this.phase === "bet" ? total(b.chips) : this.phase === "shows" ? b.won : 0;
    const slipped = this.slipped.find((p) => p.seat === seat)?.much ?? 0;
    return open + slipped + Math.floor(total(b.stays) / 2);
  }
  leave(seat: number): number {
    const much = this.owed(seat);
    const at = this.slipped.findIndex((p) => p.seat === seat);
    if (at >= 0) this.slipped.splice(at, 1);
    const stays = total(this.bettors.get(seat)?.stays ?? []);
    this.house.gets(stays - Math.floor(stays / 2));
    this.bettors.delete(seat);
    if (this.thrower === seat) this.passes();
    return much;
  }
  view(seat: number): Own<AnyBoardView> {
    const { phase, house, round, result, roll, before, state, time, slip } = this;
    const own = this.at(seat);
    const waits = phase === "bet" && !this.alone && this.busy;
    const has = (b: Bettor) => (phase === "bet" ? heaps([...b.stays, ...b.chips]) : b.on);
    const others = [...this.bettors]
      .filter(([n]) => n !== seat)
      .sort(([p], [q]) => p - q)
      .map(([n, b]) => ({
        ...{ seat: n, bets: has(b), ready: b.ready },
        won: phase === "paid" ? b.won : 0,
      }));
    const view: Own<BoardView> = {
      ...{ game: this.name, round, phase, left: waits ? Math.max(0, this.left) : null, of: time },
      ...{ chips: house.chips, most: house.most, state: [...state], mine: has(own), others },
      ...{ stays: total(own.stays), result: [...result], before: before.slice(0, SIGN) },
      ...{ ready: own.ready, again: phase === "bet" ? total(this.same(own)) : 0 },
      won: phase === "paid" ? own.won : 0,
      decided: phase === "paid" ? own.decided : 0,
      ...{ thrower: this.board.passes ? this.thrower : null, seat },
      ...(slip && !own.late && { late: slip }),
      ...(roll && { roll: { ...roll, since: Math.round(this.since * 1000) / 1000 } }),
    };
    return view as Own<AnyBoardView>;
  }
}
