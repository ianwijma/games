/**
 * Store hold-ups (rows 20, 63, 126 and 135). With a gun in your hands at a till, whoever stands behind it fills your bag, for as
 * long as you stay. A friend in the shop makes it faster. After that the shop is closed for the day, and the police know what
 * you look like. See docs/crime-or-die/day.md. No screen.
 */
import { hash, unit } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import type { City } from "../map/types";
import type { Room } from "../shops/room";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import type { Guest } from "./guest";
import { isWeapon } from "./supplies";
import type { Town } from "./town";

/** Seconds until a till is empty: alone, and with a friend in the shop. */
export const [ALONE, HELPED] = [8, 4.5];
/** What is in a till in every part of town, in dollars, on a day that is not busy and not quiet. */
const PAYS: Record<ZoneName, number> = {
  "ultra-rich": 750,
  "rich-side": 680,
  downtown: 600,
  "leisure-coast": 540,
  waterfront: 480,
  airport: 480,
  suburbs: 400,
  parks: 360,
  industry: 340,
  "poor-side": 300,
  countryside: 280,
};
/** A busy day or a quiet one makes this much of a difference, and it is never less or more than this (row 126). */
const [BUSY, LEAST, MOST] = [0.3, 250, 750];
/** For who roams free there is no next morning: a shop opens again after so many seconds. */
const REOPENS = 600;
/** Metres from a till within which they still hold it up, as the town sees it. */
const NEAR = 4;

/** In which part of town a shop is. */
const zoneOf = (city: City, { house }: Unit): ZoneName =>
  ZONES[city.islands[house.island]?.buildingZone[house.index] as number] ?? "suburbs";
/** What is in the till of this shop today, in whole tens of dollars. */
export function tillOf(city: City, u: Unit): number {
  const busy = 1 + (unit(hash(u.seed, 17, 3, 71)) - 0.5) * BUSY;
  const much = Math.round((PAYS[zoneOf(city, u)] * busy) / 10) * 10;
  return Math.max(LEAST, Math.min(MOST, much));
}

/** In the list of what is gone: this shop is closed for the day. */
const shutKey = (u: Pick<Unit, "key">): string => `shut:${u.key}`;
/** And every shop of this mall. */
const mallKey = ({ house }: Unit): string => `shut:mall:${house.island}:${house.index}`;
/** Whether nobody sells anything there any more. `floor`: the shop itself, or the floor of the mall it is on. */
export const isShut = (taken: ReadonlySet<string>, floor: Unit, shop: Unit): boolean =>
  taken.has(shutKey(shop)) || (floor.mall !== undefined && taken.has(mallKey(floor)));

/**
 * Whether there is a till here that somebody can empty: in a shop on the street or in a mall. Not where people work, sleep or
 * bank, and not where they sell guns: those have more of them than you.
 */
export function hasTill(floor: Unit, shop: Unit): boolean {
  const { mall } = floor;
  if (mall?.hotel || mall?.bank || mall?.civic || mall?.warehouse || mall?.den) return false;
  // A lift is no shop, and neither is a floor of a mall.
  const { goods } = shop.kind;
  return goods.some((g) => g.price > 0) && !goods.some((g) => isWeapon(g.does));
}
/** Which shop of a floor this is, by its number. -1: it is a shop of its own, on the street. */
export const stallOf = (room: Room, shop: Unit): number =>
  room.halls?.stalls.findIndex((s) => s.unit.key === shop.key) ?? -1;

/** The side of the town: who holds up which shop, what that pays, and when it opens again. */
export class Holdups {
  private readonly busy = new Map<Guest, { shop: Unit; floor: Unit; since: number }>();
  /** When a shop opens again, by its name in the list. */
  private readonly opens = new Map<string, { at: number; x: number; y: number }>();
  private rests = 0;
  constructor(protected readonly town: Town) {}

  /**
   * Somebody who plays points a gun at whoever stands behind the till of this shop: which one of that floor, or -1 when it has only one. A
   * page says so to the owner's device, and does nothing of it itself.
   */
  holdsUp(by: Guest, floor: Unit, stall: number) {
    this.begins(by, floor, stall);
  }
  /** And lets go of it: they have this part of what was in there. */
  letsTillGo(by: Guest, part: number) {
    this.ends(by, part);
  }

  /** The shop with this number on a floor. */
  private shopIn(floor: Unit, stall: number): Unit | null {
    const { room } = this.town.stands.roomIn(floor);
    return stall < 0 ? floor : (room.halls?.stalls[stall]?.unit ?? null);
  }
  /**
   * They point a gun at whoever stands behind the till. From now on nobody sells anything there, and that one called the
   * police. False: it is closed, or they do not stand there.
   */
  begins(by: Guest, floor: Unit, stall: number): boolean {
    const { stands, police } = this.town;
    const shop = this.shopIn(floor, stall);
    if (!shop || by.threat < 2 || by.helpless || by.gone || !hasTill(floor, shop)) return false;
    if (isShut(stands.taken, floor, shop)) return false;
    const { room } = stands.roomIn(floor);
    const p = inUnit(floor, by.hero.x, by.hero.y);
    const own = room.tills.filter((t) => (t.of ?? floor).key === shop.key);
    if (!own.some((t) => Math.hypot(t.pay.a - p.a, t.pay.b - p.b) < NEAR)) return false;
    this.busy.set(by, { shop, floor, since: this.town.now });
    this.shuts(shutKey(shop), shop);
    police.heldUp(by, ...onMapOf(floor, room.door, -1.5));
    return true;
  }
  /** Whether they hold up this shop at this moment, by its name. */
  isBusy(by: Guest, key: string): boolean {
    return this.busy.get(by)?.shop.key === key;
  }
  /** They let go, or it is empty: `part` of what was in there is theirs. How many dollars that is. */
  ends(by: Guest, part: number): { shop: Unit; much: number } | null {
    const own = this.busy.get(by);
    this.busy.delete(by);
    if (!own || by.helpless || by.gone) return null;
    const { town } = this;
    const { shop, floor, since } = own;
    // Nobody is faster than two of them. A slow connection makes it look a bit faster than it was.
    const most = (town.now - since + 1) / HELPED;
    const much = Math.round(tillOf(town.flow.city, shop) * Math.max(0, Math.min(1, part, most)));
    // Everybody in a mall hears it. Who was busy at another till can still finish that.
    if (floor.mall) this.shuts(mallKey(floor), floor);
    if (much <= 0) return null;
    town.earn(by, much, by.hero.x, by.hero.y);
    return { shop, much };
  }
  private shuts(key: string, { x, y }: Unit) {
    this.town.stands.take(key, x, y);
    this.opens.set(key, { at: this.town.now + REOPENS, x, y });
  }
  /** A save says that this was closed. When that was it does not know. */
  wasShut(key: string, x: number, y: number) {
    if (key.startsWith("shut:")) this.opens.set(key, { at: this.town.now + REOPENS, x, y });
  }

  step(dt: number) {
    const { town } = this;
    for (const by of this.busy.keys()) {
      if (!town.guests.includes(by) || by.shop === 0) this.busy.delete(by);
    }
    this.rests -= dt;
    // With days the city is whole again every morning.
    if (this.rests > 0 || town.jobs.quota !== null) return;
    this.rests = 1;
    for (const [key, { at, x, y }] of this.opens) {
      if (town.now < at) continue;
      this.opens.delete(key);
      town.stands.gone(`back:${key}`, x, y);
    }
  }
}
