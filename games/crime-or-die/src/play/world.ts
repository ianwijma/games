/**
 * Somebody who plays, in the town: what makes them, what the town and the screen may ask of them, the order of a step in `move`, and what
 * the one key does first in `use`. What they do in it is in `world/`, one file for each thing. A name that others use stays here as one
 * line that hands it on: see `part.ts`. Everything that is not theirs alone is in `town.ts`, and the shops they go into in `indoors.ts`.
 * No screen and no dice of its own.
 */
import { type Box, type Help, STEP, type Steering } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import { Hideout } from "../features/bins/player";
import { Hopping, Mooring } from "../features/boats/player";
import { closestDealer, saleHere, sell, visitDealer } from "../features/dealers/player";
import { craneHere, lowers, Machines, workCrane, yardOf } from "../features/docks/player";
import { bagHere, canPutDown, pickUp, purse, putDown, rob } from "../features/finds/player";
import { Nitro } from "../features/garages/player";
import { Fallen, Helping, Waking } from "../features/health/player";
import { Robbing } from "../features/holdups/player";
import { Chores } from "../features/jobs/player";
import type { JobSight } from "../features/jobs/types";
import { Caught, raiders } from "../features/police/player";
import { canRace, enters, nextMark, waitsForStart } from "../features/races/player";
import type { Mark, RaceAsk, RaceSight } from "../features/races/types";
import { usesWaterDoor, waterDoor } from "../features/safehouses/player";
import type { WaterDoor } from "../features/safehouses/types";
import { OnDeck } from "../features/ships/player";
import type { Way } from "../features/ships/types";
import { Transit, type Travelling } from "../features/transit/player";
import type { Board, Choice } from "../features/transit/types";
import { loadsUp, stockHere } from "../features/warehouses/player";
import type { System } from "../map/types";
import { ARMS, type Gear, threatOf } from "../people/arms";
import { type Friend, painOf } from "../people/health";
import type { Company } from "../shops/company";
import type { Find } from "../shops/finds";
import type { Garage, Garages } from "../shops/garages";
import type { Inside } from "../shops/inside";
import type { Foe, Person } from "../shops/person";
import type { Unit } from "../shops/unit";
import type { Vehicles } from "../traffic/departures";
import type { Sailing } from "../traffic/ferries";
import type { Flow } from "../traffic/flow";
import type { Walker } from "../traffic/walker";
import type { Gain } from "./combo";
import { aimsOff, drivesOff, swayAt } from "./drink";
import type { Drop } from "./drop";
import type { Effect } from "./effects";
import { Fight } from "./fight";
import { carOf, type Guest, type Hero } from "./guest";
import { Indoors } from "./indoors";
import type { Before } from "./indoors/doors";
import type { Kerb, ParkedLook } from "./kerb";
import type { End, Past } from "./lives";
import type { Dropped, Loose } from "./loose";
import { type Mess, UNDER } from "./mess";
import type { Muzzle } from "./muzzle";
import type { Dealer, Pad } from "./pads";
import type { Safety } from "./safety";
import { Scuffles } from "./scuffles";
import { Security } from "./security";
import { Town } from "./town";
import { showsFrom } from "./upgrades";
import { isShip, lookoutOf } from "./vessel";
import { blasted, glimpse, quake, smoulder, watches } from "./world/bangs";
import {
  beside,
  canTakeWheel,
  type Door,
  drives,
  drop,
  getIn,
  getOut,
  takeWheel,
  within,
} from "./world/boarding";
import { Climbing } from "./world/climbing";
import { drowns, sinking } from "./world/drowning";
import { bleed, flies, fling, knock, runOver, topples, tumble } from "./world/falling";
import { Finding } from "./world/finding";
import { Harm } from "./world/harm";
import { along, towards } from "./world/pace";
import { Payouts } from "./world/payouts";
import { Special } from "./world/special";
import { holdOn, steer } from "./world/steering";
import { foeIn, rivalIn, shares, visitors } from "./world/strangers";
import {
  airportSpot,
  boatAt,
  boatsHere,
  marinaAt,
  marinasHere,
  visitAirport,
  visitBoat,
  visitHighway,
  visitMarina,
  visitPavement,
  visitSpot,
  visitStop,
} from "./world/visits";
import { around, walk } from "./world/walking";
import { Wearing } from "./world/wearing";

export { boxesOf } from "./boxes";
export type { Effect } from "./effects";
export type { Hero } from "./guest";
export type { ParkedLook } from "./kerb";
export type { Dropped, Loose } from "./loose";
export { keyOf } from "./nearby";

export interface Wish extends Steering {
  run: boolean;
  /** The special thing of what they drive, such as a water cannon. */
  special?: boolean;
  /** They lean on the horn. */
  horn?: boolean;
  /** Helps up the friend beside them, for as long as it is held. */
  help?: boolean;
  /** Hits with what they have in their hands, and which way. Null: at whatever is in front of them. */
  fire?: boolean;
  aim?: number | null;
  /** They pressed it just now. It counts, also when what they hold is not ready yet. */
  tap?: boolean;
  /** They aim with a mouse, so nothing has to help them, and how many metres away it points. */
  exact?: boolean;
  far?: number;
  /** With a thumb: how far it is out, from 0 to 1, for what they throw. Null: it did not move yet. */
  out?: number | null;
  /** They changed their mind, and do not throw what they hold back. */
  off?: boolean;
}

export class World extends Indoors implements Guest {
  readonly hero: Hero;
  readonly help: Help = { corners: true, street: null };
  readonly travels: Travelling;
  /** The time on the clock of the trams and trains. Who shows the world sets it. */
  time = 0;
  /** Cranes they work themselves, and what a forklift carries. */
  readonly machines = new Machines(yardOf(this));
  // Their parts, in the order they are made: see `part.ts`. Which of them does something, and when, is in `move`.
  /** What is in their hands, and what they do with it. */
  readonly fight = new Fight(this);
  /** The guards of a hospital, when they make trouble in there. */
  readonly security = new Security(this);
  private readonly scuffles = new Scuffles(this);
  /** The big bin they hide in, or can climb into. */
  readonly hideout = new Hideout(this);
  /** The fence they are on, or the edge they jumped off. */
  readonly climbs = new Climbing(this);
  /** The nitro of what they drive. */
  readonly bottles = new Nitro(this);
  /** Their seatbelt and their helmet. */
  readonly belts = new Wearing(this);
  /** The boat that they tied up, or left at its anchor. */
  readonly mooring = new Mooring(this);
  /** The till that they empty now. */
  readonly robbery = new Robbing(this);
  /** What damage and jumps brought them. */
  readonly payouts = new Payouts(this);
  /** The friend that they help up. */
  readonly helping = new Helping(this);
  /** What they do for the job of the group. */
  readonly chores = new Chores(this);
  /** What their vehicle does besides driving. */
  readonly extras = new Special(this);
  /** What hurts them. */
  readonly harm = new Harm(this);
  /** Getting better, and waking up. */
  readonly waking = new Waking(this);
  /** What floats under them, and the ship that they are sent to. */
  readonly deck = new OnDeck(this);
  /** The stations round them, and the trains that they are in the way of. */
  readonly transit = new Transit(this);
  /** How far the police have them. */
  readonly custody = new Caught(this);
  /** What they picked up last. */
  readonly finding = new Finding(this);
  /** The boat that they jump to. */
  readonly hopping = new Hopping(this);
  /** How they went down, and what they had on them then. */
  readonly fallen = new Fallen(this);
  get binned(): boolean {
    return this.hideout.bin !== null;
  }

  constructor(
    flow: Flow,
    x: number,
    y: number,
    look: ParkedLook,
    /** The dice of a thing with a place of its own, by its number. */
    diceOf?: (spot: number) => number,
    /** Whoever runs the trams, trains and buses. Without them nobody can travel. */
    vehicles: Vehicles | null = null,
    /** A town that is there already. Otherwise they get one of their own. */
    town: Town = new Town(flow, look, diceOf),
  ) {
    super(town);
    const low = (px: number, py: number) => -(flow.hollows.at(px, py)?.z ?? 0);
    this.travels = this.transit.starts(flow.city, vehicles, low);
    town.trains ??= vehicles;
    this.hero = {
      ...town.ground.pavement(x, y),
      dx: 1,
      dy: 0,
      v: 0,
      steps: 0,
      car: null,
      rides: null,
      swims: false,
      down: 0,
      h: 0,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      flails: false,
    };
    town.guests.push(this);
  }

  // --- What the town has, for who shows it ---

  override get flow(): Flow {
    return this.town.flow;
  }
  get loose(): Loose[] {
    return this.town.loose;
  }
  get trailers(): Dropped[] {
    return this.town.trailers;
  }
  get effects(): Effect[] {
    return this.town.effects;
  }
  get mess(): Mess {
    return this.town.mess;
  }
  get taken(): Set<string> {
    return this.town.stands.taken;
  }
  get changed(): { x: number; y: number }[] {
    return this.town.stands.changed;
  }
  get garages(): Garages {
    return this.town.stands.garages;
  }
  get dealers() {
    return this.town.systems.dealers;
  }
  get now(): number {
    return this.town.now;
  }
  set grip(grip: number) {
    this.town.grip = grip;
  }
  /** What lies under a spot. */
  ground(x: number, y: number, below = false, h = 0) {
    return this.town.ground.at(x, y, below, h);
  }

  // --- What the town sees of them ---

  get away(): boolean {
    return this.inside !== null || Boolean(this.travels?.now);
  }
  get shop(): number {
    return this.company?.id ?? 0;
  }
  holds(car: Loose): boolean {
    return this.machines.has(car);
  }
  struck(b: Box, vx: number, vy: number) {
    this.runOver(b, vx, vy);
  }
  bumped(hard: number) {
    this.hardest = Math.max(this.hardest, hard);
    const { x, y, h } = this.hero;
    if (hard > 1) this.mess.noise("crash", x, y, hard, h);
  }
  /** Another player drove into their car, so hard in metres per second. */
  rammed(hard: number) {
    this.shake = Math.max(this.shake, Math.min(0.6, hard * 0.03));
    this.hurt(painOf("crash", hard), "crash");
  }
  earned(much: number) {
    this.score += much;
  }

  // --- What paid: see `world/payouts.ts` ---

  get gained(): Payouts["gained"] {
    return this.payouts.gained;
  }
  gains(gain: Gain, x: number, y: number) {
    return this.payouts.gains(gain, x, y);
  }
  get combo(): { times: number; part: number } | null {
    return this.payouts.combo;
  }

  // --- What they have on them ---

  takes({ what }: Drop): boolean {
    return this.finds(what);
  }
  get gear(): Gear {
    return this.fight.gear;
  }
  has(what: Find): boolean {
    return ARMS.some((a, n) => a.id === what && this.fight.has(n));
  }

  // --- What they pick up: see `world/finding.ts` ---

  get found(): Finding["found"] {
    return this.finding.found;
  }
  set found(found: Finding["found"]) {
    this.finding.found = found;
  }
  finds(what: Find): boolean {
    return this.finding.finds(what);
  }

  // --- What others see of that, and whether they can hurt them ---

  /** Nobody sees what they have in their hands in a car, until they lean out of the window with it. */
  get threat(): number {
    const hidden = this.sitsIn !== null && this.fight.leans === null;
    return hidden ? 0 : threatOf(this.fight.armed);
  }
  get sitsIn(): Loose | null {
    return carOf(this.hero);
  }
  /** Their bag is so full that everybody sees what is in it (rows 84 and 131). Null: here nobody minds. */
  get loaded(): boolean | null {
    return this.town.shared && this.score >= showsFrom(this.ups.bag);
  }
  /** And they walk around with it: in a car nobody sees it. */
  get flashy(): boolean {
    return this.loaded === true && !this.sitsIn;
  }
  get shoots(): boolean {
    return this.fight.arm.gun !== undefined;
  }
  get fair(): boolean {
    const { hero, vitals } = this;
    if (carOf(hero) || this.away || hero.swims || this.machines.run || this.binned) return false;
    return hero.down <= 0 && vitals.condition === "up";
  }
  mugged(much: number, vx: number, vy: number, how: End) {
    this.fight.beaten(much, vx, vy, how);
  }

  // --- Who is who in a shop: see `world/strangers.ts` ---

  foeIn(place: Company): Foe {
    return foeIn(this, place);
  }
  rivalIn(place: Company, id: string): Foe | null {
    return rivalIn(this, place, id);
  }
  get raiders(): Walker[] {
    return raiders(this);
  }
  visitors(place: Inside): Walker[] {
    return visitors(this, place);
  }
  shares(w: Walker): Company | null {
    return shares(this, w);
  }

  // --- Shots, blasts and fire round them: see `world/bangs.ts` ---

  glimpse(from: Muzzle, arm: number, shop = 0) {
    return glimpse(this, from, arm, shop);
  }
  watches(from: Muzzle, arm: number, shop: number, car: Loose | null) {
    return watches(this, from, arm, shop, car);
  }
  quake(x: number, y: number, reach: number) {
    return quake(this, x, y, reach);
  }
  blasted(x: number, y: number, reach: number, car: Loose | null, shop = 0) {
    return blasted(this, x, y, reach, car, shop);
  }

  // --- Health: see `world/harm.ts` ---

  get how(): End {
    return this.harm.how;
  }
  set how(how: End) {
    this.harm.how = how;
  }
  get thrown(): Harm["thrown"] {
    return this.harm.thrown;
  }
  set thrown(thrown: Harm["thrown"]) {
    this.harm.thrown = thrown;
  }
  throws(how: End) {
    return this.harm.throws(how);
  }
  hurt(much: number, how: End = "other") {
    return this.harm.hurt(much, how);
  }
  comeBack(health: number, armour: number, gear: Gear) {
    return this.harm.comeBack(health, armour, gear);
  }

  // --- Down, and giving up: see `features/health/player.ts` ---

  get lost(): number {
    return this.fallen.lost;
  }
  set lost(lost: number) {
    this.fallen.lost = lost;
  }
  get bill(): Past | null {
    return this.fallen.bill;
  }
  set bill(bill: Past | null) {
    this.fallen.bill = bill;
  }
  collapse() {
    return this.fallen.collapse();
  }
  giveUp(): boolean {
    return this.fallen.giveUp();
  }

  // --- The bag with cash: see `features/finds/player.ts` ---

  bagHere(): Drop | null {
    return bagHere(this);
  }
  pickUp(): boolean {
    return pickUp(this);
  }
  canPutDown(): boolean {
    return canPutDown(this);
  }
  putDown(): boolean {
    return putDown(this);
  }
  purse(): Friend | null {
    return purse(this);
  }
  rob(): boolean {
    return rob(this);
  }

  // --- In the hands of the police: see `features/police/player.ts` ---

  get arrested(): boolean {
    return this.custody.arrested;
  }
  set arrested(arrested: boolean) {
    this.custody.arrested = arrested;
  }
  get givesIn(): boolean {
    return this.custody.givesIn;
  }
  set givesIn(givesIn: boolean) {
    this.custody.givesIn = givesIn;
  }
  cuffed(car: Loose) {
    return this.custody.cuffed(car);
  }
  freed() {
    return this.custody.freed();
  }
  jailed() {
    return this.custody.jailed();
  }
  get grab(): number {
    return this.custody.grab;
  }
  set grab(grab: number) {
    this.custody.grab = grab;
  }
  offends(place: Company, person: number | null, loud = false) {
    return this.custody.offends(place, person, loud);
  }
  /** In the hands of the police: they cannot do a thing. */
  get held(): boolean {
    return this.law.cuffs || this.arrested;
  }
  get gone(): boolean {
    return this.vitals.condition === "gone";
  }
  get helpless(): boolean {
    return this.vitals.condition !== "up";
  }

  // --- Getting better, and waking up: see `features/health/player.ts` ---

  getUp() {
    return this.waking.getUp();
  }
  get sentenced(): boolean {
    return this.waking.sentenced;
  }
  set sentenced(sentenced: boolean) {
    this.waking.sentenced = sentenced;
  }
  get cells(): Unit | undefined {
    return this.waking.cells;
  }
  get woke(): number {
    return this.waking.woke;
  }
  set woke(woke: number) {
    this.waking.woke = woke;
  }
  dawn(x: number, y: number) {
    return this.waking.dawn(x, y);
  }
  arrive(x: number, y: number) {
    return this.waking.arrive(x, y);
  }

  // --- A friend who cannot get up alone: see `features/health/player.ts` ---

  get tending(): Helping["tending"] {
    return this.helping.tending;
  }
  set tending(tending: Helping["tending"]) {
    this.helping.tending = tending;
  }
  patient(): Friend | null {
    return this.helping.patient();
  }
  get aids(): number {
    return this.helping.aids;
  }

  // --- A job for the whole group: see `features/jobs/player.ts` ---

  get job(): JobSight | null {
    return this.chores.job;
  }
  get hauls(): boolean {
    return this.chores.hauls;
  }
  get works(): boolean {
    return this.chores.works;
  }
  handles(): boolean {
    return this.chores.handles();
  }
  // --- A boat race: see `features/races/player.ts` ---

  /** What they see of the one they are in, or that a friend asks them for. */
  get race(): RaceSight | null {
    return this.town.systems.races.sight(this);
  }
  get canRace(): boolean {
    return canRace(this);
  }
  asksRace(what: RaceAsk): boolean {
    return this.town.systems.races.asks(this, what);
  }
  enters(): boolean {
    return enters(this);
  }
  get nextMark(): Mark | null {
    return nextMark(this);
  }
  get waitsForStart(): boolean {
    return waitsForStart(this);
  }

  // --- A hold-up: see `features/holdups/player.ts` ---

  get holdup(): Robbing["holdup"] {
    return this.robbery.holdup;
  }
  set holdup(holdup: Robbing["holdup"]) {
    this.robbery.holdup = holdup;
  }
  override get busyAtTill(): boolean {
    return this.robbery.busyAtTill;
  }
  tillHere(): { shop: Inside; till: Unit; clerk: Person } | null {
    return this.robbery.tillHere();
  }
  seesHoldup(id: number, stall: number) {
    return this.robbery.seesHoldup(id, stall);
  }

  /** The car park building they are in now. */
  get garage(): Garage | null {
    const { x, y } = this.hero;
    return this.away ? null : this.garages.at(x, y);
  }

  /** Where the camera has to look: at who plays, or at the hook of the crane they work. */
  focus(): { x: number; y: number; vx: number; vy: number } {
    const { hero, machines } = this;
    const { run } = machines;
    if (run) {
      const [x, y] = machines.spot();
      return { x, y, vx: run.vx, vy: run.vy };
    }
    const { x, y, dx, dy, v } = hero;
    const car = carOf(hero);
    if (car && isShip(car)) return lookoutOf(car);
    return car ? { x, y, vx: car.vx, vy: car.vy } : { x, y, vx: dx * v, vy: dy * v };
  }

  // --- Climbing: see `world/climbing.ts` ---

  canClimb(): boolean {
    return this.climbs.canClimb();
  }
  canLeap(): boolean {
    return this.climbs.canLeap();
  }
  climbOver(): boolean {
    return this.climbs.climbOver();
  }
  get climbPart(): number | null {
    return this.climbs.climbPart;
  }
  get above(): number {
    return this.climbs.above;
  }
  set above(above: number) {
    this.climbs.above = above;
  }

  // --- Straight to a place, to try it: see `world/visits.ts` ---

  visitPavement(x: number, y: number): boolean {
    return visitPavement(this, x, y);
  }
  visitSpot(x: number, y: number): boolean {
    return visitSpot(this, x, y);
  }
  airportSpot(): Before | null {
    return airportSpot(this);
  }
  visitAirport(): boolean {
    return visitAirport(this);
  }
  visitHighway(): boolean {
    return visitHighway(this);
  }
  closestDealer(what: Dealer, beyond = -1): Pad | null {
    return closestDealer(this, what, beyond);
  }
  visitDealer(what: Dealer): boolean {
    return visitDealer(this, what);
  }
  boats(most = 4): ReturnType<Town["boatsNear"]> {
    return boatsHere(this, most);
  }
  get marinas(): { n: number; name: string; x: number; y: number; left: number; far: number }[] {
    return marinasHere(this);
  }
  marinaAt(n: number): { x: number; y: number } | null {
    return marinaAt(this, n);
  }
  visitMarina(n: number): boolean {
    return visitMarina(this, n);
  }
  boatAt(key: string): { x: number; y: number } | null {
    return boatAt(this, key);
  }
  get cargoShips(): { id: string; x: number; y: number; far: number }[] {
    return this.deck.cargoShips;
  }
  visitShip(id: string): boolean {
    return this.deck.visitShip(id);
  }
  visitBoat(key: string): boolean {
    return visitBoat(this, key);
  }
  visitStop(system: System): boolean {
    return visitStop(this, system);
  }

  // --- The door of a safehouse at the water: see `features/safehouses/player.ts` ---

  waterDoor(): WaterDoor | null {
    return waterDoor(this);
  }
  usesWaterDoor(): boolean {
    return usesWaterDoor(this);
  }

  // --- What their vehicle does besides driving: see `world/special.ts` ---

  get jet(): Special["jet"] {
    return this.extras.jet;
  }
  set jet(jet: Special["jet"]) {
    this.extras.jet = jet;
  }
  special(): string | null {
    return this.extras.special();
  }

  // --- Getting in and out: see `world/boarding.ts` ---

  crane(): ReturnType<Machines["near"]> {
    return craneHere(this);
  }
  within(): Door | null {
    return within(this);
  }
  getIn(): boolean {
    return getIn(this);
  }
  workCrane(): boolean {
    return workCrane(this);
  }
  drives(car: Loose) {
    return drives(this, car);
  }
  canTakeWheel(): boolean {
    return canTakeWheel(this);
  }
  takeWheel(): boolean {
    return takeWheel(this);
  }
  getOut(): boolean {
    return getOut(this);
  }
  beside(
    car: Loose,
    drove: boolean,
  ): { x: number; y: number; side: number; swims: boolean; deck?: number } | null {
    return beside(this, car, drove);
  }
  drop(): boolean {
    return drop(this);
  }

  // --- What the one key does first ---

  /**
   * What stands at their stop, when they want that more than what they can get into. On a platform they always do. But a car
   * right beside them comes before a bus that stands a few steps away.
   */
  boards(): Choice | null {
    const [first] = this.choices();
    const door = first?.bus ? this.within() : null;
    return first && (!door || door.line) ? first : null;
  }

  /**
   * Out of what they are in. Otherwise what they want most here (row 340): the bag beside them, the tram or the train at
   * their platform, the car next to them, or a crane.
   */
  use(): boolean {
    if (this.held) return false;
    if (this.hideout.climbsOut()) return true;
    // On a low deck they get with a key of its own: this one is for its wheel.
    const climbs = this.ladder()?.low === false && this.climbAboard();
    if (this.getUpFromTable() || this.usesWaterDoor() || climbs) return true;
    if (this.pullsOpen() || this.jumpsOver()) return true;
    if (this.leave() || this.pickUp()) return true;
    // Down again goes with another key.
    if ((this.job?.can !== "put" && this.handles()) || this.openGate()) return true;
    if (this.loadsUp()) return true;
    if (this.reads() || this.talks()) return true;
    const line = this.boards();
    line?.act();
    if (line !== null || this.getIn() || this.workCrane() || this.play()) return true;
    return this.hideout.climbsIn();
  }
  get barrel() {
    return this.fight.barrel;
  }
  get self(): this {
    return this;
  }
  /** Out of the car they sit in, or down from the crane. */
  leave(): boolean {
    const { hero, machines } = this;
    if (this.held) return false;
    if (!machines.run) return carOf(hero) !== null && this.getOut();
    machines.stop();
    return true;
  }

  // --- Who buys what they stole: see `features/dealers/player.ts`. And supplies out of a yard: `features/warehouses/player.ts` ---

  sale(): { pad: Pad; price: number | null; label: string; load?: true } | null {
    return saleHere(this);
  }
  sell(): boolean {
    return sell(this);
  }
  stockHere(): { k: Kerb; car: Loose; label: string } | null {
    return stockHere(this);
  }
  loadsUp(): boolean {
    return loadsUp(this);
  }

  // --- Every step ---

  was = { x: 0, y: 0 };

  /** One step of `STEP` seconds for them and for the town. */
  step(wish: Wish) {
    this.town.begin();
    this.hopping.crosses();
    this.deck.getsAboard();
    this.move(wish);
    this.town.step();
  }

  /** How hard they push the gas of what they drive now, from 0 to 1: for who listens to it. */
  foot = 0;
  /** They lean on the horn of it (row 151), and which station its radio is on: see `sound/dial.ts`. 0 is off. */
  horn = false;
  radio = 0;
  /** How far off their way a drink takes them now, in radians. */
  sway = 0;
  /** What becomes of what they want after a drink or two (L2): behind the wheel, and with a gun. On foot: see `towards`. */
  private swayed(wish: Wish): Wish {
    this.sway = swayAt(this.drinks, this.town.now);
    const { sway } = this;
    if (sway === 0) return wish;
    const off = drivesOff(sway);
    const drives = this.hero.car && {
      toward: wish.toward + off,
      turn: Math.max(-1, Math.min(1, wish.turn + off)),
    };
    const { aim } = wish;
    const aims = aim !== null && aim !== undefined && { aim: aim + aimsOff(sway) };
    return { ...wish, ...drives, ...aims };
  }

  /** One step for them alone. */
  move(asked: Wish) {
    const { hero } = this;
    const wish = this.swayed(asked);
    this.foot = hero.car ? Math.max(wish.gas, wish.push, wish.brake * 0.35) : 0;
    this.horn = wish.horn === true && hero.car !== null && hero.car.damage < 100;
    this.shake *= Math.exp(-STEP * 12);
    for (const tank of this.bottles.tanks.values()) tank.step(STEP);
    // Whoever drives it on says so again in this step.
    if (this.bottles.lit) this.bottles.lit.burst = false;
    this.bottles.lit = null;
    this.deck.carried();
    const spot = this.focus();
    this.near.look(spot.x, spot.y);
    // Indoors the floor is that of the street, and who was sent somewhere else begins there again.
    const sent = Math.hypot(hero.x - this.was.x, hero.y - this.was.y) > 6;
    if (this.away || sent) hero.h = 0;
    this.was = { x: hero.x, y: hero.y };
    this.transit.rises();
    this.mess.floor = hero.h;
    const { hall } = this;
    // In a train of the metro they are below the street too, but in no station.
    const under = this.travels?.level?.value.startsWith("metro") ? UNDER : 0;
    this.mess.place = hall?.deep ? hall.id : under;
    this.town.depth = hall ? hero.h : 0;
    this.waking.recover();
    this.openShops();
    const sits = carOf(hero) !== null;
    if (sits || this.travels?.now) this.inside = null;
    // Somebody sent them elsewhere.
    if (!this.inside) [this.lifting, this.hoist, this.inBed, this.gown] = [null, null, null, null];
    if (hero.down > 0 || hero.z > 0) this.inBed = null;
    this.keepsOut();
    // Knocked off their stool, or an officer has them.
    if (!this.inside || hero.down > 0 || hero.z > 0 || this.held) this.leaveTable();
    if (sent || sits || hero.z > 0) [this.climbs.climbing, this.climbs.above] = [null, 0];
    // By the clock of the timetable: that is the same for everybody in the room.
    this.keepsCars();
    this.inside?.step(STEP, this.inside.toRoom(hero.x, hero.y), this.time, this.flow.hour);
    this.peep();
    this.transit.crowds(sent);
    this.custody.dodges();
    this.security.step(STEP);
    if (this.inside) this.scuffles.step(this.inside);
    if (this.machines.run && (sent || hero.down > 0 || hero.z > 0)) this.machines.stop();
    if (hero.car) {
      steer(this, hero.car, wish);
    } else if (hero.rides) {
      // They go where the car goes.
      const { x, y, dir } = hero.rides;
      const h = isBoat(hero.rides) ? 0 : hero.rides.h;
      Object.assign(hero, { x, y, h, dx: Math.cos(dir), dy: Math.sin(dir), v: 0, swims: false });
    } else if (this.machines.run) {
      const [ax, ay, push] = this.towards(wish);
      this.machines.step(ax, ay, push, lowers(wish));
    } else if (this.hoist) this.hoisted();
    else if (this.lifting) this.carry(along(this, wish));
    else if (this.inBed) this.rest(this.towards(wish));
    else if (this.seat) this.playing();
    else if (this.hideout.step()) hero.v = 0;
    // No scene guards that this comes before the next one: what it asks here is never true at the same time as that.
    else if (this.climbs.climbing && hero.down <= 0 && hero.z <= 0) this.climbs.climb();
    else if (hero.z > 0 || hero.vz > 0 || hero.down > 0) tumble(this);
    // An officer has them.
    else if (this.held) hero.v = 0;
    // On a platform or on board nothing on the street can touch them.
    else if (!this.helping.tend(wish) && !this.chores.pries(wish) && !this.robbery.robs(wish)) {
      if (!this.breaks(wish.help === true) && !this.transit.travel(wish)) walk(this, wish);
    }
    if (hero.down > 0 || this.held || !this.inside) this.breaking = null;
    drowns(this);
    this.transit.onTracks();
    if (this.holdup && (this.helpless || this.held || hero.down > 0)) this.robbery.letsTillGo();
    // Nobody fights in bed, in cuffs, while they play, force a door or empty a till. With a sack on their back they do
    // (row 404).
    const still = this.inBed || this.seat || this.held;
    const calm = still || this.chores.works || this.holdup !== null || this.breaking !== null;
    const { dx, dy } = hero;
    this.fight.step(calm ? { ...wish, fire: false, tap: false } : wish);
    // And who lies or sits there does not turn with the mouse (feedback 250).
    if (still) Object.assign(hero, { dx, dy });
    smoulder(this);
    this.extras.act(wish);
    bleed(this);
    this.mess.floor = 0;
    this.deck.stands();
  }

  // --- On a deck, or on a part of a pier that floats: see `features/ships/player.ts` ---

  get stood(): OnDeck["stood"] {
    return this.deck.stood;
  }
  set stood(stood: OnDeck["stood"]) {
    this.deck.stood = stood;
  }
  ladder(): Way | null {
    return this.deck.ladder();
  }
  overSide(): { x: number; y: number; dry: boolean } | null {
    return this.deck.overSide();
  }
  stepsOff(): boolean {
    return this.deck.stepsOff();
  }
  overTheSide(): boolean {
    return this.deck.overTheSide();
  }
  climbAboard(): boolean {
    return this.deck.climbAboard();
  }
  floating(): Loose | null {
    return this.deck.floating();
  }
  pullsOpen(): boolean {
    return this.deck.pullsOpen();
  }

  // --- From boat to boat: see `features/boats/player.ts` ---

  alongside(): { label: string; get: () => Loose } | null {
    return this.hopping.alongside();
  }
  jumpsOver(): boolean {
    return this.hopping.jumpsOver();
  }

  // --- Which way they want to go, and how fast: see `world/pace.ts` ---

  towards(wish: Wish): [ax: number, ay: number, push: number] {
    return towards(this, wish);
  }

  // --- Public transport: see `features/transit/player.ts` ---

  get railway(): boolean {
    return this.transit.railway;
  }
  rises() {
    return this.transit.rises();
  }
  get halls(): Transit["halls"] {
    return this.transit.halls;
  }
  set halls(halls: Transit["halls"]) {
    this.transit.halls = halls;
  }
  board(): Board | null {
    return this.transit.board();
  }
  ferry(): Sailing | null {
    return this.transit.ferry();
  }
  get landings(): { n: number; to: string; x: number; y: number }[] {
    return this.transit.landings;
  }
  choices(): Choice[] {
    return this.transit.choices();
  }

  // --- On foot: see `world/walking.ts` ---

  /** Which way they walked last. */
  goes: readonly [number, number] = [1, 0];
  around(x: number, y: number): Box[] {
    return around(this, x, y);
  }

  // --- Thrown, in the air and down again: see `world/falling.ts` ---

  topples() {
    return topples(this);
  }
  runOver(b: Box, vx: number, vy: number, gently = false) {
    return runOver(this, b, vx, vy, gently);
  }
  fling(ux: number, uy: number, v: number, side: number, gently = false) {
    return fling(this, ux, uy, v, side, gently);
  }
  flies(vx: number, vy: number) {
    return flies(this, vx, vy);
  }
  knock(vx: number, vy: number, most = 14) {
    return knock(this, vx, vy, most);
  }

  // --- At the wheel: see `world/steering.ts` ---

  holdOn(car: Loose, vx: number, vy: number) {
    return holdOn(this, car, vx, vy);
  }

  // --- In a car that fell in the water: see `world/drowning.ts` ---

  get sinking(): { left: number; under: boolean } | null {
    return sinking(this);
  }

  // --- Tied up, and at anchor: see `features/boats/player.ts` ---

  get ownBoat(): { x: number; y: number; name: string } | null {
    return this.mooring.ownBoat;
  }
  canMoor(): { does: "tie" | "anchor" | "free"; car: Loose } | null {
    return this.mooring.canMoor();
  }
  moors(): boolean {
    return this.mooring.moors();
  }

  /** Turns the lamps of what they drive off, or on again (feedback 311). In the dark the police see it less far then. */
  dims(): boolean {
    const { car } = this.hero;
    if (!car || car.damage >= 100) return false;
    car.dim = !car.dim;
    return true;
  }

  // --- Nitro: see `features/garages/player.ts` ---

  get wild(): boolean {
    return this.bottles.wild;
  }
  set wild(wild: boolean) {
    this.bottles.wild = wild;
  }
  get nitro(): { full: number; burns: boolean; wait: number } | null {
    return this.bottles.nitro;
  }
  boosts(): boolean {
    return this.bottles.boosts();
  }

  // --- A seatbelt and a helmet: see `world/wearing.ts` ---

  get belted(): boolean {
    return this.belts.belted;
  }
  get helmet(): boolean {
    return this.belts.helmet;
  }
  set helmet(helmet: boolean) {
    this.belts.helmet = helmet;
  }
  get helmetsLost(): number {
    return this.belts.helmetsLost;
  }
  canWear(): { what: Safety; on: boolean } | null {
    return this.belts.canWear();
  }
  wear(): boolean {
    return this.belts.wear();
  }
  aches(much: number) {
    return this.belts.aches(much);
  }

  /** The hardest blow to the own car in this step, in metres per second. */
  hardest = 0;
}
