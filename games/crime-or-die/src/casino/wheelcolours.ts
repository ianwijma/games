/**
 * Five colours: the wheel of a back room and a slot hall. Everybody puts chips on a colour, one of them swings it, and it counts for all.
 * What is rare pays more, by exactly as much as it is rare: so the house keeps nothing. Pure.
 */
import type { Rng } from "../map/index";
import { AGAIN, GO, LATE, type Stake, UNDO } from "./board";
import { fieldIn, type Sitter, sitter } from "./dome";
import type { House } from "./house";
import type { Own } from "./table";
import { BETS, WEDGES, type WheelBase, WheelTable } from "./wheel";

/** What is on the wheel: on how many wedges, and how many times your money that is. Together always 24 of 24. */
export const COLOURS = [
  { name: "Coin", many: 12, times: 2 },
  { name: "Clover", many: 6, times: 4 },
  { name: "Bell", many: 3, times: 8 },
  { name: "Star", many: 2, times: 12 },
  { name: "Crown", many: 1, times: 24 },
] as const;
export type Colour = 0 | 1 | 2 | 3 | 4;
/** Every other one is a coin, and between those a clover and something better take turns. */
const BETTER = [2, 3, 2, 4, 2, 3] as const;
export const RING: readonly Colour[] = Array.from({ length: WEDGES }, (_, k): Colour => {
  if (k % 2 === 0) return 0;
  const half = (k - 1) / 2;
  return half % 2 === 0 ? 1 : (BETTER[(half - 1) / 2] ?? 2);
});

/** Seconds to look at what everybody got. And so many more when who works there looks away. */
const [LOOKS, SLOW] = [2.8, 2.5] as const;
/** So many results stay on the sign. */
const SIGN = 5;

const total = (all: readonly Stake[]) => all.reduce((sum, [, much]) => sum + much, 0);
/** Together, by colour. */
function heaps(all: readonly Stake[]): Stake[] {
  const sums = new Map<number, number>();
  for (const [f, much] of all) sums.set(f, (sums.get(f) ?? 0) + much);
  return [...sums];
}
/** The most on a colour: less on what pays more, and never less than the smallest chip. */
export const mostOn = (colour: number, most: number, chips: readonly number[]): number =>
  Math.max(chips[0] ?? 1, Math.floor(most / ((COLOURS[colour]?.times ?? 2) - 1)));

interface Bettor extends Sitter {
  /** Every chip by itself, in the order they went down, so the last one can come back. */
  chips: Stake[];
  /** What is on the wheel and cannot be taken back. */
  on: Stake[];
  /** What they put down the last time, for "Again". */
  last: Stake[];
  /** They put down a chip too late in this round. */
  late: boolean;
}
export interface ColoursView extends WheelBase {
  way: "colours";
  mine: Stake[];
  others: { seat: number; bets: Stake[]; ready: boolean; gain: number }[];
  /** What came before, the newest first. */
  before: number[];
  /** Nobody looks: on this colour a chip still fits, of so much at most. */
  late?: Stake;
}

export class FiveColours extends WheelTable<Bettor> {
  private readonly before: number[] = [];
  constructor(house: House, rng: Rng) {
    super(house, rng);
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) this.before.push(RING[this.rng.int(WEDGES)] ?? 0);
  }
  protected joins(): Bettor {
    return { ...sitter(), chips: [], on: [], last: [], late: false };
  }
  protected isOn(p: Bettor): boolean {
    return (this.phase === "bet" ? p.chips : p.on).length > 0;
  }

  // --- A round ---

  protected clears() {
    for (const p of this.all) Object.assign(p, { on: [], ready: false, late: false });
    this.phase = "bet";
    this.clock(BETS);
  }
  protected get free(): boolean {
    return this.phase === "bet" && this.on.length > 0;
  }
  protected locks() {
    if (this.phase !== "bet") return;
    for (const p of this.all) {
      const on = heaps(p.chips);
      if (on.length > 0) p.last = on;
      this.house.gets(total(on));
      Object.assign(p, { on, chips: [], ready: false });
    }
  }
  private brings(on: readonly Stake[], wedge: number): number {
    const came = RING[wedge] ?? 0;
    const much = on.find(([colour]) => colour === came)?.[1] ?? 0;
    return much * COLOURS[came].times;
  }
  protected lands(wedge: number) {
    this.phase = "told";
    this.clock(LOOKS + (this.blind ? SLOW : 0));
    for (const [seat, p] of this.players) {
      const bet = total(p.on);
      const much = this.brings(p.on, wedge);
      p.ready = false;
      if (much > 0) this.pays(seat, p, much, bet);
      else Object.assign(p, { won: 0, bet, gain: -bet });
    }
  }
  protected goesOn() {
    const { roll } = this;
    if (roll?.drawn) {
      this.before.unshift(RING[roll.drawn.wedge] ?? 0);
      this.before.length = SIGN;
    }
    this.clears();
  }
  protected override get hurries(): boolean {
    return super.hurries && (this.phase !== "bet" || this.on.length > 0);
  }
  protected runs(late: boolean) {
    if (this.alone || this.on.length === 0) return;
    if (!late && !this.all.every((p) => p.ready)) return;
    this.locks();
    this.asksToSwing();
  }

  // --- What somebody wants ---

  protected does(seat: number, p: Bettor, what: number, much: number, cash: number): number {
    if (what === LATE) return this.slips(seat, p, much, cash);
    if (what === GO && this.phase === "told") {
      // They have seen it. When all of them have, the next round begins at once.
      p.ready = true;
      if (this.all.every((one) => one.ready)) this.goesOn();
      return 0;
    }
    if (this.phase !== "bet") return 0;
    if (what === UNDO) {
      p.ready = false;
      return -(p.chips.pop()?.[1] ?? 0);
    }
    if (what === GO) {
      // Whoever has nothing on it can also just look.
      p.ready = true;
      return 0;
    }
    if (what === AGAIN) {
      const same = this.same(p);
      const costs = total(same);
      if (costs === 0 || costs !== much || costs > cash) return 0;
      this.begins(p);
      p.chips = same;
      return costs;
    }
    const colour = fieldIn(what, COLOURS.length);
    if (colour === null || !this.house.chips.includes(much) || much > cash) return 0;
    if (!this.fits(p, colour, much)) return 0;
    this.begins(p);
    p.chips.push([colour, much]);
    return much;
  }
  private fits({ chips }: Bettor, colour: number, much: number): boolean {
    const there = heaps(chips).find(([c]) => c === colour)?.[1] ?? 0;
    return there + much <= mostOn(colour, this.house.most, this.house.chips);
  }
  /** The first chip starts the clock for all of them. */
  private begins(p: Bettor) {
    if (this.on.length === 0) this.clock(BETS);
    Object.assign(p, { ready: false, won: 0, bet: 0, gain: 0 });
  }
  /** What they had the last time, as far as it fits now. */
  private same(p: Bettor): Stake[] {
    if (p.chips.length > 0) return [];
    return p.last.filter(([c, much]) => this.fits(p, c, much)).map(([c, much]) => [c, much]);
  }

  // --- When nobody looks ---

  /** The colour that came, and the biggest chip that fits on it. Null: somebody looks. */
  private get slip(): Stake | null {
    const { phase, roll, house } = this;
    if (phase !== "told" || !this.blind || !roll?.drawn) return null;
    const came = RING[roll.drawn.wedge] ?? 0;
    const most = mostOn(came, house.most, house.chips);
    return [came, house.chips.filter((c) => c <= most).at(-1) ?? 1];
  }
  /** One more chip, on what came already. */
  private slips(seat: number, p: Bettor, much: number, cash: number): number {
    const { slip, house } = this;
    if (!slip || p.late || much > slip[1] || much > cash || !house.chips.includes(much)) return 0;
    const { bet, won } = p;
    house.gets(much);
    const more = much * COLOURS[slip[0] as Colour].times;
    this.pays(seat, p, more, much);
    // Together with what they had won already.
    p.on = heaps([...p.on, [slip[0], much]]);
    Object.assign(p, { late: true, won: won + more, bet: bet + much });
    p.gain = p.won - p.bet;
    return much;
  }

  // --- Walking away ---

  protected holdsOf(p: Bettor, wedge: number | null): number {
    if (this.phase === "bet") return total(p.chips);
    if (wedge !== null) return this.brings(p.on, wedge);
    return this.phase === "swing" ? total(p.on) : 0;
  }
  protected drops(p: Bettor) {
    this.house.gets(total(p.chips));
  }

  view(seat: number): Own<ColoursView> {
    const own = this.players.get(seat) ?? this.joins();
    const { phase, slip } = this;
    const lies = (p: Bettor) => heaps(phase === "bet" ? p.chips : p.on);
    return {
      ...this.common(seat, own),
      ...{ way: "colours", mine: lies(own), before: [...this.before] },
      again: phase === "bet" ? total(this.same(own)) : 0,
      others: this.seats
        .filter((s) => s !== seat)
        .map((s) => {
          const p = this.players.get(s) as Bettor;
          return { seat: s, bets: lies(p), ready: p.ready, gain: phase === "told" ? p.gain : 0 };
        }),
      ...(slip && !own.late && { late: slip }),
    };
  }
}
