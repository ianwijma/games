/**
 * A room for tests without a relay and without a screen: the city of the owner's device, and one page for
 * every player. What they send each other goes through the real wire, a few ticks late.
 */
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { withQuays } from "../map/quays";
import type { Settings } from "../map/settings";
import { diceOf } from "../map/spotdice";
import type { City } from "../map/types";
import type { Wish } from "../play/wish";
import { World } from "../play/world";
import { Rides } from "../traffic/rides";
import { besideHome, LiveCity } from "./city";
import { TICK } from "./clock";
import { Mirror } from "./mirror";
import { MirrorFlow } from "./mirror/flow";
import { readWorld, type SavedWorld } from "./saved";
import { Tempo } from "./tempo";
import {
  type Controls,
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
    this.world.friends = this.others.flatMap((s, i) => {
      const id = `p${i}`;
      return s && id !== this.id ? [{ ...s, id, name: id }] : [];
    });
    this.mirror.hear(moment, read);
  }

  /** One picture, 60 a second. */
  draw(local: number) {
    const now = this.tempo.now(local);
    if (Number.isNaN(now) || !this.world) return;
    const { x, y } = this.world.hero;
    this.flow.advance(now, { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
    // The clock of a save is behind the one they had.
    if (Number.isNaN(this.played) || now < this.played) this.played = now;
    this.world.time = now;
    while (this.played + STEP <= now + 1e-9) {
      this.played += STEP;
      this.world.town.systems.ships.clock = this.played;
      this.world.step({ ...HANDS_OFF, run: false, ...this.wish });
    }
  }
  controls(): Controls {
    // As JSON, as it goes over the line.
    return JSON.parse(JSON.stringify(this.mirror.controls([60, 40]))) as Controls;
  }
  /** The whole game comes in again, as after a break in the connection. */
  forget() {
    this.tempo.clear();
    this.mirror.forget();
  }
}

export class TestRoom {
  live: LiveCity;
  readonly pages: Page[];
  /** Whose connection is gone. */
  readonly away = new Set<string>();
  /** Seconds everything runs already. */
  local = 0;
  private readonly up: { at: number; id: string; controls: Controls }[] = [];
  private readonly down: { at: number; to: Page; give: () => void }[] = [];
  private readonly newest = new Map<string, Controls>();
  private readonly pending = new Map<string, TownEvent[]>();
  private ticks = 0;

  /** With its harbours, as every page and the owner's device have it. */
  private readonly city: City;
  constructor(
    raw: City,
    private readonly settings: Settings,
    players: number,
    /** Seconds from one device to the other. */
    private readonly late = 0.05,
    start = 100,
  ) {
    this.city = withQuays(raw);
    this.pages = Array.from({ length: players }, (_, i) => new Page(`p${i}`, this.city));
    this.live = this.begin(start);
  }
  private begin(start: number, saved?: SavedWorld): LiveCity {
    const live = new LiveCity(this.city, this.settings, start);
    if (saved) live.load(saved);
    live.seats = this.pages.map((p) => p.id);
    for (const { id } of this.pages) live.join(id);
    return live;
  }

  /** As it lies in the browser: text, and checked when it comes back. */
  save(): SavedWorld {
    return readWorld(JSON.parse(JSON.stringify(this.live.save())));
  }
  /**
   * The owner's page reloads: it is a new one, with a new city from a save, and all the others get the whole
   * game again.
   */
  reload(saved: SavedWorld) {
    this.pages[0] = new Page("p0", this.city);
    this.live = this.begin(saved.time, saved);
    this.told = this.live.log.length;
    for (const list of [this.up, this.down]) list.length = 0;
    for (const map of [this.newest, this.pending]) map.clear();
    for (const page of this.pages) {
      page.forget();
      page.mirror.epoch++;
      page.mirror.missed({ list: [...this.live.log], whole: true });
    }
  }
  /** Another day begins, as in `game.ts` and `page.ts`: the pages hear of it a moment after the town. */
  dawn() {
    const { live, pages, late } = this;
    live.dawn();
    this.told = 0;
    this.pending.clear();
    pages.forEach((p, i) => {
      const give = () => {
        p.me.dawn(...besideHome(live.home, i));
        p.mirror.dawn();
        p.mirror.missed({ list: [], whole: true });
      };
      this.down.push({ at: this.local + (i === 0 ? 0 : late), to: p, give });
    });
  }
  /** Somebody's connection breaks for so many seconds. */
  lose(page: Page, seconds: number, meanwhile?: () => void) {
    this.away.add(page.id);
    this.newest.delete(page.id);
    this.run(seconds / 2);
    meanwhile?.();
    this.run(seconds / 2);
    this.away.delete(page.id);
    // What happened in between they never hear. The list of what is gone comes again.
    this.pending.delete(page.id);
    page.forget();
    page.mirror.missed({ list: [...this.live.log], whole: true });
    // The hardest order: they hear from the town before the town hears from them.
    const { live, local } = this;
    const seats = packSeats(this.pages.map((p) => live.seen(p.id)));
    page.hears(live.time, local, live.message(page.id), seats, []);
  }
  /**
   * Somebody closes the game. What they said last is gone too, or the town would hear it again as soon as they are back. `inRound`: a round
   * with days is on, and then their cash stays behind, as `playerGone` in `game.ts` does. This room has no round, so who tests one says so.
   */
  leaves(n: number, inRound = false) {
    const id = `p${n}`;
    this.away.add(id);
    this.newest.delete(id);
    for (const one of this.up.filter((m) => m.id === id)) this.up.splice(this.up.indexOf(one), 1);
    this.live.leave(id);
    const kept = this.live.gone.get(id);
    if (inRound && kept) kept.money = 0;
  }
  /** And opens it again, on a page that knows nothing yet. */
  comesBack(n: number) {
    const page = new Page(`p${n}`, this.city);
    for (const one of this.down.filter((m) => m.to.id === page.id)) {
      this.down.splice(this.down.indexOf(one), 1);
    }
    this.pages[n] = page;
    this.pending.delete(page.id);
    this.live.join(page.id);
    page.mirror.missed({ list: [...this.live.log], whole: true });
    this.away.delete(page.id);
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
      if (this.away.has(p.id)) return;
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
      const text = live.message(p.id);
      const own = this.pending.get(p.id) ?? [];
      this.pending.set(p.id, []);
      if (this.away.has(p.id)) return;
      const moment = live.time;
      const give = () => p.hears(moment, this.local, text, seats, own);
      this.down.push({ at: local + (i === 0 ? 0 : late), to: p, give });
    });
  }
  private told = 0;
}

export { TICK };
