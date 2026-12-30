/**
 * Open up: three dice in a casino. The dome is shaken first, so the answer lies there already. Your money is one pile on the cloth,
 * and after every die it is worth something else. Then you can leave it, move it for what it is worth now, add to it, or take it.
 *
 * Every field is worth exactly a dollar for a dollar at every moment (`@games/tumble/sicbo`), so none of that is ever a mistake or a
 * trick. Pure.
 */
import { chanceOn, FIELDS, gives } from "@games/tumble/sicbo";
import type { Rng } from "../map/index";
import { AGAIN, GO, LATE, type Stake, UNDO } from "./board";
import {
  BETS,
  CHOOSES,
  capOf,
  type DomeBase,
  type DomePhase,
  DomeTable,
  fieldIn,
  SHAKES,
  SHOWN,
  type Sitter,
  sitter,
  sum,
  TAKE,
} from "./dome";
import type { House } from "./house";
import type { Own } from "./table";

/** So many times the biggest bet is what a chip that comes too late can bring. */
const SLIPS = 4;
/** So many seconds what came out lies there when the dealer looks away. */
const SLOW = 5;

interface Bettor extends Sitter {
  /** Where their money lies, or null. */
  field: number | null;
  /** What it is worth now, to the last part of a cent, and what it cost them. */
  pot: number;
  put: number;
  /** What they put down since the last die, chip by chip: those can come back. */
  laid: number[];
  /** Their first bet of the last round, for "Again". */
  last: Stake | null;
  /** They put down a chip too late. */
  late: boolean;
}
export interface OpenView extends DomeBase {
  way: "open";
  /** They can still change something. */
  asks: boolean;
  field: number | null;
  /** What all of it is worth now, what of that can still come back, and what it cost them. */
  pot: number;
  laid: number;
  put: number;
  ready: boolean;
  again: Stake | null;
  others: { seat: number; field: number | null; pot: number; ready: boolean; gain: number }[];
  /** Nobody looks: on this field a chip still fits, of so much at most. */
  late?: Stake;
}

/** Whether so much money fits on this field when these dice are open: it can come, and there is enough in the safe. */
export function fitsOn(
  field: number,
  money: number,
  opened: readonly number[],
  cap: number,
): boolean {
  const { worth, most } = chanceOn(field, opened);
  return worth > 0 && (money * most) / worth <= cap + 1e-6;
}
/** What money on this field is worth once these came to light too. */
const worthAfter = (money: number, field: number, was: readonly number[], is: readonly number[]) =>
  money === 0 ? 0 : (money * chanceOn(field, is).worth) / chanceOn(field, was).worth;

export class OpenUp extends DomeTable<Bettor> {
  protected phase: DomePhase = "shake";
  private readonly cap: number;
  constructor(house: House, rng: Rng) {
    super(house, rng);
    this.cap = capOf(house);
  }
  protected joins(): Bettor {
    return { ...sitter(), field: null, pot: 0, put: 0, laid: [], last: null, late: false };
  }
  private pileOf(p: Bettor): number {
    return p.pot + sum(p.laid);
  }

  // --- A round ---

  protected clears() {
    this.asksToShake();
  }
  private asksToShake() {
    this.phase = "shake";
    this.opened = [];
    [this.judge, this.opens] = [null, 1];
    this.clock(SHAKES);
  }
  protected hasShaken() {
    for (const p of this.players.values()) {
      Object.assign(p, { field: null, put: 0, won: 0, bet: 0, gain: 0, late: false });
    }
    this.asksToBet(BETS + SHOWN);
  }
  private asksToBet(seconds: number) {
    for (const p of this.players.values()) p.ready = false;
    this.phase = "bet";
    this.clock(seconds);
  }
  /** Alone they can lift it as soon as there is something to win, and once a die is open also just to see it. */
  protected get free() {
    if (this.phase !== "bet") return null;
    const some = this.opened.length > 0 || this.all.some((p) => this.pileOf(p) > 0);
    return some ? "open" : null;
  }
  private get all(): Bettor[] {
    return [...this.players.values()];
  }
  protected locks() {
    if (this.phase !== "bet") return;
    for (const p of this.players.values()) {
      const more = sum(p.laid);
      if (more > 0 && this.opened.length === 0 && p.field !== null) p.last = [p.field, more];
      this.house.gets(more);
      Object.assign(p, { pot: p.pot + more, put: p.put + more, laid: [] });
    }
  }
  protected hasLifted(came: number[]) {
    const was = this.opened.slice(0, this.opened.length - came.length);
    const all = this.opened.length === 3;
    for (const [seat, p] of this.players) {
      if (p.pot === 0 || p.field === null) continue;
      p.pot = worthAfter(p.pot, p.field, was, this.opened);
      const { put } = p;
      if (p.pot === 0) this.loses(p, put);
      else if (all) this.pays(seat, p, this.fairly(p.pot), put, this.until(seat));
      if (p.pot === 0 || all) Object.assign(p, { pot: 0, put: 0 });
    }
  }
  protected goesOn() {
    if (this.opened.length < 3) {
      this.asksToBet(CHOOSES);
      return;
    }
    this.turn = this.after(this.turn);
    this.asksToShake();
  }
  protected override lifts() {
    super.lifts();
    if (this.opened.length === 3 && this.blind) this.clock(SLOW);
  }

  // --- The clock ---

  private get plays(): Bettor[] {
    return this.all.filter((p) => this.pileOf(p) > 0);
  }
  protected get hurries(): boolean {
    if (this.alone || this.phase === "told") return false;
    return this.phase !== "bet" || this.all.some((p) => p.ready || this.pileOf(p) > 0);
  }
  protected runs(late: boolean) {
    const { phase, plays } = this;
    if (phase === "shake" && late) this.shakes();
    else if (phase === "open" && late) this.lifts();
    else if (phase === "bet" && !this.alone) {
      const waits = this.opened.length === 0 ? this.all : plays;
      if (!late && !waits.every((p) => p.ready)) return;
      this.locks();
      // With nothing on the cloth the table just shows the rest by itself.
      this.judge = plays.length === 0 ? -1 : null;
      this.asksToOpen(plays.length === 0 ? 3 - this.opened.length : 1);
    }
  }

  // --- What somebody wants ---

  protected does(seat: number, what: number, much: number, cash: number): number {
    const p = this.players.get(seat) as Bettor;
    if (what === LATE) return this.slips(seat, p, much, cash);
    if (this.phase !== "bet") return 0;
    const pile = this.pileOf(p);
    const step = this.opened.length;
    if (what === TAKE) {
      if (step > 0 && pile > 0) this.takes(seat, p, pile);
      return 0;
    }
    if (what === GO) {
      p.ready = true;
      return 0;
    }
    if (what === UNDO) {
      const back = p.laid.pop() ?? 0;
      p.ready = false;
      if (this.pileOf(p) === 0) p.field = null;
      return -back;
    }
    if (what === AGAIN) {
      const [field, last] = p.last ?? [0, 0];
      if (step > 0 || pile > 0 || last === 0 || last !== much) return 0;
      return this.puts(p, field, much, cash) ? much : 0;
    }
    const field = fieldIn(what, FIELDS);
    if (field === null) return 0;
    if (much > 0) {
      const there = pile === 0 || field === p.field;
      const fits = there && this.house.chips.includes(much);
      return fits && this.puts(p, field, much, cash) ? much : 0;
    }
    // All of it goes to another field, for what it is worth now.
    if (pile > 0 && fitsOn(field, pile, this.opened, this.cap)) {
      Object.assign(p, { field, ready: false });
    }
    return 0;
  }
  private puts(p: Bettor, field: number, much: number, cash: number): boolean {
    const [pile, more] = [this.pileOf(p) + much, sum(p.laid) + much];
    if (much > cash || p.put + more > this.house.most) return false;
    if (!fitsOn(field, pile, this.opened, this.cap)) return false;
    // The first money on the table starts the clock for all of them.
    if (!this.hurries) this.clock(BETS);
    p.laid.push(much);
    Object.assign(p, { field, ready: false, won: 0, bet: 0, gain: 0 });
    return true;
  }
  private takes(seat: number, p: Bettor, pile: number) {
    const more = sum(p.laid);
    this.house.gets(more);
    this.pays(seat, p, this.fairly(pile), p.put + more);
    Object.assign(p, { pot: 0, put: 0, laid: [], field: null, ready: true });
  }

  // --- When nobody looks ---

  /** The best field of what came out, and the biggest chip that fits on it. Null: somebody looks. */
  private get slip(): Stake | null {
    if (this.phase !== "told" || !this.blind || this.opened.length < 3) return null;
    const { chips, most } = this.house;
    let [best, brings] = [null as Stake | null, 0];
    for (let field = 0; field < FIELDS; field++) {
      const pays = gives(field, this.opened);
      const chip = chips.filter((c) => c * pays <= most * SLIPS).at(-1) ?? 0;
      if (chip * pays > brings) [best, brings] = [[field, chip], chip * pays];
    }
    return best;
  }
  /** One more chip, on what won already. */
  private slips(seat: number, p: Bettor, much: number, cash: number): number {
    const { slip, house } = this;
    if (!slip || p.late || much > slip[1] || much > cash || !house.chips.includes(much)) return 0;
    p.late = true;
    house.gets(much);
    const { bet, won } = p;
    const more = this.fairly(much * gives(slip[0], this.opened));
    this.pays(seat, p, more, much);
    // Together with what they had won already.
    Object.assign(p, { won: won + more, bet: bet + much, gain: won + more - bet - much });
    return much;
  }

  // --- Walking away ---

  protected holdsOf(p: Bettor): number {
    const { field, pot } = p;
    const now = field === null ? 0 : worthAfter(pot, field, this.opened, this.known);
    return now + sum(p.laid);
  }
  protected gone(seat: number, p: Bettor) {
    // What was not locked yet was never theirs.
    this.house.gets(sum(p.laid));
    if (this.turn !== seat || this.players.size === 0) return;
    this.turn = this.after(seat);
    if (this.phase === "shake" || this.phase === "open") {
      this.holds = false;
      this.clock(SHAKES);
    }
  }

  view(seat: number): Own<OpenView> {
    const own = this.players.get(seat) ?? this.joins();
    const { phase, slip } = this;
    const { last } = own;
    const fresh = phase === "bet" && this.opened.length === 0 && this.pileOf(own) === 0;
    const again = fresh && last && fitsOn(last[0], last[1], [], this.cap) ? last : null;
    return {
      ...this.common(seat, own),
      ...{ way: "open", asks: phase === "bet", field: own.field, pot: this.pileOf(own) },
      ...{ laid: sum(own.laid), put: own.put + sum(own.laid), ready: own.ready, again },
      others: this.seats
        .filter((s) => s !== seat)
        .map((s) => {
          const p = this.players.get(s) as Bettor;
          const { field, ready, gain } = p;
          return { seat: s, field, pot: this.pileOf(p), ready, gain };
        }),
      ...(slip && !own.late && { late: slip }),
    };
  }
}
