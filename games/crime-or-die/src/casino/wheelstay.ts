/**
 * Stay on: the wheel of a casino. You bet once, on the whole wheel. Where it stops is what your money becomes, and that wedge turns red.
 * Then you take it, or you stay on for another swing. On red it is all gone.
 *
 * What is on the 24 wedges is worth 24 times your money together, red counted as nothing, before every swing. So the redder it gets, the
 * more the others are worth, and the house keeps nothing: staying on is never better or worse than taking it. Pure.
 */
import type { Rng } from "../map/index";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import { capOf, type Sitter, sitter, sum } from "./dome";
import type { House } from "./house";
import type { Own } from "./table";
import { BETS, CHOOSES, TAKE, WEDGES, type WheelBase, WheelTable } from "./wheel";

/** How wild it is: a grand casino has more red from the start, so the rest is worth more too. */
export type Nerve = "casino" | "grand";
/** What a dollar becomes on each of them. The rest is red. Together 24. */
const PRIZES: Readonly<Record<Nerve, readonly (readonly [many: number, times: number])[]>> = {
  casino: [
    [12, 1.1],
    [4, 1.5],
    [1, 2],
    [1, 2.8],
  ],
  grand: [
    [10, 1.2],
    [4, 1.6],
    [1, 2.2],
    [1, 3.4],
  ],
};
export function freshWheel(nerve: Nerve, rng: Rng): number[] {
  const wedges = PRIZES[nerve].flatMap(([many, times]) => new Array<number>(many).fill(times));
  for (let k = wedges.length - 1; k > 0; k--) {
    const other = rng.int(k + 1);
    [wedges[k], wedges[other]] = [wedges[other] as number, wedges[k] as number];
  }
  const reds = WEDGES - wedges.length;
  // As far from each other as they can be.
  const first = rng.int(WEDGES);
  const at = Array.from(
    { length: reds },
    (_, k) => (first + Math.round((k * WEDGES) / reds)) % WEDGES,
  );
  for (const place of at.sort((a, b) => a - b)) wedges.splice(place, 0, 0);
  return wedges;
}
export const redsOf = (wedges: readonly number[]): number => wedges.filter((w) => w === 0).length;
/** What a dollar becomes on this wedge now. 0: red. */
export function timesOn(wedges: readonly number[], wedge: number): number {
  const all = sum(wedges);
  return all > 0 ? ((wedges[wedge] ?? 0) * WEDGES) / all : 0;
}
const bestOf = (wedges: readonly number[]): number =>
  Math.max(...wedges.map((_, k) => timesOn(wedges, k)));

/** Seconds that the end stays: red, or the most there is. And so many more when who works there looks away. */
const [LOOKS, SLOW] = [2.8, 2.5] as const;

interface Rider extends Sitter {
  /** What they put down for a new round, chip by chip. */
  laid: number[];
  /** What they have on it now, to the last part of a cent. 0: they are off. And what it cost them. */
  pot: number;
  put: number;
  /** So many swings it was not red. */
  run: number;
  last: number;
  /** It was red, and they took their own bet back when nobody looked. */
  late: boolean;
}
export interface StayView extends WheelBase {
  way: "stay";
  /** What is on every wedge: see `timesOn`. 0 is red. */
  wedges: number[];
  /** What they have on it, what of that can still come back, and what it cost them. */
  pot: number;
  laid: number;
  put: number;
  run: number;
  /** More than this nobody can have on it. */
  cap: number;
  /** Where it stopped the last time, and what a dollar became there. 0: red. Null: not yet in this round. */
  last: { wedge: number; times: number } | null;
  others: { seat: number; pot: number; run: number; ready: boolean; gain: number }[];
  /** It was red, and nobody looks: so much they can take back. */
  late?: number;
}

export class StayOn extends WheelTable<Rider> {
  private wedges: number[];
  private last: StayView["last"] = null;
  private readonly cap: number;
  constructor(
    house: House,
    rng: Rng,
    private readonly nerve: Nerve,
  ) {
    super(house, rng);
    this.wedges = freshWheel(nerve, rng);
    this.cap = capOf(house);
  }
  protected joins(): Rider {
    return { ...sitter(), laid: [], pot: 0, put: 0, run: 0, last: 0, late: false };
  }
  protected isOn(p: Rider): boolean {
    return p.pot > 0 || (this.phase === "bet" && p.laid.length > 0);
  }

  // --- A round ---

  protected clears() {
    for (const p of this.all) Object.assign(p, { ready: false, run: 0, late: false });
    this.wedges = freshWheel(this.nerve, this.rng);
    this.last = null;
    this.phase = "bet";
    this.clock(BETS);
  }
  protected get free(): boolean {
    return (this.phase === "bet" || this.phase === "choose") && this.on.length > 0;
  }
  protected locks() {
    if (this.phase !== "bet") return;
    for (const p of this.all) {
      const more = sum(p.laid);
      if (more === 0) continue;
      this.house.gets(more);
      Object.assign(p, { pot: more, put: more, last: more, laid: [], run: 0 });
    }
  }
  protected lands(wedge: number) {
    const times = timesOn(this.wedges, wedge);
    this.last = { wedge, times };
    this.wedges[wedge] = 0;
    const best = bestOf(this.wedges);
    for (const [seat, p] of this.players) {
      p.ready = false;
      if (p.pot === 0) continue;
      const pot = p.pot * times;
      if (times === 0) {
        Object.assign(p, { won: 0, bet: p.put, gain: -p.put, pot: 0, run: 0 });
        continue;
      }
      Object.assign(p, { gain: Math.round(pot - p.pot), pot, run: p.run + 1 });
      // Another swing could bring more than there is: then it is over for them, and what they have is theirs.
      if (best === 0 || pot * best > this.cap + 1e-6) this.takes(seat, p);
    }
    this.phase = this.on.length > 0 ? "choose" : "told";
    this.clock(this.phase === "choose" ? CHOOSES : LOOKS + (this.blind ? SLOW : 0));
  }
  protected goesOn() {
    this.clears();
  }
  protected override get hurries(): boolean {
    return super.hurries && this.on.length > 0;
  }
  protected runs(late: boolean) {
    if (this.alone || this.on.length === 0) return;
    if (this.phase === "bet") {
      if (!late && !this.all.every((p) => p.ready)) return;
      this.locks();
      return this.asksToSwing();
    }
    if (!late && !this.on.every((s) => this.players.get(s)?.ready)) return;
    // Who does not say that they stay on has their money: nobody loses it while they are away.
    for (const [seat, p] of this.players) if (p.pot > 0 && !p.ready) this.takes(seat, p);
    if (this.on.length === 0) this.clears();
    else this.asksToSwing();
  }

  // --- What somebody wants ---

  protected does(seat: number, p: Rider, what: number, much: number, cash: number): number {
    if (what === LATE) return this.grabs(p);
    if (this.phase === "told") {
      // They have seen it. When all of them have, the next round begins at once.
      if (what === GO) p.ready = true;
      if (this.all.every((one) => one.ready)) this.goesOn();
      return 0;
    }
    if (this.phase === "choose") {
      if (p.pot === 0) return 0;
      if (what === GO) p.ready = true;
      if (what !== TAKE) return 0;
      this.takes(seat, p);
      if (this.on.length === 0) this.clears();
      return 0;
    }
    if (this.phase !== "bet") return 0;
    if (what === UNDO) {
      p.ready = false;
      return -(p.laid.pop() ?? 0);
    }
    if (what === GO) {
      // Whoever has nothing on it can also just look.
      p.ready = true;
      return 0;
    }
    const chip = what === FIELD && this.house.chips.includes(much);
    const again = what === AGAIN && p.laid.length === 0 && much > 0 && much === p.last;
    if (!(chip || again) || much > cash || sum(p.laid) + much > this.house.most) return 0;
    // The first chip starts the clock for all of them.
    if (this.on.length === 0) this.clock(BETS);
    p.laid.push(much);
    Object.assign(p, { ready: false, won: 0, bet: 0, gain: 0 });
    return much;
  }
  private takes(seat: number, p: Rider) {
    this.pays(seat, p, this.fairly(p.pot), p.put);
    Object.assign(p, { pot: 0, put: 0, ready: false });
  }

  // --- When nobody looks ---

  private late(p: Rider): number {
    const red = this.phase === "told" && this.last?.times === 0;
    return red && this.blind && !p.late && p.gain < 0 ? p.bet : 0;
  }
  /** Their own bet, off the wheel again. */
  private grabs(p: Rider): number {
    const back = this.late(p);
    if (back === 0) return 0;
    this.house.gives(back);
    Object.assign(p, { late: true, gain: 0 });
    return -back;
  }

  // --- Walking away ---

  protected holdsOf(p: Rider, wedge: number | null): number {
    return sum(p.laid) + p.pot * (wedge === null ? 1 : timesOn(this.wedges, wedge));
  }
  protected drops(p: Rider) {
    this.house.gets(sum(p.laid));
  }

  view(seat: number): Own<StayView> {
    const own = this.players.get(seat) ?? this.joins();
    const { phase, last } = this;
    const laid = sum(own.laid);
    const fresh = phase === "bet" && laid === 0 && own.last <= this.house.most;
    const late = this.late(own);
    return {
      ...this.common(seat, own),
      ...{ way: "stay", wedges: [...this.wedges], pot: own.pot + laid, laid, put: own.put + laid },
      ...{ run: own.run, cap: this.cap, last: last && { ...last }, again: fresh ? own.last : 0 },
      others: this.seats
        .filter((s) => s !== seat)
        .map((s) => {
          const p = this.players.get(s) as Rider;
          const { run, ready, gain } = p;
          return { seat: s, pot: p.pot + sum(p.laid), run, ready, gain };
        }),
      ...(late > 0 && { late }),
    };
  }
}
