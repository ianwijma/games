/**
 * The army, that comes at heat 6 instead of the police and the FBI (feedback 228 to 235): who it sends and when, who of a squad takes a
 * rocket launcher, whom its medic helps, and how its tank drives. It comes in the cars of the police, so each of them is a `Patrol`: what a
 * squad does like any officer is in `play/patrol/`. The gun of its tank is in `rules-turret.ts`, its numbers are in `rules-numbers.ts`, and
 * what others ask about a soldier or a tank is in `play/army.ts`. See docs/crime-or-die/army.md. No screen.
 */
import { HANDS_OFF, type Steering, speedOf } from "../../drive/car";
import { CREW, lookOf } from "../../people/folk";
import { between, isAble, towards } from "../../play/afoot";
import { isSoldier, isTank, TANK } from "../../play/army";
import type { Branch } from "../../play/branch";
import { steer, stopsIn } from "../../play/chase";
import { carOf } from "../../play/guest";
import type { Headquarters, Soldiers } from "../../play/headquarters";
import { ARMY, type Force, forHeat, NEXT } from "../../play/law";
import type { Loose } from "../../play/loose";
import type { Officer } from "../../play/officer";
import type { Patrol } from "../../play/patrol";
import { TICK } from "../../play/patroltick";
import type { PoliceCar } from "../../play/policecar";
import type { File } from "../../play/policefile";
import type { Spot } from "../../play/premises";
import type { Walker } from "../../traffic/walker";
import {
  CALLED,
  CARRIER,
  FIRST_TANK,
  MENDS,
  NEXT_SQUAD,
  NEXT_TANK,
  ROLLS,
  SQUAD,
  STANDS_OFF,
  TANKS,
  WAR_ZONE,
} from "./rules-numbers";
import { Turret } from "./rules-turret";
import type { Gun } from "./types";

/** The tank. It has a clock of its own, one at a time and not without end: see `rollsOut`. */
export const tank = {
  name: TANK,
  side: "army",
  // A bullet is of no use against a tank.
  armour: 0.03,
  // Five rockets, or three shells of another tank.
  blast: 0.16,
  crew: ["soldier", "soldier"],
} as const satisfies PoliceCar;
/** The armoured carrier, with its squad (feedback 232). From heat 6 on nothing else is sent: see `mobilises`. */
export const carrier = {
  name: CARRIER,
  side: "army",
  armour: 0.25,
  crew: SQUAD,
  many: (heat) => (heat >= ARMY ? Number.POSITIVE_INFINITY : 0),
} as const satisfies PoliceCar;
const OURS: ReadonlySet<string | undefined> = new Set([TANK, CARRIER]);
/** Something that the army drives, by its name. The same as `ofArmy` of the list of all police cars, which a feature may not ask. */
export const isOurs = (name: string | undefined): boolean => OURS.has(name);

/**
 * All of the army, as one kind of police. It has no turn of its own in a look: the police and every patrol call it by name, each at the
 * moment where that counts. `play/branches.ts` says which calls there are. It keeps nothing: how a war goes is in the `File` of who it is after,
 * and what a soldier is busy with, and the gun of a tank, are with their `Patrol`. What is called by name is in `Soldiers`.
 */
export class Army implements Branch, Soldiers {
  /** Only a type, and there is no such field: TypeScript refuses a class that has none of the names in `Branch`. */
  declare readonly tick?: never;
  constructor(private readonly police: Headquarters) {}

  // --- For the police ---

  /** Somebody gets heat 6. Whatever was on its way for them before does not count any more. `wait`: seconds until the first carrier. */
  begins(file: File, wait: number) {
    const { now } = this.police;
    Object.assign(file, { next: now + wait, tanks: 0, tank: now + FIRST_TANK });
  }
  /** The army takes over (feedback 228): the police and the FBI leave, and carriers with soldiers come. */
  mobilises(file: File, force: Force) {
    const { police } = this;
    const { now, units } = police;
    for (const u of units) if (u.file === file && !u.army && !u.post) u.done();
    const own = units.filter((u) => u.file === file && !u.post);
    this.rollsOut(file, own);
    const squads = own.filter((u) => !u.tank).length;
    if (squads >= forHeat(force.cars, file.heat) || now < file.next) return;
    file.next = now + NEXT_SQUAD;
    police.dispatch(file.last, police.nextFor(file))?.chase(file);
  }
  /** One tank at a time, and only so many of them (feedback 230). `own`: everybody who is after this one now. */
  private rollsOut(file: File, own: readonly Patrol[]) {
    const { now, strength } = this.police;
    if (own.some((u) => u.tank && (u.body ?? u.car))) {
      file.tank = now + NEXT_TANK;
      return;
    }
    if (strength === "off" || file.tanks >= TANKS[strength] || now < file.tank) return;
    // When there is no way for it now, it tries again in a moment.
    file.tank = now + NEXT;
    const unit = this.police.dispatch(file.last, TANK);
    if (!unit) return;
    file.tanks++;
    unit.chase(file);
  }

  // --- For the town ---

  /** The ambulance stays away from a war. */
  lends() {
    const { town } = this.police;
    town.flow.rescue.avoids = (w) => town.police.army.inWar(w);
  }
  /** Whether somebody lies where the army fights: no ambulance goes there (feedback 234). */
  inWar(at: Spot): boolean {
    for (const f of this.police.files.values()) {
      if (f.heat >= ARMY && between(f.who.hero, at) < WAR_ZONE) return true;
    }
    return false;
  }

  // --- For a patrol ---

  /** What turns the turret of a tank. Every patrol has one from the moment it is made, whatever it comes in. */
  gun(): Gun {
    return new Turret(this.police);
  }
  /**
   * Whom they are after sits in a tank: one of the rifles of every squad takes a rocket launcher (feedback 235), and keeps it,
   * also when they get out again.
   */
  arms(unit: Patrol) {
    const { police } = this;
    const { file, officers } = unit;
    if (!unit.army || unit.tank || !file || !isTank(carOf(file.who.hero))) return;
    const kindOf = (o: Officer) => o.look.kind.name;
    if (officers.some((o) => kindOf(o) === "rocketeer")) return;
    const o = officers.find((p) => kindOf(p) === "soldier" && (!p.w || (isAble(p.w) && !p.floor)));
    if (!o) return;
    const { w } = o;
    const look = lookOf(CREW.rocketeer, Math.floor(police.dice() * 1e6));
    if (w) {
      // Every page knows somebody by how they look, so this is somebody new on the same spot.
      const { people } = police.town.flow;
      const next = people.join(w.x, w.y, look, undefined, 900);
      if (!next) return;
      const { low, dx, dy, steps, bruises, state } = w;
      Object.assign(next, { low, dx, dy, steps, bruises, state, duty: true });
      people.leave(w);
      o.w = next;
    }
    Object.assign(o, { look, aims: 0, warned: false });
    unit.seats();
  }
  /**
   * A medic helps up whoever of them lies there, and then that one fights on (feedback 234). True while they are busy with it: they do not
   * shoot then.
   */
  tends(unit: Patrol, o: Officer, w: Walker): boolean {
    if (w.kind.name !== "warmedic" || o.floor) return false;
    const { people, rescue } = this.police.town.flow;
    const before = o.task;
    o.task = this.casualty(w, before);
    if (o.task !== before) o.mends = MENDS;
    const { task } = o;
    // Of who lies under a car nobody gets any closer than its side.
    const stuck = o.task === before && w.v < 0.5;
    const there = task !== null && between(w, task) < (stuck ? 3.2 : 1.1);
    if (!there) {
      rescue.kneeling.delete(w);
      if (task) unit.sprints(o, w, task);
      return task !== null;
    }
    rescue.kneeling.add(w);
    unit.breathes(o);
    [w.v, w.dx, w.dy] = [0, ...towards(w, task)];
    o.mends -= TICK;
    if (o.mends > 0) return true;
    rescue.kneeling.delete(w);
    o.task = null;
    people.revive(task);
    // From here on they belong to this squad, whatever became of their own.
    Object.assign(task, { duty: true, bruises: 0 });
    unit.enlist(task.look, task);
    return true;
  }
  /**
   * Whom a medic helps now: whoever of them lies closest by, and nobody else is busy with. `task`: whom they were busy with already.
   */
  private casualty(medic: Walker, task: Walker | null): Walker | null {
    const { walkers } = this.police.town.flow.people;
    const lies = (w: Walker) => w.hurt && w.state === "lie" && !w.indoors;
    const needs = (w: Walker) => lies(w) && isSoldier(w.kind.name);
    if (task && needs(task) && walkers.includes(task)) return task;
    const taken = new Set(this.police.units.flatMap((u) => u.officers.map((o) => o.task)));
    const [next = null] = walkers
      .filter((w) => needs(w) && !taken.has(w) && between(w, medic) < CALLED)
      .sort((a, b) => between(a, medic) - between(b, medic));
    return next;
  }
  /**
   * A tank stops a bit away from whom they are after, as soon as it sees them, and goes on when they leave. Its crew stays in it,
   * and its gun follows them: see `rules-turret.ts`.
   */
  rolls(unit: Patrol, car: Loose, file: File): Steering {
    const { police } = this;
    const { who, seen, last } = file;
    const theirs = carOf(who.hero);
    const at = theirs ?? who.hero;
    const goal = seen && !who.away && police.clear(car, at) ? at : null;
    unit.turret.tick(car, goal && who, goal, last);
    if (!goal) {
      // Not on top of the spot where they saw them last: from here they can see it.
      const near = between(car, last) < STANDS_OFF / 2 && police.clear(car, last);
      return near
        ? { ...HANDS_OFF, brake: speedOf(car) > 0.7 ? 1 : 0 }
        : unit.follows(car, last, ROLLS);
    }
    unit.way = null;
    const far = between(car, goal);
    // Not into whoever is right before it: it is no riot truck.
    const quick = theirs ? speedOf(theirs) : 0;
    const want = Math.max(quick > 3 && far > STANDS_OFF / 2 ? quick : 0, stopsIn(far - STANDS_OFF));
    const taken = unit.taken(car, theirs);
    return steer(car, { x: goal.x, y: goal.y }, Math.min(ROLLS, want), unit.hands, TICK, taken);
  }
}
