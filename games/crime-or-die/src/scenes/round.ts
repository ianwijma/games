/**
 * The whole game round the room of a scene. That room only has the city and the pages. Here the game itself runs that city, tick by
 * tick, as the runtime does in a session: the days and the quota, the garage, the wanted cars, everybody's own list, the jobs and the
 * races. When to use it: README.md.
 *
 * What a page makes of the head is in `room/page.ts`, and that needs a canvas. So here is a short copy of it, and nobody guards the
 * real one: see `tells`.
 */
import type { Action, Controls, Head, Scratch, TownEvent, Unit } from "./door";
import type { Door, Stage } from "./kit";

type Inputs = readonly { id: string; controls: Controls | null }[];
type Tick = Parameters<Door["game"]["tick"]>[3];

export class Round {
  /** What every device knows. After `loads` it is another one. */
  head: Head;
  private scratch: Scratch;
  private ticks = 0;
  /** The last thing that the room still has of whoever lost their connection. */
  private readonly held = new Map<string, Controls | null>();
  private readonly random;
  readonly seats: readonly string[];

  /** `quota`: with days, and it begins with the vote about where. `roam`: they roam free, and are in the city already. */
  constructor(
    private readonly on: Stage,
    private readonly door: Door,
    mode: "quota" | "roam",
  ) {
    const { game, createRandom } = door;
    const { live, pages } = on.room;
    this.seats = pages.map((p) => p.id);
    this.random = createRandom(7);
    const players = this.seats.map((id) => ({ id, name: `Player ${id}` }));
    const config = { ...game.defaultConfig, mode };
    this.head = game.setup({ players, config, random: this.random, round: 1 });
    this.scratch = game.createScratch(this.head, this);
    this.head.start = live.time;
    if (this.head.run) {
      this.head.run.since = live.time;
      // With days nobody begins with something in their pocket. They came in before the game could say so.
      for (const guest of live.guests.values()) guest.money = 0;
    }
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
    const { game } = this.door;
    const { away } = this.on.room;
    // Whoever has a connection can still have nothing to say yet, such as right after a load. Then they are there all the same.
    const all = inputs.map(({ id: player, controls: said }, seat) => {
      const connected = !away.has(player);
      // What was still on its way when the connection broke does not count. Not after it is back either: then they begin again, as
      // in the real session, so it takes until something newer comes in.
      if (!connected) this.held.set(player, said);
      else if (this.held.get(player) !== said) this.held.delete(player);
      const fresh = connected && said !== null && !this.held.has(player);
      const controls = fresh ? said : game.neutralControls;
      return { player, seat, controls, fresh, connected, shots: [] };
    });
    const ctx = this.context((e) => events.push(e));
    game.tick(this.head, this.scratch, all, ctx);
  }

  /** What every page does with the head. */
  private tells() {
    const { head, on } = this;
    const { run } = head;
    const day = !run || run.phase === "day";
    for (const page of on.room.pages) {
      const { mirror, world, id } = page;
      mirror.friendlyFire = head.friendly;
      mirror.carry = head.ammo;
      mirror.breaks = head.breaks;
      mirror.strength = head.police;
      mirror.tellers = run?.phase === "day";
      mirror.wallet = run?.wallet ?? null;
      mirror.shared = run?.ups ?? null;
      mirror.garage = { places: head.garage, day };
      mirror.today = this.door.todayOf(on.city, head);
      mirror.dealers.wanted = head.wanted;
      mirror.hits = head.hits[id]?.hits ?? [];
      // At night everybody is in the safehouse, also after a load.
      if (run?.phase === "night" && world && !world.shut) this.comesHome(this.seats.indexOf(id));
    }
  }
  /** The safehouse where this day begins. Null: not every city has one. */
  get den(): Unit | null {
    const { densOf, homesOf } = this.door;
    const { city } = this.on;
    const home = homesOf(city)[this.run.place];
    if (!home) return null;
    const far = ({ house: h }: Unit) => Math.hypot(h.x - home.x, h.y - home.y);
    return [...densOf(city)].sort((a, b) => far(a) - far(b))[0] ?? null;
  }
  /** In a city without a safehouse they stay where they are. */
  comesHome(n: number, night = true) {
    const { den } = this;
    if (den) this.on.me(n).comeHome(den, n, night);
  }
  /** Somebody stands in there, at a spot of its plan. */
  goes(n: number, a: number, b: number) {
    const { across, onMapOf } = this.door;
    const { den } = this;
    if (!den) throw new Error("There is no safehouse in this city");
    this.on.put(n, ...onMapOf(den, across(den, a), b));
  }
  /** Out of the safehouse, on the pavement before it. The first one who does that starts the clock of the day. */
  goesOut(n: number) {
    const { home } = this.on.room.live;
    this.on.me(n).inside = null;
    this.on.put(n, home.x, home.y);
  }

  /** Somebody taps something that everybody has to agree on. When the game refuses it, the scene stops. */
  asks(n: number, action: Action) {
    const events: TownEvent[] = [];
    const ctx = { ...this.context((e) => events.push(e)), timing: null };
    this.door.game.action?.(this.head, this.scratch, `p${n}`, action, ctx);
    this.on.room.live.town.events.push(...events);
  }
  /** The same, but the game has to refuse it. `why`: what it is, for who reads that it did not. */
  refuses(why: string, n: number, action: Action) {
    let refused = false;
    try {
      this.asks(n, action);
    } catch (e) {
      if (!(e instanceof this.door.GameError)) throw e;
      refused = true;
    }
    this.on.sure(`the game refuses ${why}`, refused);
  }
  /**
   * Everybody says where the day begins, and then it does. They wake up in that safehouse. In a city without one they stand where
   * everybody begins, as after every dawn, and the clock of the day runs at once.
   */
  begins(place: number) {
    const { on, run } = this;
    const { day } = run;
    // With one place to begin at there is nothing to say, and maybe the day began already.
    const votes = this.door.homesOf(on.city).length > 1 ? this.seats : [];
    for (const n of votes.keys()) this.asks(n, { type: "pick", place });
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
    const { run } = this.head;
    if (run?.phase === "day") on.room.live.begins(run.place);
    this.runs();
  }
}
