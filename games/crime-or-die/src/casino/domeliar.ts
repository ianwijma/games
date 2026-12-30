/**
 * Liar: three dice in a back room, against the crooks at the table. Whoever has the dome looks, puts one die outside for all to see, and
 * says how much there is at least: true or not. The next one believes it, and has to say more, or opens it. Who was wrong loses a heart.
 * Everybody puts in as much, and the last one with a heart takes it all.
 *
 * The house keeps nothing: the crooks put in their own money. How they lie is that of the game on the site, and who they are you know
 * from the poker table. Pure.
 */
import { FLOOR, liarBelieves, liarSays, sumOf, TOP } from "@games/tumble/sicbo";
import type { Rng } from "../map/index";
import {
  BELIEVE,
  BETS,
  DOUBT,
  type DomeBase,
  type DomePhase,
  DomeTable,
  IN,
  LIT,
  OPENS,
  OUT,
  SAY,
  SHAKES,
  SHOWN,
  type Sitter,
  sitter,
} from "./dome";
import type { House } from "./house";
import { liarOf, nextGuest } from "./pokerguests";
import type { Own } from "./table";

/** What somebody can be wrong about before they are out. */
export const HEARTS = 2;
/** So many play at least, with crooks. With more of them you would wait longer than you play. */
const TABLE = 3;
const STOOLS = 4;
/** Seconds that a crook takes to shake or to open it, at least and at most so much more. To look, and to think. */
const TAKES = [0.6, 0.5] as const;
const [LOOKS, THINKS] = [0.8, 2.1] as const;
/** Seconds to say something, with friends. */
const SAYS = 20;
/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;

interface Gambler extends Sitter {
  /** What they put in for this game, or for the next one. 0: they look on. */
  put: number;
  missed: number;
}
/** Somebody in the game: one who sits there, or which of the crooks it is. */
export interface Chair {
  seat: number;
  guest: number | null;
  hearts: number;
}
export interface LiarView extends DomeBase {
  way: "liar";
  /** What everybody puts in, or 0: whoever is first may say it. And what lies in the middle. */
  stake: number;
  pot: number;
  /** Who plays, also when it is just over. And who is in for the next one. */
  chairs: Chair[];
  ready: number[];
  /** They paid for this game. */
  plays: boolean;
  /** It has to be more than this. */
  bar: number;
  said: { seat: number; many: number } | null;
  verdict: { lie: boolean; loser: number } | null;
  /** It is over: who took it, or -1 for the crooks together. */
  winner: number | null;
}

/** "At least so many", and which of the three dice they show: 0, 1 or 2. */
export const sayOf = (many: number, shows: number): number =>
  SAY + (many - FLOOR - 1) * 3 + shows;

export class Liar extends DomeTable<Gambler> {
  protected phase: DomePhase = "bet";
  private stake = 0;
  private pot = 0;
  private chairs: Chair[] = [];
  private begins = -1;
  private bar = FLOOR;
  private said: LiarView["said"] = null;
  private verdict: LiarView["verdict"] = null;
  private winner: number | null = null;
  constructor(house: House, rng: Rng) {
    super(house, rng);
    // How often something came says nothing here.
    this.before.length = 0;
  }
  protected joins(): Gambler {
    return { ...sitter(), put: 0, missed: 0 };
  }

  // --- Who plays ---

  private guestAt(seat: number): number | null {
    return this.chairs.find((c) => c.seat === seat)?.guest ?? null;
  }
  private get alive(): number[] {
    return this.chairs.filter((c) => c.hearts > 0).map((c) => c.seat);
  }
  /** Who has to do something now. */
  private get acts(): number {
    return this.phase === "judge" ? (this.judge ?? -1) : this.opener;
  }
  private away(seat: number): boolean {
    return (this.players.get(seat)?.missed ?? 0) >= PATIENCE;
  }
  /** The clock for who has to do something: a crook takes that long, and somebody at the table may. */
  private waitsFor(seat: number, crook: number, person: number) {
    this.clock(this.guestAt(seat) !== null || this.away(seat) ? crook : person);
  }
  private get takes(): number {
    return TAKES[0] + this.rng.next() * TAKES[1];
  }

  // --- A game ---

  protected clears() {
    // The crooks go too, and what nobody won is for the house.
    this.house.gets(this.pot);
    [this.pot, this.stake, this.chairs, this.begins] = [0, 0, [], -1];
    this.fresh();
    this.winner = null;
    this.phase = "bet";
  }
  private starts() {
    const { house, players, rng } = this;
    const plays = this.seats.filter((s) => (this.at(s)?.put ?? 0) > 0);
    this.chairs = plays.map((seat) => ({ seat, guest: null, hearts: HEARTS }));
    for (const seat of plays) {
      const p = players.get(seat) as Gambler;
      Object.assign(p, { ready: false, missed: 0, won: 0, bet: 0, gain: 0 });
      house.gets(this.stake);
    }
    for (let seat = 0; seat < STOOLS && this.chairs.length < TABLE; seat++) {
      if (players.has(seat)) continue;
      const there = this.chairs.flatMap(({ guest }) => (guest === null ? [] : [guest]));
      this.chairs.push({ seat, guest: nextGuest(there, rng), hearts: HEARTS });
      house.gives(this.stake);
    }
    this.chairs.sort((p, q) => p.seat - q.seat);
    this.pot = this.stake * this.chairs.length;
    this.winner = null;
    // Somebody at the table has the dome first, and then it goes round.
    const all = this.alive;
    this.begins = this.begins < 0 ? (plays[0] ?? 0) : this.after(this.begins, all);
    this.fresh();
    this.asksToShake(this.begins);
  }
  private at(seat: number): Gambler | undefined {
    return this.players.get(seat);
  }
  /** Nothing was said yet, and all three are under the dome. */
  private fresh() {
    [this.bar, this.said, this.judge, this.verdict] = [FLOOR, null, null, null];
    [this.outside, this.stays] = [null, false];
  }
  private asksToShake(seat: number) {
    this.turn = seat;
    this.phase = "shake";
    this.opened = [];
    this.waitsFor(seat, this.takes, SHAKES);
  }
  protected get free() {
    return null;
  }
  protected locks() {}
  protected hasShaken() {
    this.phase = "look";
    [this.said, this.judge] = [null, null];
    this.waitsFor(this.turn, SHOWN + LOOKS, SAYS);
  }
  private says(many: number, shows: number) {
    this.said = { seat: this.turn, many };
    this.outside ??= shows;
    this.judge = this.after(this.turn, this.alive);
    this.phase = "judge";
    this.waitsFor(this.judge, THINKS, SAYS);
  }
  private decides(believes: boolean) {
    const { said, judge } = this;
    if (!said || judge === null) return;
    if (!believes) return this.opensNow();
    this.bar = said.many;
    this.judge = null;
    this.asksToShake(judge);
  }
  private opensNow() {
    this.asksToOpen();
    this.waitsFor(this.opener, this.takes, OPENS);
  }
  protected override get slow(): boolean {
    return super.slow || this.guestAt(this.opener) !== null;
  }
  protected hasLifted() {
    const { said, judge } = this;
    if (this.hidden.length > 0 || !said || judge === null) return;
    const lie = said.many > sumOf(this.eyes);
    const loser = lie ? said.seat : judge;
    this.verdict = { lie, loser };
    const chair = this.chairs.find((c) => c.seat === loser);
    if (!chair) return;
    chair.hearts--;
    const own = this.at(loser);
    if (chair.hearts === 0 && own) this.loses(own, this.stake);
    this.settles();
  }
  /** Is it over? Only crooks left is over too: nobody wants to look on for minutes. */
  private settles() {
    const { alive, chairs } = this;
    const people = alive.filter((s) => chairs.some((c) => c.seat === s && c.guest === null));
    if (alive.length > 1 && people.length > 0) return;
    const [seat = -1] = people;
    const own = this.at(seat);
    if (own) this.pays(seat, own, this.pot, this.stake, this.until(seat));
    else this.house.gets(this.pot);
    this.winner = own || alive.length === 1 ? (alive[0] ?? -1) : -1;
    this.pot = 0;
  }
  protected goesOn() {
    if (this.hidden.length > 0) {
      this.opensNow();
      return;
    }
    if (this.winner !== null) {
      this.waits();
      return;
    }
    const loser = this.verdict?.loser ?? 0;
    const all = this.alive;
    this.fresh();
    this.asksToShake(all.includes(loser) ? loser : this.after(loser, all));
  }
  /** For the next game. The dice of this one stay there. */
  private waits() {
    this.phase = "bet";
    this.stake = 0;
    for (const p of this.players.values()) p.put = 0;
    this.clock(BETS);
  }

  // --- The clock ---

  protected get hurries(): boolean {
    if (this.phase === "told") return false;
    if (this.phase === "bet") return !this.alone && this.stake > 0;
    return !this.alone || this.guestAt(this.acts) !== null;
  }
  protected runs(late: boolean) {
    const { phase, turn, eyes, bar, said, judge } = this;
    if (phase === "bet") {
      const all = [...this.players.values()];
      if (this.stake > 0 && (late || all.every((p) => p.put > 0))) this.starts();
      return;
    }
    if (!late) return;
    const guest = this.guestAt(this.acts);
    const own = this.at(this.acts);
    if (own && !this.holds) own.missed++;
    if (phase === "shake") this.shakes();
    else if (phase === "open") this.lifts();
    else if (phase === "look") {
      // For who does not say anything: the truth, or as little as they can.
      const plain = {
        many: Math.max(bar + 1, sumOf(eyes)),
        shows: eyes.indexOf(Math.max(...eyes)),
      };
      const { many, shows } =
        guest === null ? plain : liarSays(liarOf(guest), { dice: eyes, bar }, this.rng);
      this.says(many, shows);
    } else if (phase === "judge" && said && judge !== null && turn >= 0) {
      const open = eyes[this.outside ?? 0] as number;
      this.decides(
        guest === null
          ? said.many < TOP
          : liarBelieves(liarOf(guest), { many: said.many, bar, open }, this.rng),
      );
    }
  }

  // --- What somebody wants ---

  override ask(seat: number, what: number, much: number, cash: number): number {
    const own = this.at(seat);
    if (own) own.missed = 0;
    return super.ask(seat, what, much, cash);
  }
  protected does(seat: number, what: number, much: number, cash: number): number {
    const p = this.at(seat) as Gambler;
    const { phase, bar } = this;
    if (what === IN) {
      const right = this.stake > 0 ? much === this.stake : this.house.chips.includes(much);
      if (phase !== "bet" || p.put > 0 || !right || much > cash) return 0;
      if (this.stake === 0) this.clock(BETS);
      this.stake = p.put = much;
      return much;
    }
    if (what === OUT) {
      if (phase !== "bet") return 0;
      const back = p.put;
      p.put = 0;
      if (![...this.players.values()].some((o) => o.put > 0)) this.stake = 0;
      return -back;
    }
    if (what === BELIEVE || what === DOUBT) {
      if (phase !== "judge" || seat !== this.judge) return 0;
      // Nothing is more than 18, so nobody could go on from there.
      if (what === DOUBT || (this.said?.many ?? TOP) < TOP) this.decides(what === BELIEVE);
      return 0;
    }
    if (what < SAY || phase !== "look" || seat !== this.turn) return 0;
    const [many, shows] = [Math.floor((what - SAY) / 3) + FLOOR + 1, (what - SAY) % 3];
    if (many > bar && many <= TOP) this.says(many, shows);
    return 0;
  }

  // --- Walking away ---

  /** Whoever gets up in the middle of a game leaves what they put in. */
  protected holdsOf(p: Gambler): number {
    return this.phase === "bet" ? p.put : 0;
  }
  /** A game does not go on after a reload: then everybody who was still in it has their own money back. */
  override owed(seat: number): number {
    const plays = this.phase !== "bet" && this.winner === null && this.alive.includes(seat);
    return super.owed(seat) + (plays ? this.stake : 0);
  }
  protected gone(seat: number, p: Gambler) {
    const { phase } = this;
    if (phase === "bet") {
      this.house.gets(p.put);
      if (![...this.players.values()].some((o) => o.put > 0)) this.stake = 0;
    }
    if (this.players.size === 0 || phase === "bet" || this.winner !== null) return;
    const chair = this.chairs.find((c) => c.seat === seat);
    if (!chair || chair.hearts === 0) return;
    chair.hearts = 0;
    this.settles();
    if (this.winner !== null) {
      this.phase = "told";
      this.clock(LIT);
      this.opened = this.eyes.filter((_, k) => k !== this.outside);
    } else if (phase !== "told" && [this.turn, this.judge].includes(seat)) {
      this.holds = false;
      this.fresh();
      this.asksToShake(this.after(seat, this.alive));
    }
  }

  view(seat: number): Own<LiarView> {
    const own = this.at(seat) ?? this.joins();
    const { phase, stake, pot, bar, said, verdict, winner, turn } = this;
    const looked = phase === "look" || phase === "judge";
    const common = this.common(seat, own);
    return {
      ...{ ...common, way: "liar", stake, pot, bar, said, verdict, winner },
      // How long a crook takes is nobody's business.
      left: this.guestAt(this.acts) === null || phase === "bet" ? common.left : null,
      mine: looked && turn === seat ? [...this.eyes] : null,
      chairs: this.chairs.map((c) => ({ ...c })),
      ready: phase === "bet" ? this.seats.filter((s) => (this.at(s)?.put ?? 0) > 0) : [],
      plays: this.chairs.some((c) => c.seat === seat && c.guest === null),
    };
  }
}
