/**
 * The race of the tin crooks, for real money. The race itself is that of the game on the site: `@games/race`. Here is what a
 * casino adds: chips, the clock, and what a ticket is worth at every moment. Nobody knows how a race ends, and this file neither:
 * the luck of every tick is drawn while they run.
 *
 * Two ways to play, and every house has one. `jump`: while they run you jump over to another one, or take your money. `tricks`: you
 * throw a banana, or give yours an extra turn, for exactly what that is worth. So the house keeps nothing in both. Pure.
 */
import {
  asSeen,
  chancesNow,
  courseOf,
  type Deed,
  everybody,
  type LENGTHS,
  type Played,
  type Race,
  replay,
  TICK,
  tried,
} from "@games/race";
import type { Rng } from "../map/index";
import type { House } from "./house";
import type { Game, Own, Paid, View } from "./table";

export type Way = "jump" | "tricks";
/** How long a race is. On the site it can be chosen; here the day goes on. */
const LONG: keyof typeof LENGTHS = "short";
/** Seconds to bet with friends, from "everybody is ready" to the gate, and to look at what it brought. */
export const [CROOK_BETS, GATE, LOOKS] = [12, 1.6, 6] as const;
/** So many ticks more are drawn than what is on the screen, because a picture needs the one after it. */
const AHEAD = 4;
/** After the first one is home the others run on for so many ticks, and after so many everybody has seen it. */
const [ON, SEEN] = [7, 8] as const;
/**
 * What somebody does goes for the price of the tick that they saw, as long as that is no more than so many ticks ago: the news takes
 * a while to come and to go. With more a page that lies could pick the best price of the last seconds. Only at the end it is more,
 * because there a page goes slower.
 */
const [LATE, LATE_END, EARLY] = [3, 5, 1] as const;
/** How often somebody can do something in a race with tricks: with many at the machine less often. */
export const tricksFor = (riders: number): number => (riders > 4 ? 2 : 3);
/** The safe has no more than so many of the biggest bets, so a ticket never pays more than that. */
export const PAYS_MOST = 10;
/** So many winners stay on the sign. */
const SIGN = 8;
/** One tick of luck is one of so many, in four letters. */
const LUCK = 36 ** 4;

/**
 * What somebody can ask for is one byte. While they run it is what they tap, 0 to 5 for a crook and `TAKE` for their money, with
 * the tick that they saw: of that only the last five bits, and the rest follows from the clock. Before and after it is `MORE` with
 * one of `SAYS`.
 */
export const TAKE = 6;
const MORE = 7;
export const [UNDO, GO, AGAIN, CHIP, MOVE] = [0, 1, 2, 3, 9] as const;
export const says = (what: number): number => MORE + what * 8;
export const taps = (tick: number, what: number): number => (tick % 32) * 8 + what;

/** What somebody has on a race. */
export interface Ticket {
  /** Whose lane. Null: they took their money. */
  who: number | null;
  /** What it brings when that one is first. Or what they took. */
  pays: number;
  /** How often they changed it. */
  jumps: number;
}
interface Rider {
  who: number | null;
  /** Every chip by itself, so the last one can come back. */
  chips: number[];
  last: { who: number; much: number } | null;
  ready: boolean;
  ticket: Ticket | null;
  /** At which tick they changed it. */
  at: number;
  tricks: number;
  /** Dollars that this race cost them, and that it brought. */
  put: number;
  won: number;
  /** They know how it ended for them. */
  over: boolean;
}
export interface CrooksView extends View {
  game: "race";
  way: Way;
  round: number;
  phase: "bet" | "race" | "paid";
  /** Seconds left to bet, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most on one crook, and the most that a ticket can pay. */
  most: number;
  pays: number;
  /** From these four a page makes the same race: the track, the luck of every tick, what was done, and seconds since the gate. */
  course: number;
  luck: string;
  deeds: readonly Deed[];
  since: number | null;
  who: number | null;
  /** Dollars that they have in it. */
  put: number;
  ready: boolean;
  ticket: Ticket | null;
  tricks: number;
  /** The same bet as the last time, or null. */
  again: { who: number; much: number } | null;
  won: number;
  over: boolean;
  /** `who`: null when nobody may know it. */
  others: { seat: number; who: number | null; ready: boolean; jumps: number; took: boolean }[];
  /**
   * What all tickets together pay, by crook. In a race with tricks the price follows from it: whoever makes a friend richer pays
   * for that too.
   */
  all: readonly number[];
  /** Who won the last races, the newest first. */
  before: readonly number[];
}

const total = (all: readonly number[]) => all.reduce((sum, n) => sum + n, 0);
/** The luck of all ticks as text, and back. */
export const luckOf = (text: string): number[] =>
  Array.from({ length: text.length / 4 }, (_, k) =>
    Number.parseInt(text.slice(k * 4, k * 4 + 4), 36),
  );
export const raceOf = ({ course, luck, deeds }: Pick<CrooksView, "course" | "luck" | "deeds">) =>
  replay({ course: courseOf(course, LONG), luck: luckOf(luck), deeds });
/** The most on this crook: with a small chance only a small bet fits. */
export const mostOn = (chance: number, { most, pays }: Pick<CrooksView, "most" | "pays">): number =>
  Math.min(most, Math.floor(pays * chance));
/** What a ticket is worth at these chances. */
export const worthOf = ({ who, pays }: Ticket, chances: readonly number[]): number =>
  who === null ? 0 : pays * (chances[who] ?? 0);
/** What it would pay on another crook, for the same money. Null: that is more than there is in the safe. */
export function jumpTo(
  ticket: Ticket,
  to: number,
  chances: readonly number[],
  most: number,
): number | null {
  const chance = chances[to] ?? 0;
  const pays = chance > 0 ? worthOf(ticket, chances) / chance : Number.POSITIVE_INFINITY;
  return pays > 0 && pays <= most ? pays : null;
}
/**
 * What a banana or an extra turn costs, in a race as it is on the screen: just as much as all tickets together get better by it.
 * Never less than `least`, also when a friend loses by it. Null: it makes no sense now.
 */
export function priceOf(
  seen: Race,
  who: number,
  own: number | null,
  all: readonly number[],
  least: number,
): number | null {
  if (seen.first) return null;
  const then = tried(seen, [seen.ticks.length - 1, who, who === own ? 1 : 0, 0]);
  if (!then) return null;
  const [before, after] = [chancesNow(seen), chancesNow(then)];
  const more = all.reduce((sum, pays, k) => sum + pays * ((after[k] ?? 0) - (before[k] ?? 0)), 0);
  return Math.max(least, Math.round(more));
}
/** The least that a trick costs in this house. */
export const leastOf = (chips: readonly number[]): number =>
  Math.max(1, Math.round((chips[0] ?? 5) / 5));

export class Crooks implements Game {
  private readonly riders = new Map<number, Rider>();
  private phase: CrooksView["phase"] = "bet";
  private round = 0;
  private left: number = CROOK_BETS;
  private course = 0;
  private luck: number[] = [];
  private deeds: Deed[] = [];
  /** The race as far as it is drawn. */
  private race: Played;
  /** The chances before it: those are the prices of the bets. */
  private start: readonly number[] = [];
  /** Seconds since the gate opened. */
  private clock = 0;
  /** All of it is drawn. */
  private drawn = false;
  private readonly before: number[] = [];
  /** What somebody took while they still run. */
  private readonly due: Paid[] = [];
  constructor(
    private readonly way: Way,
    private readonly house: House,
    private readonly rng: Rng,
  ) {
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) {
      const luck = Array.from({ length: 90 }, () => rng.int(LUCK));
      const course = courseOf(rng.int(2 ** 30), LONG);
      this.before.push(replay({ course, luck, deeds: [] }).first?.who ?? -1);
    }
    this.race = this.opens();
  }
  /** Another track, and nobody runs yet. */
  private opens(): Played {
    this.course = this.rng.int(2 ** 30);
    Object.assign(this, { luck: [], deeds: [], clock: 0, drawn: false, phase: "bet" });
    this.left = CROOK_BETS;
    this.race = this.replays();
    this.start = chancesNow(this.race);
    return this.race;
  }
  private replays(): Played {
    const { luck, deeds } = this;
    return replay({ course: courseOf(this.course, LONG), luck, deeds });
  }
  private get most() {
    const { most } = this.house;
    return { most, pays: most * PAYS_MOST };
  }
  /** The tick that is on the screens now, more or less. */
  private get tick(): number {
    return Math.max(0, Math.floor(this.clock / TICK + 1e-6));
  }

  sit(seat: number) {
    if (this.riders.has(seat)) return;
    this.riders.set(seat, {
      ...{ who: null, chips: [], last: null, ready: false, ticket: null, at: 0 },
      ...{ tricks: 0, put: 0, won: 0, over: false },
    });
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const r = this.riders.get(seat);
    if (!r) return 0;
    const [does, more] = [what % 8, what >> 3];
    if (does !== MORE)
      return this.phase === "race" ? this.acts(seat, r, does, more, much, cash) : 0;
    if (this.phase === "paid" && more === GO) r.ready = true;
    if (this.phase !== "bet") return 0;
    if (more === UNDO) {
      r.ready = false;
      return -(r.chips.pop() ?? 0);
    }
    if (more === GO) {
      r.ready ||= r.who !== null && r.chips.length > 0;
      return 0;
    }
    if (r.ready) return 0;
    if (more === AGAIN) {
      const same = this.same(r);
      if (!same || same.much !== much || much > cash) return 0;
      this.begins();
      Object.assign(r, { who: same.who, chips: [same.much] });
      return much;
    }
    if (more >= MOVE) {
      const who = more - MOVE;
      if (who < everybody.length && this.fits(who, total(r.chips))) r.who = who;
      return 0;
    }
    const who = more - CHIP;
    const fits = this.house.chips.includes(much) && much <= cash;
    if (!fits || !this.fits(who, total(r.chips) + much)) return 0;
    this.begins();
    r.who = who;
    r.chips.push(much);
    return much;
  }
  private fits(who: number, much: number): boolean {
    return much <= mostOn(this.start[who] ?? 0, this.most);
  }
  /** What they had the last time, when it fits now: another track is another chance. */
  private same({ last, chips }: Rider): Rider["last"] {
    return last && chips.length === 0 && this.fits(last.who, last.much) ? last : null;
  }
  /** The first chip starts the clock for all of them. */
  private begins() {
    if (![...this.riders.values()].some((r) => r.chips.length > 0)) this.left = CROOK_BETS;
  }

  /** Something they do while the crooks run, at what they saw. */
  private acts(seat: number, r: Rider, what: number, bits: number, much: number, cash: number) {
    const newest = this.tick + EARLY;
    const saw = newest - ((((newest - bits) % 32) + 32) % 32);
    const { ticket } = r;
    if (!ticket || ticket.who === null) return 0;
    // A page that is further behind counts too, or their finger does nothing. Then it goes for the oldest price that still counts.
    const at = Math.max(0, r.at, saw, this.tick - (this.race.first ? LATE_END : LATE));
    // What they saw is exactly what it goes for, also when more is drawn already.
    const seen = asSeen(this.race, Math.min(at, this.luck.length));
    if (seen.first) return 0;
    if (this.way === "tricks") return this.trick(seat, r, seen, what, at, much, cash);
    const chances = chancesNow(seen);
    if (what === TAKE) {
      const worth = Math.round(worthOf(ticket, chances));
      if (worth <= 0) return 0;
      Object.assign(r, { ticket: { ...ticket, who: null, pays: worth }, at, over: true });
      r.won = this.house.gives(worth);
      this.due.push({ seat, much: r.won, bet: r.put });
      return 0;
    }
    if (what === ticket.who) return 0;
    const pays = jumpTo(ticket, what, chances, this.most.pays);
    if (pays === null) return 0;
    Object.assign(r, { ticket: { who: what, pays, jumps: ticket.jumps + 1 }, at });
    return 0;
  }
  private trick(
    seat: number,
    r: Rider,
    seen: Race,
    who: number,
    at: number,
    most: number,
    cash: number,
  ): number {
    if (r.tricks <= 0 || who >= everybody.length) return 0;
    const own = r.ticket?.who ?? null;
    const price = priceOf(seen, who, own, this.all, leastOf(this.house.chips));
    // Never for more than what stood on the button: somebody else can have been faster.
    if (price === null || price > most || price > cash) return 0;
    // It works from the very moment that the price is made for. One tick later they can have fallen, and then a turn is worth much
    // more than it costs: two friends made three percent out of that.
    this.deeds.push([at, who, who === own ? 1 : 0, seat]);
    this.race = this.replays();
    // Another one can be first now, and then there may be more to draw.
    this.drawn = false;
    r.tricks--;
    r.put += price;
    this.house.gets(price);
    return price;
  }
  /** What all tickets together pay, by crook. */
  private get all(): number[] {
    const all = everybody.map(() => 0);
    for (const { ticket } of this.riders.values()) {
      if (ticket && ticket.who !== null) all[ticket.who] = (all[ticket.who] ?? 0) + ticket.pays;
    }
    return all;
  }

  step(dt: number): Paid[] {
    const paid = this.due.splice(0);
    const all = [...this.riders.values()];
    if (this.phase === "bet") {
      if (!all.some((r) => r.chips.length > 0)) return paid;
      if (all.length > 1) this.left -= dt;
      if (this.left <= 0 || all.every((r) => r.ready)) this.runs();
    } else if (this.phase === "race") {
      this.clock += dt;
      this.draws();
      const { first } = this.race;
      if (first && this.drawn && this.clock / TICK >= Math.ceil(first.at) + SEEN) {
        return [...paid, ...this.comesHome(first.who)];
      }
    } else {
      this.left -= dt;
      if (this.left > 0 && !(all.length > 0 && all.every((r) => r.ready))) return paid;
      for (const r of all) {
        Object.assign(r, { who: null, ready: false, ticket: null, put: 0, won: 0, over: false });
      }
      this.opens();
    }
    return paid;
  }
  /** No more bets. The gate opens in a moment. */
  private runs() {
    for (const r of this.riders.values()) {
      const put = total(r.chips);
      const { who } = r;
      if (who === null || put === 0) continue;
      r.ticket = { who, pays: put / (this.start[who] || 1), jumps: 0 };
      Object.assign(r, { put, chips: [], last: { who, much: put }, at: 0 });
      r.tricks = this.way === "tricks" ? tricksFor(this.riders.size) : 0;
      this.house.gets(put);
    }
    this.round++;
    this.phase = "race";
    this.clock = -GATE;
    this.draws();
  }
  /** As much luck as the pictures need, and no more: then nobody can know what comes. */
  private draws() {
    if (this.drawn) return;
    const needs = this.tick + AHEAD;
    if (this.luck.length >= needs) return;
    while (this.luck.length < needs) this.luck.push(this.rng.int(LUCK));
    this.race = this.replays();
    const { first } = this.race;
    this.drawn = first !== null && this.luck.length >= Math.ceil(first.at) + ON;
  }
  private comesHome(first: number): Paid[] {
    [this.phase, this.left] = ["paid", LOOKS];
    this.before.unshift(first);
    this.before.length = SIGN;
    return [...this.riders].flatMap(([seat, r]) => {
      const { ticket, put } = r;
      r.ready = false;
      if (!ticket || ticket.who === null) return [];
      r.over = true;
      // The cop had all six: nobody could win, so everybody gets back what they put in.
      const much = first < 0 ? put : ticket.who === first ? ticket.pays : 0;
      r.won = much > 0 ? this.house.gives(much) : 0;
      return r.won > 0 ? [{ seat, much: r.won, bet: put }] : [];
    });
  }

  /** Their chips, or what their ticket is worth at this very moment: whoever leaves gains nothing by it, and loses nothing. */
  owed(seat: number): number {
    const r = this.riders.get(seat);
    if (!r) return 0;
    const taken = this.due.find((p) => p.seat === seat)?.much ?? 0;
    if (this.phase === "bet") return total(r.chips) + taken;
    if (this.phase !== "race" || !r.ticket) return taken;
    return Math.round(worthOf(r.ticket, chancesNow(asSeen(this.race, this.tick)))) + taken;
  }
  leave(seat: number): number {
    const much = this.owed(seat);
    const at = this.due.findIndex((p) => p.seat === seat);
    const [taken] = at >= 0 ? this.due.splice(at, 1) : [];
    if (this.phase === "race") this.house.gives(much - (taken?.much ?? 0));
    this.riders.delete(seat);
    return much;
  }
  view(seat: number): Own<CrooksView> {
    const { phase, house, round, way, course, luck, clock, riders } = this;
    this.sit(seat);
    const own = riders.get(seat) as Rider;
    const waits = phase === "bet" && riders.size > 1;
    const busy = [...riders.values()].some((r) => r.chips.length > 0);
    const secret = way === "tricks" && phase !== "paid";
    return {
      ...{ game: "race", way, round, phase, chips: house.chips, ...this.most, course },
      ...{ left: waits && busy ? Math.max(0, this.left) : null, of: CROOK_BETS },
      luck: luck.map((n) => n.toString(36).padStart(4, "0")).join(""),
      ...{ deeds: [...this.deeds], since: phase === "bet" ? null : Math.round(clock * 100) / 100 },
      who: phase === "bet" ? own.who : (own.ticket?.who ?? null),
      put: phase === "bet" ? total(own.chips) : own.put,
      ...{ ready: own.ready, ticket: own.ticket && { ...own.ticket }, tricks: own.tricks },
      again: phase === "bet" ? this.same(own) : null,
      ...{ won: own.won, over: own.over },
      others: [...riders]
        .filter(([n]) => n !== seat)
        .sort(([p], [q]) => p - q)
        .map(([n, r]) => ({
          ...{ seat: n, ready: r.ready, jumps: r.ticket?.jumps ?? 0 },
          who: secret ? null : phase === "bet" ? r.who : (r.ticket?.who ?? null),
          took: r.ticket !== null && r.ticket.who === null,
        })),
      ...{ all: way === "tricks" && phase === "race" ? this.all : [], before: [...this.before] },
    };
  }
}
