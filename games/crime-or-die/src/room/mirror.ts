/**
 * The town on a player's page. The owner's device works it out (`city.ts`); this one follows what comes in.
 * But what the player touches moves at once: a car they hit flies off here first, and a moment later the
 * version of the owner's device takes over. What they did goes there as reports. No screen.
 */
import type { Watched } from "../casino/eyes";
import type { TableView } from "../casino/table";
import { knocked } from "../drive/boat";
import { hang, STEP, turnTo } from "../drive/car";
import { type Moor, ROPE } from "../drive/drift";
import { blast, crashTips, giveHeft, hasHeft, tiltBetween, tiltOf } from "../drive/heft";
import { HITCH, isBoat, isCargo, seatsIn } from "../drive/vehicles";
import { hashText } from "../map/num";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import { ashore } from "../play/afloat";
import { isTank, paddingOf } from "../play/army";
import { BOOM } from "../play/bang";
import type { Sits } from "../play/casinos";
import type { Flying } from "../play/chopper";
import type { Pad } from "../play/dealers";
import type { Drop } from "../play/drop";
import { lastsFor, SWIMS } from "../play/effects";
import { badgeOf, DEALS, type Deal, PLACES } from "../play/garage";
import { carOf, type Guest, type Hero } from "../play/guest";
import { aimOf, MOST_AIMS } from "../play/hitlist";
import { DOES, type Does, type JobSight } from "../play/jobsight";
import type { Kerb, ParkedLook } from "../play/kerb";
import type { Strength } from "../play/law";
import { ENDS, type End, type Stats } from "../play/lives";
import { type Loose, standing } from "../play/loose";
import type { Muzzle } from "../play/muzzle";
import type { Patch } from "../play/oil";
import { PATROL } from "../play/patrol";
import { RACE_ASKS, type RaceAsk, type RaceSight } from "../play/races";
import type { Raft } from "../play/rafts";
import type { Line as ShotLine } from "../play/seats";
import type { Shove } from "../play/shove";
import { fellIn } from "../play/sinking";
import { Town } from "../play/town";
import { UPS } from "../play/upgrades";
import { wishOf } from "../play/wanted";
import type { World } from "../play/world";
import type { Cart } from "../shops/carts";
import { HASTES, type Leaver } from "../shops/comings";
import { type Company, shopId } from "../shops/company";
import type { Inside } from "../shops/inside";
import { homeOf } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import type { UpId } from "../shops/upids";
import { type Area, wider } from "../traffic/areas";
import type { Jet } from "../traffic/brigade";
import { CRAFT, type Told } from "../traffic/ferries";
import { Body, Flow, type Service } from "../traffic/flow";
import { Line } from "../traffic/line";
import { Walker } from "../traffic/people";
import type { Plank } from "../traffic/planks";
import type { Rounder } from "../traffic/rounds";
import type { Hauler } from "../traffic/works";
import type { Gone } from "./game";
import { FOLLOWS, type PageSystems, pageSystemsOf } from "./pagesystems";
import { FEATURES } from "./parts";
import type { Took } from "./saved";
import { curve, mix, mixTurn, type Sample, Track } from "./tempo";
import {
  type Controls,
  FLEET,
  isNewer,
  lookFrom,
  MOST_LINES,
  MOST_REPORTS,
  NEUTRAL,
  type Near,
  type NearBody,
  type NearCar,
  type NearCrane,
  type NearOil,
  type NearRaft,
  type NearWalker,
  type Pose,
  packControls,
  type Report,
  type Rig,
  soundOfCar,
  type TownEvent,
} from "./wire";

/** Seconds something the player touched moves by itself, and seconds to slide into the other version. */
const [OWN, BLEND] = [0.45, 0.4];
/** The same for a car that another player drives, and from how hard a blow on, in metres per second. */
const [REELS, RAMS] = [0.5, 1.5];
/** Only when a blow changes its speed by this part or more. */
const THROWN = 0.35;
/** Seconds after which it has to show again what the other player really does with it, such as braking. */
const LONGEST = 1.5;
/** What the cars of the team, those that somebody wants and those on somebody's list are called, by the hash of that. */
const BADGES = new Map(
  [
    ...Array.from({ length: PLACES }, (_, k) => badgeOf(k)),
    ...[0, 1, 2, 3, 4].map(wishOf),
    ...Array.from({ length: MOST_AIMS }, (_, n) => aimOf(n)),
  ].map((from) => [hashText(from) >>> 0, from] as const),
);
/** Seconds in which a blow between two players counts once, on whichever page it was seen first. */
const ONE_BLOW = 0.8;
/** Seconds until a blow that another page told about can be seen here too. */
const IN_SIGHT = 0.6;
const NOTHING = { dvx: 0, dvy: 0, dspin: 0, hard: 0 };
/** Seconds a car they hit may wait for word from the owner's device. */
const PATIENCE = 2;
/** Seconds between two reports about pushing the same car. */
const PUSH = 0.1;
/** Seconds that what they let go of from high up falls by itself here. */
const FALLS = 2.2;
/** How many messages in a row say that something is not on their hook, before that is true. 15 a second. */
const DOUBTS = 30;
/** Seconds without a word about a patch of oil, and then it is not there any more. They hear of each every three. */
const FORGETS_OIL = 9;
/** How far down a wreck is that somebody only comes across later: see `Loose.sunk`. */
const LATE = 0.15;
/** Metres round the screen where traffic lights are known. */
const LIGHTS = 90;

/** Something in the traffic as the owner's device last said. */
class Puppet extends Body {
  readonly track = new Track<Sample & NearBody>();
  /** Where the lorry in front of a trailer looks, and the trailer. */
  tail = 0;
  /** From the middle of the whole to the middle of the lorry. */
  front = 0;
  /** The middle of the lorry. For everything else that is its own middle. */
  fx = 0;
  fy = 0;
  constructor(
    readonly handle: number,
    look: NearBody["look"],
    service: Service | undefined,
  ) {
    const vehicle = look ? FLEET[look.vehicle] : undefined;
    const long = service?.long ?? (look?.trailer ? 16.5 : (vehicle?.long ?? 4));
    const wide = service?.wide ?? Math.min(vehicle?.wide ?? 1.8, 2.6);
    const kind = service?.kind ?? ((vehicle?.long ?? 0) > 6.9 ? "heavy" : "car");
    super(handle, kind, long, wide, look?.dice ?? 0.5);
    this.vehicle = vehicle;
    this.service = service;
    this.colour = look?.colour ?? service?.colour ?? this.colour;
    this.trailer = look?.trailer ?? null;
    if (this.trailer && vehicle) this.front = long / 2 - vehicle.long / 2;
  }
  override locate(s: number, out: { x: number; y: number }) {
    if (this.service) {
      const spot = this.service.legs[this.leg]?.spot(s);
      if (spot) [out.x, out.y] = [spot[0] as number, spot[1] as number];
      return out;
    }
    const joint = this.front - HITCH.behind;
    if (!this.trailer || s >= joint) {
      const a = s - this.front;
      [out.x, out.y] = [this.fx + this.dx * a, this.fy + this.dy * a];
      return out;
    }
    const [jx, jy] = [this.fx - this.dx * HITCH.behind, this.fy - this.dy * HITCH.behind];
    const a = s - joint;
    [out.x, out.y] = [jx + Math.cos(this.tail) * a, jy + Math.sin(this.tail) * a];
    return out;
  }
  override highAt(): number {
    return this.h;
  }
}

/** Nobody walks round a block here: where they are comes in. */
const RING = { line: new Line([0, 1], [0, 0]), zebras: [] };
const BLOCK = { island: 0, block: 0, zone: "suburbs", shape: { x: [], y: [], tag: [] } } as const;
class Shown extends Walker {
  readonly track = new Track<Sample & NearWalker>();
  /** The player hit them: until this moment they fly by themselves. */
  own = Number.NEGATIVE_INFINITY;
  kneels = false;
}

/** The traffic of a player's page: it stands where the messages say, and nothing in it thinks. */
export class MirrorFlow extends Flow {
  /** Puts everybody where they are at a moment. */
  follow: ((now: number) => void) | null = null;
  /** The lines of trams and buses, by their number. */
  readonly timetable: Map<number, Service>;
  /** Trams and buses that are close. */
  readonly riders = new Map<string, Puppet>();
  /** Buses somebody drove off with. */
  absent: Near["missing"] = [];
  /** What the player took out of the traffic themselves. */
  readonly took = new Set<number>();

  constructor(city: City, services: Service[]) {
    super(city, services);
    this.timetable = new Map(services.map((s) => [s.id, s]));
    // Which junctions they come over is for who lets them drive, and that is the owner's device.
    this.lines.length = 0;
    this.rescue.kneels = (w) => w instanceof Shown && w.kneels;
  }
  override advance(now: number, view: Area | readonly Area[]) {
    this.time = now;
    this.now = now;
    this.view = "x0" in view ? [view] : view;
    this.area = wider(this.view, LIGHTS);
    this.follow?.(now);
  }
  override part(): number {
    return 1;
  }
  override riding(service: number, number: number) {
    const b = this.riders.get(`${service}:${number}`);
    return b ? { leg: b.leg, at: b.s } : null;
  }
  override missing(service: number, number: number): boolean {
    return this.absent.some((m) => m.service === service && m.number === number);
  }
  override take(b: Body) {
    this.took.add(b.id);
    this.bodies = this.bodies.filter((o) => o !== b);
  }
}

/** Another player, as the owner's device last said. */
interface Followed {
  /** Its number there, or 0 as long as only this page knows of it. */
  id: number;
  track: Track<Sample & NearCar>;
  /** Until this moment it moves by itself. */
  own: number;
  /** Since when, and how far from the other version it was when that took over. */
  since: number;
  off: { x: number; y: number; dir: number };
  /** Which player drives it, and how many sit in it beside them. */
  driver: number | null;
  along: number;
  /** What it was before it came loose, as a hash of its name. 0: nothing. */
  was: number;
  /** When the last report about pushing it went out. */
  pushed: number;
  /** Another player drives it: when the two rammed each other here, and when the other page last said so. */
  rammed: number;
  told: number;
  /** When it said so for the first time in a while: that blow still has to come into sight here. */
  warned: number;
  /** Since when it moves by itself here because of that. */
  reeled: number;
  /** What the car of the player did to its speed, and that the other page does not know yet. */
  give: { dvx: number; dvy: number; dspin: number; hard: number };
  made: number;
  /** On somebody's hook or forks, or in the hands of a buyer. */
  held: boolean;
  /** An officer sits in it, and whether its lights are on. */
  police: NearCar["police"];
}
/** A crane that another player works, at the moments that were heard. */
type CraneTrack = Track<Sample & NearCrane>;
/**
 * Whoever drives a car that is not the player's. What stands round them only their own page knows, so here that is nothing.
 * A boat that somebody just jumped out of asks for it.
 */
const STRANGER: Guest = {
  hero: { x: 0, y: 0 } as Hero,
  near: {
    ...{ doors: [], houses: [], walls: [], kerbs: [], carts: [], panels: [], rails: [] },
    wallsAt: () => [],
  } as never,
  away: false,
  shake: 0,
  focus: () => ({ x: Number.POSITIVE_INFINITY, y: 0 }),
  holds: () => false,
  struck() {},
  blasted() {},
  quake() {},
  mugged() {},
  glimpse() {},
  fair: false,
  threat: 0,
  shop: 0,
  bumped() {},
  earned() {},
  takes: () => false,
};

export class Mirror extends Town {
  /** Who plays on this page. */
  me: World | null = null;
  declare readonly flow: MirrorFlow;
  declare readonly systems: PageSystems;
  private readonly cars = new Map<Loose, Followed>();
  private readonly byId = new Map<number, Loose>();
  private readonly puppets = new Map<number, Puppet>();
  private readonly folk = new Map<number, Shown>();
  /** Moments of the messages that came in, the newest last. */
  private readonly heard: number[] = [];
  private shownAt = Number.NaN;

  /** What the owner's device did not confirm yet, and the number of the first of those. */
  private readonly reports: Report[] = [];
  private first = 1;
  /** The report that put them in their car, the one that got them out, and the last one about money. */
  private boarded = 0;
  private outed = 0;
  paid = 0;
  /** The last report about a seat beside somebody who drives. */
  private joined = 0;
  /** How often somebody helped them up, and how often they were brought to a station, as far as this page knows. */
  private helped = 0;
  private jails = 0;
  /** The car they drove after the last step, and the one they sat in beside the driver. */
  private wheel: Loose | null = null;
  private beside: Loose | null = null;

  constructor(flow: MirrorFlow, look: ParkedLook, diceOf?: (spot: number) => number) {
    super(flow, look, diceOf);
    flow.follow = (now) => this.place(now);
    this.stands.took = (name, x, y) => this.names.set(name, { x, y, epoch: this.epoch });
  }
  protected override makesSystems(): PageSystems {
    return pageSystemsOf(this);
  }

  // --- The small things that are gone ---

  /** Goes up when the owner's device goes on from a save. */
  epoch = 0;
  /** What is gone here, and in which epoch that was heard as news. Below zero: it is in the list. */
  private readonly names = new Map<string, { x: number; y: number; epoch: number }>();
  /** The list that came in last, how far it is handled, and whether what is not in it came back. */
  private list: Gone["list"] = [];
  private handled = 0;
  private settled = false;

  /** The list of what is gone, as far as it came in. */
  missed({ list, whole }: Pick<Gone, "list" | "whole">) {
    if (list !== this.list) [this.list, this.handled, this.settled] = [list, 0, false];
    for (; this.handled < list.length; this.handled++) {
      const [name, x, y] = list[this.handled] as Took;
      this.stands.gone(name, x, y);
      this.names.set(name, { x, y, epoch: -1 });
    }
    if (!whole || this.settled) return;
    this.settled = true;
    const all = new Set(list.map(([name]) => name));
    for (const [name, { x, y, epoch }] of this.names) {
      // News of this epoch can be younger than the list.
      if (epoch === this.epoch || all.has(name)) continue;
      this.names.delete(name);
      this.stands.bringBack(name, x, y);
    }
  }

  // --- What goes up ---

  send(r: Report): number {
    this.reports.push(r);
    // The owner's device is not there. What happened long ago does not matter any more.
    if (this.reports.length > MOST_REPORTS) {
      this.reports.shift();
      this.first++;
    }
    return this.first + this.reports.length - 1;
  }
  /** What a car is called on the owner's device. */
  refTo(car: Loose): string {
    const id = this.cars.get(car)?.id ?? 0;
    return id > 0 ? `c:${id}` : car.from;
  }

  /** Where the player is and what they did, for the owner's device. */
  controls(see: [number, number]): Controls {
    const { me } = this;
    if (!me) return { ...NEUTRAL, see, n: this.first, r: [...this.reports] };
    const { hero, shop } = me;
    const { car } = hero;
    const state = poseOf(me);
    const level = me.travels?.level;
    const { terrain } = this.flow.city;
    const pose: Pose = {
      x: hero.x,
      y: hero.y,
      // On a platform or a train: how high that lies above the street, or below it.
      h: level ? level.high - heightAt(terrain, hero.x, hero.y) : hero.h,
      z: hero.z + me.above,
      dir: Math.atan2(hero.dy, hero.dx),
      v: hero.v,
      state,
      shop,
      burns: this.mess.burns(hero),
      sprays: me.jet !== null,
      helmet: me.helmet,
      health: me.vitals.health,
      armour: me.vitals.armour,
      left: me.vitals.left,
      arm: me.fight.armed,
      blows: me.fight.blows,
      sound: car ? soundOfCar(me.horn, me.radio) : 0,
    };
    const t = car?.trailer;
    const wheels = car && {
      ref: this.refTo(car),
      x: car.x,
      y: car.y,
      dir: car.dir % (Math.PI * 200),
      vx: car.vx,
      vy: car.vy,
      spin: car.spin,
      h: car.h,
      vh: car.vh,
      steer: car.steer,
      braking: car.braking,
      burst: car.burst === true,
      dim: car.dim === true,
      damage: Math.min(100, car.damage),
      mends: car.mends & 255,
      tilt: tiltOf(car),
      arm: car.arm ?? null,
      trailer: t ? { x: t.x, y: t.y, dir: t.dir % (Math.PI * 200) } : null,
    };
    // As long as it is not known which town listens, the numbers can be wrong. Then they wait here.
    const r = this.fresh ? [] : this.reports;
    // Before the town said what they had, this page would only take it away from them.
    const g = this.arrives ? null : me.fight.gear;
    const own = { p: pose, w: wheels, k: this.rig(me), g, want: false };
    // On a ferry it has to say when they were there: a tenth of a second later that is three metres further.
    const { ships } = this;
    const moment = ships.ferryUnder(car ?? hero) ? { at: ships.clock ?? this.flow.time } : {};
    return packControls({ ...own, ...moment, see, n: this.first, r });
  }
  /** The crane they work, and what they lifted. */
  private rig({ machines }: World): Rig | null {
    const { run, holds } = machines;
    if (!run && !holds) return null;
    const load = holds && {
      ref: this.refTo(holds),
      x: holds.x,
      y: holds.y,
      h: holds.h,
      dir: holds.dir % (Math.PI * 200),
      vx: holds.vx,
      vy: holds.vy,
    };
    if (!run) return { crane: "", turn: 0, out: 0, high: 0, x: 0, y: 0, load };
    const [x, y] = machines.spot();
    const { turn, out, high } = run.hook;
    return { crane: run.machine.key, turn: turn % (Math.PI * 200), out, high, x, y, load };
  }

  // --- What comes in ---

  /** What is close now, `t` seconds on the clock of the city. */
  hear(t: number, near: Near) {
    this.heard.push(t);
    if (this.heard.length > 8) this.heard.shift();
    const { me, flow } = this;
    if (this.fresh) {
      this.fresh = false;
      // After a short break in the connection the numbers still fit, and what waits here still has to get
      // there. An owner's device that began again from a save counts from the start, and what waits is about
      // a town that is not there any more.
      if (near.ack < this.first - 1) {
        this.reports.length = 0;
        [this.first, this.boarded, this.outed, this.paid] = [near.ack + 1, 0, 0, 0];
        [this.joined, this.sat] = [0, 0];
        this.grabbed.clear();
        // That they got into this one never arrived, and it has no number to ask for.
        const own = me?.hero.car;
        if (own && this.cars.get(own)?.id === 0) this.stepOut(own, near);
      }
      // A reload does not make anybody better.
      if (this.arrives) me?.comeBack(near.health, near.armour, near.gear);
      this.returns = this.arrives;
      this.arrives = false;
      [this.helped, this.jails] = [near.helped, near.jails];
    }
    if (me) {
      Object.assign(me.law, near.law);
      me.ups = near.ups;
    }
    this.strips.splice(0, this.strips.length, ...near.strips);
    this.closed.splice(0, this.closed.length, ...near.closed);
    this.told = near.air;
    if (near.jails !== this.jails) {
      this.jails = near.jails;
      me?.jailed();
    }
    if (near.helped !== this.helped) {
      this.helped = near.helped;
      me?.getUp();
    }
    this.renumber(near.ack);
    if (near.car === 0 && near.along === 0) this.returns = false;
    while (this.reports.length > 0 && this.first <= near.ack) {
      this.reports.shift();
      this.first++;
    }
    if (me && near.ack >= this.paid) me.score = near.money;
    if (near.ack >= this.sat) this.table = me?.seat ? near.table : null;
    [this.eyes, this.shutFor] = [near.watched, near.barred];
    [this.job, this.locked] = [near.job, near.locked];
    [this.race, this.raced] = [near.race, this.now];
    flow.absent = near.missing;
    flow.brigade.jets = near.jets;
    this.lines = near.hoses;
    for (const b of near.bodies) this.body(t, b);
    // What they took themselves stays away until the owner's device has heard of it.
    for (const id of flow.took) {
      if (near.bodies.some((b) => b.id === id)) continue;
      flow.took.delete(id);
      // The picture is a bit behind the messages. Left there it would drive again for that long, beside the
      // loose one, and whoever touches it takes a second one out.
      this.puppets.delete(id);
    }
    for (const w of near.walkers) this.walker(t, w);
    const own = me?.hero.car;
    const f = own && this.cars.get(own);
    if (own && f?.id === 0 && near.ack >= this.boarded && near.car > 0) {
      // The car they got into has a number now.
      const other = this.byId.get(near.car);
      if (other) this.remove(other);
      f.id = near.car;
      this.byId.set(near.car, own);
    }
    this.adrift(near.rafts);
    this.slicks(near.oil);
    for (const c of near.cars) this.car(t, c);
    this.lifted(t, near);
    this.hangers(near.trailers);
    this.burning(near.fires);
    const { all } = this.supplies;
    // It only comes with what is on the street, or in the shop they are in.
    const shop = me?.shop ?? 0;
    for (const [id, when] of this.grabbed) if (near.ack >= when) this.grabbed.delete(id);
    const onDeck = this.deckOf(t, near);
    const drops = near.drops.filter((d) => !this.grabbed.has(d.id)).map(onDeck);
    all.splice(0, all.length, ...drops.map((d) => ({ ...d, much: 0, from: "", shop })));
    this.sacks = near.bags.map(onDeck);
    const { pools } = this.shells;
    const burns = near.pools.map(({ mine, ...p }) => {
      return { ...onDeck(p), by: mine ? me : null, shop };
    });
    pools.splice(0, pools.length, ...burns);
    for (const p of pools) this.shells.over(p.x, p.y, 2);
    this.whose(near);
    this.seated(near);
    for (const part of FEATURES) part.hear(this, near);
  }

  /**
   * A message says where a fire or a bag was on the map when it left. A ship that sails is somewhere else here: a bit behind the
   * messages, or ahead of them for who steers it. So on a deck it comes on the same spot of that deck.
   */
  private deckOf(
    t: number,
    near: Near,
  ): <T extends { x: number; y: number; h?: number }>(o: T) => T {
    const decks = this.ships.all.flatMap((v) => {
      const id = this.cars.get(v.car as Loose)?.id;
      const then = near.cars.find((c) => c.id === id && c.id !== 0);
      return then ? [{ v, then }] : [];
    });
    return (o) => {
      for (const { v, then } of decks) {
        const at = v.carries(o.h ?? v.plan.deck) ? v.since(then, o.x, o.y) : null;
        if (at) return { ...o, x: at[0], y: at[1] };
      }
      // Of a ferry the clock says where it was, and where it is.
      const { ferries } = this.flow;
      const at = ferries.shift(o.x, o.y, o.h ?? CRAFT.deck, t, this.ships.clock ?? this.now);
      return at ? { ...o, x: at.x, y: at.y } : o;
    };
  }

  /** The cranes of the others, and for how many messages the town disagreed about what hangs on theirs. */
  private readonly cranes = new Map<string, CraneTrack>();
  private doubts = 0;
  private lifted(t: number, near: Near) {
    const { machines } = this.me ?? {};
    for (const c of near.cranes) {
      if (c.mine) continue;
      // Somebody else was in it first.
      if (machines?.run?.machine.key === c.key) machines.stop();
      let track = this.cranes.get(c.key);
      if (!track) {
        track = new Track();
        this.cranes.set(c.key, track);
      }
      track.add({ ...c, t });
    }
    const { mine } = this.flow.works;
    for (const key of this.cranes.keys()) {
      if (near.cranes.some((c) => c.key === key && !c.mine)) continue;
      // Nobody works it any more. After a while it goes on by itself.
      this.cranes.delete(key);
      const own = mine.get(key);
      if (own && machines?.run?.machine.key !== key) mine.set(key, { ...own, left: t });
    }
    const held = machines?.holds;
    const id = held ? (this.cars.get(held)?.id ?? 0) : 0;
    this.doubts = held && (id === 0 || id !== near.load) ? this.doubts + 1 : 0;
    // It takes a moment to get there and back. After that somebody else has it, or it is not there at all.
    if (this.doubts < DOUBTS || !machines) return;
    this.doubts = 0;
    machines.holds = null;
  }
  /** Where the hooks of the others hang at a moment. */
  private swings(now: number) {
    const { mine } = this.flow.works;
    for (const [key, track] of this.cranes) {
      const at = track.at(now);
      if (!at) continue;
      const { a, b } = at;
      const t = Math.min(at.part, 2);
      const hook = {
        turn: mixTurn(a.turn, b.turn, t),
        out: mix(a.out, b.out, t),
        high: mix(a.high, b.high, t),
        load: null,
      };
      mine.set(key, { hook, left: null });
    }
  }

  /**
   * The town counted further than this page did. The page is new and goes on from the one before it, or old
   * reports reached a town that just began again. It takes what waits here for old news, so that gets the
   * numbers after those.
   */
  private renumber(ack: number) {
    if (ack < this.first + this.reports.length) return;
    const more = ack + 1 - this.first;
    const later = (n: number) => (n >= this.first ? n + more : n);
    [this.boarded, this.outed, this.paid, this.joined] = [
      later(this.boarded),
      later(this.outed),
      later(this.paid),
      later(this.joined),
    ];
    for (const [id, when] of this.grabbed) this.grabbed.set(id, later(when));
    this.first += more;
  }

  /** Nothing came in yet. */
  private fresh = true;
  /** This page is new, so it does not know yet whether they sit in a car. */
  private arrives = true;
  /** After a reload they still sit in the car they were in, as soon as its looks are here. */
  private returns = false;
  /** The owner's device begins again, or this page was away: what is known here does not count any more. */
  forget() {
    this.fresh = true;
    this.heard.length = 0;
    this.shownAt = Number.NaN;
    this.puppets.clear();
    this.folk.clear();
    this.cranes.clear();
    // They stay where they are until there is news of them.
    this.floats.clear();
    this.doubts = 0;
    const { car: drives, rides } = this.me?.hero ?? {};
    const own = [drives, rides, this.me?.machines.holds].filter((c) => !!c);
    for (const car of [...this.loose]) if (!own.includes(car)) this.remove(car);
    this.byId.clear();
    // Their numbers stay: after a short break in the connection it is still the same car there, and also after
    // a save in which they sat in it. If not, then `whose` or `seated` gets them out, and `lifted` lets go of a
    // load. A car that somebody else drives does not move by itself.
    for (const car of own) {
      const id = this.cars.get(car)?.id ?? 0;
      const until = car === rides ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
      this.cars.set(car, { ...this.followed(until), id });
      if (id > 0) this.byId.set(id, car);
    }
  }

  /**
   * Another day: overnight the owner's device repaired the city, and has a new town in it. Everything that was
   * loose here goes, and everything that was gone is back. Whoever plays has to be out of their car already.
   */
  dawn() {
    [this.wheel, this.beside, this.had] = [null, null, null];
    // What was not told yet is about yesterday. The numbers go on, because the owner's device goes on counting.
    this.first += this.reports.length;
    this.reports.length = 0;
    this.forget();
    for (const [name, { x, y }] of this.names) this.stands.bringBack(name, x, y);
    this.names.clear();
    this.fires.length = 0;
    this.effects.length = 0;
    this.shells.all.length = 0;
    this.shells.pools.length = 0;
    this.mess.clean();
    this.dealers.overnight();
    this.callers.forgets();
  }

  /** Whether the car they drive is theirs on the owner's device too. */
  private whose(near: Near) {
    const { me } = this;
    if (!me) return;
    const { car } = me.hero;
    if (!car) {
      const own = this.byId.get(near.car);
      if (!own) return;
      if (this.returns) {
        this.returns = false;
        me.hero.car = own;
        this.wheel = own;
        (this.cars.get(own) as Followed).own = Number.POSITIVE_INFINITY;
      } else if (!this.wheel && near.ack >= this.outed) {
        // They got out after the save that the owner's device went on from, or that report was lost.
        this.leave(own);
      }
      return;
    }
    const f = this.cars.get(car);
    if (near.ack < this.boarded || (near.car > 0 && near.car === f?.id)) return;
    // Its looks did not come in yet, so its number is not known here.
    if (near.car > 0 && f?.id === 0) return;
    // Somebody else was first, it is a wreck now, or the owner's device began again without it.
    this.stepOut(car, near);
  }
  /** Whether they sit beside the same driver on the owner's device too. */
  private seated(near: Near) {
    const { me } = this;
    if (near.law.cuffs && me) {
      // Caught: the owner's device put them in the back of that car, whatever they were doing here.
      const own = this.byId.get(near.along);
      if (own && me.hero.rides !== own) me.cuffed(own);
      if (own) this.beside = own;
      return;
    }
    if (!me || near.ack < this.joined) return;
    const { hero } = me;
    if (hero.rides) {
      if (near.along > 0 && near.along === this.cars.get(hero.rides)?.id) return;
      // It was full, the driver sold it, or the owner's device began again without them in it.
      const { x, y, wide } = hero.rides;
      this.beside = null;
      Object.assign(hero, { rides: null, x: x + wide / 2 + 0.6, y });
      return;
    }
    const there = this.byId.get(near.along);
    if (!there || hero.car) return;
    if (this.returns) {
      this.returns = false;
      hero.rides = there;
      this.beside = there;
      // That they got out was lost, or came after the save that the owner's device went on from.
    } else this.joined = this.send(["off"]);
  }
  /** They do not sit in this car after all: they stand beside where it is here. */
  private stepOut(car: Loose, near: Near) {
    const f = this.cars.get(car);
    this.wheel = null;
    if (this.me) Object.assign(this.me.hero, { car: null, x: car.x + 1.5, y: car.y + 1.5 });
    if (f && f.id > 0 && near.cars.some((c) => c.id === f.id)) this.hand(f, 0);
    else this.remove(car);
  }

  private body(t: number, b: NearBody) {
    let p = this.puppets.get(b.id);
    if (!p) {
      const service = b.line ? this.flow.timetable.get(b.line.service) : undefined;
      // Without its looks nobody can draw it. They come again in a moment.
      if (!b.look && !service) return;
      p = new Puppet(b.id, b.look, service);
      if (service && b.line) {
        p.number = b.line.number;
        if (b.look) p.vehicle = FLEET[b.look.vehicle];
      }
      this.puppets.set(b.id, p);
    }
    p.track.add({ ...b, t });
  }

  private walker(t: number, w: NearWalker) {
    let s = this.folk.get(w.id);
    if (!s) {
      if (!w.look) return;
      s = new Shown(w.id, w.look.look, BLOCK as never, 0, null, 0, RING);
      s.hangs = w.look.hangs;
      this.folk.set(w.id, s);
    }
    // They let go of what they had with them.
    if (w.look?.look.item === "none") s.look.item = "none";
    s.track.add({ ...w, t });
  }

  private car(t: number, c: NearCar) {
    let car = this.byId.get(c.id);
    /** How much damage it had here until now. */
    const was = car?.damage ?? null;
    if (car && c.look && car.vehicle !== FLEET[c.look.vehicle]) {
      // An owner's device that began again gave this number to another car.
      if (this.me?.hero.car === car) {
        (this.cars.get(car) as Followed).id = 0;
        this.byId.delete(c.id);
      } else this.remove(car);
      car = undefined;
    }
    if (!car) {
      if (!c.look) return;
      const { was, vehicle, colour, dice, aboard } = c.look;
      // One they hit or took themselves is here already.
      for (const [own, f] of this.cars) {
        if (f.id === 0 && was !== 0 && hashText(own.from) === was) car = own;
      }
      if (!car) {
        const v = FLEET[vehicle];
        if (!v) return;
        // Of the cars of the team they know whose they are: nobody buys those.
        car = super.free(v, colour, dice, c.x, c.y, c.dir, BADGES.get(was) ?? "");
        const f = this.followed(Number.NEGATIVE_INFINITY);
        const drove = was !== 0 && this.outOf(was);
        if (drove) {
          // Until now it drove here, a bit behind the messages. From that spot it slides on.
          Object.assign(car, { x: drove.fx, y: drove.fy, dir: Math.atan2(drove.dy, drove.dx) });
          f.own = this.shownAt;
        }
        if (c.look.trailer) hang(car, c.look.trailer, c.trailer?.dir ?? c.dir);
        // It exploded before they came here.
        if (c.damage > 99 && isBoat(car)) car.sunk = LATE;
        this.cars.set(car, f);
      }
      car.aboard = [];
      car.driven = aboard > 0;
      Object.assign(this.cars.get(car) as Followed, { id: c.id, was });
      this.byId.set(c.id, car);
    }
    // Some of them can have fallen overboard since they heard of it.
    if (c.look) {
      [car.driven, car.mates] = [c.look.aboard > 0, c.look.mates];
      this.holds(car, c.look.moor);
    }
    const f = this.cars.get(car) as Followed;
    [f.driver, f.along, f.police] = [c.driver, c.along, c.police];
    if (c.look) car.colour = c.look.colour;
    // Somebody put something on its trailer, or took it off.
    const { trailer: kind = null, dice = car.dice } = c.look ?? {};
    if (kind && car.trailer && car.trailer.kind !== kind) {
      hang(car, kind, car.trailer.dir);
      car.dice = dice;
      this.packs(car.trailer);
    }
    // What they just let go of falls here already, before the town has heard of it.
    f.held = c.held && !(f.own > this.shownAt);
    f.track.add({ ...c, t });
    const { me } = this;
    const mine = me?.hero.car === car;
    // Their own dents they know first, but not those that others make, nor that somebody hosed it down.
    const damage = c.damage > 99 ? 100 : c.damage;
    const better = isNewer(c.mends, car.mends & 255);
    car.damage = mine && !better ? Math.max(car.damage, damage) : c.damage;
    // The town says when it drove over spikes. Here it can be mended already.
    if (!mine || !isNewer(car.mends & 255, c.mends)) car.flat = c.flat;
    if (!mine || better) car.mends = c.mends;
    car.load = c.load;
    // Their own can be in the water here already, before the town has heard of it.
    if (!fellIn(car)) {
      car.fuse = c.fuse ? Math.min(car.fuse, 9) : c.damage > 99 ? -2 : Number.POSITIVE_INFINITY;
      car.doused = c.doused;
      this.depths.hears(car, c, was, LATE);
    }
    if (mine) return;
    [car.braking, car.burst, car.locks, car.dim] = [c.braking, c.burst, c.locks, c.dim];
    if (!c.trailer) car.trailer = null;
    else if (!car.trailer && c.look?.trailer) hang(car, c.look.trailer, c.trailer.dir);
  }

  /** What they just let go of above it falls here by itself still. In the town it is a part of the trailer already. */
  private packs({ x, y }: { x: number; y: number }) {
    for (const [o, { own }] of [...this.cars]) {
      const falls = isCargo(o.vehicle) && own > this.shownAt;
      if (falls && Math.hypot(o.x - x, o.y - y) < 4) this.remove(o);
    }
  }
  /** Takes what came loose in the town out of the traffic here. Null: it was not on this page. */
  private outOf(was: number): Puppet | null {
    for (const [id, p] of this.puppets) {
      if (hashText(`b:${id}`) !== was) continue;
      this.puppets.delete(id);
      this.flow.bodies = this.flow.bodies.filter((b) => b !== p);
      // Never drawn yet, so it has no spot.
      return p.fx === 0 && p.fy === 0 ? null : p;
    }
    return null;
  }

  private hangers(list: Near["trailers"]) {
    const keep = new Map(this.trailers.map((t) => [t.id, t]));
    this.trailers.length = 0;
    for (const t of list) {
      const old = keep.get(t.id);
      const { x, y, dir } = t;
      if (old) this.trailers.push(Object.assign(old, { x, y, dir }));
      else this.trailers.push(standing(t));
    }
  }

  private burning(list: Near["fires"]) {
    const old = [...this.fires];
    this.fires.length = 0;
    for (const f of list) {
      const same = old.find((o) => Math.hypot(o.x - f.x, o.y - f.y) < 0.5);
      if (same) {
        this.fires.push(Object.assign(same, { left: f.left, water: f.water }));
        continue;
      }
      const tree = { x: f.x, y: f.y, h: f.h } as Kerb;
      this.fires.push({ ...f, tree, car: null, since: this.now, high: 4.4, size: 2.6 });
    }
  }

  /** Something happened. `by` this player: then they saw it already. */
  happened(e: TownEvent, myself: string | null) {
    if (e.k === "took") {
      for (let i = 0; i + 2 < e.keys.length; i += 3) {
        const [name, x, y] = [e.keys[i] as string, Number(e.keys[i + 1]), Number(e.keys[i + 2])];
        this.stands.gone(name, x, y);
        this.names.set(name, { x, y, epoch: this.epoch });
      }
      return;
    }
    if (e.k === "blow" && e.to === myself) this.me?.fight.beaten(e.much, e.vx, e.vy, e.how);
    if (e.k === "bill" && e.to === myself && this.me) this.me.bill = e.bill;
    if (e.k === "stats" && e.to === myself) this.stats = e.stats;
    if (e.k === "burn" && e.to === myself) this.me?.fight.scalded(e.much);
    if (e.k === "shell" && e.by !== myself && this.me) {
      const car = this.byId.get(e.car) ?? null;
      // Of nobody who plays: then it is of the army.
      const by = e.by === "" ? PATROL : null;
      this.shells.launch(by, e.arm, e, e.far, this.me.near, e.shop, car);
    }
    if (e.k === "got" && e.to === myself) this.me?.finds(e.what);
    if (e.k === "haul" && e.to === myself) this.me?.hauled(e);
    if (e.k === "inside") this.within(e, myself);
    if (e.k === "fled") {
      this.callers.fled(e.shop);
      this.me?.hearsOf(e.shop, e.x, e.y);
    }
    if (e.k === "caller") {
      const look = lookFrom(e);
      const caller = look && { slot: e.slot, trip: e.trip, look };
      if (caller) this.callers.met(e.shop, caller);
      if (caller) this.me?.knows(e.shop)?.comings.welcomes(caller, e.door);
    }
    if (e.k === "holdup" && e.by !== myself) this.me?.seesHoldup(e.shop, e.stall);
    if (e.k === "gain" && e.to === myself) this.me?.gains(e, e.x, e.y);
    if (e.k === "ram" && e.to === myself) this.felt(e);
    if (e.k === "shot") this.me?.glimpse(e, e.arm, e.shop);
    if (e.k === "boom" && this.me?.shop === e.shop) {
      const { x, y, h, size = BOOM } = e;
      this.shells.over(x, y, 5);
      super.show({ kind: "blast", x, y, h, size });
      if (size < BOOM) super.show({ kind: "party", x, y, h, size });
      if (this.friendlyFire || e.by === myself) this.me.blasted(x, y, size, null, e.shop);
      if (e.by === myself) this.me.quake(x, y, size);
    }
    if (e.k !== "see" || (e.by !== undefined && e.by === myself)) return;
    // Through the walls of a shop nobody sees anything.
    if (e.shop !== undefined && e.shop !== this.me?.shop) return;
    const { me } = this;
    super.show(e.s);
    if (e.s.kind !== "blast" || !me) return;
    const { x, y, size } = e.s;
    const car = e.car === undefined ? undefined : this.byId.get(e.car);
    if (car) Object.assign(car, { damage: 100, fuse: -2 });
    if (car && me.hero.car === car) this.wheel = null;
    this.shells.over(x, y, 8);
    // The rocket of a friend, while friendly fire is off.
    if (e.of !== undefined && e.of !== myself && !this.friendlyFire) return;
    me.blasted(x, y, size, car ?? null);
    // Only this page moves the car they drive, so only here the blast can throw it.
    const own = me.hero.car;
    if (own && own !== car && hasHeft(own)) blast(own, x, y, size);
  }

  /** Somebody in a shop was hit. Who did it saw it already, but not when several blows count as one. */
  private within(e: Extract<TownEvent, { k: "inside" }>, myself: string | null) {
    if (e.by === myself && !e.down) return;
    // Also for a shop they only walk past, or are not even close to: when they come in, the same people lie there.
    const { me } = this;
    if (e.down && e.hurts) this.remembers(e.shop, e.n);
    for (const place of me ? [...me.shops.values(), ...me.halls] : []) {
      if (place.id !== e.shop) continue;
      if (place === me?.company || place === me?.hole) {
        // The people there know who it was, also when that is somebody on another page.
        const foe = e.by === myself ? me.foeIn(place) : me.rivalIn(place, e.by);
        this.brawled(place, e.n, e.down, e, foe);
      } else if (e.down) place.floor(e.n, e.vx, e.vy, e.hurts, false);
    }
  }

  // --- Where everything is, for one picture ---

  /** Everything that was in the last message before this moment. The rest is gone. */
  private place(now: number) {
    const passed = Number.isNaN(this.shownAt) ? 0 : Math.min(0.1, Math.max(0, now - this.shownAt));
    this.shownAt = now;
    let known = Number.NEGATIVE_INFINITY;
    for (const t of this.heard) if (t <= now) known = t;
    const { flow } = this;
    flow.bodies = [];
    flow.riders.clear();
    for (const [id, p] of this.puppets) {
      const last = p.track.last;
      if (!last || last.t < known) this.puppets.delete(id);
      else if (!flow.took.has(id)) this.drives(p, now);
    }
    flow.people.walkers = [];
    for (const [id, w] of this.folk) {
      const last = w.track.last;
      if ((!last || last.t < known) && w.own < now) this.folk.delete(id);
      else {
        this.walks(w, now, passed);
        flow.people.walkers.push(w);
      }
    }
    for (const [car, f] of [...this.cars]) this.rolls(car, f, now, known);
    this.flies(passed);
    this.swings(now);
  }

  private drives(p: Puppet, now: number) {
    const at = p.track.at(now);
    if (!at) return;
    const { a, b, part } = at;
    const t = Math.min(part, 3);
    p.v = b.v;
    p.braking = b.braking;
    p.stop = b.siren ? 0 : null;
    p.h = mix(a.h, b.h, Math.min(1, t));
    if (p.service && b.line) {
      // On its own line: only how far it is counts. Over the end of a ring it begins again.
      const same = a.line?.leg === b.line.leg && Math.abs(a.line.at - b.line.at) < 60;
      p.leg = b.line.leg;
      p.s = same && a.line ? mix(a.line.at, b.line.at, t) : b.line.at;
      p.was = p.s;
      this.flow.riders.set(`${p.service.id}:${p.number}`, p);
      const [front, back] = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ];
      p.locate(p.s + 1.2, front);
      p.locate(p.s - 1.2, back);
      const len = Math.hypot(front.x - back.x, front.y - back.y) || 1;
      [p.dx, p.dy] = [(front.x - back.x) / len, (front.y - back.y) / len];
      [p.x, p.y] = [(front.x + back.x) / 2, (front.y + back.y) / 2];
      [p.fx, p.fy] = [p.x, p.y];
    } else {
      const long = Math.max(0.01, b.t - a.t);
      const dir = mixTurn(a.dir, b.dir, Math.min(1, t));
      const way = (s: NearBody) => [Math.cos(s.dir) * s.v, Math.sin(s.dir) * s.v] as const;
      const [[ax, ay], [bx, by]] = [way(a), way(b)];
      p.fx = curve(a.x, ax, b.x, bx, t, long);
      p.fy = curve(a.y, ay, b.y, by, t, long);
      [p.dx, p.dy, p.s, p.was] = [Math.cos(dir), Math.sin(dir), 0, 0];
      p.tail = mixTurn(a.tail, b.tail, Math.min(1, t));
      const middle = { x: 0, y: 0 };
      p.locate(0, middle);
      [p.x, p.y] = [middle.x, middle.y];
    }
    this.flow.bodies.push(p);
  }

  /** What a message said about something, on the deck of a ferry as it lies now: see `Ferries.sailed`. */
  private afloat<S extends Told>(s: S, now: number): S {
    return this.flow.ferries.sailed(s, this.ships.clock ?? now);
  }
  private walks(w: Shown, now: number, passed: number) {
    const at = w.track.at(now);
    if (!at) return;
    const { part } = at;
    const [a, b] = [at.a, at.b].map((s) => {
      const { x, y, dir } = this.afloat({ t: s.t, x: s.x, y: s.y, h: s.low, dir: s.dir }, now);
      return { ...s, x, y, dir };
    }) as [typeof at.a, typeof at.b];
    if (w.own > now && b.state !== "fly" && b.state !== "lie") {
      // Hit a moment ago, and the owner's device does not know it yet.
      this.flow.people.glide(w, passed);
      w.z = Math.max(0, w.z + w.vz * passed);
      w.vz -= 9.8 * passed;
      [w.px, w.py, w.pz] = [w.x, w.y, w.z];
      return;
    }
    const t = Math.min(part, 2);
    const inside = Math.min(1, t);
    const dir = mixTurn(a.dir, b.dir, inside);
    [w.x, w.y] = [mix(a.x, b.x, t), mix(a.y, b.y, t)];
    // Their ragdoll goes along at this speed.
    const long = Math.max(0.01, b.t - a.t);
    [w.vx, w.vy] = [(b.x - a.x) / long, (b.y - a.y) / long];
    [w.dx, w.dy, w.v] = [Math.cos(dir), Math.sin(dir), b.v];
    [w.z, w.low, w.hurt] = [mix(a.z, b.z, inside), mix(a.low, b.low, inside), b.hurt];
    [w.px, w.py, w.pz] = [w.x, w.y, w.z];
    if (b.state === "fight" && b.hurt !== (w.swings % 2 === 1)) {
      // Not the first time they are seen like that: only another one is a blow.
      if (w.state === "fight") w.swungAt = now;
      w.swings++;
    }
    w.kneels = b.state === "kneel";
    w.state = b.state === "kneel" ? "work" : b.state;
    w.steps += b.v * passed;
    if (b.burns) this.mess.ignite(w, 0.3);
  }

  private rolls(car: Loose, f: Followed, now: number, known: number) {
    if (f.give.hard > 0 && this.now - f.pushed >= PUSH) this.passOn(car, f);
    if (this.me?.hero.car === car || f.own > now || this.dealers.has(car)) return;
    if (this.me?.holds(car)) return;
    const last = f.track.last;
    if (!last || (last.t < known && f.id > 0)) {
      if (f.id > 0 || now - f.made > PATIENCE) this.remove(car);
      return;
    }
    const at = f.track.at(now);
    if (!at) return;
    const { part } = at;
    const [a, b] = [this.afloat(at.a, now), this.afloat(at.b, now)];
    const t = Math.min(part, 2.5);
    const inside = Math.min(1, t);
    const long = Math.max(0.01, b.t - a.t);
    const [x, y] = [curve(a.x, a.vx, b.x, b.vx, t, long), curve(a.y, a.vy, b.y, b.vy, t, long)];
    const dir = mixTurn(a.dir, b.dir, inside);
    if (f.own !== Number.NEGATIVE_INFINITY) {
      // It moved by itself until now. From there it slides into the other version.
      f.off = { x: car.x - x, y: car.y - y, dir: mixTurn(dir, car.dir, 1) - dir };
      [f.since, f.own] = [now, Number.NEGATIVE_INFINITY];
    }
    const left = Math.max(0, 1 - (now - f.since) / BLEND) ** 2;
    car.x = x + f.off.x * left;
    car.y = y + f.off.y * left;
    car.dir = dir + f.off.dir * left;
    [car.vx, car.vy] = [mix(a.vx, b.vx, inside), mix(a.vy, b.vy, inside)];
    [car.spin, car.h] = [b.spin, mix(a.h, b.h, inside)];
    car.arm = b.arm === null ? undefined : turnTo(0, mixTurn(a.arm ?? b.arm, b.arm, inside));
    const tilt = tiltBetween([a.tilt, a.dir], [b.tilt, b.dir], inside);
    if (tilt) giveHeft(car, tilt);
    else car.heft = null;
    if (car.trailer && a.trailer && b.trailer) {
      const { trailer } = car;
      trailer.x = mix(a.trailer.x, b.trailer.x, inside) + f.off.x * left;
      trailer.y = mix(a.trailer.y, b.trailer.y, inside) + f.off.y * left;
      trailer.dir = mixTurn(a.trailer.dir, b.trailer.dir, inside);
    }
  }

  // --- What the player does: here at once, and as a report to the owner's device ---

  private followed(own: number): Followed {
    const off = { x: 0, y: 0, dir: 0 };
    const track = new Track<Sample & NearCar>();
    const since = Number.NEGATIVE_INFINITY;
    const made = Number.isNaN(this.shownAt) ? 0 : this.shownAt;
    const nobody = { driver: null, along: 0, held: false, police: null };
    const blows = {
      pushed: -9,
      rammed: -9,
      told: -9,
      warned: -9,
      reeled: -9,
      give: { ...NOTHING },
    };
    return { id: 0, track, own, since, off, was: 0, made, ...blows, ...nobody };
  }
  /** The loose car with this number in the town. */
  override numbered(id: number): Loose | null {
    return this.byId.get(id) ?? null;
  }
  /** What a loose car was before, as a hash of its name in the town. 0: nothing, or not known. */
  wasOf(car: Loose): number {
    return (car.from ? hashText(car.from) : this.cars.get(car)?.was) ?? 0;
  }
  /** From now on it moves by itself for so many seconds. */
  private hand(f: Followed, seconds: number) {
    f.own = this.shownAt + seconds;
  }

  override free(...args: Parameters<Town["free"]>): Loose {
    const car = super.free(...args);
    this.cars.set(car, this.followed(this.shownAt + OWN));
    return car;
  }
  override remove(car: Loose) {
    super.remove(car);
    const f = this.cars.get(car);
    if (f) this.byId.delete(f.id);
    this.cars.delete(car);
  }
  override driverOf(car: Loose): Guest | null {
    if (this.me?.hero.car === car) return this.me;
    const f = this.cars.get(car);
    return f && f.driver !== null ? STRANGER : null;
  }
  /** Only their own. That of a friend is put on its spot once in a picture, and goes along with the deck in every step of it. */
  override tellsWhere(car: Loose): boolean {
    return this.me?.hero.car === car;
  }
  override hasPassenger(car: Loose): boolean {
    return super.hasPassenger(car) || (this.cars.get(car)?.along ?? 0) > 0;
  }
  override hasSeat(car: Loose): boolean {
    const { driver = null, along = 0, police = null } = this.cars.get(car) ?? {};
    // Through the hatch of a tank they get in anyway.
    if (police && !isTank(car)) return false;
    if (this.locked > 0 && this.cars.get(car)?.id === this.locked) return false;
    return along + (driver === null ? 0 : 1) < seatsIn(car.vehicle);
  }
  override crewed(car: Loose): boolean {
    return (this.cars.get(car)?.police ?? null) !== null;
  }
  override hasSiren(car: Loose): boolean {
    return this.cars.get(car)?.police === "on";
  }
  override holdsOthers(car: Loose, than: Guest): boolean {
    if (carOf(than.hero) === car) return false;
    const { driver = null, along = 0 } = this.cars.get(car) ?? {};
    return driver !== null || along > 0;
  }
  override rideAlong(who: Guest, car: Loose) {
    this.returns = false;
    super.rideAlong(who, car);
    this.beside = car;
    this.joined = this.send(["along", this.refTo(car)]);
  }
  override isHeld(car: Loose): boolean {
    return super.isHeld(car) || (this.cars.get(car)?.held ?? false);
  }
  override refOf(b: Body): string {
    return `b:${b.id}`;
  }
  override unpark(k: Kerb): Loose {
    this.send(["pull", k.key]);
    return super.unpark(k);
  }
  /** Not with a "pull": then the wind would take it along. */
  override boards(k: Kerb): Loose {
    this.send(["boards", k.key]);
    const boat = super.unpark(k);
    boat.moor = { x: boat.x, y: boat.y, rope: 0 };
    return boat;
  }
  override unstack(k: Kerb): Loose {
    this.send(["pull", k.key]);
    return super.unstack(k);
  }
  override outOfTraffic(b: Body): Loose | null {
    // A lorry with a trailer is measured from the middle of the whole, as in the real traffic.
    const car = super.outOfTraffic(b);
    if (car) {
      this.send(["pull", car.from]);
      // Who sits in it, only the owner's device knows.
      car.aboard = [];
    }
    return car;
  }
  /** How much it took so far, only the owner's device knows. */
  override batter(b: Body, much: number) {
    if (much > 0) this.send(["batter", this.refOf(b), much]);
  }
  override offField(r: Rounder): Loose {
    this.send(["pull", `field:${r.id}`]);
    const car = super.offField(r);
    car.aboard = [];
    return car;
  }
  override offRound(r: Rounder): Loose {
    this.send(["pull", `field:${r.id}`]);
    const car = super.offRound(r);
    // Who steers it, only the owner's device knows.
    car.aboard = [];
    this.ships.letGo(car);
    return car;
  }
  override offLine(n: number): Loose {
    this.send(["pull", `ferry:${n}`]);
    const car = super.offLine(n);
    car.aboard = [];
    return car;
  }
  override cameFrom(car: Loose, name: string): boolean {
    return super.cameFrom(car, name) || this.wasOf(car) === hashText(name);
  }
  override outOfYard(h: Hauler): Loose {
    this.send(["pull", `yard:${h.id}`]);
    const car = super.outOfYard(h);
    car.aboard = [];
    return car;
  }
  override letOut(): null {
    return null;
  }
  override board(who: Guest, car: Loose) {
    this.returns = false;
    this.boarded = this.send(["in", this.refTo(car)]);
    // Nobody tells this page what it did itself, so it shows here at once who jumps off a boat.
    this.allJump(car);
    if (isBoat(car) && car.driven && !this.crewed(car)) {
      const { x, y, dry } = ashore(car, this.ground, () => true);
      if (!dry) this.flash("plunge", x, y, SWIMS + car.dice);
    }
    [car.idle, car.wild, car.by, car.driven] = [0, false, who, false];
    this.wheel = car;
  }
  override meet(a: Loose, b: Loose, hurt: (hard: number, other: number) => void) {
    const { x, y, dir, vx, vy, spin } = a;
    const other = { x: b.x, y: b.y, dir: b.dir, vx: b.vx, vy: b.vy, spin: b.spin };
    let hard = 0;
    super.meet(a, b, (much, other) => {
      hard = much;
      hurt(much, other);
    });
    const f = this.cars.get(b);
    if (hard <= 0 || !f || this.me?.hero.car !== a) return;
    if (f.driver !== null) {
      // They felt this blow already, when the other page said so. Here it only comes into sight now, and all it
      // still does is keep the two apart.
      const known = this.now - f.warned < IN_SIGHT;
      if (hard >= RAMS && known) Object.assign(a, { vx, vy, spin });
      // What another player drives also reels for a moment. Otherwise it would drive on right through them, until
      // the news comes that it was hit.
      if (hard >= RAMS && !known) f.rammed = this.now;
      // As long as they touch it keeps what it got. Back at the speed it had, it would get the same push twice.
      // A lorry hardly feels it. It drives on, so here it goes on following whoever drives it.
      const thrown = Math.hypot(b.vx - other.vx, b.vy - other.vy);
      const reels = f.own > this.shownAt;
      if (!reels) f.reeled = this.now;
      const light = reels || thrown > THROWN * Math.hypot(other.vx, other.vy);
      if (light && this.now - f.reeled < LONGEST) this.hand(f, REELS);
      // They are the one who is pushed. What that does to the other, the other page says. A real blow is always
      // news, whoever pushed until now.
      if (this.now - f.told < ONE_BLOW && (known || hard < RAMS)) return;
      const { give } = f;
      give.dvx += b.vx - other.vx;
      give.dvy += b.vy - other.vy;
      give.dspin += b.spin - other.spin;
      give.hard = Math.max(give.hard, hard);
      if (hard >= 3) this.passOn(b, f);
      return;
    }
    this.hand(f, OWN);
    const again = this.now - f.pushed;
    if (again < PUSH && hard < 3) return;
    f.pushed = this.now;
    const turned = (d: number) => d % (Math.PI * 200);
    const { x: ox, y: oy, vx: ovx, vy: ovy, spin: ospin } = other;
    this.send([
      ...(["hit", this.refTo(b), x, y, turned(dir), vx, vy, spin] as const),
      // This page is a bit behind the town, so there the other one is further on already. The town does it over
      // with both where they were here, at that moment.
      ...([this.shownAt, ox, oy, turned(other.dir), ovx, ovy, ospin] as const),
    ]);
  }
  /** Tells what their car did to one that another player drives. A long push goes in small pieces. */
  private passOn(car: Loose, f: Followed) {
    const { dvx, dvy, dspin, hard } = f.give;
    f.pushed = this.now;
    f.give = { ...NOTHING };
    if (Math.hypot(dvx, dvy) + Math.abs(dspin) < 0.05) return;
    this.send(["ram", this.refTo(car), dvx, dvy, dspin, hard]);
  }
  override reels(car: Loose): boolean {
    const f = this.cars.get(car);
    return f !== undefined && f.driver !== null && f.own > this.shownAt;
  }
  /** On the page of another player they were hit. When they did not feel it here, they do now. */
  private felt({ car, dvx, dvy, dspin, hard }: Extract<TownEvent, { k: "ram" }>) {
    const { me } = this;
    const own = me?.hero.car;
    const other = this.byId.get(car);
    const f = other && this.cars.get(other);
    if (!me || !own || !f || this.now - f.rammed < ONE_BLOW) return;
    // Only a real blow, so not every piece of a long push.
    if (hard >= RAMS) f.warned = this.now;
    f.told = this.now;
    f.give = { ...NOTHING };
    Object.assign(own, { vx: own.vx + dvx, vy: own.vy + dvy, spin: own.spin + dspin });
    crashTips(own, dvx, dvy);
    if (own.float && isBoat(other)) knocked(own.float, hard, other.mass / (own.mass + other.mass));
    me.rammed(hard);
  }
  override runDown(
    w: Walker,
    vx: number,
    vy: number,
    by: Guest | null,
    blow: boolean | null = null,
  ): boolean {
    const counts = super.runDown(w, vx, vy, by, blow);
    if (w.state === "fly" && w instanceof Shown && w.own < this.shownAt) {
      this.send(["run", w.id, vx, vy, blow]);
      w.own = this.shownAt + 1;
    }
    return counts;
  }
  override knockDown(w: Walker, vx: number, vy: number, soft: boolean): boolean {
    const fell = super.knockDown(w, vx, vy, soft);
    if (fell && w instanceof Shown) {
      this.send(["push", w.id, vx, vy, soft]);
      w.own = this.shownAt + 1;
    }
    return fell;
  }
  /** One that knocks somebody over does so at once. How many smaller ones they had, only the town knows. */
  override punch(
    w: Walker,
    much: number,
    vx: number,
    vy: number,
    by: Guest | null,
    hurts: boolean,
  ): boolean {
    if (w.state === "fly" || w.state === "lie") return false;
    if (much * paddingOf(w.kind.name) >= 100) {
      this.runDown(w, vx, vy, by, hurts);
      return true;
    }
    this.send(["punch", w.id, much, vx, vy, hurts]);
    this.unleash(w, vx, vy);
    this.nick(w.x, w.y, vx, vy, w.low);
    return false;
  }
  override dent(car: Loose, much: number, vx: number, vy: number, by: Guest | null) {
    if (this.spares(car, by)) return;
    super.dent(car, much, vx, vy, by);
    this.send(["dent", this.refTo(car), much, vx, vy]);
  }
  /** Who sits in a car only the town knows. The line is seen from the car, because that drove on in the meantime. */
  override shootsInto(car: Loose, lines: readonly ShotLine[], by: Guest | null) {
    if (this.spares(car, by)) return;
    const all = lines.slice(0, MOST_LINES).flatMap(({ a, b, way }) => [a, b, way]);
    this.send(["seat", this.refTo(car), all.map((v) => Math.round(v * 100) / 100)]);
  }
  /** The town counts the shots of everybody, and lets people run. */
  override bang() {}
  /** Here it only flies. What it does comes from the owner's device. */
  override launch(by: Guest, arm: number, from: Muzzle, far: number, out = false) {
    super.launch(by, arm, from, far, out);
    const { x, y, h, dir } = from;
    this.send(["launch", arm, x, y, h, dir, far]);
  }
  /** One that floors them does so at once. How many smaller ones they had, only the town knows. */
  override brawl(place: Company, n: number, much: number, blow: Shove, by: Guest) {
    const p = place.people[n];
    if (!p || p.down > 0) return;
    by.offends?.(place, n);
    const { vx, vy, hurts, burns } = blow;
    this.send(["inside", place.id, n, much, vx, vy, hurts, burns, p.look.kind.name]);
    this.brawled(place, n, much >= 100, blow, by.foeIn?.(place));
  }
  /** Only this page knows that, and only the town can let them walk on over the street. */
  override leaves(_by: Guest, place: Inside, { door, who, trip, haste }: Leaver) {
    const which = Number.isFinite(trip) ? trip : 0;
    this.send(["leaves", place.id, door, who, which, HASTES.indexOf(haste)]);
  }
  /** What this page set on fire a moment ago. Once is enough for the town. */
  private readonly lit = new Map<unknown, number>();
  private once(what: unknown): boolean {
    if ((this.lit.get(what) ?? Number.NEGATIVE_INFINITY) > this.now - 2) return false;
    if (this.lit.size > 60) this.lit.clear();
    this.lit.set(what, this.now);
    return true;
  }
  override torch(w: Walker, dx: number, dy: number, _by: Guest | null) {
    if (!this.once(w)) return;
    this.mess.ignite(w, 0.6);
    this.send(["torch", w.id, dx, dy]);
  }
  override light(tree: Kerb) {
    if (this.once(tree.key)) this.send(["light", tree.key]);
  }
  private kindled = Number.NEGATIVE_INFINITY;
  override kindles(x: number, y: number) {
    // A flamethrower does that ten times a second.
    if (this.now - this.kindled < 0.25) return;
    this.kindled = this.now;
    this.send(["kindle", x, y]);
  }
  override scald(friend: string, much: number) {
    this.send(["scald", friend, much]);
  }
  override strike(friend: string, much: number, vx: number, vy: number) {
    this.send(["strike", friend, much, vx, vy]);
  }
  override shove(car: Loose, vx: number, vy: number, by: Guest | null) {
    super.shove(car, vx, vy, by);
    this.send(["shove", this.refTo(car), vx, vy]);
    const f = this.cars.get(car);
    if (f) this.hand(f, OWN);
  }
  override smash(k: Kerb, vx: number, vy: number) {
    super.smash(k, vx, vy);
    this.send(["smash", k.key, vx, vy]);
  }
  override trample(c: Cart, vx: number, vy: number) {
    super.trample(c, vx, vy);
    this.send(["cart", c.key, vx, vy]);
  }
  override tearDown(key: string, x: number, y: number, vx: number, vy: number, made: string) {
    super.tearDown(key, x, y, vx, vy, made);
    // Where the shop windows and the walls of a closed building are, the owner's device does not look.
    if (homeOf(key)) this.send(["glass", key, x, y, vx, vy]);
    else this.send(["panel", key, vx, vy]);
  }
  override splinter(p: Plank, vx: number, vy: number, by: Guest | null) {
    if (this.stands.taken.has(p.key) && !this.rafts.of(p.key)) return;
    super.splinter(p, vx, vy, by);
    this.send(["panel", p.key, vx, vy]);
  }
  /** What nothing holds to the land any more, and what falls apart in two, the owner's device says. */
  override hangsLoose() {}
  override comesOff(key: string) {
    this.rafts.of(key)?.planks.delete(key);
  }
  /** A wreck that goes down does that here as well, all of them in `step`. When it is gone the owner's device says. */
  override goesUnder() {}
  /** What is in it the owner's device says. */
  override unboxes(_by: Guest, box: Loose) {
    if (this.once(`box:${this.refTo(box)}`)) this.send(["unbox", this.refTo(box)]);
  }
  /** When this page heard of each patch of oil last. */
  private readonly oiled = new WeakMap<Patch, number>();
  /** Oil on the sea. It gets wider and burns on here by itself, but the owner's device says where it lies and what burns. */
  private slicks(news: readonly NearOil[]) {
    const { oil } = this.spills;
    for (const { id, ...own } of news) {
      const old = oil.all.find((p) => p.id === id);
      const patch: Patch = old ?? { id, stamp: 0, by: null, ...own };
      // Nothing jumps because a message was a bit late.
      const lit = own.lit < 0 ? own.lit : Math.max(patch.lit, own.lit);
      if (old) Object.assign(old, { ...own, lit, old: Math.max(old.old, own.old) });
      else oil.all.push(patch);
      this.oiled.set(patch, this.now);
    }
    const heard = (p: Patch) => this.now - (this.oiled.get(p) ?? 0) < FORGETS_OIL;
    if (!oil.all.every(heard)) oil.all.splice(0, oil.all.length, ...oil.all.filter(heard));
  }
  /** Where the owner's device has each part of a pier that floats. */
  private readonly floats = new Map<Raft, NearRaft>();
  /** News about those that are close. A device that took over counts from the start again, so what was here before is made again. */
  private adrift(all: readonly NearRaft[] | null) {
    if (!all) return;
    const { rafts, floats } = this;
    for (const news of all) {
      const { id, look, vx, vy, spin } = news;
      let raft = rafts.all.find((r) => r.id === id);
      if (look && (!raft || raft.stamp !== look.stamp || !floats.has(raft))) {
        const { planks } = this.ground;
        const part = look.keys.map((key) => planks.of(key)).filter((p) => p !== undefined);
        if (part.length === 0) continue;
        raft = rafts.comes(id, look.stamp, part, news);
      }
      if (!raft) continue;
      Object.assign(raft, { vx, vy, spin });
      floats.set(raft, { ...news });
    }
    for (const raft of floats.keys()) if (!rafts.all.includes(raft)) floats.delete(raft);
    // Close by they hear of all of them, so one that is not in there fell apart.
    const { x, y } = this.me?.focus() ?? { x: Infinity, y: Infinity };
    if (all.length >= 8) return;
    for (const raft of [...floats.keys()]) {
      if (all.some((o) => o.id === raft.id) || Math.hypot(raft.x - x, raft.y - y) > 150) continue;
      rafts.drop(raft);
      floats.delete(raft);
    }
  }
  /** They go on as they were told, and slowly to where they really are. */
  floatOn() {
    for (const [raft, at] of this.floats) {
      [at.x, at.y, at.dir] = [at.x + at.vx * STEP, at.y + at.vy * STEP, at.dir + at.spin * STEP];
      const was = { x: raft.x, y: raft.y, dir: raft.dir };
      const things = [...this.mess.stains, ...this.shells.pools, ...this.supplies.all];
      const isOn = (x: number, y: number, h: number) => Math.abs(h) < 0.6 && !!raft.at(x, y);
      const on = things.filter((o) => isOn(o.x, o.y, o.h));
      const k = 0.06;
      // First who lies on it, and only then it moves.
      this.dolls.rides(isOn, (bodies) => {
        raft.place({
          x: raft.x + (at.x - raft.x) * k,
          y: raft.y + (at.y - raft.y) * k,
          dir: raft.dir + turnTo(raft.dir, at.dir) * k,
        });
        raft.carry(was, [...on, ...bodies]);
        return raft.dir - was.dir;
      });
    }
  }
  /** What is below a car that comes down from a crane, the owner's device says. */
  override crush() {}
  override uncouple(car: Loose): boolean {
    if (!car.trailer || Math.hypot(car.vx, car.vy) > 2) return false;
    this.send(["drop"]);
    car.trailer = null;
    return true;
  }
  override couple(car: Loose) {
    const before = [...this.trailers];
    super.couple(car);
    const taken = before.find((t) => !this.trailers.includes(t));
    if (taken) this.send(["hook", taken.id]);
  }
  override sell(car: Loose, pad: Pad): number | null {
    const price = super.sell(car, pad);
    if (price !== null) this.paid = this.send(["sell"]);
    return price;
  }
  /** It is off the ground at once. How much is on the truck now the owner's device says. */
  override loadsUp(_by: Guest, k: Kerb, car: Loose): boolean {
    if (!this.once(k.key)) return false;
    this.stands.take(k.key, k.x, k.y);
    this.send(["stock", k.key, this.refTo(car)]);
    return true;
  }
  override unloads(car: Loose, pad: Pad): number | null {
    const price = super.unloads(car, pad);
    if (price !== null) this.paid = this.send(["sell"]);
    return price;
  }
  /** The hoses of the fire brigade, on the floor this player looks at. */
  private lines: Near["hoses"] = [];
  override hosesFor(): Near["hoses"] {
    return this.lines;
  }
  /** Only the town says who has flat tyres. */
  override spikes() {}
  /** The police helicopter as this page shows it, and as the town said last. It flies there softly. */
  private air: Flying | null = null;
  private told: Flying | null = null;
  override get flying(): Flying | null {
    return this.air;
  }
  private flies(passed: number) {
    const { told } = this;
    if (!told || !this.air || Math.hypot(told.x - this.air.x, told.y - this.air.y) > 40) {
      this.air = told && { ...told };
      return;
    }
    const { air } = this;
    const k = 1 - Math.exp(-passed * 9);
    const soft = (key: "x" | "y" | "h" | "lx" | "ly" | "gx" | "gy") => {
      air[key] += (told[key] - air[key]) * k;
    };
    for (const key of ["x", "y", "h", "lx", "ly"] as const) soft(key);
    air.dir = mixTurn(air.dir, told.dir, k);
    // The spot of its gun begins somewhere else every time.
    if (air.gun === "off") [air.gx, air.gy] = [told.gx, told.gy];
    else for (const key of ["gx", "gy"] as const) soft(key);
    const { sees, falls, whole, army, gun } = told;
    Object.assign(air, { sees, falls, whole, army, gun });
  }
  override hitAir(much: number) {
    if (this.air) this.flash("glass", this.air.x, this.air.y);
    this.send(["air", Math.min(100, much)]);
  }
  override mend(car: Loose) {
    super.mend(car);
    this.send(["mend", this.refTo(car)]);
  }
  override pay(price: number) {
    this.paid = this.send(["pay", Math.min(1e7, Math.round(price))]);
  }
  override spends(price: number) {
    this.send(["spend", Math.min(1e7, Math.round(price))]);
  }
  override betters(id: UpId, step: number): boolean {
    this.send(["better", UPS.indexOf(id), step]);
    return true;
  }
  override deals(place: number, { what, stock }: Deal) {
    this.send(["garage", place, DEALS.indexOf(what), stock]);
  }
  override lose(much: number) {
    this.paid = this.send(["lose", Math.min(1e7, Math.round(much))]);
  }
  /** The bill of that life comes back a moment later. */
  override ends(how: End) {
    this.send(["end", ENDS.indexOf(how)]);
  }
  /** What they did in all their lives, as it was when they asked last. Null: they did not, or it is on its way. */
  stats: Stats | null = null;
  asksStats() {
    this.send(["stats"]);
  }
  override deposit() {
    this.paid = this.send(["bank"]);
  }
  /** Bags they picked up here, and the report of it. Until the town knows that they still come in. */
  private readonly grabbed = new Map<number, number>();
  /** All bags there are, as the town said last. */
  private sacks: Near["bags"] = [];
  override get bags(): Near["bags"] {
    return this.sacks;
  }
  override leaveBag(_who: Guest, _much: number, x: number, y: number, lost = false) {
    this.paid = this.send(["bag", x, y, lost]);
  }
  /** What is in it the town says a moment later. */
  override grab(_who: Guest, bag: Drop) {
    const { all } = this.supplies;
    all.splice(0, all.length, ...all.filter((d) => d !== bag));
    this.grabbed.set(bag.id, this.send(["grab", bag.id]));
  }
  override rob(friend: string) {
    this.send(["rob", friend]);
  }
  override yields() {
    this.send(["yield"]);
  }
  /** How strong the police of this world are. The page says so: here nobody thinks about them. */
  strength: Strength = "off";
  override forces(): Strength {
    return this.strength;
  }
  override suspects(_who: Guest, heat: number) {
    this.send(["wanted", heat]);
  }
  override caught() {
    this.send(["caught"]);
  }
  override respray(car: Loose, colour: Loose["colour"]) {
    super.respray(car, colour);
    this.send(["paint", this.refTo(car), colour]);
  }

  // --- A job for the whole group ---

  private job: JobSight | null = null;
  private locked = 0;
  override jobOf(): JobSight | null {
    return this.job;
  }
  override jobDoes(_by: Guest, what: Does, on = true) {
    this.send(["job", DOES.indexOf(what), on]);
    // At once in their own hands. Whether that is so the owner's device says a moment later.
    if (this.job && what !== "work") {
      this.job = { ...this.job, carries: what === "take", can: "none" };
    }
  }

  // --- A boat race ---

  private race: RaceSight | null = null;
  /** When the owner's device said so. Its clock runs on here, so nobody sees it wait for the next message. */
  private raced = 0;
  override raceOf(): RaceSight | null {
    const { race } = this;
    if (!race) return null;
    const passed = this.now - this.raced;
    const runs = race.phase === "on" && !race.end;
    const time = runs ? race.time + passed : race.phase === "on" ? race.time : race.time - passed;
    return { ...race, time: Math.max(0, time) };
  }
  override moors(who: Guest, car: Loose, moor: Moor | null) {
    super.moors(who, car, moor);
    this.send(["moor", this.refTo(car), moor?.rope ?? -1, car.x, car.y]);
    // The news of now still says how it was.
    this.heldAt.set(car, this.now);
  }
  /** When this page itself tied a boat up or let it go. */
  private readonly heldAt = new WeakMap<Loose, number>();
  /** The town says how a boat is held. Where its anchor lies is about where the boat is now. */
  private holds(car: Loose, how: "tie" | "anchor" | null) {
    if (this.now - (this.heldAt.get(car) ?? Number.NEGATIVE_INFINITY) < 2) return;
    if (how === null) car.moor = null;
    else car.moor ??= { x: car.x, y: car.y, rope: how === "tie" ? 0 : ROPE };
  }
  override asksRace(_by: Guest, what: RaceAsk): boolean {
    this.send(["race", RACE_ASKS.indexOf(what)]);
    return true;
  }

  /** The owner's device opens it, and says so to everybody. */
  override liftGate(_by: Guest | null, unit: Unit) {
    this.send(["gate", shopId(hashText(unit.key))]);
  }
  override holdsUp(_by: Guest, floor: Unit, stall: number) {
    this.send(["holdup", shopId(hashText(floor.key)), stall]);
  }
  override letsTillGo(_by: Guest, part: number) {
    this.send(["till", Math.round(Math.min(1, part) * 100)]);
  }
  override opensRoom(_by: Guest, floor: Unit, number: number, kicked: boolean) {
    this.send(["door", shopId(hashText(floor.key)), number, kicked]);
  }
  override searchesRoom(_by: Guest, floor: Unit, number: number) {
    this.send(["search", shopId(hashText(floor.key)), number]);
  }

  // --- In a casino ---

  /** How it stands where they play, and the report with which they sat down: what came before that is old. */
  private table: TableView | null = null;
  private sat = 0;
  override sitDown(_by: Guest, { place, stool }: Sits) {
    this.table = null;
    this.sat = this.send(["sit", this.me?.shop ?? 0, place.n, stool]);
  }
  override standUp() {
    this.table = null;
    this.paid = this.send(["rise"]);
  }
  /** The owner's device draws what comes of it. Here the money goes at once. */
  override bets(_by: Guest, what: number, much: number) {
    this.me?.spends(much);
    this.paid = this.send(["bet", what, much]);
  }
  override throwsDice(_by: Guest, n: number, hand: readonly number[]) {
    this.send(["dice", n, hand]);
  }
  override tableOf(): TableView | null {
    return this.table;
  }
  private eyes: Watched | null = null;
  private shutFor: readonly number[] = [];
  override watched(): Watched | null {
    return this.eyes;
  }
  override barred(): readonly number[] {
    return this.shutFor;
  }
  override cough() {
    this.send(["cough"]);
    // It takes a moment until that comes back, and nobody coughs twice.
    if (this.eyes) this.eyes = { ...this.eyes, told: true };
  }
  override helpUp(friend: string) {
    this.send(["help", friend]);
  }
  override dress(...[top, hair, legs]: Parameters<Town["dress"]>) {
    this.send(["look", top, hair, legs]);
  }
  override spray(car: Loose): Jet {
    return this.jetOf(car);
  }
  /** The money itself comes from the owner's device. Here it only flies up. */
  override earn(_who: Guest | null, much: number, x: number, y: number) {
    this.flash("money", x, y, much);
  }
  /** How much it is the owner's device says: only there is a combo. See `gain` in `wire.ts`. */
  override harms(_who: Guest | null, _hits: unknown, x: number, y: number) {
    this.flash("money", x, y);
  }
  override jumped(_by: Guest, seconds: number) {
    this.send(["jump", Math.min(100, Math.round(seconds * 10))]);
  }

  /** One step for what moves by itself here: see `pagesystems.ts`. All the rest is placed once for every picture. */
  override step() {
    for (const go of FOLLOWS) go(this);
  }
  /** Whether they are still in the car that they drove after the last step. */
  leftWheel() {
    const car = this.me?.hero.car ?? null;
    if (this.wheel && this.wheel !== car) this.left(this.wheel);
    this.wheel = car;
  }
  /** The same for the seat beside somebody who drives. */
  leftSeat() {
    const { car = null, rides = null } = this.me?.hero ?? {};
    // Taking the wheel is a report of its own.
    if (this.beside && !rides && this.beside !== car) this.joined = this.send(["off"]);
    this.beside = rides;
  }
  /** The same for what hangs on their hook or lies on their forks. */
  letsDown() {
    const holds = this.me?.machines.holds ?? null;
    const had = this.had && this.cars.get(this.had);
    if (this.had !== holds && had) {
      // They let it go. It falls here at once, and in the town a moment later.
      had.held = false;
      this.hand(had, FALLS);
    }
    this.had = holds;
  }
  /** What moves by itself here for a moment, until it slides into what the owner's device says. */
  rollsOn() {
    const car = this.me?.hero.car ?? null;
    for (const [c, f] of [...this.cars]) {
      if (c !== car && f.own > this.shownAt && !this.isHeld(c)) this.roll(c);
    }
  }
  /** What was to be seen for a moment is over. */
  fades() {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      if (e && this.now - e.since > lastsFor(e)) this.effects.splice(i, 1);
    }
  }
  /** What was on their hook or their forks after the last step. */
  private had: Loose | null = null;
  /** They are not in this car any more: from here on the owner's device lets it roll out. */
  private left(car: Loose) {
    this.leave(car);
    // What it runs into without a driver is for the owner's device to say.
    car.wild = false;
    const f = this.cars.get(car);
    if (f) this.hand(f, OWN);
  }
  /** Says that nobody drives it any more, and how it is now. */
  private leave(car: Loose) {
    const { x, y, dir, vx, vy, spin, h, damage, wild } = car;
    const at = [x, y, dir % (Math.PI * 200), vx, vy, spin] as const;
    this.outed = this.send(["out", ...at, h, Math.min(100, damage), wild]);
  }
}

/** What somebody looks like from outside. */
export function poseOf(w: World): Pose["state"] {
  const { hero, travels } = w;
  if (hero.car) return "drive";
  if (hero.rides) return "along";
  if (w.machines.run) return "crane";
  // While they still fly they cannot be helped.
  const moves = hero.z > 0 || hero.vz > 0 || Math.hypot(hero.vx, hero.vy) > 2;
  if (w.vitals.condition === "down" && !moves) return "down";
  if (w.arrested && !moves) return "caught";
  if (travels?.now) return travels.now.kind;
  if (w.tending) return "help";
  if (w.inBed) return w.gown === "suit" ? "bunk" : "bed";
  if (w.seat) return w.seat.place.stands ? "bets" : "plays";
  if (w.inside) return w.gown ?? (w.hauls ? "hauls" : "inside");
  if (w.binned) return "bin";
  if (w.climbPart !== null) return "climb";
  const { z, vz, down, vx, vy, flails, v, swims } = hero;
  if (z > 0 || vz > 0 || (down > 0 && Math.hypot(vx, vy) > 2)) return flails ? "flail" : "fly";
  if (down > 0) return "lie";
  if (swims) return "swim";
  if (w.hauls) return "hauls";
  return v > 5.5 ? "run" : v > 0.2 ? "walk" : "stand";
}
