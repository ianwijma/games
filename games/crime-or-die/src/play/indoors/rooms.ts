/**
 * The rooms of a hotel: one that they rent, a door that they kick in or pick, and what they find in there. How long that takes and what
 * it gives is in `burglary.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import { levelsOf, roomOf } from "../../shops/floors";
import { lootKey } from "../../shops/hotel";
import type { Inside, Opened } from "../../shops/inside";
import type { Lock } from "../../shops/roomparts";
import { AT_LOCK, AT_ROOM, lootText, PICKS, SEARCHES, searchSpot } from "../burglary";
import type { Break, Indoors } from "../indoors";
import type { Haul } from "../loot";
import { Part } from "../part";

/** Seconds against a locked door before it gives way. */
const KICK = 0.8;
/** The building of a floor, without the number of the floor. */
export const hotelKey = (floor: string) => floor.slice(0, floor.lastIndexOf(":"));

export class Rooms extends Part<Indoors> {
  /** Rooms they rented or broke into: the floor and the number, for as long as they play. */
  readonly keys = new Map<string, Opened>();
  /** The room they rented last. */
  rented: { house: string; floor: number; number: number } | null = null;
  /** How long they have been pushing against a locked door. */
  kick = 0;

  /** A free room of the hotel they stand in, on any floor. */
  rent(): boolean {
    const { mall, key } = this.me.inside?.unit ?? {};
    if (!mall?.hotel || !key) return false;
    const floors = levelsOf(mall);
    const rooms = floors.flatMap((u, floor) =>
      (roomOf(u).halls?.locks ?? [])
        .filter((l) => !l.open && !this.keys.has(`${u.key}#${l.number}`))
        .map((l) => ({ floor, number: l.number, key: u.key })),
    );
    const roll = Math.sin(this.me.town.now * 37.1) * 0.5 + 0.5;
    const one = rooms[Math.floor(roll * rooms.length * 0.999)];
    if (!one) return false;
    this.unlock(one.key, one.number, "key");
    this.rented = { house: hotelKey(key), floor: one.floor, number: one.number };
    return true;
  }
  private unlock(floor: string, number: number, how: Opened) {
    this.keys.set(`${floor}#${number}`, how);
    this.me.shops.get(floor)?.opened.set(number, how);
  }
  /** Whoever keeps walking against a locked door kicks it in. */
  force(shop: Inside, da: number, db: number) {
    const { hero } = this.me;
    const lock = shop.lockAt(shop.toRoom(hero.x, hero.y), da, db);
    this.kick = lock ? this.kick + STEP : 0;
    if (!lock || this.kick < KICK) return;
    this.kick = 0;
    this.opensDoor(shop, lock, "kicked");
    this.me.shake = Math.max(this.me.shake, 0.35);
  }
  /** Without a key. In a room the owner's device tells the others, and whoever sits at the desk. */
  protected opensDoor(shop: Inside, { number }: Lock, how: "picked" | "kicked") {
    this.unlock(shop.unit.key, number, how);
    this.me.town.opensRoom(this.me.self, shop.unit, number, how === "kicked");
  }

  // --- Breaking into a room of a hotel: see `burglary.ts` ---

  /** What they do there now, for as long as they hold the button, and which part of it is done. */
  breaking: (Break & { part: number }) | null = null;
  /** The locked door they stand before, or the room they are in that nobody went through yet. */
  breakHere(): Break | null {
    const { hero, inside, town } = this.me;
    if (!inside?.unit.mall?.hotel || hero.down > 0 || hero.z > 0) return null;
    if (this.me.seat || this.me.inBed || this.me.hoist || this.me.lifting) return null;
    const p = inside.toRoom(hero.x, hero.y);
    for (const lock of inside.room.halls?.locks ?? []) {
      const open = inside.isOpen(lock);
      const at = open ? searchSpot(lock) : lock.before;
      if (Math.hypot(p.a - at.a, p.b - at.b) > (open ? AT_ROOM : AT_LOCK)) continue;
      if (!open) return { shop: inside, lock, what: "lock" };
      // What they paid for is their own.
      if (inside.opened.get(lock.number) === "key") return null;
      const empty = town.stands.taken.has(lootKey(inside.unit, lock.number));
      return empty ? null : { shop: inside, lock, what: "room" };
    }
    return null;
  }
  /** For as long as they hold the button. Whoever lets go begins again. */
  breaks(holds: boolean): boolean {
    const here = holds ? this.me.breakHere() : null;
    const { breaking, hero } = this.me;
    if (!here) {
      this.me.breaking = null;
      return false;
    }
    const { shop, lock, what } = here;
    const same = breaking?.lock === lock && breaking.what === what;
    const part = (same ? breaking.part : 0) + STEP / (what === "lock" ? PICKS : SEARCHES);
    this.me.breaking = { ...here, part };
    hero.v = 0;
    if (what === "lock") [hero.dx, hero.dy] = shop.wayOnMap(lock.before.da, lock.before.db);
    if (part < 1) return true;
    this.me.breaking = null;
    if (what === "lock") this.opensDoor(shop, lock, "picked");
    else this.me.town.searchesRoom(this.me.self, shop.unit, lock.number);
    return true;
  }
  /** What they found last, in words, and how often that was: for who shows it. */
  haul: { text: string; times: number } | null = null;
  hauled({ what, much, heard }: Haul) {
    this.me.haul = { text: lootText(what, much, heard), times: (this.me.haul?.times ?? 0) + 1 };
  }
}
