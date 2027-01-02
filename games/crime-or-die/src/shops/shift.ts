/**
 * People at work in a public building: they follow their round by the clock, wait for whoever is in their way, and catch
 * up afterwards. A blow only keeps them for a moment, and from a bang who is no officer takes cover. Who does not work there
 * runs. No screen.
 */
import { LOUD, type Scare } from "./comings";
import { isDue, LIES, type Moment, PACE, type Pose } from "./duty";
import type { JobName } from "./jobs";
import type { Duty, Person } from "./person";
import type { Room } from "./room";
import type { Crew } from "./roomparts";
import type { Point } from "./spots";
import { walled } from "./walled";

/** Where they are when nobody sees them. */
const NOWHERE = -999;
/** Seconds after which nobody follows the clock any more, but begins again where they should be. */
const LOST = 25;
/** How much faster they go while they catch up: when they walk, and when they stand somewhere. */
const [HURRY, SKIP] = [1.4, 6];
/** Seconds they wait for somebody in their way, and then as many to squeeze past. */
const PATIENCE = 3;
/** Seconds somebody who works there stops for a blow, and looks up when something happens. */
const [OFFENDED, LOOKS] = [2.4, 1.4];
/** Who sits like this has a desk or a table to get under. */
const SITS: ReadonlySet<Person["pose"]> = new Set<Person["pose"]>(["desk", "sit"]);
/** Seconds a team round an operating table looks at whoever walks in (row 319). */
export const STARES = 5;
const RUNS = 4.2;
/**
 * Seconds that somebody gets away from a gun and stays away, how many of those are left when they do not think again yet, and
 * how long who ran outside does not come back (feedback 342).
 */
const [COVER, AT_ONCE, SHY] = [18, 16, 90];
/** Who does not run in a hospital: they are ill. */
const STAYS: ReadonlySet<JobName> = new Set<JobName>(["patient", "newface"]);
/** Metres per second of an officer who goes after somebody, between those of who walks and who runs, and for how long. */
const [HUNTS, KEEN] = [5.4, 14];
/** Seconds from one look for the way to who they go after to the next, and the least of it when a wall came in between. */
const [AGAIN, SOON] = [0.4, 0.2];
/** Metres from which they hold on to somebody. */
export const ARM = 1.05;
/** Who of a station or a hospital goes after somebody. All the others only look up. */
const HUNTERS: ReadonlySet<JobName> = new Set<JobName>([
  "officer",
  "sergeant",
  "detective",
  "special",
  "handler",
  "guard",
]);
/** So many more guards wait on every floor of a hospital until somebody calls them (feedback 268): see `play/security.ts`. */
export const HELP = 3;
export const isHunter = ({ who }: Crew): boolean => HUNTERS.has(who);
/**
 * They go after whoever plays, or go on with it. `wait`: who looked up for it this very moment only does that for so many seconds. A blow
 * keeps them for as long as it always does.
 */
export function sendAfter(duty: Duty, wait?: number) {
  duty.hunts = KEEN;
  if (wait !== undefined && duty.hold === LOOKS) duty.hold = wait;
}
export const newDuty = (crew: Crew): Duty => ({
  crew,
  clock: 0,
  here: false,
  leaves: false,
  away: false,
  hold: 0,
  stuck: 0,
  hunts: 0,
  again: 0,
  aims: 0,
  shot: 0,
  warned: false,
  swung: Number.POSITIVE_INFINITY,
  called: false,
  met: false,
  turn: Number.NaN,
  shy: 0,
});
type Worker = Person & { duty: Duty };

export class Shift {
  /** When this floor was seen last. */
  private last = Number.NaN;
  /** From so many metres away they shoot, instead of holding on to somebody (feedback 197). 0: they do not. */
  range = 0;
  /** Who ran out since somebody asked last. */
  readonly ran: Worker[] = [];
  /** `tender`: who works here is no officer, and gets away from a gun too (feedback 342). */
  constructor(
    private readonly room: Room,
    readonly tender = false,
  ) {}
  private way(from: Point, to: Point): Point[] {
    return this.room.halls?.way?.(from, to, this.clear) ?? [to];
  }
  private readonly clear = (p: Point, q: Point) => !walled(this.room.walls, p, q, true);

  /** Before the people of this floor do their step. */
  begin(now: number, hour: number, people: readonly Person[]) {
    // The clock of a room is set right now and then, so a small step back is nothing.
    const away = now - this.last;
    const fresh = !(Math.abs(away) < 3);
    this.last = now;
    if (!fresh) return;
    // Nobody saw them for a while: they are where they should be by now.
    for (const p of people) {
      const { duty } = p;
      if (!duty) continue;
      // But whoever was shot still lies there (feedback 206).
      if (p.hurt) {
        p.down -= Math.max(0, away);
        if (p.down > 0) continue;
        p.hurt = false;
      }
      const here = isDue(duty.crew.when, hour);
      const calm = { hold: 0, stuck: 0, hunts: 0, again: 0, called: false, warned: false };
      Object.assign(duty, { here, leaves: false, away: false, clock: now, ...calm });
      Object.assign(p, { path: [], down: 0, rush: 0, v: 0 });
      if (here) this.follow(p as Worker, 1);
      else hide(p);
    }
  }

  step(p: Worker, dt: number, now: number, hour: number, hero: Point | null) {
    const { duty } = p;
    const due = duty.called || isDue(duty.crew.when, hour);
    duty.shy = Math.max(0, duty.shy - dt);
    if (!duty.here) {
      if (!due || duty.shy > 0) return hide(p);
      // Their hours begin: in by the door, or down the stairs.
      const { a, b } = duty.crew.from;
      Object.assign(duty, { here: true, leaves: false, away: true });
      Object.assign(p, { a, b, path: [], v: 0 });
    }
    if (duty.crew.stares) this.stare(p, duty.crew.stares, hero, dt);
    if (duty.hold > 0) {
      duty.hold -= dt;
      p.v = 0;
      return;
    }
    if (duty.hunts > 0) return this.hunt(p, dt, hero);
    if (!due && !duty.leaves && p.rush <= 0) {
      Object.assign(duty, { leaves: true, away: true });
      p.path = this.way(p, duty.crew.from);
    }
    if (duty.away) this.back(p, dt, now, hero);
    else this.chase(p, dt, now, hero);
  }

  /** After whoever plays, through the doors, and close enough to hold on to them. Afterwards back to work. */
  private hunt(p: Worker, dt: number, hero: Point | null) {
    const { duty } = p;
    [duty.hunts, duty.again, duty.away] = [Math.max(0, duty.hunts - dt), duty.again - dt, true];
    p.pose = "stand";
    if (!hero || duty.hunts === 0) {
      Object.assign(p, { path: [], v: 0 });
      duty.hunts = 0;
      return;
    }
    const [ha, hb] = [hero.a - p.a, hero.b - p.b];
    const far = Math.hypot(ha, hb) || 1;
    if (duty.again <= 0 || p.path.length === 0) {
      p.path = this.way(p, hero);
      duty.again = AGAIN;
    }
    // Straight there, so nothing stands in between.
    const close = p.path.length < 2 && far < this.range;
    if (far < ARM * 0.8 || duty.aims > 0 || close) {
      p.v = 0;
      facing(p, ha / far, hb / far, dt);
      return;
    }
    const ahead = () => {
      for (let [q, after] = p.path; q && after; [q, after] = p.path) {
        const off = Math.hypot(q.a - p.a, q.b - p.b);
        // Close enough, but round the post of a door the last centimetres count.
        if (off >= 0.1 || (off > 0.01 && !this.clear(p, after))) break;
        p.path.shift();
      }
      return p.path[0] ?? hero;
    };
    let next = ahead();
    // Pushed aside by another one, the corner they were going to can lie behind a wall. Then they look for a way from here, and when there
    // is none they stand there: nobody goes through it (feedback 366). Who is in a wall already may get out.
    const shut = () => !this.clear(p, next) && this.clear(p, p);
    let stands = shut();
    if (stands && duty.again < AGAIN - SOON) {
      p.path = this.way(p, hero);
      duty.again = AGAIN;
      next = ahead();
      stands = shut();
    }
    if (stands) {
      p.v = 0;
      facing(p, ha / far, hb / far, dt);
      return;
    }
    const [da, db] = [next.a - p.a, next.b - p.b];
    const long = Math.hypot(da, db) || 1;
    const move = Math.min(long, HUNTS * dt);
    p.a += (da / long) * move;
    p.b += (db / long) * move;
    p.steps += move;
    p.v = HUNTS;
    facing(p, da / long, db / long, dt);
  }

  /** Hands in the air, and a long look at who walks into this room. Once for every time they do. */
  private stare(p: Worker, name: string, hero: Point | null, dt: number) {
    const { duty } = p;
    const placeAt = this.room.halls?.placeAt;
    const comes = hero !== null && placeAt?.(hero) === name;
    if (!comes) {
      duty.met = false;
      return;
    }
    if (!duty.met && !duty.away && duty.hold <= 0 && placeAt?.(p) === name) {
      duty.met = true;
      duty.hold = STARES;
      p.pose = "hands";
    }
    if (duty.hold <= 0 || p.pose !== "hands") return;
    const [da, db] = [hero.a - p.a, hero.b - p.b];
    const far = Math.hypot(da, db) || 1;
    facing(p, da / far, db / far, dt);
  }

  /** On their round, as close to the time as they can. */
  private chase(p: Worker, dt: number, now: number, hero: Point | null) {
    const { duty } = p;
    const behind = now - duty.clock;
    if (Math.abs(behind) > LOST) duty.clock = now;
    const was = duty.crew.round.at(duty.clock);
    if (was.v > 0 && this.blocked(p, was, dt, hero)) return;
    const faster = behind > dt * 1.5 ? (was.v > 0 ? HURRY : SKIP) : 1;
    // Never past the time: who is early waits.
    if (behind > 0) duty.clock += Math.min(behind, dt * faster);
    this.follow(p, dt);
  }
  /** Puts them where their own clock says. */
  private follow(p: Worker, dt: number) {
    const { duty } = p;
    const { round } = duty.crew;
    const at = round.at(duty.clock);
    const turn = round.turn(duty.clock);
    if (turn !== duty.turn) {
      duty.turn = turn;
      p.look = duty.crew.look(turn);
    }
    const item = round.holds(duty.clock);
    if (item && p.look.item !== item) p.look = { ...p.look, item };
    if (at.pose === "gone") return hide(p, at);
    Object.assign(p, { a: at.a, b: at.b, v: at.v, steps: at.steps, pose: at.pose });
    facing(p, at.da, at.db, dt);
  }

  /** Back to their round, or home. */
  private back(p: Worker, dt: number, now: number, hero: Point | null) {
    const { duty } = p;
    p.pose = "stand";
    if (p.path.length === 0) {
      if (duty.leaves) {
        Object.assign(duty, { here: false, leaves: false, away: false });
        if (p.rush > 0) this.ran.push(p);
        return hide(p);
      }
      if (p.rush > 0) {
        [p.v, p.pose] = [0, "cower"];
        return;
      }
      // To where they should be by the time they get there.
      let clock = now;
      for (let k = 0; k < 3; k++) {
        const at = duty.crew.round.at(clock);
        clock = now + Math.hypot(at.a - p.a, at.b - p.b) / PACE;
      }
      duty.clock = clock;
      const to = duty.crew.round.at(clock);
      if (Math.hypot(to.a - p.a, to.b - p.b) < 0.15) {
        duty.away = false;
        return;
      }
      p.path = this.way(p, to);
      return;
    }
    const next = p.path[0] as Point;
    const [da, db] = [next.a - p.a, next.b - p.b];
    const far = Math.hypot(da, db);
    if (far < 0.05) {
      p.path.shift();
      if (p.path.length === 0 && !duty.leaves && p.rush <= 0) duty.away = false;
      return;
    }
    const heading = { da: da / far, db: db / far };
    if (p.rush <= 0 && this.blocked(p, heading, dt, hero)) return;
    p.v = p.rush > 0 ? RUNS : PACE * HURRY;
    const move = Math.min(far, p.v * dt);
    p.a += heading.da * move;
    p.b += heading.db * move;
    p.steps += move;
    facing(p, heading.da, heading.db, dt);
  }

  /** Somebody is in the way. They stand still for a moment, and then they squeeze past. */
  private blocked(p: Worker, way: Pick<Moment, "da" | "db">, dt: number, hero: Point | null) {
    const { duty } = p;
    if (!hero) return false;
    const [ea, eb] = [hero.a - p.a, hero.b - p.b];
    const near = Math.hypot(ea, eb);
    const ahead = near < 0.75 && ea * way.da + eb * way.db > 0.4 * near;
    duty.stuck = ahead ? duty.stuck + dt : Math.max(0, duty.stuck - dt * 2);
    if (!ahead || duty.stuck % (2 * PATIENCE) > PATIENCE) return false;
    p.v = 0;
    facing(p, ea / (near || 1), eb / (near || 1), dt);
    return true;
  }

  // --- When somebody gets violent ---

  /** They lay there long enough. Somebody else comes in for them, by the way they all come in. */
  replace(p: Worker) {
    Object.assign(p, { hurt: false, down: 0, va: 0, vb: 0, rush: 0 });
    Object.assign(p.duty, { here: false, leaves: false, away: false, hold: 0, stuck: 0, hunts: 0 });
    hide(p);
  }
  /** They were floored, and can get up again. */
  up(p: Worker) {
    const { duty } = p;
    Object.assign(p, { va: 0, vb: 0, path: [], pose: "stand" });
    duty.away = true;
    if (duty.crew.works) duty.hold = OFFENDED / 2;
    else this.flee(p, p);
  }
  /** A blow that leaves them standing. */
  hit(p: Worker) {
    p.pose = "stand";
    p.path = [];
    p.duty.away = true;
    if (p.duty.crew.works) p.duty.hold = OFFENDED;
    else this.flee(p, p);
  }
  /**
   * Something bangs, burns or hits somebody. In a hospital who works there gets away from it, and so does everybody who only came to visit:
   * out of the door when nothing is in the way. In a station who is no officer takes cover from a bang. All others only look up.
   */
  startle(p: Worker, at: Point, what: Scare["what"]) {
    const { duty } = p;
    const { who, works } = duty.crew;
    const fire = what === "fire";
    // Who is nowhere now, between two visits or behind a door, hears nothing. They would run in from there.
    if (!duty.here || p.pose === "gone") return;
    const covers = works && !this.tender && !isHunter(duty.crew) && LOUD.has(what);
    if (p.rush > AT_ONCE && !covers) {
      // They do not think again yet, but it is not quiet either.
      if (LOUD.has(what)) p.rush = COVER;
      return;
    }
    if (!works) return this.runsOut(p, at, fire);
    // Asleep, in bed or on the table: they do not even look.
    if (duty.leaves || LIES.has(p.pose)) return;
    if (covers) return this.takesCover(p, at);
    // Who goes after somebody has no time to look.
    if (duty.hold > 0 || duty.stuck < 0 || duty.hunts > 0) return;
    const far = Math.hypot(at.a - p.a, at.b - p.b) || 1;
    if (this.tender && !isHunter(duty.crew) && !STAYS.has(who)) {
      if (fire) return this.runsOut(p, at, fire);
      this.flee(p, at);
      p.rush = COVER;
      return;
    }
    if (duty.crew.who === "prisoner") p.pose = "hands";
    duty.hold = LOOKS;
    [p.da, p.db] = [(at.a - p.a) / far, (at.b - p.b) / far];
  }
  /** To the door they came in by, unless what scares them is closer to it than they are. */
  private runsOut(p: Worker, at: Point, fire: boolean) {
    const { duty } = p;
    const { from } = duty.crew;
    const off = (q: Point) => Math.hypot(q.a - from.a, q.b - from.b);
    if (fire ? off(at) < 2 : off(at) < off(p) + 0.5) {
      if (duty.leaves) return;
      this.flee(p, at);
      if (!fire) p.rush = COVER;
      return;
    }
    if (!duty.leaves) p.path = this.way(p, from);
    [p.pose, p.rush] = ["stand", COVER];
    Object.assign(duty, { leaves: true, away: true, hold: 0, shy: SHY });
  }
  /**
   * Small behind their desk, or wherever nobody sees them from there. Who stands in the open runs out of sight first. Somebody in a cell has
   * nowhere to go. They stay there until it was quiet for a while, and then go back to work (decision 598).
   */
  private takesCover(p: Worker, at: Point) {
    const { duty } = p;
    const long = COVER + p.look.dice * 4;
    const isOpen = !SITS.has(p.pose) && p.pose !== "cower" && duty.crew.who !== "prisoner";
    // Who just began to run does not think again yet.
    const back = isOpen && p.rush <= AT_ONCE && this.sees(at, p) ? this.shelter(p, at) : null;
    const path = back ? this.way(p, back) : [];
    // When there is no way, what they get goes straight through a wall. Then they duck where they are.
    if (path.length > 0 && path.every((q, k) => this.clear(path[k - 1] ?? p, q))) {
      Object.assign(duty, { away: true, hold: 0 });
      Object.assign(p, { path, rush: long });
      return;
    }
    // On their way there, or there already.
    if (p.rush > 0) {
      p.rush = long;
      return;
    }
    Object.assign(duty, { away: true, hold: long });
    Object.assign(p, { pose: "cower", path: [], v: 0 });
  }
  /** The closest spot that is out of sight from there, and closer to them than to what scares them. Not the same one for everybody. */
  private shelter(p: Worker, at: Point): Point | null {
    let [best, least] = [null as Point | null, Number.POSITIVE_INFINITY];
    this.room.spots.forEach((s, k) => {
      const own = Math.hypot(s.a - p.a, s.b - p.b);
      if (own > Math.hypot(s.a - at.a, s.b - at.b)) return;
      const far = own * (1 + ((p.look.dice * 7 + k * 0.618) % 1) * 0.6);
      if (far < least && !this.sees(at, s)) [best, least] = [s, far];
    });
    return best;
  }
  private sees(p: Point, q: Point): boolean {
    return !walled(this.room.walls, p, q, false);
  }
  private flee(p: Worker, at: Point) {
    const { spots } = this.room;
    p.rush = 6;
    p.duty.away = true;
    let [best, most] = [null as Point | null, -1];
    // Not all of them to the same corner.
    for (let k = Math.floor(p.look.dice * 5); k < spots.length; k += 5) {
      const s = spots[k] as Point;
      const far = Math.hypot(s.a - at.a, s.b - at.b);
      if (far > most) [best, most] = [s, far];
    }
    p.path = best ? this.way(p, best) : [];
  }
}

function hide(p: Person, at?: Point) {
  Object.assign(p, { v: 0, pose: "gone" satisfies Pose, path: [] });
  if (at || p.a !== NOWHERE) [p.a, p.b] = [NOWHERE, NOWHERE];
}
/** Turns them, not all at once. */
function facing(p: Person, da: number, db: number, dt: number) {
  const k = 1 - Math.exp(-dt * 9);
  let [a, b] = [p.da + (da - p.da) * k, p.db + (db - p.db) * k];
  if (Math.hypot(a, b) < 0.1) [a, b] = [-p.db, p.da];
  const l = Math.hypot(a, b) || 1;
  [p.da, p.db] = [a / l, b / l];
}
