/**
 * The city as the owner's device runs it for everybody, in a worker. Every player moves their own character
 * and sends where they are and what they did; here that becomes true for the others. It says what is close to
 * each of them. No screen.
 *
 * Something in the city has one name on every device, a `ref`: `c:12` is a loose car by its number, `b:7`
 * something in the traffic by its handle, and a parked car, a tractor or a forklift has the name of its
 * place (see `Stands.gone`).
 */
import { type Box, hang, harm, harmAfloat, STEP, speedOf } from "../drive/car";
import { type Moor, ROPE } from "../drive/drift";
import { giveHeft, hasHeft, tiltOf } from "../drive/heft";
import { parkedIn } from "../drive/parked";
import { isBoat, type Rgb, TRAILERS, type TrailerName, vehicleOf } from "../drive/vehicles";
import type { House } from "../map/finder";
import { hash, hashText } from "../map/num";
import { withQuays } from "../map/quays";
import { numberOf, type Settings, ZONES } from "../map/settings";
import { diceOf } from "../map/spotdice";
import type { City } from "../map/types";
import {
  ARMS,
  ARMS_INSIDE,
  armOf,
  type Gear,
  isThrown,
  mostFor,
  NONE,
  numberOfArm,
  START,
  threatOf,
} from "../people/arms";
import { BESIDE, FULL } from "../people/health";
import { AFLOAT } from "../play/afloat";
import { isTank } from "../play/army";
import { BOOM } from "../play/bang";
import type { Sits } from "../play/casinos";
import type { Gain } from "../play/combo";
import type { Drop } from "../play/drop";
import type { Sight } from "../play/effects";
import { feels } from "../play/feels";
import { needsBullets } from "../play/fight";
import { badgeOf, DEALS, type Deal, floats, type Owned, placeOf } from "../play/garage";
import { TALKS } from "../play/givers";
import { carOf, type Guest, type Hero } from "../play/guest";
import { tillOf } from "../play/holdups";
import type { JobId } from "../play/jobs";
import { DOES } from "../play/jobsight";
import { type Law, noLaw, type Strength } from "../play/law";
import { ENDS, type End, endOf, kills, noStats, type Stats } from "../play/lives";
import type { Loose } from "../play/loose";
import type { Haul } from "../play/loot";
import type { Muzzle } from "../play/muzzle";
import type { Nearby } from "../play/nearby";
import { RACE_ASKS } from "../play/races";
import type { Raft } from "../play/rafts";
import type { Line } from "../play/seats";
import type { Pool } from "../play/shells";
import type { Shove } from "../play/shove";
import { fellIn } from "../play/sinking";
import { isParked } from "../play/stage";
import { isWeapon } from "../play/supplies";
import { Town } from "../play/town";
import { noOwn, type OwnSteps, showsFrom, UPS } from "../play/upgrades";
import { isShip, lookoutOf } from "../play/vessel";
import { AROUND, type WantedCar, whichOf, wishOf } from "../play/wanted";
import { further, isAtStreet, leaves } from "../play/ways";
import { type Caller, HASTES } from "../shops/comings";
import { type Company, isHall, shopId } from "../shops/company";
import { denDoor, densOf, isAtBoard, isAtGo } from "../shops/den";
import type { Unit } from "../shops/unit";
import { inUnit } from "../shops/units";
import type { UpId } from "../shops/upids";
import { weatherAt } from "../sky/weather";
import { withWind } from "../sky/wind";
import { CRAFT } from "../traffic/ferries";
import { type Body, Flow } from "../traffic/flow";
import type { Walker } from "../traffic/people";
import { Rides } from "../traffic/rides";
import { Aims } from "./aims";
import { homesOf, middleOf, type Spot } from "./homes";
import { withFeatures } from "./parts";
import { noTally, type Tally } from "./run";
import type { Kept, SavedCar, SavedWorld, Took } from "./saved";
import {
  type Controls,
  FLEET,
  fleetAt,
  isNewer,
  type Mood,
  type Near,
  type NearBody,
  type NearCar,
  type NearCrane,
  type NearOil,
  type NearRaft,
  type NearWalker,
  type PlayerLook,
  packNear,
  type Report,
  type Seen,
} from "./wire";
import type { Rig, Wheels } from "./wire/controls";
import type { TownEvent } from "./wire/events";
import { dressedAs } from "./wire/looks";
import { type Pose, soundsOf } from "./wire/pose";

/** Seconds of one step of the runtime. */
export const TICK = 1 / 30;
/** Metres outside a screen where cars and people are told about: they can come into view in a moment. */
const [MORE_CARS, MORE_FOLK] = [28, 9];
/** The most cars and people one player hears of. */
const [MOST_BODIES, MOST_FOLK, MOST_CARS] = [90, 130, 40];
/** Metres in which they hear of a container ship. */
const SHIPS = 260;
/** How often something new comes with its looks, and after how many seconds again. */
const [TELL, AGAIN] = [3, 3];
/** The most of each that come with their looks in one message. */
const LOOKS = { cars: 10, bodies: 14, walkers: 20, rafts: 3, oil: 12 };
/** Metres in which they hear of parts of piers that float, the most of them, and in every how many messages. */
const [ADRIFT, MOST_ADRIFT, SLOWLY] = [260, 12, 4] as const;
/** From here on down their numbers are among those of everything else that has looks. */
const [RAFTED, OILED] = [-100_000, -200_000] as const;
/** Metres from a player to what they can say they did something to. */
const REACH = 110;
/** Seconds before somebody whose page does not play any more has left the table. */
const LEFT_TABLE = 3;
/** What everybody has in their pocket when they begin to roam free. With a quota that is nothing (row 54). */
export const POCKET = 250;
/** Metres from the middle of a bank to somebody at one of its tellers. */
const BANKS = 60;
/** How much damage at once is a crash, of 100, and in how many seconds the next one cannot come. */
const [CRASH, AGAIN_CRASH] = [3, 1];

/** Metres from a player to the car they sat in, when they come back to it. */
const SEAT = 6;
/** Seconds without a word from who drives, before somebody beside them can take the wheel. */
const SILENT = 1;
/** Metres a blow can come from. More than an arm is long: both moved on while the news was on its way. */
const LUNGE = 8;
/** Metres that a car somebody hits can be somewhere else on their page. */
const BELIEVED = 14;
/** The most seconds that a car moves on by itself, because the news that somebody hit it took that long. */
const MOST_LATE = 0.6;
/** Metres from somebody to a shop window they break: as far as a rocket goes, and the blast after it. */
const PANES = 55;
/** What flies around when a piece with a name that begins like this breaks. Everything else is stone. */
const MADE_OF: Readonly<Record<string, string>> = { glass: "glass", stuff: "boards" };
/** Seconds that news from a slow phone can be on its way. */
const LATE = 0.5;
/** How many things that lie on the street somebody hears of. */
const MOST_DROPS = 12;
/** And how many flames, columns of smoke from one that is closed, and flames on its walls and its roof. A whole one can burn. */
const [MOST_FLAMES, MOST_SMOKE, MOST_WALLS] = [40, 12, 18];
/** Metres outside of somebody's picture from where they hear the police helicopter. */
const HEARD = 110;
/** Somebody like this lies on the ground, or will in a moment. */
const LYING = new Set<Pose["state"]>(["lie", "fly", "flail", "down"]);
/** The most small things that are gone in a save. What went first comes back: a save has to stay small. */
const MOST_GONE = 50_000;

/** The hour of the day at a moment, the same on every device. `later`: hours that a cheat put the clock ahead. */
export function hourAt(settings: Settings, time: number, later = 0): number {
  const day = numberOf(settings, "day-length");
  const start = numberOf(settings, "time-of-day") + later;
  return (day > 0 ? start + (time * 24) / (day * 60) : start) % 24;
}
/** Seconds on the clock of a city when it is this late there for the first time. */
export function momentAt(settings: Settings, hour: number): number {
  const day = numberOf(settings, "day-length") * 60;
  const later = (hour - numberOf(settings, "time-of-day") + 48) % 24;
  return day > 0 ? (later / 24) * day : 0;
}
/**
 * The weather at a moment, thrown with the same dice as the sky on the screen (`draw/weather.ts`). `sky`: the kind
 * that a cheat asked for.
 */
export function weatherIn(settings: Settings, time: number, sky: string | null = null, later = 0) {
  const seed = hash(hashText(String(settings.seed)), 9, 0, 0);
  const strength = numberOf(settings, "weather-strength") / 100;
  const plain = weatherAt(sky ?? String(settings.weather), seed, time, strength);
  return withWind(plain, hourAt(settings, time, later), seed, time);
}

/** One player, as the town knows them. */
export class Visitor implements Guest {
  readonly hero: Hero;
  readonly near: Nearby;
  shake = 0;
  away = false;
  binned = false;
  money: number;
  pose: Pose | null = null;
  /** The car they drive, as they last said, and on a ferry the moment that this and `pose` are about. */
  wheels: Wheels | null = null;
  at: number | null = null;
  see: [number, number] = [60, 40];
  /** The last of their reports that was handled. */
  done = 0;
  /** What they heard of, how often its looks came along, and when. */
  readonly told = new Map<number, { times: number; at: number }>();
  /** Whose looks are in the message that is made now, and at which place in its lists. */
  readonly shown: { list: keyof typeof LOOKS; index: number; key: number }[] = [];
  /** Messages since the last one about what floats, and how many of those had come loose by then. */
  adrift = { quiet: 0, stamps: 0 };
  /** How many of the small things that are gone they know of. Below zero: they heard nothing yet. */
  sent = -1;
  /** How many bytes of the file of an old city went to them. */
  file = 0;
  /** The crane they work or the forklift they drive, and what the town has on it. */
  rig: Rig | null = null;
  load: Loose | null = null;
  /** Seconds since their device said something. */
  silent = 0;
  /** How they are, as their device last said, and how often somebody helped them up. */
  health: number;
  armour: number;
  helped = 0;
  /** What they have to hit and shoot with, as their device last said. */
  gear: Gear;
  /** What they had made better about themselves in a safehouse. */
  ups: OwnSteps;
  /** They still have to say where they come in. Until then their device does not say where they are. */
  asks = false;
  /** What they did today, and when they had their last crash. */
  tally: Tally;
  crashed = Number.NEGATIVE_INFINITY;
  /** What they did in all their lives, for the bill and the app. */
  stats: Stats;
  /** What they know about the police, and how often they were brought to a station. */
  readonly law: Law = noLaw();
  jails = 0;
  /** They were brought there since somebody last asked: whatever they had with them is not theirs any more. */
  fell = false;
  givesIn = false;
  /** Seconds that they sit at a table in a casino and their own page says that they do not. */
  idle = 0;
  get cash(): number {
    return this.money;
  }
  spends(much: number) {
    this.money -= much;
  }

  constructor(
    readonly id: string,
    private readonly town: Town & { readonly events: TownEvent[] },
    at: Kept,
  ) {
    this.near = town.stands.watch();
    [this.money, this.health, this.armour] = [at.money, at.health, at.armour];
    [this.gear, this.ups] = [at.gear, at.ups];
    this.tally = { ...at.tally };
    this.stats = { ...at.stats, now: { ...at.stats.now } };
    const still = { v: 0, steps: 0, swims: false, down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0 };
    const free = { car: null, rides: null, flails: false };
    this.hero = { x: at.x, y: at.y, dx: 1, dy: 0, ...free, ...still };
  }
  /** Who works a crane looks at its hook, and that can hang 40 metres away from them. */
  focus() {
    const { rig, hero } = this;
    if (hero.car && isShip(hero.car)) return lookoutOf(hero.car);
    return rig?.crane ? { x: rig.x, y: rig.y, vx: 0, vy: 0 } : hero;
  }
  holds(car: Loose): boolean {
    return car === this.load;
  }
  // What touches them they find out themselves: their own device knows best where they are.
  struck(_b: Box, _vx: number, _vy: number) {}
  bumped(_hard: number) {}
  blasted(_x: number, _y: number, _reach: number, car: Loose | null) {
    const { hero } = this;
    if (car && carOf(hero) === car) Object.assign(hero, { car: null, rides: null });
  }
  get shop(): number {
    return this.pose?.shop ?? 0;
  }
  /** Nobody sees what they have in their hands in a car. */
  get threat(): number {
    return this.sitsIn ? 0 : threatOf(this.pose?.arm ?? 0);
  }
  get sitsIn(): Loose | null {
    return carOf(this.hero);
  }
  /** In a car nobody sees what is in their bag. And without days there is no bank to bring it to. */
  get flashy(): boolean {
    const { town, money, ups } = this;
    return town.shared !== null && !this.sitsIn && money >= showsFrom(ups.bag);
  }
  get shoots(): boolean {
    return armOf(this.pose?.arm ?? 0).gun !== undefined;
  }
  get horn(): boolean {
    return soundsOf(this.pose?.sound ?? 0).horn;
  }
  get fair(): boolean {
    const { hero, away, health, rig, pose } = this;
    if (!pose || carOf(hero) || away || hero.swims || rig?.crane) return false;
    return hero.down <= 0 && health > 0;
  }
  /** Down for good, until they wake up somewhere. */
  get gone(): boolean {
    return this.health <= 0 && this.pose?.state !== "down";
  }
  get helpless(): boolean {
    return this.health <= 0;
  }
  cuffed(car: Loose) {
    [this.givesIn, this.law.cuffs] = [false, true];
    Object.assign(this.hero, { car: null, rides: car });
  }
  freed() {
    this.law.cuffs = false;
    this.hero.rides = null;
  }
  hauled(haul: Haul) {
    this.town.events.push({ k: "haul", to: this.id, ...haul });
  }
  jailed() {
    this.freed();
    Object.assign(this.hero, { car: null });
    this.jails = (this.jails + 1) & 255;
    this.fell = true;
    this.tally.arrests++;
  }
  mugged(much: number, vx: number, vy: number, how: End) {
    const own = { by: "", much, vx: cm(vx), vy: cm(vy), how };
    this.town.events.push({ k: "blow", to: this.id, ...own });
  }
  glimpse(_from: Muzzle, _arm: number) {}
  // Who stands in a shop only the pages know.
  quake(_x: number, _y: number, _reach: number) {}
  earned(much: number, found = false) {
    this.money += much;
    // Whoever earned it first has the honour (row 135).
    if (!found) this.tally.earned += Math.round(much);
  }
  /** When their car landed last, on the clock of the ticks. */
  leapt = Number.NEGATIVE_INFINITY;
  gains(gain: Gain, x: number, y: number) {
    const { much, times, left, bored } = gain;
    this.stats.now.damage += Math.round(much);
    if (times > 1) this.tally.combo = Math.max(this.tally.combo, Math.round(times * 100));
    const own = { much, times, left: cm(left), bored, x: cm(x), y: cm(y) };
    this.town.events.push({ k: "gain", to: this.id, ...own });
  }
  kills(who: string) {
    kills(this.stats.now, who);
  }
  /** Two can walk over it at once, so the town says who has it. What it does is for their own device. */
  takes({ what }: Drop): boolean {
    const { health, armour, gear, pose, town, id } = this;
    if (!pose || health <= 0) return false;
    if (what === "health" && health >= FULL) return false;
    if (what === "armour" && armour >= FULL) return false;
    if (what === "bullets" && !needsBullets(gear, town.carry)) return false;
    if (isWeapon(what)) {
      const number = numberOfArm(what);
      if ((gear[number] ?? NONE) >= mostFor(number, town.carry)) return false;
    }
    town.events.push({ k: "got", to: id, what });
    return true;
  }
}

/** The town of the owner's device: what others would see goes out as events, instead of into a picture. */
class OpenTown extends Town {
  readonly events: TownEvent[] = [];
  /** Whose report is handled now: they saw it already. */
  by: string | null = null;
  constructor(
    flow: Flow,
    private readonly handle: (o: object) => number,
  ) {
    super(flow, parkedIn, diceOf);
  }
  override refOf(b: Body): string {
    return `b:${this.handle(b)}`;
  }
  /** Lets one car move on by itself for the time that the news about it took to get here. */
  catchUp(car: Loose, seconds: number) {
    const steps = Math.round(Math.min(MOST_LATE, Math.max(0, seconds)) / STEP);
    for (let k = 0; k < steps && this.loose.includes(car); k++) this.roll(car);
  }
  /** Lorries with something else behind them than a moment ago, by their number. Every page has to hear how they look now. */
  readonly changed: number[] = [];
  override hangs(car: Loose, kind: TrailerName, dice?: number) {
    super.hangs(car, kind, dice);
    this.changed.push(car.id);
  }
  override fallsIn(car: Loose, hard: number) {
    super.fallsIn(car, hard);
    this.changed.push(car.id);
  }
  override moors(who: Guest, car: Loose, moor: Moor | null) {
    super.moors(who, car, moor);
    this.changed.push(car.id);
  }
  override slips(car: Loose) {
    super.slips(car);
    this.changed.push(car.id);
  }
  /** The shop they are in, or 0. */
  where = 0;
  override show(s: Sight, car?: Loose, of?: Guest) {
    const whose = of instanceof Visitor && { of: of.id };
    const own = { ...(this.by !== null && { by: this.by }), ...(car && { car: car.id }), ...whose };
    const { where: shop } = this;
    this.events.push({ k: "see", s: rounded(s), ...own, ...(shop !== 0 && { shop }) });
  }
  override crack({ x, y, h, dir }: Muzzle, arm: number, shop = 0) {
    const from = { x: cm(x), y: cm(y), h: cm(h), dir: turned(dir) };
    this.events.push({ k: "shot", ...from, arm, ...(shop !== 0 && { shop }) });
  }
  override bombards(at: Guest, arm: number, from: Muzzle, far: number, own: Loose | null = null) {
    super.bombards(at, arm, from, far, own);
    const way = { x: cm(from.x), y: cm(from.y), h: cm(from.h), dir: turned(from.dir) };
    this.events.push({ k: "shell", by: "", arm, far: cm(far), shop: 0, car: own?.id ?? 0, ...way });
  }
  override boom(x: number, y: number, h: number, shop: number, by: Guest | null, size = BOOM) {
    const id = by instanceof Visitor ? by.id : "";
    const other = size !== BOOM && { size };
    this.events.push({ k: "boom", by: id, shop, x: cm(x), y: cm(y), h: cm(h), ...other });
    this.tears(x, y, h, shop, size, by);
  }
  /** Somebody in a shop is hit by what nobody's page did itself: so every page still has to show it. */
  override brawled(place: Company, n: number, down: boolean, { vx, vy, hurts, burns }: Shove) {
    const shove = { vx: cm(vx), vy: cm(vy), hurts, burns };
    this.events.push({ k: "inside", by: "", shop: place.id, n, down, ...shove });
  }
  override welcomes(shop: number, { slot, trip, look }: Caller, door: number) {
    this.events.push({ k: "caller", shop, door, slot, trip, ...dressedAs(look) });
  }
  override runsDry(shop: number, x: number, y: number) {
    this.events.push({ k: "fled", shop, x: cm(x), y: cm(y) });
  }
  override wins(by: Guest, much: number, at: Sits & { x: number; y: number }) {
    // Only who is in there sees it.
    const { where } = this;
    this.where = shopId(hashText(at.unit.key));
    super.wins(by, much, at);
    this.where = where;
  }
  /** No sparks for nobody. */
  override grinds() {}
  /** Nobody looks here. Only who burns counts. */
  override dirty() {
    this.mess.now += STEP;
    for (const [who, until] of this.mess.fires) {
      if (until < this.mess.now) this.mess.fires.delete(who);
    }
  }
}
const rounded = (s: Sight): Sight =>
  Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 100) / 100 : v]),
  ) as Sight;

/** About where a car stands that somebody wants. */
type Hidden = Pick<WantedCar, "colour" | "x" | "y" | "area">;

export class LiveCity {
  /** The traffic and the town. Another one after every night: see `dawn`. */
  flow: Flow;
  town: OpenTown;
  readonly guests = new Map<string, Visitor>();
  /** Who handed their cash to a teller, since the run last looked. */
  readonly tellers: string[] = [];
  /** What was bought in a safehouse with the money of the team since then, in dollars. */
  readonly bought: number[] = [];
  /** Who wants which step of an upgrade there. The rules say whether they get it: see `better` in `run.ts`. */
  readonly wishes: { by: string; id: UpId; step: number }[] = [];
  /** Who wants something with a place in the garage. The same goes for that. */
  readonly deals: { by: string; place: number; deal: Deal }[] = [];
  /** Who held up which shop, and whether they have most of what was in there. For who has that on their list. */
  readonly robbed: { by: Visitor; key: string; most: boolean }[] = [];
  /** Where the jobs on somebody's list are. */
  readonly aims = new Aims(this);
  /** What somebody who is new has on them. */
  pocket = POCKET;
  /** Every small thing that is gone, in the order they went. */
  readonly log: Took[] = [];
  /** Who was here before, by their name on the list of players. */
  readonly gone = new Map<string, Kept>();
  /** Where everybody begins, and which safehouse that is. Below zero: none was picked yet. */
  home: Spot;
  place = -1;
  /**
   * Who roams free says at which safehouse they come in (row 306). Not after a reload of the owner's page: `back` are
   * those who were here already.
   */
  asks = false;
  private readonly back = new Set<string>();
  /** How strong the police are here: a setting of the world (row 323). */
  police: Strength = "off";
  /** What a cheat did to the clock and the weather: see `Head`. */
  mood: Mood = { later: 0, sky: null };
  private readonly handles = new WeakMap<object, number>();
  private last = 0;
  ticks = 0;
  private jets: Near["jets"] = [];

  constructor(
    /** With Random there is another one after a night: see `move`. */
    public city: City,
    public settings: Settings,
    /** Seconds on the clock of this city. */
    public time: number,
    /** For a city of an older map maker: its file, and which version that was. */
    public old: { bytes: Uint8Array<ArrayBuffer>; generator: number } | null = null,
  ) {
    [this.flow, this.town] = this.build();
    this.home = this.start();
    this.town.supplies.home = this.home;
  }
  /** A town in which nothing happened yet. */
  private build(): [Flow, OpenTown] {
    // As on every page: see `draw/view.ts`.
    this.city = withQuays(this.city);
    const rides = Rides.of(this.city);
    const flow = new Flow(this.city, rides.street());
    rides.live = flow;
    const town = new OpenTown(flow, (o) => this.handleOf(o));
    town.trains = rides;
    town.stands.took = (name, x, y) => this.log.push([name, x, y]);
    return [flow, town];
  }
  /**
   * Overnight the city was repaired (row 19), and everybody begins at the same spot again, as good as new. The
   * numbers of their reports go on, so nothing they say from now on is taken for old news.
   */
  dawn() {
    const { sold } = this.town.dealers;
    this.renew();
    for (const [name, times] of sold) this.town.dealers.sold.set(name, times);
    this.town.dealers.overnight();
  }
  /** Overnight they went to another city (row 300). The buyers there never bought anything of them. */
  move(city: City, settings: Settings) {
    [this.city, this.settings, this.old, this.place] = [city, settings, null, -1];
    this.renew();
  }
  /**
   * A new round of who roams free: everybody comes in again with their cash and their guns, on foot, and stands at the
   * beginning until they said where. In the same city their cars stay where they are.
   */
  arrive(all: Readonly<Record<string, Kept>>) {
    this.back.clear();
    const well = { health: FULL, car: 0, along: 0 };
    Object.entries(all).forEach(([id, kept], n) => {
      const at = this.town.ground.pavement(...besideHome(this.home, n));
      this.gone.set(id, { ...kept, ...at, ...well });
    });
  }
  /** After a load: the safehouse this day began at. */
  begins(place: number) {
    this.place = place;
    this.home = this.start();
    this.town.supplies.home = this.home;
  }
  /** The same city without anything that happened in it, and everybody at the beginning. */
  private renew() {
    const { best } = this.town.races;
    [this.flow, this.town] = this.build();
    this.town.races.best = best;
    this.home = this.start();
    this.town.supplies.home = this.home;
    this.log.length = 0;
    this.jets = [];
    const all = [...this.guests].map(([id, v]) => ({ id, v, kept: this.keep(v) }));
    this.guests.clear();
    for (const { id, v, kept } of all) {
      const { money, health, car, along } = { money: 0, health: FULL, car: 0, along: 0 };
      const fresh = this.join(id, { ...kept, ...this.beside(), money, health, car, along });
      Object.assign(fresh, { done: v.done, helped: v.helped, see: v.see });
    }
    // Who left comes back where all the others began.
    for (const [id, kept] of this.gone) {
      this.gone.set(id, { ...kept, ...this.home, money: 0, health: FULL, car: 0, along: 0 });
    }
  }
  /** Where the next one who comes in stands: side by side along the pavement, not on top of each other. */
  private beside(): { x: number; y: number } {
    const [x, y] = besideHome(this.home, this.guests.size);
    return this.town.ground.pavement(x, y);
  }

  /** A number for something that moves, the same for as long as it is there. */
  private handleOf(o: object): number {
    let own = this.handles.get(o);
    if (own === undefined) {
      // Two bytes on the wire, so in a long round they begin again. Never one that is still in use.
      do this.last = (this.last % 65535) + 1;
      while (this.used.get(this.last)?.deref() || this.town.known.has(`b:${this.last}`));
      own = this.last;
      this.handles.set(o, own);
      this.used.set(own, new WeakRef(o));
    }
    return own;
  }
  private readonly used = new Map<number, WeakRef<object>>();

  /** On the pavement before the safehouse they picked, or else in the middle of downtown. */
  private start(): Spot {
    const { ground } = this.town;
    const picked = homesOf(this.city)[this.place];
    if (picked) return ground.pavement(picked.x, picked.y);
    const { x, y } = middleOf(this.city);
    return ground.pavement(x, y, "downtown", 300);
  }

  // --- Who is here ---

  join(id: string, kept: Kept | null = this.gone.get(id) ?? null): Visitor {
    const old = this.guests.get(id);
    if (old) return old;
    const whole = { health: FULL, armour: 0, gear: START, tally: noTally(), ups: noOwn() };
    const own = { ...whole, stats: noStats() };
    const fresh = () => ({ ...this.beside(), money: this.pocket, car: 0, along: 0, ...own });
    const visitor = new Visitor(id, this.town, kept ?? fresh());
    visitor.asks = this.asks && !this.back.delete(id);
    this.guests.set(id, visitor);
    this.town.guests.push(visitor);
    this.gone.delete(id);
    if (kept && !visitor.asks) this.seat(visitor, kept);
    return visitor;
  }
  /** Back in the car they sat in, when it still stands there and nobody else took their seat. */
  private seat(v: Visitor, { car: drove, along }: Kept) {
    const { town } = this;
    const car = town.loose.find((c) => c.id === (drove || along));
    if (!car || car.damage >= 100 || town.isHeld(car)) return;
    if (Math.hypot(car.x - v.hero.x, car.y - v.hero.y) > SEAT) return;
    if (drove) {
      if (town.driverOf(car)) return;
      town.board(v, car);
      v.hero.car = car;
    } else if (town.hasSeat(car)) town.rideAlong(v, car);
  }
  leave(id: string) {
    const v = this.guests.get(id);
    if (!v) return;
    this.town.casinos.stand(v);
    this.town.jobs.leave(v);
    this.gone.set(id, this.keep(v));
    this.lifts(v, null);
    this.guests.delete(id);
    this.town.guests.splice(this.town.guests.indexOf(v), 1);
    this.town.stands.leave(v.near);
  }
  /** The safehouse they are in. */
  denOf({ shop }: Visitor): Unit | null {
    if (shop === 0) return null;
    return densOf(this.city).find((u) => shopId(hashText(u.key)) === shop) ?? null;
  }
  /** There is a safehouse to stand in. */
  get hasDens(): boolean {
    return densOf(this.city).length > 0;
  }
  /** Whether somebody is in a safehouse. Null: their page did not say yet where they are. */
  isInDen(id: string): boolean | null {
    const v = this.guests.get(id);
    return v?.pose ? this.denOf(v) !== null : null;
  }
  /** Whether somebody stands where the next day begins. Null: this city has no safehouse to stand in. */
  isAtGo(id: string): boolean | null {
    if (!this.hasDens) return null;
    const v = this.guests.get(id);
    const den = v && this.denOf(v);
    return Boolean(den && isAtGo(den, inUnit(den, v.hero.x, v.hero.y)));
  }
  /** Whether somebody stands where this job begins: at the table in a safehouse, or with whoever has it (row 402). */
  mayAsk(id: string, job: JobId): boolean {
    const v = this.guests.get(id);
    if (!v) return false;
    const den = this.denOf(v);
    if (den) return isAtBoard(den, inUnit(den, v.hero.x, v.hero.y));
    // What they see is a moment older than what the town knows.
    const far = (g: { x: number; y: number }) => Math.hypot(g.x - v.hero.x, g.y - v.hero.y);
    return this.town.givers.some((g) => g.id === job && far(g) < TALKS + 3);
  }
  /**
   * A car of the team goes out: it takes the place of the closest parked one to a safehouse. `by`: whoever sent it out, or
   * null in the morning, when it waits where everybody begins. Without any parked car it stands before the door. A boat takes the
   * place of the closest one at a pier (row 109).
   */
  sendsOut(place: number, { name, colour }: Owned, by: string | null = null) {
    const { town } = this;
    const v = by === null ? undefined : this.guests.get(by);
    const den = (v && this.denOf(v)) ?? densOf(this.city)[this.place];
    const door = den ? denDoor(den, 3) : ([this.home.x, this.home.y] as const);
    const far = (o: { x: number; y: number }) => Math.hypot(o.x - door[0], o.y - door[1]);
    const spot = floats(name)
      ? town.mooringNear(...door)
      : town.stands
          .kerbsNear(...door)
          .filter((o) => isParked(o, town.stands.taken))
          .sort((a, b) => far(a) - far(b))[0];
    // There is only one of each.
    for (const c of town.loose.filter((o) => placeOf(o.from) === place)) town.remove(c);
    if (spot) town.stands.take(spot.key, spot.x, spot.y);
    const dir = spot ? Math.atan2(spot.dy, spot.dx) : den ? Math.atan2(den.uy, den.ux) : 0;
    const [x, y] = spot ? [spot.x, spot.y] : door;
    const car = town.free(vehicleOf(name), [...colour], 0.4, x, y, dir, badgeOf(place));
    Object.assign(car, { driven: false, aboard: [], ...(floats(name) && { h: AFLOAT }) });
  }
  /** Houses per island, to throw a dice between. */
  private streets: { city: City; all: House[][] } | null = null;
  /**
   * Parks a car that somebody wants on the place of a parked one, somewhere on this island and out of sight. Gives back the
   * middle of the circle it is in: never the car itself, or nobody would have to look.
   */
  hides(k: number, name: string, island: number, dice: () => number): Hidden | null {
    const spot = this.parks(wishOf(k), name, island, dice);
    if (!spot) return null;
    const [way, off] = [dice() * Math.PI * 2, dice() * AROUND * 0.7];
    const [x, y] = [spot.x + Math.cos(way) * off, spot.y + Math.sin(way) * off];
    return { ...spot, x: Math.round(x), y: Math.round(y) };
  }
  /** Every house of an island. */
  housesOn(island: number): readonly House[] {
    const { flow, city } = this;
    if (this.streets?.city !== city) {
      const all: House[][] = city.islands.map(() => []);
      for (const h of flow.finder.everyHouse()) all[h.island]?.push(h);
      this.streets = { city, all };
    }
    return this.streets.all[island] ?? [];
  }
  /** The same, and where it really is. `from`: what it is called in the town. */
  parks(from: string, name: string, island: number, dice: () => number): Hidden | null {
    const { town, flow, city } = this;
    const houses = this.housesOn(island);
    const vehicle = vehicleOf(name);
    for (let n = 0; n < 200 && houses.length > 0; n++) {
      const h = houses[Math.floor(dice() * houses.length)] as House;
      const zone = ZONES[city.islands[h.island]?.buildingZone[h.index] as number];
      // The ones for the rich stand there, as long as there is such a place.
      if (vehicle.only && n < 120 && !vehicle.only.some((z) => z === zone)) continue;
      if ((town.closest(h.x, h.y)?.far ?? Infinity) < 180) continue;
      const spot = town.stands.kerbsNear(h.x, h.y).find((o) => isParked(o, town.stands.taken));
      const area = spot && flow.finder.areaAt(spot.x, spot.y);
      if (!spot || !area) continue;
      town.stands.take(spot.key, spot.x, spot.y);
      const [colour] = vehicle.colours[Math.floor(dice() * vehicle.colours.length)] ?? [];
      const dir = Math.atan2(spot.dy, spot.dx);
      const paint = [...(colour ?? ([200, 200, 200] as const))] as Rgb;
      const car = town.free(vehicle, paint, dice(), spot.x, spot.y, dir, from);
      Object.assign(car, { driven: false, aboard: [] });
      return { colour: paint, x: spot.x, y: spot.y, area: area.name };
    }
    return null;
  }
  /** The one that somebody hid for number `k` of the list, as long as it can still drive. */
  hidden(k: number): Loose | null {
    return this.town.loose.find((c) => whichOf(c.from) === k && c.damage < 100) ?? null;
  }
  /** The car of the team that belongs to a place, while it is somewhere in the city. */
  ownCar(place: number): Loose | null {
    return this.town.loose.find((c) => placeOf(c.from) === place) ?? null;
  }
  /** The night begins: nobody is after anybody any more. */
  rests() {
    for (const v of this.guests.values()) this.town.police.forgives(v);
  }
  keep(v: Visitor): Kept {
    const { car, rides } = v.hero;
    // A safehouse goes on below the houses beside it, and maybe below the water. They come back before its door.
    const den = this.denOf(v);
    const [dx, dy] = den ? denDoor(den, 2) : [0, 0];
    const { x, y } = den ? { x: dx, y: dy } : (rides ?? v.hero);
    const { health, armour, gear, tally, ups } = v;
    // What they won and still turns is theirs, or a reload would take it away again.
    const money = v.money + this.town.casinos.owed(v);
    const own = { money, health: cm(health), armour: cm(armour), gear, tally: { ...tally }, ups };
    const stats = { ...v.stats, now: { ...v.stats.now, seconds: cm(v.stats.now.seconds) } };
    return { x: cm(x), y: cm(y), ...own, stats, car: car?.id ?? 0, along: rides?.id ?? 0 };
  }

  // --- A save ---

  /** All that is not the same again when this city is made once more. */
  save(): SavedWorld {
    const { time, log, gone, guests, town } = this;
    const here = [...guests].map(([id, v]) => [id, this.keep(v)] as const);
    // A ship is on its round again after a load, and a ferry on its timetable. Who stood on it swims beside it.
    const isBig = (c: Loose) => isShip(c) || c.vehicle.name === CRAFT.name;
    const ships = new Set(town.loose.filter(isBig).map((c) => c.from));
    return {
      time,
      log: log.filter(([name]) => !ships.has(name)).slice(-MOST_GONE),
      kept: Object.fromEntries([...gone, ...here]),
      // What a buyer is busy with is paid already.
      // And those of the game on a ferry are there again by themselves. What sinks is lost already.
      cars: town.loose
        .filter((c) => !town.dealers.has(c) && !isBig(c) && !town.passengers.has(c) && !fellIn(c))
        .map(savedCar),
      trailers: town.trailers.map(({ id, kind, dice, x, y, dir }) => {
        return { id, kind, dice, x: cm(x), y: cm(y), dir: turned(dir) };
      }),
      traffic: this.flow.away(),
      yards: [...this.flow.works.taken],
      cash: town.supplies.bags.map(({ x, y, h, much, shop, whose }) => {
        return { x: cm(x), y: cm(y), h: cm(h), much, shop, ...(whose !== undefined && { whose }) };
      }),
      found: town.supplies.away().map(([part, seconds]) => [part, cm(seconds)]),
      rafts: town.rafts.all.map(({ planks, x, y, dir }) => {
        return { keys: [...planks.keys()], x: cm(x), y: cm(y), dir: turned(dir) };
      }),
    };
  }
  /** Goes on from a save. Before anybody is here. */
  load({ log, kept, cars, trailers, traffic, yards, cash, found, rafts }: SavedWorld) {
    const { town, flow } = this;
    town.supplies.keepAway(found);
    for (const { x, y, h, ...bag } of cash) town.supplies.drop("cash", { x, y, h }, bag);
    for (const [name, x, y] of log) {
      town.stands.gone(name, x, y);
      town.holdups.wasShut(name, x, y);
    }
    for (const { keys, ...at } of rafts) {
      const part = keys.map((key) => town.ground.planks.of(key)).filter((p) => p !== undefined);
      if (part.length > 0) town.rafts.launch(part, at);
    }
    // Now they count as taken at this moment. When it really was says when a new one comes.
    for (const [name, when] of yards) flow.works.taken.set(name, when);
    flow.keepAway(traffic);
    for (const [id, k] of Object.entries(kept)) {
      this.gone.set(id, k);
      this.back.add(id);
    }
    for (const { id, name, trailer, fuse, ...state } of cars) {
      const vehicle = FLEET.find((v) => v.name === name);
      if (!vehicle || town.loose.some((c) => c.id === id)) continue;
      const car = town.again(id, vehicle, { ...state, fuse: fuse ?? Infinity });
      if (trailer && isTrailer(trailer.kind)) hang(car, trailer.kind, trailer.dir);
    }
    for (const { kind, ...t } of trailers) if (isTrailer(kind)) town.leaveAgain({ ...t, kind });
  }

  /** Lets everything move on by one tick. `inputs`: what every player's device said last. */
  step(inputs: readonly { id: string; controls: Controls | null }[]) {
    const { flow, town, settings } = this;
    this.ticks++;
    this.time += TICK;
    for (const id of town.changed.splice(0)) {
      for (const { told } of this.guests.values()) told.delete(-id);
    }
    for (const { id, controls } of inputs) {
      const v = this.guests.get(id);
      if (!v) continue;
      v.silent = controls ? 0 : v.silent + TICK;
      // On the way to the hospital the next life did not begin yet.
      if (controls && !v.gone) {
        const { now } = v.stats;
        now.seconds += TICK;
        now.heat = Math.max(now.heat, v.law.heat);
      }
      if (controls) this.take(v, controls);
      // Their connection is gone for a moment. They stand still, and so does what they drive.
      else if (v.hero.car) Object.assign(v.hero.car, { vx: 0, vy: 0, spin: 0 });
    }
    const hour = hourAt(settings, this.time, this.mood.later);
    const weather = weatherIn(settings, this.time, this.mood.sky, this.mood.later);
    const day = hour < 5 ? 0.35 : hour < 7 ? 0.7 : hour < 21 ? 1 : 0.65;
    flow.cars = numberOf(settings, "traffic") * day;
    flow.walkers = numberOf(settings, "walkers");
    flow.hour = hour;
    flow.people.wet = weather.rain;
    town.police.strength = this.police;
    feels(town, weather);
    const all = [...this.guests.values()];
    flow.advance(
      this.time,
      all.map((v) => {
        const [{ x, y }, [w, h]] = [v.focus(), v.see];
        return { x0: x - w, y0: y - h, x1: x + w, y1: y + h };
      }),
    );
    this.jets = [];
    for (const v of all) {
      const { hero, near, away, pose, rig } = v;
      const { x, y } = v.focus();
      near.look(x, y);
      // Their page was loaded again, and does not know that they sat down.
      v.idle = pose?.state === "plays" || pose?.state === "bets" ? 0 : v.idle + TICK;
      if (v.idle > LEFT_TABLE) town.casinos.stand(v);
      // Whoever walks through a crowd pushes people aside.
      if (!carOf(hero) && !away && !rig && pose && hero.down <= 0 && Math.abs(hero.h) < 1) {
        flow.people.bump(hero.x, hero.y, 0.35, hero.v > 5.5);
      }
    }
    const steps = Math.round(TICK / STEP);
    for (let k = 0; k < steps; k++) {
      town.ships.clock = this.time - (steps - 1 - k) * STEP;
      for (const v of all) this.sailsAlong(v, town.ships.clock);
      town.begin();
      for (const { hero, pose } of all) {
        if (pose?.sprays && hero.car?.vehicle.name === "fire-engine") {
          const jet = town.spray(hero.car);
          if (k === 0) this.jets.push(jet);
        }
      }
      town.step();
    }
    town.effects.length = 0;
    // The drawer is not here, so nobody else empties this.
    town.stands.changed.length = 0;
  }

  // --- What a player says ---

  /**
   * Whoever is on a ferry goes along with it until their page says something again. That was about a moment that is gone already, and
   * at 90 km/h they would stand metres behind their own spot on the deck.
   */
  private sailsAlong(v: Visitor, now: number) {
    const { hero, pose, wheels: own, at: t } = v;
    if (t === null || !pose) return;
    const { ferries } = this.flow;
    const { x, y, dir } = ferries.sailed({ ...pose, t }, now);
    Object.assign(hero, { x, y, dx: Math.cos(dir), dy: Math.sin(dir) });
    if (!own || !hero.car) return;
    const w = ferries.sailed({ ...own, t }, now);
    Object.assign(hero.car, { x: w.x, y: w.y, dir: w.dir, vx: w.vx, vy: w.vy });
  }
  private take(v: Visitor, c: Controls) {
    v.see = [Math.min(260, Math.max(20, c.see[0])), Math.min(260, Math.max(20, c.see[1]))];
    c.r.forEach((r, i) => {
      const number = c.n + i;
      if (number <= v.done) return;
      v.done = number;
      [this.town.by, this.town.where] = [v.id, v.shop];
      this.town.depth = isHall(v.shop) ? v.hero.h : 0;
      this.hear(v, r);
      [this.town.by, this.town.where, this.town.depth] = [null, 0, 0];
    });
    const { p, w, g } = c;
    if (g) v.gear = g;
    if (!p) return;
    v.asks = false;
    // A bottle makes no sound until it breaks.
    const { gun } = armOf(p.arm);
    const loud = gun !== undefined && !isThrown(gun);
    // Nor does anybody on the street hear what goes on in a shop, as long as that is shut.
    const heard = p.shop === 0 || this.town.stands.isOpenAt(p.shop, p.x, p.y, 3);
    if (loud && v.pose && v.pose.blows !== p.blows) {
      // Unless they shoot out of the window (feedback 344): then it bangs there.
      const out = p.shop === 0 ? null : this.comesOut(p, armOf(p.arm).reach);
      if (out) this.town.bang(out.x, out.y, v);
      else if (heard) this.town.bang(p.x, p.y, v);
      // And everybody in that shop knows who it was.
      if (p.shop !== 0) this.town.callers.loud(v, p.shop, p.x, p.y);
    }
    // Some guns shoot more often than their page tells how they are.
    if (gun?.shot === "bullets" && v.pose?.arm === p.arm) {
      v.stats.now.bullets += (p.blows - v.pose.blows) & 255;
    }
    v.pose = p;
    [v.wheels, v.at] = [w, c.at ?? null];
    v.away = p.shop !== 0 || p.state === "ride" || p.state === "station";
    v.binned = p.state === "bin";
    if (p.health <= 0 && v.health > 0) v.tally.downs++;
    // They woke up in the hospital. Who was helped up by a friend is not that well (row 84).
    if (p.health >= FULL && v.health <= 0) this.town.police.forgives(v);
    [v.health, v.armour] = [p.health, p.armour];
    const { hero } = v;
    const [dx, dy] = [Math.cos(p.dir), Math.sin(p.dir)];
    const lies = LYING.has(p.state);
    Object.assign(hero, { x: p.x, y: p.y, h: p.h, z: p.z, dx, dy, v: p.v });
    Object.assign(hero, { down: lies ? 1 : 0, swims: p.state === "swim" });
    if (hero.rides) {
      // Their page is a bit behind on where the car is that somebody else drives.
      const { x, y, h } = hero.rides;
      Object.assign(hero, { x, y, h });
    }
    if (p.burns) this.town.mess.ignite(hero, 0.3);
    if (w && hero.car && this.find(v, w.ref) === hero.car) {
      const { damage } = hero.car;
      wheels(hero.car, w);
      // What others did to it is known here before their own page says so.
      const { now } = this.town;
      if (hero.car.damage - damage > CRASH && now - v.crashed > AGAIN_CRASH) {
        v.crashed = now;
        v.tally.crashes++;
      }
    }
    this.lifts(v, c.k);
  }

  /** What they do with a crane or a forklift now. Null: nothing any more. */
  private lifts(v: Visitor, rig: Rig | null) {
    const { town, flow } = this;
    const { mine } = flow.works;
    const before = v.rig?.crane;
    if (before && before !== rig?.crane) {
      const own = mine.get(before);
      if (own) mine.set(before, { hook: own.hook, left: flow.time });
      v.rig = null;
    }
    const key = rig?.crane;
    if (key && before !== key) {
      // Somebody else was first, or there is no crane here with that name. Then nothing hangs on it either.
      const { x, y } = v.hero;
      const { machines } = flow.works.near(x - 25, y - 25, x + 25, y + 25);
      const free = mine.get(key)?.left !== null;
      if (!free || !machines.some((m) => m.key === key)) rig = null;
    }
    v.rig = rig;
    if (rig?.crane) {
      const { turn, out, high } = rig;
      mine.set(rig.crane, { hook: { turn, out, high, load: null }, left: null });
    }
    const wish = rig?.load ?? null;
    const found = wish && this.find(v, wish.ref);
    const free = found && (found === v.load || (!town.isHeld(found) && !town.driverOf(found)));
    // What they let go of falls from there, and goes on the way it went.
    v.load = free ? found : null;
    if (!v.load || !wish) return;
    const { x, y, h, dir, vx, vy } = wish;
    Object.assign(v.load, { x, y, h, dir, vx, vy, vh: 0, spin: 0, idle: 0, trailer: null, by: v });
  }
  /** One in the traffic, by the number that pages know it by. */
  body(name: string): Body | undefined {
    return this.flow.bodies.find((o) => this.handleOf(o) === Number(name));
  }
  /** The loose car with this name. What is still parked or in the traffic comes loose. */
  find(v: Visitor, ref: string): Loose | null {
    const { town, flow } = this;
    const close = (o: { x: number; y: number }) =>
      Math.hypot(o.x - v.hero.x, o.y - v.hero.y) < REACH;
    const [kind, name] = [ref.slice(0, ref.indexOf(":")), ref.slice(ref.indexOf(":") + 1)];
    if (kind === "c") return town.loose.find((c) => c.id === Number(name)) ?? null;
    const known = town.known.get(ref);
    if (known) return known;
    if (kind === "b") {
      const b = this.body(name);
      return b && close(b) && b.kind !== "tram" ? town.outOfTraffic(b) : null;
    }
    const { x, y } = v.hero;
    if (kind === "field") {
      const r = town.tractors(x, y).find((o) => o.id === name);
      if (r) return town.offField(r);
      const boat = town.floaters(x, y).find((o) => o.id === name);
      return boat ? town.offRound(boat) : null;
    }
    if (kind === "ferry") {
      const n = Number(name);
      return town.ships.ferryUnder(v.hero)?.n === n ? town.offLine(n) : null;
    }
    if (kind === "yard") {
      const h = town.haulers(x, y).find((o) => o.id === name);
      return h ? town.outOfYard(h) : null;
    }
    const k = v.near.kerbs.find((o) => o.key === ref && (o.what === "car" || o.box));
    if (!k || !close(k)) return null;
    return k.box ? town.unstack(k) : town.unpark(k);
  }
  walker(v: Visitor, id: number): Walker | null {
    const w = this.flow.people.walkers.find((o) => this.handleOf(o) === id);
    return w && Math.hypot(w.x - v.hero.x, w.y - v.hero.y) < REACH ? w : null;
  }

  /** The shop with this number, when it has a door on the street and is close enough to look into. */
  shopBy({ x, y }: { x: number; y: number }, shop: number): Unit | null {
    const near = this.town.stands.unitsNear(x, y, PANES);
    return near.find((u) => !u.mall?.den && shopId(hashText(u.key)) === shop) ?? null;
  }
  /** Where on the street a shot of somebody in a shop comes out. Null: it stays in there. */
  private comesOut({ shop, x, y, h, dir }: Pose, reach: number): Muzzle | null {
    const { stands } = this.town;
    const unit = isHall(shop) ? null : stands.unitOf(shop, x, y);
    const from = { x, y, h, dir };
    const far = unit && leaves(stands, unit, from, reach);
    return far === null ? null : further(from, far + 0.5);
  }
  /** Whether a spot lies outside of the shop they are in. */
  isOut({ shop, hero }: Visitor, x: number, y: number): boolean {
    if (shop === 0 || isHall(shop)) return false;
    const unit = this.town.stands.unitOf(shop, hero.x, hero.y);
    if (!unit || !isAtStreet(unit)) return false;
    const { a, b } = inUnit(unit, x, y);
    return a < 0 || a > unit.wide || b < 0 || b > unit.deep;
  }
  /** Whether what one of them shoots can get to the other: in the same place, or through a window between that and the street. */
  isInReach(v: Visitor, o: Visitor): boolean {
    const far = Math.hypot(o.hero.x - v.hero.x, o.hero.y - v.hero.y);
    if (far > this.reachOf(v)) return false;
    if (v.shop === o.shop) return true;
    // Who exactly sees whom only the pages know. But one of the two has to be on the street.
    const place = v.shop || o.shop;
    return (v.shop === 0 || o.shop === 0) && this.shopBy(v.hero, place) !== null;
  }
  private hear(v: Visitor, r: Report) {
    const { town } = this;
    const { hero } = v;
    // Whoever sits in the back of a patrol car gets in and out of nothing.
    if (v.law.cuffs && (r[0] === "in" || r[0] === "along" || r[0] === "off")) return;
    switch (r[0]) {
      case "yield":
        v.givesIn = v.law.cuffs;
        return;
      // What goes on in a station only their page knows. On the street the town sees it all by itself.
      case "wanted":
        if (v.shop !== 0) town.suspects(v, r[1]);
        return;
      case "caught":
        if (v.shop === 0) return;
        town.caught(v);
        v.tally.arrests++;
        return;
      case "end": {
        const how = ENDS[r[1]] ?? "other";
        v.stats = endOf(v.stats, how);
        const [bill] = v.stats.past;
        if (bill) town.events.push({ k: "bill", to: v.id, bill });
        return;
      }
      case "stats":
        town.events.push({ k: "stats", to: v.id, stats: structuredClone(v.stats) });
        return;
      case "paint": {
        const car = this.find(v, r[1]);
        if (car) town.respray(car, r[2]);
        return;
      }
      case "sit": {
        const [, shop, place, stool] = r;
        const unit = town.stands.unitOf(shop, hero.x, hero.y);
        if (unit && town.casinos.sit(v, unit, place, stool)) v.idle = 0;
        return;
      }
      case "rise":
        town.casinos.stand(v);
        return;
      case "bet":
        town.casinos.ask(v, r[1], r[2]);
        return;
      case "dice":
        town.casinos.throws(v, r[1], r[2]);
        return;
      case "cough":
        town.cough(v);
        return;
      case "job": {
        const what = DOES[r[1]];
        if (what) town.jobDoes(v, what, r[2]);
        return;
      }
      case "race": {
        const what = RACE_ASKS[r[1]];
        if (what) town.asksRace(v, what);
        return;
      }
      case "moor": {
        const boat = this.find(v, r[1]);
        const [, , rope, x, y] = r;
        // Where it lay on their page. Somebody else can sail it by now.
        const mine = boat && (town.driverOf(boat) ?? v) === v;
        if (!boat || !mine || !isBoat(boat) || isShip(boat)) return;
        if (Math.hypot(boat.x - x, boat.y - y) > BELIEVED) return;
        if (rope >= 0) Object.assign(boat, { x, y, vx: 0, vy: 0, spin: 0 });
        town.moors(v, boat, rope < 0 ? null : { x, y, rope: Math.min(rope, ROPE) });
        return;
      }
      case "gate": {
        const unit = town.stands.unitOf(r[1], hero.x, hero.y);
        if (unit) town.liftGate(v, unit);
        return;
      }
      case "stock": {
        const k = v.near.kerbs.find((o) => o.key === r[1]);
        const car = this.find(v, r[2]);
        if (k && car && !hero.car) town.loadsUp(v, k, car);
        return;
      }
      case "door":
      case "search": {
        const floor = v.shop === r[1] ? town.stands.unitOf(r[1], hero.x, hero.y) : null;
        if (!floor) return;
        if (r[0] === "door") town.opensRoom(v, floor, r[2], r[3]);
        else town.searchesRoom(v, floor, r[2]);
        return;
      }
      case "holdup": {
        const [, shop, stall] = r;
        const floor = v.shop === shop ? town.stands.unitOf(shop, hero.x, hero.y) : null;
        if (!floor || !town.holdups.begins(v, floor, stall)) return;
        town.events.push({ k: "holdup", by: v.id, shop, stall });
        return;
      }
      case "till": {
        const got = town.holdups.ends(v, r[1] / 100);
        if (!got) return;
        const { key } = got.shop;
        this.robbed.push({ by: v, key, most: got.much >= tillOf(this.city, got.shop) / 2 });
        const { name } = got.shop.title;
        town.events.push({ k: "till", by: v.id, name, much: got.much });
        return;
      }
      case "jump": {
        const seconds = r[1] / 10;
        const now = this.ticks * TICK;
        // Nobody flies while they stand on the ground: two jumps can never overlap.
        if (!hero.car || town.driverOf(hero.car) !== v || now - v.leapt < seconds * 0.8) return;
        v.leapt = now;
        v.tally.jump = Math.max(v.tally.jump, Math.round(r[1]));
        town.jumped(v, seconds);
        return;
      }
      case "in": {
        const car = this.find(v, r[1]);
        // Somebody else was first, or it exploded: `near.car` tells them they are not in it.
        if (!car || car.damage >= 100 || town.isHeld(car)) return;
        const driver = town.driverOf(car) as Visitor | null;
        if (driver) {
          // Whoever sits beside a driver whose connection is gone can take over.
          if (hero.rides !== car || driver.silent < SILENT) return;
          driver.hero.car = null;
        } else if (hero.rides !== car && !town.hasSeat(car)) return;
        town.board(v, car);
        Object.assign(hero, { car, rides: null });
        return;
      }
      case "along": {
        const car = r[1].startsWith("c:") ? this.find(v, r[1]) : null;
        // It is full, or gone: `near.along` tells them.
        if (!car || car.damage >= 100 || town.isHeld(car) || hero.car) return;
        if (town.hasSeat(car)) town.rideAlong(v, car);
        return;
      }
      case "off":
        hero.rides = null;
        return;
      case "out": {
        const { car } = hero;
        if (!car) return;
        const [, x, y, dir, vx, vy, spin, h, damage, wild] = r;
        Object.assign(car, { x, y, dir, vx, vy, spin, h, wild, idle: 0 });
        car.damage = Math.max(car.damage, damage);
        hero.car = null;
        return;
      }
      case "hit": {
        const target = this.find(v, r[1]);
        const { car } = hero;
        if (!car || !target || target === car) return;
        // For a moment their car is where it was when they hit it.
        const { x, y, dir, vx, vy, spin, damage } = car;
        const [, , ax, ay, adir, avx, avy, aspin, when, ...other] = r;
        Object.assign(car, { x: ax, y: ay, dir: adir, vx: avx, vy: avy, spin: aspin });
        // And so is the other one: where they saw it. Nobody else drives it, so whoever hits it decides. What
        // cannot be true, such as a car from another street, counts as it is here.
        const [ox, oy, odir, ovx, ovy, ospin] = other;
        const free = !town.driverOf(target) && !town.isHeld(target);
        const seen = free && Math.hypot(ox - target.x, oy - target.y) < BELIEVED;
        if (seen) Object.assign(target, { x: ox, y: oy, dir: odir, vx: ovx, vy: ovy, spin: ospin });
        town.meet(car, target, () => {});
        Object.assign(car, { x, y, dir, vx, vy, spin, damage });
        if (seen) town.catchUp(target, this.time - when);
        return;
      }
      case "ram": {
        const target = this.find(v, r[1]);
        const { car } = hero;
        const driver = target && (town.driverOf(target) as Visitor | null);
        if (!car || !target || !driver || driver === v) return;
        if (Math.hypot(car.x - target.x, car.y - target.y) > BELIEVED + car.long) return;
        const [, , dvx, dvy, dspin, hard] = r;
        const before = target.damage;
        const much = isBoat(car) && isBoat(target) ? harmAfloat : harm;
        target.damage = Math.min(100, before + much(hard, target.mass, car.mass));
        target.by = v;
        if (target.damage - before > 4) {
          const hit = { what: "dent", much: (target.damage - before) * 3 };
          town.harms(v, hit, target.x, target.y);
        }
        // Only their own page moves what somebody drives, so that has to hear what it did to them.
        town.events.push({ k: "ram", to: driver.id, car: car.id, dvx, dvy, dspin, hard });
        return;
      }
      case "pull":
        this.find(v, r[1]);
        return;
      case "boards": {
        const [, key] = r;
        // Only when nobody was first: by then it can be at sea.
        const k = v.near.kerbs.find((o) => o.key === key && o.what === "car");
        if (k && !town.stands.taken.has(key) && Math.hypot(k.x - hero.x, k.y - hero.y) < REACH) {
          town.boards(k);
        }
        return;
      }
      case "unbox": {
        const box = this.find(v, r[1]);
        const boat = hero.car ?? hero.rides;
        const near = box && boat && Math.hypot(box.x - boat.x, box.y - boat.y) < boat.long + 20;
        if (near) town.unboxes(v, box);
        return;
      }
      case "shove": {
        const target = this.find(v, r[1]);
        if (target && !town.driverOf(target)) town.shove(target, r[2], r[3], v);
        return;
      }
      case "batter": {
        const tram = this.body(r[1].slice(2));
        if (tram?.kind !== "tram" || Math.hypot(tram.x - hero.x, tram.y - hero.y) > REACH) return;
        town.batter(tram, r[2], v, hero.x, hero.y);
        return;
      }
      case "run":
      case "push": {
        const w = this.walker(v, r[1]);
        if (!w) return;
        if (r[0] === "run") town.runDown(w, r[2], r[3], v, r[4]);
        else town.knockDown(w, r[2], r[3], r[4]);
        return;
      }
      case "smash": {
        // Only what really stands there, or a broken page could fill the list of what is gone.
        const k = v.near.kerbs.find((o) => o.key === r[1] && o.what !== "car");
        if (k) town.smash(k, r[2], r[3], v);
        return;
      }
      case "cart": {
        const c = v.near.carts.find((o) => o.key === r[1]);
        if (c) town.trample(c, r[2], r[3], v);
        return;
      }
      case "panel": {
        if (r[1].startsWith("pier:")) {
          // Only out of a boat, and right where that is.
          const plank = town.ground.planks.of(r[1]);
          const { car } = hero;
          if (!plank || !car) return;
          // It can have floated away from its pier.
          const [x, y] = town.rafts.of(r[1])?.toMap(plank.x, plank.y) ?? [plank.x, plank.y];
          const far = Math.hypot(x - car.x, y - car.y);
          if (far < car.long + 25) town.splinter(plank, r[2], r[3], v);
          return;
        }
        const p = v.near.panels.find((o) => o.key === r[1]);
        if (p) town.tearDown(p.key, p.x, p.y, r[2], r[3], p.kind.name, v);
        return;
      }
      case "glass": {
        // Which panes and pieces there are only the pages know. Close to them it has to be, and each breaks once.
        const [, key, x, y, vx, vy] = r;
        if (town.stands.taken.has(key) || Math.hypot(x - hero.x, y - hero.y) > PANES) return;
        const made = MADE_OF[key.slice(0, 5)] ?? "wall";
        town.tearDown(key, x, y, vx, vy, made, v);
        if (/^(?:front|bite):/.test(key)) town.police.crime(v, "wreck", x, y);
        if (v.shop === 0) town.flow.people.alarm(x, y, made === "glass" ? 9 : 16, 0, "blow");
        return;
      }
      case "drop":
        if (hero.car) town.uncouple(hero.car);
        return;
      case "hook": {
        const t = town.trailers.find((o) => o.id === r[1]);
        const { car } = hero;
        if (!t || !car || car.trailer) return;
        town.trailers.splice(town.trailers.indexOf(t), 1);
        hang(car, t.kind, t.dir);
        return;
      }
      case "sell": {
        const { car } = hero;
        const pad = car && town.dealers.at(car);
        if (!car || !pad) return;
        const load = town.unloads(car, pad);
        if (load !== null) {
          v.earned(load);
          return;
        }
        const { name } = car.vehicle;
        const wish = pad.what !== "press" && town.dealers.wish(car) !== null;
        const price = town.sell(car, pad);
        if (price === null) return;
        hero.car = null;
        v.earned(price);
        if (wish) town.events.push({ k: "wish", by: v.id, name, much: price });
        return;
      }
      case "spend":
        if (this.denOf(v)) this.bought.push(r[1]);
        return;
      case "better": {
        const id = UPS[r[1]];
        if (id && this.denOf(v)) this.wishes.push({ by: v.id, id, step: r[2] });
        return;
      }
      case "garage": {
        const what = DEALS[r[2]];
        if (what && this.denOf(v)) {
          this.deals.push({ by: v.id, place: r[1], deal: { what, stock: r[3] } });
        }
        return;
      }
      case "pay":
      case "lose": {
        const much = Math.min(v.money, r[1]);
        v.money -= much;
        if (r[0] === "lose") v.tally.lost += Math.round(much);
        return;
      }
      case "bag": {
        const [, x, y, lost] = r;
        // From where they are, and no further than they can throw it out of a car.
        const near = Math.hypot(x - hero.x, y - hero.y) < this.armOf(v);
        this.empty(v, near ? { x, y } : hero, lost);
        return;
      }
      case "grab":
        town.supplies.grab(v, r[1]);
        return;
      case "rob": {
        const o = this.guests.get(r[1]);
        // Only of who cannot do a thing about it, and it is not theirs yet: it falls between the two of them.
        if (!o || o === v || o.pose?.state !== "down" || o.shop !== v.shop) return;
        if (Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) > BESIDE * 2) return;
        this.empty(o, { x: (o.hero.x + hero.x) / 2, y: (o.hero.y + hero.y) / 2 }, true);
        return;
      }
      case "bank": {
        // Where its tellers are only the pages know. Inside of something, and close to a bank, it has to be.
        const near = this.city.islands.some(({ places }) =>
          places.some((p) => p.kind === "bank" && Math.hypot(p.x - hero.x, p.y - hero.y) < BANKS),
        );
        if ((v.shop !== 0 && near) || this.denOf(v)) this.tellers.push(v.id);
        return;
      }
      case "mend": {
        const car = this.find(v, r[1]);
        if (car) town.mend(car);
        return;
      }
      case "look":
        town.unknown(v);
        this.dressed?.(v.id, { top: r[1], hair: r[2], legs: r[3] });
        return;
      case "help": {
        const o = this.guests.get(r[1]);
        // Two can help at once. For the second one there is nothing left to do.
        if (!o || o === v || o.pose?.state !== "down") return;
        if (Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) > BESIDE * 2) return;
        o.helped = (o.helped + 1) & 255;
        return;
      }
      case "punch": {
        const w = this.walker(v, r[1]);
        if (!w || Math.hypot(w.x - hero.x, w.y - hero.y) > this.reachOf(v)) return;
        town.punch(w, r[2], r[3], r[4], v, r[5]);
        return;
      }
      case "dent": {
        const car = this.find(v, r[1]);
        if (car) town.dent(car, r[2], r[3], r[4], v);
        return;
      }
      case "seat": {
        const car = this.find(v, r[1]);
        // Only with something that shoots bullets in their hands.
        if (!car || armOf(v.pose?.arm ?? 0).gun?.shot !== "bullets") return;
        const [, , all] = r;
        const lines = Array.from({ length: all.length / 3 }, (_, k): Line => {
          const [a = 0, b = 0, way = 0] = all.slice(k * 3, k * 3 + 3);
          return { a, b, way };
        });
        town.shootsInto(car, lines, v);
        return;
      }
      case "air": {
        const { flying } = town;
        if (!flying || Math.hypot(flying.x - hero.x, flying.y - hero.y) > this.reachOf(v)) return;
        town.hitAir(r[1], v);
        return;
      }
      case "strike": {
        const [, to, much, vx, vy] = r;
        const o = this.guests.get(to);
        if (!o || o === v || !town.friendlyFire || !this.isInReach(v, o)) return;
        town.events.push({ k: "blow", to, by: v.id, much, vx, vy, how: "friend" });
        town.flash("shout", o.hero.x, o.hero.y);
        return;
      }
      case "launch": {
        const [, arm, x, y, h, dir, far] = r;
        const own = armOf(arm);
        // Only what they have, from where they are, and no further than it goes.
        if (own.mounted ? !isTank(hero.car) : (v.gear[arm] ?? NONE) < 0) return;
        // Out of a shop it begins at the window.
        const out = this.isOut(v, x, y);
        const begun = Math.hypot(x - hero.x, y - hero.y);
        if (begun > (out ? own.reach : this.armOf(v))) return;
        const from = { x, y, h, dir };
        const car = carOf(hero);
        const goes = Math.min(far, own.reach - (out ? begun : 0) + (car ? car.long / 2 : 0));
        town.launch(v, arm, from, goes, out);
        const what = { arm, far: goes, shop: out ? 0 : v.shop, car: car?.id ?? 0 };
        town.events.push({ k: "shell", by: v.id, ...what, ...from });
        return;
      }
      case "inside": {
        const [, shop, n, much, vx, vy, hurts, burns, who] = r;
        // Who is there only the pages know, but it has to be the shop they are in.
        if (!ARMS_INSIDE || shop === 0) return;
        // Or one close by: whoever is outside, or in there in a car, reaches them too, through a window or a door.
        if (shop !== v.shop && (v.shop !== 0 || !this.shopBy(hero, shop))) return;
        const { down, again } = town.tally(shop, n, much, v, { who, hurts });
        const shove = { vx, vy, hurts: hurts || again, burns };
        town.events.push({ k: "inside", by: v.id, shop, n, down, ...shove });
        return;
      }
      case "leaves": {
        const [, shop, door, who, trip, how] = r;
        // Only of a shop that they are in or look into.
        const unit = this.shopBy(hero, shop);
        const haste = HASTES[how];
        if (unit && haste) town.callers.leaves(v, unit, { door, who, trip, haste });
        return;
      }
      case "torch": {
        const w = this.walker(v, r[1]);
        if (!w || Math.hypot(w.x - hero.x, w.y - hero.y) > this.reachOf(v)) return;
        town.torch(w, r[2], r[3], v);
        return;
      }
      case "light": {
        const k = v.near.kerbs.find((o) => o.key === r[1] && o.what === "tree");
        if (k) town.light(k);
        return;
      }
      case "kindle": {
        const [, x, y] = r;
        if (armOf(v.pose?.arm ?? 0).gun?.shot !== "flame") return;
        if (Math.hypot(x - hero.x, y - hero.y) > this.reachOf(v)) return;
        town.kindles(x, y, hero.h, this.isOut(v, x, y) ? 0 : v.shop, v);
        return;
      }
      case "scald": {
        const [, to, much] = r;
        const o = this.guests.get(to);
        if (!o || o === v || !town.friendlyFire || !this.isInReach(v, o)) return;
        town.events.push({ k: "burn", to, by: v.id, much });
      }
    }
  }
  /** All they have on them lies there now, in a bag. */
  empty(v: Visitor, { x, y }: { x: number; y: number }, lost: boolean) {
    this.town.leaveBag(v, v.money, x, y);
    if (lost) v.tally.lost += Math.round(v.money);
    v.money = 0;
  }
  /** Metres from where somebody is here to where they were when they hit. In a fast car that is a lot more. */
  armOf({ hero }: Visitor): number {
    const car = carOf(hero);
    return LUNGE + (car ? car.long / 2 + speedOf(car) * LATE : 0);
  }
  /** Metres from somebody to what they can hit. They can have changed hands since, so the furthest counts. */
  reachOf(v: Visitor): number {
    const own = ARMS.filter((_, n) => (v.gear[n] ?? NONE) >= 0);
    return this.armOf(v) + Math.max(0, ...own.map((a) => a.reach));
  }
  /** Hears who changed their clothes. */
  dressed: ((id: string, looks: Omit<PlayerLook, "name">) => void) | null = null;

  // --- What a player hears ---

  /** Who plays, in the order everybody counts them. */
  seats: readonly string[] = [];

  /** Where somebody is, for all the others. */
  seen(id: string): Seen | null {
    const v = this.guests.get(id);
    if (!v?.pose) return null;
    const { rides } = v.hero;
    // Which way they look stays: they can shoot out of the window.
    const at = rides && { x: rides.x, y: rides.y, h: rides.h };
    const has = { cash: v.money > 0, flashy: v.flashy };
    // On a ferry: where that is by now.
    const pose =
      v.at === null ? v.pose : this.flow.ferries.sailed({ ...v.pose, t: v.at }, this.time);
    return { ...pose, ...at, car: carOf(v.hero)?.id ?? 0, ...has };
  }

  /** The message for one player, packed. Null: they do not play. */
  message(id: string): string | null {
    const near = this.near(id);
    const v = this.guests.get(id);
    if (!near || !v) return null;
    const packed = packNear(near);
    const now = this.ticks * TICK;
    for (const { list, index, key } of v.shown) {
      // What did not fit was not told.
      if (index >= packed[list]) continue;
      v.told.set(key, { times: (v.told.get(key)?.times ?? 0) + 1, at: now });
    }
    return packed.text;
  }
  /** What is close to one player: the closest first, because not everything may fit. */
  private near(id: string): Near | null {
    const v = this.guests.get(id);
    if (!v) return null;
    const { flow, town } = this;
    const { hero, load } = v;
    const { car, rides } = hero;
    // Around the hook of who works a crane.
    const { x, y } = v.focus();
    const [w, h] = v.see;
    const inside = (o: { x: number; y: number }, more: number) =>
      Math.abs(o.x - x) < w + more && Math.abs(o.y - y) < h + more;
    const closest = <T extends { x: number; y: number }>(
      all: readonly T[],
      more: number,
      most: number,
    ) =>
      all
        .filter((o) => inside(o, more))
        .map((o) => ({ o, far: (o.x - x) ** 2 + (o.y - y) ** 2 }))
        .sort((a, b) => a.far - b.far)
        .slice(0, most)
        .map(({ o }) => o);
    const now = this.ticks * TICK;
    const heard = new Set<number>();
    const left = { ...LOOKS };
    v.shown.length = 0;
    /**
     * Whether the looks of something come along this time. Only so many at once, so there is room for where
     * everybody is. `message` writes down which of them really went out.
     */
    const looks = (list: keyof typeof LOOKS, index: number, key: number): boolean => {
      heard.add(key);
      const old = v.told.get(key);
      if (left[list] <= 0 || (old && old.times >= TELL && now - old.at < AGAIN)) return false;
      left[list]--;
      v.shown.push({ list, index, key });
      return true;
    };
    // Trams and buses before everything else, however far: there are only a few, and a page that does not hear of one
    // cannot show it.
    const [lines, traffic]: [Body[], Body[]] = [[], []];
    for (const b of flow.bodies) (b.service ? lines : traffic).push(b);
    const first = closest(lines, MORE_CARS, MOST_BODIES);
    const others = closest(traffic, MORE_CARS, MOST_BODIES - first.length);
    const bodies = [...first, ...others].map((b, i): NearBody => {
      const at = this.handleOf(b);
      const dir = Math.atan2(b.dy, b.dx);
      const line = b.service
        ? { service: b.service.id, number: b.number, leg: b.leg, at: b.s }
        : null;
      const look =
        b.vehicle && looks("bodies", i, at)
          ? { vehicle: fleetAt(b.vehicle.name), colour: b.colour, dice: b.dice, trailer: b.trailer }
          : null;
      const { v: speed, braking } = b;
      const tail = b.trailer ? this.tailOf(b) : dir;
      const [px, py] = b.trailer ? this.frontOf(b) : [b.x, b.y];
      const siren = b.stop !== null;
      return { id: at, x: px, y: py, h: b.h, dir, tail, v: speed, braking, siren, line, look };
    });
    const folk = flow.people.walkers.filter((p) => town.isSeen(v, p));
    const walkers = closest(folk, MORE_FOLK, MOST_FOLK).map((p, i): NearWalker => {
      const at = this.handleOf(p);
      const state = p.state === "work" && flow.rescue.kneels(p) ? "kneel" : p.state;
      const look = looks("walkers", i, at) ? { look: p.look, hangs: p.hangs } : null;
      const { low, z, v: speed } = p;
      // For who fights it is another one with every blow, so every page sees them swing.
      const hurt = p.state === "fight" ? p.swings % 2 === 1 : p.hurt;
      const [dir, burns] = [Math.atan2(p.dy, p.dx), town.mess.burns(p)];
      return { id: at, x: p.x, y: p.y, z, low, dir, v: speed, state, hurt, burns, look };
    });
    // A ship is so long that its middle can be far outside the picture. And who hears of none does not know where they stand.
    const ships = town.loose.filter((c) => isShip(c) && Math.hypot(c.x - x, c.y - y) < SHIPS);
    const own = [...new Set([car, rides, load, ...ships].filter((c) => c !== null))];
    const cars = [
      ...own,
      ...closest(town.loose, MORE_CARS + 12, MOST_CARS).filter((c) => !own.includes(c)),
    ].map((c, i) => this.carFor(v, c, looks("cars", i, -c.id)));
    const rafts = this.raftsFor(v, x, y, looks);
    // Every patch counts on by itself on their page, so only what is new about it has to go there.
    const oil: NearOil[] = [];
    for (const p of town.spills.oil.all) {
      if (Math.hypot(p.x - x, p.y - y) > ADRIFT) continue;
      if (looks("oil", oil.length, OILED - p.stamp)) oil.push(p);
    }
    if (v.told.size > 600) {
      for (const key of v.told.keys()) if (!heard.has(key)) v.told.delete(key);
    }
    const trees = town.fires.filter((f) => f.tree && inside(f, 20));
    /** On the street they hear of the street, and in a shop of that shop. */
    const here = (o: { shop: number }) => o.shop === v.shop;
    /** Of a fire in a building that is closed they only see smoke from the street, and of another floor nothing. */
    const sees = new Map<number, "fire" | "smoke" | "nothing">();
    const seenAs = (p: Pool) => {
      let how = sees.get(p.shop);
      if (!how) {
        const same = town.together(p.shop, v.shop, p.x, p.y);
        how = same ? "fire" : v.shop === 0 && !isHall(p.shop) ? "smoke" : "nothing";
        sees.set(p.shop, how);
      }
      return how;
    };
    const flames = closest(town.flames, 9, Number.POSITIVE_INFINITY);
    const burns = flames.filter((p) => seenAs(p) === "fire").slice(0, MOST_FLAMES);
    const roofs = v.shop === 0 ? closest(town.spread.smoke, 9, MOST_SMOKE) : [];
    const smokes = [...flames.filter((p) => seenAs(p) === "smoke"), ...roofs]
      .slice(0, MOST_SMOKE)
      .map(({ x, y, h }) => ({ x, y, h, behind: "smoke" as const }));
    const walls = v.shop === 0 ? closest(town.spread.walls, 9, MOST_WALLS) : [];
    return withFeatures(this, v, {
      ack: v.done,
      money: v.money,
      health: v.health,
      armour: v.armour,
      helped: v.helped,
      asks: v.asks,
      gear: v.gear,
      ups: v.ups,
      law: v.law,
      jails: v.jails,
      car: car?.id ?? 0,
      along: rides?.id ?? 0,
      load: load?.id ?? 0,
      x: hero.x,
      y: hero.y,
      bodies,
      walkers,
      cars,
      trailers: closest(town.trailers, MORE_CARS + 12, 20),
      rafts,
      oil,
      fires: trees.map((f) => ({ x: f.x, y: f.y, h: f.h, left: f.left, water: f.water })),
      jets: [...this.jets, ...flow.brigade.jets].filter((j) => inside(j, 20)),
      cranes: [...this.guests.values()].flatMap(({ rig }): NearCrane[] => {
        // Its arm can reach onto the screen from outside.
        if (!rig?.crane || !inside(rig, 60)) return [];
        const { crane: key, turn, out, high } = rig;
        return [{ key, mine: rig === v.rig, turn, out, high }];
      }),
      missing: flow.stolen(),
      drops: closest(town.supplies.all.filter(here), 4, MOST_DROPS),
      pools: [
        ...burns.map(({ x, y, h, wide, left, by }) => {
          return { x, y, h, left: Math.min(7, left), wide, mine: by === v };
        }),
        ...[...smokes, ...walls].map((p) => ({ ...p, left: 7, wide: 1, mine: false })),
      ],
      hoses: town.hosesFor(v).filter(({ line }) => line.some((p) => inside(p, 6))),
      // Far enough for the minimap.
      strips: closest(town.strips, 80, MOST_DROPS),
      closed: town.closed,
      bags: town.supplies.bagsFor(v),
      // You hear it before you see it.
      air: town.flying && inside(town.flying, HEARD) ? town.flying : null,
      table: town.casinos.view(v),
      watched: town.watched(v),
      barred: town.barred(v),
      job: town.jobOf(v),
      race: town.raceOf(v),
      locked: town.jobs.locked,
    });
  }

  /** The parts of piers that float round a spot, the closest first. Null: they do not have to hear of those now. */
  private raftsFor(
    v: Visitor,
    x: number,
    y: number,
    looks: (list: "rafts", index: number, key: number) => boolean,
  ): NearRaft[] | null {
    const { all, stamps } = this.town.rafts;
    const { adrift } = v;
    if (++adrift.quiet < SLOWLY && adrift.stamps === stamps) return null;
    v.adrift = { quiet: 0, stamps };
    const far = (r: Raft) => Math.hypot(r.x - x, r.y - y) - r.far;
    return all
      .filter((r) => far(r) < ADRIFT)
      .sort((a, b) => far(a) - far(b))
      .slice(0, MOST_ADRIFT)
      .map((r, i) => {
        const { id, stamp, dir, vx, vy, spin } = r;
        const tells = looks("rafts", i, RAFTED - stamp);
        const look = tells ? { stamp, keys: [...r.planks.keys()] } : null;
        return { id, x: r.x, y: r.y, dir, vx, vy, spin, look };
      });
  }
  private carFor(v: Visitor, c: Loose, looks: boolean): NearCar {
    const driver = this.town.driverOf(c) as Visitor | null;
    // Whoever sits beside a driver whose connection is gone hears that the wheel is free.
    const free = v.hero.rides === c && (driver?.silent ?? 0) >= SILENT;
    const seat = driver && !free ? this.seats.indexOf(driver.id) : -1;
    const { id, x, y, h, dir, vx, vy, spin, damage, braking, doused, trailer: t } = c;
    const fuse = damage >= 85 && c.fuse > -1.5;
    const along = [...this.guests.values()].filter((g) => g.hero.rides === c).length;
    const who = { driver: seat >= 0 ? seat : null, along };
    const { police: law } = this.town;
    const police = !law.has(c) ? null : law.unitOf(c)?.siren ? "on" : "off";
    const held = this.town.isHeld(c);
    // Whoever jumped out of it took their foot off the gas.
    const burst = c.burst === true && seat >= 0;
    const dim = c.dim === true && seat >= 0;
    const own = { fuse, doused, held, flat: c.flat, burst, dim, police, ...who } as const;
    const look = {
      vehicle: fleetAt(c.vehicle.name),
      colour: c.colour,
      dice: c.dice,
      trailer: t?.kind ?? null,
      was: c.from ? hashText(c.from) >>> 0 : 0,
      aboard: c.aboard.length,
      mates: c.mates ?? 0,
      moor: !c.moor ? null : c.moor.rope === 0 ? ("tie" as const) : ("anchor" as const),
    };
    const trailer = t && { x: t.x, y: t.y, dir: t.dir };
    const now = { damage, braking, mends: c.mends & 255, tilt: tiltOf(c) };
    const at = { id, x, y, h, dir, vx, vy, spin, ...now };
    const turret = { arm: c.arm ?? null, locks: c.locks === true, load: c.load ?? 0 };
    return { ...at, ...own, ...turret, trailer, look: looks ? look : null };
  }

  private readonly spot = { x: 0, y: 0 };
  /** For a lorry with a trailer: the middle of the lorry, and where the trailer behind it looks. */
  private frontOf(b: Body): [number, number] {
    b.locate(b.s + b.long / 2 - (b.vehicle?.long ?? b.long) / 2, this.spot);
    return [this.spot.x, this.spot.y];
  }
  private tailOf(b: Body): number {
    const back = b.s - b.long / 2;
    b.locate(back + 1.5, this.spot);
    const [px, py] = [this.spot.x, this.spot.y];
    b.locate(back + 9, this.spot);
    return Math.atan2(this.spot.y - py, this.spot.x - px);
  }
}

/** Where number so much stands when everybody begins: left and right of the first one. */
export const besideHome = ({ x, y }: { x: number; y: number }, n: number): [number, number] => {
  const beside = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 1.3;
  return [x + beside, y + beside];
};

const cm = (v: number) => Math.round(v * 100) / 100;
/** After a long drive the turns add up. */
const turned = (dir: number) => cm(dir % (Math.PI * 2));
const isTrailer = (kind: string): kind is TrailerName => Object.hasOwn(TRAILERS, kind);
function savedCar(c: Loose): SavedCar {
  const { id, colour, dice, x, y, h, damage, mends, fuse, doused, trailer: t } = c;
  return {
    id,
    name: c.vehicle.name,
    colour,
    dice,
    // Numbers of the traffic are given out again after a load, so there this name would be another car.
    from: c.from.startsWith("b:") ? "" : c.from,
    x: cm(x),
    y: cm(y),
    dir: turned(c.dir),
    h: cm(h),
    damage: cm(damage),
    // One byte on the wire.
    mends: mends & 255,
    fuse: fuse === Infinity ? null : cm(fuse),
    doused,
    trailer: t && { kind: t.kind, dir: turned(t.dir) },
  };
}

/** Their own device knows best where their car is. Only damage counts from both. */
function wheels(car: Loose, w: Wheels) {
  const { x, y, dir, vx, vy, spin, h, vh, steer, braking, burst, dim } = w;
  Object.assign(car, { x, y, dir, vx, vy, spin, h, vh, steer, braking, burst, dim });
  Object.assign(car, { idle: 0, wild: false });
  car.arm = w.arm ?? undefined;
  if (w.tilt && hasHeft(car)) giveHeft(car, w.tilt);
  else car.heft = null;
  // It was mended here, or hosed down, and they do not know it yet.
  if (!isNewer(car.mends, w.mends)) car.damage = Math.max(car.damage, w.damage);
  if (car.trailer && w.trailer) {
    const { trailer: t } = car;
    Object.assign(t, w.trailer);
    Object.assign(t, { vx, vy, line: w.trailer.dir });
  }
}
