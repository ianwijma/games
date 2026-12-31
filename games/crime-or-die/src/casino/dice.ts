/**
 * Two dice for real money, thrown from your own hand. The dice and the bets are those of the game on the site: `@games/tumble`. Here
 * is what a casino adds: chips, the clock, and what is yours when you walk away.
 *
 * Two ways to play, and every house has one. `number`: a number is thrown, and then the question is what comes first, that number or
 * a 7. `jump`: your bet grows with every throw, and a 7 takes it. The house keeps nothing in both: at every moment a bet is worth
 * exactly what stands on it, so whoever leaves takes just that. The numbers are drawn here, when somebody let go. Pure.
 */
import { type DiceTable, readThrown, type Thrown } from "@games/tumble";
import {
  BOXES,
  boxOf,
  FIELDS,
  growsBy,
  isBox,
  isOpen,
  landsOn,
  type Stake,
} from "@games/tumble/craps";
import type { Rng } from "../map/num";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import type { Game, Paid } from "./game";
import type { Own, View } from "./gameview";
import { type House, levelOf } from "./house";
import type { Maker, Shop } from "./maker";

export type Way = "number" | "jump";
/** A table that you see from its long side, so it fits below the city. In centimetres, from its middle. */
export const LOW: DiceTable = { wide: 17, deep: 12 };
/** `jump`: they take their money. */
export const TAKE = 4;
/** Seconds with friends: to bet, to throw, and to choose. Alone nobody waits. */
export const [DICE_BETS, THROWS, CHOOSES] = [12, 12, 8] as const;
/** Seconds that a result stays: one that decides something, and one that does not. And so many more when the dealer looks away. */
const [LONG, BRIEF, SLOW] = [2.6, 1, 2.5] as const;
/** What a page may say that a throw takes, in seconds. */
const TAKES = [0.3, 5] as const;
/** So much later the money comes. Never before the dice lie still: a page of a friend begins with them a moment later. */
const AFTER = 0.25;
/** At the most so many of the biggest bets: more is not in the safe. */
export const PAYS_MOST = 10;
/** So many results stay on the sign. */
const SIGN = 10;

/** What a throw is on its way: where the hand let go, how far aside, how fast, the seed, and how many milliseconds it takes. */
export type Hand = readonly number[];
export const handOf = ({ from, aside, speed, seed }: Thrown, takes: number): Hand => [
  ...from,
  ...[aside, speed, seed, takes],
];
/** Throws for when nobody does: how far aside, how fast, the seed, and how many milliseconds. Worked out before; a test does it again. */
export const HANDS: readonly (readonly [
  aside: number,
  speed: number,
  seed: number,
  takes: number,
])[] = [
  ...([
    [0.12, 302, 77632, 1279],
    [0.02, 219, 26734, 1023],
    [0.12, 316, 76524, 1217],
    [0.01, 215, 80286, 1098],
    [-0.05, 273, 52250, 1054],
    [-0.13, 204, 25911, 800],
    [0.16, 222, 29378, 1523],
    [-0.13, 256, 87551, 756],
  ] as const),
  ...([
    [-0.03, 316, 57971, 1054],
    [-0.15, 198, 18062, 700],
    [-0.08, 219, 45802, 1067],
    [-0.25, 237, 66794, 731],
    [-0.12, 309, 43417, 1217],
    [-0.07, 230, 15483, 1186],
    [0.3, 247, 74843, 1048],
    [-0.23, 196, 64141, 669],
  ] as const),
  ...([
    [-0.07, 291, 39437, 700],
    [0.09, 282, 70044, 1248],
    [0.21, 226, 81370, 1061],
    [0.2, 196, 93193, 1179],
    [0.04, 284, 26275, 1142],
    [0.07, 187, 49572, 744],
    [0.03, 287, 63390, 787],
    [-0.12, 280, 37914, 1273],
  ] as const),
];
const FROM = [0, 6, 7] as const;

export interface Roll {
  n: number;
  eyes: readonly [number, number];
  thrown: Thrown;
}
/** What a throw brought somebody. */
interface Brings {
  /** Dollars that they get now. */
  money: number;
  stays: Stake[];
  /** `jump`: what they have on it after this. 0: gone, or taken. */
  pot: number;
  /** What was decided about, and how much richer or poorer it made them. */
  bet: number;
  gain: number;
}
interface Player {
  /** Every chip by itself, in the order they went down, so the last one can come back. */
  chips: Stake[];
  /** What is on the table and cannot be taken back. */
  stays: Stake[];
  /** `jump`: what they have on it now, to the last part of a cent. 0: they are off. And what it cost them. */
  pot: number;
  put: number;
  /** What they took the last time, until they bet again. And how often they took their money here. */
  took: number;
  jumps: number;
  /** What they put down the last time, for "Again". */
  last: Stake[];
  ready: boolean;
  /** Of the last throw. */
  bet: number;
  gain: number;
  /** What the throw in the air brings. */
  brings: Brings | null;
  /** They put down a chip too late. */
  late: boolean;
}
export interface DiceTableView extends View {
  game: "craps";
  way: Way;
  round: number;
  /**
   * - bet: chips go down. throw: it waits for the dice. roll: they fly. told: they lie there.
   * - choose (`jump`): the others decide whether they stay on.
   */
  phase: "bet" | "throw" | "roll" | "told" | "choose";
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most on something simple: of a field see `mostOn`. */
  most: number;
  seat: number;
  thrower: number;
  /** How many throws there were at this table. */
  thrown: number;
  roll: Roll | null;
  /** `number`: what they throw for. */
  point: number | null;
  /** It is the first throw after the bets. */
  first: boolean;
  mine: Stake[];
  /** `jump`: what they have on it, and what that cost them. */
  pot: number;
  put: number;
  /** What they took the last time, until they bet again. And how often they took their money here. */
  took: number;
  jumps: number;
  ready: boolean;
  /** Dollars of the same bets as the last time, or 0. */
  again: number;
  /** What the last throw decided about for them, and how much richer or poorer it made them. */
  bet: number;
  gain: number;
  others: { seat: number; bets: Stake[]; pot: number; ready: boolean; gain: number }[];
  /** What was thrown, the newest first. */
  before: number[];
  /** Nobody looks: on this field a chip still fits, of so much at most. */
  late?: Stake;
}

const total = (all: readonly Stake[]) => all.reduce((sum, [, much]) => sum + much, 0);
/** Together, by field. */
function heaps(all: readonly Stake[]): Stake[] {
  const sums = new Map<number, number>();
  for (const [f, much] of all) sums.set(f, (sums.get(f) ?? 0) + much);
  return [...sums];
}
/** The most on a field: on a box, and on one throw, half of what goes on something simple. Never less than the smallest chip. */
export const mostOn = (field: number, most: number, chips: readonly number[]): number =>
  Math.max(chips[0] ?? 1, field < 2 ? most : Math.floor(most / 2));

export class DiceGame implements Game<DiceTableView> {
  private readonly players = new Map<number, Player>();
  private phase: DiceTableView["phase"];
  private left = 0;
  private of = 0;
  private round = 0;
  private thrower = 0;
  private thrown = 0;
  private roll: Roll | null = null;
  private point: number | null = null;
  private first = false;
  private readonly before: number[] = [];
  blind = false;
  /** Money for who was too late, and quick enough. */
  private readonly slipped: Paid[] = [];
  constructor(
    private readonly way: Way,
    private readonly house: House,
    private readonly rng: Rng,
  ) {
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) this.before.push(this.die() + this.die());
    this.phase = this.begins();
  }
  private die(): number {
    return this.rng.int(6) + 1;
  }
  /** Exactly fair, in whole dollars: half a dollar is a dollar in one of two times. */
  private fairly(much: number): number {
    const whole = Math.floor(much + 1e-9);
    return whole + (this.rng.next() < much - whole ? 1 : 0);
  }
  private get seats(): number[] {
    return [...this.players.keys()].sort((p, q) => p - q);
  }
  private get alone(): boolean {
    return this.players.size < 2;
  }
  private at(seat: number): Player {
    const old = this.players.get(seat);
    if (old) return old;
    const own: Player = {
      ...{ chips: [], stays: [], pot: 0, put: 0, took: 0, jumps: 0, last: [], ready: false },
      ...{ bet: 0, gain: 0, brings: null, late: false },
    };
    if (this.players.size === 0) this.thrower = seat;
    this.players.set(seat, own);
    return own;
  }
  sit(seat: number) {
    this.at(seat);
  }
  /** The clock of this phase. Nobody hears of it when they are alone. */
  private clock(seconds: number) {
    [this.left, this.of] = [seconds, seconds];
  }

  // --- A round ---

  /** Nothing on the table yet. First a number has to come, or they bet at once. */
  private begins(): DiceTableView["phase"] {
    [this.point, this.first] = [null, false];
    for (const p of this.players.values()) {
      Object.assign(p, { stays: [], pot: 0, ready: false });
    }
    if (this.way === "jump") return this.bets();
    this.clock(THROWS);
    this.phase = "throw";
    return this.phase;
  }
  private bets(): DiceTableView["phase"] {
    this.round++;
    for (const p of this.players.values()) p.ready = false;
    this.clock(DICE_BETS);
    this.phase = "bet";
    return this.phase;
  }
  /** No more bets. */
  private closes() {
    for (const p of this.players.values()) {
      const all = heaps(p.chips);
      if (all.length > 0) p.last = all;
      p.chips = [];
      if (this.way === "jump") [p.pot, p.put, p.took] = [total(all), total(all), 0];
      else p.stays = all;
    }
    this.first = true;
    // Who has nothing on it does not throw for the others.
    if (this.way === "jump" && !this.isOn(this.thrower)) this.passes(true);
    this.asks();
  }
  private isOn(seat: number): boolean {
    return (this.players.get(seat)?.pot ?? 0) > 0;
  }
  /** Somebody has to throw. */
  private asks() {
    this.phase = "throw";
    this.clock(THROWS);
  }
  /** The dice go to the next one round the table: `on`, to somebody who is still on. */
  private passes(on = false) {
    const seats = this.seats.filter((s) => !on || this.isOn(s));
    this.thrower = seats.find((s) => s > this.thrower) ?? seats[0] ?? 0;
  }

  /** Lets go of the dice. What it brings is known now, and nobody can change a thing any more. */
  throws(seat: number, n: number, hand: Hand) {
    if (this.phase !== "throw" || seat !== this.thrower || n !== this.thrown + 1) return;
    const [x, y, z, aside, speed, seed, takes = 0] = hand;
    const thrown = readThrown({ from: [x, y, z], aside, speed, seed }, LOW);
    const seconds = takes / 1000;
    if (!thrown || !(seconds >= TAKES[0] && seconds <= TAKES[1])) return;
    this.goes(thrown, seconds);
  }
  /** The table throws for who does not. */
  private throwsAlone() {
    const [aside, speed, seed, takes] = HANDS[this.rng.int(HANDS.length)] ?? [0, 240, 1, 2500];
    this.goes({ from: [...FROM], aside, speed, seed }, takes / 1000);
  }
  private goes(thrown: Thrown, seconds: number) {
    this.thrown++;
    const eyes = [this.die(), this.die()] as const;
    this.roll = { n: this.thrown, eyes, thrown };
    const sum = eyes[0] + eyes[1];
    for (const p of this.players.values()) p.brings = this.bringsTo(p, sum);
    this.phase = "roll";
    this.clock(seconds + AFTER);
  }
  private bringsTo(p: Player, sum: number): Brings {
    const { point, first } = this;
    const none: Brings = { money: 0, stays: p.stays, pot: p.pot, bet: 0, gain: 0 };
    if (this.way === "jump") {
      if (p.pot <= 0) return none;
      if (sum === 7) return { ...none, pot: 0, bet: p.pot, gain: -p.pot };
      const pot = p.pot * growsBy(sum);
      const most = this.house.most * PAYS_MOST;
      // There is not more in the safe: then it is over for them, and what they have is theirs.
      const all = pot >= most ? this.fairly(pot) : 0;
      return { ...none, money: all, pot: all > 0 ? 0 : pot, bet: p.pot, gain: pot - p.pot };
    }
    if (point === null) return none;
    const out: Brings = { ...none, stays: [] };
    for (const stake of p.stays) {
      const [, much] = stake;
      const [gets, stays] = landsOn(stake, { sum, point, first });
      const money = this.fairly(gets);
      out.money += money;
      if (stays) out.stays.push(stake);
      // Nothing happened to a box that did not come.
      if (stays && money === 0) continue;
      out.bet += much;
      out.gain += stays ? money : money - much;
    }
    return out;
  }
  /** The dice lie still. */
  private lands(roll: Roll): Paid[] {
    const sum = roll.eyes[0] + roll.eyes[1];
    this.before.unshift(sum);
    this.before.length = SIGN;
    const paid: Paid[] = [];
    let matters = this.way === "number" && this.point === null ? isBox(sum) : sum === this.point;
    for (const [seat, p] of this.players) {
      const { brings } = p;
      if (!brings) continue;
      const { money, stays, pot, bet, gain } = brings;
      // What is decided about was their own money. The house has it from now on, and pays from it.
      if (this.way === "number") this.house.gets(total(p.stays) - total(stays));
      else if (p.pot > 0 && pot === 0) this.house.gets(p.put);
      if (money > 0) this.house.gives(money);
      if (this.way === "jump" && money > 0) [p.took, p.jumps] = [money, p.jumps + 1];
      Object.assign(p, { stays, pot, bet, gain: Math.round(gain), brings: null, late: false });
      if (money > 0) paid.push({ seat, much: money, bet });
      matters ||= bet > 0 && this.way === "number";
    }
    this.phase = "told";
    const long = matters || sum === 7;
    this.clock((long ? LONG : BRIEF) + (this.blind && long ? SLOW : 0));
    return paid;
  }
  /** Everybody has seen it. */
  private goesOn({ eyes }: Roll) {
    const sum = eyes[0] + eyes[1];
    for (const p of this.players.values()) Object.assign(p, { bet: 0, gain: 0 });
    if (this.way === "number") {
      if (this.point === null) {
        if (!isBox(sum)) return this.asks();
        this.point = sum;
        this.bets();
        return;
      }
      this.first = false;
      if (sum !== 7 && sum !== this.point) return this.asks();
    } else {
      this.first = false;
      if (this.seats.some((s) => this.isOn(s))) return this.chooses();
    }
    if (sum === 7) this.passes();
    this.begins();
  }
  /** `jump`: who does not throw says whether they stay on. For who throws, a throw says it. */
  private chooses() {
    if (!this.isOn(this.thrower)) this.passes(true);
    const waits = this.seats.filter((s) => s !== this.thrower && this.isOn(s));
    for (const s of waits) this.at(s).ready = false;
    if (waits.length === 0) return this.asks();
    this.phase = "choose";
    this.clock(CHOOSES);
  }
  /** Somebody took their money: who throws now, and is anybody still on? */
  private jumped() {
    if (!this.seats.some((s) => this.isOn(s))) {
      // The dice go on without a 7 as well.
      this.passes();
      this.begins();
    } else if (!this.isOn(this.thrower)) {
      this.passes(true);
      // Whoever has the dice now gets all the time for it.
      if (this.phase === "throw") this.asks();
    }
  }

  // --- What somebody wants ---

  cheats(what: number): boolean {
    return what === LATE;
  }
  ask(seat: number, what: number, much: number, cash: number): number {
    const p = this.at(seat);
    if (what === LATE) return this.late(seat, p, much, cash);
    if (what === TAKE) return this.takes(seat, p);
    if (this.phase === "choose") {
      if (what === GO && p.pot > 0) p.ready = true;
      return 0;
    }
    if (this.phase !== "bet") return 0;
    if (what === UNDO) {
      p.ready = false;
      return -(p.chips.pop()?.[1] ?? 0);
    }
    if (what === GO) {
      // At `number` somebody can also only look. At `jump` there is nothing to throw for without a bet.
      if (this.way === "number" || p.chips.length > 0) p.ready = true;
      return 0;
    }
    if (p.ready) return 0;
    if (what === AGAIN) {
      const same = this.same(p);
      const costs = total(same);
      if (costs === 0 || costs !== much || costs > cash) return 0;
      this.starts();
      p.chips = same;
      return costs;
    }
    const field = what - FIELD;
    if (!this.house.chips.includes(much) || much > cash || !this.fits(p, field, much)) return 0;
    this.starts();
    p.chips.push([field, much]);
    return much;
  }
  /** The first chip starts the clock for all of them. */
  private starts() {
    if (![...this.players.values()].some((p) => p.chips.length > 0)) this.clock(DICE_BETS);
  }
  private fits({ chips }: Player, field: number, much: number): boolean {
    const { point, way, house } = this;
    const open = way === "jump" ? field === 0 : point !== null && isOpen(field, point);
    const there = heaps(chips).find(([f]) => f === field)?.[1] ?? 0;
    return open && there + much <= mostOn(field, house.most, house.chips);
  }
  /** What they had the last time, as far as it fits this number. */
  private same(p: Player): Stake[] {
    if (p.chips.length > 0) return [];
    return p.last.filter(([f, much]) => this.fits(p, f, much)).map(([f, much]) => [f, much]);
  }
  /** Their money, while the dice wait. */
  private takes(seat: number, p: Player): number {
    const waits = this.phase === "throw" || this.phase === "choose";
    if (this.way !== "jump" || !waits || this.first || p.pot <= 0) return 0;
    const much = this.fairly(p.pot);
    this.house.gives(much);
    this.house.gets(p.put);
    this.due.push({ seat, much, bet: p.put });
    Object.assign(p, { pot: 0, took: much, jumps: p.jumps + 1, ready: false });
    this.jumped();
    return 0;
  }
  private readonly due: Paid[] = [];

  /** The best field of what came out, and the biggest chip that fits on it. Null: nothing wins, or somebody looks. */
  private get slip(): Stake | null {
    const { phase, roll, house, way, point } = this;
    if (phase !== "told" || !this.blind || !roll || way === "jump" || point === null) return null;
    const sum = roll.eyes[0] + roll.eyes[1];
    const pays = Array.from({ length: FIELDS }, (_, f) => {
      if (!isOpen(f, point)) return 0;
      const [gets, stays] = landsOn([f, 1], { sum, point, first: this.first });
      return gets + (stays && gets > 0 ? 1 : 0);
    });
    const best = Math.max(...pays);
    if (best <= 1) return null;
    const field = pays.indexOf(best);
    const most = mostOn(field, house.most, house.chips);
    return [field, house.chips.filter((c) => c <= most).at(-1) ?? 1];
  }
  /** One more chip, on what won already. The dealer pays it, and gives it back. */
  private late(seat: number, p: Player, much: number, cash: number): number {
    const { house, slip, roll, point } = this;
    const fits = slip && much <= slip[1] && much <= cash && house.chips.includes(much);
    if (!fits || p.late || !roll || point === null) return 0;
    const [field] = slip;
    const sum = roll.eyes[0] + roll.eyes[1];
    const [gets, stays] = landsOn([field, much], { sum, point, first: this.first });
    p.late = true;
    house.gets(much);
    const won = house.gives(this.fairly(gets + (stays ? much : 0)));
    p.bet += much;
    p.gain += won - much;
    this.slipped.push({ seat, much: won, bet: much });
    return much;
  }

  // --- The time ---

  step(dt: number): Paid[] {
    const paid = [...this.due.splice(0), ...this.slipped.splice(0)];
    const all = [...this.players.values()];
    if (all.length === 0) return paid;
    const { phase, roll } = this;
    const last = () => {
      this.left -= dt;
      return this.left <= 0;
    };
    if (phase === "bet") {
      const some = all.some((p) => p.chips.length > 0 || p.ready);
      const late = !this.alone && some && last();
      // The clock ran out, and nobody put anything down: then they wait.
      const goes = all.every((p) => p.ready) || (late && all.some((p) => p.chips.length > 0));
      if (goes) this.closes();
      else if (late) this.clock(DICE_BETS);
    } else if (phase === "throw") {
      // Only when others wait for it.
      const waits = this.seats.some((s) => {
        const p = this.at(s);
        return s !== this.thrower && (p.pot > 0 || p.stays.length > 0 || this.point === null);
      });
      if (waits && last()) this.throwsAlone();
    } else if (phase === "choose") {
      const waits = this.seats.filter((s) => s !== this.thrower && this.isOn(s));
      if (waits.every((s) => this.at(s).ready) || last()) this.asks();
    } else if (roll && last()) {
      if (phase === "roll") return [...paid, ...this.lands(roll)];
      this.goesOn(roll);
    }
    return paid;
  }

  // --- Walking away ---

  /**
   * What is theirs at this moment. A bet on the table is worth what stands on it, always: what a throw can bring is exactly as much as
   * what it can take. Once the dice are out of a hand it is what they bring.
   */
  private holds(p: Player): number {
    const now = p.brings ?? { money: 0, stays: p.stays, pot: p.pot };
    return total(p.chips) + now.money + total(now.stays) + now.pot;
  }
  private taken(seat: number): number {
    const all = [...this.due, ...this.slipped];
    return all.reduce((sum, p) => sum + (p.seat === seat ? p.much : 0), 0);
  }
  owed(seat: number): number {
    const p = this.players.get(seat);
    return p ? Math.floor(this.holds(p) + 1e-9) + this.taken(seat) : 0;
  }
  leave(seat: number): number {
    const p = this.players.get(seat);
    if (!p) return 0;
    const own = this.fairly(this.holds(p));
    const taken = this.taken(seat);
    for (const list of [this.due, this.slipped]) {
      const rest = list.filter((one) => one.seat !== seat);
      list.splice(0, list.length, ...rest);
    }
    // What is lost in the air is for the house, and what is won there it pays.
    this.house.gets(total(p.stays) + (p.pot > 0 ? p.put : 0) + total(p.chips));
    this.house.gives(own);
    this.players.delete(seat);
    if (this.players.size === 0) {
      this.roll = null;
      this.begins();
      return own + taken;
    }
    if (this.thrower === seat) {
      this.passes(this.way === "jump" && this.phase !== "bet");
      if (this.phase === "throw") this.asks();
    }
    const waits = this.phase === "throw" || this.phase === "choose";
    if (this.way === "jump" && waits && !this.seats.some((s) => this.isOn(s))) this.begins();
    return own + taken;
  }

  view(seat: number): Own<DiceTableView> {
    const { phase, house, slip, players, point } = this;
    const own = this.at(seat);
    const clock =
      phase === "roll" || phase === "told"
        ? false
        : !this.alone &&
          (phase !== "bet" || [...players.values()].some((p) => p.chips.length > 0 || p.ready));
    const lies = (p: Player) => heaps(phase === "bet" ? p.chips : p.stays);
    return {
      ...{ game: "craps", way: this.way, round: this.round, phase },
      ...{ left: clock ? Math.max(0, this.left) : null, of: this.of },
      ...{ chips: house.chips, most: house.most, seat, thrower: this.thrower },
      ...{ thrown: this.thrown, roll: this.roll && { ...this.roll }, point, first: this.first },
      ...{ mine: lies(own), pot: own.pot, put: own.put, took: own.took, jumps: own.jumps },
      ready: own.ready,
      again: phase === "bet" ? total(this.same(own)) : 0,
      ...{ bet: own.bet, gain: own.gain, before: [...this.before] },
      others: this.seats
        .filter((s) => s !== seat)
        .map((s) => {
          const p = this.at(s);
          return { seat: s, bets: lies(p), pot: p.pot, ready: p.ready, gain: p.gain };
        }),
      ...(slip && !own.late && { late: slip }),
    };
  }
}
/** The way to play there: a real cloth where people come for it, and in a back room only your nerves. */
export const diceIn = (shop: Shop): Way => ((levelOf(shop) ?? 0) >= 1 ? "number" : "jump");
export const makesCraps: Maker<DiceTableView> = ({ house, rng, shop }) =>
  new DiceGame(diceIn(shop), house, rng);
/** What a field is called on the cloth and in a line of text. */
export const fieldText = (field: number, point: number): string =>
  field === 0
    ? `the ${point} first`
    : field === 1
      ? "the 7 first"
      : field === 2
        ? "this throw"
        : `box ${boxOf(field) ?? BOXES[0]}`;
