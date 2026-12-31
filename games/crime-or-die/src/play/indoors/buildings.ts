/**
 * Every shop and building of the city that somebody can ask the way to, the closest first, and how they are put before its door at once.
 * What was worked out for that stays on `Indoors`. No screen.
 */
import { banksOf } from "../../shops/bank";
import { cartSize } from "../../shops/carts";
import { civicsOf } from "../../shops/civic";
import type { CivicPlan } from "../../shops/civicplan";
import { densOf } from "../../shops/den";
import { levelsOf, roomOf, towerOf } from "../../shops/floors";
import type { Unit } from "../../shops/unit";
import { onMapOf, unitsOf } from "../../shops/units";
import { warehousesOf } from "../../shops/warehouse";
import type { Hero } from "../guest";
import { beforeDoor, doorTo, type Before } from "./doors";
import type { Indoors } from "../indoors";



  /** The banks that are open, the closest first. */
  export function banks(me: Indoors): Unit[] {
    const { x, y } = me.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return [...banksOf(me.flow.city)].sort((a, b) => far(a) - far(b));
  }
  /** The buildings where people work that are open, the closest first. */
  function civics(me: Indoors, what: CivicPlan["what"]): Unit[] {
    const { x, y } = me.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return civicsOf(me.flow.city)
      .filter((u) => u.mall?.civic?.site.what === what)
      .sort((a, b) => far(a) - far(b));
  }
  export function hospitals(me: Indoors): Unit[] {
    return civics(me, "hospital");
  }
  export function stations(me: Indoors): Unit[] {
    return civics(me, "police");
  }
  export function prisons(me: Indoors): Unit[] {
    return civics(me, "prison");
  }
  /** The ground floor of every mall and hotel of the city. */
  export function towers(me: Indoors): Unit[] {
    const { finder, city } = me.flow;
    me.everyMall ??= [...finder.everyHouse()].flatMap((h) => {
      const tower = towerOf(city, h);
      return tower ? levelsOf(tower).slice(0, 1) : [];
    });
    return me.everyMall;
  }
  export function malls(me: Indoors): Unit[] {
    const other = ({ mall }: Unit) =>
      mall?.hotel || mall?.bank || mall?.civic || mall?.warehouse || mall?.den;
    return towers(me).filter((u) => !other(u));
  }
  /** The safehouses, the closest first. */
  export function dens(me: Indoors): Unit[] {
    const { x, y } = me.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return [...densOf(me.flow.city)].sort((a, b) => far(a) - far(b));
  }
  /** The warehouses that are open, the closest first. */
  export function warehouses(me: Indoors): Unit[] {
    const { x, y } = me.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return [...warehousesOf(me.flow.city)].sort((a, b) => far(a) - far(b));
  }
  /** One of every kind of hotel: the closest. */
  export function hotels(me: Indoors): Unit[] {
    const { x, y } = me.hero;
    const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
    const best = new Map<string, Unit>();
    for (const u of towers(me)) {
      if (!u.mall?.hotel || u === me.inside?.unit) continue;
      const other = best.get(u.title.name);
      if (!other || far(u) < far(other)) best.set(u.title.name, u);
    }
    return [...best.values()].sort((p, q) => p.title.name.localeCompare(q.title.name));
  }
  /** Puts them somewhere else: on foot, or in the car they get there. */
  export function send(me: Indoors, to: Partial<Hero> & { x: number; y: number }) {
    if (me.travels) me.travels.now = null;
    [me.inside, me.inBed] = [null, null];
    Object.assign(me.hero, { v: 0, h: 0, car: null, ...to });
  }
  /** Before the front door of a mall or hotel, with your face to it. */
  export function mallDoor(me: Indoors, key: string): Before | null {
    const unit = towers(me).find((u) => u.key === key);
    const door = unit && roomOf(unit).halls?.exits[0];
    if (!unit || !door) return null;
    const [x, y] = onMapOf(unit, door.a, door.b - 4);
    return { x, y, dx: -unit.uy, dy: unit.ux };
  }
  /** Puts them there. */
  export function visitMall(me: Indoors, key: string): boolean {
    const to = mallDoor(me, key);
    if (to) me.send(to);
    return to !== null;
  }
  export function open(me: Indoors): Unit[] {
    const { finder, city } = me.flow;
    me.everyShop ??= [...finder.everyHouse()].flatMap((h) => unitsOf(city, h));
    return me.everyShop;
  }
  /**
   * Works out the shops of so many houses more. All at once takes seconds on a phone, so whoever shows the world asks
   * for a few every time, long before somebody looks for a shop at the other end of the city.
   */
  export function explore(me: Indoors, houses: number) {
    if (me.everyShop) return;
    const { finder, city } = me.flow;
    me.unexplored ??= [...finder.everyHouse()];
    for (const h of me.unexplored.splice(-houses)) unitsOf(city, h);
    if (me.unexplored.length === 0) me.everyShop = open(me);
  }
  /** The closest shop of a kind. `beyond`: not the one they stand at. */
  function closestShop(me: Indoors, kind: string, beyond: boolean): Unit | null {
    const { x, y } = me.hero;
    const { finder, city } = me.flow;
    const here = beyond ? me.inside?.unit : null;
    let [best, least] = [null as Unit | null, Infinity];
    const look = (units: readonly Unit[]) => {
      for (const u of units) {
        if (u.kind.id !== kind || u === here) continue;
        const far = doorTo(u, x, y);
        if (far < least && !(beyond && far <= 6)) [best, least] = [u, far];
      }
    };
    // Further and further away. What is out of reach is never closer than what is in it.
    for (const reach of me.everyShop ? [] : [150, 300, 500, 750, 1100]) {
      for (const h of finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
        look(unitsOf(city, h));
      }
      if (least <= reach) return best;
    }
    look(open(me));
    return best;
  }
  /** Before the door of the closest shop of a kind. */
  export function shopDoor(me: Indoors, kind: string): Before | null {
    const unit = closestShop(me, kind, false);
    return unit && beforeDoor(unit);
  }
  /** Puts them before the door of the closest shop of a kind. Again gives the next one. */
  export function visit(me: Indoors, kind: string): Unit | null {
    const unit = closestShop(me, kind, true);
    if (unit) me.send(beforeDoor(unit));
    return unit;
  }
  /** Before the closest cart of a kind. */
  export function cartSpot(me: Indoors, id: string): Before | null {
    const c = me.flow.carts.closest(id, me.hero.x, me.hero.y);
    if (!c) return null;
    const off = cartSize(c.vendor)[1] / 2 + 0.9;
    return { x: c.x - c.dy * off, y: c.y + c.dx * off, dx: c.dy, dy: -c.dx };
  }
  /** Puts them there. */
  export function visitCart(me: Indoors, id: string): boolean {
    const to = cartSpot(me, id);
    if (to) me.send(to);
    return to !== null;
  }
