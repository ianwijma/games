/**
 * The officers of a patrol on their feet in the street, or soldiers: what each of them does first, whom they run after and for how long, where
 * they look around, and how they get past what stands in between. Every look, so ten times a second. In a shop: `inside.ts`. No screen.
 */
import { inBox, speedOf } from "../../drive/car";
import type { Walker } from "../../traffic/walker";
import { between, towards } from "../afoot";
import { COMES, shooterFor } from "../army";
import { carOf } from "../guest";
import { free } from "../keptout";
import { ARM, WAR } from "../law";
import type { Loose } from "../loose";
import { pushOut } from "../nearby";
import { PUFF, REST, type Officer } from "../officer";
import { FROM, JOG, ROUNDS, SEARCHES, SPRINT, STEPS, TIRED } from "./numbers";
import { TICK } from "../patroltick";
import type { File } from "../policefile";
import type { Spot } from "../premises";
import { BODY } from "../shove";
import type { Patrol, Place } from "../patrol";

/** Metres from their post where they still wait for who comes, instead of running after them. */
const POSTED = 14;
/** Metres an officer runs after somebody before they go back for the car. */
const LEASH = 34;
/** Metres per second of an officer who looks around. */
const STROLL = 1.9;
/** Seconds in which two officers on foot have to be where something happened. */
const ON_FOOT = 16;

  export function walks(unit: Patrol, out: readonly Officer[]) {
    const { file, police, car } = unit;
    const who = file && file.heat > 0 ? file.who : null;
    const hero = who?.hero;
    for (const o of out) {
      const { w } = o;
      if (!w) continue;
      if (w.state !== "work") {
        // Back on their feet, and on with the work. Who walks a beat can be halfway across a road.
        const up = ["back", "walk", "stand", "wait", "cross"].includes(w.state) && !w.dazed;
        if (!up) continue;
        police.town.flow.people.serves(w);
      }
      if (police.army.tends(unit, o, w)) continue;
      if (who && unit.shoots(o, w)) continue;
      if (o.floor) {
        unit.indoors(o, w, o.floor);
        continue;
      }
      if (unit.post) {
        const comes = hero && !carOf(hero) && !who?.away && file?.seen && between(w, hero) < POSTED;
        if (!comes) {
          guards(unit, o, w, unit.post);
          continue;
        }
      }
      if (file && who && hunts(unit, o, w, file)) continue;
      if (unit.place && unit.looksAround) {
        wanders(unit, o, w, unit.place);
        continue;
      }
      if (unit.foot && unit.place && !unit.arrived) {
        nears(unit, o, w, unit.place);
        continue;
      }
      if (!car) {
        // On foot they go on with their round.
        if (unit.foot) {
          unit.done();
          return;
        }
        // Too far to run after them.
        unit.file = null;
        w.v = 0;
        continue;
      }
      unit.returns(o, w, car);
    }
  }

  /** Without a car, to where something happened. When that takes too long something is in between, and they go on. */
  function nears(unit: Patrol, o: Officer, w: Walker, place: Place) {
    const { police } = unit;
    if (between(w, place) < 7) unit.arrived = police.now;
    else if (police.now - unit.since > ON_FOOT) unit.done();
    else unit.goes(o, w, place, JOG);
  }
  /**
   * After somebody on the street. Out of sight they only know where they saw them last (feedback 260): they go there, into the
   * shop they saw them go into, and look around for a while. False when they go back to their car instead.
   */
  function hunts(unit: Patrol, o: Officer, w: Walker, file: File): boolean {
    const { police } = unit;
    const { hero, away } = file.who;
    const reach = unit.army ? COMES : unit.car ? LEASH : LEASH * 2;
    const { inside } = file;
    if (inside) {
      const door = inside.door(file.last);
      if (between(w, door.out) > reach) return false;
      if (!police.hasRoom(file)) {
        // The others wait on the pavement, beside each other, for who comes out again.
        const [ux, uy] = towards(door.in, door.out);
        const [out, side] = [1.6, (o.look.dice - 0.5) * 5];
        const at = {
          x: door.out.x + ux * out - uy * side,
          y: door.out.y + uy * out + ux * side,
        };
        if (between(w, at) > 0.6) unit.sprints(o, w, at);
        else [w.v, w.dx, w.dy] = [0, ...towards(w, door.in)];
      } else if (between(w, door.out) < 0.8) unit.enters(o, w, inside, door.in);
      else unit.sprints(o, w, door.out);
      return true;
    }
    if (file.seen && !away) {
      o.there = false;
      const theirs = carOf(hero);
      if ((theirs && speedOf(theirs) >= 3) || between(w, hero) > reach) return false;
      runs(unit, o, w, file);
      return true;
    }
    if (file.hidden > SEARCHES || between(w, file.last) > reach) return false;
    o.there ||= between(w, file.last) < FROM;
    if (o.there) wanders(unit, o, w, file.last, ROUNDS, JOG);
    else unit.sprints(o, w, police.follow(file, w, o) ?? file.last);
    return true;
  }
  /** As fast as they can, for as long as they have breath. */
  export function sprints(unit: Patrol, o: Officer, w: Walker, to: Spot) {
    unit.goes(o, w, to, o.tired ? TIRED : SPRINT);
    o.puff -= TICK;
    if (o.puff <= 0) o.tired = true;
    if (o.tired) unit.breathes(o);
  }

  /** To their own spot, and there they look at the road. */
  function guards(unit: Patrol, o: Officer, w: Walker, post: Spot & { dir: number }) {
    unit.breathes(o);
    if (between(w, post) > 0.5) unit.goes(o, w, post, JOG);
    else [w.v, w.dx, w.dy] = [0, Math.cos(post.dir), Math.sin(post.dir)];
  }
  /** Walks from one spot on the pavement to the next, up to so many metres away, and stands there for a moment. */
  function wanders(unit: Patrol, o: Officer, w: Walker, place: Place, round = STEPS, fast = STROLL) {
    const { police } = unit;
    if (!o.to || between(w, o.to) < 0.6) {
      if (o.waits > 0) {
        o.waits -= TICK;
        w.v = 0;
        // They look about while they stand there.
        const dir = Math.atan2(w.dy, w.dx) + Math.sin(police.now * 1.3 + o.look.dice * 6) * 0.12;
        [w.dx, w.dy] = [Math.cos(dir), Math.sin(dir)];
        return;
      }
      const [way, far] = [police.dice() * Math.PI * 2, 3 + police.dice() * round];
      const [x, y] = [place.x + Math.cos(way) * far, place.y + Math.sin(way) * far];
      o.to = police.town.ground.pavement(x, y);
      // Who runs does not stand there for long.
      o.waits = (1 + police.dice() * 2.5) * (STROLL / fast);
    }
    unit.goes(o, w, o.to, fast);
    // Something is in the way, so they look somewhere else.
    if (w.v < fast * 0.3) o.to = null;
  }

  /** After somebody that one of them sees, straight at them or along the way they went. */
  function runs(unit: Patrol, o: Officer, w: Walker, file: File) {
    const { police } = unit;
    const { hero: goal } = file.who;
    // Beside a car they stand at the door.
    const theirs = carOf(goal);
    const far = between(w, goal);
    // Who shoots does not have to be any closer, but has to see them.
    const { keeps } = shooterFor(w.kind.name);
    const aims = file.heat >= WAR && far < keeps && police.clear(w, goal);
    // Beside a bin nobody gets any closer than its side.
    const near = file.who.binned ? ARM + 0.4 : ARM * 0.68;
    const close = theirs ? inBox(theirs, w.x, w.y, 0.75) : far < near;
    if (close || aims) {
      w.v = 0;
      if (far > 0.1) [w.dx, w.dy] = towards(w, goal);
      unit.breathes(o);
      return;
    }
    let to: Spot = goal;
    if (far > 6 && !police.clear(w, goal)) to = police.follow(file, w, o) ?? goal;
    else o.crumb = -1;
    // A sprint, until they are out of breath.
    const fast = o.tired ? TIRED : far < 16 || !police.clear(w, goal) ? SPRINT : JOG + 1.6;
    unit.goes(o, w, to, fast);
    if (fast >= SPRINT) {
      o.puff -= TICK;
      if (o.puff <= 0) o.tired = true;
    } else unit.breathes(o);
  }
  export function breathes(unit: Patrol, o: Officer) {
    o.puff = Math.min(PUFF, o.puff + REST * TICK);
    if (o.puff > PUFF * 0.6) o.tired = false;
  }

  /** Back to their own side of the car, and in. */
  export function returns(unit: Patrol, o: Officer, w: Walker, car: Loose) {
    if (o.floor) {
      unit.indoors(o, w, o.floor);
      return;
    }
    const side = unit.officers.indexOf(o) % 2 === 0 ? -1 : 1;
    const off = side * (car.wide / 2 + 0.5);
    const door = {
      x: car.x + Math.cos(car.dir) * 0.3 - Math.sin(car.dir) * off,
      y: car.y + Math.sin(car.dir) * 0.3 + Math.cos(car.dir) * off,
    };
    unit.breathes(o);
    if (between(w, door) < 0.9 || inBox(car, w.x, w.y, 0.55)) unit.getIn(o);
    else unit.goes(o, w, door, unit.file ? SPRINT : JOG);
  }

  /** One step to a spot: round walls and cars, and over a fence. */
  export function goes(unit: Patrol, o: Officer, w: Walker, goal: Spot, fast: number) {
    const { town, now } = unit.police;
    // Soldiers get out behind their own carrier, so they have to find a way round it.
    const round = unit.army && between(w, goal) > 1.5;
    const to = (round && town.wayRound(w, goal, town.around(w.x, w.y))) || goal;
    if (o.climbs > 0) {
      o.climbs -= TICK;
      w.v = 0;
      if (o.climbs <= 0) o.over = now + 0.9;
      return;
    }
    const far = between(w, to);
    if (far < 0.05) {
      w.v = 0;
      return;
    }
    const step = Math.min(far, fast * TICK);
    const [ux, uy] = [(to.x - w.x) / far, (to.y - w.y) / far];
    const near = town.around(w.x, w.y);
    const [x, y] = free(town.stands.vehicleAt.bind(town.stands), near, town.loose, w.low, [
      w.x + ux * step,
      w.y + uy * step,
    ]);
    if (now > o.over && near && Math.abs(w.low) < 1) {
      const fence = near.panels.find((p) => inBox(p, x, y, BODY));
      if (fence) {
        if (fence.kind.climb > 0) {
          o.climbs = fence.kind.climb * 1.2;
          w.v = 0;
          return;
        }
        [w.x, w.y] = pushOut(fence, w.x + uy * step, w.y - ux * step, BODY);
        return;
      }
    }
    const went = Math.hypot(x - w.x, y - w.y);
    [w.dx, w.dy] = [ux, uy];
    [w.x, w.y, w.v] = [x, y, went / TICK];
    w.steps += went;
  }
