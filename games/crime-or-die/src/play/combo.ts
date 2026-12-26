/**
 * What damage pays (rows 18, 41, 80, 81, 123 and 135 of the decisions). Different things right after each other chain into a
 * combo, the same thing over and over gets boring, heat pays more, and a part of town that was wrecked a lot pays less. Only
 * the rules: no screen, no dice and no clock of its own.
 */

/** Something that pays, by its sort, and dollars before anything counts. */
export interface Hit {
  what: string;
  much: number;
  /** Somebody who does not get up again: what kind of person that is. Only for who counts them: see `lives.ts`. */
  who?: string;
}
/** How a combo stands: how many times as much everything pays, and how many seconds are left for the next hit. */
export interface Combo {
  times: number;
  left: number;
}
/** What one payout came to. `times`: of the combo, and `bored`: they did just this too often. */
export interface Gain extends Combo {
  much: number;
  bored: boolean;
}

/** Seconds for the next hit, how much every step of a combo adds, and the most it gets (row 80). */
export const [CHAINS, STEP_UP, MOST] = [4, 0.25, 3] as const;
/** Every repeat of the same thing pays this part less, down to a quarter. After a minute nobody remembers. */
const [DULL, DULLEST, FORGETS] = [0.15, 0.25, 60];
/** What every light of heat adds: at five it is twice as much. */
const HOT = 0.2;
/** Dollars a part of town gives until it is tired, what is left of the pay then, and dollars a minute it gets over. */
const [TIRED, LESS, RESTS] = [2500, 0.75, 150];
/** The same model of car again pays the team less, down to a third, and how many seconds until one is forgotten. */
const [SAME, LEAST, NEW] = [0.8, 0.34, 240];
/** Dollars for every half second in the air (row 81), the least of it that counts, and the most that anybody believes. */
const [AIR, SHORT, LONG] = [20, 0.5, 9];

/** A car that is a wreck, by its model. It adds to a combo, but the combo does not pay for it: see question 176. */
export const wreckOf = (model: string): string => `wreck:${model}`;
const isWreck = (what: string) => what.startsWith("wreck:");
/** What a jump of so many seconds pays. */
export const jumpOf = (seconds: number): Hit | null =>
  seconds < SHORT ? null : { what: "jump", much: Math.floor(Math.min(LONG, seconds) / 0.5) * AIR };

interface Streak {
  steps: number;
  /** What they hit last, and until when the next one counts. */
  last: string;
  until: number;
  /** How often they did the same lately. */
  bored: Map<string, { many: number; at: number }>;
}
/** Something that wears off by itself: how much of it is left, and since when. */
interface Fades {
  much: number;
  at: number;
}

/** `Who`: whoever plays. The team shares how tired a part of town is, and which cars were wrecked. */
export class Combos<Who extends object> {
  private readonly own = new WeakMap<Who, Streak>();
  private readonly areas = new Map<string, Fades>();
  private readonly models = new Map<string, Fades>();

  private of(who: Who): Streak {
    let s = this.own.get(who);
    if (!s) {
      s = { steps: 0, last: "", until: Number.NEGATIVE_INFINITY, bored: new Map() };
      this.own.set(who, s);
    }
    return s;
  }
  /** How their combo stands at a moment. Null: there is none. */
  comboOf(who: Who, now: number): Combo | null {
    const s = this.own.get(who);
    if (!s || now >= s.until || s.steps === 0) return null;
    return { times: this.times(s), left: s.until - now };
  }
  private times({ steps }: Streak): number {
    return Math.min(MOST, 1 + steps * STEP_UP);
  }

  /**
   * They did all this at once, with so much heat, in this part of town. Gives back what it pays. Every sort of thing in it is
   * one step of the combo, however many of it there were.
   */
  pays(who: Who, hits: readonly Hit[], now: number, heat = 0, area = ""): Gain {
    const s = this.of(who);
    if (now >= s.until) s.steps = 0;
    let [much, plain, dull] = [0, 0, true];
    for (const { what, much: worth } of hits) {
      if (worth <= 0) continue;
      // The first hit of all begins it, and every other sort after that makes it more.
      if (s.last !== "" && now < s.until && what !== s.last) s.steps++;
      [s.last, s.until] = [what, now + CHAINS];
      const bored = this.boredom(s, what, now);
      // Of a car the whole team has seen enough. Not less twice for the same reason.
      const left = isWreck(what) ? Math.min(bored, this.model(what, now)) : bored;
      if (left > 1 - DULL * 1.5) dull = false;
      const own = worth * left;
      plain += own;
      much += own * (isWreck(what) ? 1 : this.times(s));
    }
    const tired = area !== "" && this.wears(area, plain, now);
    const all = Math.round(much * (1 + HOT * Math.max(0, heat)) * (tired ? LESS : 1));
    const times = this.times(s);
    return { much: all, times, left: Math.max(0, s.until - now), bored: dull && all > 0 };
  }
  /** What is left of the pay for this, and one more time that they did it. */
  private boredom({ bored }: Streak, what: string, now: number): number {
    const old = bored.get(what);
    const most = (1 - DULLEST) / DULL;
    const many = old ? Math.max(0, old.many - ((now - old.at) / FORGETS) * most) : 0;
    bored.set(what, { many: Math.min(most, many + 1), at: now });
    return Math.max(DULLEST, 1 - DULL * many);
  }
  /** The same for the model of a car, for the whole team. */
  private model(what: string, now: number): number {
    const old = this.models.get(what);
    const many = old ? Math.max(0, old.much - (now - old.at) / NEW) : 0;
    this.models.set(what, { much: many + 1, at: now });
    return Math.max(LEAST, SAME ** many);
  }
  /** Whether this part of town gave a lot already, before this. */
  private wears(area: string, much: number, now: number): boolean {
    const old = this.areas.get(area);
    const before = old ? Math.max(0, old.much - ((now - old.at) / 60) * RESTS) : 0;
    this.areas.set(area, { much: before + much, at: now });
    return before >= TIRED;
  }
  /** Whether a part of town is tired now, for who asks. */
  isTired(area: string, now: number): boolean {
    const old = this.areas.get(area);
    return old !== undefined && old.much - ((now - old.at) / 60) * RESTS >= TIRED;
  }
}
