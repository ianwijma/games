/**
 * The mode with the days: every day the team has to bring an amount to the bank, and a day that fails is the end
 * (rows 15, 16, 82, 84, 101, 113, 115 and 128 of the decisions). Only the rules, on the clock of the city: no screen,
 * no dice and no clock of its own. The owner's device runs it, see `game.ts`.
 */
import { count, isBag, list, num, oneOf, text } from "./checks";

export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** step: the same amount on top every day. stack: a part of the day before. */
export const GROWTHS = ["step", "stack"] as const;
export type Growth = (typeof GROWTHS)[number];
export interface Rules {
  difficulty: Difficulty;
  growth: Growth;
}

/** The quota of the first day for one player, and the part of it that every other player adds. */
const [FIRST, MORE] = [5000, 0.25];
/** How much it grows, in hundredths. */
export const PERCENT: Record<Difficulty, number> = { easy: 10, normal: 20, hard: 30 };
/** Seconds of a day, and how many are left when everybody hears that it is almost over. */
export const [DAY, LAST_CALL] = [15 * 60, 120];
/** The hour a day begins on the clock of the city. One hour there is a minute, so it ends at 23:00. */
export const MORNING = 8;
/** Seconds after which the owner can begin the next day without who is not ready. */
export const PATIENCE = 60;
/** The most seconds that the first day waits for a device that still makes the city. */
const [LATEST, SAMPLE] = [60, 30];
/** More money than this nobody has: it has to fit on the wire and on the screen. */
const MOST = 1e9;

/** What the team has to bring to the bank on a day. */
export function quotaOf(day: number, crew: number, { difficulty, growth }: Rules): number {
  const first = FIRST * (1 + MORE * (Math.max(1, crew) - 1));
  const more = PERCENT[difficulty] / 100;
  const days = Math.max(1, day) - 1;
  const own = growth === "step" ? first * (1 + more * days) : first * (1 + more) ** days;
  return Math.min(MOST, Math.round(own));
}

/** What somebody did in one day. `haul`: the most they brought to the bank at once. */
export interface Tally {
  earned: number;
  banked: number;
  haul: number;
  lost: number;
  downs: number;
  crashes: number;
}
const PARTS = ["earned", "banked", "haul", "lost", "downs", "crashes"] as const;
export const noTally = (): Tally => {
  return { earned: 0, banked: 0, haul: 0, lost: 0, downs: 0, crashes: 0 };
};
export interface Row extends Tally {
  id: string;
  name: string;
}
/** How a day went. `line`: what was in the bank at every half minute. */
export interface Report {
  day: number;
  quota: number;
  banked: number;
  line: number[];
  rows: Row[];
}

/**
 * - wait: somebody's device still makes the city. Only before the first day.
 * - day: the clock runs.
 * - night: the quota was made. The next day begins when everybody is ready.
 * - over: it was not. That is the end of this saved game (row 292).
 */
export const PHASES = ["wait", "day", "night", "over"] as const;
export type Phase = (typeof PHASES)[number];
export interface Run {
  rules: Rules;
  phase: Phase;
  day: number;
  /** When this phase began and when the day ends, in seconds on the clock of the city. */
  since: number;
  until: number;
  /** How many players the quota is for: who was there when the day began. */
  crew: number;
  quota: number;
  /** In the bank today, on all days together, and what the team still has of that. */
  banked: number;
  total: number;
  wallet: number;
  line: number[];
  /** Who wants to end the day, or is ready for the next one. */
  yes: string[];
  report: Report | null;
}

export function newRun(rules: Rules, now: number, crew: number): Run {
  const own = { day: 1, since: now, until: now + DAY, crew, quota: quotaOf(1, crew, rules) };
  const none = { banked: 0, total: 0, wallet: 0, line: [], yes: [], report: null };
  return { rules: { ...rules }, phase: "wait", ...own, ...none };
}

/** Everything the run needs to know about somebody who plays. */
export interface Member {
  id: string;
  name: string;
  /** Their device is not gone for a moment, and it is in the city. */
  here: boolean;
  arrived: boolean;
  /** What they have on them, and what they did today. Both change here. */
  has: { money: number; tally: Tally };
}
/** What happens in the city because of the run. */
export type Turn = "none" | "changed" | "dawn";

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

/** Says yes, or takes it back: to end the day early, or to begin the next one. False: not now. */
export function say(run: Run, id: string, on: boolean): boolean {
  const fits = run.phase === "night" || (run.phase === "day" && madeIt(run));
  if (!fits) return false;
  run.yes = run.yes.filter((o) => o !== id);
  if (on) run.yes.push(id);
  return true;
}
/** Whether the owner may begin the next day without who is not ready. */
export const canForce = (run: Pick<Run, "phase" | "since">, now: number): boolean =>
  run.phase === "night" && now - run.since >= PATIENCE;

/** Lets time pass. `dawn`: another day began, so the city has to be whole again. */
export function step(run: Run, now: number, team: readonly Member[], forced = false): Turn {
  const here = team.filter((m) => m.here);
  const before = run.yes.length;
  // Who is gone does not count, and has no say (row 128).
  run.yes = run.yes.filter((id) => here.some((m) => m.id === id));
  const all = here.length > 0 && here.every((m) => run.yes.includes(m.id));
  const less: Turn = run.yes.length === before ? "none" : "changed";
  if (run.phase === "wait") {
    const there = here.length > 0 && here.every((m) => m.arrived);
    if (!there && now - run.since < LATEST) return less;
    begin(run, 1, now, team);
    return "changed";
  }
  if (run.phase === "day") {
    while (run.line.length < Math.floor((Math.min(now, run.until) - run.since) / SAMPLE)) {
      run.line.push(run.banked);
    }
    if (now < run.until && !(all && madeIt(run))) return less;
    finish(run, now, team);
    return "changed";
  }
  if (run.phase !== "night" || (!all && !(forced && canForce(run, now)))) return less;
  begin(run, run.day + 1, now, team);
  return "dawn";
}

function begin(run: Run, day: number, now: number, team: readonly Member[]) {
  // Who comes in or leaves later today changes nothing (row 101).
  const crew = Math.max(1, team.length);
  const quota = quotaOf(day, crew, run.rules);
  const own = { phase: "day" as const, day, crew, quota, since: now, until: now + DAY };
  Object.assign(run, own, { banked: 0, line: [], yes: [], report: null });
  for (const { has } of team) has.tally = noTally();
}
function finish(run: Run, now: number, team: readonly Member[]) {
  for (const { has } of team) {
    // What they still had on them is gone (row 30).
    has.tally.lost += Math.round(has.money);
    has.money = 0;
  }
  const { day, quota, banked, line } = run;
  const rows = team.map(({ id, name, has }) => ({ id, name, ...has.tally }));
  const report = { day, quota, banked, line: [...line, banked], rows };
  Object.assign(run, { phase: madeIt(run) ? "night" : "over", since: now, yes: [], report });
}

// --- A save, that can come from a file ---

export function readTally(raw: unknown): Tally {
  if (!isBag(raw)) throw new Error("no tally");
  const own = noTally();
  for (const part of PARTS) own[part] = count(raw[part]);
  return own;
}
/** The most players a report can be about, and the most half minutes. */
const [ROWS, HALVES] = [40, DAY / SAMPLE + 2];
function readReport(raw: unknown): Report {
  if (!isBag(raw)) throw new Error("no report");
  const row = (v: unknown): Row => {
    if (!isBag(v)) throw new Error("no row");
    return { id: text(v.id, 80), name: text(v.name, 64), ...readTally(v) };
  };
  const [day, quota, banked] = [count(raw.day), count(raw.quota), count(raw.banked)];
  const line = list(raw.line, HALVES, (n) => count(n));
  return { day, quota, banked, line, rows: list(raw.rows, ROWS, row) };
}
export function readRun(raw: unknown): Run {
  if (!isBag(raw) || !isBag(raw.rules)) throw new Error("no run");
  const { rules } = raw;
  const own = {
    rules: {
      difficulty: oneOf(DIFFICULTIES, rules.difficulty),
      growth: oneOf(GROWTHS, rules.growth),
    },
    phase: oneOf(PHASES, raw.phase),
    day: count(raw.day, 1e6),
    since: num(raw.since),
    until: num(raw.until),
    crew: count(raw.crew, 100),
  };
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
    line: list(raw.line, HALVES, (n) => count(n)),
    yes: list(raw.yes, ROWS, (id) => text(id, 80)),
    report: raw.report === null ? null : readReport(raw.report),
  };
}
