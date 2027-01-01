/**
 * Whoever sat at the wheel of a car that somebody who plays drives into, beats or shoots at (feedback 205). As people on foot
 * they are not all the same: some race off, some sit there stunned for a while and drive on, and some get out and go for the
 * car that hit them. Only the device that runs the town thinks about it. No screen, and dice that always fall the same way.
 */
import { HANDS_OFF, inBox, type Steering, speedOf } from "../drive/car";
import { lies } from "../drive/heft";
import { hash, unit } from "../map/num";
import type { Look } from "../people/look";
import { temperOf, toolOf } from "../people/temper";
import { strollFrom } from "../traffic/ways";
import { along, noHands, steer, type Way } from "./chase";
import type { Guest } from "./guest";
import { APART } from "./height";
import type { Loose } from "./loose";
import { boxOfKerb } from "./nearby";
import type { Town } from "./town";

/** Seconds between two looks. The same as a step of the people on the street. */
const TICK = 0.1;
/** The most that drive at once. After that they all get out, as they always did. */
const MOST = 10;
/** Metres per second: racing off, and on with their day. */
const [RACES, STROLLS] = [25, 12];
/** Seconds they race, and seconds they sit there: at least, and how many more at most. */
const [FLEES, STUNNED, MORE] = [11, 3.5, 3.5];
/** A push slower than this only costs them so many seconds. */
const [NUDGE, SHORT] = [2.2, 1.6];
/** Metres to everybody who plays where nobody sees them go, and seconds after which half of that will do. */
const [AWAY, LONG] = [95, 45];
/** From this much damage on nobody drives on in it. Seconds against something before they give up. */
const [BROKEN, STUCK] = [62, 4];
/** How many of those who race off would rather run when it only was a push. */
const RUNS = 0.2;
/** One in so many drivers has a gun in the car, when somebody shoots at them. */
const ARMED = 9;
/** What they drive that has rules of its own: everybody gets out, or the police know what to do. */
const OTHERS: ReadonlySet<string> = new Set(["emergency", "coach", "farm", "bike", "machine"]);

type Mood = "races" | "stays" | "drives" | "gets out";
interface Driven {
  mood: Mood;
  by: Guest;
  /** When this mood began, and when it is over. */
  since: number;
  until: number;
  /** Since when they are upset at all, and seconds that they do not get anywhere. */
  first: number;
  stuck: number;
  /** They have a gun, and will use it. */
  armed: boolean;
  wish: Steering;
  hands: ReturnType<typeof noHands>;
  way: Way | null;
  wayAt: number;
}

/** What drives, stands or grows where a car wants to go. `theirs`: a car it may touch. */
export function takenBy(town: Town, car: Loose, theirs: Loose | null) {
  const near = town.around(car.x, car.y);
  const walls = near?.wallsAt(car.h) ?? [];
  const kerbs = (near?.kerbs ?? []).filter(
    (k) =>
      Math.hypot(k.x - car.x, k.y - car.y) < 34 &&
      Math.abs(k.h - car.h) < APART &&
      (k.what === "car" || k.round),
  );
  return (x: number, y: number): boolean => {
    if (walls.some((w) => !w.bar && inBox(w, x, y, 1.1))) return true;
    for (const k of kerbs) {
      if (k.what !== "car") {
        if (k.what === "tree" && Math.hypot(k.x - x, k.y - y) < 1.4) return true;
      } else if (Math.abs(k.x - x) + Math.abs(k.y - y) < 14) {
        if (inBox(boxOfKerb(k, town.stands.vehicleAt(k)), x, y, 1)) return true;
      }
    }
    return town.flow.crowd.hit(x, y, 1, (who) => town.isCarOf(who, car, theirs), car.h) !== null;
  };
}

/** Dice that make this look one with a gun who dares to use it. The rest of how they look does not change. */
function gunman(look: Look): Look {
  for (let k = 0; k < 256; k++) {
    const own = { ...look, dice: k / 255 };
    if (toolOf(own) === "pistol" && temperOf(own) === "fights") return own;
  }
  return look;
}

export class Drivers {
  private readonly all = new Map<Loose, Driven>();
  private thrown = 0;
  private rests = 0;
  constructor(private readonly town: Town) {}

  /** Somebody who does not play drives this one, and not on rails of the traffic. */
  has(car: Loose): boolean {
    return this.all.has(car);
  }
  wishOf(car: Loose): Steering {
    return this.all.get(car)?.wish ?? HANDS_OFF;
  }
  /** What they are up to now, for who wants to know: the tests. */
  moodOf(car: Loose): Mood | null {
    return this.all.get(car)?.mood ?? null;
  }
  private roll(): number {
    return unit(hash(this.thrown++, 19, 7, 331));
  }

  /** Their car is hit, so hard in metres per second, or `shot` at. */
  upset(car: Loose, by: Guest, hard: number, shot: boolean) {
    const { town } = this;
    const [look] = car.aboard;
    if (!look || !car.driven || by.police || town.driverOf(car) || town.police.has(car)) return;
    if (OTHERS.has(car.vehicle.family) || car.vehicle.name === "citybus") return;
    // On a ferry there is nowhere to drive to: out, when it is bad.
    if (town.systems.ships.onFerry(car.x, car.y, car.h)) {
      if (shot || hard >= NUDGE) this.gives(car, true);
      return;
    }
    const old = this.all.get(car);
    // Once they are off, one more hit changes nothing.
    if (old && (old.mood === "races" || old.mood === "gets out")) return;
    if (!old && this.all.size >= MOST) return;
    const { now } = town;
    const own: Driven = old ?? {
      ...{ mood: "stays", by, since: now, until: now, first: now, stuck: 0, armed: false },
      ...{ wish: HANDS_OFF, hands: noHands(), way: null, wayAt: Number.NEGATIVE_INFINITY },
    };
    this.all.set(car, own);
    own.by = by;
    if (shot) {
      own.armed = this.roll() < 1 / ARMED;
      if (own.armed) car.aboard[0] = gunman(look);
      this.turns(own, own.armed ? "gets out" : "races", FLEES);
      return;
    }
    if (hard < NUDGE) {
      // They only look up. When it keeps on, that is another matter.
      const again = old !== undefined && now - own.first > 2.5;
      if (!again) {
        if (!old) this.turns(own, "stays", SHORT);
        return;
      }
    }
    const temper = temperOf(look);
    if (temper === "fights") this.turns(own, "gets out", 8);
    else if (temper === "stares" && !old) this.turns(own, "stays", STUNNED + this.roll() * MORE);
    else if (!old && this.roll() < RUNS) this.gives(car, true);
    else this.turns(own, "races", FLEES);
  }
  private turns(own: Driven, mood: Mood, seconds: number) {
    const { now } = this.town;
    Object.assign(own, { mood, since: now, until: now + seconds, stuck: 0, way: null });
    own.wayAt = Number.NEGATIVE_INFINITY;
  }
  /** Nobody drives it any more: everybody gets out, as fast as they can when they are `scared`. */
  private gives(car: Loose, scared: boolean) {
    this.all.delete(car);
    if (scared) [car.scared, car.next] = [true, 0.25];
  }

  /** One step of the town of `dt` seconds. */
  step(dt: number) {
    this.rests -= dt;
    if (this.rests > 0) return;
    this.rests = TICK;
    for (const [car, own] of this.all) this.look(car, own);
  }
  private look(car: Loose, own: Driven) {
    const { town } = this;
    const { now } = town;
    // Somebody pulled them out, or nothing is left of it.
    const there = town.loose.includes(car) && car.driven && car.aboard.length > 0;
    if (!there || town.driverOf(car) || town.isHeld(car)) {
      this.all.delete(car);
      return;
    }
    if (car.damage >= BROKEN || car.flat || car.fuse !== Infinity || lies(car)) {
      this.gives(car, true);
      return;
    }
    if (own.mood === "gets out") {
      this.stops(own, car);
      if (speedOf(car) < 1.2) this.out(car, own);
      else if (now > own.until) this.gives(car, true);
      return;
    }
    if (own.mood === "stays") {
      this.stops(own, car);
      if (now > own.until) this.turns(own, "drives", 1e9);
      return;
    }
    if (own.mood === "races" && now > own.until) this.turns(own, "drives", 1e9);
    const far = town.closest(car.x, car.y)?.far ?? Number.POSITIVE_INFINITY;
    if (far > (now - own.first > LONG ? AWAY / 2 : AWAY)) {
      this.all.delete(car);
      town.remove(car);
      return;
    }
    this.drives(car, own);
    // Against something they cannot get past.
    own.stuck = speedOf(car) < 0.8 ? own.stuck + TICK : 0;
    if (own.stuck > STUCK) this.gives(car, own.mood === "races");
  }
  private stops(own: Driven, car: Loose) {
    own.wish = { ...HANDS_OFF, brake: speedOf(car) > 0.7 ? 1 : 0 };
  }
  /** Over the road, away from who did it. */
  private drives(car: Loose, own: Driven) {
    const { town } = this;
    const fast = own.mood === "races" ? RACES : STROLLS;
    if (!own.way && town.now - own.wayAt > 0.8) {
      const line = strollFrom(town.flow, car, 260, null, () => this.roll());
      own.way = line && { line, s: 0 };
      own.wayAt = town.now;
    }
    if (!own.way) {
      this.stops(own, car);
      return;
    }
    const { goal, want, done } = along(own.way, car, fast);
    if (done) own.way = null;
    own.wish = steer(car, goal, want, own.hands, TICK, takenBy(town, car, null));
  }
  /** They get out, and go for whoever did it. */
  private out(car: Loose, own: Driven) {
    const { town } = this;
    this.all.delete(car);
    const w = town.letOut(car, false);
    if (w) town.flow.people.provoke(w, own.by);
  }
}
