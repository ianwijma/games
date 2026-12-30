/**
 * Jobs for the whole group: what there is to do, who is in it, what it pays, and what everybody sees of it. How a job itself
 * goes is in a file of its own, such as `cashvan.ts`. Only the town on the owner's device runs one. See
 * docs/crime-or-die/jobs.md. No screen.
 */
import { HANDS_OFF, STEP, type Steering } from "../drive/car";
import { hash, hashText, unit } from "../map/index";
import type { Clue } from "./boxyards";
import { CashVan } from "./cashvan";
import { CompactCars } from "./compact";
import { Filming } from "./filming";
import { Hijack } from "./hijack";
import { SnowDay } from "./snowday";
import { SwingShift } from "./swing";
import type { Guest, Loose, Town } from "./town";
import { raised } from "./upgrades";

/** A new one goes at the end. */
export const JOB_IDS = [
  "slow-money",
  "snow-day",
  "reality-check",
  "compact-cars",
  "ship-happens",
  "swing-shift",
] as const;
export type JobId = (typeof JOB_IDS)[number];
/** What the screen says to do now: see `room/oddjobs.tsx`. */
export type JobStep =
  | ("find" | "stop" | "open" | "load" | "bring" | "fetch" | "drive" | "gate")
  | ("camera" | "film" | "act" | "solo" | "studio" | "yard" | "press")
  | ("boat" | "sea" | "climb" | "deck" | "bridge" | "wheel" | "steer" | "watch" | "park" | "jump")
  | ("seek" | "lift" | "stack" | "haul");
export interface JobCard {
  name: string;
  /** Every day has at least one that is bigger than quick. */
  size: "quick" | "medium" | "big";
  /** Without the police there is nothing to it. */
  needs?: "police";
  /** What it is about, more than one of them. */
  things: string;
  /** Where all of it has to go: enough of it there, and they passed. */
  to: string;
  /** What it is, in one or two lines. */
  about: string;
  minutes: readonly [from: number, to: number];
  /** Seconds that it lasts at most, when that is longer than for the others. */
  lasts?: number;
  /** Who comes for the noise. */
  loud: string;
  /** What all of it pays, as a part of the quota of today. */
  pays: number;
  /** How much there is to bring for so many. */
  loot: (crew: number) => number;
  /** What to do in every step of it, and never more than eight words. `{star}`: the first one who said yes. */
  says: Partial<Record<JobStep, string>>;
}
export const JOBS: Readonly<Record<JobId, JobCard>> = {
  "slow-money": {
    ...{ name: "Slow Money", size: "quick", things: "sacks", to: "to the chop shop" },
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
    ...{ name: "Snow Day", size: "medium", things: "sacks", to: "to the launderette" },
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
  "reality-check": {
    ...{ name: "Reality Check", size: "quick", things: "scenes", to: "to the video shop" },
    needs: "police",
    about:
      "A TV station has no money for special effects. It has you. One is the star and makes trouble, the others film it.",
    minutes: [5, 6],
    loud: "All of the police. That is the show",
    pays: 0.45,
    loot: () => 12,
    says: {
      camera: "Get the blue camera van",
      film: "Keep {star} in the picture",
      act: "You are the star. Make trouble",
      solo: "Make trouble with this van",
      studio: "Bring the tape to the video shop",
    },
  },
  "compact-cars": {
    ...{ name: "Compact Cars", size: "quick", things: "cars", to: "to the press" },
    about: "The gang next door parked its best cars in a row. The press in the harbour is open.",
    minutes: [5, 7],
    loud: "The gang. They do not call the police",
    pays: 0.45,
    loot: (crew) => 4 + crew,
    says: {
      yard: "Steal a purple car of the gang",
      press: "Drive it into the press, and sell",
    },
  },
  "ship-happens": {
    ...{ name: "Ship Happens", size: "big", things: "containers", to: "to the quay" },
    about:
      "The “Unsinkable Debt” sails round the islands, because nobody paid the harbour. Take it over, and park it where somebody pays.",
    ...{ minutes: [9, 13], lasts: 1200 },
    loud: "Guards on deck, and rivals in fast boats",
    pays: 0.95,
    loot: (crew) => 6 + crew,
    says: {
      boat: "Steal a boat at the pier",
      sea: "Sail to the ship on your map",
      climb: "Climb up the ladder at its stern",
      deck: "Get past the guards, to the tower",
      bridge: "Force the door of the tower",
      wheel: "Take the wheel, on the yellow mat",
      steer: "Steer it to the quay. Hit nothing",
      watch: "Keep the rivals off the deck",
      park: "Slow down. Stop in the circle",
      jump: "It burns and will explode. Jump off!",
    },
  },
  "swing-shift": {
    ...{ name: "Swing Shift", size: "medium", things: "containers", to: "to the shoe shop" },
    about:
      "One of hundreds of containers is full of fake designer shoes. Each of you knows something else about it. Find it, lift it on a lorry, and bring it to a shoe shop.",
    minutes: [7, 9],
    loud: "Guards, and then the police",
    pays: 0.7,
    loot: (crew) => 2 + Math.ceil(crew / 2),
    says: {
      seek: "Find the container, and knock on it",
      lift: "Lift it with the orange Boxgrabber",
      stack: "Put it down on the empty lorry",
      haul: "Drive it to the shoe shop",
    },
  },
};
/** Steps of one of them, while the rest is at another one. */
const ASIDE: Partial<Record<JobStep, JobStep>> = {
  ...{ act: "film", solo: "film", watch: "steer", jump: "steer" },
};
export interface Todo {
  step: JobStep;
  is: "done" | "now" | "next";
}
/** Everything there is to do in a job, one after the other, and how far they are. `step`: theirs now, or null before it begins. */
export function listOf(id: JobId, step: JobStep | null): Todo[] {
  const all = (Object.keys(JOBS[id].says) as JobStep[]).filter((s) => ASIDE[s] === undefined);
  const now = step === null ? -1 : all.indexOf(ASIDE[step] ?? step);
  return all.map((s, k) => ({ step: s, is: k < now ? "done" : k === now ? "now" : "next" }));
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
/** From so many in the crew a show has two stars. */
export const TWO_STARS = 4;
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
/** What a page can do where they stand. - work: hold on, such as a door. take, load, put: with something they carry. */
export const DOES = ["none", "work", "take", "load", "put"] as const;
export type Does = (typeof DOES)[number];
/**
 * What is on the maps. - goal: what they are after. place: where that is. door: where to get at it. prize: one of what stands
 * there. drop: where it has to go. loot: some of it. ship: that is where they have to get on. foe: rivals who come for it.
 */
export const SPOTS = ["goal", "door", "drop", "loot", "place", "prize", "ship", "foe"] as const;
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
  /** They carry something on their back. They can still run and fight. */
  carries: boolean;
  /** So much is in the car they sit in or stand beside. */
  loaded: number;
  /** Their own step, when that is another one than that of the rest. */
  step: JobStep | null;
  /** What a camera sees: from where, which way, and whether somebody who counts is in the picture. */
  cone: readonly [x: number, y: number, dir: number, on: boolean] | null;
  /** The ship it is about, by its number, and how many of its containers are gone: lost, or on the quay already. */
  ship: readonly [id: number, gone: number] | null;
  /** The boats of rivals that are on their way there, and how many sit in each. */
  raids: (readonly [id: number, many: number])[];
  /** What only they know of the container that all of them look for. */
  clues: readonly Clue[];
  /** What they heard when they knocked on one a moment ago: 0 is the right one, and from 1 on it is something else. */
  said: number | null;
}
/** What most jobs have nothing to say about. */
export const NO_SIGHT = {
  ...{ lies: [], piles: [], looks: "canvas", part: 0, work: null, can: "none", into: null },
  ...{ carries: false, loaded: 0, step: null, cone: null, ship: null, raids: [] },
  ...{ clues: [], said: null },
} as const satisfies Omit<JobSight, "marks">;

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
/** Seconds between two looks at a job, as the police do. */
export const TICK = 0.1;
/** How each of them begins. */
const STARTS: Readonly<
  Record<JobId, (town: Town, jobs: Jobs, total: number, enough: number) => Running>
> = {
  "slow-money": (town, jobs, total) => new CashVan(town, jobs, total),
  "snow-day": (town, jobs, total, enough) => new SnowDay(town, jobs, total, enough),
  "reality-check": (town, jobs, total, enough) => new Filming(town, jobs, total, enough),
  "compact-cars": (town, jobs, total) => new CompactCars(town, jobs, total),
  "ship-happens": (town, jobs, total) => new Hijack(town, jobs, total),
  "swing-shift": (town, jobs, total) => new SwingShift(town, jobs, total),
};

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
    this.run = STARTS[state.id](town, this, deal.total, deal.enough);
    const { step } = this.run;
    const { lasts = LASTS } = JOBS[state.id];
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
