/**
 * A room for tests without a relay and without a screen: the city of the owner's device, and one page for
 * every player. What they send each other goes through the real wire, a few ticks late.
 */
import { diceOf } from "../draw/meshes";
import { parkedIn } from "../draw/props";
import { Rides } from "../draw/rides";
import { HANDS_OFF, STEP } from "../drive/car";
import type { City, Settings } from "../map/index";
import { type Wish, World } from "../play/world";
import { LiveCity, TICK } from "./city";
import { Mirror, MirrorFlow } from "./mirror";
import { Tempo } from "./tempo";
import {
  type Controls,
  packNear,
  packSeats,
  parseControls,
  readNear,
  readSeats,
  type Seen,
  type TownEvent,
} from "./wire";

/** One player's page. */
export class Page {
  readonly flow: MirrorFlow;
  readonly mirror: Mirror;
  readonly tempo = new Tempo();
  world: World | null = null;
  wish: Partial<Wish> = {};
  /** Where the others are, by seat. */
  others: (Seen | null)[] = [];
  /** Bytes that came in as `near`, as text. */
  bytes: number[] = [];
  private played = Number.NaN;

  constructor(
    readonly id: string,
    readonly city: City,
    private readonly rides = Rides.of(city),
  ) {
    this.flow = new MirrorFlow(city, rides.street());
    rides.live = this.flow;
    this.mirror = new Mirror(this.flow, parkedIn, diceOf);
  }

  get me(): World {
    if (!this.world) throw new Error(`${this.id} is not in the city yet`);
    return this.world;
  }

  hears(moment: number, local: number, near: string | null, seats: string, events: TownEvent[]) {
    this.tempo.heard(moment, local);
    this.others = readSeats(seats);
    for (const e of events) this.mirror.happened(e, this.id);
    if (near === null) return;
    this.bytes.push(near.length);
    const read = readNear(near);
    if (!this.world) {
      const { mirror, flow } = this;
      this.world = new World(flow, read.x, read.y, parkedIn, diceOf, this.rides, mirror);
      Object.assign(this.world.hero, { x: read.x, y: read.y });
      mirror.me = this.world;
    }
    this.mirror.hear(moment, read);
  }

  /** One picture, 60 a second. */
  draw(local: number) {
    const now = this.tempo.now(local);
    if (Number.isNaN(now) || !this.world) return;
    const { x, y } = this.world.hero;
    this.flow.advance(now, { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
    if (Number.isNaN(this.played)) this.played = now;
    this.world.time = now;
    while (this.played + STEP <= now + 1e-9) {
      this.played += STEP;
      this.world.step({ ...HANDS_OFF, run: false, ...this.wish });
    }
  }
  controls(): Controls {
    // As JSON, as it goes over the line.
    return JSON.parse(JSON.stringify(this.mirror.controls([60, 40]))) as Controls;
  }
}

export class TestRoom {
  readonly live: LiveCity;
  readonly pages: Page[];
  /** Seconds everything runs already. */
  local = 0;
  private readonly up: { at: number; id: string; controls: Controls }[] = [];
  private readonly down: { at: number; to: Page; give: () => void }[] = [];
  private readonly newest = new Map<string, Controls>();
  private readonly pending = new Map<string, TownEvent[]>();
  private ticks = 0;

  constructor(
    city: City,
    settings: Settings,
    players: number,
    /** Seconds from one device to the other. */
    private readonly late = 0.05,
    start = 100,
  ) {
    this.live = new LiveCity(city, settings, start);
    this.pages = Array.from({ length: players }, (_, i) => new Page(`p${i}`, city));
    this.live.seats = this.pages.map((p) => p.id);
    for (const { id } of this.pages) this.live.join(id);
  }

  run(seconds: number, each?: () => void) {
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
      this.local += STEP;
      for (const one of this.down.filter((m) => m.at <= this.local)) {
        this.down.splice(this.down.indexOf(one), 1);
        one.give();
      }
      for (const page of this.pages) page.draw(this.local);
      this.ticks++;
      if (this.ticks % 2 === 0) this.tick();
      each?.();
    }
  }

  private tick() {
    const { live, pages, late, local } = this;
    // The owner's page is on the same device: there nothing takes time.
    pages.forEach((p, i) => {
      this.up.push({ at: local + (i === 0 ? 0 : late), id: p.id, controls: p.controls() });
    });
    for (const one of this.up.filter((m) => m.at <= local)) {
      this.up.splice(this.up.indexOf(one), 1);
      const read = parseControls(one.controls);
      if (!read) throw new Error(`The town refuses what ${one.id} sent`);
      this.newest.set(one.id, read);
    }
    live.step(pages.map(({ id }) => ({ id, controls: this.newest.get(id) ?? null })));
    const events = live.town.events.splice(0);
    const gone = live.log.slice(this.told).flatMap(([n, x, y]) => [n, String(x), String(y)]);
    if (gone.length > 0) events.push({ k: "took", at: this.told, keys: gone });
    this.told = live.log.length;
    for (const p of pages) this.pending.set(p.id, [...(this.pending.get(p.id) ?? []), ...events]);
    if (this.ticks % 4 !== 0) return;
    const seats = packSeats(pages.map((p) => live.seen(p.id)));
    pages.forEach((p, i) => {
      const near = live.turn(p.id) ? live.near(p.id) : null;
      const text = near && packNear(near);
      const own = this.pending.get(p.id) ?? [];
      this.pending.set(p.id, []);
      const moment = live.time;
      const give = () => p.hears(moment, this.local, text, seats, own);
      this.down.push({ at: local + (i === 0 ? 0 : late), to: p, give });
    });
  }
  private told = 0;
}

export { TICK };
