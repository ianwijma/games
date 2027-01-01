/**
 * When a blow or a shot begins: as long as they hold the button, for every tap, when they let go of what they throw, and out of a tank once its
 * turret points there. What it does where it lands is in the files beside this one. No screen.
 */
import { STEP, turnTo } from "../../drive/car";
import { trains } from "../army";
import { CLOSE_BY, LINGERS } from "./numbers";
import type { Loose } from "../loose";
import type { Wish } from "../world";
import type { Fight } from "../fight";

/** Seconds a tap still counts that came before the gun was ready again. */
const LATE = 0.35;
/** How fast a player turns the turret of a tank, in radians per second, and seconds that a tap waits for that. */
const [TURRET, LAYS] = [2.4, 1.6];

  /** Hits or shoots as long as they hold the button, and once for every tap (feedback 177). */
  export function shooting(fight: Fight, wish: Wish, aim: number | null, busy: boolean) {
    const { late } = fight;
    const { spins = 0 } = fight.arm;
    // After a tap the barrels turn just long enough for one bullet.
    late.left = wish.tap ? Math.max(LATE, spins + STEP * 3) : Math.max(0, late.left - STEP);
    if (wish.tap) late.aim = aim;
    const wants = (wish.fire || late.left > 0) && !busy;
    fight.spun = Math.max(0, Math.min(spins, fight.spun + (wants ? STEP : -STEP * 1.5)));
    if (!wants || fight.rests > 0) return;
    // Without anything in it, it clicks at once.
    if (fight.left !== 0 && fight.spun < spins) return;
    begin(fight, aim ?? (wish.fire ? null : late.aim) ?? fight.facing());
    late.left = 0;
  }

  /**
   * They drive a tank (feedback 230): its turret turns to where they aim, slower than anybody on foot does, and the cannon fires
   * where the barrel points. A tap waits for that. Without aiming the turret stays as it is, and a shell goes straight on.
   */
  export function mans(fight: Fight, tank: Loose, wish: Wish) {
    const wanted = wish.aim ?? null;
    const aim = wanted !== null && !wish.exact ? fight.helped(wanted) : wanted;
    if (wish.tap) fight.late = { left: LAYS, aim };
    else fight.late.left = Math.max(0, fight.late.left - STEP);
    const { late } = fight;
    const to = aim ?? (late.left > 0 ? late.aim : null);
    const dir = trains(tank, to, TURRET * STEP);
    fight.points = Number.POSITIVE_INFINITY;
    if (to !== null) {
      fight.aims = dir;
      fight.look(dir, LINGERS);
    }
    const there = to === null || Math.abs(turnTo(dir, to)) < 0.05;
    if ((wish.fire || late.left > 0) && !wish.hand && there && fight.rests === 0) {
      begin(fight, dir);
      late.left = 0;
    }
    const { blow } = fight;
    if (!blow) return;
    if (!blow.landed) {
      blow.landed = true;
      fight.send(blow);
    }
    blow.t += STEP;
    if (blow.t >= fight.arm.every) fight.blow = null;
  }
  /** Something to throw goes when they let go of the button. Until then they aim, and can still change their mind. */
  export function winding(fight: Fight, wish: Wish, aim: number | null) {
    if (wish.off) {
      [fight.winds, fight.lets] = [null, false];
      return;
    }
    if (wish.fire && fight.left === 0) {
      if (fight.rests === 0) begin(fight, 0);
      return;
    }
    if (wish.fire) {
      const dir = aim ?? fight.facing();
      fight.winds = { dir, far: throwsTo(fight, wish, dir) };
      fight.lets = false;
    } else fight.lets ||= fight.winds !== null;
    const { winds } = fight;
    if (!winds) return;
    [fight.aims, fight.points] = [winds.dir, winds.far];
    if (!fight.lets || fight.rests > 0) return;
    begin(fight, winds.dir, winds.far);
    [fight.winds, fight.lets] = [null, false];
  }
  /** How far it goes: to the mouse, as far as the thumb is out, or else to whoever is in front of them. */
  function throwsTo(fight: Fight, wish: Wish, dir: number): number {
    const { reach } = fight.arm;
    const { exact, far = reach, out = null } = wish;
    if (exact) return far;
    if (out !== null) return CLOSE_BY + (reach - CLOSE_BY) * out;
    const [best] = fight.targets(reach)
      .filter((t) => Math.abs(turnTo(dir, t.to)) < 0.3 && t.far > CLOSE_BY)
      .sort((a, b) => a.far - b.far);
    return best?.far ?? reach * 0.6;
  }

  function begin(fight: Fight, dir: number, far?: number) {
    const { arm } = fight;
    if (fight.left === 0) {
      fight.clicks++;
      fight.rests = 0.35;
      return;
    }
    const { left } = fight;
    if (left !== null && !fight.endless) fight.put(fight.armed, left - 1);
    fight.blows = (fight.blows + 1) & 255;
    // One hand after the other.
    const side = fight.blows % 2 === 1 ? 1 : -1;
    fight.blow = { t: 0, dir, side, landed: false, ...(far !== undefined && { far }) };
    fight.rests = arm.every;
  }
