/**
 * A big wheel for one to twenty, with four ways to play: see `MODES` in `config.ts`. Where it stops is drawn when it is let go,
 * and by then nobody can choose anything any more. A page gets that draw at once, because it needs it to show the same swing,
 * and keeps it to itself until everybody can see it (`play.ts`).
 */
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import { type Hangs, hangsIn, LEAST, MOST } from "@games/wheels/upright";
import {
  type Brought,
  type Build,
  countsUp,
  evening,
  KINDS,
  type Kind,
  knownAfter,
  makePiece,
  offersFrom,
  PLACES,
  startBuild,
} from "./build";
import { type Config, DEFAULTS, guestsFor, readConfig, SEATS } from "./config";
import { CREW, type Guest } from "./crew";
import { bringsAt, goldFrom, guestLands, LAST } from "./hand";
import { passedBy, type Roll, readSwing, rollOf, toldAt } from "./roll";
import { eachOf, freshWheel, shareOf, stays, timesIn, WEDGES } from "./stay";

export { type Config, DEFAULTS } from "./config";
export { CREW } from "./crew";

/** Milliseconds: a computer player takes its time to swing, and to choose. */
const [GUEST_SWINGS, GUEST_CHOOSES] = [1500, 1900] as const;
/** What a round brought stays there for so long, and what a swing by hand brought until somebody goes on. */
const [REST, REST_HAND] = [3400, 12000] as const;
/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;

/** Somebody in the room: a friend, or who of the computer players it is (`CREW`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };

/** What the wheel or somebody did last, for on the page. */
export type Said =
  | { what: "prize"; prize: number; each: number; riders: number }
  | { what: "red"; lost: number[] }
  /** Red at the first swing of a round: that one does not count. */
  | { what: "again" }
  /** Who took their money, and how much. Nobody: all of them stay. */
  | { what: "left"; seats: number[]; took: number[] };

export interface Stay {
  /** What is on the wheel. 0 is red. */
  wedges: number[];
  on: boolean[];
  /** What everybody has on the wheel. What is safe is in `money`. */
  pots: number[];
  /** Whose hand it is now. */
  who: number;
  /** Swings in this round that counted. */
  swings: number;
  /** True: stays on. False: takes the money. */
  chosen: (boolean | null)[];
  said: Said | null;
  /** Who has seen enough of this round. */
  skips: boolean[];
}
export interface Hand {
  gold: number;
  rolls: (Roll | null)[];
  /** Where everybody ended, the computer players too. Only once all have swung. */
  ends: (number | null)[];
}
/** The wheel of one friend, in "Your wheel". */
export interface Own {
  build: Build;
  hangs: Hangs;
  roll: Roll | null;
  /** What it may choose from now. Null: it has to swing first. */
  offers: Kind[] | null;
  brought: Brought | null;
  /** What they had unlocked when they came. */
  known: Kind[];
  /** The last evening asked too much. */
  over: boolean;
}

export interface State {
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  /**
   * swing: somebody may take the wheel. turns: it turns. choose: stay on, or take it. rest: what it brought. over: the end.
   * In "Your wheel" it is always swing: everybody goes at their own pace.
   */
  phase: "swing" | "turns" | "choose" | "rest" | "over";
  /** The first round, or the first swing by hand, is 1. */
  round: number;
  /** Goes up with everything that happens. What somebody does is always for one of them. */
  step: number;
  hangs: Hangs;
  roll: Roll | null;
  rolls: number;
  stay: Stay | null;
  hand: Hand | null;
  owns: Own[] | null;
  /** The last words that it stopped on, the newest first. */
  told: string[];
  money: number[];
  gains: number[];
  ready: boolean[];
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
}

export type Action =
  | { type: "swing"; step: number; speed: number; from: Hangs }
  | { type: "choose"; step: number; stay: boolean }
  | { type: "skip"; round: number }
  | { type: "next"; step: number }
  /** What you unlocked on this device: before your first swing. */
  | { type: "bring"; evenings: number }
  | { type: "place"; step: number; kind: Kind; place: number };

export interface View extends Omit<State, "missed"> {
  /** Nobody waits for them. */
  away: boolean[];
  /** Who has chosen, or swung. Not what. */
  chose: boolean[];
}

const isAway = ({ missed }: Pick<State, "missed">, seat: number) => (missed[seat] ?? 0) >= PATIENCE;
const guestAt = ({ chairs }: Pick<State, "chairs">, seat: number): Guest | null =>
  CREW[chairs[seat]?.guest ?? -1] ?? null;
const seatsOf = ({ chairs }: Pick<State, "chairs">) => [...chairs.keys()];
/** Friends who are there: the others wait for these. */
export const friendsIn = (state: Pick<State, "chairs"> & { away: readonly boolean[] }): number[] =>
  seatsOf(state).filter((s) => state.chairs[s]?.player !== null && !state.away[s]);
const friends = (state: State) =>
  friendsIn({ chairs: state.chairs, away: state.missed.map((_, s) => isAway(state, s)) });
/** The best first. */
export const standing = (money: readonly number[]): number[] =>
  [...money.keys()].sort((a, b) => (money[b] ?? 0) - (money[a] ?? 0) || a - b);
export const ridersOf = (stay: Pick<Stay, "on">): number[] =>
  [...stay.on.keys()].filter((s) => stay.on[s]);

const anySpeed = (random: Random) => (0.8 + random.next() * 0.6) * (random.next() < 0.5 ? -1 : 1);

function steps(state: State, phase: State["phase"], deadline: number | null): void {
  state.phase = phase;
  state.step++;
  state.deadline = deadline;
}
/** The clock runs as soon as somebody else waits: `one` of the friends still has to do something. */
const waitsFor = (state: State, now: number, others: boolean): number | null =>
  others && state.config.wait > 0 ? now + state.config.wait * 1000 : null;

function goes(
  state: State,
  how: Pick<Roll, "seat" | "from" | "speed" | "drawn">,
  now: number,
): void {
  const stops = state.stay || state.hand ? WEDGES : wordsOn(state.config.words).length;
  state.rolls++;
  state.roll = rollOf({ ...how, id: state.rolls, stops }, now);
  state.hangs = state.roll.end;
  steps(state, "turns", toldAt(state.roll));
}
const drawn = (stops: number, random: Random) => ({
  wedge: random.int(stops),
  seed: random.int(2 ** 30) + 1,
});

// ---- all on one wheel

function opensRound(state: State, stay: Stay, random: Random, now: number): void {
  const { config, round, chairs } = state;
  stay.wedges = freshWheel(
    config.reds,
    timesIn(round, config.rounds) * shareOf(chairs.length),
    random,
  );
  stay.on = chairs.map(() => true);
  stay.pots = chairs.map(() => 0);
  stay.skips = chairs.map(() => false);
  [stay.swings, stay.said] = [0, null];
  mayTake(state, stay, now);
}
/** Whose turn it is: one after the other. A computer player only when none of you is on it any more. */
function mayTake(state: State, stay: Stay, now: number): void {
  const riders = ridersOf(stay);
  const here = friends(state);
  const own = riders.filter((s) => here.includes(s));
  const all = own.length > 0 ? own : riders;
  stay.who = all.find((s) => s > stay.who) ?? all[0] ?? 0;
  stay.chosen = state.chairs.map(() => null);
  steps(
    state,
    "swing",
    own.length > 0 ? waitsFor(state, now, here.length > 1) : now + GUEST_SWINGS,
  );
}
function stopsOn(state: State, stay: Stay, roll: Roll, random: Random, now: number): void {
  const prize = stay.wedges[roll.wedge] ?? 0;
  const riders = ridersOf(stay);
  if (prize === 0 && stay.swings === 0) {
    stay.said = { what: "again" };
    mayTake(state, stay, now);
    // Somebody has to read why.
    if (state.deadline !== null) state.deadline += 1500;
    return;
  }
  stay.swings++;
  if (prize === 0) {
    stay.said = { what: "red", lost: riders };
    for (const s of riders) [stay.on[s], stay.pots[s]] = [false, 0];
    steps(state, "rest", now + REST);
    return;
  }
  const each = eachOf(prize, riders.length);
  for (const s of riders) stay.pots[s] = (stay.pots[s] ?? 0) + each;
  stay.wedges[roll.wedge] = 0;
  stay.said = { what: "prize", prize, each, riders: riders.length };
  stay.chosen = state.chairs.map((_, s) => {
    const guest = guestAt(state, s);
    if (!stay.on[s] || !guest) return null;
    const pot = stay.pots[s] ?? 0;
    return stays({ wedges: stay.wedges, pot, riders: riders.length }, guest.nerve, random);
  });
  const waits = friends(state).some((s) => stay.on[s]);
  steps(state, "choose", waits ? null : now + GUEST_CHOOSES);
}
/** All of them at the same moment. Who did not say anything takes the money: that is never a loss. */
function reveals(state: State, stay: Stay, now: number): void {
  const seats = ridersOf(stay).filter((s) => stay.chosen[s] !== true);
  stay.said = { what: "left", seats, took: seats.map((s) => stay.pots[s] ?? 0) };
  for (const s of seats) {
    state.money[s] = (state.money[s] ?? 0) + (stay.pots[s] ?? 0);
    [stay.on[s], stay.pots[s]] = [false, 0];
  }
  if (ridersOf(stay).length > 0) mayTake(state, stay, now);
  else steps(state, "rest", now + REST);
}
/** Nobody of you is on it any more, and nobody wants to see the rest: so it is drawn at once. */
function finishes(state: State, stay: Stay, random: Random, now: number): void {
  while (ridersOf(stay).length > 0) {
    const riders = ridersOf(stay);
    const wedge = random.int(WEDGES);
    const prize = stay.wedges[wedge] ?? 0;
    if (prize === 0) {
      for (const s of riders) [stay.on[s], stay.pots[s]] = [false, 0];
      break;
    }
    stay.wedges[wedge] = 0;
    for (const s of riders) {
      const pot = (stay.pots[s] ?? 0) + eachOf(prize, riders.length);
      stay.pots[s] = pot;
      const nerve = guestAt(state, s)?.nerve ?? 0;
      if (stays({ wedges: stay.wedges, pot, riders: riders.length }, nerve, random)) continue;
      state.money[s] = (state.money[s] ?? 0) + pot;
      [stay.on[s], stay.pots[s]] = [false, 0];
    }
  }
  nextRound(state, random, now);
}

// ---- everybody by hand

function opensThrow(state: State, hand: Hand, random: Random): void {
  const under = random.int(WEDGES);
  state.hangs = hangsIn(WEDGES, under);
  hand.gold = goldFrom(under, random);
  hand.rolls = state.chairs.map(() => null);
  hand.ends = state.chairs.map(() => null);
  state.gains = state.chairs.map(() => 0);
  state.ready = state.chairs.map((_, s) => guestAt(state, s) !== null);
  steps(state, "swing", null);
}
/** All of them have swung, or the clock ran out: now the wheels only have to stop. */
function allThrew(state: State, hand: Hand, now: number): void {
  const ends = hand.rolls.map((roll) => (roll ? toldAt(roll) : 0));
  steps(state, "turns", Math.max(now + 600, ...ends));
}
function landed(state: State, hand: Hand, random: Random, now: number): void {
  const times = state.round >= state.config.throws ? LAST : 1;
  hand.ends = state.chairs.map((_, s) => {
    const guest = guestAt(state, s);
    return guest ? guestLands(hand.gold, guest.aim, random) : (hand.rolls[s]?.wedge ?? null);
  });
  state.gains = hand.ends.map((end) => (end === null ? 0 : bringsAt(end, hand.gold) * times));
  state.money = state.money.map((has, s) => has + (state.gains[s] ?? 0));
  steps(state, "rest", now + REST_HAND);
}

function nextRound(state: State, random: Random, now: number): void {
  const { config, stay, hand } = state;
  if (state.round >= (hand ? config.throws : config.rounds)) {
    steps(state, "over", null);
    return;
  }
  state.round++;
  if (stay) opensRound(state, stay, random, now);
  else if (hand) opensThrow(state, hand, random);
}

// ---- your own wheel

const newOwn = (evenings: number, random: Random): Own => ({
  build: startBuild(),
  hangs: hangsIn(PLACES, random.int(PLACES)),
  ...{ roll: null, offers: null, brought: null, over: false },
  known: knownAfter(evenings),
});
/** The wheels that everybody can see the end of by now. */
function ownsStop(state: State, owns: Own[], random: Random, now: number): void {
  for (const own of owns) {
    const { roll, build } = own;
    if (!roll || own.brought || toldAt(roll) > now) continue;
    own.brought = countsUp(build, passedBy(roll), roll.wedge);
    const how = evening(build);
    if (how === "failed") own.over = true;
    else own.offers = offersFrom(own.known, random);
    state.step++;
  }
  nextStop(state, owns);
  if (owns.every((own) => own.over)) steps(state, "over", null);
}
function nextStop(state: State, owns: readonly Own[]): void {
  const next = owns.flatMap((own) => (own.roll && !own.brought ? [toldAt(own.roll)] : []));
  state.deadline = next.length > 0 ? Math.min(...next) : null;
}
/** How many of them somebody did. The one that they are in does not count yet, and the one that asked too much never. */
export const evenings = ({ build }: Pick<Own, "build">): number => build.evening - 1;

// ---- your own words

/** Few words come more than once, all of them as often. */
export function wordsOn(words: readonly string[]): string[] {
  const times = Math.max(1, Math.round(12 / words.length));
  return Array.from({ length: times }, () => words).flat();
}

const seen = (state: State, seat: number) => {
  state.missed[seat] = 0;
};

export const game = defineGame<State, Action, View, Config>({
  id: "money-wheel",
  version: 1,
  minPlayers: 1,
  maxPlayers: SEATS,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, random, config }) {
    const chairs: Chair[] = players.map((player) => ({ player, guest: null }));
    const crew = random.shuffle([...CREW.keys()]);
    const many = Math.min(guestsFor(config, players.length), SEATS - players.length, CREW.length);
    for (const guest of crew.slice(0, many)) chairs.push({ player: null, guest });
    const none = () => chairs.map(() => 0);
    const { mode } = config;
    const state: State = {
      ...{ config: { ...config, words: [...config.words] }, chairs, phase: "swing", round: 1 },
      ...{ step: 0, hangs: hangsIn(WEDGES, 0), roll: null, rolls: 0 },
      ...{ stay: null, hand: null, owns: null, told: [] },
      ...{ money: none(), gains: none(), ready: chairs.map(() => false) },
      ...{ deadline: null, missed: none() },
    };
    if (mode === "stay") {
      const empty = { wedges: [], on: [], pots: [], chosen: [], skips: [] };
      state.stay = { ...empty, who: -1, swings: 0, said: null };
      opensRound(state, state.stay, random, 0);
      // Nobody waits before the first swing.
      state.deadline = null;
    } else if (mode === "hand") {
      state.hand = { gold: 0, rolls: [], ends: [] };
      opensThrow(state, state.hand, random);
    } else if (mode === "build") state.owns = chairs.map(() => newOwn(0, random));
    else state.hangs = hangsIn(wordsOn(config.words).length, 0);
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You are not at this wheel");
    if (state.phase === "over") throw new GameError("It is over");
    const { stay, hand, owns, phase } = state;
    seen(state, seat);

    if (action.type === "bring") {
      const own = owns?.[seat];
      const { evenings: many } = action;
      if (!own || own.roll || own.build.evening > 1) return;
      if (Number.isInteger(many) && many >= 0) own.known = knownAfter(Math.min(many, 99));
      return;
    }
    if (action.type === "skip") {
      if (!stay || action.round !== state.round || phase === "rest") return;
      if (friends(state).some((s) => stay.on[s])) return;
      stay.skips[seat] = true;
      if (friends(state).every((s) => stay.skips[s])) finishes(state, stay, random, now);
      return;
    }

    if (owns) {
      const own = owns[seat];
      if (!own || own.over) return;
      if (action.type === "swing") {
        // Something new has to be on it first.
        if (own.offers || (own.roll && !own.brought)) return;
        const how = readSwing(action, own.hangs, PLACES);
        const id = (own.roll?.id ?? 0) + 1;
        const to = { ...how, seat, id, stops: PLACES, drawn: drawn(PLACES, random) };
        own.roll = rollOf(to, now);
        [own.hangs, own.brought] = [own.roll.end, null];
        nextStop(state, owns);
      } else if (action.type === "place") {
        const { kind, place } = action;
        if (!own.offers) return;
        if (!own.offers.includes(kind) || !KINDS.includes(kind)) {
          throw new GameError("That is not one of the three");
        }
        if (!Number.isInteger(place) || place < 0 || place >= PLACES) {
          throw new GameError("That is not a place on the wheel");
        }
        own.build.wedges[place] = makePiece(kind);
        own.offers = null;
        if (evening(own.build) === "made") {
          own.build.evening++;
          Object.assign(own.build, { swings: startBuild().swings, coins: 0 });
        }
        state.step++;
      }
      return;
    }

    // A tap that comes too late is nobody's fault: it does nothing, and says nothing.
    if (!("step" in action) || action.step !== state.step) return;
    if (action.type === "swing" && phase === "swing") {
      if (hand) {
        if (hand.rolls[seat]) return;
        const how = readSwing(action, state.hangs, WEDGES);
        const id = state.rolls + 1;
        const roll = rollOf({ ...how, seat, id, stops: WEDGES, drawn: null }, now);
        if (Math.abs(roll.end.at - roll.from.at) < 1) throw new GameError("Swing it harder");
        state.rolls = id;
        hand.rolls[seat] = roll;
        const all = friends(state);
        if (all.every((s) => hand.rolls[s])) allThrew(state, hand, now);
        else state.deadline ??= waitsFor(state, now, true);
        return;
      }
      if (stay && stay.who !== seat) return;
      const stops = stay ? WEDGES : wordsOn(state.config.words).length;
      const how = readSwing(action, state.hangs, stops);
      goes(state, { ...how, seat, drawn: drawn(stops, random) }, now);
    } else if (action.type === "choose" && phase === "choose" && stay) {
      if (!stay.on[seat]) return;
      stay.chosen[seat] = action.stay === true;
      const all = friends(state).filter((s) => stay.on[s]);
      if (all.every((s) => stay.chosen[s] !== null)) reveals(state, stay, now);
      else state.deadline ??= waitsFor(state, now, true);
    } else if (action.type === "next" && phase === "rest") {
      state.ready[seat] = true;
      if (hand && friends(state).every((s) => state.ready[s])) nextRound(state, random, now);
    }
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    const { stay, hand, owns, roll, phase } = state;
    if (owns) return ownsStop(state, owns, random, now);
    if (phase === "rest") return nextRound(state, random, now);
    if (phase === "turns") {
      if (hand) landed(state, hand, random, now);
      else if (stay && roll) stopsOn(state, stay, roll, random, now);
      else if (roll) {
        const word = wordsOn(state.config.words)[roll.wedge] ?? "";
        state.told = [word, ...state.told].slice(0, 5);
        steps(state, "swing", null);
      }
      return;
    }
    const late = (seat: number) => {
      if (!guestAt(state, seat)) state.missed[seat] = (state.missed[seat] ?? 0) + 1;
    };
    if (phase === "choose" && stay) {
      for (const s of ridersOf(stay)) if (stay.chosen[s] === null) late(s);
      reveals(state, stay, now);
    } else if (phase === "swing" && stay) {
      // Nobody took it, so it goes by itself.
      late(stay.who);
      const how = { from: state.hangs, speed: anySpeed(random), drawn: drawn(WEDGES, random) };
      goes(state, { ...how, seat: stay.who }, now);
    } else if (phase === "swing" && hand) {
      for (const s of friends(state)) if (!hand.rolls[s]) late(s);
      allThrew(state, hand, now);
    }
  },

  isOver: (state) => state.phase === "over",

  view({ missed, ...state }, viewer) {
    const seat = state.chairs.findIndex((c) => c.player !== null && c.player === viewer);
    const { stay, hand, phase } = state;
    const chose = state.chairs.map((_, s) =>
      stay ? (stay.chosen[s] ?? null) !== null : hand ? (hand.rolls[s] ?? null) !== null : false,
    );
    const only = <T>(all: readonly (T | null)[]) => all.map((one, s) => (s === seat ? one : null));
    return {
      ...state,
      // What somebody chose is secret until all of them did, and so is how a hand swung.
      stay: stay && { ...stay, chosen: only(stay.chosen) },
      hand: hand && { ...hand, rolls: phase === "rest" ? hand.rolls : only(hand.rolls) },
      ...{ chose, away: missed.map((_, s) => isAway({ missed }, s)) },
    };
  },
});
export { LEAST, MOST };
