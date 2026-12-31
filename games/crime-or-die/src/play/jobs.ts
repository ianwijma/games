/**
 * Jobs for the whole group: what there is to do, who is in it, what it pays, and what everybody sees of it. How a job itself
 * goes is in a file of its own, such as `cashvan.ts`. Only the town on the owner's device runs one. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, STEP, type Steering } from "../drive/car";
import { hash, hashText, unit } from "../map/num";
import { SLOW_MONEY } from "./cashvan";
import { COMPACT_CARS } from "./compact";
import { REALITY_CHECK } from "./filming";
import type { Guest } from "./guest";
import { SHIP_HAPPENS } from "./hijack";
import type { JobCard, Who } from "./jobcard";
import { TICK } from "./jobconsts";
import type { Does, JobSight, JobStep } from "./jobsight";
import type { Loose } from "./loose";
import { SNOW_DAY } from "./snowday";
import { SWING_SHIFT } from "./swing";
import type { Day } from "./theday";
import type { Town } from "./town";
import { raised } from "./upgrades";

/** One job. It stands at the end of the file that says how the job goes, and has a line in `LIST`. */
export interface JobDef {
  id: string;
  card: JobCard;
  giver: Who;
  /**
   * What somebody does while the others are at another step: the star makes trouble (`act`) while the rest films (`film`). So the list in the
   * app has no line for it, and shows it at the line of the others.
   */
  aside?: Partial<Record<JobStep, JobStep>>;
  /** What it says in the place of a step when nobody else is in it: alone nobody films you, so you do that yourself. */
  alone?: Partial<Record<JobStep, JobStep>>;
  /** They begin: there is so much to bring, and so much of it is enough. */
  start: (town: Town, jobs: Jobs, total: number, enough: number) => Running;
}
/**
 * Every job, a line for each. **A new one goes at the end:** its place travels, and which cards a day has is a throw over this order. How to
 * make one is at the top of `jobcard.ts`.
 *
 * Not a light list with the cards and another one with who begins them, as the casino games have: whoever shows a card loads the town, and
 * so all of this, anyway.
 */
const LIST = [
  SLOW_MONEY,
  SNOW_DAY,
  REALITY_CHECK,
  COMPACT_CARS,
  SHIP_HAPPENS,
  SWING_SHIFT,
] as const satisfies readonly JobDef[];
export type JobId = (typeof LIST)[number]["id"];
export const JOB_IDS: readonly JobId[] = LIST.map((def) => def.id);
/** One thing of each of them, by its name. */
const eachOf = <T>(what: (def: JobDef) => T) =>
  Object.fromEntries(LIST.map((def) => [def.id, what(def)])) as Readonly<Record<JobId, T>>;
const DEFS = eachOf((def) => def);
export const JOBS = eachOf((def) => def.card);
/** Who has it: where they stand is in `givers.ts`. */
export const WHO = eachOf((def) => def.giver);

export interface Todo {
  step: JobStep;
  is: "done" | "now" | "next";
}
/** Everything there is to do in a job, one after the other, and how far they are. `step`: theirs now, or null before it begins. */
export function listOf(id: JobId, step: JobStep | null): Todo[] {
  const { card, aside = {} } = DEFS[id];
  const all = (Object.keys(card.says) as JobStep[]).filter((s) => aside[s] === undefined);
  const now = step === null ? -1 : all.indexOf(aside[step] ?? step);
  return all.map((s, k) => ({ step: s, is: k < now ? "done" : k === now ? "now" : "next" }));
}
/** What the screen says at a step of it, to a crew of so many. */
export function stepSays(id: JobId, step: JobStep, crew: number): string {
  const { card, alone = {} } = DEFS[id];
  const own = crew === 1 ? (alone[step] ?? step) : step;
  return card.says[own] ?? card.name;
}
/**
 * How close they are to the goal (feedback 269). - goes: not there yet. has: they have enough, and it still has to be brought.
 * passed: enough of it is there. fails: so much is lost that it can never be enough.
 */
export type Close = "goes" | "has" | "passed" | "fails";
type Counted = Pick<JobNow, "enough" | "total" | "brought" | "got" | "lost">;
export function goalOf({ enough, total, brought, got, lost }: Counted): Close {
  if (brought >= enough) return "passed";
  if (total - lost < enough) return "fails";
  return brought + got >= enough ? "has" : "goes";
}
/** Seconds that somebody waits for a friend to join, that a job lasts at most, and that its end stays on the screen. */
export const [ASKS, LASTS, ENDS] = [40, 840, 9] as const;
/** So many a day in a game with a quota, and what is left of the pay from the second one on. */
export const [A_DAY, AGAIN_PAYS] = [2, 0.6] as const;
/** So many cards are on the phone in a game with days. Other ones every morning. */
const CARDS = 3;
/**
 * Which jobs there are today: the same on every device. `world`: the code of the city. `day`: null for who roams free, who can
 * always do all of them. `police`: there are any.
 */
export function cardsOf(world: string, day: number | null, police: boolean): JobId[] {
  const all = JOB_IDS.filter((id) => police || JOBS[id].needs !== "police");
  if (day === null || all.length <= CARDS) return all;
  const seed = hashText(world);
  const order = new Map(all.map((id, k) => [id, hash(seed, day, k, 617)] as const));
  const mixed = [...all].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const [bigger] = mixed.filter((id) => JOBS[id].size !== "quick");
  const list = mixed.slice(0, CARDS);
  if (bigger && !list.includes(bigger)) list[CARDS - 1] = bigger;
  // Always in the same order, so nobody looks for one.
  return all.filter((id) => list.includes(id));
}
/** This part of everything counts as enough. */
const ENOUGH = 4 / 7;
/** Who roams free finds the same job again after so many seconds. */
const REST = 120;

/**
 * What there is to bring for so many, how much is enough, and what both pay for all of them together. `base`: what the day asks
 * for. `again`: it is not the first job of the day. What one of them gets for one piece is always a round amount.
 */
export function dealOf(id: JobId, base: number, again: boolean, crew: number) {
  const { pays, loot } = JOBS[id];
  const total = loot(crew);
  const enough = Math.ceil(total * ENOUGH);
  const all = base * pays * (again ? AGAIN_PAYS : 1);
  const share = Math.max(5, Math.round(all / total / crew / 5) * 5);
  return { total, enough, safe: share * crew * enough, pay: share * crew * total };
}

/** What everybody in the room may know about the job that goes on. */
export interface JobNow {
  id: JobId;
  /** By whom, the one who began it first. */
  crew: string[];
  /** - asks: somebody wants to, and waits for the others. on: it goes on. over: that was it. */
  phase: "asks" | "on" | "over";
  /** The clock of the town when this phase ends by itself. */
  until: number;
  step: JobStep;
  /** Of what there is to bring: all of it, how much is enough, what is there already, and what is lost. */
  total: number;
  enough: number;
  brought: number;
  lost: number;
  /** What they have already, and did not bring yet. */
  got: number;
  /** Dollars for enough and for all of it, for the crew together, and what everybody has of it. */
  safe: number;
  pay: number;
  each: number;
}
/**
 * What the phone shows of it: how one stands, which were done today, which of those they passed, and which one is not back yet for
 * who roams free.
 */
export interface JobBoard {
  now: JobNow | null;
  done: JobId[];
  /** A save does not know this. Then it only says that they did it. */
  won: JobId[];
  rests: JobId | null;
}
export const NO_JOBS: JobBoard = { now: null, done: [], won: [], rests: null };
/** Why nobody can begin this one now: no more today, not this one again, or not yet. `days`: there is a quota. */
export function shutOf(
  id: JobId,
  { done, rests }: Pick<JobBoard, "done" | "rests">,
  days: boolean,
): "today" | "done" | "rests" | null {
  if (!days) return rests === id ? "rests" : null;
  if (done.length >= A_DAY) return "today";
  return done.includes(id) ? "done" : null;
}
/** The jobs of a day, and which of those can still begin: the same on every device. */
export function jobsOf(
  code: string,
  day: number | null,
  police: boolean,
  board: Pick<JobBoard, "done" | "rests">,
): { jobs: JobId[]; open: JobId[] } {
  const jobs = cardsOf(code, day, police);
  // Who roams free finds the same person again in a moment, so there they stay.
  const open = jobs.filter((id) => day === null || shutOf(id, board, true) === null);
  return { jobs, open };
}
/** What somebody wants with a job. - go: not wait for the rest. alone: begin without anybody else, only to try it. */
export const ASKED = ["join", "leave", "go", "alone"] as const;
export type Asked = (typeof ASKED)[number];

/** One job as it goes on. */
export interface Running {
  readonly step: JobStep;
  readonly brought: number;
  readonly lost: number;
  /** What they have and did not bring yet. */
  readonly got: number;
  /** Nothing is left to do. */
  readonly done: boolean;
  tick(): void;
  sight(who: Guest): JobSight;
  /** They want to do this. `on`: only for work, whether they still hold on. */
  does(who: Guest, what: Does, on: boolean): void;
  /** Whether nobody else can have this car. And what the hands at its wheel do. */
  has(car: Loose): boolean;
  drives(car: Loose): Steering;
  /** Whether it is a part of the job: locked, or full of loot. */
  keeps(car: Loose): boolean;
  /** The car that nobody can get into, by its number. */
  readonly locked: number;
  /** Somebody is not in the crew any more. */
  loses(who: Guest): void;
  /** Everybody goes home. */
  end(): void;
}

export class Jobs {
  /** What a day asks for: the pay follows from it. Null: they roam free, and then it is the first day for so many. */
  quota: number | null = null;
  /** Which day it is: the cards follow from it. Null: they roam free. */
  day: number | null = null;
  /** Dollars of a first day for so many players: see `quotaOf`. */
  firstDay: (crew: number) => number = (crew) => 5000 * (1 + 0.25 * (crew - 1));
  /** How many times the team got better contacts: see `upgrades.ts`. */
  better = 0;
  /** Which were done today, and which one comes back at what time for who roams free. */
  done: JobId[] = [];
  /** Those they passed the last time they did them. */
  private readonly passed = new Set<JobId>();
  private back: { id: JobId; at: number } | null = null;
  private run: Running | null = null;
  private crew: Guest[] = [];
  private state: JobNow | null = null;
  private wait = 0;
  private thrown = 0;
  /** It changed since somebody asked last. A new day is news too. */
  fresh = true;
  constructor(private readonly town: Town) {}

  today({ quota, nr, first }: Day) {
    [this.quota, this.day, this.firstDay] = [quota, nr, first];
  }

  dice = (): number => unit(hash(this.thrown++, Math.round(this.town.now * 10), 23, 613));
  /** How it stands, for everybody. Null: nobody does one. */
  get now(): JobNow | null {
    return this.state;
  }
  /** Those who are in it and still here. */
  get members(): readonly Guest[] {
    return this.crew;
  }
  get won(): JobId[] {
    return JOB_IDS.filter((id) => this.passed.has(id) && this.done.includes(id));
  }
  get rests(): JobId | null {
    return this.back && this.town.now < this.back.at ? this.back.id : null;
  }
  /** Why this one cannot begin now, or null. */
  shut(id: JobId): ReturnType<typeof shutOf> {
    return shutOf(id, this, this.quota !== null);
  }
  /** What there is in it for the crew as it is now, and for two as long as nobody else is in it. */
  private deal(id: JobId, crew = Math.max(2, this.crew.length)) {
    const base = raised(this.quota ?? this.firstDay(crew), this.better);
    return dealOf(id, base, this.quota !== null && this.done.length > 0, crew);
  }

  /** Somebody wants to do this one, or to join. It begins once everybody is in. False: not now. */
  join(who: Guest, id: JobId): boolean {
    const own = who.id ?? "";
    const { state, town } = this;
    if (state && state.phase !== "over") {
      if (state.id !== id || state.crew.includes(own)) return false;
      this.crew.push(who);
      state.crew.push(own);
      if (state.phase === "asks") {
        Object.assign(state, this.deal(id));
        if (this.crew.length >= town.guests.length) this.begin();
      }
      this.fresh = true;
      return true;
    }
    const cards = cardsOf(town.flow.city.code, this.day, town.policed());
    if (this.shut(id) !== null || !cards.includes(id)) return false;
    this.crew = [who];
    this.state = {
      ...{ id, crew: [own], phase: "asks", until: town.now + ASKS, step: "find" },
      ...{ ...this.deal(id), brought: 0, lost: 0, got: 0, each: 0 },
    };
    this.fresh = true;
    return true;
  }
  /** Somebody in it does not want to wait for the rest. `alone`: also when nobody else is in it, to try things. */
  go(who: Guest, alone = false): boolean {
    const { state, crew } = this;
    if (state?.phase !== "asks" || !crew.includes(who)) return false;
    if (crew.length < 2 && !alone) return false;
    this.begin();
    return true;
  }
  private begin() {
    const { state, town, crew } = this;
    if (!state) return;
    // Somebody can have left while they waited.
    const deal = this.deal(state.id, crew.length);
    const { card, start } = DEFS[state.id];
    this.run = start(town, this, deal.total, deal.enough);
    const { step } = this.run;
    const { lasts = LASTS } = card;
    Object.assign(state, deal, { phase: "on", until: town.now + lasts, step });
    this.done.push(state.id);
    this.fresh = true;
  }
  /** Somebody does not want to any more, or is gone. The others go on. */
  leave(who: Guest) {
    const { state } = this;
    if (!state || !this.crew.includes(who)) return;
    this.run?.loses(who);
    this.crew = this.crew.filter((g) => g !== who);
    state.crew = state.crew.filter((id) => id !== (who.id ?? ""));
    this.fresh = true;
    if (this.crew.length === 0) this.over();
  }
  /** The day is over, and so is whatever they were doing. */
  stop() {
    if (this.state && this.state.phase !== "over") this.over();
  }
  /** Somebody of the crew brought one more: everybody gets the same part of it. */
  pays() {
    const { state, crew, town } = this;
    if (!state) return;
    const part = Math.floor(state.pay / Math.max(1, state.total) / Math.max(1, crew.length));
    state.each += part;
    for (const g of crew) town.earn(g, part, g.hero.x, g.hero.y, true);
  }
  private over() {
    const { state, run, town } = this;
    run?.end();
    this.run = null;
    this.fresh = true;
    if (!state) return;
    // Nobody came along: then nothing happened.
    if (state.phase === "asks") {
      this.state = null;
      return;
    }
    Object.assign(state, { phase: "over", until: town.now + ENDS });
    if (goalOf(state) === "passed") this.passed.add(state.id);
    else this.passed.delete(state.id);
    this.back = { id: state.id, at: town.now + REST };
  }

  step() {
    this.wait -= STEP;
    if (this.wait > 0) return;
    this.wait += TICK;
    const { state, run, town } = this;
    if (!state) return;
    // Whoever is not in the city any more is not in the crew either.
    for (const g of this.crew) if (!town.guests.includes(g)) this.leave(g);
    if (state.phase === "over") {
      if (town.now < state.until) return;
      [this.state, this.crew, this.fresh] = [null, [], true];
      return;
    }
    if (run) {
      run.tick();
      const { step, brought, lost, got } = run;
      const same = step === state.step && got === state.got;
      if (!same || brought !== state.brought || lost !== state.lost) {
        Object.assign(state, { step, brought, lost, got });
        this.fresh = true;
      }
    }
    const late = town.now >= state.until;
    // Who is in by then does it.
    if (late && state.phase === "asks" && this.crew.length > 1) this.begin();
    else if (run?.done || late) this.over();
  }

  sight(who: Guest): JobSight | null {
    return this.run && this.crew.includes(who) ? this.run.sight(who) : null;
  }
  does(who: Guest, what: Does, on = true) {
    if (this.crew.includes(who)) this.run?.does(who, what, on);
  }
  has(car: Loose): boolean {
    return this.run?.has(car) ?? false;
  }
  /** The number of the car that is locked, or 0. */
  get locked(): number {
    return this.run?.locked ?? 0;
  }
  /** This one has to stay there, however many cars there are: it is locked, or full of loot. */
  keeps(car: Loose): boolean {
    return this.run?.keeps(car) ?? false;
  }
  /** What the hands at the wheel do of somebody who works for the other side. */
  wishOf(car: Loose): Steering {
    return this.run?.drives(car) ?? HANDS_OFF;
  }
}
