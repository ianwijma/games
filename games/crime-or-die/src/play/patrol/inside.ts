/**
 * The officers of a patrol in a shop or a station: in after somebody, looking for who is not in sight, and out on the street again. How a place
 * is for them, such as where its doors are, is in `floor.ts` and `stationfloor.ts`. No screen.
 */
import type { Walker } from "../../traffic/walker";
import { between, towards } from "../afoot";
import { shooterFor } from "../army";
import { ARM, WAR } from "../law";
import { OUTSIDE, type Officer } from "../officer";
import { JOG, SPRINT, TIRED } from "./numbers";
import { TICK } from "../patroltick";
import type { Premises, Spot } from "../premises";
import type { Patrol } from "../patrol";

/** In a shop: seconds at every spot they look at. */
const PEEKS = 0.9;
/** How much slower they run in there, and seconds before they think about their way again. */
const [INDOORS, THINKS] = [0.8, 0.5];
/** Metres they go over stairs before they feel again what is under them, and from where on somebody is across the rails. */
const [STAIR, ACROSS] = [0.3, 4];

  export function enters(unit: Patrol, o: Officer, w: Walker, floor: Premises, to: Spot) {
    // Straight through the door, and then they look for a way.
    const fresh = { looked: 0, leaves: false, to: null, waits: 0 };
    Object.assign(o, { floor, path: [to], end: to, thought: unit.police.now, ...fresh });
    w.indoors = floor;
  }
  /** Out on the street again. */
  export function steps(unit: Patrol, o: Officer, w: Walker, { x, y }: Spot) {
    [w.x, w.y, w.low, w.indoors] = [x, y, 0, null];
    Object.assign(o, { to: null, ...OUTSIDE });
  }
  /** After somebody they see in there. Or they look for them, and go out again when they find nobody. */
  export function indoors(unit: Patrol, o: Officer, w: Walker, floor: Premises) {
    const { file, police } = unit;
    const who = file && file.heat > 0 ? file.who : null;
    const here = who !== null && who.shop === floor.id && !who.gone && !who.helpless;
    // Half of the stations have two sides, each with its own stairs. Whoever is on the wrong one goes up again.
    const crosses = here && o.wrong && between(w, who.hero) > ACROSS;
    if (here && file?.seen && !crosses) {
      Object.assign(o, { looked: 0, leaves: false, to: null, waits: 0, wrong: false });
      const { hero } = who;
      // Between four walls nobody stays far away.
      const { keeps } = shooterFor(w.kind.name);
      const near = file.heat >= WAR ? Math.min(6, keeps) : ARM * 0.68;
      if (between(w, hero) < near && floor.clear(w, hero)) {
        [w.v, w.dx, w.dy] = [0, ...towards(w, hero)];
        unit.breathes(o);
      } else {
        const goes = through(unit, o, w, floor, hero, (o.tired ? TIRED : SPRINT) * INDOORS);
        o.wrong = !goes && between(w, hero) > ACROSS;
        o.puff -= TICK;
        if (o.puff <= 0) o.tired = true;
      }
      return;
    }
    unit.breathes(o);
    const looks = who !== null && file?.inside === floor && !o.leaves && !crosses;
    if (looks && file) {
      if (o.waits > 0) {
        // Round and round, so nobody stands behind them for long.
        o.waits -= TICK;
        const dir = Math.atan2(w.dy, w.dx) + TICK * 4.5;
        [w.v, w.dx, w.dy] = [0, Math.cos(dir), Math.sin(dir)];
        if (o.waits <= 0) [o.looked, o.to] = [o.looked + 1, null];
        // This one saw enough, and tells the others.
        if (o.looked >= floor.corners) file.inside = null;
        return;
      }
      // First where they saw them last.
      const { x, y, h } = file.last;
      const known = o.looked === 0 && floor.holds(file.last);
      o.to ??= known ? { x, y, h } : floor.corner(police.dice());
      if (!through(unit, o, w, floor, o.to, SPRINT * INDOORS)) o.waits = PEEKS;
      return;
    }
    o.leaves = true;
    const door = floor.door(w);
    const out = between(w, door.in) < 0.7 || !floor.holds(w);
    if (!out && through(unit, o, w, floor, door.in, who ? SPRINT * INDOORS : JOG)) return;
    unit.steps(o, w, door.out);
  }
  /** One step on the way to a spot in there. False when they are there, or get no closer. */
  function through(unit: Patrol, o: Officer, w: Walker, floor: Premises, to: Spot, fast: number): boolean {
    const { now } = unit.police;
    // In a station somebody can go to another floor right below where they were.
    const moved =
      !o.end || between(o.end, to) > 0.7 || Math.abs((o.end.h ?? 0) - (to.h ?? 0)) > 0.7;
    if (moved && now - o.thought > THINKS) {
      const end = { x: to.x, y: to.y, h: to.h ?? 0 };
      Object.assign(o, { path: floor.way(w, to), end, thought: now });
    }
    let left = fast * TICK;
    const [x, y] = [w.x, w.y];
    for (let next = o.path[0]; next && left > 0; next = o.path[0]) {
      const far = between(w, next);
      // Over stairs a bit at a time, or they would step right over the first one.
      const most = floor.lands ? Math.min(left, STAIR) : left;
      const part = far > most ? most / far : 1;
      if (far > 0.01) [w.dx, w.dy] = towards(w, next);
      [w.x, w.y] = [w.x + (next.x - w.x) * part, w.y + (next.y - w.y) * part];
      if (floor.lands) w.low = floor.lands(w);
      left -= Math.min(far, most);
      if (part === 1) o.path.shift();
    }
    const went = Math.hypot(w.x - x, w.y - y);
    w.v = went / TICK;
    w.steps += went;
    return went > 0.001 || moved;
  }
