/**
 * Somebody and the shops they go into: which one they are in, what they can buy there, the floors of a mall
 * and the rooms of a hotel. Also the food carts outside. How they walk is in `world.ts`. No screen.
 */
import type { Watched } from "../casino/eyes";
import { levelAt } from "../casino/house";
import { besideStool, type Place, placesOf } from "../casino/seats";
import type { TableView } from "../casino/table";
import { STEP } from "../drive/car";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import type { House } from "../map/finder";
import { ZONE_LABELS } from "../map/settings";
import { inStation } from "../map/stations";
import { armOf, type Gear, numberOfArm } from "../people/arms";
import {
  cureOf,
  type Friend,
  FULL,
  Health,
  mealOf,
  PATCH_PRICE,
  PATCH_TIME,
} from "../people/health";
import { banksOf } from "../shops/bank";
import { type Cart, cartSize } from "../shops/carts";
import { type Bed, civicDoor, civicsOf } from "../shops/civic";
import type { CivicPlan } from "../shops/civicsite";
import type { Company } from "../shops/company";
import {
  arrivesAt,
  bayAt,
  denDoor,
  densOf,
  inBay,
  isAtBoard,
  isAtControl,
  isAtGo,
  isAtPig,
  UPGRADES_TILL,
} from "../shops/den";
import type { Find } from "../shops/finds";
import { floorAt, levelsOf, roomOf, towerOf } from "../shops/floors";
import { type Lock, lootKey } from "../shops/hotel";
import { Inside, type Opened } from "../shops/inside";
import type { Effect, Goods } from "../shops/kind";
import { type Stall, stallAt } from "../shops/kiosks";
import { doorOf, type Stand } from "../shops/layout";
import { LIFT, type Lift } from "../shops/mall";
import type { Foe } from "../shops/nerves";
import { withUse } from "../shops/odds";
import { stuffKey } from "../shops/pieces";
import { sortOf } from "../shops/sorts";
import { onMapOf, type Unit, unitsOf } from "../shops/units";
import type { UpId } from "../shops/upids";
import type { Buyer } from "../shops/uses";
import { warehousesOf } from "../shops/warehouse";
import { type Fitting, OWN, SHADES, shadeOf, wornAs } from "../shops/wear";
import { AT_LOCK, AT_ROOM, type Haul, lootText, PICKS, SEARCHES, searchSpot } from "./burglary";
import type { Concourse } from "./concourse";
import { feels, isTooMuch, oneMore } from "./drink";
import { dealsAt, goodsAt, type LeftCar, leftBehind } from "./garage";
import { type Giver, TALKS } from "./givers";
import { carOf, type Guest, type Hero } from "./guest";
import type { Goal } from "./guide";
import { APART } from "./height";
import type { Hit } from "./hitlist";
import { isShut } from "./holdups";
import type { JobId } from "./jobs";
import { noLaw } from "./law";
import type { Loose } from "./loose";
import type { Nearby } from "./nearby";
import { Samples } from "./samples";
import { boxAhead, entryOf, type Muzzle } from "./shots";
import type { Whereabouts } from "./signpost";
import { isWeapon } from "./supplies";
import type { Town } from "./town";
import type { Travels } from "./travel";
import { holdsOf, isShared, noOwn, type OwnSteps, upgradesFor } from "./upgrades";
import type { WantedCar } from "./wanted";

/** From how far a shop is furnished, and how many stay so. */
const [NEAR_DOOR, MOST_SHOPS] = [24, 16];
/** Metres to a shop that somebody drove into, from which it opens up for whoever is outside. A bit more before it closes again. */
const [NEAR_HOLE, FAR_HOLE] = [7, 9];
/** Steps between two looks at what somebody aims into, and seconds that such a shop stays open after that. */
const [GLANCES, STAYS_OPEN] = [4, 0.6];
/** Metres from the walls of a shop where everybody in there hears a shot on the street, and steps between two looks at fire. */
const [HEARD, SMELLS] = [10, 20];
/** Seconds against a locked door before it gives way. */
const KICK = 0.8;
/** What you have in your pocket when you begin. */
const POCKET = 250;
/** Seconds a coffee works. */
const AWAKE = 60;
/** Seconds that a button waits when something else is for sale on it all of a sudden. */
const REACH = 1;
const LATER = { soon: true } as const;
/** Seconds they are told that a door stays shut for them. */
const REFUSED = 2.5;
/** Seconds after which somebody who woke up can get out of bed, so a thumb that is still down does not do that. */
const DROWSY = 0.8;
/** How close to a bed or a desk of a hospital they have to be, in metres. */
const CARE = 1.1;
/** How close to a stall in a station, in metres. */
const AT_STALL = 1.8;
/** How close to the chain of a big door. */
const CHAIN = 1.3;
/** How close to a stool to sit down, and seconds without any word from the machine before they get up again. */
const [STOOL, NOBODY] = [1.25, 3];
/** Metres per second with which somebody is thrown out of a casino, and for how many seconds they are told why. */
const [FLUNG, TOLD_WHY] = [7.5, 6];
const PATCHED: Goods = { name: "Patched up", price: PATCH_PRICE, does: "patch" };
/** The building of a floor, without the number of the floor. */
const hotelKey = (floor: string) => floor.slice(0, floor.lastIndexOf(":"));
/** What a gun shop sells that also lies on the street. */
type Arms = Extract<Effect, Find>;
const isArms = (does: Effect): does is Arms => does === "bullets" || isWeapon(does);

/**
 * Why somebody gets nothing here: they cheated in there, it is night and they are in a safehouse, or this shop was held up
 * today. `wary`: they are in a bank, but no teller takes their cash with the police behind them.
 */
export type Because = "cheat" | "night" | "shut" | "wary";
/** A door of a hotel that they can pick, or a room that they can go through. */
export interface Break {
  shop: Inside;
  lock: Lock;
  what: "lock" | "room";
}

export abstract class Indoors {
  abstract readonly hero: Hero;
  /** The time on the clock of the timetable, the same for everybody in a room. */
  abstract time: number;
  /** Going by public transport. `travels.now` says where, when they do. */
  abstract readonly travels: Travels | null;
  /** They get something of the street or of a gun shop. False when they have no use for it. */
  abstract finds(what: Find): boolean;
  /** Whether this gun is theirs. */
  abstract has(what: Find): boolean;
  /** Something the police in a station do not like. */
  abstract offends(inside: Inside, person: number | null): void;
  /** Who they are for the people of a shop. */
  abstract foeIn(place: Inside): Foe;
  /** The other players, as they are on this page. Who shows the world sets it. */
  friends: readonly Friend[] = [];
  readonly near: Nearby;
  readonly vitals = new Health();
  private steps: OwnSteps = noOwn();
  /** What they had made better about themselves in a safehouse. */
  get ups(): OwnSteps {
    return this.steps;
  }
  set ups(steps: OwnSteps) {
    this.steps = steps;
    [this.vitals.tough, this.vitals.thick] = [holdsOf(steps.body), holdsOf(steps.vest)];
  }
  score = POCKET;
  /** How much the picture shakes. */
  shake = 0;
  /** The shop they are in, and those close by that are ready. */
  inside: Inside | null = null;
  readonly shops = new Map<string, Inside>();
  /** The station they are in: on a platform, in a hall or on the stairs. */
  get hall(): Concourse | null {
    return this.inside ? null : (this.travels?.hall ?? null);
  }
  /** Who is around them in a shop or in a station. Null on the street. */
  get company(): Company | null {
    return this.inside ?? this.hall;
  }
  /** In a train, a tram or a bus. */
  get aboard(): boolean {
    return this.travels?.now?.kind === "ride";
  }
  /** What they bought. Some of it can be seen or felt at once, the rest is carried along. */
  readonly bag: string[] = [];
  readonly style = {
    ...{ top: null as Rgb | null, legs: null as Rgb | null, hair: null as Rgb | null, shoes: 1 },
    // When the coffee stops working, and when they are sober again.
    ...{ awake: 0, sober: 0 },
  };
  /** How many drinks they still feel, from 0 to 3: see `drink.ts`. */
  get drinks(): number {
    return feels(this.style.sober, this.town.now);
  }
  /** One too many: they fall over. */
  protected abstract topples(): void;
  /** In a room: the colour the others know them by, as long as they buy nothing else to wear. */
  colour: Rgb | null = null;
  /** The car they drove last. */
  protected last: Loose | null = null;

  constructor(readonly town: Town) {
    this.near = town.stands.watch();
  }
  protected get flow() {
    return this.town.flow;
  }

  // --- Shops ---

  /** Furnishes the closest shop that is not ready yet. One at a time, so no picture waits for it. */
  protected openShops() {
    const { x, y } = this.hero;
    let [best, least] = [null as Unit | null, NEAR_DOOR];
    for (const u of this.near.doors) {
      if (this.shops.has(u.key)) continue;
      const far = doorTo(u, x, y);
      if (far < least) [best, least] = [u, far];
    }
    if (!best) return;
    if (this.shops.size >= MOST_SHOPS) {
      // Only for one that is really closer, or two of them would keep on taking turns.
      const away = [...this.shops.values()]
        .filter((s) => s !== this.inside)
        .sort((a, b) => doorTo(b.unit, x, y) - doorTo(a.unit, x, y))[0];
      if (!away || doorTo(away.unit, x, y) < least + 4) return;
      this.shops.delete(away.unit.key);
    }
    this.furnish(best);
  }
  private furnish(unit: Unit): Inside {
    const { stands } = this.town;
    const inside = new Inside(unit, stands.roomIn(unit).room, stands.taken);
    for (const [key, how] of this.keys) {
      const [floor, number] = key.split("#");
      if (floor === unit.key) inside.opened.set(Number(number), how);
    }
    this.shops.set(unit.key, inside);
    this.town.opens(inside);
    return inside;
  }
  /** Everybody in the shop with this number, when it is ready here: for the glass of an explosion. */
  knows(shop: number): Inside | null {
    return [...this.shops.values()].find((s) => s.id === shop) ?? null;
  }

  protected shopAt(x: number, y: number): Inside | null {
    const { inside } = this;
    // The floors of a mall lie above each other: you stay on yours.
    if (inside?.holds(inside.toRoom(x, y))) return inside;
    for (const s of this.shops.values()) {
      const { mall } = s.unit;
      const p = s.toRoom(x, y);
      // A safehouse goes on below the street and the houses beside it, so only its door leads into it.
      if (!mall?.level && (mall?.den ? s.isInDoor(p) : s.holds(p))) return s;
    }
    return null;
  }

  // --- A shop that somebody drove into: see docs/crime-or-die/driving-in.md ---

  /**
   * The closest one, for whoever is outside or in there in a car. It is a part of the street now, so they see who is in it,
   * and can hit them. Or one that they aim a gun into from the street, through a window or a door (feedback 284 and 285).
   * Null: there is none here, or they are in a shop themselves.
   */
  hole: Inside | null = null;
  /** Shops that somebody drove into, and where everybody heard that already. */
  private readonly broken = new WeakSet<Inside>();
  /** Looks for it, and lets everybody in there live on. */
  protected peep() {
    const { hero, inside, town, hole } = this;
    const away = inside || this.hall || this.aboard || hero.h < -APART;
    const near = (far: number) => town.stands.openAt(hero.x, hero.y, far);
    // With their car in one it is that one, wherever they aim.
    const unit = away
      ? null
      : (near(0) ?? this.looksInto() ?? near(hole?.open ? FAR_HOLE : NEAR_HOLE));
    this.hole = unit ? (this.shops.get(unit.key) ?? this.furnish(unit)) : null;
    this.smells();
    for (const s of this.shops.values()) {
      if (s === inside) this.letsOut(s);
      // In the one they look into life goes on, and wherever people still run.
      if (s === inside || (s !== this.hole && s.comings.stirred <= 0)) continue;
      s.step(STEP, null, this.time, this.flow.hour);
      this.letsOut(s);
    }
    const shop = inside ?? this.hole;
    // Whatever breaks in there, who stands beside it notices. Nobody calls the police for that.
    const news = shop?.news() ?? [];
    // Unless it is the wall or the front: then somebody drives in, and the whole shop hears that.
    const [first] = news;
    if (shop && first) {
      const fresh = shop.open && !this.broken.has(shop);
      const crash = fresh || news.some((p) => p.outer && p.wall && !p.pane);
      if (fresh) this.broken.add(shop);
      const at = { a: (first.a0 + first.a1) / 2, b: (first.b0 + first.b1) / 2 };
      shop.panic(at, crash ? "shot" : "blow", null, crash ? "calls" : "runs");
    }
    this.makesRoom();
  }

  // --- When something bangs or burns (feedback 342) ---

  /** Whoever went out of a door is on the street now. */
  private letsOut(s: Inside) {
    for (const l of s.leavers()) this.town.leaves(this.self, s, l);
  }
  /** Something bangs on the street there. Whoever is in a shop close by hears it, and in the one they aim into. */
  booms(x: number, y: number, reach = HEARD, what: "shot" | "blast" = "shot") {
    for (const s of this.shops.values()) {
      const { mall } = s.unit;
      if (mall?.den || (mall?.level ?? 0) !== 0) continue;
      const at = s.toRoom(x, y);
      const { wide, deep } = s.room;
      const off = Math.hypot(
        at.a - Math.max(0, Math.min(wide, at.a)),
        at.b - Math.max(0, Math.min(deep, at.b)),
      );
      // Where they are themselves it has to be right before the window.
      if (s === this.inside ? off < reach / 2 : off < reach || s === this.hole) s.panic(at, what);
    }
  }
  /** Everybody runs out of this shop because of somebody there, as another page saw it. */
  hearsOf(shop: number, x: number, y: number) {
    const s = this.knows(shop);
    if (!s) return;
    // Here they see it happen. And everywhere else it did already, when they look.
    if ((s === this.inside || s === this.hole) && s.comings.stirred <= 0) s.panic(s.toRoom(x, y));
    else s.comings.empties();
  }
  private smelled = 0;
  /** Fire on the floor of a shop that they are not in themselves. Of the one they are in, see `smoulder`. */
  private smells() {
    if (++this.smelled % SMELLS !== 0) return;
    for (const f of this.town.flames) {
      if (f.behind) continue;
      for (const s of this.shops.values()) {
        const { mall } = s.unit;
        if (s === this.inside || mall?.den || !s.covers(f.x, f.y)) continue;
        if (f.shop === s.id || (f.shop === 0 && (mall?.level ?? 0) === 0)) {
          s.panic(s.toRoom(f.x, f.y), "fire");
        }
      }
    }
  }

  /** Where they aim a gun from now, which way, and how far it shoots. */
  protected abstract readonly barrel: (Muzzle & { reach: number }) | null;
  /** The shop they aim into, until when it stays open after that, and in how many steps they look again. */
  private aimed: { unit: Unit; until: number } | null = null;
  private glance = 0;
  /** Not in every step: a gun goes past ten shops in a second. */
  private looksInto(): Unit | null {
    const { barrel, town } = this;
    const { now } = town;
    if (barrel && this.glance-- <= 0) {
      this.glance = GLANCES;
      let [best, least] = [null as Unit | null, barrel.reach];
      for (const u of this.near.doors) {
        // Nobody looks into a safehouse from the street.
        if (u.mall?.den || (u.mall?.level ?? 0) !== 0) continue;
        const far = entryOf(u, town.stands.roomIn(u).pieces, town.stands.taken, barrel, least);
        if (far !== null) [best, least] = [u, far];
      }
      const [c, s] = [Math.cos(barrel.dir), Math.sin(barrel.dir)];
      // Not through the corner of another house.
      const wall = this.near.wallsAt(barrel.h).some((w) => {
        const far = w.low || w.bar ? null : boxAhead(w, barrel.x, barrel.y, c, s);
        return far !== null && far < least - 1;
      });
      if (best && !wall) this.aimed = { unit: best, until: now + STAYS_OPEN };
    }
    if (this.aimed && this.aimed.until < now) this.aimed = null;
    return this.aimed?.unit ?? null;
  }

  // --- Shop windows ---

  /**
   * Something hits a spot, from inside or from the street: every shop window within `reach` metres of it breaks.
   * `vx, vy`: which way the glass flies. How many panes that were.
   */
  cracks(x: number, y: number, reach: number, vx: number, vy: number): number {
    // What happens in a station stays there.
    if (this.hall) return 0;
    let count = 0;
    // The floors of a mall lie above each other: only the one they are on counts.
    const { inside, hole } = this;
    const shops = [...this.shops.values()].filter((s) => {
      return s === inside || s === hole || !s.unit.mall;
    });
    for (const shop of shops) {
      for (const { pane, at } of shop.panesNear(shop.toRoom(x, y), reach)) {
        const [px, py] = shop.toMap(at.a, at.b);
        this.town.tearDown(shop.paneKey(pane), px, py, vx, vy, "glass");
        count++;
        shop.panic(at, "blow", shop === inside ? this.foeIn(shop) : null, "runs");
      }
    }
    return count;
  }

  // --- Hotels ---

  /** Rooms they rented or broke into: the floor and the number, for as long as they play. */
  private readonly keys = new Map<string, Opened>();
  /** The room they rented last. */
  private rented: { house: string; floor: number; number: number } | null = null;
  /** How long they have been pushing against a locked door. */
  protected kick = 0;

  /** A free room of the hotel they stand in, on any floor. */
  private rent(): boolean {
    const { mall, key } = this.inside?.unit ?? {};
    if (!mall?.hotel || !key) return false;
    const floors = levelsOf(mall);
    const rooms = floors.flatMap((u, floor) =>
      (roomOf(u).halls?.locks ?? [])
        .filter((l) => !l.open && !this.keys.has(`${u.key}#${l.number}`))
        .map((l) => ({ floor, number: l.number, key: u.key })),
    );
    const roll = Math.sin(this.town.now * 37.1) * 0.5 + 0.5;
    const one = rooms[Math.floor(roll * rooms.length * 0.999)];
    if (!one) return false;
    this.unlock(one.key, one.number, "key");
    this.rented = { house: hotelKey(key), floor: one.floor, number: one.number };
    return true;
  }
  private unlock(floor: string, number: number, how: Opened) {
    this.keys.set(`${floor}#${number}`, how);
    this.shops.get(floor)?.opened.set(number, how);
  }
  /** Whoever keeps walking against a locked door kicks it in. */
  protected force(shop: Inside, da: number, db: number) {
    const { hero } = this;
    const lock = shop.lockAt(shop.toRoom(hero.x, hero.y), da, db);
    this.kick = lock ? this.kick + STEP : 0;
    if (!lock || this.kick < KICK) return;
    this.kick = 0;
    this.opensDoor(shop, lock, "kicked");
    this.shake = Math.max(this.shake, 0.35);
  }
  /** Without a key. In a room the owner's device tells the others, and whoever sits at the desk. */
  protected opensDoor(shop: Inside, { number }: Lock, how: "picked" | "kicked") {
    this.unlock(shop.unit.key, number, how);
    this.town.opensRoom(this.self, shop.unit, number, how === "kicked");
  }

  // --- Breaking into a room of a hotel: see `burglary.ts` ---

  /** What they do there now, for as long as they hold the button, and which part of it is done. */
  breaking: (Break & { part: number }) | null = null;
  /** The locked door they stand before, or the room they are in that nobody went through yet. */
  breakHere(): Break | null {
    const { hero, inside, town } = this;
    if (!inside?.unit.mall?.hotel || hero.down > 0 || hero.z > 0) return null;
    if (this.seat || this.inBed || this.hoist || this.lifting) return null;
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
  protected breaks(holds: boolean): boolean {
    const here = holds ? this.breakHere() : null;
    const { breaking, hero } = this;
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
    if (what === "lock") this.opensDoor(shop, lock, "picked");
    else this.town.searchesRoom(this.self, shop.unit, lock.number);
    return true;
  }
  /** What they found last, in words, and how often that was: for who shows it. */
  haul: { text: string; times: number } | null = null;
  hauled({ what, much, heard }: Haul) {
    this.haul = { text: lootText(what, much, heard), times: (this.haul?.times ?? 0) + 1 };
  }

  /** In the lift: to which floor, and how long the ride takes already. */
  protected hoist: { from: Inside; next: Inside; t: number; long: number } | null = null;
  private floorsHere(): Goods[] {
    const { mall } = this.inside?.unit ?? {};
    if (!mall) return [];
    return Array.from({ length: mall.levels }, (_, k) => k)
      .filter((k) => k !== mall.level)
      .map((k) => ({ name: k === 0 ? "Lobby" : `Floor ${k + 1}`, price: 0, does: "floor" }));
  }
  private goTo(name: string) {
    const from = this.inside;
    const mall = from?.unit.mall;
    if (!from || !mall || this.hoist) return;
    const to = name === "Lobby" ? 0 : Number(name.slice(6)) - 1;
    const unit = levelsOf(mall)[to];
    if (!unit) return;
    const next = this.shops.get(unit.key) ?? this.furnish(unit);
    this.hoist = { from, next, t: 0, long: Math.min(4, 1.2 + Math.abs(to - mall.level) * 0.5) };
  }
  protected hoisted() {
    const { hoist: on, hero } = this;
    if (!on) return;
    on.t += STEP;
    hero.v = 0;
    this.inside = on.t < on.long / 2 ? on.from : on.next;
    if (on.t >= on.long) this.hoist = null;
  }

  // --- Malls ---

  /** By escalator or stairs to another floor. */
  protected ride(from: Inside, lift: Lift) {
    const { mall } = from.unit;
    const unit = mall && floorAt(mall, lift.to);
    if (!unit) return;
    const next = this.shops.get(unit.key) ?? this.furnish(unit);
    // From where they are, and from there to the middle of the steps.
    const p = from.toRoom(this.hero.x, this.hero.y);
    const d = (p.a - lift.a) * lift.da;
    this.lifting = { from, next, lift, d, back: d - 0.05, off: p.b - lift.b };
  }
  /** On an escalator: how many metres along it, how far from its middle, and between which floors. */
  protected lifting: {
    from: Inside;
    next: Inside;
    lift: Lift;
    d: number;
    /** Who walks back to here is off it again. */
    back: number;
    off: number;
  } | null = null;

  /** The steps carry them. They can walk along with it, or back: `own` metres per second that way. */
  protected carry(own: (dx: number, dy: number, stairs: boolean) => number) {
    const { lifting: on, hero } = this;
    if (!on) return;
    const { lift, from, next } = on;
    const long = Math.abs(lift.out.a - lift.a);
    const [dx, dy] = from.wayOnMap(lift.da, lift.db);
    const v = own(dx, dy, Boolean(lift.stairs));
    on.d += ((lift.stairs ? 0 : 1.5) + v) * STEP;
    hero.v = Math.abs(v);
    hero.steps += hero.v * STEP;
    [hero.dx, hero.dy] = v < -0.5 ? [-dx, -dy] : [dx, dy];
    // Halfway the one floor makes place for the other.
    this.inside = on.d < long / 2 ? from : next;
    const a = lift.a + lift.da * Math.min(long, on.d);
    on.off *= Math.exp(-STEP * 3);
    [hero.x, hero.y] = from.toMap(a, lift.b + on.off);
    if (on.d <= on.back || on.d >= long) this.lifting = null;
  }
  /** On an escalator: how high above the floor they are, and how much light is left between two floors. */
  get between(): { up: number; light: number } | null {
    const { lifting: on, hoist } = this;
    if (hoist) return { up: 0, light: Math.min(1, 0.1 + Math.abs(hoist.t / hoist.long - 0.5) * 3) };
    if (!on) return null;
    const part = Math.max(0, on.d / Math.abs(on.lift.out.a - on.lift.a));
    const way = on.lift.to > (on.from.unit.mall?.level ?? 0) ? 1 : -1;
    const up = way * LIFT.high * (part < 0.5 ? part : part - 1);
    return { up: Math.max(0, up), light: Math.min(1, 0.12 + Math.abs(part - 0.5) * 3.2) };
  }

  // --- Buying ---

  /** Where they are, for the label that says so. */
  whereabouts(): Whereabouts {
    const { inside, hero } = this;
    const at = inside?.toRoom(hero.x, hero.y);
    const unit = at && inside?.shopAt(at);
    const place = unit && this.place();
    const area = this.flow.finder.areaAt(hero.x, hero.y);
    const name = at && inside ? inside.placeAt(at) : null;
    // A corridor and stairs are only the way to a room.
    const room = name && !/^(Corridor|Stairs)/.test(name) ? name : null;
    return {
      shop: place ? { ...place, sort: sortOf(unit), room } : null,
      area: area && { ...area, zone: ZONE_LABELS[area.zone] },
      hidden: Boolean(this.travels?.now),
    };
  }
  /** What the shop or cart is called where they are. */
  place(): { name: string; slogan: string } | null {
    const { inside, hero, rented } = this;
    if (inside) {
      const { title, key, mall } = inside.shopAt(inside.toRoom(hero.x, hero.y));
      if (!mall?.hotel || !rented || rented.house !== hotelKey(key)) return title;
      const floor = rented.floor === mall.level ? "this floor" : `floor ${rented.floor + 1}`;
      return { name: title.name, slogan: `Your room is ${rented.number}, on ${floor}` };
    }
    return this.vendor();
  }

  /** Who sells something out here: at a food cart, or in a stall of a station. */
  private vendor(): Stall | null {
    const { hero, travels } = this;
    const { now } = travels ?? {};
    if (now?.kind !== "station") return this.cart()?.vendor ?? null;
    if (hero.down > 0 || this.inside) return null;
    const near = now.walk.things(hero.x, hero.y, now.at.z, AT_STALL);
    const kiosk = near.find((t) => t.kind === "kiosk");
    return kiosk
      ? stallAt(kiosk.station, kiosk, inStation(kiosk.station, hero.x, hero.y)[0])
      : null;
  }
  /** The food cart they stand at. */
  cart(): Cart | null {
    const { hero } = this;
    if (carOf(hero) || hero.down > 0 || hero.swims) return null;
    if (this.inside || this.travels?.now) return null;
    for (const c of this.near.carts) {
      const [long, wide] = cartSize(c.vendor);
      const [ex, ey] = [hero.x - c.x, hero.y - c.y];
      const a = Math.abs(ex * c.dx + ey * c.dy) - long / 2;
      const b = Math.abs(ey * c.dx - ex * c.dy) - wide / 2;
      if (Math.max(a, b) < 1.5) return c;
    }
    return null;
  }

  /** The car they drove last, as long as it is still there. */
  private get theirs(): Loose | null {
    return this.last && this.town.loose.includes(this.last) ? this.last : null;
  }
  /** What a till knows about them, to say what something does for them (feedback 214). */
  get buyer(): Buyer {
    const { vitals, town, style } = this;
    const { health, armour } = vitals;
    const car = this.theirs?.vehicle.label ?? null;
    return { health, armour, gear: this.gear, carry: town.carry, car, shoes: style.shoes > 1 };
  }
  /** The free bites they had. */
  private readonly samples = new Samples();
  /** Every weapon they have, with its bullets. */
  abstract readonly gear: Gear;
  /** What they can buy from here. */
  offer(): { shop: string; slogan: string; goods: readonly Goods[] } | null {
    const { inside, hero } = this;
    const vendor = this.vendor();
    if (vendor) {
      return { shop: vendor.name, slogan: vendor.slogan, goods: vendor.goods.map(withUse) };
    }
    if (this.hoist || this.inBed || this.seat || hero.down > 0) return null;
    if (inside?.inCabin(inside.toRoom(hero.x, hero.y))) {
      return { shop: "Lift", slogan: "Where to?", goods: this.floorsHere() };
    }
    if (inside && this.canBePatched(inside)) {
      const { name } = inside.unit.title;
      return { shop: name, slogan: `Lie still for ${PATCH_TIME} seconds`, goods: [PATCHED] };
    }
    const at = inside?.toRoom(hero.x, hero.y);
    const { stands, now } = this.town;
    const bite = inside && at && this.samples.offer(inside, at, stands.taken, now);
    if (bite) return { shop: "Free samples", slogan: "One each, please", goods: [bite] };
    const shop = at && (inside?.tillAt(at) ?? inside?.rackAt(at));
    const bay = this.bay();
    if (!shop && bay >= 0 && this.town.garage) {
      const { places, day } = this.town.garage;
      const all = goodsAt(places, bay, day);
      const back = `back ${bay}`;
      if (!all.some((g) => g.gives)) this.offered.delete(back);
      const goods = all.map((g) => {
        const { steps: step, gives } = g;
        // Nobody gives something back with the second of two taps that bought it.
        const soon = gives
          ? this.isNew({ id: back, step: gives }, this.town.now)
          : step !== undefined && this.isNew({ id: `${g.name} ${bay}`, step });
        return { ...g, ...(soon && LATER) };
      });
      return { shop: "Garage", slogan: `Place ${bay + 1} of ${places.length}`, goods };
    }
    if (!shop) return null;
    if (inside && isShut(this.town.stands.taken, inside.unit, shop)) return null;
    const { title, kind } = shop;
    if (kind.id === UPGRADES_TILL) {
      const goods = upgradesFor(this.ups, this.town.shared).map((g) => {
        return { ...g, ...(g.up && this.isNew(g.up) && LATER) };
      });
      return { shop: title.name, slogan: title.slogan, goods };
    }
    const goods = kind.goods.map((odd) => {
      const g = withUse(odd);
      const own = this.forThem(g);
      // What costs nothing never does: whoever has the gun takes what goes in it.
      return g.price === 0 && !own.theirs ? { ...own, price: 0 } : own;
    });
    return { shop: title.name, slogan: title.slogan, goods };
  }
  /** Who has a weapon already gets what goes in it instead, or nothing. */
  private forThem(g: Goods): Goods {
    if (!isWeapon(g.does) || !this.has(g.does)) return g;
    const { again } = armOf(numberOfArm(g.does)).gun ?? {};
    return again ? { ...again, does: g.does } : { ...g, theirs: true };
  }

  /** The step of every upgrade as they saw it for sale last, and since when that is. */
  private readonly offered = new Map<string, { step: number; at: number }>();
  /**
   * Another step of it is for sale since a moment ago, because a friend bought the one before. Whoever reached for that one
   * did not ask for the next, that costs a lot more.
   */
  private isNew(
    { id, step }: { id: string; step: number },
    first = Number.NEGATIVE_INFINITY,
  ): boolean {
    const { now } = this.town;
    const old = this.offered.get(id);
    // The first time they see it nothing changed.
    const at = !old ? first : old.step === step ? old.at : now;
    this.offered.set(id, { step, at });
    return now - at < REACH;
  }
  /** The place in the garage of a safehouse that they stand at, or -1. */
  private bay(): number {
    const { inside, hero } = this;
    if (!inside?.unit.mall?.den) return -1;
    return bayAt(inside.unit, inside.toRoom(hero.x, hero.y));
  }
  /** The cars of the team that stand somewhere in the city. */
  get ownCars(): LeftCar[] {
    return leftBehind(this.town.garage?.places ?? []);
  }
  /** The cars that somebody wants today, and what is not sold yet of those. */
  get wanted(): readonly WantedCar[] {
    return this.town.dealers.wanted.cars.filter((c) => !c.sold);
  }
  /** What is still to do of their own jobs of today. */
  get hits(): readonly Hit[] {
    return this.town.hits.filter((h) => h.state !== "done");
  }
  /** Shows them the way somewhere, with the line on the maps. Null: nobody shows that. */
  lead: ((goal: Goal) => void) | null = null;
  /** Sets their waypoint: a pin on both maps, without a line. */
  mark: ((goal: Goal | null) => void) | null = null;
  /** What they pay for the car they sit in, as it is now. Null: nobody asks for one. */
  get wish(): number | null {
    const car = carOf(this.hero);
    return car && this.town.dealers.wish(car);
  }
  /** Those that stand in the garage are in the way of who walks there. */
  protected keepsCars() {
    const { inside, town } = this;
    if (!inside?.unit.mall?.den) return;
    const { unit } = inside;
    inside.cars = (town.garage?.places ?? []).flatMap((own, k) =>
      own && own.stands !== "out" ? [inBay(unit, k, vehicleOf(own.name))] : [],
    );
  }

  /** What the team has, for who is in a safehouse. Null: here they pay with what they have on them. */
  get team(): number | null {
    return this.safe ? this.town.wallet : null;
  }
  /** What they can pay with here. */
  get funds(): number {
    return this.team ?? this.score;
  }
  /** What they pick the colour of: its place in the list of this till, and its name (feedback 270). */
  private picks: { index: number; name: string } | null = null;
  /** The same for who shows it. Null: nothing, or they walked away from that till. */
  get fitting(): Fitting | null {
    const { picks, style } = this;
    if (!picks) return null;
    const g = this.offer()?.goods[picks.index];
    const worn = g ? wornAs(g.does) : null;
    if (!g || !worn || g.name !== picks.name) {
      this.picks = null;
      return null;
    }
    const own = (worn === "top" ? this.colour : null) ?? OWN[worn];
    return { name: g.name, price: g.price, worn, now: shadeOf(style[worn]), own };
  }
  /** They take it in this colour, by its place in `SHADES`. */
  wears(shade: number): boolean {
    const { picks, fitting } = this;
    if (!picks || !fitting || !SHADES[shade] || shade === fitting.now) return false;
    return this.buy(picks.index, shade);
  }
  /** They do not want it after all. */
  putsBack() {
    this.picks = null;
  }

  /** Buys number so much of the shop they are in. False when they cannot pay for it. `shade`: in which colour they want it. */
  buy(index: number, shade?: number): boolean {
    const wanted = this.offer()?.goods[index];
    if (!wanted || wanted.theirs || wanted.price > this.funds) return false;
    const worn = wornAs(wanted.does);
    // First they pick a colour, and only then they pay.
    this.picks = worn && shade === undefined ? { index, name: wanted.name } : null;
    if (this.picks) return true;
    if (wanted.does === "floor") {
      this.goTo(wanted.name);
      return true;
    }
    if (wanted.soon) return false;
    // In a room the owner's device has the last word about these, and until it said so nothing changes here.
    if (wanted.up && this.town.betters(wanted.up.id, wanted.up.step)) return true;
    if (wanted.does === "garage" || wanted.steps !== undefined) {
      const { places = [], day = false } = this.town.garage ?? {};
      const deal = dealsAt(places, this.bay(), day)[index];
      if (deal) this.town.deals(this.bay(), deal);
      return deal !== undefined;
    }
    if (wanted.does === "room" && !this.rent()) return false;
    if (wanted.does === "patch" && !(this.inside && this.lieDown(this.inside, true))) return false;
    // Nor for a car that is not there.
    const car = this.theirs;
    if ((wanted.does === "paint" || wanted.does === "plates") && !car) return false;
    // Nobody pays for bullets they cannot carry.
    if (isArms(wanted.does) && !this.finds(wanted.does)) return false;
    const { inside } = this;
    const at = inside?.toRoom(this.hero.x, this.hero.y);
    if (inside && at && this.samples.takes(inside, at, this.town.stands.taken, this.town.now)) {
      this.vitals.heal(mealOf(0));
      return true;
    }
    // What costs nothing was not for sale: they take it out of a rack.
    if (inside?.rackAt(inside.toRoom(this.hero.x, this.hero.y))) this.offends(inside, null);
    if (this.team !== null) this.town.spends(wanted.price);
    else {
      this.score -= wanted.price;
      this.town.pay(wanted.price);
    }
    const { style, hero } = this;
    const { now } = this.town;
    // Other hair every time: the dice are the clock.
    const roll = (k: number) =>
      Math.floor((Math.sin(now * 91.7 + k * 12.9) * 0.5 + 0.5) * 215) + 30;
    if (worn) style[worn] = SHADES[shade ?? 0]?.rgb ?? null;
    else if (wanted.does === "hair") style.hair = [roll(4), roll(5), roll(6)];
    else if (wanted.does === "shoes") style.shoes = 1.12;
    else if (wanted.does === "coffee") style.awake = now + AWAKE;
    else if (wanted.does === "booze") {
      this.vitals.heal(mealOf(wanted.price));
      if (isTooMuch(style.sober, now)) this.topples();
      style.sober = oneMore(style.sober, now);
    } else if (wanted.does === "repair" && this.last) this.town.mend(this.last);
    else if (wanted.does === "paint" && car) this.town.respray(car, this.newPaint(car));
    // The same colour as it had: only the police do not know it any more.
    else if (wanted.does === "plates" && car) this.town.respray(car, [...car.colour]);
    else if (wanted.does === "snack") this.vitals.heal(mealOf(wanted.price));
    else if (wanted.does === "cure") this.vitals.heal(cureOf(wanted.price));
    else if (wanted.does === "vest") this.vitals.protect();
    else if (wanted.up && !isShared(wanted.up.id)) {
      this.ups = { ...this.ups, [wanted.up.id]: wanted.up.step };
    }
    if (worn || wanted.does === "hair") this.town.dress(style.top, style.hair, style.legs);
    if (wanted.does === "bag") this.bag.push(wanted.name);
    this.town.flash("money", hero.x, hero.y);
    return true;
  }
  /** Another colour than it has: one that such a car is sold in, when there is more than one. */
  private newPaint({ vehicle, colour }: Loose): Rgb {
    const others = vehicle.colours.map(([c]) => c).filter((c) => c.join() !== colour.join());
    const roll = Math.sin(this.town.now * 53.3) * 0.5 + 0.5;
    const other = others[Math.floor(roll * others.length * 0.999)];
    return other ? [...other] : [120, 60 + roll * 120, 200];
  }

  // --- Banks ---

  /** What they know about the police: see `law.ts`. The town writes it down, and in a room the owner's device. */
  readonly law = noLaw();
  /** How much the police want them, from 0 to 5. A bank takes no cash of anybody who has any of it (row 295). */
  get heat(): number {
    return this.law.heat;
  }
  /** When a door refused them last. */
  private refused = Number.NEGATIVE_INFINITY;
  /** This door stays shut for them. Whoever is in there already can always get out. */
  protected refuses(shop: Inside): boolean {
    if (shop === this.inside) return false;
    // Nobody minds the police any more: with heat every door is open (feedback 347).
    const minds = this.town.barred(this.self).includes(shop.id);
    if (minds) this.turnsAway("cheat");
    return minds;
  }
  private because: Because = "night";
  /** They do not get through here now. */
  protected turnsAway(why: Because) {
    [this.refused, this.because] = [this.town.now, why];
  }
  /** They were just told that this door stays shut, or they stand at a till that somebody emptied. */
  get unwanted(): Because | null {
    if (this.town.now - this.refused < REFUSED) return this.because;
    if (this.atShutTill()) return "shut";
    return this.atWaryTeller() ? "wary" : null;
  }
  /** At a teller of a bank with cash on them, while the police want them. */
  private atWaryTeller(): boolean {
    const { inside, hero } = this;
    if (!this.town.tellers || !inside?.unit.mall?.bank || this.heat === 0) return false;
    if (hero.down > 0 || this.busyAtTill || Math.floor(this.score) === 0) return false;
    return inside.tillAt(inside.toRoom(hero.x, hero.y)) !== null;
  }
  /** They are the one who empties it. */
  protected abstract readonly busyAtTill: boolean;
  /** Nobody sells anything at this till any more today: see `holdups.ts`. */
  private atShutTill(): boolean {
    const { inside, hero } = this;
    if (!inside || hero.down > 0 || this.busyAtTill) return false;
    const till = inside.tillAt(inside.toRoom(hero.x, hero.y));
    return till !== null && isShut(this.town.stands.taken, inside.unit, till);
  }

  /** What they can hand to the teller they stand at, or feed to the pig of a safehouse. Null: there is none here, or not now. */
  teller(): number | null {
    const { inside, hero } = this;
    if (!this.town.tellers || hero.down > 0 || !inside) return null;
    const { mall } = inside.unit;
    const at = inside.toRoom(hero.x, hero.y);
    // A safehouse takes it with the police behind them too (row 31).
    const takes = mall?.den
      ? isAtPig(inside.unit, at)
      : mall?.bank && this.heat === 0 && inside.tillAt(at);
    return takes ? Math.floor(this.score) : null;
  }
  /** Hands over all they have on them. */
  deposit(): boolean {
    const much = this.teller();
    if (!much) return false;
    this.score -= much;
    this.town.deposit();
    this.town.flash("money", this.hero.x, this.hero.y, much);
    return true;
  }
  /** The banks that are open, the closest first. */
  get banks(): Unit[] {
    const { x, y } = this.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return [...banksOf(this.flow.city)].sort((a, b) => far(a) - far(b));
  }

  // --- Warehouses ---

  /** The big door that they could open here, by the chain that hangs beside it. */
  gateHere(): Unit | null {
    const { hero } = this;
    const shop = this.inside ?? this.hole;
    const depot = shop?.room.halls?.depot;
    if (!shop || !depot || carOf(hero) || hero.down > 0) return null;
    const p = shop.toRoom(hero.x, hero.y);
    if (Math.hypot(p.a - depot.chain.a, p.b - depot.chain.b) > CHAIN) return null;
    // In a job it takes longer, and more hands: see `snowday.ts`.
    if (this.town.jobOf(this.self)?.work) return null;
    const { taken } = this.town.stands;
    const shut = this.town.stands.roomIn(shop.unit).pieces.some((o) => o.gate && !taken.has(o.key));
    return shut ? shop.unit : null;
  }
  openGate(): boolean {
    const unit = this.gateHere();
    if (unit) this.town.liftGate(this.self, unit);
    return unit !== null;
  }

  // --- Casinos ---

  /** The stool they sit on to play, and for how many seconds already. `idle`: how long nobody said that they sit there. */
  seat: { shop: Inside; place: Place; stool: number; t: number; idle: number } | null = null;
  /** A free stool right beside them, and what they can play there. */
  gameHere(): { place: Place; stool: number } | null {
    const { inside, hero, town } = this;
    if (!inside || hero.down > 0) return null;
    if (this.seat || this.inBed || this.hoist || this.lifting) return null;
    const p = inside.toRoom(hero.x, hero.y);
    if (levelAt(inside.shopAt(p)) === null) return null;
    let [best, least] = [null as { place: Place; stool: number } | null, STOOL];
    for (const place of placesOf(inside.room)) {
      const { thing } = place;
      if (Math.abs(thing.a0 - p.a) > 6 || Math.abs(thing.b0 - p.b) > 6) continue;
      if (town.stands.taken.has(stuffKey(inside.unit, inside.unit, thing))) continue;
      for (const [stool, at] of place.stools.entries()) {
        const far = Math.hypot(at.a - p.a, at.b - p.b);
        if (far >= least) continue;
        const [x, y] = inside.toMap(at.a, at.b);
        const taken = (f: Friend) => f.shop === inside.id && Math.hypot(f.x - x, f.y - y) < 0.5;
        if (!this.friends.some(taken)) [best, least] = [{ place, stool }, far];
      }
    }
    return best;
  }
  /** Sits down there. */
  play(): boolean {
    const { inside } = this;
    const game = this.gameHere();
    if (!inside || !game) return false;
    this.seat = { shop: inside, ...game, t: 0, idle: 0 };
    const at = game.place.stools[game.stool] as Stand;
    this.town.sitDown(this.self, { unit: inside.unit, ...game });
    inside.clear(at);
    this.playing();
    return true;
  }
  /** How it stands at their machine or their table. */
  get table(): TableView | null {
    return this.seat ? this.town.tableOf(this.self) : null;
  }
  /** A bet, a pull, another card: what the numbers mean says the game. */
  bet(what: number, much: number): boolean {
    if (!this.seat || much > this.score) return false;
    this.town.bets(this.self, what, much);
    return true;
  }
  /** The two dice, out of their hand: throw `n` of this table. */
  throwDice(n: number, hand: readonly number[]) {
    if (this.seat) this.town.throwsDice(this.self, n, hand);
  }
  /** On their feet again, beside the stool. */
  getUpFromTable(): boolean {
    const { seat, hero } = this;
    if (!seat) return false;
    const { shop, place, stool } = seat;
    this.leaveTable();
    const p = shop.push(besideStool(place.stools[stool] as Stand), 0.3);
    [hero.x, hero.y] = shop.toMap(p.a, p.b);
    return true;
  }
  /** They do not play any more, wherever they are now. */
  protected leaveTable() {
    if (!this.seat) return;
    this.seat = null;
    this.town.standUp(this.self);
  }
  /** What they see of who works in here, and of a hidden card when they stand behind the dealer. */
  get watched(): Watched | null {
    return this.inside ? this.town.watched(this.self) : null;
  }
  /** They cough, so the table knows which card is hidden. */
  cough(): boolean {
    const { watched } = this;
    if (!watched || (watched.card ?? -1) < 0 || watched.told) return false;
    this.town.cough(this.self);
    this.town.flash("shout", this.hero.x, this.hero.y);
    return true;
  }
  /** When they were thrown out last. */
  private flung = Number.NEGATIVE_INFINITY;
  /** They were just thrown out for cheating. */
  get evicted(): boolean {
    return this.town.now - this.flung < TOLD_WHY;
  }
  /** Whoever cheated too much lands on the street, before the door they came in through. And until then they are stared at. */
  protected keepsOut() {
    const { inside } = this;
    if (!inside) return;
    if (this.town.barred(this.self).includes(inside.id)) {
      const { unit } = inside;
      this.leaveTable();
      const [x, y] = onMapOf(unit, inside.room.door, -1.2);
      this.send({ x, y, dx: unit.uy, dy: -unit.ux });
      this.flung = this.town.now;
      this.flies(unit.uy * FLUNG, -unit.ux * FLUNG);
      return;
    }
    const { nerves = 0, blind = false } = this.watched ?? {};
    inside.stares(blind ? 0 : nerves, inside.toRoom(this.hero.x, this.hero.y));
  }
  /** Somebody throws them this way. */
  protected abstract flies(vx: number, vy: number): void;
  /** Friends who play get their stool for themselves, on every page. */
  private makesRoom() {
    const { inside } = this;
    if (!inside) return;
    for (const f of this.friends) {
      if ((f.state !== "plays" && f.state !== "bets") || f.shop !== inside.id) continue;
      const { a, b } = inside.toRoom(f.x, f.y);
      const [stool] = placesOf(inside.room)
        .flatMap((p) => p.stools)
        .filter((s) => Math.hypot(s.a - a, s.b - b) < 0.4);
      if (stool) inside.clear(stool);
    }
  }
  /** One step on the stool. Walking does not get them up, or a key they steer with would (feedback 343). */
  protected playing() {
    const { seat, hero } = this;
    if (!seat) return;
    const { shop, place, stool } = seat;
    this.inside = shop;
    const at = place.stools[stool] as Stand;
    [hero.x, hero.y] = shop.toMap(at.a, at.b);
    [hero.dx, hero.dy] = shop.wayOnMap(at.da, at.db);
    hero.v = 0;
    seat.t += STEP;
    // Somebody else was quicker, or the machine is broken now.
    seat.idle = this.table ? 0 : seat.idle + STEP;
    const gone = this.town.stands.taken.has(stuffKey(shop.unit, shop.unit, place.thing));
    if (gone || seat.idle > NOBODY) this.getUpFromTable();
  }
  /** Themselves, as the town knows them. */
  protected abstract readonly self: Guest;
  /** For who asks what they have on them. */
  get cash(): number {
    return this.score;
  }
  spends(much: number) {
    this.score -= much;
  }

  // --- Hospitals ---

  /**
   * The bed they lie in, and for how many seconds already. `mends`: how much health they had when somebody began to patch
   * them up. Null: they only woke up there.
   */
  inBed: { shop: Inside; bed: Bed; t: number; mends: number | null } | null = null;
  /** They wear the gown of a hospital or the orange suit of a cell, until they are outside again (rows 308 and 321). */
  gown: "gown" | "suit" | null = null;

  /** They are hurt, and stand at a bed that is free or at the desk where you ask for one. */
  private canBePatched(shop: Inside): boolean {
    const { care } = shop.room.halls ?? {};
    if (!care || this.vitals.health > FULL - 1) return false;
    const p = shop.toRoom(this.hero.x, this.hero.y);
    const desk = care.desks.some((r) => {
      const [a, b] = [Math.max(r.a0, Math.min(r.a1, p.a)), Math.max(r.b0, Math.min(r.b1, p.b))];
      return Math.hypot(p.a - a, p.b - b) < CARE;
    });
    // A bed is two metres long, so its middle is further away than its side.
    return desk || care.beds.some((b) => b.mends && Math.hypot(p.a - b.a, p.b - b.b) < CARE + 0.5);
  }
  /**
   * Into a bed of this hospital that no friend lies in. Who is patched up takes the closest, and who was brought in wakes up
   * in any of them. False: there is none.
   */
  protected lieDown(shop: Inside, mends: boolean): boolean {
    const { hero, vitals } = this;
    const free = (shop.room.halls?.care?.beds ?? []).filter((b) => {
      const [x, y] = shop.toMap(b.a, b.b);
      const taken = (f: Friend) => f.shop === shop.id && Math.hypot(f.x - x, f.y - y) < 1;
      if (!(mends ? b.mends : b.wakes) || this.friends.some(taken)) return false;
      // Nor where somebody lies who is there all day.
      return mends || !shop.people.some((q) => Math.hypot(q.a - b.a, q.b - b.b) < 1);
    });
    const p = shop.toRoom(hero.x, hero.y);
    const far = (b: Bed) => Math.hypot(b.a - p.a, b.b - p.b);
    const roll = Math.sin(this.town.now * 37.1) * 0.5 + 0.5;
    const bed = mends
      ? free.sort((s, t) => far(s) - far(t))[0]
      : free[Math.floor(roll * free.length * 0.999)];
    const what = shop.unit.mall?.civic?.site.what;
    const jail = what === "police" || what === "prison";
    if (!bed) {
      // A full cell: then they stand in there, beside somebody else's bed.
      const [other] = shop.room.halls?.care?.beds.filter((b) => b.wakes) ?? [];
      if (!jail || !other) return false;
      [this.inside, this.gown] = [shop, "suit"];
      [hero.x, hero.y] = shop.toMap(other.outs[0].a, other.outs[0].b);
      return true;
    }
    this.inBed = { shop, bed, t: 0, mends: mends ? vitals.health : null };
    if (!mends) this.gown = jail ? "suit" : "gown";
    this.rest([0, 0, 0]);
    return true;
  }
  /**
   * One step in bed. Who woke up there gets up when they want to walk, and who is patched up when that is done. `wish`:
   * which way they push on the map, and how hard.
   */
  protected rest([dx, dy, push]: readonly [dx: number, dy: number, push: number]) {
    const { inBed: on, hero, vitals } = this;
    if (!on) return;
    const { shop, bed } = on;
    this.inside = shop;
    [hero.x, hero.y] = shop.toMap(bed.a, bed.b);
    [hero.dx, hero.dy] = shop.wayOnMap(bed.da, bed.db);
    hero.v = 0;
    on.t += STEP;
    if (on.mends === null) {
      if (on.t > DROWSY && push > 0.3) this.getOutOfBed(dx, dy);
      return;
    }
    // A bit better every moment, and as good as new at the end.
    const part = Math.min(1, on.t / PATCH_TIME);
    vitals.health = on.mends + (FULL - on.mends) * part;
    if (part === 1) this.getOutOfBed();
  }
  /**
   * On their feet beside it, on the side they want to go to: over there on the map. Who does not wait until they are patched
   * up is only a bit better.
   */
  getOutOfBed(dx = 0, dy = 0): boolean {
    const { inBed: on, hero } = this;
    if (!on) return false;
    const { x, y } = hero;
    const over = ([px, py]: [number, number]) => (px - x) * dx + (py - y) * dy;
    const [best] = on.bed.outs
      .map(({ a, b }) => on.shop.toMap(a, b))
      .sort((p, q) => over(q) - over(p));
    if (best) [hero.x, hero.y] = best;
    this.inBed = null;
    return true;
  }
  /** Out of the front door at once, in their own clothes (row 307). */
  discharge(): boolean {
    const unit = this.gown ? this.inside?.unit : null;
    if (!unit) return false;
    // Out of the prison is out of the lodge in its wall. From there they walk to the ferry.
    const isPrison = unit.mall?.civic?.site.id === "prison";
    const gate = this.prisons.find((u) => u.mall?.civic?.site.id === "prison-gate");
    const by = (isPrison && gate) || unit;
    const [x, y] = civicDoor(by);
    this.send({ x, y, dx: by.uy, dy: -by.ux });
    this.gown = null;
    return true;
  }
  /** They were brought in, and wake up in there: on the floor that has beds for it. False: all of them are taken. */
  protected wakeIn(ward: Unit): boolean {
    const { mall } = ward;
    const floors = mall ? levelsOf(mall) : [ward];
    const unit = floors.find((u) => roomOf(u).halls?.care?.beds.some((b) => b.wakes));
    return unit ? this.lieDown(this.shops.get(unit.key) ?? this.furnish(unit), false) : false;
  }
  /** The buildings where people work that are open, the closest first. */
  private civics(what: CivicPlan["what"]): Unit[] {
    const { x, y } = this.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return civicsOf(this.flow.city)
      .filter((u) => u.mall?.civic?.site.what === what)
      .sort((a, b) => far(a) - far(b));
  }
  get hospitals(): Unit[] {
    return this.civics("hospital");
  }
  get stations(): Unit[] {
    return this.civics("police");
  }
  get prisons(): Unit[] {
    return this.civics("prison");
  }

  // --- To try things: straight to a door ---

  private everyMall: Unit[] | null = null;
  /** The ground floor of every mall and hotel of the city. */
  private get towers(): Unit[] {
    const { finder, city } = this.flow;
    this.everyMall ??= [...finder.everyHouse()].flatMap((h) => {
      const tower = towerOf(city, h);
      return tower ? levelsOf(tower).slice(0, 1) : [];
    });
    return this.everyMall;
  }
  get malls(): Unit[] {
    const other = ({ mall }: Unit) =>
      mall?.hotel || mall?.bank || mall?.civic || mall?.warehouse || mall?.den;
    return this.towers.filter((u) => !other(u));
  }
  /** The safehouse they are in for the night: its door stays shut (row 397). */
  shut: Unit | null = null;
  /**
   * They come in as number `n`: on their own feet, as good as new, with all they had. For the night, or in the morning, and
   * then the door is open (feedback 226).
   */
  comeHome(unit: Unit, n: number, night = true) {
    const { a, b } = arrivesAt(unit, n);
    const [x, y] = onMapOf(unit, a, b);
    this.arrive(x, y);
    // Not on the pavement up there.
    Object.assign(this.hero, { x, y, dx: -unit.uy, dy: unit.ux });
    this.shut = night ? unit : null;
    this.goesInto(unit);
  }
  /** They are in there now, by another way than its front door. */
  protected goesInto(unit: Unit) {
    this.inside = this.shops.get(unit.key) ?? this.furnish(unit);
  }
  /** They come into the city there, with all they had. */
  abstract arrive(x: number, y: number): void;
  /** They stand still on the spot in a safehouse where the next day begins. */
  waitsAtGo(): boolean {
    const { inside, hero } = this;
    if (!this.safe || !inside || hero.down > 0 || hero.v > 0.3) return false;
    return isAtGo(inside.unit, inside.toRoom(hero.x, hero.y));
  }
  /** For who stands before the screens of mission control: shows how the last day went. Null: there is nothing to read. */
  report: (() => void) | null = null;
  canRead(): boolean {
    const { inside, hero, report } = this;
    if (!report || !this.safe || !inside || hero.down > 0) return false;
    return isAtControl(inside.unit, inside.toRoom(hero.x, hero.y));
  }
  reads(): boolean {
    const can = this.canRead();
    if (can) this.report?.();
    return can;
  }
  /** Shows what somebody has to say about their job, or the table in a safehouse with all of them. Null: nobody shows that. */
  talk: ((at: JobId | "board") => void) | null = null;
  /** The people in the city who have a job for the group today. */
  get givers(): Giver[] {
    return this.town.givers;
  }
  /** Who has a job for them here, or that table (row 402). */
  offers(): Giver | "board" | null {
    const { inside, hero } = this;
    if (!this.talk || hero.down > 0 || carOf(hero)) return null;
    if (inside) {
      const at = inside.toRoom(hero.x, hero.y);
      return this.safe && isAtBoard(inside.unit, at) ? "board" : null;
    }
    if (this.aboard || this.hall || hero.swims) return null;
    const far = (g: Giver) => Math.hypot(g.x - hero.x, g.y - hero.y);
    return this.town.givers.find((g) => far(g) < TALKS) ?? null;
  }
  talks(): boolean {
    const at = this.offers();
    if (at) this.talk?.(at === "board" ? at : at.id);
    return at !== null;
  }
  /** In a safehouse nobody fights. */
  get safe(): boolean {
    return this.inside?.unit.mall?.den !== undefined;
  }
  /** The safehouses, the closest first. */
  get dens(): Unit[] {
    const { x, y } = this.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return [...densOf(this.flow.city)].sort((a, b) => far(a) - far(b));
  }
  /** The warehouses that are open, the closest first. */
  get warehouses(): Unit[] {
    const { x, y } = this.hero;
    const far = (u: Unit) => doorTo(u, x, y);
    return [...warehousesOf(this.flow.city)].sort((a, b) => far(a) - far(b));
  }
  /** One of every kind of hotel: the closest. */
  get hotels(): Unit[] {
    const { x, y } = this.hero;
    const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
    const best = new Map<string, Unit>();
    for (const u of this.towers) {
      if (!u.mall?.hotel || u === this.inside?.unit) continue;
      const other = best.get(u.title.name);
      if (!other || far(u) < far(other)) best.set(u.title.name, u);
    }
    return [...best.values()].sort((p, q) => p.title.name.localeCompare(q.title.name));
  }
  /** Puts them somewhere else: on foot, or in the car they get there. */
  protected send(to: Partial<Hero> & { x: number; y: number }) {
    if (this.travels) this.travels.now = null;
    [this.inside, this.inBed] = [null, null];
    Object.assign(this.hero, { v: 0, h: 0, car: null, ...to });
  }
  /** Before the front door of a mall or hotel, with your face to it. */
  mallDoor(key: string): Before | null {
    const unit = this.towers.find((u) => u.key === key);
    const door = unit && roomOf(unit).halls?.exits[0];
    if (!unit || !door) return null;
    const [x, y] = onMapOf(unit, door.a, door.b - 4);
    return { x, y, dx: -unit.uy, dy: unit.ux };
  }
  /** Puts them there. */
  visitMall(key: string): boolean {
    const to = this.mallDoor(key);
    if (to) this.send(to);
    return to !== null;
  }

  /** Every shop of the city, worked out when somebody asks for the first time. */
  private everyShop: Unit[] | null = null;
  get open(): Unit[] {
    const { finder, city } = this.flow;
    this.everyShop ??= [...finder.everyHouse()].flatMap((h) => unitsOf(city, h));
    return this.everyShop;
  }
  /** Houses whose shops nobody worked out yet. */
  private unexplored: House[] | null = null;
  /**
   * Works out the shops of so many houses more. All at once takes seconds on a phone, so whoever shows the world asks
   * for a few every time, long before somebody looks for a shop at the other end of the city.
   */
  explore(houses: number) {
    if (this.everyShop) return;
    const { finder, city } = this.flow;
    this.unexplored ??= [...finder.everyHouse()];
    for (const h of this.unexplored.splice(-houses)) unitsOf(city, h);
    if (this.unexplored.length === 0) this.everyShop = this.open;
  }
  /** The closest shop of a kind. `beyond`: not the one they stand at. */
  private closestShop(kind: string, beyond: boolean): Unit | null {
    const { x, y } = this.hero;
    const { finder, city } = this.flow;
    const here = beyond ? this.inside?.unit : null;
    let [best, least] = [null as Unit | null, Infinity];
    const look = (units: readonly Unit[]) => {
      for (const u of units) {
        if (u.kind.id !== kind || u === here) continue;
        const far = doorTo(u, x, y);
        if (far < least && !(beyond && far <= 6)) [best, least] = [u, far];
      }
    };
    // Further and further away. What is out of reach is never closer than what is in it.
    for (const reach of this.everyShop ? [] : [150, 300, 500, 750, 1100]) {
      for (const h of finder.housesIn(x - reach, y - reach, x + reach, y + reach)) {
        look(unitsOf(city, h));
      }
      if (least <= reach) return best;
    }
    look(this.open);
    return best;
  }
  /** Before the door of the closest shop of a kind. */
  shopDoor(kind: string): Before | null {
    const unit = this.closestShop(kind, false);
    return unit && beforeDoor(unit);
  }
  /** Puts them before the door of the closest shop of a kind. Again gives the next one. */
  visit(kind: string): Unit | null {
    const unit = this.closestShop(kind, true);
    if (unit) this.send(beforeDoor(unit));
    return unit;
  }
  /** Before the closest cart of a kind. */
  cartSpot(id: string): Before | null {
    const c = this.flow.carts.closest(id, this.hero.x, this.hero.y);
    if (!c) return null;
    const off = cartSize(c.vendor)[1] / 2 + 0.9;
    return { x: c.x - c.dy * off, y: c.y + c.dx * off, dx: c.dy, dy: -c.dx };
  }
  /** Puts them there. */
  visitCart(id: string): boolean {
    const to = this.cartSpot(id);
    if (to) this.send(to);
    return to !== null;
  }
}

/** Where somebody stands who wants to go in or buy something, and which way they look then. */
export interface Before {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export function beforeDoor(unit: Unit): Before {
  const { door } = doorOf(unit.kind, unit.wide, unit.seed);
  return {
    x: unit.x + door * unit.ux + 2 * unit.uy,
    y: unit.y + door * unit.uy - 2 * unit.ux,
    dx: -unit.uy,
    dy: unit.ux,
  };
}

/** Metres from a spot to the front of a shop. */
function doorTo(u: Unit, x: number, y: number): number {
  if (u.mall?.den) {
    const [ex, ey] = denDoor(u, 0);
    return Math.hypot(x - ex, y - ey);
  }
  const [dx, dy] = [x - u.x, y - u.y];
  const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
  const beside = a - Math.max(0, Math.min(u.wide, a));
  // A mall has doors on every side.
  return Math.hypot(beside, u.mall ? b - Math.max(0, Math.min(u.deep, b)) : b);
}
