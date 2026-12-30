/**
 * A round with days and a quota. The room of a scene only has the city and the pages. Here the game itself runs that city, tick by
 * tick, as the runtime does in a session: the days, the garage, the wanted cars, everybody's own list and the jobs.
 *
 * What a page makes of the head is in `room/page.ts`, and that needs a canvas. So here is a short copy of it, and nobody guards the
 * real one: see `tells`.
 */
import type { Action, Controls, Head, Scratch, TownEvent, Unit } from "../door";
import type { Door, Stage } from "../kit";
import { first } from "./ways";

type Inputs = readonly { id: string; controls: Controls | null }[];
type Tick = Parameters<Door["game"]["tick"]>[3];

export class Round {
  head: Head;
  private scratch: Scratch;
  private ticks = 0;
  private readonly random;
  readonly seats: readonly string[];

  constructor(
    private readonly on: Stage,
    private readonly door: Door,
  ) {
    const { game, createRandom } = door;
    this.seats = on.room.pages.map((p) => p.id);
    this.random = createRandom(7);
    const players = this.seats.map((id) => ({ id, name: `Player ${id}` }));
    const config = { ...game.defaultConfig, mode: "quota" as const };
    this.head = game.setup({ players, config, random: this.random, round: 1 });
    this.scratch = game.createScratch(this.head, this);
    const { time } = on.room.live;
    this.head.start = time;
    if (this.head.run) this.head.run.since = time;
    this.runs();
  }
  get run() {
    const { run } = this.head;
    if (!run) throw new Error("There are no days");
    return run;
  }
  get tick() {
    return this.ticks;
  }
  private context(emit: (e: TownEvent) => void): Tick {
    const { ticks: tick, random, seats } = this;
    return { world: this.on.room.live, tick, random, seats, owner: "p0", emit, keep() {} };
  }
  /** From now on the game takes every step of this city. */
  private runs() {
    const { room } = this.on;
    const { live } = room;
    const [step, dawn] = [live.step.bind(live), live.dawn.bind(live)];
    // With the head in it, all of that is in the fingerprint of the host.
    Object.assign(live, { round: { head: this.head, scratch: this.scratch } });
    // The room lets its pages know that it is another day, and it begins that day itself.
    const morning = () => {
      live.dawn = dawn;
      room.dawn();
      live.dawn = morning;
    };
    live.dawn = morning;
    const play = (inputs: Inputs) => {
      const events: TownEvent[] = [];
      this.ticks++;
      live.step = step;
      this.ticksWith(inputs, events);
      live.step = play;
      // What is gone the room tells itself.
      live.town.events.push(...events.filter((e) => e.k !== "took"));
      this.tells();
    };
    live.step = play;
  }
  private ticksWith(inputs: Inputs, events: TownEvent[]) {
    const all = inputs.map(({ id: player, controls }, seat) => {
      const fresh = controls !== null;
      return { player, seat, controls: controls as Controls, fresh, connected: fresh, shots: [] };
    });
    this.door.game.tick(
      this.head,
      this.scratch,
      all,
      this.context((e) => events.push(e)),
    );
  }

  /** What every page does with the head. */
  private tells() {
    const { head, on } = this;
    const { run } = head;
    const day = run?.phase === "day";
    for (const page of on.room.pages) {
      const { mirror, world, id } = page;
      mirror.tellers = day;
      mirror.wallet = run?.wallet ?? null;
      mirror.shared = run?.ups ?? null;
      mirror.garage = { places: head.garage, day };
      mirror.dealers.wanted = head.wanted;
      mirror.hits = head.hits[id]?.hits ?? [];
      // At night everybody is in the safehouse, also after a load.
      if (run?.phase === "night" && world && !world.shut) this.comesHome(this.seats.indexOf(id));
    }
  }
  /** The safehouse where this day begins. */
  get den(): Unit {
    const { densOf, homesOf } = this.door;
    const { city } = this.on;
    const { x, y } = first("home", homesOf(city).slice(this.run.place));
    const far = ({ house: h }: Unit) => Math.hypot(h.x - x, h.y - y);
    return first(
      "safehouse",
      [...densOf(city)].sort((a, b) => far(a) - far(b)),
    );
  }
  comesHome(n: number, night = true) {
    this.on.me(n).comeHome(this.den, n, night);
  }
  /** Somebody stands in there, at a spot of its plan. */
  goes(n: number, a: number, b: number) {
    const { across, onMapOf } = this.door;
    const [x, y] = onMapOf(this.den, across(this.den, a), b);
    Object.assign(this.on.me(n).hero, { x, y, v: 0 });
  }
  /** Somebody taps something on their screen that everybody has to agree on. The game refuses it when it is not the time. */
  asks(n: number, action: Action) {
    const events: TownEvent[] = [];
    const ctx = { ...this.context((e) => events.push(e)), timing: null };
    this.door.game.action?.(this.head, this.scratch, `p${n}`, action, ctx);
    this.on.room.live.town.events.push(...events);
  }
  /** Everybody says where the day begins, and then it does. They wake up in that safehouse. */
  begins(place: number) {
    const { on, run } = this;
    const { day } = run;
    for (const n of this.seats.keys()) this.asks(n, { type: "pick", place });
    on.until("the morning", 3, () => run.phase === "day");
    on.sure("the day they wait for", run.day === day && run.place === place);
    // Their pages hear of it a moment later.
    on.run(0.1);
    for (const n of this.seats.keys()) this.comesHome(n, false);
  }

  /** The owner's page loads again. The whole game goes into a save, and comes out of it as text that somebody checks. */
  loads() {
    const { door, on, head: before } = this;
    const { world, createScratch } = door.game;
    if (!world?.rejoin) throw new Error("This game has no saves");
    const kept = JSON.parse(JSON.stringify(world.toSave(before, on.room.live)));
    const ctx = { gameVersion: 1, generatorVersion: 0, mode: "recover" } as const;
    const { state } = world.rejoin(world.fromSave(kept, ctx), before, ctx);
    const { world: saved } = state.world as unknown as { world: Parameters<Stage["reload"]>[0] };
    this.head = state.head;
    this.scratch = createScratch(state.head, this);
    on.reload(saved);
    // As when the runtime makes the city again.
    if (this.run.phase === "day") on.room.live.begins(this.run.place);
    this.runs();
  }
}
