/**
 * Somebody who breaks into a room of a hotel: the lock that they pick, the room that they go through, and what they found. How long that
 * takes and what it gives is in `rules.ts`. Kicking a door in goes by itself, for whoever keeps walking against it: that is in
 * `features/hotels/player.ts`, with the rooms that are open for them. No screen.
 */
import { STEP } from "../../drive/car";
import type { Indoors } from "../../play/indoors";
import { Part } from "../../play/part";
import { lootKey } from "../../shops/hotel";
import { AT_LOCK, AT_ROOM, lootText, PICKS, SEARCHES, searchSpot } from "./rules";
import type { Break, Haul } from "./types";

export class Burgling extends Part<Indoors> {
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
    const here = holds ? this.breakHere() : null;
    const { breaking } = this;
    const { hero, self, town, rooms } = this.me;
    if (!here) {
      this.breaking = null;
      return false;
    }
    const { shop, lock, what } = here;
    const same = breaking?.lock === lock && breaking.what === what;
    const part = (same ? breaking.part : 0) + STEP / (what === "lock" ? PICKS : SEARCHES);
    this.breaking = { ...here, part };
    hero.v = 0;
    if (what === "lock") [hero.dx, hero.dy] = shop.wayOnMap(lock.before.da, lock.before.db);
    if (part < 1) return true;
    this.breaking = null;
    if (what === "lock") rooms.opensDoor(shop, lock, "picked");
    else town.systems.burglaries.searches(self, shop.unit, lock.number);
    return true;
  }
  /** What they found last, in words, and how often that was: for who shows it. */
  haul: { text: string; times: number } | null = null;
  hauled({ what, much, heard }: Haul) {
    this.haul = { text: lootText(what, much, heard), times: (this.haul?.times ?? 0) + 1 };
  }
}
