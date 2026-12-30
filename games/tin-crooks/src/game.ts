/**
 * Races of tin crooks for one to twenty. Everybody chooses one at the same moment. When all are ready they run, and then
 * there is something to do: see `MODES` in `config.ts`. How an evening is won is chosen in the lobby too.
 *
 * Nobody knows how a race ends, and this file neither: the luck of every tick is drawn while they run, a second or so before
 * it is seen. A page gets that luck and what everybody did, and makes the same race of it (`replay` in `@games/race`).
 */
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import {
  chancesNow,
  courseOf,
  type Deed,
  doTrick,
  everybody,
  MANY,
  MOST_TURNS,
  order,
  type Played,
  poseAt,
  replay,
  standing as runnersIn,
  type Script,
  TICK,
} from "@games/race";
import {
  type Config,
  DEFAULTS,
  guestsFor,
  moneyIn,
  prizesIn,
  readConfig,
  SEATS,
  targetOf,
} from "./config";
import { byChance, CREW, type Guest, guestBacks, guestJumps } from "./crew";

export { type Config, DEFAULTS } from "./config";
export { CREW } from "./crew";

/** Milliseconds of one tick of the race. */
export const TICK_MS = Math.round(TICK * 1000);
/** From "everybody is ready" until the gate opens. */
export const LEAD = 2600;
/** So many ticks are drawn at the start, so many at a time after that, and always so long before they are seen. */
const [FIRST, MORE, AHEAD] = [6, 2, 4] as const;
/** After the first one is home the others run on for so many ticks, and then everybody has seen it. */
export const ON = 7;
const SEEN = 9;
/** What somebody does may come so many ticks too late, or for so many ticks ahead. */
const [LATE, EARLY] = [6, 2] as const;
/** Milliseconds that what a race brought stays there, when nobody goes on. */
const [REST, REST_LAST] = [14000, 6000] as const;
/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** The most turns that somebody can give a key before the start: more than any spring can take. */
export const MOST_WOUND = 40;
/** Under this chance nobody can jump over to somebody any more: the price would be a dream. */
export const HOPELESS = 0.0005;
/** So many of the last races everybody can see. */
const PAST = 5;

/** Somebody in the room: a friend, or who of the computer players it is (`CREW`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };

/** What somebody has on a race. */
export interface Ticket {
  /** Whose lane. Null: they took their money. */
  who: number | null;
  /** What it brings when that one is first. Or what they have in their pocket. */
  pays: number;
  /** At which tick they changed it for the last time, and how often. */
  at: number;
  jumps: number;
}

export interface State {
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  /** bet: everybody chooses. race: they run. home: what it brought. over: that was the last one. */
  phase: "bet" | "race" | "home" | "over";
  /** The first race is 1. */
  round: number;
  /** The track and the form of everybody, and the springs of a race with keys. */
  course: number;
  springs: number;
  tickets: (Ticket | null)[];
  /** How many turns everybody gave their key before the start. */
  wound: number[];
  ready: boolean[];
  /** How many tricks everybody has left. */
  tricks: number[];
  /** When the gate opens, on the clock of the server. */
  at: number | null;
  luck: number[];
  deeds: Deed[];
  /** How many turns of everybody have been heard in this race, so a page knows which of its own are in `deeds`. */
  turned: number[];
  /** All of it is drawn. */
  done: boolean;
  /** Who came in as first, as second and so on, and who of them were caught. Only once everybody has seen it. */
  places: number[];
  caught: number[];
  /** What everybody has, with what the last race brought in it. */
  money: number[];
  gains: number[];
  /** The last places of every crook, the newest last. 0: the cop had them. */
  past: number[][];
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
}

/** `round` is always for which race it is meant, so a late tap does nothing. `at`: at which tick they did it. */
export type Action =
  | { type: "pick"; round: number; who: number; turns: number; ready: boolean }
  /** To this lane, or null for the money in your pocket. */
  | { type: "jump"; round: number; at: number; who: number | null }
  | { type: "trick"; round: number; at: number; who: number }
  | { type: "turn"; round: number; at: number; turns: number }
  | { type: "next"; round: number };

export interface View extends Omit<State, "missed"> {
  /** Nobody waits for them. */
  away: boolean[];
  /** Who has chosen. In a race with tricks that is all you can see of the others. */
  chose: boolean[];
}

const isAway = ({ missed }: Pick<State, "missed">, seat: number) => (missed[seat] ?? 0) >= PATIENCE;
const guestAt = ({ chairs }: Pick<State, "chairs">, seat: number): Guest | null =>
  CREW[chairs[seat]?.guest ?? -1] ?? null;
const seatsOf = ({ chairs }: Pick<State, "chairs">) => [...chairs.keys()];
/** The others wait for these: friends who are there. */
export const waitedFor = (state: Pick<State, "chairs"> & { away: readonly boolean[] }): number[] =>
  seatsOf(state).filter((s) => state.chairs[s]?.player !== null && !state.away[s]);
const waits = (state: State) =>
  waitedFor({ chairs: state.chairs, away: state.missed.map((_, s) => isAway(state, s)) });

/** With many of you there are fewer tricks for each, or nobody can see the race for the bananas. */
export const tricksFor = (seats: number): number => (seats > 10 ? 1 : seats > 6 ? 2 : 3);
/** The best first. */
export const standing = (money: readonly number[]): number[] =>
  [...money.keys()].sort((a, b) => (money[b] ?? 0) - (money[a] ?? 0) || a - b);

/** How many turns every crook got before the start. Null: nobody has it, and the machine winds it. */
export const woundOf = ({
  chairs,
  tickets,
  wound,
}: Pick<State, "chairs" | "tickets" | "wound">): (number | null)[] =>
  everybody.map((who) => {
    const crew = [...chairs.keys()].filter(
      (s) => chairs[s]?.player !== null && tickets[s]?.who === who,
    );
    return crew.length === 0 ? null : crew.reduce((sum, s) => sum + (wound[s] ?? 0), 0);
  });

/** Everything that a race follows from. A page makes the same one of its view. */
export const scriptOf = (
  state: Pick<
    State,
    "config" | "course" | "springs" | "luck" | "deeds" | "chairs" | "tickets" | "wound"
  >,
): Script => ({
  course: courseOf(state.course, state.config.long),
  ...{ luck: state.luck, deeds: state.deeds },
  ...(state.config.mode === "key" && { keys: { seed: state.springs, wound: woundOf(state) } }),
});
/** The race with everything in it that was done at the tick where it stands. */
function raceAt(state: State, at: number): Played {
  const race = replay(scriptOf(state), at);
  if (state.config.mode !== "key")
    for (const deed of state.deeds) if (deed[0] === at) doTrick(race, deed);
  return race;
}
/** What a bet is worth now: what it brings, times the chance of that. So jumping costs nothing and brings nothing by itself. */
export const worthOf = (ticket: Ticket, chances: readonly number[]): number =>
  ticket.who === null ? ticket.pays : ticket.pays * (chances[ticket.who] ?? 0);

// ---- choosing

/** A new race: another track, and the computer players choose at once. */
function opens(state: State, random: Random): void {
  const { chairs, config } = state;
  state.phase = "bet";
  [state.course, state.springs] = [random.int(2 ** 30), random.int(2 ** 30)];
  Object.assign(state, { at: null, luck: [], deeds: [], done: false, deadline: null });
  Object.assign(state, { places: [], caught: [] });
  const none = () => chairs.map(() => 0);
  Object.assign(state, { wound: none(), turned: none(), gains: none() });
  state.tricks = chairs.map(() => (config.mode === "tricks" ? tricksFor(chairs.length) : 0));
  state.ready = chairs.map((_, s) => guestAt(state, s) !== null);
  const before = state.tickets;
  state.tickets = chairs.map(() => null);
  if (config.mode === "key") {
    // You keep the crook that you had. The computer players take what is left when they start.
    for (const s of seatsOf(state)) {
      const own = before[s]?.who ?? null;
      if (!guestAt(state, s) && own !== null) state.tickets[s] = ticketOn(own);
    }
    return;
  }
  const chances = chancesNow(replay(scriptOf(state)));
  for (const s of seatsOf(state)) {
    const guest = guestAt(state, s);
    if (guest) state.tickets[s] = ticketOn(guestBacks(guest, chances, random));
  }
}
const ticketOn = (who: number): Ticket => ({ who, pays: 0, at: 0, jumps: 0 });

/** The gate opens in a moment. From now on what everybody chose is fixed. */
function runs(state: State, random: Random, now: number): void {
  const { config, round, tickets } = state;
  for (const s of waits(state)) {
    const idle = !state.ready[s] && tickets[s] === null;
    state.missed[s] = idle ? (state.missed[s] ?? 0) + 1 : 0;
  }
  if (config.mode === "key") {
    const crew = (who: number) => tickets.filter((t) => t?.who === who).length;
    for (const s of seatsOf(state)) {
      if (tickets[s]) continue;
      // Whoever did not choose, and every computer player, gets the crook that the fewest have.
      const few = Math.min(...everybody.map(crew));
      tickets[s] = ticketOn(random.pick(everybody.filter((who) => crew(who) === few)));
    }
  } else {
    const chances = chancesNow(replay(scriptOf(state)));
    for (const s of seatsOf(state)) {
      const who = tickets[s]?.who ?? byChance(chances, random);
      tickets[s] = { ...ticketOn(who), pays: moneyIn(config, round) / (chances[who] || 1) };
    }
  }
  state.phase = "race";
  state.at = now + LEAD;
  draws(state, random, FIRST);
}

function runsWhenReady(state: State, random: Random, now: number): void {
  const all = waits(state);
  const done = all.filter((s) => state.ready[s]).length;
  // The clock only runs when somebody waits for somebody else.
  const { wait } = state.config;
  if (done > 0 && done === all.length) runs(state, random, now);
  else if (done === 0 || wait === 0) state.deadline = null;
  else state.deadline ??= now + wait * 1000;
}

// ---- running

/** Draws some ticks more, and says when the next ones are needed. */
function draws(state: State, random: Random, many: number): void {
  for (let k = 0; k < many; k++) state.luck.push(random.int(2 ** 24));
  const { first } = replay(scriptOf(state));
  const start = state.at as number;
  if (first && state.luck.length >= Math.ceil(first.at) + ON) {
    state.done = true;
    state.deadline = start + Math.ceil(first.at + SEEN) * TICK_MS;
  } else state.deadline = start + (state.luck.length - AHEAD) * TICK_MS;
}

/** What the computer players do now. They see what is on the screen of the others, and no further. */
function guestsDo(state: State, random: Random): void {
  const { config, tickets } = state;
  const at = state.luck.length - AHEAD;
  if (at < 7 || config.mode === "key") return;
  const often = config.mode === "jump" ? 0.16 : 0.1;
  for (const s of seatsOf(state)) {
    const [guest, ticket] = [guestAt(state, s), tickets[s]];
    if (!guest || !ticket || ticket.who === null || random.next() > often) continue;
    const race = raceAt(state, at);
    if (race.first) return;
    if (config.mode === "jump") {
      const chances = chancesNow(race);
      const worth = worthOf(ticket, chances) / moneyIn(config, state.round);
      const to = guestJumps(guest, { who: ticket.who, worth }, chances, random);
      if (to !== undefined) jumps(state, s, at, to, chances);
    } else if ((state.tricks[s] ?? 0) > 0) {
      const poses = everybody.map((who) => poseAt(race, who, at));
      const now = order(poses);
      const own = poses[ticket.who];
      const behind = now.indexOf(ticket.who) > 1;
      const helps = own && !own.caught && (own.down > 0.5 || (behind && random.next() < 0.55));
      const target = now.find((who) => who !== ticket.who && (poses[who]?.down ?? 1) < 0.5);
      trick(state, s, at, helps ? ticket.who : (target ?? ticket.who));
    }
  }
}

/** Over to another one, or into the pocket, for exactly what it is worth at that tick. */
function jumps(
  state: State,
  seat: number,
  at: number,
  to: number | null,
  chances: readonly number[],
): void {
  const ticket = state.tickets[seat];
  if (!ticket || ticket.who === to || at < ticket.at) return;
  const worth = worthOf(ticket, chances);
  const chance = to === null ? 1 : (chances[to] ?? 0);
  if (chance < HOPELESS) return;
  state.tickets[seat] = { who: to, pays: worth / chance, at, jumps: ticket.jumps + 1 };
}
/** A banana for somebody, or an extra turn for their own. */
function trick(state: State, seat: number, at: number, who: number): void {
  const deed: Deed = [at, who, state.tickets[seat]?.who === who ? 1 : 0, seat];
  const race = raceAt(state, at);
  if ((state.tricks[seat] ?? 0) <= 0 || race.first || !doTrick(race, deed)) return;
  state.tricks[seat] = (state.tricks[seat] ?? 0) - 1;
  state.deeds.push(deed);
}

/** Everybody has seen how it ended: what it brought is theirs. */
function comesHome(state: State, now: number): void {
  const { config, round, tickets, money } = state;
  const race = replay(scriptOf(state));
  const first = race.first?.who ?? -1;
  const end = race.ticks.length - 1;
  const poses = everybody.map((who) => poseAt(race, who, end));
  state.caught = everybody.filter((who) => runnersIn(race)[who]?.caught);
  state.places = order(poses);
  // Two of them can cross the line at the very same moment. Then luck chose the first.
  if (first >= 0) state.places = [first, ...state.places.filter((who) => who !== first)];
  const prizes = prizesIn(config, round);
  state.gains = tickets.map((ticket) => {
    if (!ticket) return 0;
    if (config.mode === "key") {
      const place = state.places.indexOf(ticket.who ?? -1);
      const free = ticket.who !== null && !state.caught.includes(ticket.who);
      return free ? Math.round(prizes[place] ?? 0) : 0;
    }
    if (ticket.who === null || ticket.who === first) return Math.round(ticket.pays);
    // The cop had all six: nobody could win, so everybody gets back what they put in.
    return first < 0 ? moneyIn(config, round) : 0;
  });
  state.money = money.map((has, s) => has + (state.gains[s] ?? 0));
  state.past = state.past.map((past, who) => {
    const place = state.caught.includes(who) ? 0 : state.places.indexOf(who) + 1;
    return [...past, place].slice(-PAST);
  });
  state.phase = "home";
  state.ready = state.chairs.map((_, s) => guestAt(state, s) !== null);
  state.deadline = now + (isLast(state) ? REST_LAST : REST);
}

/** How it is won, once it is: by somebody alone, or by all of you together, or by the cop. */
export type Won = "most" | "made" | "lost";
export function wonBy(
  state: Pick<State, "config" | "money" | "round" | "phase" | "chairs">,
): Won | null {
  const { config, money, round, phase } = state;
  if (phase !== "home" && phase !== "over") return null;
  const { ends, goal, races } = config;
  if (ends === "goal") return Math.max(...money) >= goal ? "most" : null;
  if (ends === "races") return round >= races ? "most" : null;
  if (ends === "never") return null;
  const { has, needs } = togetherIn(state);
  if (has >= needs) return "made";
  return round >= races ? "lost" : null;
}
/** What all friends together have and need. The computer players are not with you. */
export function togetherIn({ config, chairs, money }: Pick<State, "config" | "chairs" | "money">): {
  has: number;
  needs: number;
} {
  const friends = [...chairs.keys()].filter((s) => chairs[s]?.player !== null);
  return {
    has: friends.reduce((sum, s) => sum + (money[s] ?? 0), 0),
    needs: targetOf(config, friends.length),
  };
}
const isLast = (state: State): boolean => wonBy(state) !== null;

function goesOn(state: State, random: Random): void {
  if (isLast(state)) {
    state.phase = "over";
    state.deadline = null;
  } else {
    state.round++;
    opens(state, random);
  }
}

const whole = (value: unknown, least: number, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= least && (value as number) <= most;

export const game = defineGame<State, Action, View, Config>({
  id: "tin-crooks",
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
    const state: State = {
      ...{ config: { ...config }, chairs, phase: "bet", round: 1, course: 0, springs: 0 },
      ...{ tickets: chairs.map(() => null), wound: none(), ready: [], tricks: none() },
      ...{ at: null, luck: [], deeds: [], turned: none(), done: false, places: [], caught: [] },
      ...{ money: none(), gains: none(), past: everybody.map(() => []) },
      ...{ deadline: null, missed: none() },
    };
    opens(state, random);
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You are not in this race");
    if (state.phase === "over") throw new GameError("The evening is over");
    // A tap that comes too late is nobody's fault: it does nothing, and says nothing.
    if (action.round !== state.round) return;
    state.missed[seat] = 0;
    if (action.type === "pick") {
      if (!whole(action.who, 0, MANY - 1) || !whole(action.turns, 0, MOST_WOUND)) {
        throw new GameError("That is not one of the crooks");
      }
      if (state.phase !== "bet") return;
      state.tickets[seat] = ticketOn(action.who);
      state.wound[seat] = state.config.mode === "key" ? action.turns : 0;
      state.ready[seat] = action.ready === true;
      runsWhenReady(state, random, now);
      return;
    }
    if (action.type === "next") {
      if (state.phase !== "home") return;
      state.ready[seat] = true;
      if (waits(state).every((s) => state.ready[s])) goesOn(state, random);
      return;
    }
    if (!["jump", "trick", "turn"].includes(action.type)) {
      throw new GameError("That is not something you can do here");
    }
    if (state.phase !== "race" || state.done || state.at === null) return;
    const shown = Math.floor((now - state.at) / TICK_MS);
    const least = Math.max(0, shown - LATE);
    if (!whole(action.at, least, Math.min(state.luck.length, Math.max(0, shown) + EARLY))) return;
    const { mode } = state.config;
    if (action.type === "jump" && mode === "jump") {
      if (action.who !== null && !whole(action.who, 0, MANY - 1)) {
        throw new GameError("That is not one of the crooks");
      }
      const race = raceAt(state, action.at);
      if (!race.first) jumps(state, seat, action.at, action.who, chancesNow(race));
    } else if (action.type === "trick" && mode === "tricks") {
      if (!whole(action.who, 0, MANY - 1)) throw new GameError("That is not one of the crooks");
      trick(state, seat, action.at, action.who);
    } else if (action.type === "turn" && mode === "key") {
      if (!whole(action.turns, 1, MOST_TURNS)) throw new GameError("Nobody is that fast");
      turns(state, seat, action.at, action.turns);
    }
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    if (state.phase === "bet") runs(state, random, now);
    else if (state.phase === "home") goesOn(state, random);
    else if (state.phase === "race") {
      if (state.done) comesHome(state, now);
      else {
        guestsDo(state, random);
        draws(state, random, MORE);
      }
    }
  },

  isOver: (state) => state.phase === "over",

  view({ missed, ...state }, viewer) {
    const seat = state.chairs.findIndex((c) => c.player !== null && c.player === viewer);
    const secret =
      state.config.mode === "tricks" && (state.phase === "bet" || state.phase === "race");
    return {
      ...state,
      tickets: state.tickets.map((ticket, s) => (secret && s !== seat ? null : ticket)),
      chose: state.tickets.map((ticket) => ticket !== null),
      away: missed.map((_, s) => isAway({ missed }, s)),
    };
  },
});

/** Turns of the key while they run. All who have the same crook turn the same key. */
function turns(state: State, seat: number, at: number, much: number): void {
  const lane = state.tickets[seat]?.who ?? null;
  if (lane === null) return;
  state.turned[seat] = (state.turned[seat] ?? 0) + much;
  const same = state.deeds.findIndex(([when, who]) => when === at && who === lane);
  const before = state.deeds[same]?.[3] ?? 0;
  const deed: Deed = [at, lane, 2, Math.min(MOST_TURNS * 3, before + much)];
  if (same >= 0) state.deeds[same] = deed;
  else state.deeds.push(deed);
}
