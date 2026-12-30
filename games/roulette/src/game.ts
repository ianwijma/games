/**
 * An evening of roulette for one to twenty. Everybody bets at the same moment. When all are ready the wheel spins, and only then
 * the number is drawn. After a spin, those with the least money put their name on a pocket: the ball in there brings them a prize,
 * whatever they bet on. Who has the most after the last spin wins. Whose money you bet is one of three ways to play: see `money.ts`.
 *
 * A view has the number as soon as the wheel spins, because every page needs it to show the ball. Nobody can bet any more by
 * then. The page keeps it to itself until the ball lies still.
 */
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import { FIELDS, POCKETS, pocketOf, rollsFor, type Throw, WHEEL, worth } from "@games/wheels";
import { type Config, DEFAULTS, guestsFor, PLACES, readConfig, SEATS } from "./config";
import { CREW, dares, type Guest, guestBets, type Stake } from "./crew";
import { canBet, costs, grainOf, prizeOf, smallest } from "./money";

export { type Config, DEFAULTS, PLACES } from "./config";
export { CREW, type Stake } from "./crew";

/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** So many put their name down after a spin, when there are enough of them. */
const NAMES = 4;
/** Milliseconds from "no more bets" until the ball is thrown: the camera goes up to the wheel. */
export const LEAD = 1500;
/** Seconds from when the ball leaves the rim until everybody has seen it all. A page that needs longer takes it. */
const SEEN = 9;
/** How fast the numbers turn, in radians a second. */
const TURN = -1.7;

/** Somebody at the table: a friend, or who of the computer players it is (`CREW`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };

/** What every page needs to show the same ball. */
export interface Roll {
  number: number;
  seed: number;
  thrown: Throw;
  /** When the ball is thrown, on the clock of the server. */
  at: number;
}

export interface State {
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  /** bet: chips go down. spin: no more bets. over: that was the last spin. */
  phase: "bet" | "spin" | "over";
  /** The first spin is 1. */
  round: number;
  /** What everybody has on the table. */
  bets: Stake[][];
  /** What they had on it the last time that they bet. */
  before: Stake[][];
  ready: boolean[];
  /**
   * What everybody has. In `new` that is what they won. What lies on the table is still in it as long as they can bet, and
   * what this spin brings is never in it.
   */
  money: number[];
  /** What this spin brings, and how much of that is the prize for a name. */
  gains: number[];
  prizes: number[];
  roll: Roll | null;
  /** The numbers before this one, the newest first. */
  results: number[];
  /** Whose name is on every number. */
  owners: (number | null)[];
  /** Seats that may put their name on a pocket now, one place for each time. */
  picks: number[];
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
}

export type Action =
  /** All your money on the table. `round`: for which spin, so a late tap does nothing. */
  { type: "bets"; round: number; bets: Stake[]; ready: boolean } | { type: "name"; number: number };

export interface View extends Omit<State, "missed"> {
  /** Nobody waits for them. */
  away: boolean[];
}

export const total = (bets: readonly Stake[]): number =>
  bets.reduce((sum, [, much]) => sum + much, 0);
/** What somebody can put down in this spin, in all. */
export const roomOf = (
  { config, round, money }: Pick<State, "config" | "round" | "money">,
  seat: number,
): number => canBet(config, money[seat] ?? 0, round, config.spins);
/** The best first. */
export const standing = (money: readonly number[]): number[] =>
  [...money.keys()].sort((a, b) => (money[b] ?? 0) - (money[a] ?? 0) || a - b);
/** Numbers without a name. The zero belongs to nobody. */
export const freeNumbers = (owners: readonly (number | null)[]): number[] =>
  owners.flatMap((owner, n) => (n > 0 && owner === null ? [n] : []));

const isAway = ({ missed }: Pick<State, "missed">, seat: number) => (missed[seat] ?? 0) >= PATIENCE;
const guestAt = ({ chairs }: Pick<State, "chairs">, seat: number): Guest | null =>
  CREW[chairs[seat]?.guest ?? -1] ?? null;
/** The wheel waits for these: friends who are there and have something to bet. If nobody has, all who are there. */
export function waitedFor(
  state: Pick<State, "chairs" | "config" | "round" | "money"> & { away: readonly boolean[] },
): number[] {
  const there = [...state.chairs.keys()].filter((s) => !guestAt(state, s) && !state.away[s]);
  const rich = there.filter((s) => roomOf(state, s) > 0);
  return rich.length > 0 ? rich : there;
}
const waits = (state: State) =>
  waitedFor({ ...state, away: state.missed.map((_, s) => isAway(state, s)) });

/** A free number for who does not choose one: beside a name of their own, if there is one. */
function anyNumber({ owners }: State, seat: number, random: Random): number | null {
  const free = freeNumbers(owners);
  const near = free.filter((n) =>
    [-1, 1].some((d) => {
      const beside = WHEEL[(pocketOf(n) + d + POCKETS) % POCKETS] as number;
      return owners[beside] === seat;
    }),
  );
  const from = near.length > 0 ? near : free;
  return from[random.int(Math.max(1, from.length))] ?? null;
}

/** What a computer player puts down now. */
function guestPuts(state: State, seat: number, guest: Guest, random: Random): Stake[] {
  const { config, round, money } = state;
  const last = round >= config.spins;
  const own = config.mode === "new" ? 0 : (money[seat] ?? 0);
  const fresh = roomOf(state, seat) - own;
  const least = smallest(config);
  // With a little left they put that down, or they would only sit there.
  const dared = own < 3 * least ? own : own * dares(last, random);
  return guestBets(guest, fresh + dared, least, random);
}

/** A new round: the table is empty, and the computer players bet at once. */
function opens(state: State, random: Random): void {
  const { chairs, money, owners, config } = state;
  state.phase = "bet";
  state.roll = null;
  state.deadline = null;
  state.before = state.bets.map((bets, s) => (bets.length > 0 ? bets : (state.before[s] ?? [])));
  state.bets = chairs.map((_, s) => {
    const guest = guestAt(state, s);
    return guest ? guestPuts(state, s, guest, random) : [];
  });
  state.ready = chairs.map((_, s) => guestAt(state, s) !== null);
  state.gains = chairs.map(() => 0);
  state.prizes = chairs.map(() => 0);
  state.picks = [];
  if (!config.names || state.round < 2) return;
  // Those with the least money. With two of you it is two names each, and alone only one.
  const luck = chairs.map(() => random.int(1000));
  const low = [...chairs.keys()].sort(
    (a, b) => (money[a] ?? 0) - (money[b] ?? 0) || (luck[a] ?? 0) - (luck[b] ?? 0),
  );
  const many = chairs.length === 2 ? NAMES : Math.min(NAMES, chairs.length);
  for (let k = 0; k < Math.min(many, freeNumbers(owners).length); k++) {
    state.picks.push(low[k % low.length] as number);
  }
  for (const seat of [...state.picks]) if (guestAt(state, seat)) names(state, seat, null, random);
}

/** Puts a name on a number, or on any when it is null. */
function names(state: State, seat: number, number: number | null, random: Random): void {
  const at = state.picks.indexOf(seat);
  const own = number ?? anyNumber(state, seat, random);
  if (at < 0) return;
  state.picks.splice(at, 1);
  if (own !== null) state.owners[own] = seat;
}

/** No more bets: the number is drawn, and the ball goes. */
function spins(state: State, random: Random, now: number): void {
  const { config, round } = state;
  for (const seat of waits(state)) {
    const idle = !state.ready[seat] && total(state.bets[seat] ?? []) === 0;
    state.missed[seat] = idle ? (state.missed[seat] ?? 0) + 1 : 0;
  }
  for (const seat of [...state.picks]) names(state, seat, null, random);
  // What comes out of their own money is gone now, whatever the number is.
  state.money = state.money.map(
    (has, s) => has - costs(config, total(state.bets[s] ?? []), round, config.spins),
  );
  const turn = Math.PI * 2;
  const thrown: Throw = {
    ...{ angle: random.next() * turn, speed: 7.8 + random.next() * 0.8 },
    ...{ wheel: random.next() * turn, turn: TURN },
  };
  const number = random.int(POCKETS);
  const at = now + LEAD;
  state.phase = "spin";
  state.roll = { number, seed: random.int(2 ** 31), thrown, at };
  state.deadline = at + Math.round((rollsFor(thrown.speed) + SEEN) * 1000);
  const prize = prizeOf(config, round, config.spins);
  state.prizes = state.chairs.map((_, s) => (state.owners[number] === s ? prize : 0));
  state.gains = state.bets.map((bets, s) => {
    const won = bets.reduce((sum, [field, much]) => sum + much * worth(field, number), 0);
    return won + (state.prizes[s] ?? 0);
  });
}

function spinsWhenReady(state: State, random: Random, now: number): void {
  const all = waits(state);
  const done = all.filter((s) => state.ready[s]).length;
  // The clock only runs when somebody waits for somebody else.
  const { wait } = state.config;
  if (done > 0 && done === all.length) spins(state, random, now);
  else if (done === 0 || wait === 0) state.deadline = null;
  else state.deadline ??= now + wait * 1000;
}

/** Comes from another page: only what lies on real fields, and not more money than they can bet. */
function readBets(bets: unknown, room: number, grain: number): Stake[] {
  if (!Array.isArray(bets) || bets.length > PLACES) {
    throw new GameError(`On at most ${PLACES} places at once`);
  }
  const seen = new Set<number>();
  const read = bets.map((one: unknown): Stake => {
    const [field, much] = Array.isArray(one) ? one : [];
    const good = Number.isInteger(field) && Number.isInteger(much) && much > 0;
    if (!good || !FIELDS[field] || much % grain !== 0 || seen.has(field)) {
      throw new GameError("That is not a bet");
    }
    seen.add(field);
    return [field, much];
  });
  if (total(read) > room) throw new GameError("You do not have that much");
  return read;
}

export const game = defineGame<State, Action, View, Config>({
  id: "roulette",
  version: 2,
  minPlayers: 1,
  maxPlayers: SEATS,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, random, config }) {
    const chairs: Chair[] = players.map((player) => ({ player, guest: null }));
    const crew = [...CREW.keys()];
    const many = Math.min(guestsFor(config, players.length), SEATS - players.length, CREW.length);
    for (let k = 0; k < many; k++) {
      const [guest = 0] = crew.splice(random.int(crew.length), 1);
      chairs.push({ player: null, guest });
    }
    const none = () => chairs.map(() => 0);
    const state: State = {
      ...{ config: { ...config }, chairs, phase: "bet", round: 1 },
      ...{ bets: chairs.map(() => []), before: chairs.map(() => []), ready: [] },
      money: chairs.map(() => (config.mode === "own" ? config.purse : 0)),
      ...{ gains: none(), prizes: none(), missed: none() },
      ...{ roll: null, results: [], picks: [], deadline: null },
      owners: Array.from({ length: POCKETS }, () => null),
    };
    opens(state, random);
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You do not sit at this table");
    if (state.phase === "over") throw new GameError("The evening is over");
    if (action.type === "bets") {
      const late = state.phase !== "bet" || action.round !== state.round;
      if (late) throw new GameError("No more bets");
      state.bets[seat] = readBets(action.bets, roomOf(state, seat), grainOf(state.config));
      state.ready[seat] = action.ready === true;
    } else if (action.type === "name") {
      if (state.phase !== "bet") throw new GameError("The wheel spins already");
      if (!state.picks.includes(seat)) throw new GameError("It is not your turn for a name");
      if (!freeNumbers(state.owners).includes(action.number)) {
        throw new GameError("There is a name on that one already");
      }
      names(state, seat, action.number, random);
    } else throw new GameError("That is not something you can do here");
    state.missed[seat] = 0;
    spinsWhenReady(state, random, now);
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    if (state.phase === "bet") spins(state, random, now);
    else if (state.phase === "spin" && state.roll) seen(state, state.roll, random);
  },

  isOver: (state) => state.phase === "over",

  view({ missed, ...state }) {
    return { ...state, away: missed.map((_, seat) => isAway({ missed }, seat)) };
  },
});

/** No friend can bet any more, and without names nothing can change that. */
const isLost = ({ config, chairs, money }: State): boolean =>
  config.mode === "own" &&
  !config.names &&
  chairs.every(({ player }, s) => player === null || (money[s] ?? 0) === 0);

/** Everybody has seen where the ball lies: what it brought is theirs, and on to the next one. */
function seen(state: State, { number }: Roll, random: Random): void {
  state.money = state.money.map((has, s) => has + (state.gains[s] ?? 0));
  state.results = [number, ...state.results];
  if (state.round >= state.config.spins || isLost(state)) {
    state.phase = "over";
    state.deadline = null;
  } else {
    state.round++;
    opens(state, random);
  }
}
