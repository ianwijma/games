/** Plays a scene: a few players in a real room for some seconds, with a fingerprint of every second. How to write one: README.md. */
import { compare, type Verdict } from "./compare";
import * as door from "./door";
import {
  actionsOf,
  type City,
  defaults,
  type Loose,
  makeCity,
  type Page,
  PLAIN,
  type SavedWorld,
  type Settings,
  STEP,
  TestRoom,
  type Town,
  type TownEvent,
  testSpot,
  vehicleOf,
  type Wish,
  type World,
  warmUp,
} from "./door";
import { Line, printOf } from "./print";

export { PLAIN };
/** What a scene can use of the game. */
export type Door = typeof door;

export interface Scene {
  /** The name of its list and what happens in it, such as `road/crash`. */
  name: string;
  /** How many play. The first one is on the device that runs the city, and all others hear of everything over the wire. */
  players: number;
  /** The world. Not given: a plain city at two in the afternoon, with traffic and people. */
  world?: Settings;
  /**
   * A scene begins as a session does: in a city where nobody worked out anything yet. The game does that bit by bit and only where
   * somebody comes, such as the boats round an island or the ways through a station. With this it gets a city where scenes were
   * played before, with all boats and everybody at work there already. That is about two seconds quicker, but nobody guards then
   * how and when the game does it. So only for a scene that has nothing to do with that.
   */
  warm?: boolean;
  /** Where everybody begins, three metres apart. Not given: on an open road that goes east, between houses. */
  from?: (city: City, door: Door) => { x: number; y: number };
  /** Whatever it needs of the game it takes from this door, and never from an import. */
  play(on: Stage, door: Door): void;
}
/** A scene that was played. */
export interface Film {
  scene: string;
  /** The fingerprints as JSON: one of every second, and one of the very end. */
  prints: string[];
  /** Why it stopped halfway. */
  failed?: string;
  /** What it asked of the door, and is not there. */
  lacks?: string;
}

/** An empty street: no traffic but the buses, and nobody who walks. */
export const EMPTY: Settings = { traffic: 0, walkers: 0 };
/** What is about the moment and not about the map. Scenes that only differ in these are in the same city. */
const MOMENT: Settings = {
  ...{ traffic: 25, walkers: 55, "time-of-day": 14, "day-length": 0 },
  ...{ weather: "clear", "weather-strength": 100 },
};
const cities = new Map<string, City>();
/**
 * The city of a world. Making one takes longer than playing most scenes, so every city is made once. What the game works out for a
 * city it keeps for this very object, so a copy of it is as good as new.
 */
export function cityOf(world: Settings): City {
  const own = { ...defaults(), ...world, ...MOMENT };
  const key = JSON.stringify(Object.entries(own).sort(([a], [b]) => (a < b ? -1 : 1)));
  const city = cities.get(key) ?? makeCity(own);
  cities.set(key, city);
  return city;
}

class Lacks extends Error {
  constructor(readonly what: string) {
    super(`The door has no ${what}`);
  }
}
/** The door, but asking for something that is not on it stops the scene. */
export const strict = (all: object): Door =>
  new Proxy(all, {
    get(own, name) {
      if (typeof name === "string" && !(name in own)) throw new Lacks(name);
      return Reflect.get(own, name);
    },
  }) as Door;

const STILL = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, v: 0, down: 0 };
const SECOND = Math.round(1 / STEP);

/** A room with what a scene needs to do in it. Whatever is not here is in the room itself. */
export class Stage {
  readonly city: City;
  readonly room: TestRoom;
  /** Where everybody began. */
  readonly spot: { x: number; y: number };
  readonly prints: string[] = [];
  private readonly lines = new Map<string, Line>();
  private readonly listens = new WeakSet<Page>();
  private steps = 0;
  /** What the kit itself asks of it is "not there" on an older base too, instead of an error. */
  private readonly door: Door;

  constructor({ players, world = PLAIN, from = testSpot, warm = false }: Scene, own: Door) {
    this.door = own;
    this.city = warm ? cityOf(world) : { ...cityOf(world) };
    const settings = { ...defaults(), ...MOMENT, ...world };
    this.room = new TestRoom(this.city, settings, players);
    if (warm) warmUp(this.town.flow);
    this.spot = from(this.city, own);
    this.watch();
    for (let n = 0; n < players; n++) Object.assign(this.guest(n).hero, this.beside(n));
    // By then every page has heard where it is.
    this.run(1);
  }
  /** Every step of the room counts, also when it takes them by itself, as in `room.lose`. */
  private watch() {
    const { room } = this;
    const run = room.run.bind(room);
    room.run = (seconds, each) => {
      this.listen();
      run(seconds, () => {
        this.steps++;
        each?.();
        if (this.steps % SECOND === 0) this.print();
      });
    };
    const lose = room.lose.bind(room);
    room.lose = (page, seconds, meanwhile) => {
      // The room keeps the last controls that were on their way. Only the game knows that those do not count any more, and without it
      // they would drive on for the whole break: no session does that.
      if (!("round" in room.live))
        throw new Error("A connection only breaks in a scene with a Round");
      lose(page, seconds, meanwhile);
    };
  }
  private print() {
    this.prints.push(JSON.stringify(printOf(this.room, this.steps, this.lines)));
  }
  /**
   * The scene is over. There is always one more fingerprint: also after a whole second something can happen without time passing,
   * such as the last message of `room.lose`.
   */
  ends(): string[] {
    this.print();
    return this.prints;
  }
  /** Writes down what goes between every page and the host. After a reload the first one is another page. */
  private listen() {
    for (const page of this.room.pages) {
      if (this.listens.has(page)) continue;
      this.listens.add(page);
      const own = this.lines.get(page.id) ?? new Line();
      this.lines.set(page.id, own);
      const [hears, controls] = [page.hears.bind(page), page.controls.bind(page)];
      const sky = this.skyOf(page);
      // Not a call more than there is without this: the host counts what it told, and a page what it sent.
      page.hears = (moment, local, near, seats, events) => {
        own.hears([this.steps, moment, local], near, seats, events);
        sky.hears(events);
        hears(moment, local, near, seats, events);
      };
      page.controls = () => {
        const out = controls();
        own.says(this.steps, out);
        return out;
      };
    }
  }
  /**
   * The sky over one page, in the order of the live one. A test page has none, and then its player drives on a dry road in the snow.
   *
   * 1. It hears that the weather or the clock is another one (`hear` in `room/page.ts`).
   * 2. Its player moves, in the weather of the picture before this one. Before the first picture that is a clear sky (`runPlay` in
   *    `draw/view.ts`).
   * 3. The sky moves on to this moment, with what the page heard so far (`sky.move` there, after that).
   */
  private skyOf(page: Page): { hears(events: readonly TownEvent[]): void } {
    const { room, door } = this;
    let weather = door.clearSky();
    let mood = { later: 0, sky: null as string | null };
    // Whoever comes in, and after a break or a load, gets the whole game with the next message. After that they get what changes.
    let whole = true;
    const [draw, forget] = [page.draw.bind(page), page.forget.bind(page)];
    page.forget = () => {
      whole = true;
      forget();
    };
    page.draw = (local) => {
      const { world } = page;
      const moment = page.tempo.now(local);
      // Until they are in the city there is no picture.
      if (!world || Number.isNaN(moment)) return draw(local);
      door.feels(world, weather);
      draw(local);
      weather = door.skyAt(room.live, moment, mood);
    };
    return {
      hears(events) {
        if (whole) mood = { later: room.live.mood.later, sky: room.live.mood.sky };
        whole = false;
        for (const e of events) if (e.k === "mood") mood = { later: e.later, sky: e.sky };
      },
    };
  }
  private beside(n: number) {
    return { x: this.spot.x + n * 3, y: this.spot.y };
  }

  // --- Who and what is here ---

  /** The town on the device that runs the city: what is true for everybody. */
  get town(): Town {
    return this.room.live.town;
  }
  page(n: number): Page {
    const page = this.room.pages[n];
    if (!page) throw new Error(`There is no player ${n}`);
    return page;
  }
  /** A player on their own page: what they do begins here. */
  me(n: number): World {
    return this.page(n).me;
  }
  /** The same player as the town knows them. */
  guest(n: number) {
    const guest = this.room.live.guests.get(`p${n}`);
    if (!guest) throw new Error(`Player ${n} is not in the town`);
    return guest;
  }

  // --- What a scene does ---

  /** Time passes. `each`: after every step, 60 a second. */
  run(seconds: number, each?: () => void) {
    this.room.run(seconds, each);
  }
  /** Time passes until something is true. It has to be within so many seconds. */
  until(what: string, seconds: number, done: () => boolean) {
    for (let t = 0; t < seconds; t += 0.1) {
      if (done()) return;
      this.run(0.1);
    }
    this.sure(`${what} within ${seconds} seconds`, done());
  }
  /** What a player steers and presses from now on. Nothing given: they let go of everything. */
  wish(n: number, wish: Partial<Wish> = {}) {
    this.page(n).wish = wish;
  }
  /** Puts a player somewhere on their feet, on their own page and in the town. */
  put(n: number, x: number, y: number) {
    for (const { hero } of [this.me(n), this.guest(n)]) Object.assign(hero, { x, y, ...STILL });
  }
  /** An empty car for everybody. `dir`: which way it looks, in radians. 0 is east. */
  car(name: string, x: number, y: number, dir = 0): Loose {
    const car = this.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
    car.driven = false;
    return car;
  }
  /**
   * From now on the weather is like this, whatever the map says, as after a cheat. The town has it at once, and the pages when they
   * hear of it. Null: that of the map again. Not in a scene with a `Round`: there the game itself says every tick what it is.
   */
  weather(sky: string | null) {
    const { live } = this.room;
    const { later } = live.mood;
    live.mood = { later, sky };
    live.town.events.push({ k: "mood", later, sky });
  }
  /** Somebody presses the button that says this. */
  does(n: number, label: string) {
    const all = actionsOf(this.me(n));
    const one = all.find((a) => a.label === label && !a.off);
    const others = all.map((a) => a.label).join(", ") || "nothing";
    this.sure(`player ${n} can do "${label}", and not only ${others}`, one !== undefined);
    one?.act();
  }
  /** The page of the first player loads again, from a save. */
  reload(saved: SavedWorld = this.room.save()) {
    this.room.reload(saved);
  }
  /** What the scene is about really happens. Without this a scene in which nothing happens would be the same forever. */
  sure(what: string, is: boolean) {
    if (is) return;
    throw new Error(`After ${(this.steps / SECOND).toFixed(1)} seconds this is not so: ${what}`);
  }
}

/** `through`: only for the tests of the kit, that want a door with something missing. */
export function play(scene: Scene, through: object = door): Film {
  const own = strict(through);
  let on: Stage | undefined;
  try {
    on = new Stage(scene, own);
    scene.play(on, own);
    return { scene: scene.name, prints: on.ends() };
  } catch (e) {
    const failed = e instanceof Error ? e.message : String(e);
    const lacks = e instanceof Lacks ? { lacks: e.what } : {};
    return { scene: scene.name, prints: on?.prints ?? [], failed, ...lacks };
  }
}

/**
 * Plays all of them, and then again from the last to the first. A quick check: a scene that changes because of one before it can
 * still slip through, because here everything runs in one process. See README.md.
 */
export function twice(scenes: readonly Scene[]): Verdict[] {
  const first = scenes.map((s) => play(s));
  const again = [...scenes].reverse().map((s) => play(s));
  return first.map((film, k) => compare(film, again.at(-1 - k) as Film));
}
