/**
 * An evening with three dice under a dome, for one to twenty. Somebody shakes, and then they lie there: the answer is
 * known, and nobody knows it. There are three ways to play (`config.ts`), and all bets are fair (`odds.ts`).
 *
 * The numbers are drawn here, when somebody has shaken. They are never in a view before they may be seen: not under the
 * dome, and also not for who opens it, until they have taken hold of it. In Liar who looks sees them, and nobody else.
 */
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import { type Config, DEFAULTS, guestsFor, lengthOf, readConfig, SEATS } from "./config";
import { CREW, type Guest, guestCalls, guestMoves, guestPicks } from "./crew";
import {
  AWAY,
  chanceOn,
  FIELDS,
  FLOOR,
  isRight,
  liarBelieves,
  liarSays,
  POINTS,
  sumOf,
  TOP,
} from "./odds";

export { type Config, DEFAULTS } from "./config";
export { CREW } from "./crew";

/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** Milliseconds that something stays before it goes on: what decides a round, and one die of three. */
export const [LONG, BRIEF] = [3400, 1500] as const;
/** So long the pages need to show a shake that somebody else did. */
export const SHOWS = 2000;
/** So long a computer player takes before it shakes or opens, at least, and at most so much longer. */
const TAKES = [700, 600] as const;
/** So long one of them looks under the dome, and thinks whether something is true. Then you can guess along. */
const [LOOKS, THINKS] = [1100, 3000] as const;
/** Who holds the dome open has seen the number already. The others do not wait longer than this for it. */
const HELD = 6000;

/** Somebody at the table: a friend, or who of the computer players it is (`CREW`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };
export interface Pile {
  /** A field, or null: it is put away. */
  on: number | null;
  /** Dollars that it is worth now. */
  money: number;
}
export interface Said {
  seat: number;
  /** "At least so many." */
  many: number;
}
export interface Call {
  up: boolean;
  /** How many dice were open. */
  at: number;
}

export interface State {
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  /**
   * - shake: it waits for `turn` to shake. open: for who opens it. told: that lies there now, and everybody looks.
   * - bet (open): all may move their money. guess (streak): higher, lower, or first a die.
   * - look (liar): `turn` looks, and says something. judge (liar): does `judge` believe it?
   */
  phase: "shake" | "bet" | "look" | "judge" | "guess" | "open" | "told" | "over";
  /** Who has the dome. */
  turn: number;
  /** liar: who has to believe it, and opens it when they do not. */
  judge: number | null;
  /** A round, a game or a run. The first one is 1. */
  round: number;
  /** Shakes of the whole evening, so a late tap does nothing. */
  n: number;
  /** What lies there, in the order in which it comes to light. Only the host has this. */
  eyes: number[];
  /** Those of them that are open under the dome. */
  opened: number[];
  /** So many come to light with the next lift. */
  opens: number;
  /** Who opens it has hold of the dome, and may know what comes. */
  holds: boolean;

  /** How often every total came, and the last ones, the newest first. */
  sums: number[];
  last: number[];

  /** open: what everybody has in this round, and where they want it now. Null: they did not say. */
  piles: Pile[];
  picks: (number | null)[];

  /** liar: it has to be more than this. */
  bar: number;
  said: Said | null;
  /** Which of `eyes` lies outside, for all to see. */
  out: number | null;
  /** That one stayed there, and only the other two were shaken. */
  left: boolean;
  hearts: number[];
  /** What the others think: is it a lie? And how often they were right about that. */
  smells: (boolean | null)[];
  noses: number[];
  /** What it was in the end. */
  verdict: { lie: boolean; loser: number } | null;

  /** streak: who was never wrong in this run, and their points in it. */
  still: boolean[];
  runs: number[];
  calls: (Call | null)[];
  /** They want to see a die first. */
  waits: boolean[];
  /** The totals of this run. The first one is free. */
  row: number[];

  /** Who is done with what the phase asks. */
  ready: boolean[];
  /** Who shouts for this shake. */
  shouts: boolean[];
  /** What everybody has won: dollars, or points. */
  money: number[];
  gains: number[];
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
  /** Who wants to stop, when the evening has no end of its own. */
  stops: boolean[];
}

export type Action =
  /** Lets go of the dome. `leave`: the die that lies outside stays there. */
  | { type: "shake"; n: number; leave: boolean }
  /** All you have goes to this field, or `AWAY`. Null: it stays where it is. */
  | { type: "pick"; n: number; step: number; field: number | null; ready: boolean }
  | { type: "say"; n: number; many: number; shows: number }
  | { type: "judge"; n: number; believes: boolean }
  | { type: "smell"; n: number; lie: boolean }
  /** Null: first another die. */
  | { type: "call"; n: number; step: number; up: boolean | null }
  /** Takes hold of the dome, and then has it open. */
  | { type: "hold"; n: number; step: number }
  | { type: "lift"; n: number; step: number }
  | { type: "shout"; n: number }
  | { type: "stop"; stop: boolean };

export interface View extends Omit<State, "eyes" | "out" | "missed"> {
  /** liar: what lies outside, or null. */
  out: number | null;
  /** All three, for who looked in Liar. Nobody else ever gets them. */
  mine: number[] | null;
  /** What comes to light now, for who has hold of the dome. */
  next: number[] | null;
  /** Nobody waits for them. */
  away: boolean[];
}

/** The best first. */
export const standing = (money: readonly number[]): number[] =>
  [...money.keys()].sort((a, b) => (money[b] ?? 0) - (money[a] ?? 0) || a - b);
/** Who opens the dome. */
export const openerOf = ({ judge, turn }: Pick<State, "judge" | "turn">): number => judge ?? turn;

const isAway = ({ missed }: Pick<State, "missed">, seat: number) => (missed[seat] ?? 0) >= PATIENCE;
const guestAt = ({ chairs }: Pick<State, "chairs">, seat: number): Guest | null =>
  CREW[chairs[seat]?.guest ?? -1] ?? null;
const seats = ({ chairs }: State) => [...chairs.keys()];
/** Friends who are there. */
const friends = (state: State) =>
  seats(state).filter((s) => !guestAt(state, s) && !isAway(state, s));
/** Those that are still under the dome, in the order in which they come to light. */
const hiddenOf = ({ eyes, out, opened }: State) =>
  eyes.filter((_, k) => k !== out).slice(opened.length);
const isPlayed = (state: State, seat: number) =>
  guestAt(state, seat) !== null || isAway(state, seat);
/** The clock only runs when somebody waits for somebody else. */
const patience = (state: State, now: number): number | null =>
  friends(state).length > 1 ? now + state.config.wait * 1000 : null;
const takes = (random: Random) => TAKES[0] + random.int(TAKES[1]);

// ---------------------------------------------------------------- the dome

/** Somebody has to shake now. */
function asks(state: State, random: Random, now: number): void {
  const { chairs } = state;
  state.phase = "shake";
  state.opened = [];
  state.holds = false;
  state.ready = chairs.map(() => false);
  state.shouts = chairs.map(() => false);
  state.gains = chairs.map(() => 0);
  state.deadline = isPlayed(state, state.turn) ? now + takes(random) : patience(state, now);
}
/** They lie there. Only now the numbers are drawn. */
function shaken(state: State, leave: boolean, random: Random, now: number): void {
  const draw = () => 1 + random.int(6);
  const { eyes, out } = state;
  const stays = leave && out !== null ? eyes[out] : undefined;
  state.n++;
  state.left = stays !== undefined;
  state.eyes = stays === undefined ? [draw(), draw(), draw()] : [stays, draw(), draw()];
  state.out = stays === undefined ? null : 0;
  const { mode } = state.config;
  if (mode === "open") betsOn(state, random, now + SHOWS);
  else if (mode === "liar") looks(state, now + SHOWS);
  else if (state.row.length === 0) opensNow(state, 3, random, now + SHOWS);
  else guessesOn(state, random, now + SHOWS);
}
/** The next `many` may come to light, when somebody opens it. */
function opensNow(state: State, many: number, random: Random, now: number): void {
  const opener = openerOf(state);
  state.phase = "open";
  state.opens = many;
  state.holds = false;
  state.deadline = isPlayed(state, opener) ? now + takes(random) : patience(state, now);
}
/** It is open: these are the numbers. */
function lifted(state: State, now: number): void {
  const came = hiddenOf(state).slice(0, state.opens);
  const before = [...state.opened];
  state.opened.push(...came);
  state.holds = false;
  state.phase = "told";
  const all = hiddenOf(state).length === 0;
  if (state.config.mode === "open") worthNow(state, before);
  if (!all) {
    state.deadline = now + BRIEF;
    return;
  }
  const total = sumOf(state.eyes);
  state.sums[total] = (state.sums[total] ?? 0) + 1;
  state.last = [total, ...state.last].slice(0, 12);
  const free = state.config.mode === "streak" && state.row.length === 0;
  ({ open: pays, liar: judges, streak: counts })[state.config.mode](state, total);
  state.deadline = now + (free ? BRIEF : LONG);
}
/** Everybody has seen it. */
function goesOn(state: State, random: Random, now: number): void {
  const all = hiddenOf(state).length === 0;
  ({ open: afterOpen, liar: afterLiar, streak: afterStreak })[state.config.mode](
    state,
    all,
    random,
    now,
  );
}
/** A round, a game or a run is over. Gives whether the evening is too. */
function closes(state: State): boolean {
  const most = lengthOf(state.config);
  if (most !== null && state.round >= most) {
    state.phase = "over";
    state.deadline = null;
    return true;
  }
  state.round++;
  return false;
}

// ---------------------------------------------------------------- open up

/** Every second round one of the friends shakes, so nobody waits long for the dome. */
function shakerOf(state: State, round: number): number {
  const all = seats(state);
  const people = friends(state);
  const guests = all.filter((s) => guestAt(state, s));
  const of = (list: readonly number[], k: number) => list[k % list.length] ?? 0;
  if (people.length === 0) return of(all, round - 1);
  if (guests.length === 0) return of(people, round - 1);
  return round % 2 === 1 ? of(people, (round - 1) / 2) : of(guests, round / 2 - 1);
}
function beginsOpen(state: State): void {
  state.piles = state.chairs.map(() => ({ on: null, money: state.config.each }));
  state.picks = state.chairs.map(() => null);
  state.turn = shakerOf(state, state.round);
}
/** Can they still do something with their money? */
const plays = ({ piles, opened }: State, seat: number): boolean => {
  const pile = piles[seat];
  return opened.length === 0 || (pile !== undefined && pile.on !== null && pile.money > 0);
};
function betsOn(state: State, random: Random, now: number): void {
  const { chairs, config, opened, piles } = state;
  state.phase = "bet";
  state.deadline = null;
  state.picks = chairs.map((_, s) => {
    const guest = guestAt(state, s);
    const { on, money } = piles[s] as Pile;
    if (!guest || !plays(state, s)) return null;
    if (opened.length === 0) return guestPicks(guest, random);
    return guestMoves(
      guest,
      { on: on as number, times: money / config.each, open: opened },
      random,
    );
  });
  state.ready = chairs.map((_, s) => isPlayed(state, s) || !plays(state, s));
  betsWhenReady(state, random, now);
}
function betsWhenReady(state: State, random: Random, now: number): void {
  const waits = friends(state).filter((s) => plays(state, s));
  const done = waits.filter((s) => state.ready[s]).length;
  if (done === waits.length) moves(state, random, now);
  else if (done > 0) state.deadline ??= now + state.config.wait * 1000;
}
/** Everybody chose at the same moment. Who did not say anything leaves it where it is. */
function moves(state: State, random: Random, now: number): void {
  for (const [seat, pick] of state.picks.entries()) {
    const pile = state.piles[seat] as Pile;
    if (pick !== null && plays(state, seat)) pile.on = pick === AWAY ? null : pick;
  }
  opensNow(state, 1, random, now);
}
/** A die came to light, so everything on the cloth is worth something else now. */
function worthNow(state: State, before: readonly number[]): void {
  for (const pile of state.piles) {
    if (pile.on === null || pile.money === 0) continue;
    const [was, is] = [chanceOn(pile.on, before).worth, chanceOn(pile.on, state.opened).worth];
    pile.money *= is / was;
  }
}
function pays(state: State): void {
  state.gains = state.piles.map(({ money }) => Math.round(money));
  state.money = state.money.map((has, s) => has + (state.gains[s] ?? 0));
}
function afterOpen(state: State, all: boolean, random: Random, now: number): void {
  if (!all) {
    betsOn(state, random, now);
    return;
  }
  if (closes(state)) return;
  beginsOpen(state);
  asks(state, random, now);
}

// ---------------------------------------------------------------- liar

const living = ({ hearts }: State) => [...hearts.keys()].filter((s) => (hearts[s] ?? 0) > 0);
/** Who sits next to them and still has a heart. */
function nextTo(state: State, seat: number, may: (s: number) => boolean): number {
  const many = state.chairs.length;
  for (let k = 1; k <= many; k++) if (may((seat + k) % many)) return (seat + k) % many;
  return seat;
}
function beginsLiar(state: State): void {
  state.hearts = state.chairs.map(() => state.config.hearts);
  state.turn = (state.round - 1) % state.chairs.length;
  freshLiar(state);
}
/** Nothing was said yet, and all three are under the dome. */
function freshLiar(state: State): void {
  state.bar = FLOOR;
  state.said = null;
  state.judge = null;
  state.out = null;
  state.left = false;
  state.verdict = null;
  state.smells = state.chairs.map(() => null);
}
function looks(state: State, now: number): void {
  state.phase = "look";
  state.said = null;
  state.judge = null;
  state.smells = state.chairs.map(() => null);
  state.deadline = isPlayed(state, state.turn) ? now + LOOKS : patience(state, now);
}
function says(state: State, many: number, shows: number, now: number): void {
  const judge = nextTo(state, state.turn, (s) => (state.hearts[s] ?? 0) > 0);
  state.said = { seat: state.turn, many };
  state.out ??= shows;
  state.judge = judge;
  state.phase = "judge";
  // The pages show how that die slides out. How long it takes says nothing about what they will do.
  state.deadline = isPlayed(state, judge) ? now + THINKS : patience(state, now);
}
/** For who does not say anything: the truth, or as little as they can. */
function saysPlainly(state: State, now: number): void {
  const { eyes, bar } = state;
  says(state, Math.max(bar + 1, sumOf(eyes)), eyes.indexOf(Math.max(...eyes)), now);
}
function decides(state: State, believes: boolean, random: Random, now: number): void {
  const { said, judge } = state;
  if (!said || judge === null) return;
  if (!believes) {
    opensNow(state, 1, random, now);
    return;
  }
  state.bar = said.many;
  state.turn = judge;
  state.judge = null;
  asks(state, random, now);
}
/** All three are open: was it a lie? */
function judges(state: State, total: number): void {
  const { said, judge, hearts, smells, noses } = state;
  if (!said || judge === null) return;
  const lie = said.many > total;
  const loser = lie ? said.seat : judge;
  const out = hearts.filter((h) => h === 0).length;
  hearts[loser] = (hearts[loser] ?? 1) - 1;
  for (const [s, smelled] of smells.entries()) {
    if (smelled === lie) noses[s] = (noses[s] ?? 0) + 1;
  }
  state.verdict = { lie, loser };
  // A point for everybody who was out before you.
  if (hearts[loser] === 0) wins(state, loser, out);
}
function wins(state: State, seat: number, much: number): void {
  state.gains[seat] = (state.gains[seat] ?? 0) + much;
  state.money[seat] = (state.money[seat] ?? 0) + much;
}
function afterLiar(state: State, all: boolean, random: Random, now: number): void {
  if (!all) {
    opensNow(state, 1, random, now);
    return;
  }
  const { verdict, hearts } = state;
  const alive = living(state);
  const people = alive.filter((s) => !guestAt(state, s));
  // Nobody wants to look on for minutes: when only computer players are left, it is over.
  if (alive.length <= 1 || people.length === 0) {
    const order = [...alive].sort((a, b) => (hearts[a] ?? 0) - (hearts[b] ?? 0) || b - a);
    const out = state.chairs.length - alive.length;
    for (const [k, seat] of order.entries()) wins(state, seat, out + k);
    if (closes(state)) return;
    beginsLiar(state);
  } else {
    const loser = verdict?.loser ?? 0;
    const lives = (s: number) => (hearts[s] ?? 0) > 0;
    freshLiar(state);
    state.turn = lives(loser) ? loser : nextTo(state, loser, lives);
  }
  asks(state, random, now);
}

// ---------------------------------------------------------------- streak

function beginsStreak(state: State): void {
  const { chairs } = state;
  state.still = chairs.map(() => true);
  state.runs = chairs.map(() => 0);
  state.calls = chairs.map(() => null);
  state.waits = chairs.map(() => false);
  state.row = [];
  state.turn = shakesStreak(state, state.round - 2);
}
/** The next friend who is still in: they play on, so they shake. */
function shakesStreak(state: State, after: number): number {
  const people = friends(state).filter((s) => state.still[s]);
  const from = ((after % state.chairs.length) + state.chairs.length) % state.chairs.length;
  return nextTo(state, from, (s) => (people.length > 0 ? people.includes(s) : true));
}
/** They have not said it yet. */
const asked = ({ still, calls }: State, seat: number): boolean =>
  still[seat] === true && calls[seat] === null;
function guessesOn(state: State, random: Random, now: number): void {
  const { chairs, opened, row } = state;
  const last = row.at(-1) as number;
  state.phase = "guess";
  state.deadline = null;
  state.waits = chairs.map(() => false);
  if (opened.length === 0) state.calls = chairs.map(() => null);
  for (const s of seats(state)) {
    const guest = guestAt(state, s);
    if (guest && asked(state, s))
      calls(state, s, guestCalls(guest, { last, open: opened }, random));
    else if (isAway(state, s) && asked(state, s)) callsPlainly(state, s);
  }
  state.ready = chairs.map((_, s) => !asked(state, s) || state.waits[s] === true);
  callsWhenReady(state, random, now);
}
function calls(state: State, seat: number, up: boolean | null): void {
  if (up === null) state.waits[seat] = true;
  else state.calls[seat] = { up, at: state.opened.length };
}
/** For who does not say anything: first a die, and at the end what is the most likely. */
function callsPlainly(state: State, seat: number): void {
  const { opened, row } = state;
  const last = row.at(-1) as number;
  const left = (last - sumOf(opened)) / Math.max(1, 3 - opened.length);
  calls(state, seat, opened.length < 2 ? null : left <= 3.5);
}
function callsWhenReady(state: State, random: Random, now: number): void {
  const waits = friends(state).filter(
    (s) => asked(state, s) || state.calls[s]?.at === state.opened.length,
  );
  const done = waits.filter((s) => state.ready[s]).length;
  if (done === waits.length) opensNow(state, 1, random, now);
  else if (done > 0) state.deadline ??= now + state.config.wait * 1000;
}
function counts(state: State, total: number): void {
  const { row } = state;
  const last = row.at(-1);
  state.row = [...row, total];
  if (last === undefined) return;
  for (const [seat, call] of state.calls.entries()) {
    if (!state.still[seat] || !call) continue;
    if (!isRight(call.up, last, total)) {
      state.still[seat] = false;
      continue;
    }
    const much = POINTS[call.at as 0 | 1 | 2] ?? 1;
    state.runs[seat] = (state.runs[seat] ?? 0) + much;
    wins(state, seat, much);
  }
}
function afterStreak(state: State, all: boolean, random: Random, now: number): void {
  if (!all) {
    if (seats(state).some((s) => asked(state, s))) guessesOn(state, random, now);
    else opensNow(state, 1, random, now);
    return;
  }
  // It goes on as long as one of the friends was never wrong.
  if (friends(state).some((s) => state.still[s])) state.turn = shakesStreak(state, state.turn);
  else if (closes(state)) return;
  else beginsStreak(state);
  asks(state, random, now);
}

// ---------------------------------------------------------------- the game

/** The clock ran out for these. */
function misses(state: State, late: readonly number[]): void {
  for (const seat of late) state.missed[seat] = (state.missed[seat] ?? 0) + 1;
}
const isWhole = (n: unknown, least: number, most: number): n is number =>
  Number.isInteger(n) && (n as number) >= least && (n as number) <= most;

export const game = defineGame<State, Action, View, Config>({
  id: "three-dice",
  version: 1,
  minPlayers: 1,
  maxPlayers: SEATS,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, random, config, now }) {
    const chairs: Chair[] = players.map((player) => ({ player, guest: null }));
    const crew = [...CREW.keys()];
    // Nobody can lie to themselves.
    const least = config.mode === "liar" && players.length === 1 ? 1 : 0;
    const many = Math.max(least, guestsFor(config, players.length));
    for (let k = 0; k < Math.min(many, SEATS - players.length, CREW.length); k++) {
      const [guest = 0] = crew.splice(random.int(crew.length), 1);
      chairs.push({ player: null, guest });
    }
    const none = () => chairs.map(() => 0);
    const nobody = () => chairs.map(() => false);
    const nothing = () => chairs.map(() => null);
    const state: State = {
      ...{ config: { ...config }, chairs, phase: "shake", turn: 0, judge: null, round: 1, n: 0 },
      ...{ eyes: [], opened: [], opens: 1, holds: false },
      ...{ sums: Array.from({ length: 19 }, () => 0), last: [] },
      ...{ piles: chairs.map(() => ({ on: null, money: 0 })), picks: nothing() },
      ...{ bar: FLOOR, said: null, out: null, left: false, hearts: none() },
      ...{ smells: nothing(), noses: none(), verdict: null },
      ...{ still: nobody(), runs: none(), calls: nothing(), waits: nobody(), row: [] },
      ...{ ready: nobody(), shouts: nobody(), money: none(), gains: none() },
      ...{ deadline: null, missed: none(), stops: nobody() },
    };
    ({ open: beginsOpen, liar: beginsLiar, streak: beginsStreak })[config.mode](state);
    asks(state, random, now);
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You do not sit at this table");
    if (state.phase === "over") throw new GameError("The evening is over");
    const { phase, opened, n } = state;
    /** It is about what lies there now, and it is up to them. */
    const now_ = (own: State["phase"], who = seat, step = opened.length) => {
      const late = phase !== own || !("n" in action) || action.n !== n || step !== opened.length;
      if (late) throw new GameError("That moment is over");
      if (who !== seat) throw new GameError("That is not up to you now");
      state.missed[seat] = 0;
    };
    switch (action.type) {
      case "shake": {
        now_("shake", state.turn);
        if (action.leave === true && state.out === null) throw new GameError("Nothing lies there");
        return shaken(state, action.leave === true, random, now);
      }
      case "pick": {
        now_("bet", seat, action.step);
        const { field } = action;
        if (!plays(state, seat)) throw new GameError("You have nothing on the cloth");
        const good =
          field === null ||
          field === AWAY ||
          (isWhole(field, 0, FIELDS - 1) && chanceOn(field, opened).worth > 0);
        if (!good) throw new GameError("That cannot come any more");
        state.picks[seat] = field;
        state.ready[seat] = action.ready === true;
        return betsWhenReady(state, random, now);
      }
      case "say": {
        now_("look", state.turn);
        if (!isWhole(action.many, state.bar + 1, TOP)) {
          throw new GameError(`Say more than ${state.bar}`);
        }
        if (state.out === null && !isWhole(action.shows, 0, 2)) throw new GameError("Show a die");
        return says(state, action.many, action.shows, now);
      }
      case "judge": {
        now_("judge", state.judge ?? -1);
        // Nothing is more than 18, so nobody could go on from there.
        if (action.believes === true && state.said?.many === TOP) {
          throw new GameError(`Nobody can say more than ${TOP}. Open it`);
        }
        return decides(state, action.believes === true, random, now);
      }
      case "smell": {
        now_("judge");
        if (seat === state.said?.seat || seat === state.judge) {
          throw new GameError("This is between the two of you");
        }
        if (typeof action.lie !== "boolean") throw new GameError("Is it a lie, or is it true?");
        state.smells[seat] ??= action.lie;
        return;
      }
      case "call": {
        now_("guess", seat, action.step);
        if (!asked(state, seat)) throw new GameError("You have said it already");
        if (action.up === null && opened.length >= 2) throw new GameError("Now you have to say it");
        if (action.up !== null && typeof action.up !== "boolean") {
          throw new GameError("Higher or lower");
        }
        calls(state, seat, action.up);
        state.ready[seat] = true;
        return callsWhenReady(state, random, now);
      }
      case "hold": {
        now_("open", openerOf(state), action.step);
        if (state.holds) return;
        state.holds = true;
        if (friends(state).length > 1) state.deadline = now + HELD;
        return;
      }
      case "lift": {
        now_("open", openerOf(state), action.step);
        return lifted(state, now);
      }
      case "shout": {
        if (action.n !== n) return;
        state.shouts[seat] = true;
        state.missed[seat] = 0;
        return;
      }
      case "stop": {
        if (state.config.end !== "never") throw new GameError("This evening has its own end");
        state.stops[seat] = action.stop === true;
        state.missed[seat] = 0;
        if (!friends(state).every((s) => state.stops[s])) return;
        state.phase = "over";
        state.deadline = null;
        return;
      }
      default:
        throw new GameError("That is not something you can do here");
    }
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    const { phase, turn, judge, eyes, bar, said, out } = state;
    const late = (who: number) => {
      if (!guestAt(state, who)) misses(state, [who]);
    };
    if (phase === "shake") {
      late(turn);
      shaken(state, false, random, now);
    } else if (phase === "bet") {
      misses(
        state,
        friends(state).filter((s) => !state.ready[s] && state.picks[s] === null),
      );
      moves(state, random, now);
    } else if (phase === "look") {
      const guest = guestAt(state, turn);
      late(turn);
      if (!guest) return saysPlainly(state, now);
      const { many, shows } = liarSays(guest, { dice: eyes, bar }, random);
      says(state, many, shows, now);
    } else if (phase === "judge" && said && judge !== null) {
      const guest = guestAt(state, judge);
      late(judge);
      const open = eyes[out ?? 0] as number;
      // For who does not say it: they believe it, as far as that goes.
      const believes = guest
        ? liarBelieves(guest, { many: said.many, bar, open }, random)
        : said.many < TOP;
      decides(state, believes, random, now);
    } else if (phase === "guess") {
      const slow = friends(state).filter((s) => asked(state, s) && !state.waits[s]);
      misses(state, slow);
      for (const s of slow) callsPlainly(state, s);
      opensNow(state, 1, random, now);
    } else if (phase === "open") {
      if (!state.holds) late(openerOf(state));
      lifted(state, now);
    } else if (phase === "told") goesOn(state, random, now);
  },

  isOver: (state) => state.phase === "over",

  view({ eyes, out, missed, ...state }, viewer) {
    const own = state.chairs.findIndex((c) => c.player !== null && c.player === viewer);
    const { phase, picks, calls: said, smells, holds, opens, opened } = state;
    /** Everybody chooses at the same moment: what the others do you see when all are done. */
    const secret = <T>(all: readonly T[], none: T, hides: boolean): T[] =>
      all.map((one, s) => (hides && s !== own ? none : one));
    const looked = phase === "look" || phase === "judge";
    const opener = phase === "open" && holds && openerOf(state) === own;
    return {
      ...state,
      picks: secret(picks, null, phase === "bet"),
      // Those of an earlier moment were seen already.
      calls: said.map((call, s) =>
        phase === "guess" && s !== own && call?.at === opened.length ? null : call,
      ),
      waits: secret(state.waits, false, phase === "guess"),
      smells: secret(smells, null, phase === "judge"),
      out: out === null ? null : (eyes[out] ?? null),
      mine: looked && own >= 0 && state.turn === own ? [...eyes] : null,
      next: opener
        ? eyes.filter((_, k) => k !== out).slice(opened.length, opened.length + opens)
        : null,
      away: missed.map((_, seat) => isAway({ missed }, seat)),
    };
  },
});
