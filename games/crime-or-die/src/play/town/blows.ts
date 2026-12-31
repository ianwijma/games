/**
 * Blows at people on the street: who falls when a car or a fist hits them, how much they can take, and what the police make of it. What
 * somebody does who hits back, how they get round a car to do that, and a car that is pushed aside. Who shoots: `gunfire.ts`. No screen.
 */
import { inBox, type Box } from "../../drive/car";
import { DAZED, numberOfArm } from "../../people/arms";
import { BRAWLS, toolOf, type Tool } from "../../people/temper";
import { sideOf, type Walker } from "../../traffic/people";
import { isTank, paddingOf } from "../army";
import { detour } from "../detour";
import type { Guest } from "../guest";
import { shooterOf } from "../lives";
import type { Loose } from "../loose";
import { boxOfKerb, pushOut, type Nearby } from "../nearby";
import { trace } from "../shots";
import { BODY } from "../shove";
import { PERSON } from "./rubble";
import type { Town } from "../town";

/** Seconds after which somebody feels a blow no more, and until the same person in a shop pays again. */
export const [FORGETS, PAYS_AGAIN] = [6, 20];
/** Knocked out with fists twice within so many seconds is twice in a row. Then only an ambulance helps. */
export const IN_A_ROW = 45;
/** What a driver who got out does to your car with every blow, and from how much damage on they only shout. */
const BASHES: Partial<Record<Tool, number>> = { fists: 1.5, cane: 1.5, knife: 1, bat: 6 };
const BASHED = 70;

  /**
   * Somebody on foot is hit by a car, or knocked out. True when it counts, and then it pays. `blow`: it was no
   * car, and whether they need an ambulance.
   */
  export function runDown(town: Town, w: Walker, vx: number, vy: number, by: Guest | null, blow: boolean | null = null) {
    const stood = w.state !== "fly" && w.state !== "lie";
    const counts = town.flow.people.hit(w, vx, vy, false, blow);
    if (stood && w.state === "fly") {
      town.splash(w.x, w.y, vx, vy, w.low);
      wrongs(town, by, w);
    }
    const dead = w.hurt ? { who: w.kind.name } : {};
    if (counts) town.harms(by, { what: "person", much: PERSON, ...dead }, w.x, w.y);
    return counts;
  }
  /** Somebody hurt this one, and the police may see that or hear of it. */
  function wrongs(town: Town, by: Guest | null, w: Walker) {
    const officer = w.duty && !w.hired;
    if (officer && w.hurt) town.police.enraged(by);
    else if (officer) town.police.provoked(by);
    else town.police.crime(by, "blow", w.x, w.y, w);
  }
  /** Something else knocks somebody on foot over. True when they fell. */
  export function knockDown(town: Town, w: Walker, vx: number, vy: number, soft: boolean): boolean {
    const before = w.state;
    town.flow.people.hit(w, vx, vy, soft);
    if (w.state === before) return false;
    // Who gets up again still feels it, so less is needed for the next time.
    [w.bruises, w.struck] = [Math.min(90, w.bruises + Math.hypot(vx, vy) * 8), town.now];
    town.splash(w.x, w.y, vx, vy, w.low);
    return true;
  }
  /** A blow or a bullet, `much` of the 100 somebody can take. True when they go down. */
  export function punch(town: Town, w: Walker, much: number, vx: number, vy: number, by: Guest | null, hurts: boolean) {
    if (w.state === "fly" || w.state === "lie") return false;
    // Who was left alone for a while has forgotten the last one.
    if (town.now - w.struck > FORGETS) w.bruises = 0;
    [w.bruises, w.struck] = [w.bruises + much * paddingOf(w.kind.name), town.now];
    if (by) w.foe = by;
    if (w.bruises >= 100) {
      w.bruises = 0;
      // Nobody gets up by themselves from a second time in a row (feedback 171).
      const again = town.now - w.floored < IN_A_ROW;
      w.floored = town.now;
      town.runDown(w, vx, vy, by, hurts || again);
      return true;
    }
    const v = Math.hypot(vx, vy) || 1;
    town.flow.people.stagger(w, vx / v, vy / v, DAZED);
    town.nick(w.x, w.y, vx, vy, w.low);
    wrongs(town, by, w);
    return false;
  }
  /** A driver who got out goes for the car that hit theirs (feedback 205). A knife goes into a tyre. */
  function bashes(town: Town, w: Walker, car: Loose, tool: Tool) {
    // They want to make a point, not to blow it up.
    if (car.damage < BASHED) car.damage = Math.min(BASHED, car.damage + (BASHES[tool] ?? 0));
    if (tool === "knife" && !isTank(car)) car.flat = true;
    const { x, y } = sideOf(w, car);
    town.flash(tool === "bat" ? "glass" : "shout", x, y);
  }
  /** Somebody on the street hits back, with whatever they have on them. */
  export function mugs(town: Town, w: Walker, foe: Guest) {
    const tool = toolOf(w.look);
    const { hurts, push, aims, reach } = BRAWLS[tool];
    const { sitsIn } = foe;
    const how = shooterOf(w.kind.name);
    if (sitsIn) {
      if (aims === undefined) bashes(town, w, sitsIn, tool);
      else town.shootsAt({ x: w.x, y: w.y, h: w.low }, foe, aims, how);
      return;
    }
    if (aims === undefined) {
      foe.mugged(hurts, w.dx * push, w.dy * push, how);
      return;
    }
    // Not everybody who has a gun can shoot.
    const [a, b] = [town.dice(), town.dice()];
    const off = a < aims ? 0 : (b < 0.5 ? -1 : 1) * (0.12 + b * 0.3);
    const dir = Math.atan2(w.dy, w.dx) + off;
    // From the end of the gun, or it would stop in whoever holds it.
    const at = { x: w.x + Math.cos(dir) * 0.6, y: w.y + Math.sin(dir) * 0.6, h: w.low, dir };
    const around = { near: foe.near, flow: town.flow, loose: town.loose, town: town };
    const { friend } = trace(around, at, reach + 4, [foe.hero]);
    const arm = numberOfArm(tool === "shotgun" ? tool : "pistol");
    town.crack({ x: w.x, y: w.y, h: w.low, dir }, arm);
    town.bang(w.x, w.y);
    if (friend) foe.mugged(hurts, Math.cos(dir) * push, Math.sin(dir) * push, how);
  }
  /** Round the cars between somebody angry and who they are after. */
  export function waysRound(town: Town, w: Walker, to: { x: number; y: number }, but: object | null) {
    return town.wayRound(w, to, (w.foe as Guest | null)?.near ?? null, but);
  }
  /** The first spot on the way round the cars that stand between somebody and where they go. Null: there are none. */
  export function wayRound(town: Town, 
    w: Walker,
    to: { x: number; y: number },
    near: Nearby | null,
    but: object | null = null,
  ): { x: number; y: number } | null {
    if (!near) return null;
    const close = (b: { x: number; y: number }) => Math.abs(b.x - w.x) + Math.abs(b.y - w.y) < 24;
    const level = town.loose.filter((c) => c !== but && Math.abs(c.h - w.low) < 1);
    const boxes: Box[] = level.flatMap((c) => (c.trailer ? [c, c.trailer] : [c])).filter(close);
    for (const k of near.kerbs) {
      if (k.what === "car" && close(k)) boxes.push(boxOfKerb(k, town.stands.vehicleAt(k)));
    }
    const walls = near.wallsAt(w.low);
    return detour(w, to, boxes, BODY, (x, y) => !walls.some((b) => inBox(b, x, y, BODY * 0.8)));
  }
  /** Out of the walls and the cars round who they are after. */
  export function keepOut(town: Town, w: Walker) {
    const { near } = (w.foe as Guest | null) ?? {};
    if (!near) return;
    let [x, y] = [w.x, w.y];
    for (const b of near.wallsAt(w.low)) [x, y] = pushOut(b, x, y, BODY);
    for (const k of near.kerbs) {
      if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 9) continue;
      [x, y] = pushOut(boxOfKerb(k, town.stands.vehicleAt(k)), x, y, BODY);
    }
    for (const c of town.loose) {
      if (Math.abs(c.h - w.low) < 1) [x, y] = pushOut(c, x, y, BODY);
    }
    [w.x, w.y] = [x, y];
  }
  /** A blow hits another player. Their own device knows what that does to them. */
  export function strike(town: Town, _friend: string, _much: number, _vx: number, _vy: number) {}
  /** Pushes a loose car aside, as the arm of a digger does. */
  export function shove(town: Town, car: Loose, vx: number, vy: number, by: Guest | null) {
    const push = Math.min(0.8, 1500 / car.mass);
    [car.vx, car.vy] = [car.vx + vx * push, car.vy + vy * push];
    car.spin += push * 2;
    car.damage = Math.min(100, car.damage + 14 * push);
    car.by = by;
  }
