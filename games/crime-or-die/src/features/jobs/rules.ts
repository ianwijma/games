/**
 * Who does a job for the whole group, and how it stands: who is in it, its clock, and who is paid. Only the town on the owner's device runs
 * one. Which jobs there are is in `rules-list.ts`, and how one goes in a file of its own, such as `rules-cashvan.ts`. See docs/crime-or-die/jobs.md.
 * No screen.
 */
import { HANDS_OFF, STEP, type Steering } from "../../drive/car";
import { hash, unit } from "../../map/num";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Day } from "../../play/theday";
import type { Town } from "../../play/town";
import { raised } from "../../play/upgrades";
import { TICK } from "./rules-consts";
import type { JobCrew, Running } from "./rules-def";
import { giversOf, TALKS } from "./rules-givers";
import { cardsOf, DEFS, dealOf, goalOf, JOB_IDS, shutOf } from "./rules-list";
import type { Does, Giver, JobId, JobNow, JobSight, Today } from "./types";

/** Seconds that somebody waits for a friend to join, that a job lasts at most, and that its end stays on the screen. */
export const [ASKS, LASTS, ENDS] = [40, 840, 9] as const;
/** Who roams free finds the same job again after so many seconds. */
const REST = 120;

export class Jobs implements JobCrew {
  /** What a day asks for: the pay follows from it. Null: they roam free, and then it is the first day for so many. */
  quota: number | null = null;
  /** Which day it is: the cards follow from it. Null: they roam free. */
  day: number | null = null;
  /** Dollars of a first day for so many players: see `quotaOf`. */
  firstDay: (crew: number) => number = (crew) => 5000 * (1 + 0.25 * (crew - 1));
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
  /** All jobs of today, and which of those can still begin. Whoever runs or shows the world says so. */
  cards: (Today & { open: readonly JobId[] }) | null = null;
  private asking: { key: string; all: Giver[] } | null = null;
  constructor(protected readonly town: Town) {}

  /** How many times the team got better contacts: see `play/upgrades.ts`. */
  get better(): number {
    return this.town.shared?.jobs ?? 0;
  }
  today({ quota, nr, first }: Day) {
    [this.quota, this.day, this.firstDay] = [quota, nr, first];
  }

  /** The people in the city who have one. */
  get givers(): Giver[] {
    const { cards, town } = this;
    if (!cards) return [];
    const { flow, ground } = town;
    const { day, home, jobs, open } = cards;
    const key = `${day} ${home.x} ${home.y} ${jobs.join()}`;
    if (this.asking?.key !== key) {
      const onFoot = (x: number, y: number) => ground.pavement(x, y);
      this.asking = { key, all: giversOf(flow.city, flow.works, onFoot, cards) };
    }
    return this.asking.all.filter((g) => open.includes(g.id));
  }
  /** Whether somebody here is with whoever has this one. What they see is a moment older than what the town knows, so a bit further counts. */
  isWith({ x, y }: { x: number; y: number }, id: JobId): boolean {
    const far = (g: Giver) => Math.hypot(g.x - x, g.y - y);
    return this.givers.some((g) => g.id === id && far(g) < TALKS + 3);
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
        if (this.crew.length >= town.guests.length) this.starts();
      }
      this.fresh = true;
      return true;
    }
    const cards = cardsOf(town.flow.city.code, this.day, town.systems.desk.policed());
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
    this.starts();
    return true;
  }
  /** Not `begin`: of a system that is what it does before every step. */
  private starts() {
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
    if (late && state.phase === "asks" && this.crew.length > 1) this.starts();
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
