/**
 * Jobs for the whole group: what there is to do, who is in it, what it pays, and what everybody sees of it. How a job itself
 * goes is in a file of its own, such as `cashvan.ts`. Only the town on the owner's device runs one. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, STEP, type Steering } from "../drive/car";
import { hash, unit } from "../map/index";
import { CashVan } from "./cashvan";
import { SnowDay } from "./snowday";
import type { Guest, Loose, Town } from "./town";

/** A new one goes at the end. */
export const JOB_IDS = ["slow-money", "snow-day"] as const;
export type JobId = (typeof JOB_IDS)[number];
/** What the screen says to do now: see `room/oddjobs.tsx`. */
export type JobStep = "find" | "stop" | "open" | "load" | "bring" | "fetch" | "drive" | "gate";
export interface JobCard {
  name: string;
  /** What it is, in one or two lines. */
  about: string;
  minutes: readonly [from: number, to: number];
  /** Who comes for the noise. */
  loud: string;
  /** What all of it pays, as a part of the quota of today. */
  pays: number;
  /** How much there is to bring for so many. */
  loot: (crew: number) => number;
  /** What to do in every step of it, and never more than eight words. */
  says: Partial<Record<JobStep, string>>;
}
export const JOBS: Readonly<Record<JobId, JobCard>> = {
  "slow-money": {
    name: "Slow Money",
    about: "A cash van drives 30 all day. Stop it, open it, and bring the sacks to a chop shop.",
    minutes: [5, 6],
    loud: "Guards, and then the police",
    pays: 0.45,
    loot: (crew) => 5 + crew,
    says: {
      find: "Find the cash van",
      stop: "Block the road in front of it",
      open: "Open the back door",
      load: "Put the sacks in a car",
      bring: "Drive them to the chop shop",
    },
  },
  "snow-day": {
    name: "Snow Day",
    about:
      "Sacks of washing powder, in a warehouse without a washing machine. Empty it with the van of a bakery, and bring it to a launderette.",
    minutes: [7, 9],
    loud: "Guards, their friends, and the police",
    pays: 0.7,
    loot: (crew) => 6 + 4 * crew,
    says: {
      fetch: "Get the pink van of the bakery",
      drive: "Drive it to the warehouse",
      gate: "Get in, and open the big door",
      load: "Load the van. More pays more",
      bring: "Bring it to the launderette",
    },
  },
};
/** Seconds that somebody waits for a friend to join, that a job lasts at most, and that its end stays on the screen. */
export const [ASKS, LASTS, ENDS] = [40, 840, 9] as const;
/** So many a day in a game with a quota, and what is left of the pay from the second one on. */
export const [A_DAY, AGAIN_PAYS] = [2, 0.6] as const;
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
  /** Dollars for enough and for all of it, for the crew together, and what everybody has of it. */
  safe: number;
  pay: number;
  each: number;
}
/** What the phone shows of it: how one stands, which were done today, and which one is not back yet for who roams free. */
export interface JobBoard {
  now: JobNow | null;
  done: JobId[];
  rests: JobId | null;
}
export const NO_JOBS: JobBoard = { now: null, done: [], rests: null };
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
/** What somebody wants with a job. - go: not wait for the rest. alone: begin without anybody else, only to try it. */
export const ASKED = ["join", "leave", "go", "alone"] as const;
export type Asked = (typeof ASKED)[number];
/** What a page can do where they stand. - work: hold on, such as a door. take, load, put: with something they carry. */
export const DOES = ["none", "work", "take", "load", "put"] as const;
export type Does = (typeof DOES)[number];
/**
 * What is on the maps. - goal: what they are after. place: where that is. door: where to get at it. drop: where it has to go.
 * loot: some of it.
 */
export const SPOTS = ["goal", "door", "drop", "loot", "place"] as const;
/** What somebody in the crew sees of it, where they are. */
export interface JobSight {
  marks: [what: (typeof SPOTS)[number], x: number, y: number][];
  /** What lies on the ground close by, and what stands there in piles of so many. */
  lies: [x: number, y: number][];
  piles: (readonly [x: number, y: number, many: number])[];
  looks: "canvas" | "powder";
  /** How far the thing is that they work on, from 0 to 1, and what the button says after "Hold to". */
  part: number;
  work: string | null;
  can: Does;
  /** The name of the car that it would go into. */
  into: string | null;
  /** They carry something, so they walk and hold nothing else. */
  carries: boolean;
  /** So much is in the car they sit in or stand beside. */
  loaded: number;
}

/** One job as it goes on. */
export interface Running {
  readonly step: JobStep;
  readonly brought: number;
  readonly lost: number;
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
/** Seconds between two looks at a job, as the police do. */
export const TICK = 0.1;

export class Jobs {
  /** What a day asks for: the pay follows from it. Null: they roam free, and then it is the first day for so many. */
  quota: number | null = null;
  /** Dollars of a first day for so many players: see `quotaOf`. */
  firstDay: (crew: number) => number = (crew) => 5000 * (1 + 0.25 * (crew - 1));
  /** Which were done today, and which one comes back at what time for who roams free. */
  done: JobId[] = [];
  private back: { id: JobId; at: number } | null = null;
  private run: Running | null = null;
  private crew: Guest[] = [];
  private state: JobNow | null = null;
  private wait = 0;
  private thrown = 0;
  /** It changed since somebody asked last. A new day is news too. */
  fresh = true;
  constructor(private readonly town: Town) {}

  dice = (): number => unit(hash(this.thrown++, Math.round(this.town.now * 10), 23, 613));
  /** How it stands, for everybody. Null: nobody does one. */
  get now(): JobNow | null {
    return this.state;
  }
  /** Those who are in it and still here. */
  get members(): readonly Guest[] {
    return this.crew;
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
    const base = this.quota ?? this.firstDay(crew);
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
    if (this.shut(id) !== null) return false;
    this.crew = [who];
    this.state = {
      ...{ id, crew: [own], phase: "asks", until: town.now + ASKS, step: "find" },
      ...{ ...this.deal(id), brought: 0, lost: 0, each: 0 },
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
    this.run =
      state.id === "slow-money"
        ? new CashVan(town, this, deal.total)
        : new SnowDay(town, this, deal.total, deal.enough);
    const { step } = this.run;
    Object.assign(state, deal, { phase: "on", until: town.now + LASTS, step });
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
      const { step, brought, lost } = run;
      if (step !== state.step || brought !== state.brought || lost !== state.lost) {
        Object.assign(state, { step, brought, lost });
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
