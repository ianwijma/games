/**
 * One player's screen in a room: it takes what comes in, keeps the clock of the city, lets the player walk
 * around and hands everything to the drawer. No React: the board only gives it a canvas and the messages.
 */
import { copyOf } from "@games/react";
import type { RealtimeFrame } from "@games/realtime";
import { CityView } from "../draw/index";
import type { Given } from "../draw/lister";
import type { Other } from "../draw/other";
import { Slices } from "../draw/slices";
import type { Colour } from "../draw/solids";
import { speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { fromQuery } from "../map/link";
import { defaults, type Settings } from "../map/settings";
import { diceOf } from "../map/spotdice";
import type { City, Step } from "../map/types";
import { armOf, isThrown } from "../people/arms";
import { homesOf } from "../play/homes";
import type { Stats } from "../play/lives";
import { CLOSE } from "../play/nearby/close";
import { readiesTown } from "../play/ready";
import { mix, mixTurn, type Sample, Track } from "../play/track";
import { World } from "../play/world";
import { densOf } from "../shops/den";
import type { Unit } from "../shops/unit";
import { besideHome } from "./city";
import { hourAt, TICK } from "./clock";
import type { Gone, Head } from "./head";
import { Mirror } from "./mirror";
import { MirrorFlow } from "./mirror/flow";
import { tellsPage } from "./tells";
import { Tempo } from "./tempo";
import {
  type Controls,
  NEUTRAL,
  readNear,
  readSeats,
  type Seen,
  type Snapshot,
  soundsOf,
  type TownEvent,
} from "./wire";

/** One for every seat. Bright, and as different as eight colours can be. */
export const COLOURS: readonly Colour[] = [
  [240, 196, 60],
  [84, 188, 255],
  [255, 112, 92],
  [128, 224, 130],
  [220, 134, 255],
  [255, 158, 52],
  [94, 232, 214],
  [255, 158, 200],
];

/** Seconds after a shot that somebody still leans out of the window of their car. */
const LEANS = 0.7;

/** Metres round somebody in which the first picture looks for boats, at least: see `begin` in `features/boats/rules.ts`. */
const SEES = 150;
/** What the first picture of somebody who comes in there asks for: the boats round that island, and who buys what you stole. */
export function* readiesAt(town: Mirror, x: number, y: number): Generator<void> {
  const { flow, stands } = town;
  yield* flow.rounds.workAt(x - SEES, y - SEES, x + SEES, y + SEES);
  yield* town.systems.dealers.finds();
  yield;
  for (const asks of FIRST) yield void asks(town, x, y);
  // The houses, and the shops that are open and that somebody sees into.
  for (const h of flow.finder.housesIn(x - CLOSE, y - CLOSE, x + CLOSE, y + CLOSE)) {
    stands.wallsOf(h);
    yield;
    for (const u of stands.unitsOf(h)) yield void stands.roomIn(u);
  }
}
/** Small things that are worked out once for a town, or for a spot. Together they are longer than a picture. */
const FIRST: readonly ((town: Mirror, x: number, y: number) => unknown)[] = [
  ({ sea }) => sea.shelter,
  ({ systems }) => systems.jobs.givers,
  ({ waterDoors }) => waterDoors,
  ({ stands }, x, y) => stands.kerbsNear(x, y),
  ({ stands }, x, y) => stands.panelsNear(x, y),
];

interface Mate {
  track: Track<Sample & Seen>;
  steps: number;
  /** The last blow that was seen here, and when. */
  blows: number;
  since: number;
  shown: Other;
}
export type Frame = RealtimeFrame<Head, Snapshot, TownEvent>;

export class RoomPage {
  readonly view: CityView;
  world: World | null = null;
  private mirror: Mirror | null = null;
  private readonly tempo = new Tempo();
  private readonly mates = new Map<string, Mate>();
  private settings: Settings = defaults();
  /** Hours that a cheat put the clock ahead. */
  private later = 0;
  private lastTick = -1;
  private drawn = Number.NaN;
  /** Which day it was when this page last looked. Null: it is new here, or there are no days. */
  private day: number | null = null;
  /** The owner's device asks where they come in (row 306), and they said so. */
  private asks = false;
  private said = false;
  /** With Random: which city this is, for the owner's device. */
  private nr = 1;
  /** The last list of what is gone, and the one of the city before this. */
  private known: Gone["list"] | null = null;
  private past: Gone["list"] | null = null;
  /** The parts of the city that came in, and are not in the view yet. */
  private readonly comes = new Slices();
  /** Which player this is. */
  me: string | null = null;
  /** Hears everything that happens, for whoever it is, right before the town on this page does. For what the screen says about it. */
  onNews: ((news: TownEvent) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.view = new CityView(canvas);
    this.view.trafficOf = (city, rides) => new MirrorFlow(city, rides.street());
  }

  /** The settings of the map everybody plays on. After a night with Random that is another one: they leave the old one. */
  use(map: string): Settings {
    [this.world, this.mirror, this.day] = [null, null, null];
    [this.asks, this.said] = [false, false];
    this.mates.clear();
    this.past = this.known;
    this.settings = { ...defaults(), ...fromQuery(map).settings };
    this.view.look = { ...this.settings, "day-length": 0 };
    this.flashes = this.view.flashes;
    return this.settings;
  }
  /** Whether this screen shows lightning, and the light of guns and explosions. */
  get flashes(): boolean {
    return this.view.flashes;
  }
  set flashes(on: boolean) {
    this.view.flashes = on;
    this.view.look.lightning = on && this.settings.lightning === true;
  }
  /**
   * One part of the map is made, with what the helper sent along. It goes in a bit at a time, so the page stays smooth, and behind the parts
   * before it. `then` comes once it is there, and hears whether the city is whole now.
   */
  add(step: Step, given: Given | undefined, then: (whole: boolean) => void) {
    this.comes.add(this.takes(step, given), () => then(step.type === "done"));
  }
  private *takes(step: Step, given?: Given): Generator<void> {
    yield* this.view.adds(step, given);
    if (step.type !== "done") return;
    const { flow } = this.view;
    if (flow) yield* readiesTown(flow, parkedIn, diceOf);
    this.whole();
  }
  /** What is still on its way into this page is not waited for any more. */
  drop() {
    this.comes.stop();
  }
  /** A whole city at once, out of a file. */
  open(city: City) {
    this.view.addCity(city);
    this.whole();
  }
  private whole() {
    this.view.settle();
    const { flow } = this.view;
    if (flow instanceof MirrorFlow) this.mirror = new Mirror(flow, parkedIn, diceOf);
  }
  /** The code of the map this device made. */
  get code(): string | null {
    return this.mirror ? (this.view.city?.code ?? null) : null;
  }

  /** Everything that came in since the last picture. */
  hear(f: Frame) {
    const { mirror, tempo } = this;
    const head = f.game?.game;
    if (!mirror || !head || head.code === "") return;
    if (f.restored) this.forget();
    this.nr = head.dice?.nr ?? 1;
    mirror.epoch = f.game?.worldEpoch ?? 0;
    tellsPage(mirror, head, this.me ?? "");
    this.later = head.later;
    this.view.look.weather = head.sky ?? this.settings.weather ?? "clear";
    const at = (tick: number) => head.start + tick * TICK;
    // What was still on its way when they left the last city is not about this one.
    const old = (tick: number) => tick < head.since;
    const { latest } = f;
    if (latest && latest.tick !== this.lastTick && !old(latest.tick)) {
      this.lastTick = latest.tick;
      tempo.heard(at(latest.tick), latest.at / 1000);
      this.follow(at(latest.tick), readSeats(latest.snapshot.p), f.game?.seats ?? [], head);
    }
    // First a new day, and then what happened on it. The other way round that would be tidied up with yesterday.
    this.wakes(head, f.game?.seats ?? []);
    for (const { event, tick } of f.events) {
      if (old(tick)) continue;
      this.onNews?.(event);
      mirror.happened(event, this.me);
    }
    for (const n of f.near) {
      if (typeof n.d !== "string" || old(n.tick)) continue;
      try {
        const near = readNear(n.d);
        if (!this.world) {
          if (!this.isReadyAt(mirror, near.x, near.y)) continue;
          this.enter(near.x, near.y, f.game?.seats.indexOf(this.me ?? "") ?? 0, head);
        }
        this.asks = near.asks;
        mirror.hear(at(n.tick), near);
      } catch {
        // A message that is cut off. The next one is there in a moment.
      }
    }
    this.sleeps(head, f.game?.seats ?? []);
  }
  /** Whether they are in a safehouse for the night. Null: this city has none, or they are not in it yet. */
  get home(): boolean | null {
    const { world } = this;
    return world && densOf(world.flow.city).length > 0 ? world.shut !== null : null;
  }
  /** At night everybody stands in the safehouse of that day (row 397), also who comes in later and after a reload. */
  private sleeps({ run }: Head, seats: readonly string[]) {
    const { world } = this;
    if (!world || world.shut || run?.phase !== "night") return;
    const den = this.denAt(run.place);
    if (den) world.comeHome(den, Math.max(0, seats.indexOf(this.me ?? "")));
  }
  /** The safehouse with this number in `homesOf`. Not every city has one. */
  private denAt(place: number): Unit | null {
    const { world } = this;
    if (!world) return null;
    const { city } = world.flow;
    const spot = homesOf(city)[place] ?? world.hero;
    const far = ({ house: h }: Unit) => Math.hypot(h.x - spot.x, h.y - spot.y);
    return [...densOf(city)].sort((a, b) => far(a) - far(b))[0] ?? null;
  }
  /** They look at the city and still have to say where they come in. */
  get choosing(): boolean {
    return this.world !== null && this.asks && !this.said;
  }
  /** Who roams free comes in at that safehouse, inside of it: the number of it in `homesOf`. */
  begin(place: number, seat: number) {
    const { world } = this;
    const spot = world && homesOf(world.flow.city)[place];
    if (!spot) return;
    const den = this.denAt(place);
    if (den) world.comeHome(den, Math.max(0, seat), false);
    else world.arrive(...besideHome(spot, Math.max(0, seat)));
    this.said = true;
  }
  /**
   * When another day begins, they wake up in the safehouse they picked, in a city that is whole again. It goes by the number of
   * the day and not by news about it, so whoever was away at that moment does it too. As long as they vote about where,
   * it is still the day before.
   */
  private wakes({ run, home }: Head, seats: readonly string[]) {
    const { mirror, world, day } = this;
    if (!run) return;
    const now = run.phase === "wait" ? run.day - 1 : run.day;
    this.day = now;
    if (!mirror || !world || !home || day === null || now <= day) return;
    const seat = Math.max(0, seats.indexOf(this.me ?? ""));
    world.dawn(...besideHome(home, seat));
    mirror.dawn();
    const den = this.denAt(run.place);
    if (den) world.comeHome(den, seat, false);
    this.mates.clear();
  }
  /** Seconds on the clock of the city, as this screen shows it now. */
  get now(): number {
    return this.drawn;
  }
  /** What this player did in all their lives. The owner's device counts it, so it is there a moment after they asked. */
  asksStats() {
    const { mirror } = this;
    if (!mirror) return;
    mirror.stats = null;
    mirror.asksStats();
  }
  get stats(): Stats | null {
    return this.mirror?.stats ?? null;
  }
  /** Small things that went while this player was not here. */
  missed(gone: Gone) {
    this.known = gone.list;
    if (gone.list !== this.past) this.mirror?.missed(gone);
  }

  /**
   * Whether this town has what the first picture there asks for. It is worked out when they are about to come in, a bit at a time, and until
   * then they are not there: what the owner's device says about their spot comes again in a moment.
   */
  private isReadyAt(mirror: Mirror, x: number, y: number): boolean {
    if (this.readied?.mirror !== mirror) {
      const own = { mirror, done: false };
      this.readied = own;
      this.comes.add(readiesAt(mirror, x, y), () => {
        own.done = true;
      });
    }
    return this.readied.done;
  }
  private readied: { mirror: Mirror; done: boolean } | null = null;

  /** The player is in the city, where the owner's device has them. */
  private enter(x: number, y: number, seat: number, head: Head) {
    const { mirror } = this;
    if (!mirror) return;
    this.view.camera = { x, y, height: 45 };
    this.view.startPlay((flow, rides) => {
      const world = new World(flow, x, y, parkedIn, diceOf, rides, mirror);
      Object.assign(world.hero, { x, y });
      world.colour = COLOURS[Math.max(0, seat) % COLOURS.length] ?? null;
      // What they bought before a reload they still wear.
      const { top = null, hair = null, legs = null } = head.players[this.me ?? ""] ?? {};
      Object.assign(world.style, { top, hair, legs });
      mirror.me = world;
      this.world = world;
      return world;
    });
  }
  private forget() {
    this.tempo.clear();
    this.mates.clear();
    this.lastTick = -1;
    this.mirror?.forget();
  }

  /** Where all the others are, by their seat. */
  private follow(t: number, list: (Seen | null)[], seats: readonly string[], head: Head) {
    for (const id of this.mates.keys()) if (!seats.includes(id)) this.mates.delete(id);
    seats.forEach((id, i) => {
      const s = list[i];
      if (id === this.me || !s) return;
      let m = this.mates.get(id);
      if (!m) {
        const shown = {
          ...s,
          id,
          name: "",
          colour: COLOURS[0] as Colour,
          top: null,
          hair: null,
          legs: null,
          steps: 0,
          blow: null,
          leans: false,
        };
        m = { track: new Track(), steps: 0, blows: s.blows, since: -9, shown };
        this.mates.set(id, m);
      }
      const p = head.players[id];
      const colour = COLOURS[i % COLOURS.length] as Colour;
      Object.assign(m.shown, {
        name: p?.name ?? "",
        colour,
        top: p?.top ?? null,
        hair: p?.hair ?? null,
        legs: p?.legs ?? null,
      });
      m.track.add({ ...s, t });
    });
  }

  /** Draws the city as it is now. `local`: seconds on the clock of this device. */
  draw(local: number) {
    const now = this.tempo.now(local);
    if (Number.isNaN(now) || !this.world) return;
    const passed = Number.isNaN(this.drawn) ? 0 : Math.min(0.1, Math.max(0, now - this.drawn));
    this.drawn = now;
    this.view.look["time-of-day"] = hourAt(this.settings, now, this.later);
    const others: Other[] = [];
    for (const m of this.mates.values()) {
      const at = m.track.at(now);
      if (!at) continue;
      // On a ferry both messages count for where its deck is now.
      const { ferries } = this.world.flow;
      const moment = this.view.stepAt(now);
      const [a, b] = [ferries.sailed(at.a, moment), ferries.sailed(at.b, moment)];
      const t = Math.min(at.part, 2);
      const inside = Math.min(1, t);
      m.steps += b.v * passed;
      const own = { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), dir: mixTurn(a.dir, b.dir, inside) };
      const long = Math.max(0.01, b.t - a.t);
      const goes = { vx: (b.x - a.x) / long, vy: (b.y - a.y) / long };
      const high = { h: mix(a.h, b.h, inside), z: mix(a.z, b.z, inside), ...goes };
      const { state, burns, shop, v, car, cash, flashy, helmet, health, left, arm, blows } = b;
      // The message only says that there was one. From there it runs here.
      if (blows !== m.blows) {
        [m.blows, m.since] = [blows, now];
        const { world } = this;
        // Out of a car it comes from where that car is here. Which way: as it is now, not halfway there.
        const ride = this.mirror?.numbered(car) ?? null;
        const { x, y, h } = ride ?? { ...own, h: high.h };
        world.watches({ x, y, h, dir: b.dir }, arm, shop, ride);
        const { gun } = armOf(arm);
        // In a shop or a station every page lets its own people run.
        const { company } = world;
        const loud = gun !== undefined && !isThrown(gun);
        if (company && shop === company.id && loud) company.panic(company.toRoom(own.x, own.y));
        else if (shop === 0 && loud) world.booms(own.x, own.y);
      }
      // A flame goes on between two messages.
      const { every, gun } = armOf(arm);
      const part = (now - m.since) / (gun?.shot === "flame" ? 0.22 : every);
      const blow: Other["blow"] = part < 1 ? { part, side: blows % 2 === 1 ? 1 : -1 } : null;
      // Fire hurts bit by bit, and a blow all at once.
      if (m.shown.health - health >= 3) this.world.mess.flinch(m.shown);
      const leans = car > 0 && now - m.since < LEANS;
      const vitals = { state, burns, shop, v, car, cash, flashy, helmet, health, left, arm };
      const now_ = { ...vitals, ...soundsOf(b.sound) };
      others.push(Object.assign(m.shown, own, high, now_, { blow, leans, steps: m.steps }));
    }
    this.view.others = others;
    this.world.friends = others;
    this.view.draw(now * 1000);
  }

  /** The city as it is on the screen, without the phone and the rest over it. Null: there is none yet. */
  picture(): HTMLCanvasElement | null {
    if (!this.world || Number.isNaN(this.drawn)) return null;
    // The browser empties the canvas after every frame, so it is only there right after it was drawn.
    this.view.draw(this.drawn * 1000);
    return copyOf(this.view.canvas);
  }
  /** What goes on round this player, for a report. Nobody is named in it. */
  about() {
    const { world, view } = this;
    if (!world) return {};
    const { hero, vitals, fight, inside, law } = world;
    const { car } = hero;
    const round = Math.round;
    const { condition } = vitals;
    const ride = car && { name: car.vehicle.name, damage: round(car.damage) };
    return {
      clock: round(hourAt(this.settings, this.drawn, this.later) * 100) / 100,
      ...{ at: [round(hero.x), round(hero.y)], high: round((hero.h + hero.z) * 10) / 10 },
      car: ride && { ...ride, speed: car ? round(speedOf(car) * 3.6) : 0 },
      inside: inside ? inside.unit.title.name : null,
      travels: world.travels?.now?.kind ?? null,
      ...{ health: round(vitals.health), armour: round(vitals.armour), condition },
      ...{ cash: world.score, heat: law.heat, arm: fight.arm.id },
      ...{ others: this.mates.size, drawn: { ...view.stats }, detail: { ...view.detail } },
    };
  }

  /** Another player as they are on the screen now. */
  mate(id: string): Other | null {
    return this.mates.get(id)?.shown ?? null;
  }

  /** What this device tells the owner's device now. */
  controls(): Controls {
    if (!this.world || !this.mirror) return NEUTRAL;
    const { camera, canvas } = this.view;
    const wide = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    // A bit more than the screen: in a fast car the camera looks ahead.
    const high = camera.height * 0.62;
    // From far above they can see more than the town will ever keep alive round them.
    const own = this.mirror.controls([Math.min(1000, high * wide), Math.min(1000, high)]);
    // Nobody sees them before they came in.
    const out = this.choosing ? { ...own, p: null, w: null, k: null } : own;
    return this.nr > 1 ? { ...out, city: this.nr } : out;
  }

  /** The screen goes away: gives the graphics memory back. */
  dispose() {
    this.drop();
    this.view.clear();
    this.mirror = null;
    this.world = null;
  }
}
