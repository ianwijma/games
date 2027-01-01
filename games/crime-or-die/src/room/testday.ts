/**
 * A round for tests, without the runtime, without a page and without the map maker: the game itself ticks a small city that was made by
 * hand. A tick takes about a millisecond, so a test can stand exactly where something just counts, and just does not. Everything goes
 * through `game`, as the runtime does it, so a test says nothing about how the rules of a day are cut in files.
 *
 * What costs time or takes a big city is quiet here, until a test puts its own in the place: nobody hides a car that is wanted, and
 * everybody has the same dull list. The whole of it, with a real city and the relay: `testtable.ts`.
 */
import type { Hit, HitList } from "../features/hitlist/types";
import { testCity } from "../level/testcity";
import { codeOf } from "../map/code";
import type { City, Island, Place } from "../map/types";
import type { Run } from "../play/run";
import { LiveCity } from "./city";
import { type Config, settingsOf, tidyConfig } from "./config";
import { game, type Scratch } from "./game";
import type { Action, Head } from "./head";
import type { Visitor } from "./visitor";
import { type Controls, NEUTRAL, type Pose, type TownEvent } from "./wire";

type Tick = Parameters<typeof game.tick>[3];

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

/** Where the two safehouses of `twoHomes` are. There is no room below them. */
export const HOMES = [
  { x: 30, y: 30 },
  { x: -30, y: 20 },
] as const;
/** The small city with two places where a day can begin, so there is something to vote about. */
export function twoHomes(): City {
  const city = testCity();
  const [hub, ...others] = city.islands as [Island, ...Island[]];
  const homes = HOMES.map(
    (at): Place => ({ kind: "safehouse", ...at, dx: 0, dy: 1, building: -1, block: -1 }),
  );
  const own = { ...city, islands: [{ ...hub, places: [...hub.places, ...homes] }, ...others] };
  return { ...own, code: codeOf(own) };
}

/** A job of which nothing comes as long as nobody of the police is there. */
export const DULL: Hit = {
  kind: "escape",
  text: 0,
  pays: 1000,
  x: 0,
  y: 0,
  state: "open",
  until: 0,
};

export class TestDay {
  readonly live: LiveCity;
  head: Head;
  scratch: Scratch;
  ticks = 0;
  seats = ["ann", "bo"];
  /** Who has no connection now. */
  readonly away = new Set<string>();
  /** What every device says. Nothing: it did not say anything yet. */
  readonly says = new Map<string, Controls>();
  /** Every dice that was asked for since the last `goes`: how many sides it had. */
  readonly sides: number[] = [];
  /** What everybody heard in this tick so far, for who looks in the middle of one. */
  heard: TownEvent[] = [];
  /** What it throws: from 0 to `n - 1`. */
  throws: (n: number) => number = () => 0;

  constructor(more: Partial<Config> = {}, city: City = testCity()) {
    const config = tidyConfig({ seed: "h", ...more });
    const map = settingsOf(config, () => 0);
    const settings = { ...map, traffic: 0, walkers: 0, weather: "clear" };
    this.live = new LiveCity(city, settings, 5000);
    const players = this.seats.map((id) => ({ id, name: `Player ${id}` }));
    this.head = game.setup({ players, config, random: this.random, round: 1 });
    // As late as the city says, whatever the config makes of it.
    this.head.start = this.live.time;
    if (this.head.run) this.head.run.since = this.live.time;
    this.scratch = game.createScratch(this.head, this as never);
    this.live.hides = () => null;
    this.live.aims.list = (_v, nr): HitList => ({ nr, hits: [DULL] });
    this.sides.length = 0;
  }
  private readonly random = {
    int: (n: number) => {
      this.sides.push(n);
      return this.throws(n);
    },
  } as unknown as Tick["random"];
  private context(emit: (e: TownEvent) => void): Tick {
    const { ticks: tick, random, seats, live } = this;
    return { world: live, tick, random, seats, owner: "ann", emit, keep() {} };
  }

  get run(): Run {
    return must(this.head.run);
  }
  guest(id: string): Visitor {
    return must(this.live.guests.get(id));
  }
  /** They stand there, and their device says so from now on. */
  stands(id: string, x: number, y: number, more: Partial<Pose> = {}) {
    const still = { h: 0, z: 0, dir: 0, v: 0, shop: 0, burns: false, sprays: false, helmet: false };
    const vitals = { health: 100, armour: 0, left: 0, arm: 0, blows: 0, sound: 0 };
    const p: Pose = { x, y, state: "walk", ...still, ...vitals, ...more };
    this.says.set(id, { ...NEUTRAL, p, city: this.head.dice?.nr ?? 1 });
  }
  /** Everybody is in the city, each at a spot of their own. */
  arrives() {
    for (const [n, id] of this.seats.entries()) this.stands(id, n * 2, 0);
  }

  /** Lets so many ticks pass, and gives what everybody hears of it. */
  goes(ticks = 1): TownEvent[] {
    const events: TownEvent[] = [];
    this.sides.length = 0;
    for (let k = 0; k < ticks; k++) {
      this.ticks++;
      this.heard = [];
      const inputs = this.seats.map((player, seat) => {
        const connected = !this.away.has(player);
        const said = connected ? this.says.get(player) : undefined;
        const controls = said ?? NEUTRAL;
        return { player, seat, controls, fresh: said !== undefined, connected, shots: [] };
      });
      const ctx = this.context((e) => this.heard.push(e));
      game.tick(this.head, this.scratch, inputs, ctx);
      events.push(...this.heard);
    }
    return events;
  }
  /**
   * Something that happens in the town during its next step. What a test changes in between two ticks can be gone again: a tick begins by
   * telling the town what is in the head.
   */
  during(does: () => void) {
    const { town } = this.live;
    town.step = () => {
      Reflect.deleteProperty(town, "step");
      does();
      town.step();
    };
  }
  /** One tick, and the clock of the city went on so many seconds before it. */
  waits(seconds: number): TownEvent[] {
    this.live.time += seconds;
    return this.goes();
  }
  /** Somebody asks for something that everybody has to agree on. Gives what everybody hears of it, and throws when the game refuses. */
  asks(id: string, action: Action): TownEvent[] {
    const events: TownEvent[] = [];
    const ctx = { ...this.context((e) => events.push(e)), timing: null };
    must(game.action)(this.head, this.scratch, id, action, ctx);
    return events;
  }
  /**
   * With days: the first one begins. This city has no safehouse to be inside of, so its clock runs at once. And one tick more: a new town
   * asks for a dice of its own in its first one.
   */
  begins(): TownEvent[] {
    this.arrives();
    const events = [...this.goes(), ...this.goes()];
    if (this.run.phase !== "day") throw new Error(`It is ${this.run.phase}`);
    return events;
  }
  /** The quota is there and everybody wants to go on, so the day ends. */
  ends(): TownEvent[] {
    Object.assign(this.run, { banked: this.run.quota, total: this.run.quota });
    for (const id of this.seats) this.asks(id, { type: "ready", on: true });
    const events = this.goes();
    if (this.run.phase !== "night") throw new Error(`It is ${this.run.phase}`);
    return events;
  }
  /** The night is over: another day begins. In this city there is nothing to stand on, so they say that they are ready. */
  wakes(): TownEvent[] {
    for (const id of this.seats) this.asks(id, { type: "ready", on: true });
    // First everybody is ready for three seconds, then they look at the city, and then it is day.
    const events = [...this.goes(), ...this.waits(4), ...this.goes()];
    if (this.run.phase !== "day") throw new Error(`It is ${this.run.phase}`);
    return events;
  }

  /** The owner's page loads again: the save goes to text and back, as in the browser. Gives the head that comes out of it. */
  saved(): { head: Record<string, unknown>; world: Record<string, unknown> } {
    return JSON.parse(JSON.stringify(must(game.world).toSave(this.head, this.live)));
  }
}

/** Only the news of these kinds, in the order it came. */
export const about = <K extends TownEvent["k"]>(events: readonly TownEvent[], ...kinds: K[]) =>
  events.filter((e): e is Extract<TownEvent, { k: K }> => (kinds as string[]).includes(e.k));
/** What there was news of, in its order. */
export const kindsOf = (events: readonly TownEvent[]) => events.map((e) => e.k);
