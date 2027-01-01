/**
 * Where the police can go in after somebody: which shops and stations, whether one of them sees somebody in there, and for how many there is
 * room. How such a place is for them, such as where its doors are, is in `floor.ts` and `stationfloor.ts`. No screen.
 */
import { hashText } from "../../map/num";
import { heightAt } from "../../map/terrain";
import { isHall, shopId, stopOf } from "../../shops/company";
import { densOf } from "../../shops/den";
import type { Walker } from "../../traffic/walker";
import { Floor } from "../floor";
import type { Guest } from "../guest";
import { BEHIND, GO_IN, IN_SHOP, forHeat } from "../law";
import type { Office } from "./office";
import type { File } from "../policefile";
import type { Premises } from "../premises";
import { StationFloor } from "../stationfloor";
import { planOf } from "../stationplan";
import { walkAt } from "../stationwalk";

/** Spots of a station that they find out about in one look. */
const DIGS = 500;

  /** A station, once it is known where you can walk there. That takes a moment, so it goes a bit at a time. */
  function stationOf(police: Office, id: number): StationFloor | null {
    const { flow } = police.town;
    const { city, hollows } = flow;
    let own = police.stops.get(id);
    if (!own) {
      const { island, stop } = stopOf(id);
      const system = city.islands[island]?.transit.stops[stop]?.system;
      if (!system) return null;
      const walk = walkAt(city, island, stop, (x, y) => -(hollows.at(x, y)?.z ?? 0));
      const street = (x: number, y: number) => heightAt(city.terrain, x, y);
      own = new StationFloor(id, planOf(walk), system === "metro", street);
      police.stops.set(id, own);
    }
    const { plan } = own;
    if (!plan.ready && police.dug < police.now) {
      police.dug = police.now;
      plan.explore(DIGS);
    }
    return plan.ready && plan.exits.length > 0 ? own : null;
  }
  /**
   * The shop or the station somebody is in, when officers can follow them there. Not into a safehouse, up an escalator or at their
   * own place.
   */
  export function floorOf(police: Office, { shop, hero }: Guest): Premises | null {
    if (shop === 0) return null;
    if (isHall(shop)) return stationOf(police, shop);
    let own = police.floors.get(shop);
    if (!own) {
      const { stands } = police.town;
      const unit = stands.unitOf(shop, hero.x, hero.y);
      const { den, level, civic } = unit?.mall ?? {};
      if (!unit || den || (level ?? 0) !== 0 || civic?.site.what === "police") return null;
      own = new Floor(unit, shop, stands);
      police.floors.set(shop, own);
    }
    return own;
  }
  /** Whether somebody is in a safehouse. */
  export function inDen(police: Office, { shop }: Guest): boolean {
    const { city } = police.town.flow;
    police.denIds ??= new Set(densOf(city).map((u) => shopId(hashText(u.key))));
    return police.denIds.has(shop);
  }
  /** Whether an officer in there sees somebody. Behind a shelf or in another room nobody does. */
  export function watches(police: Office, floor: Premises, w: Walker, { hero }: Guest): boolean {
    const [dx, dy] = [hero.x - w.x, hero.y - w.y];
    const far = Math.hypot(dx, dy);
    if (far > floor.sight) return false;
    if (far > BEHIND && dx * w.dx + dy * w.dy < far * Math.cos(IN_SHOP.wide)) return false;
    return floor.clear(w, hero);
  }
  /** Whether one more officer can go into this shop after somebody. */
  export function hasRoom(police: Office, { inside, heat }: File): boolean {
    if (!inside) return false;
    const there = police.units.reduce((sum, u) => sum + u.inShop(inside.id).length, 0);
    return there < forHeat(GO_IN, heat);
  }
