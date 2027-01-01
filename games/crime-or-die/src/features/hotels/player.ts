/**
 * The rooms of a hotel that are open for somebody: one that they rent, and one of which they kick the door in or pick the lock. How they
 * pick it, and what they find in there, is in `features/burglary/player.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { Indoors } from "../../play/indoors";
import { Part } from "../../play/part";
import { levelsOf, roomOf } from "../../shops/floors";
import type { Inside, Opened } from "../../shops/inside";
import type { Lock } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";

/** Seconds against a locked door before it gives way. */
const KICK = 0.8;
/** The building of a floor, without the number of the floor. */
const hotelKey = (floor: string) => floor.slice(0, floor.lastIndexOf(":"));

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
  /** What their hotel says of itself on this floor: the number of their room, and where it is. Null: they have none in this building. */
  saysWhere({ key, mall }: Unit): string | null {
    const { rented } = this;
    if (!mall?.hotel || !rented || rented.house !== hotelKey(key)) return null;
    const floor = rented.floor === mall.level ? "this floor" : `floor ${rented.floor + 1}`;
    return `Your room is ${rented.number}, on ${floor}`;
  }
  private unlock(floor: string, number: number, how: Opened) {
    this.keys.set(`${floor}#${number}`, how);
    this.me.shops.get(floor)?.opened.set(number, how);
  }
  /** A floor that is furnished again: the doors that were open for them are so again. */
  reopens({ unit, opened }: Inside) {
    for (const [key, how] of this.keys) {
      const [floor, number] = key.split("#");
      if (floor === unit.key) opened.set(Number(number), how);
    }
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
  opensDoor(shop: Inside, { number }: Lock, how: "picked" | "kicked") {
    this.unlock(shop.unit.key, number, how);
    const { self, town } = this.me;
    town.systems.burglaries.opens(self, shop.unit, number, how === "kicked");
  }
}
