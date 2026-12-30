/** Plays a scene: a few players in a real room for some seconds, with a fingerprint of every second. How to write one: README.md. */

import { compare, type Verdict } from "./compare";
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
  testSpot,
  vehicleOf,
  type Wish,
  type World,
} from "./door";
import { Heard, type Print, printOf } from "./print";

export interface Scene {
  /** The name of its list and what happens in it, such as `road/crash`. */
  name: string;
  /** How many play. The first one is on the device that runs the city, and all others hear of everything over the wire. */
  players: number;
  /** The world. Not given: a plain city at two in the afternoon, with traffic and people. */
  world?: Settings;
  /** Where everybody begins, three metres apart. Not given: on an open road that goes east, between houses. */
  from?: (city: City) => { x: number; y: number };
  play(on: Stage): void;
}
/** A scene that was played. `failed`: why it stopped halfway. */
export interface Film {
  scene: string;
  /** The fingerprint of every second. The last one can be of a part of a second. */
  seconds: Print[];
  failed?: string;
}

/** An empty street: no traffic but the buses, and nobody who walks. */
export const EMPTY: Settings = { traffic: 0, walkers: 0 };
/** What is about the moment and not about the map. Scenes that only differ in these share their city. */
const MOMENT: Settings = {
  ...{ traffic: 25, walkers: 55, "time-of-day": 14, "day-length": 0 },
  ...{ weather: "clear", "weather-strength": 100 },
};
const cities = new Map<string, City>();
/** The city of a world. Making one takes longer than playing most scenes, so every city is made once. */
export function cityOf(world: Settings): City {
  const own = { ...defaults(), ...world, ...MOMENT };
  const key = JSON.stringify(Object.entries(own).sort(([a], [b]) => (a < b ? -1 : 1)));
  const city = cities.get(key) ?? makeCity(own);
  cities.set(key, city);
  return city;
}

const STILL = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, v: 0, down: 0 };
const SECOND = Math.round(1 / STEP);

/** A room with what a scene needs to do in it. Whatever is not here is in the room itself. */
export class Stage {
  readonly city: City;
  readonly room: TestRoom;
  /** Where everybody began. */
  readonly spot: { x: number; y: number };
  readonly seconds: Print[] = [];
  private readonly heard = new Map<string, Heard>();
  private readonly listens = new WeakSet<Page>();
  private steps = 0;

  constructor({ players, world = PLAIN, from = testSpot }: Scene) {
    this.city = cityOf(world);
    const settings = { ...defaults(), ...MOMENT, ...world };
    this.room = new TestRoom(this.city, settings, players);
    this.spot = from(this.city);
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
        each?.();
        if (++this.steps % SECOND === 0) this.print();
      });
    };
  }
  private print() {
    this.seconds.push(printOf(this.room, this.heard));
  }
  /** The scene is over. What happened since the last whole second counts too. */
  ends(): Print[] {
    if (this.steps % SECOND !== 0) this.print();
    return this.seconds;
  }
  /** Writes down what every page hears. After a reload the first one is another page. */
  private listen() {
    for (const page of this.room.pages) {
      if (this.listens.has(page)) continue;
      this.listens.add(page);
      const own = this.heard.get(page.id) ?? new Heard();
      this.heard.set(page.id, own);
      const hears = page.hears.bind(page);
      page.hears = (moment, local, near, seats, events) => {
        own.hears(near, seats, events);
        hears(moment, local, near, seats, events);
      };
    }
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

export function play(scene: Scene): Film {
  let on: Stage | undefined;
  try {
    on = new Stage(scene);
    scene.play(on);
    return { scene: scene.name, seconds: on.ends() };
  } catch (e) {
    const failed = e instanceof Error ? e.message : String(e);
    return { scene: scene.name, seconds: on?.seconds ?? [], failed };
  }
}

/** Plays all of them, and then again from the last to the first. Whatever one scene leaves behind for another shows up here. */
export function twice(scenes: readonly Scene[]): Verdict[] {
  const first = scenes.map(play);
  const again = [...scenes].reverse().map(play).reverse();
  return first.map((film, k) => compare(film, again[k] as Film));
}
