/**
 * Where the jobs of a hit list are (rows 110, 129, 133 and 143): a parked car, a door with a parcel, a pier or a shop, somewhere
 * on an island. And what became of the car or the shop since. Only the owner's device does this. The rules are in
 * `play/hitlist.ts`.
 */
import { isBoat } from "../drive/vehicles";
import { drivable } from "../map/farislands";
import { NONE, threatOf } from "../people/arms";
import { carOf } from "../play/guest";
import {
  A_DAY,
  aimOf,
  type Facts,
  type Hit,
  type HitKind,
  type HitList,
  MOST_AIMS,
  paysOf,
  picksOf,
  ROUTES,
  TEXTS,
  timeFor,
} from "../play/hitlist";
import { hasTill, isShut } from "../play/holdups";
import { beforeDoor } from "../play/indoors/doors";
import type { Kerb } from "../play/kerb";
import type { Loose } from "../play/loose";
import { Sailing } from "../play/sailing";
import { Streets } from "../play/streets";
import { MODELS } from "../play/wanted";
import { sortOf } from "../shops/sorts";
import type { Unit } from "../shops/unit";
import { unitsOf } from "../shops/units";
import type { LiveCity } from "./city";
import type { Visitor } from "./visitor";

type Dice = () => number;
/** All boats at a pier, and the water between them. There is another town after every night. */
interface Water {
  of: LiveCity["town"];
  all: { k: Kerb; island: string }[];
  sea: Sailing;
}
/** How often it looks for a good spot before it gives up, and for a way over the water, which takes longer. */
const [TRIES, CROSSINGS] = [120, 6] as const;
/** How big a part of the lists has its last job on another island, when there is one. */
const ABROAD = 0.4;
/** A car stands still on the map until it is this far from there, and a parcel lies this far from anything else. In metres. */
const [MOVED, CLEAR] = [4, 5] as const;
/** What the shops are that sell something else than coffee, and the jobs for which it matters how much the police want them. */
const LEAF = "Coffee shop, the other kind";
const HOT: ReadonlySet<HitKind> = new Set<HitKind>(["escape", "supply"]);

const round = (x: number, y: number) => [Math.round(x), Math.round(y)] as const;
const between = (a: { x: number; y: number }, x: number, y: number) => Math.hypot(a.x - x, a.y - y);

export class Aims {
  /** The cars somebody is after, by what they are called, also right after one was destroyed. */
  private readonly cars = new Map<string, Loose>();
  private streets: { of: LiveCity["city"]; all: Streets } | null = null;
  private known: Water | null = null;

  constructor(private readonly live: LiveCity) {}

  /**
   * A list for somebody, for one day. `from`: where they begin it. `others`: those of everybody else, so nobody is after the
   * same thing.
   */
  list(
    v: Visitor,
    nr: number,
    from: { x: number; y: number },
    others: readonly Hit[],
    police: boolean,
    dice: Dice,
  ): HitList {
    // Without the ones that have no road: those come last.
    const islands = drivable(this.live.city);
    const at = this.islandAt(from.x, from.y);
    const home = at < islands.length ? at : 0;
    const can = (kind: HitKind) => {
      if (kind === "store") return hasGun(v);
      if (kind === "boat") return this.water.all.length > 1;
      // Without any police there is nothing to it.
      if (kind === "supply") return police && this.leafShops(home).length > 0;
      return police || kind !== "escape";
    };
    const kinds = picksOf(can, dice);
    const hits: Hit[] = [];
    for (const [i, kind] of kinds.entries()) {
      // Most of them are on the island where they begin, and sometimes the last one is not (rows 129 and 143).
      const abroad = i === A_DAY - 1 && islands.length > 1 && dice() < ABROAD;
      const other = (home + 1 + Math.floor(dice() * (islands.length - 1))) % islands.length;
      const known = [...others, ...hits];
      const island = abroad ? other : home;
      const hit = this.find(kind, island, known, dice) ?? this.find("parcel", home, known, dice);
      if (hit) hits.push(hit);
    }
    return { nr, hits };
  }
  /** Another one of the same kind, or else a parcel (row 135). Null: not now. */
  again({ kind }: Hit, v: Visitor, known: readonly Hit[], dice: Dice): Hit | null {
    const island = this.islandAt(v.hero.x, v.hero.y);
    return this.find(kind, island, known, dice) ?? this.find("parcel", island, known, dice);
  }

  private islandAt(x: number, y: number): number {
    const { finder } = this.live.flow;
    for (const r of [60, 200, 600]) {
      const [near] = [...finder.housesIn(x - r, y - r, x + r, y + r)].sort(
        (a, b) => between(a, x, y) - between(b, x, y),
      );
      if (near) return near.island;
    }
    return 0;
  }

  private find(kind: HitKind, island: number, known: readonly Hit[], dice: Dice): Hit | null {
    const text = Math.floor(dice() * TEXTS[kind]);
    const base = { kind, text, state: "open", until: 0 } as const;
    if (kind === "escape") return { ...base, pays: paysOf(kind, dice()), x: 0, y: 0 };
    if (kind === "wreck") return this.car(base, island, known, dice);
    if (kind === "store") return this.shop(base, island, known, dice);
    if (kind === "supply") return this.supply(base, island, known, dice);
    return kind === "boat" ? this.crossing(base, island, dice) : this.errand(base, island, dice);
  }
  /** Per island: every coffee shop of the other kind on the street. Looked up once for a city. */
  private leaves: { of: LiveCity["city"]; all: Map<number, Unit[]> } | null = null;
  private leafShops(island: number): readonly Unit[] {
    const { live } = this;
    if (this.leaves?.of !== live.city) this.leaves = { of: live.city, all: new Map() };
    const { all } = this.leaves;
    const own =
      all.get(island) ??
      live
        .housesOn(island)
        .flatMap((h) => unitsOf(live.city, h))
        .filter((u) => !u.mall && sortOf(u) === LEAF);
    all.set(island, own);
    return own;
  }
  /** Out of a house somewhere, to the door of such a shop. */
  private supply(base: Base, island: number, known: readonly Hit[], dice: Dice): Hit | null {
    const { live } = this;
    const shops = this.leafShops(island).filter(
      (u) => !known.some((h) => h.key === u.key) && !live.town.stands.isScorched(u.house),
    );
    const shop = shops[Math.floor(dice() * shops.length)];
    if (!shop) return null;
    const own = this.errand(base, island, dice, beforeDoor(shop));
    return own && { ...own, name: shop.title.name, key: shop.key };
  }
  private car(base: Base, island: number, known: readonly Hit[], dice: Dice): Hit | null {
    const { live } = this;
    const free = Array.from({ length: MOST_AIMS }, (_, n) => aimOf(n)).find(
      (key) => !known.some((h) => h.key === key),
    );
    // Not one that somebody pays much more for.
    const { cars } = live.town.dealers.wanted;
    const models = MODELS.filter((m) => !cars.some((c) => c.name === m.name));
    const model = models[Math.floor(dice() * models.length)];
    if (!free || !model) return null;
    // One of before that nobody wants any more.
    for (const c of live.town.loose.filter((o) => o.from === free)) live.town.remove(c);
    const spot = live.parks(free, model.name, island, dice);
    if (!spot) return null;
    const [x, y] = round(spot.x, spot.y);
    const own = { name: model.name, key: free, colour: spot.colour };
    return { ...base, pays: paysOf("wreck", dice()), x, y, ...own };
  }
  private shop(base: Base, island: number, known: readonly Hit[], dice: Dice): Hit | null {
    const { live } = this;
    const houses = live.housesOn(island);
    for (let n = 0; n < TRIES * 2 && houses.length > 0; n++) {
      const house = houses[Math.floor(dice() * houses.length)] as (typeof houses)[number];
      const units = unitsOf(live.city, house).filter(
        (u) => !u.mall && hasTill(u, u) && !known.some((h) => h.key === u.key) && !this.closed(u),
      );
      const unit = units[Math.floor(dice() * units.length)];
      if (!unit || live.town.stands.isScorched(house)) continue;
      const door = beforeDoor(unit);
      const [x, y] = round(door.x, door.y);
      const own = { name: unit.title.name, key: unit.key };
      return { ...base, pays: paysOf("store", dice()), x, y, ...own };
    }
    return null;
  }
  /** From one door to another one, along the streets. `goal`: to this one, and then there is no clock. */
  private errand(
    base: Base,
    island: number,
    dice: Dice,
    goal: { x: number; y: number } | null = null,
  ): Hit | null {
    const { live } = this;
    const houses = live.housesOn(island);
    const somewhere = () => {
      const h = houses[Math.floor(dice() * houses.length)];
      return h && live.town.ground.pavement(h.x, h.y);
    };
    if (this.streets?.of !== live.city) {
      this.streets = { of: live.city, all: new Streets(live.city) };
    }
    const what = goal ? "supply" : "parcel";
    const [least, most] = ROUTES[what];
    let from = somewhere();
    // Not on top of a first aid kit.
    for (let n = 0; n < 9 && from && !live.town.supplies.isFree(from.x, from.y, CLEAR); n++) {
      from = somewhere();
    }
    for (let n = 0; n < TRIES; n++) {
      // When it is known where it goes, another beginning may fit.
      if (goal && n > 0) from = somewhere();
      const to = goal ?? somewhere();
      if (!from || !to) break;
      const far = between(from, to.x, to.y);
      if (far < least || far > most) continue;
      const way = this.streets.all.to(to.x, to.y, true)?.from(from.x, from.y);
      // Rather another one than one that goes all the way round.
      const long = way ? lengthOf(way) : Infinity;
      if (long > most * 2) continue;
      const [[x, y], end] = [round(from.x, from.y), round(to.x, to.y)];
      const pays = paysOf(what, (long - least) / (most * 1.4 - least));
      return { ...base, pays, x, y, to: end, ...(!goal && { seconds: timeFor(long) }) };
    }
    return null;
  }
  /** Every boat at a pier that somebody can step into, the island it lies at, and the water between them. */
  private get water(): Water {
    const { town, flow } = this.live;
    if (this.known?.of !== town) {
      const all = town.stands.moored.flatMap((k) => {
        const at = town.berth(k);
        const area = at && flow.finder.areaAt(at.x, at.y, true);
        return area ? [{ k, island: area.island }] : [];
      });
      const sea = new Sailing((x, y) => town.ground.at(x, y, true).water);
      this.known = { of: town, all, sea };
    }
    return this.known;
  }
  /** From a pier to another one, and that is on another island when there is one in reach. */
  private crossing(base: Base, island: number, dice: Dice): Hit | null {
    const { town, city } = this.live;
    const here = city.islands[island]?.name;
    const [least, most] = ROUTES.boat;
    const { all: boats, sea } = this.water;
    const free = boats.filter((b) => !town.stands.taken.has(b.k.key));
    const starts = free.filter((b) => b.island === here);
    const all = starts.length > 0 ? starts : free;
    for (let n = 0; n < CROSSINGS && all.length > 0; n++) {
      const from = all[Math.floor(dice() * all.length)] as (typeof all)[number];
      const at = town.berth(from.k);
      const reach = boats.filter(({ k }) => {
        const far = between(from.k, k.x, k.y);
        return far > least && far < most;
      });
      const abroad = reach.filter((b) => b.island !== from.island);
      const goals = abroad.length > 0 ? abroad : reach;
      const to = goals[Math.floor(dice() * goals.length)];
      if (!at || !to) continue;
      // Not every water leads to every other one, and round an island it is much further than it looks.
      const long = sea.between([from.k.x, from.k.y], [to.k.x, to.k.y], most * 1.6);
      if (long === null) continue;
      const [[x, y], goal] = [round(at.x, at.y), round(to.k.x, to.k.y)];
      return { ...base, pays: paysOf("boat", (long - least) / (most - least)), x, y, to: goal };
    }
    return null;
  }

  // --- What became of it ---

  private closed(u: Unit): boolean {
    return isShut(this.live.town.stands.taken, u, u);
  }
  /** `whole`: also whether that house burned, which takes longer to find out. */
  private fate(hit: Hit, v: Visitor, whole: boolean): Facts["fate"] {
    const { town, robbed } = this.live;
    const { kind, key = "" } = hit;
    if (kind === "store") {
      if (robbed.some((r) => r.by === v && r.key === key && r.most)) return "mine";
      if (town.systems.holdups.isBusy(v, key)) return "there";
      if (town.stands.taken.has(`shut:${key}`)) return "gone";
      const [island = 0, index = 0] = key.split(":").map(Number);
      const house = whole && this.live.housesOn(island).find((h) => h.index === index);
      return house && town.stands.isScorched(house) ? "gone" : "there";
    }
    if (kind !== "wreck") return "there";
    const here = town.known.get(key);
    const car = here ?? this.cars.get(key);
    if (!car) return "gone";
    this.cars.set(key, car);
    const sunk = !here && town.ground.at(car.x, car.y).water;
    if (car.damage < 100 && !sunk) return here ? "there" : "gone";
    // Alone in the city it was you, as with everything else that breaks.
    const mine = car.by === v || (car.by === null && town.guests.length === 1);
    this.cars.delete(key);
    return mine ? "mine" : "gone";
  }
  /** What there is to know about somebody and this job now. */
  facts(hit: Hit, v: Visitor, whole: boolean): Facts {
    const { hero } = v;
    const car = carOf(hero);
    const { x, y } = car ?? hero;
    return {
      ...{ x, y, v: car ? Math.hypot(car.vx, car.vy) : hero.v },
      high: Math.abs(car?.h ?? hero.h) > 1.5,
      boat: car !== null && isBoat(car),
      // Their own, and not that of a friend they sit with. Stepping out of that car would be an escape.
      heat: HOT.has(hit.kind) ? this.live.town.police.fileOf(v).heat : 0,
      out: v.helpless || v.law.cuffs || v.fell || v.pose === null,
      fate: this.fate(hit, v, whole),
    };
  }
  /** The same job, with the car where it stands now: somebody can drive it away. */
  follow(hit: Hit): Hit {
    const car = hit.kind === "wreck" ? this.cars.get(hit.key ?? "") : undefined;
    if (!car || Math.hypot(car.vx, car.vy) > 0.5 || between(car, hit.x, hit.y) < MOVED) return hit;
    const [x, y] = round(car.x, car.y);
    return { ...hit, x, y };
  }
}
type Base = Pick<Hit, "kind" | "text" | "state" | "until">;

/** Metres along a way of x and y in pairs. */
function lengthOf(way: readonly number[]): number {
  let sum = 0;
  for (let i = 2; i + 1 < way.length; i += 2) {
    const [x, y] = [way[i] as number, way[i + 1] as number];
    sum += Math.hypot(x - (way[i - 2] as number), y - (way[i - 1] as number));
  }
  return sum;
}
/** They have something to shoot with, so they can hold up a shop (row 110). */
const hasGun = ({ gear }: Visitor): boolean =>
  gear.some((bullets, n) => bullets !== NONE && threatOf(n) >= 2);
