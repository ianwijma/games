/**
 * The mode with the days: every day the team has to bring an amount to the bank, and a day that fails is the end
 * (rows 15, 16, 82, 84, 101, 113, 115 and 128 of the decisions). Only the rules, on the clock of the city: no screen,
 * no dice and no clock of its own. The owner's device runs it, see `game.ts`.
 */
import { MOST_HEAT } from "../play/law";
import {
  isShared,
  noShared,
  type OwnSteps,
  priceOf,
  readSteps,
  type SharedSteps,
} from "../play/upgrades";
import type { UpId } from "../shops/upids";
import { count, isBag, list, num, oneOf, text } from "./checks";

export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** step: the same amount on top every day. stack: a part of the day before. */
export const GROWTHS = ["step", "stack"] as const;
export type Growth = (typeof GROWTHS)[number];
/** How many minutes a day can last (row 296). The quota is the same, so a short day is a hard one. */
export const LENGTHS = [5, 10, 15, 20, 30] as const;
export type Length = (typeof LENGTHS)[number];
/** What the owner picks for a new world. It stays with that world. */
export interface Rules {
  difficulty: Difficulty;
  growth: Growth;
  minutes: Length;
}

/** The quota of the first day for one player, and the part of it that every other player adds. */
const [FIRST, MORE] = [5000, 0.25];
/** How much it grows, in hundredths. */
export const PERCENT: Record<Difficulty, number> = { easy: 10, normal: 20, hard: 30 };
/** Seconds that are left when everybody hears that the day is almost over. */
export const LAST_CALL = 120;
/** The hours a day begins and ends on the clock of the city, however long it lasts. */
export const [MORNING, EVENING] = [8, 23];
/** Minutes that a whole day and night on that clock take, for the light in the city. */
export const clockFor = (minutes: Length): number => (24 * minutes) / (EVENING - MORNING);
/** Seconds after which the owner can begin the next day without who is not ready. */
export const PATIENCE = 60;
/** Seconds that everybody has to be ready before the next day really begins. */
export const GOES = 3;
/** The most seconds that the first day waits for a device that still makes the city. */
const [LATEST, SAMPLE] = [60, 30];
/** Seconds to say where the day begins (row 55), and how many are left once everybody said so. */
export const [VOTE, SETTLED] = [15, 2];
/** More money than this nobody has: it has to fit on the wire and on the screen. */
const MOST = 1e9;
/** The most players a report can be about, and the most half minutes. */
const [ROWS, HALVES] = [40, (Math.max(...LENGTHS) * 60) / SAMPLE + 2];

/** What the team has to bring to the bank on a day. */
export function quotaOf(
  day: number,
  crew: number,
  { difficulty, growth }: Pick<Rules, "difficulty" | "growth">,
): number {
  const first = FIRST * (1 + MORE * (Math.max(1, crew) - 1));
  const more = PERCENT[difficulty] / 100;
  const days = Math.max(1, day) - 1;
  const own = growth === "step" ? first * (1 + more * days) : first * (1 + more) ** days;
  return Math.min(MOST, Math.round(own));
}

/**
 * What somebody did in one day. `haul`: the most they brought to the bank at once. `jump`: their longest one, in tenths of a
 * second. `combo`: their best one, in hundredths. `hits`: how many jobs of their own list they did.
 */
export interface Tally {
  earned: number;
  banked: number;
  haul: number;
  lost: number;
  downs: number;
  crashes: number;
  arrests: number;
  jump: number;
  combo: number;
  hits: number;
}
const PARTS = [
  ...(["earned", "banked", "haul", "lost", "downs", "crashes", "arrests"] as const),
  ...(["jump", "combo", "hits"] as const),
];
/** Of these only the best one counts. The rest adds up. */
const BESTS = new Set<keyof Tally>(["haul", "jump", "combo"]);
export const noTally = (): Tally => {
  const sums = { earned: 0, banked: 0, haul: 0, lost: 0, downs: 0, crashes: 0, arrests: 0 };
  return { ...sums, jump: 0, combo: 0, hits: 0 };
};
export interface Row extends Tally {
  id: string;
  name: string;
}
/** How a day went. `line`: what was in the bank at every half minute. `heats`: the most heat anybody had in each of them. */
export interface Report {
  day: number;
  quota: number;
  banked: number;
  line: number[];
  heats: number[];
  rows: Row[];
}

/**
 * - wait: the day is about to begin. The team looks at the city and says at which safehouse. Before the first day it also
 *   waits for a device that still makes the city.
 * - day: the clock runs. When they begin inside a safehouse it waits for the first one who goes out (feedback 272): until then
 *   `until` is 0.
 * - night: the quota was made. They are in the safehouse, and the next day comes when everybody stands at the spot for that.
 * - over: it was not. That is the end of this saved game (row 292).
 */
export const PHASES = ["wait", "day", "night", "over"] as const;
export type Phase = (typeof PHASES)[number];
export interface Run {
  rules: Rules;
  phase: Phase;
  day: number;
  /**
   * When this phase began and when the day ends, in seconds on the clock of the city. While they wait: when the vote ends,
   * and at night when the next day begins. Both are 0 as long as there is no clock for that.
   */
  since: number;
  until: number;
  /** The safehouse the day begins at, by its number in `homesOf`, and what everybody says before that. */
  place: number;
  picks: Record<string, number>;
  /** How many players the quota is for: who was there when the day began. */
  crew: number;
  quota: number;
  /** In the bank today, on all days together, and what the team still has of that. */
  banked: number;
  total: number;
  wallet: number;
  /** How far what the team earns got better: see `play/upgrades.ts`. */
  ups: SharedSteps;
  line: number[];
  heats: number[];
  /** Who wants to end the day, or is ready for the next one. */
  yes: string[];
  /** The last day that is over. */
  report: Report | null;
  /** What everybody did on all days that are over. `haul` is the best one of those. */
  sums: Row[];
}

export function newRun(rules: Rules, now: number, crew: number): Run {
  const vote = { until: 0, place: 0, picks: {} };
  const own = { day: 1, since: now, ...vote, crew, quota: quotaOf(1, crew, rules) };
  const none = { banked: 0, total: 0, wallet: 0, line: [], heats: [], yes: [] };
  const past = { report: null, sums: [] };
  return { rules: { ...rules }, phase: "wait", ...own, ...none, ...past, ups: noShared() };
}

/** Everything the run needs to know about somebody who plays. */
export interface Member {
  id: string;
  name: string;
  /** Their device is not gone for a moment, and it is in the city. */
  here: boolean;
  arrived: boolean;
  /** They went out of the safehouse since the day began. */
  out?: boolean;
  /** How much the police want them now. */
  heat?: number;
  /** What they have on them, and what they did today. Both change here. */
  has: { money: number; tally: Tally };
}
/** What happens in the city because of the run. */
export type Turn = "none" | "changed" | "dawn";
/** What else counts for how it goes on. */
export interface Terms {
  /** The owner goes on without who is not ready. */
  forced?: boolean;
  /** How many safehouses there are to begin at. */
  homes?: number;
  /** They begin inside of one, so the clock of the day waits until somebody goes out. */
  inside?: boolean;
  owner?: string | null;
}

/** Everybody is still in the safehouse, and the clock of the day waits for the first one who goes out. */
export const isWaiting = ({ phase, until }: Pick<Run, "phase" | "until">): boolean =>
  phase === "day" && until === 0;
/** They are out in the city, or can go there. Who roams free always is. */
export const isDay = (run: Pick<Run, "phase"> | null): boolean => !run || run.phase === "day";
export const madeIt = ({ banked, quota }: Pick<Run, "banked" | "quota">): boolean =>
  banked >= quota;

/** Somebody hands over all they have on them. How much that was: 0 when it is not the time. */
export function bank(run: Run, { has }: Pick<Member, "has">): number {
  const much = Math.floor(has.money);
  if (run.phase !== "day" || much <= 0) return 0;
  has.money -= much;
  has.tally.banked += much;
  has.tally.haul = Math.max(has.tally.haul, much);
  for (const pot of ["banked", "total", "wallet"] as const) {
    run[pot] = Math.min(MOST, run[pot] + much);
  }
  return much;
}

/** Somebody buys something in a safehouse with the money of the team. It never goes below nothing. */
export function spend(run: Run, much: number) {
  run.wallet = Math.max(0, run.wallet - Math.max(0, Math.round(much)));
}

/** The team pays, or they do themselves when there is none. False: there is not enough, and nothing happened. */
export function pays(run: Run | null, has: { money: number }, price: number): boolean {
  if (price > (run ? run.wallet : has.money)) return false;
  if (run) run.wallet -= price;
  else has.money -= price;
  return true;
}
/**
 * Somebody wants this step of an upgrade. Only the one after what is there: two who tap at the same time get one step, and
 * not two. False: it is not that one, or there is not enough.
 */
export function better(
  run: Run | null,
  has: { money: number; ups: OwnSteps },
  id: UpId,
  step: number,
): boolean {
  const own = isShared(id) ? run?.ups[id] : has.ups[id];
  // Without a team nobody earns anything together.
  if (own === undefined || step !== own + 1) return false;
  const price = priceOf(id, own);
  if (price === null || !pays(run, has, price)) return false;
  if (run && isShared(id)) run.ups = { ...run.ups, [id]: step };
  else has.ups = { ...has.ups, [id]: step };
  return true;
}

/** Says yes, or takes it back: to end the day early, or to begin the next one. False: not now. */
export function say(run: Run, id: string, on: boolean): boolean {
  const fits = run.phase === "night" || (run.phase === "day" && madeIt(run));
  if (!fits) return false;
  run.yes = run.yes.filter((o) => o !== id);
  if (on) run.yes.push(id);
  return true;
}
/** Says at which safehouse the day has to begin. The last word counts. False: not now, or there is no such one. */
export function pick(run: Run, id: string, place: number, homes: number): boolean {
  if (run.phase !== "wait" || !Number.isInteger(place) || place < 0 || place >= homes) return false;
  run.picks = { ...run.picks, [id]: place };
  return true;
}
/**
 * Most votes win. With as many for two of them the owner's counts, or else the first one. Without any vote it is the one
 * of yesterday (rows 55 and 135).
 */
export function elected(
  { picks, place }: Pick<Run, "picks" | "place">,
  here: readonly string[],
  owner: string | null = null,
): number {
  const votes = new Map<number, number>();
  for (const id of here) {
    const own = picks[id];
    if (own !== undefined) votes.set(own, (votes.get(own) ?? 0) + 1);
  }
  if (votes.size === 0) return place;
  const most = Math.max(...votes.values());
  const top = [...votes].filter(([, n]) => n === most).map(([own]) => own);
  const last = owner === null ? undefined : picks[owner];
  return last !== undefined && here.includes(owner ?? "") && top.includes(last)
    ? last
    : Math.min(...top);
}
/** Whether the vote is over. Who plays alone has no clock, because nobody waits for them (row 305). */
function voted(run: Run, now: number, here: readonly Member[], homes: number): boolean {
  if (homes < 2) return true;
  const all = here.length > 0 && here.every(({ id }) => run.picks[id] !== undefined);
  if (all) run.until = Math.min(run.until || Number.POSITIVE_INFINITY, now + SETTLED);
  else if (run.until === 0 && here.length !== 1) run.until = now + VOTE;
  return run.until > 0 && now >= run.until;
}

/** Whether the owner may begin the next day without who is not ready. */
export const canForce = (run: Pick<Run, "phase" | "since">, now: number): boolean =>
  run.phase === "night" && now - run.since >= PATIENCE;

/** Lets time pass. `dawn`: a day begins at `run.place`, in a city that has to be whole again. */
export function step(
  run: Run,
  now: number,
  team: readonly Member[],
  { forced = false, homes = 1, inside = false, owner = null }: Terms = {},
): Turn {
  const here = team.filter((m) => m.here);
  const before = run.yes.length;
  // Who is gone does not count, and has no say (row 128).
  run.yes = run.yes.filter((id) => here.some((m) => m.id === id));
  const all = here.length > 0 && here.every((m) => run.yes.includes(m.id));
  const less: Turn = run.yes.length === before ? "none" : "changed";
  if (run.phase === "wait") {
    const there = here.length > 0 && here.every((m) => m.arrived);
    // Once the clock of the vote runs it goes on, also when somebody comes in.
    if (run.until === 0 && !there && now - run.since < LATEST) return less;
    const { until } = run;
    if (!voted(run, now, here, homes)) return run.until === until ? less : "changed";
    const ids = here.map((m) => m.id);
    run.place = homes < 2 ? 0 : elected(run, ids, owner);
    begin(run, now, team);
    if (!inside) starts(run, now);
    return "dawn";
  }
  if (isWaiting(run)) {
    // Whoever comes in before the clock runs still counts for the quota.
    const { crew } = run;
    counts(run, team);
    if (here.some((m) => m.out)) starts(run, now);
    return isWaiting(run) && run.crew === crew ? less : "changed";
  }
  if (run.phase === "day") {
    const halves = (Math.min(now, run.until) - run.since) / SAMPLE;
    while (run.line.length < Math.floor(halves)) run.line.push(run.banked);
    // The half minute they are in counts too.
    const last = Math.max(0, Math.ceil(halves) - 1);
    while (run.heats.length <= last) run.heats.push(0);
    run.heats[last] = Math.max(run.heats[last] ?? 0, ...team.map((m) => m.heat ?? 0));
    if (now < run.until && !(all && madeIt(run))) return less;
    finish(run, now, team);
    return "changed";
  }
  if (run.phase !== "night") return less;
  if (!(forced && canForce(run, now))) {
    const { until } = run;
    // Whoever steps back in time stops it.
    run.until = all ? until || now + GOES : 0;
    if (!all || now < run.until) return run.until === until ? less : "changed";
  }
  // It is the next day, and first they say where it begins.
  const none = { banked: 0, line: [], heats: [], yes: [], picks: {} };
  Object.assign(run, { phase: "wait", day: run.day + 1, since: now, until: 0 }, none);
  counts(run, team);
  return "changed";
}

/** For how many the quota is. */
function counts(run: Run, team: readonly Member[]) {
  run.crew = Math.max(1, team.length);
  run.quota = quotaOf(run.day, run.crew, run.rules);
}
function begin(run: Run, now: number, team: readonly Member[]) {
  counts(run, team);
  Object.assign(run, { phase: "day", since: now, until: 0, picks: {} });
  for (const { has } of team) has.tally = noTally();
}
/** The clock runs from now on. Who comes in or leaves later today changes nothing for the quota (row 101). */
function starts(run: Run, now: number) {
  Object.assign(run, { since: now, until: now + run.rules.minutes * 60 });
}
function finish(run: Run, now: number, team: readonly Member[]) {
  for (const { has } of team) {
    // What they still had on them is gone (row 30).
    has.tally.lost += Math.round(has.money);
    has.money = 0;
  }
  const { day, quota, banked, line, heats } = run;
  const rows = team.map(({ id, name, has }) => ({ id, name, ...has.tally }));
  const report = { day, quota, banked, line: [...line, banked], heats: [...heats], rows };
  const phase = madeIt(run) ? "night" : "over";
  Object.assign(run, { phase, since: now, until: 0, yes: [], report });
  for (const row of rows) {
    const old = run.sums.find((o) => o.id === row.id);
    if (!old) {
      run.sums.push({ ...row });
      continue;
    }
    old.name = row.name;
    for (const part of PARTS) {
      old[part] = BESTS.has(part) ? Math.max(old[part], row[part]) : old[part] + row[part];
    }
  }
  if (run.sums.length > ROWS) run.sums.splice(0, run.sums.length - ROWS);
}

/** Something to be proud of, or not. */
export interface Award {
  title: string;
  who: string;
  /** Which seat's colour it gets. */
  id: string;
  value: string;
}
const dollars = (n: number) => `$${n.toLocaleString("en")}`;
const times = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
type Prize = readonly [title: string, part: keyof Tally, value: (n: number) => string];
const BEST: readonly Prize[] = [
  ["Biggest haul", "haul", dollars],
  ["Earned most", "earned", dollars],
  ["Best combo", "combo", (n) => `×${n / 100}`],
  ["Longest jump", "jump", (n) => `${(n / 10).toFixed(1)} s`],
  ["Ran most errands", "hits", (n) => times(n, "job", "jobs")],
];
const WORST: readonly Prize[] = [
  ["Most money lost", "lost", dollars],
  ["Worst driver", "crashes", (n) => times(n, "crash", "crashes")],
  ["On the ground", "downs", (n) => times(n, "time", "times")],
  ["Friend of the police", "arrests", (n) => times(n, "arrest", "arrests")],
];
const give = (prizes: readonly Prize[], rows: readonly Row[]): Award[] =>
  prizes.flatMap(([title, part, value]) => {
    const [top] = [...rows].sort((a, b) => b[part] - a[part]);
    // Nobody gets anything for nothing.
    if (!top || top[part] <= 0) return [];
    return [{ title, who: top.name, id: top.id, value: value(top[part]) }];
  });
export const best = (rows: readonly Row[]): Award[] => give(BEST, rows);
export const worst = (rows: readonly Row[]): Award[] => give(WORST, rows);
/** One thing for everybody, at the end of the run: what they did more of than the others, compared with all of them. */
export function highlights(rows: readonly Row[]): Award[] {
  const prizes = [...BEST, ...WORST];
  return rows.map((row) => {
    const parts = prizes.map((prize) => {
      const all = rows.reduce((sum, o) => sum + o[prize[1]], 0);
      return { prize, share: all > 0 ? row[prize[1]] / all : 0 };
    });
    const top = parts.reduce((a, b) => (b.share > a.share + 1e-9 ? b : a));
    const [title, part, value] = top.share > 0 ? top.prize : (BEST[1] as Prize);
    return { title, who: row.name, id: row.id, value: value(row[part]) };
  });
}

/** The same run for a new room, where they sit on other seats. Nobody said yes there yet. */
export function reseat(run: Run, seats: ReadonlyMap<string, string>): Run {
  const moved = (rows: Row[]) => rows.map((r) => ({ ...r, id: seats.get(r.id) ?? r.id }));
  const report = run.report && { ...run.report, rows: moved(run.report.rows) };
  return { ...run, yes: [], picks: {}, report, sums: moved(run.sums) };
}

// --- A save, that can come from a file ---

export function readTally(raw: unknown): Tally {
  if (!isBag(raw)) throw new Error("no tally");
  const own = noTally();
  // The first saves know nothing about arrests, jumps, combos and hit lists.
  for (const part of PARTS) own[part] = count(raw[part] ?? 0);
  return own;
}
const row = (v: unknown): Row => {
  if (!isBag(v)) throw new Error("no row");
  return { id: text(v.id, 80), name: text(v.name, 64), ...readTally(v) };
};
function readReport(raw: unknown): Report {
  if (!isBag(raw)) throw new Error("no report");
  const [day, quota, banked] = [count(raw.day), count(raw.quota), count(raw.banked)];
  const line = list(raw.line, HALVES, (n) => count(n));
  const heats = readHeats(raw.heats);
  return { day, quota, banked, line, heats, rows: list(raw.rows, ROWS, row) };
}
/** Older saves have none, and then nobody shows them. */
const readHeats = (raw: unknown): number[] =>
  raw === undefined ? [] : list(raw, HALVES, (n) => count(n, MOST_HEAT));
export function readRun(raw: unknown): Run {
  if (!isBag(raw) || !isBag(raw.rules)) throw new Error("no run");
  const { rules } = raw;
  const own = {
    rules: {
      difficulty: oneOf(DIFFICULTIES, rules.difficulty),
      growth: oneOf(GROWTHS, rules.growth),
      // The first saves had no choice yet.
      minutes: rules.minutes === undefined ? 15 : oneOf(LENGTHS, rules.minutes),
    },
    phase: oneOf(PHASES, raw.phase),
    day: count(raw.day, 1e6),
    since: num(raw.since),
    until: num(raw.until),
    // Nor could they say where a day begins. What somebody said is asked again after a load.
    place: count(raw.place ?? 0, 1000),
    picks: {},
    crew: count(raw.crew, 100),
  };
  if (own.phase !== "day") own.until = 0;
  if (own.day < 1 || own.crew < 1) throw new Error("no such day");
  const money = {
    quota: count(raw.quota),
    banked: count(raw.banked),
    total: count(raw.total),
    wallet: count(raw.wallet),
  };
  return {
    ...own,
    ...money,
    // Older saves know nothing about upgrades: then nothing was bought (row 401).
    ups: readSteps(raw.ups, noShared()),
    line: list(raw.line, HALVES, (n) => count(n)),
    heats: readHeats(raw.heats),
    yes: list(raw.yes, ROWS, (id) => text(id, 80)),
    report: raw.report === null ? null : readReport(raw.report),
    sums: list(raw.sums, ROWS, row),
  };
}
