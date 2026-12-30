/** Keeps an eye on somebody who is new, and says which hint fits (row 78). What there is to say is in `play/hints.ts`. */
import { armOf } from "../people/arms";
import type { Action, Sign } from "../play/actions";
import { placeOf } from "../play/garage";
import { Coach, type HintId, type Moment } from "../play/hints";
import type { World } from "../play/world";
import { hasRadio } from "../sound/dial";
import { comfortNow, setComfort } from "./comfort";

/** Dollars from which they really earned something: what they came in with does not count. */
const EARNS = 20;
/** Metres between two looks that nobody walks: they were put somewhere else. */
const LEAP = 3;

export class Watch {
  private told = new Set<HintId>();
  private from: readonly HintId[] | null = null;
  private coach = new Coach(this.told);
  private walked = 0;
  private played = 0;
  private stolen = 0;
  private steps: number;
  private least: number;

  constructor(private readonly world: World) {
    [this.steps, this.least] = [world.hero.steps, world.score];
  }

  private moment(day: number | null, actions: readonly Action[], dt: number): Moment {
    const { hero, score, law, fight } = this.world;
    this.played += dt;
    const step = Math.abs(hero.steps - this.steps);
    if (step < LEAP) this.walked += step;
    this.steps = hero.steps;
    // What they spend counts too, or the next dollar would be the first one again.
    this.least = Math.min(this.least, score);
    const { car, rides } = hero;
    // A chop shop buys everything with a roof, but not what is theirs.
    const sells = hasRadio(car) && placeOf(car.from) < 0;
    this.stolen = sells ? this.stolen + dt : 0;
    return {
      ...{ day, walked: this.walked, played: this.played, stolen: this.stolen, heat: law.heat },
      ...{ drives: car !== null, sits: car !== null || rides !== null },
      armed: armOf(fight.armed).gun !== undefined && !fight.arm.mounted,
      earned: score - this.least >= EARNS,
      can: new Set<Sign>(actions.filter((a) => !a.off).map((a) => a.sign)),
    };
  }
  /** `busy`: they look at something else now. `dt`: seconds since the last time. */
  look(day: number | null, actions: readonly Action[], dt: number, busy: boolean): HintId | null {
    const { hints, told } = comfortNow();
    // They want to see all of them again.
    if (told !== this.from) {
      this.from = told;
      this.told = new Set(told);
      this.coach = new Coach(this.told);
    }
    const now = this.moment(day, actions, dt);
    if (!hints) return null;
    const many = this.told.size;
    const { vitals, law, job, seat, hold } = quietOf(this.world);
    const quiet = busy || vitals || law || job || seat || hold;
    const hint = this.coach.look(now, this.played, quiet);
    if (this.told.size !== many) {
      const next = [...this.told];
      this.from = next;
      setComfort({ told: next });
    }
    return hint;
  }
}
/** What else speaks to them now, so a hint waits. */
const quietOf = (w: World) => ({
  vitals: w.vitals.condition !== "up" || w.inBed !== null,
  law: w.law.cuffs || w.law.grip > 0.05 || w.law.caller !== null,
  // At the top it says what to do already.
  job: w.job !== null,
  seat: w.seat !== null,
  hold: w.holdup !== null || w.breaking !== null || w.offer() !== null,
});
