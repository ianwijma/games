/** In a safehouse: how they come home, and what they do before the things in there. And who has a job for them. No screen. */
import { arrivesAt, isAtBoard, isAtControl, isAtGo } from "../../shops/den";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { TALKS, type Giver } from "../givers";
import { carOf } from "../guest";
import type { Indoors } from "../indoors";



  /**
   * They come in as number `n`: on their own feet, as good as new, with all they had. For the night, or in the morning, and
   * then the door is open (feedback 226).
   */
  export function comeHome(me: Indoors, unit: Unit, n: number, night = true) {
    const { a, b } = arrivesAt(unit, n);
    const [x, y] = onMapOf(unit, a, b);
    me.arrive(x, y);
    // Not on the pavement up there.
    Object.assign(me.hero, { x, y, dx: -unit.uy, dy: unit.ux });
    me.shut = night ? unit : null;
    goesInto(me, unit);
  }
  /** They are in there now, by another way than its front door. */
  export function goesInto(me: Indoors, unit: Unit) {
    me.inside = me.shops.get(unit.key) ?? me.furnish(unit);
  }
  /** They stand still on the spot in a safehouse where the next day begins. */
  export function waitsAtGo(me: Indoors): boolean {
    const { inside, hero } = me;
    if (!me.safe || !inside || hero.down > 0 || hero.v > 0.3) return false;
    return isAtGo(inside.unit, inside.toRoom(hero.x, hero.y));
  }
  export function canRead(me: Indoors): boolean {
    const { inside, hero, report } = me;
    if (!report || !me.safe || !inside || hero.down > 0) return false;
    return isAtControl(inside.unit, inside.toRoom(hero.x, hero.y));
  }
  export function reads(me: Indoors): boolean {
    const can = canRead(me);
    if (can) me.report?.();
    return can;
  }
  /** Who has a job for them here, or that table (row 402). */
  export function offers(me: Indoors): Giver | "board" | null {
    const { inside, hero } = me;
    if (!me.talk || hero.down > 0 || carOf(hero)) return null;
    if (inside) {
      const at = inside.toRoom(hero.x, hero.y);
      return me.safe && isAtBoard(inside.unit, at) ? "board" : null;
    }
    if (me.aboard || me.hall || hero.swims) return null;
    const far = (g: Giver) => Math.hypot(g.x - hero.x, g.y - hero.y);
    return me.town.givers.find((g) => far(g) < TALKS) ?? null;
  }
  export function talks(me: Indoors): boolean {
    const at = offers(me);
    if (at) me.talk?.(at === "board" ? at : at.id);
    return at !== null;
  }
