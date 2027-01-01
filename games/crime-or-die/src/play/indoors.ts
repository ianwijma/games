/**
 * Somebody and the shops they go into: which one they are in, what they can buy there, the floors of a mall
 * and the rooms of a hotel. Also the food carts outside. How they walk is in `world.ts`. No screen.
 */
import type { Watched } from "../casino/eyes";
import type { Place } from "../casino/seats";
import type { TableView } from "../casino/table";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { deposit, teller } from "../features/banks/player";
import type { House } from "../map/finder";
import { ZONE_LABELS } from "../map/settings";
import type { Gear } from "../people/arms";
import { type Friend, Health } from "../people/health";
import type { Cart } from "../shops/carts";
import type { Company } from "../shops/company";
import { inBay } from "../shops/den";
import type { Find } from "../shops/finds";
import { Inside } from "../shops/inside";
import type { Goods } from "../shops/kind";
import type { Foe } from "../shops/person";
import type { Lift } from "../shops/room";
import type { Lock } from "../shops/roomparts";
import { sortOf } from "../shops/sorts";
import type { Unit } from "../shops/unit";
import type { Buyer } from "../shops/uses";
import type { Fitting } from "../shops/wear";
import type { Concourse } from "./concourse";
import { feels } from "./drink";
import { type LeftCar, leftBehind } from "./garage";
import type { Giver } from "./givers";
import type { Goal } from "./goal";
import { carOf, type Guest, type Hero } from "./guest";
import type { Hit } from "./hitlist";
import { Burgling } from "./indoors/breaking";
import {
  banks,
  cartSpot,
  dens,
  explore,
  hospitals,
  hotels,
  mallDoor,
  malls,
  open,
  prisons,
  send,
  shopDoor,
  stations,
  towers,
  visit,
  visitCart,
  visitMall,
  warehouses,
} from "./indoors/buildings";
import { Buying } from "./indoors/buying";
import { Care } from "./indoors/care";
import { type Before, doorTo } from "./indoors/doors";
import { gateHere, openGate } from "./indoors/gates";
import { HEARD, Holes } from "./indoors/holes";
import { canRead, comeHome, goesInto, offers, reads, talks, waitsAtGo } from "./indoors/home";
import { Lifts } from "./indoors/lifts";
import { Playing } from "./indoors/playing";
import { Rooms } from "./indoors/rooms";
import { Selling } from "./indoors/selling";
import { Welcome } from "./indoors/welcome";
import { cracks } from "./indoors/windows";
import type { JobId } from "./jobs";
import { noLaw } from "./law";
import type { Loose } from "./loose";
import type { Haul } from "./loot";
import type { Muzzle } from "./muzzle";
import type { Nearby } from "./nearby";
import type { Whereabouts } from "./signpost";
import type { Town } from "./town";
import type { Travels } from "./travel";
import { holdsOf, noOwn, type OwnSteps } from "./upgrades";
import type { WantedCar } from "./wanted";

/** From how far a shop is furnished, and how many stay so. */
const [NEAR_DOOR, MOST_SHOPS] = [24, 16];
/** What you have in your pocket when you begin. */
const POCKET = 250;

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
  abstract topples(): void;
  /** In a room: the colour the others know them by, as long as they buy nothing else to wear. */
  colour: Rgb | null = null;
  /** The car they drove last. */
  last: Loose | null = null;
  /** The shop that is open to the street here, and what they notice of the street in every shop close by. */
  readonly holes = new Holes(this);
  /** The rooms of a hotel that are open for them. */
  readonly rooms = new Rooms(this);
  /** The lift or the escalator they are on. */
  readonly lifts = new Lifts(this);
  /** Why a door or a till is not for them now. */
  readonly welcome = new Welcome(this);
  /** The stool they sit on to play, and whether the house still wants them. */
  readonly plays = new Playing(this);
  /** The bed they lie in, and what they wear there. */
  readonly care = new Care(this);
  /** The room of a hotel that they break into, and what they found in the last one. */
  readonly burgling = new Burgling(this);

  constructor(readonly town: Town) {
    this.near = town.stands.watch();
  }
  get flow() {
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
  furnish(unit: Unit): Inside {
    const { stands } = this.town;
    const inside = new Inside(unit, stands.roomIn(unit).room, stands.taken);
    for (const [key, how] of this.rooms.keys) {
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

  shopAt(x: number, y: number): Inside | null {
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

  // --- A shop that is open to the street, and what they hear in there: see `indoors/holes.ts` ---

  get hole(): Inside | null {
    return this.holes.hole;
  }
  peep() {
    return this.holes.peep();
  }
  booms(x: number, y: number, reach = HEARD, what: "shot" | "blast" = "shot") {
    return this.holes.booms(x, y, reach, what);
  }
  hearsOf(shop: number, x: number, y: number) {
    return this.holes.hearsOf(shop, x, y);
  }

  /** Where they aim a gun from now, which way, and how far it shoots. */
  abstract readonly barrel: (Muzzle & { reach: number }) | null;

  // --- Shop windows: see `indoors/windows.ts` ---

  cracks(x: number, y: number, reach: number, vx: number, vy: number): number {
    return cracks(this, x, y, reach, vx, vy);
  }

  // --- Hotels: see `indoors/rooms.ts` ---

  get keys(): Rooms["keys"] {
    return this.rooms.keys;
  }
  get kick(): number {
    return this.rooms.kick;
  }
  set kick(kick: number) {
    this.rooms.kick = kick;
  }
  force(shop: Inside, da: number, db: number) {
    return this.rooms.force(shop, da, db);
  }
  // And breaking into one: see `indoors/breaking.ts`.
  get breaking(): Burgling["breaking"] {
    return this.burgling.breaking;
  }
  set breaking(breaking: Burgling["breaking"]) {
    this.burgling.breaking = breaking;
  }
  breakHere(): Break | null {
    return this.burgling.breakHere();
  }
  breaks(holds: boolean): boolean {
    return this.burgling.breaks(holds);
  }
  get haul(): Burgling["haul"] {
    return this.burgling.haul;
  }
  set haul(haul: Burgling["haul"]) {
    this.burgling.haul = haul;
  }
  hauled(haul: Haul) {
    return this.burgling.hauled(haul);
  }

  // --- Lifts and escalators: see `indoors/lifts.ts` ---

  get hoist(): Lifts["hoist"] {
    return this.lifts.hoist;
  }
  set hoist(hoist: Lifts["hoist"]) {
    this.lifts.hoist = hoist;
  }
  hoisted() {
    return this.lifts.hoisted();
  }
  ride(from: Inside, lift: Lift) {
    return this.lifts.ride(from, lift);
  }
  get lifting(): Lifts["lifting"] {
    return this.lifts.lifting;
  }
  set lifting(lifting: Lifts["lifting"]) {
    this.lifts.lifting = lifting;
  }
  carry(own: (dx: number, dy: number, stairs: boolean) => number) {
    return this.lifts.carry(own);
  }
  get between(): { up: number; light: number } | null {
    return this.lifts.between;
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
  /** What they can buy where they are. */
  readonly sells = new Selling(this);
  /** What they pick the colour of, and what they buy. */
  readonly buys = new Buying(this);

  // --- What is for sale: see `indoors/selling.ts` ---

  place(): { name: string; slogan: string } | null {
    return this.sells.place();
  }
  cart(): Cart | null {
    return this.sells.cart();
  }
  get buyer(): Buyer {
    return this.sells.buyer;
  }
  offer(): { shop: string; slogan: string; goods: readonly Goods[] } | null {
    return this.sells.offer();
  }
  /** Every weapon they have, with its bullets. */
  abstract readonly gear: Gear;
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

  // --- Buying: see `indoors/buying.ts` ---

  get fitting(): Fitting | null {
    return this.buys.fitting;
  }
  wears(shade: number): boolean {
    return this.buys.wears(shade);
  }
  putsBack() {
    return this.buys.putsBack();
  }
  buy(index: number, shade?: number): boolean {
    return this.buys.buy(index, shade);
  }

  // --- Banks ---

  /** What they know about the police: see `law.ts`. The town writes it down, and in a room the owner's device. */
  readonly law = noLaw();
  /** How much the police want them, from 0 to 5. A bank takes no cash of anybody who has any of it (row 295). */
  get heat(): number {
    return this.law.heat;
  }

  // --- Doors that stay shut for them: see `indoors/welcome.ts` ---

  refuses(shop: Inside): boolean {
    return this.welcome.refuses(shop);
  }
  turnsAway(why: Because) {
    return this.welcome.turnsAway(why);
  }
  get unwanted(): Because | null {
    return this.welcome.unwanted;
  }
  /** They are the one who empties it. */
  abstract readonly busyAtTill: boolean;

  // --- Banks: see `features/banks/player.ts` ---

  teller(): number | null {
    return teller(this);
  }
  deposit(): boolean {
    return deposit(this);
  }

  // --- To try things: straight to a door. See `indoors/buildings.ts` ---

  get banks(): Unit[] {
    return banks(this);
  }
  get hospitals(): Unit[] {
    return hospitals(this);
  }
  get stations(): Unit[] {
    return stations(this);
  }
  get prisons(): Unit[] {
    return prisons(this);
  }
  get towers(): Unit[] {
    return towers(this);
  }
  get malls(): Unit[] {
    return malls(this);
  }
  get dens(): Unit[] {
    return dens(this);
  }
  get warehouses(): Unit[] {
    return warehouses(this);
  }
  get hotels(): Unit[] {
    return hotels(this);
  }
  send(to: Partial<Hero> & { x: number; y: number }) {
    return send(this, to);
  }
  mallDoor(key: string): Before | null {
    return mallDoor(this, key);
  }
  visitMall(key: string): boolean {
    return visitMall(this, key);
  }
  get open(): Unit[] {
    return open(this);
  }
  explore(houses: number) {
    return explore(this, houses);
  }
  shopDoor(kind: string): Before | null {
    return shopDoor(this, kind);
  }
  visit(kind: string): Unit | null {
    return visit(this, kind);
  }
  cartSpot(id: string): Before | null {
    return cartSpot(this, id);
  }
  visitCart(id: string): boolean {
    return visitCart(this, id);
  }

  // --- Warehouses: see `indoors/gates.ts` ---

  gateHere(): Unit | null {
    return gateHere(this);
  }
  openGate(): boolean {
    return openGate(this);
  }

  // --- Casinos: see `indoors/playing.ts` ---

  get seat(): Playing["seat"] {
    return this.plays.seat;
  }
  set seat(seat: Playing["seat"]) {
    this.plays.seat = seat;
  }
  gameHere(): { place: Place; stool: number } | null {
    return this.plays.gameHere();
  }
  play(): boolean {
    return this.plays.play();
  }
  get table(): TableView | null {
    return this.plays.table;
  }
  bet(what: number, much: number): boolean {
    return this.plays.bet(what, much);
  }
  throwDice(n: number, hand: readonly number[]) {
    return this.plays.throwDice(n, hand);
  }
  getUpFromTable(): boolean {
    return this.plays.getUpFromTable();
  }
  leaveTable() {
    return this.plays.leaveTable();
  }
  get watched(): Watched | null {
    return this.plays.watched;
  }
  cough(): boolean {
    return this.plays.cough();
  }
  get evicted(): boolean {
    return this.plays.evicted;
  }
  keepsOut() {
    return this.plays.keepsOut();
  }
  makesRoom() {
    return this.plays.makesRoom();
  }
  playing() {
    return this.plays.playing();
  }
  /** Somebody throws them this way. */
  abstract flies(vx: number, vy: number): void;
  /** Themselves, as the town knows them. */
  abstract readonly self: Guest;
  /** For who asks what they have on them. */
  get cash(): number {
    return this.score;
  }
  spends(much: number) {
    this.score -= much;
  }

  // --- Hospitals: see `indoors/care.ts` ---

  get inBed(): Care["inBed"] {
    return this.care.inBed;
  }
  set inBed(inBed: Care["inBed"]) {
    this.care.inBed = inBed;
  }
  get gown(): Care["gown"] {
    return this.care.gown;
  }
  set gown(gown: Care["gown"]) {
    this.care.gown = gown;
  }
  rest(wish: readonly [dx: number, dy: number, push: number]) {
    return this.care.rest(wish);
  }
  getOutOfBed(dx = 0, dy = 0): boolean {
    return this.care.getOutOfBed(dx, dy);
  }
  discharge(): boolean {
    return this.care.discharge();
  }
  wakeIn(ward: Unit): boolean {
    return this.care.wakeIn(ward);
  }

  // --- To try things: straight to a door ---

  everyMall: Unit[] | null = null;
  /** The safehouse they are in for the night: its door stays shut (row 397). */
  shut: Unit | null = null;

  // --- Safehouses, and who has a job: see `indoors/home.ts` ---

  comeHome(unit: Unit, n: number, night = true) {
    return comeHome(this, unit, n, night);
  }
  goesInto(unit: Unit) {
    return goesInto(this, unit);
  }
  waitsAtGo(): boolean {
    return waitsAtGo(this);
  }
  canRead(): boolean {
    return canRead(this);
  }
  reads(): boolean {
    return reads(this);
  }
  offers(): Giver | "board" | null {
    return offers(this);
  }
  talks(): boolean {
    return talks(this);
  }
  /** They come into the city there, with all they had. */
  abstract arrive(x: number, y: number): void;
  /** For who stands before the screens of mission control: shows how the last day went. Null: there is nothing to read. */
  report: (() => void) | null = null;
  /** Shows what somebody has to say about their job, or the table in a safehouse with all of them. Null: nobody shows that. */
  talk: ((at: JobId | "board") => void) | null = null;
  /** The people in the city who have a job for the group today. */
  get givers(): Giver[] {
    return this.town.givers;
  }
  /** In a safehouse nobody fights. */
  get safe(): boolean {
    return this.inside?.unit.mall?.den !== undefined;
  }

  /** Every shop of the city, worked out when somebody asks for the first time. */
  everyShop: Unit[] | null = null;
  /** Houses whose shops nobody worked out yet. */
  unexplored: House[] | null = null;
}
