/**
 * Buildings somebody drove into: which shop is open to the street, what still stands of it and what is in there. See
 * docs/crime-or-die/driving-in.md. No screen.
 */
import type { Box } from "../../drive/car";
import type { House } from "../../map/finder";
import { hashText } from "../../map/num";
import { shopId } from "../../shops/company";
import { densOf } from "../../shops/den";
import { levelsOf, roomOf } from "../../shops/floors";
import { floorIn, frontKey, minus, piecesOf, type Piece } from "../../shops/pieces";
import type { Room } from "../../shops/room";
import type { Rect } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import type { Panel, Wall } from "../kerb";
import { CLOSE, STILL, STRIP, idOf } from "./close";
import type { Stands } from "../nearby";

/** Shops whose furniture is kept ready. */
const MOST_ROOMS = 48;
/** Metres from a spot to a shop: 0 in there. */
function offUnit(u: Unit, x: number, y: number): number {
  const { a, b } = inUnit(u, x, y);
  return Math.hypot(Math.max(0, -a, a - u.wide), Math.max(0, -b, b - u.deep));
}

  /** Somebody drove into this shop, so it is a part of the street now. */
  export function isOpen(stands: Stands, u: Unit): boolean {
    return stands.taken.has(frontKey(u));
  }
  /** Whether it burns anywhere in this building, or did. Every device knows that. */
  export function isScorched(stands: Stands, h: House): boolean {
    const own = [`char:${idOf(h)}:`, `char:mall:${idOf(h)}:`];
    for (const name of stands.taken) if (own.some((o) => name.startsWith(o))) return true;
    return false;
  }
  /** The shop or the floor with this number (`Company.id`), close to a spot. */
  export function unitOf(stands: Stands, shop: number, x: number, y: number, reach = 2): Unit | null {
    const [x0, y0, x1, y1] = [x - reach, y - reach, x + reach, y + reach];
    for (const h of stands.flow.finder.housesIn(x0, y0, x1, y1)) {
      for (const u of stands.unitsOf(h)) {
        const own = (u.mall ? levelsOf(u.mall) : [u]).find((f) => shopId(hashText(f.key)) === shop);
        if (own) return own;
      }
    }
    // A safehouse goes on far beyond its building.
    return densOf(stands.city).find((u) => shopId(hashText(u.key)) === shop) ?? null;
  }
  /** Whether this is a safehouse: they can shoot in there, but nothing breaks or burns and nobody gets hurt (feedback 227). */
  export function isDen(stands: Stands, shop: number): boolean {
    stands.dens ??= new Set(densOf(stands.city).map((u) => shopId(hashText(u.key))));
    return stands.dens.has(shop);
  }
  /** Whether this shop is open to the street, and no more than so many metres from a spot. */
  export function isOpenAt(stands: Stands, shop: number, x: number, y: number, more: number): boolean {
    const own = stands.opened.size > 0 ? stands.unitOf(shop, x, y, more) : null;
    return own !== null && stands.isOpen(own);
  }
  /** The shop that somebody drove into and that this spot lies in, or at most so many metres from. */
  export function openAt(stands: Stands, x: number, y: number, more = 0): Unit | null {
    if (stands.opened.size === 0) return null;
    const by = 1 + more;
    let [best, least] = [null as Unit | null, more + 1e-6];
    for (const h of stands.flow.finder.housesIn(x - by, y - by, x + by, y + by)) {
      if (!stands.opened.has(idOf(h))) continue;
      for (const u of stands.unitsOf(h)) {
        if (!stands.isOpen(u)) continue;
        const off = offUnit(u, x, y);
        if (off < least) [best, least] = [u, off];
      }
    }
    return best;
  }
  /** The shops with a door on the street that have something within so many metres of a spot. */
  export function unitsNear(stands: Stands, x: number, y: number, reach: number): Unit[] {
    const near: Unit[] = [];
    for (const h of stands.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      for (const u of stands.unitsOf(h)) if (offUnit(u, x, y) < reach) near.push(u);
    }
    return near;
  }
  /** The shops within so many metres that somebody drove into, and all that is broken there: for who shows them from afar. */
  export function openNear(stands: Stands, x: number, y: number, reach: number): { unit: Unit; broken: readonly Piece[] }[] {
    if (stands.opened.size === 0) return [];
    const out: { unit: Unit; broken: readonly Piece[] }[] = [];
    for (const h of stands.flow.finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
      if (!stands.opened.has(idOf(h))) continue;
      for (const unit of stands.unitsOf(h)) {
        if (!stands.isOpen(unit)) continue;
        let own = stands.wounds.get(unit.key);
        if (!own || own.size !== stands.taken.size) {
          const broken = stands.roomIn(unit).pieces.filter((p) => stands.taken.has(p.key));
          own = { size: stands.taken.size, broken };
          stands.wounds.set(unit.key, own);
        }
        out.push({ unit, broken: own.broken });
      }
    }
    return out;
  }
  /** What is in it, and all pieces of it that can break. */
  export function roomIn(stands: Stands, u: Unit): { room: Room; pieces: Piece[] } {
    let own = stands.rooms.get(u.key);
    if (!own) {
      const room = roomOf(u);
      own = { room, pieces: piecesOf(u, room) };
      // The ones somebody was at longest ago go first, or a long game would remember every shop of the city.
      if (stands.rooms.size >= MOST_ROOMS) {
        for (const key of [...stands.rooms.keys()].slice(0, MOST_ROOMS / 2)) stands.rooms.delete(key);
      }
      stands.rooms.set(u.key, own);
    }
    return own;
  }
  function boxOf(stands: Stands, u: Unit, { a0, a1, b0, b1 }: Rect): Box {
    const [x, y] = onMapOf(u, (a0 + a1) / 2, (b0 + b1) / 2);
    const flat = a1 - a0 >= b1 - b0;
    const dir = Math.atan2(u.uy, u.ux) + (flat ? 0 : Math.PI / 2);
    const [long, wide] = flat ? [a1 - a0, b1 - b0] : [b1 - b0, a1 - a0];
    return { x, y, dir, long, wide, ...STILL };
  }
  /** The walls of a building without the floors of its open shops, and what is left of the walls round those. */
  export function hollow(stands: Stands, h: House, solid: readonly Box[]): Wall[] {
    const open = stands.unitsOf(h).filter((u) => stands.isOpen(u));
    const local = (x: number, y: number) => {
      const [dx, dy] = [x - h.x, y - h.y];
      return [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy] as const;
    };
    const whole = solid.map(({ x, y, long, wide }): Rect => {
      const [a, b] = local(x, y);
      return { a0: a - long / 2, a1: a + long / 2, b0: b - wide / 2, b1: b + wide / 2 };
    });
    const floors = open.flatMap((u) =>
      floorIn(stands.roomIn(u).room).map((r): Rect => {
        const [p, q] = [local(...onMapOf(u, r.a0, r.b0)), local(...onMapOf(u, r.a1, r.b1))];
        return {
          ...{ a0: Math.min(p[0], q[0]), a1: Math.max(p[0], q[0]) },
          ...{ b0: Math.min(p[1], q[1]), b1: Math.max(p[1], q[1]) },
        };
      }),
    );
    const dir = Math.atan2(h.uy, h.ux);
    // A strip between a shop and the next one, or the side of the building, is as thick as the wall: that is a piece of its own.
    const thick = minus(whole, floors).filter((r) => Math.min(r.a1 - r.a0, r.b1 - r.b0) > STRIP);
    const rest = thick.map(({ a0, a1, b0, b1 }): Wall => {
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      const at = { x: h.x + a * h.ux - b * h.uy, y: h.y + a * h.uy + b * h.ux };
      return { ...at, dir, long: a1 - a0, wide: b1 - b0, ...STILL };
    });
    for (const u of open) {
      for (const p of stands.roomIn(u).pieces) {
        if (p.wall && !stands.taken.has(p.key)) rest.push({ ...boxOf(stands, u, p), piece: true });
      }
    }
    return rest;
  }
  /** What still stands in the open shops round a spot, and of their walls. */
  export function piecesNear(stands: Stands, x: number, y: number): Panel[] {
    const out: Panel[] = [];
    if (stands.opened.size === 0) return out;
    for (const h of stands.flow.finder.housesIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
      if (!stands.opened.has(idOf(h))) continue;
      for (const u of stands.unitsOf(h)) {
        if (!stands.isOpen(u)) continue;
        for (const p of stands.roomIn(u).pieces) {
          if (stands.taken.has(p.key)) continue;
          const { a0, a1, b0, b1, less, key, kind } = p;
          const r = { a0: a0 + less, a1: a1 - less, b0: b0 + less, b1: b1 - less };
          const box = boxOf(stands, u, r);
          if (Math.abs(box.x - x) > CLOSE || Math.abs(box.y - y) > CLOSE) continue;
          out.push({ ...box, key, kind, piece: true });
        }
      }
    }
    return out;
  }
