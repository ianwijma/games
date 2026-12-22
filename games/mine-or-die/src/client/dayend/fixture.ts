/** A finished day as a `State`, for the day-end tests and the screenshot page. No rules run. */
import type { DayReport, DaySamples, Phase, State } from "../../types";
import type { DayEndGame } from "./DayEnd";

export const NAMES = ["Ana", "Cy", "Bo", "Dee", "Eli", "Fay"];

export interface GameOptions {
  players?: number;
  phase?: Phase;
  minutes?: number;
  day?: number;
  startMoney?: number;
  earned?: number;
  quota?: number;
  seed?: number;
}

export const seatIds = (n: number): string[] => Array.from({ length: n }, (_, i) => `p${i}`);

/** Player i does (i + 1) * 2 actions and walks (6 - i) tiles a minute, so the order is known. */
export function makeSamples(players: number, minutes: number, startMoney: number): DaySamples {
  const ids = seatIds(players);
  const samples: DaySamples = {
    minute: minutes,
    startMoney,
    money: Array.from({ length: minutes }, (_, m) => startMoney + (m + 1) * 100),
    players: {},
    cur: {},
  };
  ids.forEach((p, i) => {
    samples.players[p] = {
      from: 0,
      act: Array.from({ length: minutes }, () => (i + 1) * 2),
      walk: Array.from({ length: minutes }, () => 6 - i),
    };
    samples.cur[p] = { act: 0, walk: 0 };
  });
  return samples;
}

export function makeGame(o: GameOptions = {}): State {
  const players = o.players ?? 4;
  const minutes = o.minutes ?? 10;
  const startMoney = o.startMoney ?? 800;
  const ids = seatIds(players);
  const names: Record<string, string> = {};
  ids.forEach((p, i) => {
    names[p] = NAMES[i] ?? `Player ${i + 1}`;
  });
  return {
    gen: 1,
    seed: o.seed ?? 1,
    settings: {
      side: 128,
      orePlenty: "normal",
      difficulty: "normal",
      dayMinutes: minutes,
      priceMode: "fixed",
    },
    seats: ids,
    players: {},
    chunks: {},
    day: o.day ?? 4,
    dayTick: minutes * 1800,
    phase: o.phase ?? "shift",
    money: startMoney + minutes * 100,
    earned: o.earned ?? minutes * 100,
    quota: o.quota ?? 900,
    nextDayMinutes: minutes,
    ownerWait: 2,
    prices: {},
    samples: makeSamples(players, minutes, startMoney),
    names,
    finished: false,
    nextId: 1,
    market: { sold: {}, stage: {} },
    votes: [],
    voters: players,
    characters: {},
    plays: {},
    picks: {},
    nextChar: 1,
  };
}

/** The day of a game as its report: what the world builds at the day end and the area carries. */
export function reportFrom(game: State): DayReport {
  const s = game.samples;
  return {
    id: game.day,
    day: game.day,
    startMoney: s.startMoney,
    quota: game.quota,
    money: [...s.money],
    rows: Object.keys(s.players).map((p) => {
      const row = s.players[p] as DaySamples["players"][string];
      return {
        p,
        name: game.names[p] as string,
        from: row.from,
        act: [...row.act],
        walk: [...row.walk],
      };
    }),
  };
}

/** The same day as a report of its own: day `day` of a game made with `o`. */
export function makeReport(day: number, o: GameOptions = {}): DayReport {
  return reportFrom(makeGame({ ...o, day }));
}

/** What the day-end screen reads of the head for a game: the report id is the day (2C). */
export const dayEndOf = (game: State): DayEndGame => ({
  day: game.day,
  phase: game.phase,
  earned: game.earned,
  quota: game.quota,
  reportId: game.day,
});

const PICK = ["#f28c28", "#4f9dff", "#ff7ab8", "#a78bfa", "#4fd8e0", "#f2efe6"];
/** Seat colours by id "pN". */
export const colourOf = (p: string): string => PICK[Number(p.slice(1)) % PICK.length] as string;
