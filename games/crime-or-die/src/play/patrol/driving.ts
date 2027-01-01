/**
 * At the wheel of a patrol car: where its driver steers to and how fast, when they stop and everybody gets out, and which way they take. The
 * police and the army share this, each with a distance of their own. What the hands do is in `chase.ts`. No screen.
 */
import { HANDS_OFF, inBox, speedOf, type Steering } from "../../drive/car";
import { strollFrom, wayTo } from "../../traffic/ways";
import { between } from "../afoot";
import { DROPS, isTank } from "../army";
import { along, steer, stopsIn } from "../chase";
import { takenBy } from "../drivers";
import { carOf } from "../guest";
import { forHeat } from "../law";
import type { Loose } from "../loose";
import { FAST, LOST, NEVER, ROUND } from "./numbers";
import { TICK } from "../patroltick";
import type { Spot } from "../premises";
import type { Patrol } from "../patrol";

/** How much faster than somebody they drive into them at heat 3, and metres from where they do. */
const [RAMS, RUN_UP] = [6, 15];
/** Metres per second in front of somebody who comes the other way. Head on nobody lives through it. */
const ASIDE = 5;
/** Metres to somebody in a car that stands still, or on foot, from where they get out. */
const [OUT_CAR, OUT_FOOT] = [11, 16];

  /** Whether something stands on a spot that their car wants to drive over. */
  export function taken(unit: Patrol, car: Loose, theirs: Loose | null) {
    return takenBy(unit.police.town, car, theirs);
  }

  export function drives(unit: Patrol, car: Loose): Steering {
    const { file, place, police, hands } = unit;
    const go = (goal: Spot, want: number, theirs: Loose | null = null) =>
      steer(car, goal, want, hands, TICK, unit.taken(car, theirs));
    if (file && file.heat > 0) {
      const fast = forHeat(FAST.chase, file.heat);
      const { hero, away } = file.who;
      if (isTank(car)) return police.army.rolls(unit, car, file);
      if (file.inside && police.hasRoom(file)) {
        // They saw them go into a shop. To its door, and in after them.
        const { out } = file.inside.door(file.last);
        if (between(car, out) > OUT_FOOT) return unit.follows(car, out, fast);
        if (speedOf(car) < 3) unit.leaveCar();
        return go(out, 0);
      }
      if (file.seen && !away) {
        unit.leansOut(car);
        const theirs = carOf(hero);
        const goal = theirs ?? hero;
        const far = between(car, goal);
        const quick = theirs ? speedOf(theirs) : hero.v;
        const stops = unit.army
          ? // A bit away from them, and from there on foot (feedback 232).
            far < DROPS && quick < 7 && police.clear(car, goal)
          : theirs
            ? far < OUT_CAR && quick < 1.6
            : far < OUT_FOOT;
        if (stops) {
          if (speedOf(car) < 3) unit.leaveCar();
          return go(goal, 0);
        }
        if (unit.army && theirs && far < 55 && police.clear(car, goal)) {
          // Behind them, and never into them.
          unit.way = null;
          const want = Math.max(0, Math.min(fast, quick + (far - DROPS * 0.8) * 0.8));
          return go({ x: goal.x, y: goal.y }, want, theirs);
        }
        if (far < 55 && police.clear(car, goal)) {
          unit.way = null;
          const lead = Math.min(0.8, far / 25);
          const [vx, vy] = theirs ? [theirs.vx, theirs.vy] : [hero.dx * hero.v, hero.dy * hero.v];
          const spot = { x: goal.x + vx * lead, y: goal.y + vy * lead };
          const halt = unit.army ? DROPS : OUT_FOOT;
          if (!theirs) return go(spot, Math.min(fast, stopsIn(far - halt + 5)));
          if (quick > 3) {
            // Which way they go, how far this car is ahead of them, and on which side.
            const [ux, uy] = [theirs.vx / quick, theirs.vy / quick];
            const [dx, dy] = [car.x - goal.x, car.y - goal.y];
            const ahead = dx * ux + dy * uy;
            const side = dy * ux - dx * uy >= 0 ? 1 : -1;
            const beside = (on: number, off: number) => {
              return { x: on * ux - off * side * uy, y: on * uy + off * side * ux };
            };
            if (quick > 6 && ahead > far * 0.6) {
              // They come straight at this car. Out of the way, and after them when they are past.
              const { x, y } = beside(ahead * 0.6, 5);
              return go({ x: goal.x + x, y: goal.y + y }, ASIDE, theirs);
            }
            if (far < RUN_UP && police.rams(file, unit)) {
              const front = car.long / 2;
              const [c, s] = [Math.cos(car.dir) * front, Math.sin(car.dir) * front];
              if (inBox(theirs, car.x + c, car.y + s, 0.4)) police.rammed(file);
              // Into their tail, on the side where they are already: that turns them round (row 57).
              const { x, y } = beside(-theirs.long * 0.32, theirs.wide * 0.3);
              const most = Math.min(fast + RAMS / 2, quick + RAMS);
              return go({ x: spot.x + x, y: spot.y + y }, most, theirs);
            }
            if (far < 13) {
              // Beside them, not into them.
              const { x, y } = beside(0, 2.7);
              Object.assign(spot, { x: spot.x + x, y: spot.y + y });
            }
          }
          return go(spot, Math.max(0, Math.min(fast, quick + (far - 8) * 0.8)), theirs);
        }
      }
      const trail = file.hidden < LOST ? police.follow(file, car, unit, 9) : null;
      if (trail) return go(trail, Math.min(fast, 18));
      const { circle, last } = file;
      if (circle && between(car, last) < 22) return unit.strolls(car, { ...last, r: circle.r }, 11);
      return unit.follows(car, last, fast);
    }
    if (place) {
      const far = between(car, place);
      if (unit.arrived) {
        // They were out, and saw nothing. Or nobody of them can get out here.
        if (!unit.looksAround) unit.done();
        else return unit.strolls(car, { ...place, r: ROUND }, FAST.look);
      } else if (police.now - unit.since > NEVER) unit.done();
      else if (far < 22) {
        if (speedOf(car) < 2) {
          unit.arrived = police.now;
          unit.leaveCar();
        }
        return go(place, 0);
      } else return unit.follows(car, place, far < 60 ? FAST.look + 4 : FAST.call);
    }
    if (isTank(car)) unit.turret.tick(car, null, null);
    return unit.strolls(car, null, FAST.leave);
  }
  /** Over the road to a spot, and straight at it when there is none. */
  export function follows(unit: Patrol, car: Loose, to: Spot, fast: number): Steering {
    const { police, hands } = unit;
    const moved = !(between(to, unit.wayTo_) < 25);
    if ((moved || !unit.way) && police.now - unit.wayAt > 1) {
      const line = wayTo(police.town.flow, car, to);
      unit.way = line && { line, s: 0 };
      [unit.wayTo_, unit.wayAt] = [{ x: to.x, y: to.y }, police.now];
    }
    const taken = unit.taken(car, null);
    if (!unit.way) return steer(car, to, Math.min(fast, 9), hands, TICK, taken);
    const { goal, want, done } = along(unit.way, car, fast);
    if (done) unit.way = null;
    return steer(car, goal, want, hands, TICK, taken);
  }
  /** Drives around, in a circle or just away. */
  export function strolls(unit: Patrol, car: Loose, around: (Spot & { r: number }) | null, fast: number): Steering {
    const { police, hands } = unit;
    if (!unit.way && police.now - unit.wayAt > 1) {
      const line = strollFrom(police.town.flow, car, 220, around, () => police.dice());
      unit.way = line && { line, s: 0 };
      unit.wayAt = police.now;
    }
    if (!unit.way) return { ...HANDS_OFF, brake: speedOf(car) > 0.7 ? 1 : 0 };
    const { goal, want, done } = along(unit.way, car, fast);
    if (done) unit.way = null;
    return steer(car, goal, want, hands, TICK, unit.taken(car, null));
  }
