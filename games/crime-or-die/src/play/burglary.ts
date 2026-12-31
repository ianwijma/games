/**
 * Breaking into the rooms of a hotel (L9 of the feedback). Whoever picks the lock is slow and nobody hears it. Whoever kicks the
 * door in is fast, and everybody does. What is in a room is theirs, once a day. The more rooms of one hotel are empty, the sooner
 * somebody there notices. See docs/crime-or-die/burglary.md. No screen.
 */
import { hash, Rng, unit } from "../map/num";
import type { Find } from "../shops/finds";
import { lockKey, lootKey } from "../shops/hotel";
import type { HotelStyle } from "../shops/hotelsite";
import type { Lock } from "../shops/roomparts";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import type { Guest } from "./guest";
import type { Town } from "./town";

/** Seconds they have to stand still: before a lock, and to go through a room. */
export const [PICKS, SEARCHES] = [5, 3] as const;
/** Metres to the spot before a door, and to the middle of a room, from which that is possible. */
export const [AT_LOCK, AT_ROOM] = [0.95, 1.4] as const;
/** Metres from the spot before the door to where they search, into the room. */
const INTO = 3.5;
/** As the town sees it they can be a bit further away. */
const NEAR = 5;
/** What a room is good for in every kind of hotel, in dollars. */
const PAYS: Record<HotelStyle, readonly [least: number, most: number]> = {
  motel: [15, 70],
  budget: [25, 90],
  resort: [50, 160],
  grand: [80, 240],
  pods: [5, 20],
};
/** Which part of the rooms has nothing at all, a gun or so, and a bag with so many times as much. */
const [EMPTY, ARMED, RICH, TIMES] = [0.15, 0.1, 0.05, 6] as const;
const GUNS: readonly Find[] = ["pistol", "bullets", "armour", "revolver", "grenade"];
/** The first room nobody misses. With every one after that it is so much more likely that somebody calls the police. */
const NOTICED = 0.25;
/** For who roams free there is no next morning: a room is worth something again after so many seconds. */
const REFILLS = 900;

/** How it is told, by the number that goes over the wire. */
export const LOOT = ["empty", "suitcase", "mattress", "ring", "gun", "bag"] as const;
export type LootName = (typeof LOOT)[number];
export interface Loot {
  what: LootName;
  much: number;
  find: Find | null;
}
/** What came of it. `much`: only money. `heard`: somebody calls the police. */
export interface Haul {
  what: LootName;
  much: number;
  heard: boolean;
}
/** What is in this room on this day. */
export function lootOf(floor: Unit, number: number, day: number): Loot {
  const [least, most] = PAYS[floor.mall?.hotel?.site.style ?? "budget"];
  const rng = new Rng(hash(floor.seed, number, day, 911), 5);
  const kind = rng.next();
  const much = Math.round((least + rng.next() * (most - least)) / 5) * 5;
  if (kind < EMPTY) return { what: "empty", much: 0, find: null };
  if (kind < EMPTY + ARMED) {
    return { what: "gun", much, find: GUNS[rng.int(GUNS.length)] ?? "bullets" };
  }
  if (kind < EMPTY + ARMED + RICH) return { what: "bag", much: much * TIMES, find: null };
  const what = (["suitcase", "mattress", "ring"] as const)[rng.int(3)] ?? "suitcase";
  return { what, much, find: null };
}
/** What it says on the screen of who did it. */
export function lootText(what: LootName, much: number, heard: boolean): string {
  const dollars = `$${much.toLocaleString("en")}`;
  const own: Record<LootName, string> = {
    empty: "Nothing but a towel",
    suitcase: `${dollars} out of a suitcase`,
    mattress: `${dollars} from under the mattress`,
    ring: `A ring, worth ${dollars}`,
    // What they keep of it stands beside this already.
    gun: much > 0 ? `${dollars} for a gun you cannot carry` : "It was under the pillow",
    bag: `${dollars} in a bag. That is somebody's problem now`,
  };
  return heard ? `${own[what]}. Somebody calls the police!` : own[what];
}

/** Where they stand to go through a room: past the bath, before the bed. */
export const searchSpot = ({ before }: Pick<Lock, "before">) => ({
  a: before.a + before.da * INTO,
  b: before.b + before.db * INTO,
});

/** The side of the town: which doors are open, what somebody took, and who heard it. */
export class Burglaries {
  /** How many rooms of a hotel somebody went through, by the house. */
  private readonly rooms = new Map<string, number>();
  private readonly refills = new Map<string, { at: number; x: number; y: number }>();
  private rests = 0;
  constructor(private readonly town: Town) {}

  private lockOf(floor: Unit, number: number): Lock | undefined {
    return this.town.stands.roomIn(floor).room.halls?.locks?.find((l) => l.number === number);
  }
  private isNear(by: Guest, floor: Unit, at: { a: number; b: number }): boolean {
    const p = inUnit(floor, by.hero.x, by.hero.y);
    return Math.hypot(p.a - at.a, p.b - at.b) < NEAR && !by.helpless && !by.gone;
  }
  /** Somebody at the desk calls. They come to the street before the hotel. */
  private calls(by: Guest, floor: Unit) {
    this.town.police.heldUp(by, ...onMapOf(floor, floor.wide / 2, -1.5));
  }

  /** A door is open from now on, for everybody. `kicked`: with a noise that nobody misses. */
  opens(by: Guest, floor: Unit, number: number, kicked: boolean): boolean {
    const lock = this.lockOf(floor, number);
    const { stands } = this.town;
    if (!lock || lock.open || stands.taken.has(lockKey(floor, number))) return false;
    if (!this.isNear(by, floor, lock.before)) return false;
    this.takes(lockKey(floor, number), floor);
    if (kicked) this.calls(by, floor);
    return true;
  }
  /** They went through this room. Null: somebody else did already, or they are not in there. */
  searches(by: Guest, floor: Unit, number: number): Haul | null {
    const lock = this.lockOf(floor, number);
    const { town } = this;
    const { stands, jobs } = town;
    if (!lock || stands.taken.has(lootKey(floor, number))) return null;
    if (!lock.open && !stands.taken.has(lockKey(floor, number))) return null;
    const at = searchSpot(lock);
    if (!this.isNear(by, floor, at)) return null;
    this.takes(lootKey(floor, number), floor);
    const loot = lootOf(floor, number, jobs.day ?? 0);
    const { find } = loot;
    const [x, y] = onMapOf(floor, at.a, at.b);
    const own = { id: 0, x, y, h: by.hero.h, much: 0, from: "", shop: by.shop };
    const keeps = find !== null && by.takes({ ...own, what: find });
    if (loot.much > 0 && !keeps) town.earn(by, loot.much, x, y);
    const house = `${floor.house.island}:${floor.house.index}`;
    const before = this.rooms.get(house) ?? 0;
    this.rooms.set(house, before + 1);
    // The same luck for the same room, so nobody tries it twice.
    const heard = unit(hash(floor.seed, number, 7, 313)) < before * NOTICED;
    if (heard) this.calls(by, floor);
    return { what: loot.what, much: keeps ? 0 : loot.much, heard };
  }
  private takes(key: string, { x, y }: Unit) {
    this.town.stands.take(key, x, y);
    this.refills.set(key, { at: this.town.now + REFILLS, x, y });
  }

  step(dt: number) {
    const { town } = this;
    this.rests -= dt;
    // With days the city is whole again every morning.
    if (this.rests > 0 || town.jobs.quota !== null) return;
    this.rests = 2;
    for (const [key, { at, x, y }] of this.refills) {
      if (town.now < at) continue;
      this.refills.delete(key);
      this.rooms.clear();
      town.stands.gone(`back:${key}`, x, y);
    }
  }
}
