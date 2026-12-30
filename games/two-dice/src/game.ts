/**
 * An evening of two dice for one to twenty. One of you throws, and all of you win or lose with it. After a 7 the dice go
 * to the next one. There are three ways to play (`config.ts`), and all bets are fair (`odds.ts`).
 *
 * The numbers are drawn here, when somebody has let go of the dice. A view has them at once, because every page needs them
 * to show the throw. Nobody can bet any more by then, and the page keeps them to itself until the dice lie still.
 */
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import { readThrown, type Thrown } from "@games/tumble";
import { type Config, DEFAULTS, guestsFor, readConfig, SEATS } from "./config";
import { CREW, type Guest, guestBets, guestGoesOn, guestJumps } from "./crew";
import { anyHand } from "./hands";
import {
  BOARD_TURNS,
  BOXES,
  FIELDS,
  growsBy,
  isBox,
  isOpen,
  landsOn,
  type Stake,
  smallest,
  unitOf,
} from "./odds";

export { type Config, DEFAULTS } from "./config";
export { CREW } from "./crew";
export type { Stake } from "./odds";

/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** Milliseconds that a result stays before it goes on: one that decides something, and one that does not. */
export const [LONG, BRIEF] = [2900, 1000] as const;
/** So long a computer player shakes the dice at least, and at most so much longer. */
const SHAKES = [900, 900] as const;
/** So long one of them thinks about "once more" or "lock": then you can shout. */
const THINKS = 3600;
/** What a page may say that a throw takes, in milliseconds. */
const TAKES = [300, 5000] as const;

/** Somebody at the table: a friend, or who of the computer players it is (`CREW`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };

/** What every page needs to show the same throw. */
export interface Roll {
  /** The first throw of the evening is 1. */
  n: number;
  /** Who threw. */
  seat: number;
  eyes: [number, number];
  thrown: Thrown;
}
export type Choice = "stay" | "jump";
/** What somebody shouts: just for the throw, or what the thrower should do. */
export type Shout = "cheer" | "on" | "lock";

export interface State {
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  /**
   * - throw: it waits for the dice to be thrown. roll: they fly. told: they lie there, and everybody sees what it did.
   * - bet (number): chips go down. choose: who stays on (jump), or once more or lock (board).
   */
  phase: "throw" | "roll" | "told" | "bet" | "choose" | "over";
  thrower: number;
  /** How often the dice went to the next one. */
  passed: number;
  /** A number and what comes first, a time to jump off, or a board. The first one is 1. */
  round: number;
  /** Everything that was thrown: how often every sum came, and the last ones, the newest first. */
  thrown: number;
  sums: number[];
  last: number[];
  roll: Roll | null;

  /** number: what they throw for, and whether nothing was thrown since the bets. */
  point: number | null;
  first: boolean;
  bets: Stake[][];
  /** What they put down the last time. */
  before: Stake[][];

  /** jump: what everybody would have now, and who is still on. */
  pots: number[];
  on: boolean[];
  choices: (Choice | null)[];

  /** board: boxes that are lit in this turn, those that are locked, and turns that are over. */
  lit: number[];
  kept: number[];
  turns: number;
  /** Boards that were full, and those that are over. */
  full: number;
  boards: number;

  /** Who is done with what the phase asks. */
  ready: boolean[];
  shouts: (Shout | null)[];
  /** Dollars that everybody has won. In `board` the boxes that they lit and that stayed. */
  money: number[];
  /** What the last throw brought, and what it took. */
  gains: number[];
  losses: number[];
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
  /** Who wants to stop, when the evening has no end of its own. */
  stops: boolean[];
}

export type Action =
  /** Lets go. `takes`: milliseconds until the dice lie still, as this page works it out. */
  | { type: "throw"; n: number; thrown: Thrown; takes: number }
  /** All your chips on the cloth. `round`: so a late tap does nothing. */
  | { type: "bets"; round: number; bets: Stake[]; ready: boolean }
  | { type: "choose"; n: number; choice: Choice }
  | { type: "turn"; n: number; choice: "on" | "lock" }
  | { type: "shout"; shout: Shout }
  | { type: "stop"; stop: boolean };

export interface View extends Omit<State, "missed"> {
  /** Nobody waits for them. */
  away: boolean[];
}

export const total = (bets: readonly Stake[]): number =>
  bets.reduce((sum, [, much]) => sum + much, 0);
/** The best first. */
export const standing = (money: readonly number[]): number[] =>
  [...money.keys()].sort((a, b) => (money[b] ?? 0) - (money[a] ?? 0) || a - b);
/** Turns with the dice until the evening is over, or null: it has no end. */
export function turnsIn({ config, chairs }: Pick<State, "config" | "chairs">): number | null {
  if (config.end === "never") return null;
  return config.end === "each" ? config.times * chairs.length : config.sevens;
}

const isAway = ({ missed }: Pick<State, "missed">, seat: number) => (missed[seat] ?? 0) >= PATIENCE;
const guestAt = ({ chairs }: Pick<State, "chairs">, seat: number): Guest | null =>
  CREW[chairs[seat]?.guest ?? -1] ?? null;
const seats = ({ chairs }: State) => [...chairs.keys()];
/** Friends who are there. */
const friends = (state: State) =>
  seats(state).filter((s) => !guestAt(state, s) && !isAway(state, s));
const sumOf = ({ eyes }: Roll) => eyes[0] + eyes[1];

// ---------------------------------------------------------------- throwing

/** Somebody has to throw now. */
function asks(state: State, random: Random, now: number): void {
  const { chairs, thrower, config } = state;
  state.phase = "throw";
  state.shouts = chairs.map(() => null);
  state.ready = chairs.map(() => false);
  state.gains = chairs.map(() => 0);
  state.losses = chairs.map(() => 0);
  const waits = friends(state);
  if (guestAt(state, thrower) || isAway(state, thrower)) {
    state.deadline = now + SHAKES[0] + random.int(SHAKES[1]);
  } else {
    // The clock only runs when somebody waits for somebody else.
    state.deadline = waits.length > 1 ? now + config.wait * 1000 : null;
  }
}
/** The dice are out of the hand: only now the numbers are drawn. */
function rolls(state: State, thrown: Thrown, takes: number, random: Random, now: number): void {
  state.thrown++;
  const eyes: [number, number] = [1 + random.int(6), 1 + random.int(6)];
  state.phase = "roll";
  state.roll = { n: state.thrown, seat: state.thrower, eyes, thrown };
  state.deadline = now + takes;
}
/** The table throws for who does not, and for the computer players. */
function rollsAlone(state: State, random: Random, now: number): void {
  const { takes, ...thrown } = anyHand(random);
  rolls(state, thrown, takes, random, now);
}

/** The dice lie still: what does it do? */
function lands(state: State, roll: Roll, now: number): void {
  const sum = sumOf(roll);
  state.sums[sum] = (state.sums[sum] ?? 0) + 1;
  state.last = [sum, ...state.last].slice(0, 12);
  state.phase = "told";
  const matters = { number: landsNumber, jump: landsJump, board: landsBoard }[state.config.mode](
    state,
    sum,
  );
  state.deadline = now + (matters ? LONG : BRIEF);
}
/** Everybody has seen it. */
function goesOn(state: State, roll: Roll, random: Random, now: number): void {
  const sum = sumOf(roll);
  const next = { number: afterNumber, jump: afterJump, board: afterBoard };
  next[state.config.mode](state, sum, random, now);
}

/** The dice go to the next one. */
function passes(state: State): void {
  state.passed++;
  state.thrower = (state.thrower + 1) % state.chairs.length;
}
/** Is this the end? If not, a new round begins. */
function closes(state: State, random: Random, now: number): void {
  const { config, passed, boards } = state;
  const most = turnsIn(state);
  const done =
    config.mode === "board" && config.end === "count"
      ? boards >= config.boards
      : most !== null && passed >= most;
  if (done) {
    state.phase = "over";
    state.deadline = null;
    return;
  }
  state.round++;
  opens(state);
  asks(state, random, now);
}
/** A new round: nothing on the table yet. */
function opens(state: State): void {
  const { chairs, config } = state;
  state.point = null;
  state.first = false;
  state.before = state.bets.map((bets, s) => (bets.length > 0 ? bets : (state.before[s] ?? [])));
  state.bets = chairs.map(() => []);
  state.pots = chairs.map(() => (config.mode === "jump" ? config.each : 0));
  state.on = chairs.map(() => config.mode === "jump");
  state.choices = chairs.map(() => null);
  state.lit = [];
  state.kept = [];
  state.turns = 0;
}

// ---------------------------------------------------------------- the number, or the 7

function landsNumber(state: State, sum: number): boolean {
  const { point, first } = state;
  if (point === null) return isBox(sum);
  for (const [seat, bets] of state.bets.entries()) {
    const stays: Stake[] = [];
    for (const bet of bets) {
      const [gain, stay] = landsOn(bet, { sum, point, first });
      state.gains[seat] = (state.gains[seat] ?? 0) + gain;
      if (stay) stays.push(bet);
      else if (gain === 0) state.losses[seat] = (state.losses[seat] ?? 0) + bet[1];
    }
    // What they put down is for the next time that they want the same.
    if (first && bets.length > 0) state.before[seat] = bets;
    state.bets[seat] = stays;
    state.money[seat] = (state.money[seat] ?? 0) + (state.gains[seat] ?? 0);
  }
  state.first = false;
  return sum === 7 || sum === point;
}
function afterNumber(state: State, sum: number, random: Random, now: number): void {
  const { point } = state;
  if (point === null && isBox(sum)) betsOn(state, sum, random, now);
  else if (point !== null && (sum === 7 || sum === point)) {
    if (sum === 7) passes(state);
    closes(state, random, now);
  } else asks(state, random, now);
}
/** This is the number: chips go down. */
function betsOn(state: State, point: number, random: Random, now: number): void {
  const { config, chairs } = state;
  state.point = point;
  state.phase = "bet";
  state.deadline = null;
  state.shouts = chairs.map(() => null);
  const money = { point, much: config.each, chip: smallest(config.each) };
  state.bets = chairs.map((_, s) => {
    const guest = guestAt(state, s);
    return guest ? guestBets(guest, money, random) : [];
  });
  state.ready = chairs.map((_, s) => guestAt(state, s) !== null);
  betsWhenReady(state, random, now);
}
/** Comes from another page: only what lies on open fields, in whole chips, and not more than they have. */
function readBets(bets: unknown, { point, config }: State): Stake[] {
  if (!Array.isArray(bets) || bets.length > FIELDS) throw new GameError("That is not a bet");
  const seen = new Set<number>();
  const read = bets.map((one: unknown): Stake => {
    const [field, much] = Array.isArray(one) ? one : [];
    const good = Number.isInteger(field) && Number.isInteger(much) && much > 0;
    if (!good || point === null || !isOpen(field, point) || seen.has(field)) {
      throw new GameError("That is not a bet");
    }
    if (much % unitOf(field, point, smallest(config.each)) !== 0) {
      throw new GameError("No chips make that amount");
    }
    seen.add(field);
    return [field, much];
  });
  if (total(read) > config.each) throw new GameError("You do not have that much");
  return read;
}
function betsWhenReady(state: State, random: Random, now: number): void {
  const waits = friends(state);
  const done = waits.filter((s) => state.ready[s]).length;
  if (done === waits.length) {
    state.first = true;
    asks(state, random, now);
  } else if (done === 0) state.deadline = null;
  else state.deadline ??= now + state.config.wait * 1000;
}

// ---------------------------------------------------------------- jump off in time

function landsJump(state: State, sum: number): boolean {
  for (const seat of seats(state)) {
    if (!state.on[seat]) continue;
    const has = state.pots[seat] ?? 0;
    if (sum === 7) {
      state.losses[seat] = Math.round(has);
      state.pots[seat] = 0;
    } else {
      state.pots[seat] = has * growsBy(sum);
      state.gains[seat] = Math.round(has * growsBy(sum)) - Math.round(has);
    }
  }
  return sum === 7;
}
function afterJump(state: State, sum: number, random: Random, now: number): void {
  if (sum === 7) {
    passes(state);
    closes(state, random, now);
    return;
  }
  state.phase = "choose";
  state.deadline = null;
  state.shouts = state.chairs.map(() => null);
  state.choices = state.chairs.map((_, s): Choice | null => {
    if (!state.on[s]) return null;
    const guest = guestAt(state, s);
    if (guest) {
      return guestJumps(guest, (state.pots[s] ?? 0) / state.config.each, random) ? "jump" : "stay";
    }
    // Who is not there keeps what they have.
    return isAway(state, s) ? "jump" : null;
  });
  state.ready = state.choices.map((c) => c !== null);
  jumpsWhenReady(state, random, now);
}
function jumpsWhenReady(state: State, random: Random, now: number): void {
  const waits = friends(state).filter((s) => state.on[s]);
  const done = waits.filter((s) => state.choices[s] !== null).length;
  if (done === waits.length) jumps(state, random, now);
  // It only runs when somebody waits for somebody else.
  else if (done > 0) state.deadline ??= now + state.config.wait * 1000;
}
/** Everybody chose at the same moment, and now you see it. Who did not choose stays on. */
function jumps(state: State, random: Random, now: number): void {
  const off = seats(state).filter((s) => state.on[s] && state.choices[s] === "jump");
  for (const seat of off) {
    state.on[seat] = false;
    state.money[seat] = (state.money[seat] ?? 0) + Math.round(state.pots[seat] ?? 0);
  }
  if (state.on.some(Boolean)) asks(state, random, now);
  else {
    passes(state);
    closes(state, random, now);
  }
}

// ---------------------------------------------------------------- fill the board, together

function landsBoard(state: State, sum: number): boolean {
  const { lit, kept } = state;
  if (sum === 7) return true;
  if (!isBox(sum) || lit.includes(sum) || kept.includes(sum)) return false;
  lit.push(sum);
  state.gains[state.thrower] = 1;
  if (lit.length + kept.length < BOXES.length) return false;
  locks(state);
  state.full++;
  return true;
}
/** What is lit stays, and counts for who lit it. */
function locks(state: State): void {
  const { lit, thrower } = state;
  state.money[thrower] = (state.money[thrower] ?? 0) + lit.length;
  state.kept = [...state.kept, ...lit].sort((a, b) => a - b);
  state.lit = [];
}
/** This turn is over. After the fifth one the board is over too. */
function turnEnds(state: State, random: Random, now: number): void {
  state.turns++;
  passes(state);
  if (state.turns < BOARD_TURNS && state.kept.length < BOXES.length) asks(state, random, now);
  else {
    state.boards++;
    closes(state, random, now);
  }
}
function afterBoard(state: State, sum: number, random: Random, now: number): void {
  if (sum === 7) state.lit = [];
  if (sum === 7 || state.kept.length === BOXES.length) turnEnds(state, random, now);
  // Nothing new: then there is nothing to choose either.
  else if (state.gains[state.thrower] !== 1) asks(state, random, now);
  else turnAsks(state, now);
}
/** Once more, or lock what is lit? */
function turnAsks(state: State, now: number): void {
  state.phase = "choose";
  state.shouts = state.chairs.map(() => null);
  state.ready = state.chairs.map(() => false);
  const waits = friends(state);
  if (guestAt(state, state.thrower)) state.deadline = now + THINKS;
  else if (isAway(state, state.thrower)) state.deadline = now + BRIEF;
  else state.deadline = waits.length > 1 ? now + state.config.wait * 1000 : null;
}
function turnGoes(state: State, on: boolean, random: Random, now: number): void {
  if (on) asks(state, random, now);
  else {
    locks(state);
    turnEnds(state, random, now);
  }
}
/** A computer player listens to you. When nobody shouts, or as many this as that, it does what it always does. */
function guestDecides(state: State, guest: Guest): boolean {
  const votes = state.shouts.reduce((n, s) => n + (s === "on" ? 1 : s === "lock" ? -1 : 0), 0);
  if (votes !== 0) return votes > 0;
  const { lit, kept, turns } = state;
  const open = BOXES.length - lit.length - kept.length;
  return guestGoesOn(guest, lit.length, open, BOARD_TURNS - 1 - turns);
}

// ---------------------------------------------------------------- the game

/** The clock ran out for these. */
function misses(state: State, late: readonly number[]): void {
  for (const seat of late) state.missed[seat] = (state.missed[seat] ?? 0) + 1;
}

export const game = defineGame<State, Action, View, Config>({
  id: "two-dice",
  version: 1,
  minPlayers: 1,
  maxPlayers: SEATS,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, random, config, now }) {
    const chairs: Chair[] = players.map((player) => ({ player, guest: null }));
    const crew = [...CREW.keys()];
    const many = Math.min(guestsFor(config, players.length), SEATS - players.length, CREW.length);
    for (let k = 0; k < many; k++) {
      const [guest = 0] = crew.splice(random.int(crew.length), 1);
      chairs.push({ player: null, guest });
    }
    const none = () => chairs.map(() => 0);
    const nobody = () => chairs.map(() => false);
    const state: State = {
      ...{ config: { ...config }, chairs, phase: "throw", thrower: 0, passed: 0, round: 1 },
      ...{ thrown: 0, sums: Array.from({ length: 13 }, () => 0), last: [], roll: null },
      ...{ point: null, first: false, bets: chairs.map(() => []), before: chairs.map(() => []) },
      ...{ pots: none(), on: nobody(), choices: chairs.map(() => null) },
      ...{ lit: [], kept: [], turns: 0, full: 0, boards: 0 },
      ...{ ready: nobody(), shouts: chairs.map(() => null) },
      ...{ money: none(), gains: none(), losses: none() },
      ...{ deadline: null, missed: none(), stops: nobody() },
    };
    opens(state);
    asks(state, random, now);
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You do not stand at this table");
    if (state.phase === "over") throw new GameError("The evening is over");
    const { mode } = state.config;
    // They are there, whatever they do.
    const there = () => {
      state.missed[seat] = 0;
    };
    switch (action.type) {
      case "throw": {
        const late = state.phase !== "throw" || action.n !== state.thrown + 1;
        if (late || state.thrower !== seat) throw new GameError("The dice are not yours now");
        const thrown = readThrown(action.thrown);
        if (!thrown) throw new GameError("That is not a throw");
        const { takes } = action;
        const [least, most] = TAKES;
        if (!(takes >= least && takes <= most)) throw new GameError("That is not a throw");
        there();
        return rolls(state, thrown, Math.round(takes), random, now);
      }
      case "bets": {
        const late = mode !== "number" || state.phase !== "bet" || action.round !== state.round;
        if (late) throw new GameError("No more bets");
        state.bets[seat] = readBets(action.bets, state);
        state.ready[seat] = action.ready === true;
        there();
        return betsWhenReady(state, random, now);
      }
      case "choose": {
        const late = mode !== "jump" || state.phase !== "choose" || action.n !== state.thrown;
        if (late) throw new GameError("The dice are on their way");
        if (!state.on[seat]) throw new GameError("You are off already");
        if (action.choice !== "stay" && action.choice !== "jump") {
          throw new GameError("Stay on, or jump off");
        }
        state.choices[seat] = action.choice;
        state.ready[seat] = true;
        there();
        return jumpsWhenReady(state, random, now);
      }
      case "turn": {
        const late = mode !== "board" || state.phase !== "choose" || action.n !== state.thrown;
        if (late || state.thrower !== seat) throw new GameError("That is not up to you now");
        if (action.choice !== "on" && action.choice !== "lock") {
          throw new GameError("Once more, or lock it");
        }
        there();
        return turnGoes(state, action.choice === "on", random, now);
      }
      case "shout": {
        const all: readonly Shout[] = state.phase === "choose" ? ["on", "lock"] : ["cheer"];
        const time = state.phase === "throw" || (mode === "board" && state.phase === "choose");
        if (!time || !all.includes(action.shout)) throw new GameError("Nobody hears that now");
        if (state.thrower === seat) throw new GameError("You have the dice");
        // One for every throw: with twenty of you it is loud enough.
        if (state.phase === "throw" && state.shouts[seat] !== null) return;
        state.shouts[seat] = action.shout;
        return there();
      }
      case "stop": {
        if (state.config.end !== "never") throw new GameError("This evening has its own end");
        state.stops[seat] = action.stop === true;
        there();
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
    const { phase, thrower, roll } = state;
    const guest = guestAt(state, thrower);
    if (phase === "throw") {
      if (!guest) misses(state, [thrower]);
      rollsAlone(state, random, now);
    } else if (phase === "roll" && roll) lands(state, roll, now);
    else if (phase === "told" && roll) goesOn(state, roll, random, now);
    else if (phase === "bet") {
      // What they put down already counts.
      const idle = (s: number) => !state.ready[s] && total(state.bets[s] ?? []) === 0;
      misses(state, friends(state).filter(idle));
      state.first = true;
      asks(state, random, now);
    } else if (phase === "choose" && state.config.mode === "jump") {
      misses(
        state,
        friends(state).filter((s) => state.on[s] && state.choices[s] === null),
      );
      jumps(state, random, now);
    } else if (phase === "choose") {
      if (!guest) misses(state, [thrower]);
      // For who does not say it, the table takes no risk.
      turnGoes(state, guest ? guestDecides(state, guest) : false, random, now);
    }
  },

  isOver: (state) => state.phase === "over",

  view({ missed, ...state }, viewer) {
    const own = state.chairs.findIndex((c) => c.player !== null && c.player === viewer);
    const hidden = state.phase === "bet" || state.phase === "choose";
    return {
      ...state,
      // Everybody chooses at the same moment: what the others do you see when all are done.
      bets:
        state.phase === "bet" ? state.bets.map((bets, s) => (s === own ? bets : [])) : state.bets,
      choices: hidden ? state.choices.map((c, s) => (s === own ? c : null)) : state.choices,
      away: missed.map((_, seat) => isAway({ missed }, seat)),
    };
  },
});
