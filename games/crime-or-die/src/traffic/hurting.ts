/**
 * What people on the street do when somebody hurts or scares them: they fall, fly, run, stare, or go after who did it. `people.ts` calls
 * this for whoever is in such a state.
 */
import { hash, unit } from "../map/num";
import { BRAWLS, dares, reactionTo, temperOf, toolOf, type Trouble } from "../people/temper";
import { TICK } from "./pace";
import { CLASH, KEEPS } from "./pavement";
import { sideOf, type Foe, type Walker } from "./walker";
import type { People } from "./people";

const GRAVITY = 9.8;
/** Hit with this many metres per second or more, somebody is hurt and stays down. Slower is a push. */
const HARD = 5;
/** The same for who flies into a wall. */
const CRASH = 7;
/**
 * How many seconds before it hits them somebody notices a car, by a throw from 0 to 1. More than half see it
 * well in time, three in ten only at the last moment, and the others freeze.
 */
function noticed(roll: number): number {
  if (roll < 0.55) return 0.7 + roll * 0.7;
  return Math.max(0, 0.85 - roll) * 0.7;
}
/** Metres before a car that stands still from which its horn chases them off. */
const HORN = 9;
/** Metres per second somebody comes after you, and metres from where they give up. */
const [CHASES, LOSES] = [3.7, 17];
/** Metres that count as right beside it, when somebody is hit and when somebody shoots: see `reactionTo`. */
const [BESIDE, IN_IT] = [5, 11];
/** Metres per second from which nobody runs after a car any more. */
const OUTRUN = 4;
/** Metres somebody who runs for their life looks ahead along the pavement. */
const AHEAD = 1.6;
/** Metres per second somebody blind runs who has no idea where to. */
const BLINDLY = 3.4;

  /** Somebody gets out of their car because of this one, and goes for them or for the car they sit in. */
  export function provoke(people: People, w: Walker, foe: Foe) {
    const rage = 12 + w.look.dice * 6;
    Object.assign(w, { foe, state: "fight", rage, rests: 0.5, v: 0, vx: 0, vy: 0 });
  }
  /** They stare, or go after who did it. False: neither, so they run or go on with their day. */
  export function reacts(people: People, w: Walker): boolean {
    const { foe } = w;
    const temper = temperOf(w.look);
    const near = foe?.fair && Math.hypot(foe.hero.x - w.x, foe.hero.y - w.y) < LOSES;
    const runs = temper === "runs" || (temper === "fights" && foe && !dares(w.look, foe.threat));
    if (!foe || !near || runs) {
      w.foe = null;
      return false;
    }
    if (temper === "stares") Object.assign(w, { state: "stand", v: 0, left: 3 + w.look.dice * 3 });
    else Object.assign(w, { state: "fight", rage: 9 + w.look.dice * 6, rests: 0.3 });
    // Somebody blind has no idea where that came from (feedback 173).
    if (temper === "fights" && toolOf(w.look) === "cane") anyWay(people, w);
    return true;
  }
  function anyWay(people: People, w: Walker) {
    const turn = people.rng.next() * Math.PI * 2;
    [w.dx, w.dy] = [Math.cos(turn), Math.sin(turn)];
  }
  /** Somebody blind: straight on as fast as they can, with the cane round and round, whoever is there. */
  function flails(people: People, w: Walker) {
    const { foe } = w;
    w.rage -= TICK;
    w.rests = Math.max(0, w.rests - TICK);
    if (!foe || w.rage <= 0) {
      w.foe = null;
      people.calm(w);
      return;
    }
    const { reach, every } = BRAWLS.cane;
    const [x, y] = [w.x, w.y];
    w.v = BLINDLY;
    [w.x, w.y] = [x + w.dx * w.v * TICK, y + w.dy * w.v * TICK];
    w.steps += w.v * TICK;
    people.keepOut?.(w);
    // Something is in the way. They only feel that, so any other way will do.
    if (Math.hypot(w.x - x, w.y - y) < w.v * TICK * 0.6) anyWay(people, w);
    if (w.rests > 0) return;
    w.rests = every * (0.85 + 0.3 * people.rng.next());
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, people.flow.now];
    const level = Math.abs(foe.hero.h - w.low) < 1;
    const far = Math.hypot(foe.hero.x - w.x, foe.hero.y - w.y);
    if (foe.fair && level && far <= reach) people.onBlow?.(w, foe);
  }
  export function faces(people: People, w: Walker, { x, y }: { x: number; y: number }): number {
    const [dx, dy] = [x - w.x, y - w.y];
    const far = Math.hypot(dx, dy) || 1;
    [w.dx, w.dy] = [dx / far, dy / far];
    return far;
  }
  /** After them, until they are close enough, and then blow after blow. */
  export function fight(people: People, w: Walker) {
    if (toolOf(w.look) === "cane") return flails(people, w);
    const { foe } = w;
    w.rage -= TICK;
    w.rests = Math.max(0, w.rests - TICK);
    const ride = foe?.sitsIn ?? null;
    const side = ride && sideOf(w, ride);
    const far = side ? faces(people, w, side) : foe ? faces(people, w, foe.hero) : Infinity;
    const level = foe !== null && Math.abs(foe.hero.h - w.low) < 1;
    if (!(foe?.fair || ride) || !level || w.rage <= 0 || far > LOSES) {
      w.foe = null;
      people.calm(w);
      return;
    }
    if (ride && Math.hypot(ride.vx, ride.vy) > OUTRUN) {
      // Nobody runs after a car. They shout at it, and that is over soon.
      [w.v, w.rage] = [0, w.rage - 2 * TICK];
      return;
    }
    // You took something better in your hands: most of them think again.
    if (!dares(w.look, foe.threat)) {
      const { x, y } = foe.hero;
      w.foe = null;
      scare(people, w, w.x - x, w.y - y, far);
      return;
    }
    const { reach, every, aims } = BRAWLS[toolOf(w.look)];
    // Nobody is slower than that, or they would never get there.
    const fast = CHASES * Math.max(0.55, w.kind.quick ?? 1);
    const goal = side && aims === undefined ? side : (ride ?? foe.hero);
    // Round the cars in between, and nobody shoots into one of those.
    const past = far > reach || aims !== undefined ? people.detour?.(w, goal, ride) : null;
    if (past) w.v = Math.min(fast, faces(people, w, past) / TICK);
    else w.v = far > reach * 0.85 ? Math.min(fast, (far - reach * 0.7) / TICK) : 0;
    w.x += w.dx * w.v * TICK;
    w.y += w.dy * w.v * TICK;
    w.steps += w.v * TICK;
    if (w.v > 0) people.keepOut?.(w);
    if (past || far > reach || w.rests > 0) return;
    w.rests = every * (0.85 + 0.3 * people.rng.next());
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, people.flow.now];
    people.onBlow?.(w, foe);
  }

  export function run(people: People, w: Walker) {
    w.left -= TICK;
    if (w.round && w.state === "flee") corners(people, w);
    const [x, y] = [w.x + w.vx * TICK, w.y + w.vy * TICK];
    w.v = Math.hypot(w.vx, w.vy);
    w.steps += w.v * TICK;
    people.head(w, x, y);
    if (w.left <= 0) people.calm(w);
  }
  /** On along the pavement, and round the corner with it. */
  function corners(people: People, w: Walker) {
    const { line } = w.ring;
    const fast = Math.hypot(w.vx, w.vy);
    w.s = (w.s + fast * TICK * w.way + line.long) % line.long;
    const to = { x: 0, y: 0 };
    line.locate((w.s + AHEAD * w.way + line.long) % line.long, to);
    const [dx, dy] = [to.x - w.x, to.y - w.y];
    const far = Math.hypot(dx, dy);
    if (far > 0.05) [w.vx, w.vy] = [(dx / far) * fast, (dy / far) * fast];
  }
  /** Who flies into others takes them along. Hard enough, and both need an ambulance. */
  function topple(people: People, w: Walker) {
    const v = Math.hypot(w.vx, w.vy);
    if (v < 4 || w.z > 1.3) return;
    for (const o of people.walkers) {
      if (o === w || o.state === "fly" || o.state === "lie" || o.state === "work") continue;
      if (Math.abs(o.x - w.x) > 0.9 || Math.abs(o.y - w.y) > 0.9) continue;
      if (Math.abs(o.low - w.low) > 1) continue;
      const soft = w.soft || v < CLASH;
      const [vx, vy] = [w.vx, w.vy];
      people.hit(o, vx, vy, soft);
      if (!soft) w.hurt = true;
      people.onClash?.(o, vx, vy);
      // One at a time: the next step they are slower.
      [w.vx, w.vy] = [vx * KEEPS, vy * KEEPS];
      return;
    }
  }
  export function fly(people: People, w: Walker) {
    // Against a wall that fast nobody gets up by themselves.
    if (people.glide(w, TICK) > CRASH && !w.soft) w.hurt = true;
    topple(people, w);
    if (w.z > 0 || w.vz > 0) {
      w.z = Math.max(0, w.z + w.vz * TICK - (GRAVITY * TICK * TICK) / 2);
      w.vz -= GRAVITY * TICK;
      return;
    }
    // Sliding over the ground until it stops.
    const v = Math.hypot(w.vx, w.vy);
    const next = Math.max(0, v - 0.7 * GRAVITY * TICK);
    w.v = next;
    [w.vx, w.vy] = v > 0 ? [(w.vx * next) / v, (w.vy * next) / v] : [0, 0];
    if (next > 0) return;
    w.state = "lie";
    w.since = people.flow.now;
    w.left = 2.6 + w.look.dice * 1.6;
  }

  /**
   * A car hit them. They fly in an arc and slide on. After a soft hit they get up a bit later, after a hard
   * one they stay down. Says whether it counts. `blow`: it was somebody, not a car. Then they fall however slow
   * it was, and this says whether they stay down.
   */
  export function hit(people: People, w: Walker, vx: number, vy: number, soft = false, blow: boolean | null = null): boolean {
    const v = Math.hypot(vx, vy);
    if (w.state === "fly" || w.state === "lie" || (blow === null && v < 3)) return false;
    people.onHurt?.(w, vx, vy);
    w.hurt = blow ?? (v >= HARD && !soft);
    if (w.crossing) people.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    // Never further than about 25 metres, or they are off the screen.
    const throwIt = Math.min(0.8, 16 / v);
    w.dazed = false;
    w.soft = soft;
    w.state = "fly";
    [w.vx, w.vy, w.vz] = [vx * throwIt, vy * throwIt, Math.min(6, 0.3 * v)];
    w.z = 0.01;
    const counts = w.paid <= 0;
    w.paid = 20;
    people.alarm(w.x, w.y, 12, 0, "blow");
    return counts;
  }

  /** A blow that does not knock them over: they stand there for a moment, and then they run. */
  export function stagger(people: People, w: Walker, dx: number, dy: number, seconds: number) {
    if (w.state === "fly" || w.state === "lie") return;
    people.onHurt?.(w, dx, dy);
    if (w.crossing) people.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    Object.assign(w, { state: "stand", left: seconds, v: 0, dazed: true });
    // A step back, and they look at who did it.
    [w.x, w.y] = [w.x + dx * 0.18, w.y + dy * 0.18];
    [w.dx, w.dy] = [-dx, -dy];
    for (const o of people.walkers) {
      if (o === w || o.dazed || o.foe || (o.state !== "walk" && o.state !== "stand")) continue;
      const [ex, ey] = [o.x - w.x, o.y - w.y];
      const far = Math.hypot(ex, ey);
      if (far < 5) minds(people, o, ex, ey, far, "blow");
    }
  }
  /** Something bad happens to somebody else, close enough to notice. What this one does then depends on who they are. */
  function minds(people: People, 
    w: Walker,
    dx: number,
    dy: number,
    d: number,
    what: Trouble,
    long = 0,
    foe: Foe | null = null,
  ) {
    const near = d < (what === "blow" ? BESIDE : IN_IT);
    const does = reactionTo(w.look, what, near, foe?.fair ? foe.threat : null);
    if (does === "runs") {
      scare(people, w, dx, dy, d, long);
      return;
    }
    // Who runs already or is on the phone goes on with that.
    if (w.state !== "walk" && w.state !== "stand" && w.state !== "wait") return;
    if (does === "fights" && foe) {
      people.provoke(w, foe);
      return;
    }
    w.state = "stand";
    w.v = 0;
    w.left = does === "freezes" ? 4 + w.look.dice * 4 : 2 + w.look.dice * 2;
    [w.dx, w.dy] = [-dx / (d || 1), -dy / (d || 1)];
  }

  /** They are on fire and run, away from where it came from. */
  export function panic(people: People, w: Walker, dx: number, dy: number) {
    if (w.state === "fly" || w.state === "lie") return;
    if (w.crossing) people.flow.junctions.leave(w, w.crossing);
    [w.crossing, w.zebra] = [null, null];
    scare(people, w, dx, dy, Math.hypot(dx, dy));
  }

  /**
   * Something bad happens here: whoever is close runs away or keeps still, and further off they look. `long`: that many seconds
   * more than usual. `foe`: who did it, for who is brave enough.
   */
  export function alarm(people: People, 
    x: number,
    y: number,
    far: number,
    long = 0,
    what: Trouble = "blast",
    foe: Foe | null = null,
  ) {
    for (const w of people.walkers) {
      if (w.duty || w.state === "fly" || w.state === "lie" || w.state === "cross") continue;
      const [dx, dy] = [w.x - x, w.y - y];
      const d = Math.hypot(dx, dy);
      // A medic goes on with their work, until it is right beside them. When it is quiet they come back for it.
      if (w.state === "work" && d > far) continue;
      // Too angry, or still finding out what happened to them.
      if (w.state === "fight" || w.foe) continue;
      if (d > far * 1.6 || w.kind.name === "statue") continue;
      if (d > far) {
        if (w.state !== "walk" || what === "blow") continue;
        w.state = "stand";
        w.left = 2 + w.look.dice * 2;
        [w.dx, w.dy] = [-dx / (d || 1), -dy / (d || 1)];
        continue;
      }
      if (w.state === "work") {
        if (what !== "blow" || d < BESIDE) scare(people, w, dx, dy, d, long);
      } else minds(people, w, dx, dy, d, what, long, foe);
    }
  }
  /** Runs away. `dx, dy`: from what scared them to where they are, `d` metres. */
  export function scare(people: People, w: Walker, dx: number, dy: number, d: number, long = 0) {
    [w.dazed, w.errand] = [false, null];
    const fast = (4.2 + w.look.dice * 0.8) * (w.kind.quick ?? 1);
    if (w.home) {
      // No pavement here: straight away from it, and back when it is over.
      people.away(w, dx / (d || 1), dy / (d || 1), 1.6 + w.look.dice * 1.2);
      return;
    }
    // Along the pavement, the way that leads away from it.
    const { s } = w.ring.line.nearest(w.x, w.y);
    const [tx, ty] = w.ring.line.way(s);
    const on = tx * dx + ty * dy >= 0 ? 1 : -1;
    [w.way, w.s, w.state] = [on, s, "flee"];
    w.left = 1.6 + w.look.dice * 1.2 + long;
    // The longer it lasts, the more corners there are.
    w.round = long > 0;
    [w.vx, w.vy] = [tx * on * fast, ty * on * fast];
  }

  /**
   * Whoever stands in the way of something fast jumps aside, if they see it in time: see `noticed`. A horn they always hear,
   * also of a car that only crawls.
   */
  export function dodge(people: People) {
    for (const o of people.flow.others) {
      const { who: car } = o;
      const { horns } = car;
      if (car.v < 5 && !horns) continue;
      for (const w of people.walkers) {
        if (w.state === "fly" || w.state === "lie" || w.state === "dodge") continue;
        if (w.state === "work" || w.duty) continue;
        const [dx, dy] = [w.x - o.x, w.y - o.y];
        const ahead = dx * car.dx + dy * car.dy;
        if (ahead < 0 || ahead > car.v * 1.1 + (horns ? HORN : 3)) continue;
        const side = dy * car.dx - dx * car.dy;
        if (Math.abs(side) > o.r + 0.9) continue;
        // One throw per person and car, not one every step.
        const roll = unit(hash(people.seed, 40, w.id, Math.floor(people.flow.now / 3)));
        const { quick = 1, nimble } = w.kind;
        if (!nimble && !horns && ahead - o.r > car.v * noticed(roll) * quick) continue;
        const to = side >= 0 ? 1 : -1;
        const fast = nimble ? 7 : 5 * quick;
        if (w.crossing) people.flow.junctions.leave(w, w.crossing);
        [w.crossing, w.zebra] = [null, null];
        w.state = "dodge";
        // Until they are out of the way, and no longer than it takes to see what comes next.
        w.left = Math.max(0.5, Math.min(1, (o.r + 0.9 - Math.abs(side)) / fast));
        [w.vx, w.vy] = [-car.dy * to * fast, car.dx * to * fast];
      }
    }
  }
