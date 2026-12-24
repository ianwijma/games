/**
 * The simulation core (plan R5, R7, R8, R9, host side). One class, used by the worker entry and by
 * the in-process port, so tests run the code that ships. It owns `RoundState` and the game's
 * scratch, steps at 1/30 s on an injected clock, and talks to the page with `PageToSim` and
 * `SimToPage`. Nothing here reads a system clock or `Math.random`.
 */
import { createRandom, GameError, type PlayerId } from "@games/game";
import type { Json } from "@games/protocol";
import type { Clock } from "@games/relay-core";
import {
  type ActionContext,
  type ActionRecord,
  type AnyHostTools,
  type AnyRealtimeGame,
  CONTROL_HOLD_MS,
  MAX_AHEAD_TICKS,
  MAX_CATCHUP_TICKS,
  NEAR_BYTES,
  type RealtimeResult,
  type RoundState,
  SAVE_EVERY,
  type ShotTiming,
  SNAPSHOT_EVERY,
  TICK_MS,
  TICK_RATE,
  type TickInput,
  TOOL_CALLS_PER_SECOND,
} from "./types";
import type { SeatsEvent, Verdict } from "./wire";
import type { PageToSim, SimToPage } from "./worker";

/** Float slack when comparing a clock reading with a tick's due time, ms. */
const EPS = 1e-6;
/** Ticks in a row that may throw before the run fails (one second). */
const MAX_TICK_FAILURES = 30;

interface Seat {
  id: PlayerId;
  /** Last handled control sequence; 0 = none in the current generation. */
  lastN: number;
  /** Newest valid held sample and its relay time. */
  controls: unknown;
  at: number;
  hasSample: boolean;
  /** The newest sample is the page's neutral stand-in: its aim means nothing. */
  standIn: boolean;
  /**
   * The last controls sample the rules accepted (`parseControls`), kept apart from the held input:
   * `clearHeld` does not clear it. `world` games hand it to `WorldDef.area`. Null until one came.
   */
  lastControls: unknown;
  /** Shots waiting for the next tick, each with the relay time of the sample that carried it. */
  shots: { timing: ShotTiming; at: number }[];
  connected: boolean;
}

/** One seat's answer to an `areaWant` (the `area` of a `save` message). */
type AreaAnswer = { seat: PlayerId; pieces: Json[]; s?: number };

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** UTF-8 length of a string without allocating. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4; // a surrogate pair is 4 bytes in all
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** A copy made through JSON, and the encoded size of that JSON: one stringify serves both. */
function cloneSized<T>(value: T): { copy: T; bytes: number } {
  const text = JSON.stringify(value);
  return { copy: JSON.parse(text) as T, bytes: utf8Length(text) };
}

export class RealtimeSimulation {
  private sim = 0;
  private state: RoundState<unknown> | null = null;
  private scratch: unknown = null;
  /** `world` games: the host-only world. Never copied, never posted. */
  private world: unknown = undefined;
  /** `world` games: seats the page asked area for at the next save tick, with their budgets. */
  private wanted = new Map<PlayerId, { budget: number; s?: number }>();
  private seats: Seat[] = [];
  private seatOf = new Map<PlayerId, Seat>();
  private gone = new Set<PlayerId>();
  private offset = 0;
  /** The room owner as the page last said; memory only, never part of the saved round. */
  private owner: PlayerId | null = null;
  /** The room's config as the page last said (`start`, `load`): input of the owner hooks. */
  private config: unknown = null;
  /** What the owner hooks last returned and was posted, so only a change is posted again. */
  private lastWait: number | undefined;
  private lastApprove: boolean | undefined;

  private events: [number, unknown][] = [];
  private verdicts: Verdict[] = [];
  private confirmedTick = 0;

  // -- the seat lifecycle (`lateJoin` only; all empty otherwise) --
  /** Seats that left or were kicked: removed at the next tick boundary, departures first. */
  private departing = new Set<PlayerId>();
  /** Let-ins that arrived since the last boundary, in arrival order. */
  private letIns: { player: { id: PlayerId; name: string }; connected: boolean }[] = [];
  /** Seat changes since the last batch. */
  private seatEvents: SeatsEvent[] = [];

  private running = false;
  private paused = false;
  /** A `capture` with `pause` is in force: no tick, no action, no save until `resume`. */
  private captureHeld = false;
  /** Ms the post of the last disk capture took (its structured clone); part of the next one's `block`. */
  private capturePostMs = 0;
  /** `world` games: the host term ended (`hold`): no tick, no action, no save until `unhold`. */
  private hostHeld = false;
  /** `world` games: the owner's page is hidden (`hidden`): no tick, no action, no save until shown. */
  private hidden = false;
  /** Departures that arrived under a capture pause (not `lateJoin`): applied on `resume`. */
  private heldGone: PlayerId[] = [];
  private disposed = false;
  private timer: unknown = null;
  /** Tick due times are `anchor + (sinceAnchor + 1) * TICK_MS`. */
  private anchor = 0;
  private sinceAnchor = 0;

  private outbox: SimToPage[] = [];
  private flushing = false;
  /** Consecutive ticks whose rules threw. */
  private tickFailures = 0;
  private readonly reported = new Set<string>();
  /** The `tools.tick` hook runs until it throws once; then it is off for the run. */
  private toolTick = true;
  /** Per player: ticks of the host tool calls of the last second. Memory only. */
  private toolCalls = new Map<PlayerId, number[]>();

  constructor(
    private readonly definition: AnyRealtimeGame,
    private readonly clock: Clock,
    private readonly send: (message: SimToPage) => void,
    private tools: AnyHostTools | null = null,
  ) {}

  /** The worker calls this once its loader resolved, before any round starts or loads. */
  setTools(tools: AnyHostTools | null): void {
    this.tools = tools;
  }

  // -- entry points ----------------------------------------------------------

  /** Handles one page message. */
  handle(message: PageToSim): void {
    if (this.disposed) return;
    try {
      this.process(message);
    } catch (error) {
      this.fail(error);
    }
    this.afterWork();
  }

  /** Ends the simulation at once; nothing is sent afterwards. */
  dispose(): void {
    this.disposed = true;
    this.running = false;
    this.outbox = [];
    this.cancelTimer();
  }

  /** The current round (for tests), or null. */
  current(): RoundState<unknown> | null {
    return this.state;
  }

  // -- messages --------------------------------------------------------------

  private process(m: PageToSim): void {
    switch (m.t) {
      case "start":
        this.begin(m);
        return;
      case "load":
        this.restore(m);
        return;
      case "clock":
        this.offset = m.offset;
        return;
      case "owner":
        this.owner = m.player;
        return;
      case "areaWant":
        for (const { seat, budget, s } of m.seats) {
          if (Number.isFinite(budget) && budget >= 0) {
            this.wanted.set(seat, { budget, ...(s !== undefined && { s }) });
          }
        }
        return;
      case "areaAck":
        this.areaHook("areaAck", () => this.definition.world?.areaAck(this.world, m.seat, m.news));
        return;
      case "areaReset":
        this.wanted.delete(m.seat);
        this.areaHook("areaReset", () => this.definition.world?.areaReset(this.world, m.seat));
        return;
      case "stop":
        this.running = false;
        this.paused = false;
        this.captureHeld = false;
        this.hostHeld = false;
        this.hidden = false;
        this.cancelTimer();
        return;
      case "hidden":
        if (!this.definition.world || this.hidden === m.hidden) return;
        this.hidden = m.hidden;
        if (m.hidden) this.cancelTimer();
        else if (this.running && !this.paused && !this.isHeld) this.reanchor();
        return;
      case "confirmed":
        this.confirmedTick = Math.max(this.confirmedTick, m.tick);
        // A host hold or a hidden page never unpauses: only `unhold` / showing does.
        if (this.paused && !this.hostHeld && !this.hidden && this.ahead() < MAX_AHEAD_TICKS) {
          this.paused = false;
          this.reanchor();
        }
        return;
      default:
    }
    if (!this.state || this.sim === 0) return;
    switch (m.t) {
      case "controls":
        this.onControls(m);
        return;
      case "action":
        this.onAction(m);
        return;
      case "connected": {
        const seat = this.seatOf.get(m.player);
        if (!seat) {
          // A let-in still queued: the state at the tick boundary counts, not the one at the tap.
          for (const entry of this.letIns) {
            if (entry.player.id === m.player) entry.connected = m.connected;
          }
          return;
        }
        seat.connected = m.connected;
        if (!m.connected) this.clearHeld(seat);
        return;
      }
      case "gone":
        if (this.late) {
          // A let-in still queued for a peer that left must not seat it.
          this.letIns = this.letIns.filter((x) => x.player.id !== m.player);
          if (this.seatOf.has(m.player)) this.departing.add(m.player);
          // Held by the host term: no tick comes, so it is applied now, at the held tick.
          if ((this.hostHeld || this.hidden) && this.running) this.boundary();
          return;
        }
        if (this.captureHeld) {
          // A paused capture applies nothing: the departure waits for `resume`.
          if (!this.heldGone.includes(m.player)) this.heldGone.push(m.player);
          return;
        }
        if (this.running && this.knockOut(m.player)) this.checkResult();
        return;
      case "capture":
        this.capture(m);
        return;
      case "resume":
        this.release();
        return;
      case "hold":
        this.hold();
        return;
      case "rebind":
        this.rebind(m);
        return;
      case "unhold":
        this.unhold(m);
        return;
      case "letin":
        if (this.late && this.running) {
          this.letIns = this.letIns.filter((x) => x.player.id !== m.player.id);
          this.letIns.push({ player: m.player, connected: m.connected !== false });
        }
        return;
      case "full":
        this.flushBatch();
        this.emitState("full", this.state);
        return;
      default:
    }
  }

  /** `capture`: a copy of the round now, which is a tick boundary (messages never run inside a tick). */
  private capture(m: Extract<PageToSim, { t: "capture" }>): void {
    const state = this.state;
    if (!state) return;
    if (m.pause && this.running) {
      this.captureHeld = true;
      this.cancelTimer();
    }
    const started = this.clock.now();
    const block = () => Math.max(0, this.clock.now() - started) + this.capturePostMs;
    const world = this.definition.world;
    if (!world) {
      const copy = clone(state);
      this.emit({ t: "captured", sim: this.sim, id: m.id, state: copy, block: block() });
      return;
    }
    // The world is serialised here, at the tick boundary the head is copied at: one tick for both.
    let save: Json;
    try {
      save = world.toSave(state.game, this.world);
    } catch (error) {
      // No answer: the page's capture times out and the world goes on.
      this.report("toSave threw", error);
      return;
    }
    const copy = clone(state);
    this.emit({ t: "captured", sim: this.sim, id: m.id, state: copy, save, block: block() });
  }

  /** Runs one area hook of the world; a throw is logged once and skipped. */
  private areaHook(what: string, call: () => void): void {
    if (!this.definition.world || !this.state) return;
    try {
      call();
    } catch (error) {
      this.report(`${what} threw`, error);
    }
  }

  /** `resume`: the pause of a capture ends; time goes on from now (nothing is caught up). */
  private release(): void {
    if (!this.captureHeld) return;
    this.captureHeld = false;
    if (!this.running) return;
    // Under a host hold the clock is re-anchored by `unhold`, a hidden page by showing it.
    if (!this.hostHeld && !this.hidden) this.reanchor();
    const gone = this.heldGone.splice(0);
    let changed = false;
    for (const player of gone) if (this.knockOut(player)) changed = true;
    if (changed) this.checkResult();
  }

  /** Any hold is in force (capture, host term, hidden page): no tick, no action, no save. */
  private get isHeld(): boolean {
    return this.captureHeld || this.hostHeld || this.hidden;
  }

  /** `hold` (2C): the host term ended. No ticks; what was not sent yet is dropped. */
  private hold(): void {
    this.hostHeld = true;
    this.cancelTimer();
    // Verdicts stay in `acts`, so a retried action gets its stored answer.
    this.outbox = [];
    this.events = [];
    this.verdicts = [];
    this.seatEvents = [];
  }

  /**
   * `rebind` (2C): the new host term takes the run. No old input survives, the missing seats this
   * worker still has depart (once: a repeated rebind finds them gone), the world epoch moves, and
   * the head at this (held) tick goes back in one `captured`, which is where the page reads the seats.
   */
  private rebind(m: Extract<PageToSim, { t: "rebind" }>): void {
    const state = this.state;
    if (!this.hostHeld || !state || !this.definition.world || m.sim <= this.sim) return;
    this.sim = m.sim;
    this.offset = m.offset;
    // Nothing this run held may reach the new term: input, shots, sequence numbers.
    this.events = [];
    this.verdicts = [];
    this.seatEvents = [];
    this.letIns = [];
    this.departing.clear();
    // The seating is the worker's own: a rebind never takes `seats` or `seatGen` from a head (a
    // refused capture rebinds again, and an older head would move them back).
    for (const seat of this.seats) this.clearHeld(seat);
    if (this.late) {
      // Each departure is one `seatGen` step, applied at this held tick.
      for (const id of m.missing) if (this.seatOf.has(id)) this.departing.add(id);
      this.boundary();
    } else this.knockOutMany(m.missing);
    this.events = [];
    this.verdicts = [];
    this.seatEvents = [];
    this.outbox = [];
    state.worldEpoch = (state.worldEpoch ?? 1) + 1;
    if (this.running) this.checkResult();
    const { copy, bytes } = cloneSized(state);
    this.emit({ t: "captured", sim: this.sim, state: copy, bytes });
  }

  /** `unhold` (2C): the capture was confirmed. The held time is not caught up. */
  private unhold(m: Extract<PageToSim, { t: "unhold" }>): void {
    const state = this.state;
    if (!this.hostHeld || !state || m.sim !== this.sim || m.tick !== state.tick) return;
    this.confirmedTick = m.tick;
    this.hostHeld = false;
    this.paused = false;
    if (this.running && !this.captureHeld && !this.hidden) this.reanchor();
  }

  private begin(m: Extract<PageToSim, { t: "start" }>): void {
    this.cancelTimer();
    // From here on, so a round that cannot be made says so as the run the page is waiting for.
    this.sim = m.sim;
    this.owner = m.owner ?? null;
    const def = this.definition;
    const random = createRandom(m.seed);
    const game = def.setup({ players: m.players, config: m.config, random, round: m.round });
    if (def.world) this.world = def.world.create({ config: m.config, seed: m.seed, save: null });
    const state: RoundState<unknown> = {
      f: 1,
      round: m.round,
      tick: 0,
      rng: random.state,
      seats: m.players.map((p) => p.id),
      ...(this.late && { seatGen: 0 }),
      ...(def.world && { worldEpoch: 1 }),
      game,
      batch: 0,
      acts: {},
      ...(this.tools && { tools: true as const }),
    };
    this.config = m.config;
    this.install(m.sim, state, m.offset);
    this.evalHooks();
    this.emitState("full", state);
    this.launch();
  }

  private restore(m: Extract<PageToSim, { t: "load" }>): void {
    this.cancelTimer();
    this.sim = m.sim;
    this.owner = m.owner ?? null;
    const state = clone(m.state);
    // Every run start (Start, Continue, import, restore, takeover) is on or off by this build
    // alone, whatever the save or the room's checkpoint carried.
    if (m.own) {
      if (this.tools) state.tools = true;
      else delete state.tools;
    }
    if (this.late) state.seatGen ??= 0;
    this.config = m.config ?? null;
    const worldDef = this.definition.world;
    if (worldDef) {
      // The world is built before anything runs on the head: `playerGone` of a missing seat sees it.
      if (!m.world) throw new Error("a world game needs its world to load (no `world` in `load`)");
      this.world = worldDef.create({ config: this.config, seed: m.world.seed, save: m.world.save });
      // A build without tool code takes the cheats a loaded world carried back to normal.
      if (m.own && !this.tools) worldDef.withoutTools?.(state.game, this.world);
    }
    this.install(m.sim, state, m.offset);
    // All missing seats first, then the result (the order of the relay's list decides nothing).
    // Their events are already part of the state we hand out, so they are not batched.
    if (this.late) {
      // Departed while there was no host: removed at the first tick, like any departure.
      for (const id of m.missing ?? []) if (this.seatOf.has(id)) this.departing.add(id);
    } else this.knockOutMany(m.missing ?? []);
    this.events = [];
    this.verdicts = [];
    const result = this.definition.result(state.game);
    this.evalHooks();
    this.emitState("full", state);
    if (result) {
      this.running = false;
      this.emit({ t: "over", sim: this.sim, state: clone(state), result });
      return;
    }
    this.launch();
  }

  private install(sim: number, state: RoundState<unknown>, offset: number): void {
    this.sim = sim;
    this.state = state;
    this.offset = offset;
    this.scratch = this.definition.createScratch(state.game, {
      tick: state.tick,
      seats: state.seats,
    });
    this.seats = state.seats.map((id) => this.newSeat(id, true));
    this.seatOf = new Map(this.seats.map((s) => [s.id, s]));
    this.wanted = new Map();
    this.gone = new Set();
    this.departing = new Set();
    this.letIns = [];
    this.seatEvents = [];
    this.events = [];
    this.verdicts = [];
    this.confirmedTick = state.tick;
    this.paused = false;
    this.captureHeld = false;
    this.hostHeld = false;
    this.hidden = false;
    this.heldGone = [];
    this.toolTick = true;
    this.toolCalls = new Map();
    this.lastWait = undefined;
    this.lastApprove = undefined;
  }

  /**
   * The owner hooks (`ownerWaitMs`, `approveJoiners`) on the current state; a changed value is
   * posted to the page, which tells the relay. Pure rules, so a throw is logged and skipped.
   */
  private evalHooks(): void {
    const def = this.definition;
    const state = this.state;
    if (!state || (!def.ownerWaitMs && !def.approveJoiners)) return;
    let wait: number | undefined;
    let approve: boolean | undefined;
    try {
      if (def.ownerWaitMs) {
        const ms = def.ownerWaitMs(this.config, state.game);
        if (typeof ms === "number" && Number.isFinite(ms) && ms !== this.lastWait) wait = ms;
      }
      if (def.approveJoiners) {
        const value = def.approveJoiners(this.config, state.game) === true;
        if (value !== this.lastApprove) approve = value;
      }
    } catch (error) {
      this.report("an owner hook threw", error);
      return;
    }
    if (wait === undefined && approve === undefined) return;
    if (wait !== undefined) this.lastWait = wait;
    if (approve !== undefined) this.lastApprove = approve;
    this.emit({
      t: "hooks",
      sim: this.sim,
      ...(wait !== undefined && { ownerWaitMs: wait }),
      ...(approve !== undefined && { approveJoiners: approve }),
    });
  }

  private launch(): void {
    this.running = true;
    this.reanchor();
  }

  private get late(): boolean {
    return this.definition.lateJoin === true;
  }

  private newSeat(id: PlayerId, connected: boolean): Seat {
    return {
      id,
      lastN: 0,
      controls: this.definition.neutralControls,
      at: 0,
      hasSample: false,
      standIn: false,
      lastControls: null,
      shots: [],
      connected,
    };
  }

  // -- the seat lifecycle (`lateJoin`) ---------------------------------------

  /**
   * A tick boundary: departures first, then admissions, in arrival order (so a leave and a new
   * join never hold more than `maxPlayers` seats). Returns true when a seat changed; the head is
   * then saved at once, so the relay stores a head holding the new seat as soon as it can.
   * Also runs before an action is handled: admissions come before the tick's actions.
   */
  private boundary(): boolean {
    if (!this.late || (this.departing.size === 0 && this.letIns.length === 0)) return false;
    const state = this.state as RoundState<unknown>;
    const def = this.definition;
    let changed = false;
    if (this.departing.size > 0) {
      // Events up to now belong to the old seats: they get their own batch first.
      this.flushBatch();
      const leaving = state.seats.filter((id) => this.departing.has(id));
      this.departing.clear();
      for (const id of leaving) {
        // Its knock-out events travel under the old seating: knock out, flush, then remove the seat.
        this.knockOut(id);
        this.flushBatch();
        state.seats = state.seats.filter((s) => s !== id);
        this.seats = this.seats.filter((s) => s.id !== id);
        this.seatOf.delete(id);
        this.gone.delete(id);
        this.toolCalls.delete(id);
        delete state.acts[id];
        state.seatGen = (state.seatGen ?? 0) + 1;
        this.seatEvents.push({ g: state.seatGen, seats: [...state.seats] });
        changed = true;
      }
    }
    const entries = this.letIns;
    this.letIns = [];
    for (const { player, connected } of entries) {
      // Guards: not seated already, a seat free. A failed guard changes nothing.
      if (this.seatOf.has(player.id) || state.seats.length >= def.maxPlayers) continue;
      if (def.admit) {
        let why: string | null;
        try {
          why = def.admit(state.game, { id: player.id, name: player.name });
        } catch (error) {
          this.report("admit threw", error);
          why = "Something went wrong";
        }
        if (typeof why === "string") {
          this.emit({ t: "refused", sim: this.sim, player: player.id, why });
          continue;
        }
      }
      this.flushBatch();
      state.seats.push(player.id);
      const seat = this.newSeat(player.id, connected);
      this.seats.push(seat);
      this.seatOf.set(player.id, seat);
      state.seatGen = (state.seatGen ?? 0) + 1;
      const ctx = this.context(state.tick, null);
      try {
        def.playerJoined?.(state.game, this.scratch, { id: player.id, name: player.name }, ctx);
      } catch (error) {
        this.report("playerJoined threw", error);
      } finally {
        ctx.done();
      }
      this.seatEvents.push({ g: state.seatGen, seats: [...state.seats] });
      changed = true;
    }
    if (changed) {
      // The seats event goes out before the save, so a guest never drops a snapshot in between.
      this.flushBatch();
      this.emitState("save", state);
    }
    return changed;
  }

  // -- controls (R7) ---------------------------------------------------------

  private onControls(m: Extract<PageToSim, { t: "controls" }>): void {
    const seat = this.seatOf.get(m.player);
    if (!seat || this.gone.has(m.player)) return;
    if (m.n <= seat.lastN) return;
    let parsed: unknown;
    try {
      parsed = this.definition.parseControls
        ? this.definition.parseControls(m.controls)
        : m.controls;
    } catch {
      return;
    }
    if (parsed === null || parsed === undefined) return;
    seat.lastN = m.n;
    seat.controls = parsed;
    // The stand-in sample of an input-off page means nothing for a view: only a real one counts.
    if (m.standIn !== true) seat.lastControls = parsed;
    seat.at = m.at;
    seat.hasSample = true;
    seat.standIn = m.standIn === true;
    if (m.shot) {
      seat.shots.push({ timing: m.shot, at: m.at });
      if (seat.shots.length > 32) seat.shots.shift(); // a stalled loop must not let this grow
    }
  }

  private clearHeld(seat: Seat): void {
    seat.controls = this.definition.neutralControls;
    seat.hasSample = false;
    seat.standIn = false;
    seat.shots = [];
    seat.lastN = 0;
  }

  // -- actions (R8) ----------------------------------------------------------

  private onAction(m: Extract<PageToSim, { t: "action" }>): void {
    const state = this.state as RoundState<unknown>;
    // A paused capture applies nothing; the guest asks again after `resume` (no verdict is stored).
    if (!this.running || this.isHeld) return;
    // Admissions come before the tick's actions, so a let-in that is already here goes first.
    this.boundary();
    if (!this.seatOf.has(m.player) || this.departing.has(m.player)) return;
    const stored = state.acts[m.player];
    if (stored && m.n < stored.n) return;
    if (stored && m.n === stored.n) {
      this.verdicts.push(verdictOf(m.player, stored));
      return;
    }
    const record: ActionRecord = { n: m.n, ok: true };
    const ctx = this.context(state.tick, m.shot ?? null);
    let resync = false;
    try {
      if (isToolsAction(m.action)) {
        // Never reaches the game's `parseAction`. Refused like any bad action unless this round is
        // a tools round and this worker has the tool code.
        resync = this.toolCall(state, m.player, m.action, ctx);
      } else {
        const action = this.definition.parseAction
          ? this.definition.parseAction(m.action)
          : defaultParseAction(m.action);
        this.definition.action(state.game, this.scratch, m.player, action, ctx);
      }
    } catch (error) {
      record.ok = false;
      if (isGameError(error)) record.error = error.message;
      else {
        // A rules bug must not stop the round, and a retry must not crash the next host as well:
        // the action is refused with a generic message and the loop goes on.
        this.report("an action threw", error);
        record.error = "Something went wrong";
      }
    } finally {
      ctx.done();
    }
    state.acts[m.player] = record;
    this.verdicts.push(verdictOf(m.player, record));
    if (this.checkResult()) return;
    if (resync) {
      // The call changed the state's shape: everyone gets the whole round (events and this
      // verdict first, in a batch the copy already counts).
      this.flushBatch();
      this.emitState("full", state, true);
    }
  }

  /**
   * One `@tools` call. Returns true when the tool asked for a resync. Throws GameError to refuse.
   */
  private toolCall(
    state: RoundState<unknown>,
    player: PlayerId,
    action: { id?: unknown; args?: unknown },
    ctx: ActionContext<unknown>,
  ): boolean {
    const tools = this.tools;
    if (!state.tools || !tools) throw new GameError("invalid action");
    const { id } = action;
    if (typeof id !== "string" || id === "" || id.length > 64)
      throw new GameError("invalid action");
    const recent = (this.toolCalls.get(player) ?? []).filter((t) => state.tick - t < TICK_RATE);
    if (recent.length >= TOOL_CALLS_PER_SECOND) {
      this.toolCalls.set(player, recent);
      throw new GameError("Slow down");
    }
    recent.push(state.tick);
    this.toolCalls.set(player, recent);
    const result = tools.apply(state.game, this.scratch, player, id, action.args, ctx);
    if (result.note !== null && result.note !== undefined) {
      this.emit({ t: "note", sim: this.sim, player, text: result.note });
    }
    return result.resync === true;
  }

  private knockOut(player: PlayerId): boolean {
    const state = this.state as RoundState<unknown>;
    const seat = this.seatOf.get(player);
    if (!seat || this.gone.has(player)) return false;
    this.gone.add(player);
    this.clearHeld(seat);
    seat.connected = false;
    const ctx = this.context(state.tick, null);
    try {
      this.definition.playerGone(state.game, this.scratch, player, ctx);
    } catch (error) {
      this.report("playerGone threw", error);
    } finally {
      ctx.done();
    }
    return true;
  }

  /** Knocks out several seats at once, each once: through `playersGone` when the game has it. */
  private knockOutMany(players: readonly PlayerId[]): void {
    const list = [...new Set(players)].filter((p) => this.seatOf.has(p) && !this.gone.has(p));
    const batch = this.definition.playersGone;
    if (!batch) {
      for (const player of list) this.knockOut(player);
      return;
    }
    if (list.length === 0) return;
    const state = this.state as RoundState<unknown>;
    for (const player of list) {
      this.gone.add(player);
      const seat = this.seatOf.get(player) as Seat;
      this.clearHeld(seat);
      seat.connected = false;
    }
    const ctx = this.context(state.tick, null);
    try {
      batch.call(this.definition, state.game, this.scratch, list, ctx);
    } catch (error) {
      this.report("playersGone threw", error);
    } finally {
      ctx.done();
    }
  }

  // -- the loop (R5, R9) -----------------------------------------------------

  private ahead(): number {
    return (this.state?.tick ?? 0) - this.confirmedTick;
  }

  private reanchor(): void {
    this.anchor = this.clock.now();
    this.sinceAnchor = 0;
  }

  private due(): number {
    return this.anchor + (this.sinceAnchor + 1) * TICK_MS;
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.clock.clearTimer(this.timer);
    this.timer = null;
  }

  private afterWork(): void {
    if (this.running && !this.paused && !this.isHeld && !this.disposed) {
      // Handle anything already due, then wait for the next tick.
      this.advance();
      this.schedule();
    }
    this.flushOutbox();
  }

  private schedule(): void {
    if (this.timer !== null || !this.running || this.paused || this.isHeld || this.disposed) return;
    const wait = Math.max(0, this.due() - this.clock.now() - EPS);
    this.timer = this.clock.setTimer(() => {
      this.timer = null;
      if (this.disposed) return;
      this.afterWork();
    }, wait);
  }

  /** Runs every due tick, at most MAX_CATCHUP_TICKS, and drops the rest of a longer gap. */
  private advance(): void {
    const now = this.clock.now();
    let ran = 0;
    try {
      while (this.running && now + EPS >= this.due()) {
        if (this.ahead() >= MAX_AHEAD_TICKS) {
          this.paused = true;
          this.emit({ t: "waiting", sim: this.sim, tick: this.state?.tick ?? 0 });
          return;
        }
        if (ran >= MAX_CATCHUP_TICKS) {
          this.reanchor();
          return;
        }
        this.runTick(now);
        ran++;
        this.sinceAnchor++;
      }
    } catch (error) {
      this.fail(error);
    }
  }

  private runTick(now: number): void {
    const state = this.state as RoundState<unknown>;
    if (this.late) {
      this.boundary();
      if (this.checkResult()) return; // a departure can end the round
    }
    const relayNow = now + this.offset;
    const inputs: TickInput<unknown>[] = this.seats.map((seat, index) => {
      const live =
        seat.connected &&
        seat.hasSample &&
        relayNow - seat.at < CONTROL_HOLD_MS &&
        !this.gone.has(seat.id);
      const input: TickInput<unknown> = {
        player: seat.id,
        seat: index,
        controls: live ? seat.controls : this.definition.neutralControls,
        fresh: live && !seat.standIn,
        // A firing sample older than the hold time is stale (a late "fire"): it must not fire, however
        // fresh the newest sample is. Each shot is judged by its own sample time.
        shots:
          seat.connected && !this.gone.has(seat.id)
            ? seat.shots.filter((s) => relayNow - s.at < CONTROL_HOLD_MS).map((s) => s.timing)
            : [],
        connected: seat.connected,
      };
      seat.shots = [];
      return input;
    });
    const ctx = this.context(state.tick + 1, null);
    if (this.toolTick && state.tools && this.tools?.tick) {
      try {
        this.tools.tick(state.game, this.scratch, ctx);
      } catch (error) {
        this.report("the tool tick threw; it is off for this run", error);
        this.toolTick = false;
      }
    }
    try {
      this.definition.tick(state.game, this.scratch, inputs, ctx);
      this.tickFailures = 0;
    } catch (error) {
      // The tick counts anyway (time moves on) and the loop continues; a tick that throws every
      // time for a whole second (30 ticks in a row) fails the run as before.
      this.report("a tick threw", error);
      if (++this.tickFailures >= MAX_TICK_FAILURES) throw error;
    } finally {
      ctx.done();
    }
    state.tick += 1;
    if (this.checkResult()) return;
    this.evalHooks();
    if (state.tick % SNAPSHOT_EVERY === 0) this.flushSnapshot();
    if (state.tick % SAVE_EVERY === 0) {
      this.emitState("save", state, false, this.areaFor(state));
    }
  }

  /**
   * `world` games, at a save tick: the pieces of every seat the page asked for, in the order it
   * asked, computed in the worker where the world is. A seat that is gone or not seated gets an
   * empty answer, so the page's request is closed either way.
   */
  private areaFor(state: RoundState<unknown>): AreaAnswer[] | undefined {
    const world = this.definition.world;
    if (!world || this.wanted.size === 0) return undefined;
    const answers: AreaAnswer[] = [];
    for (const [id, { budget, s }] of this.wanted) {
      const seat = this.seatOf.get(id);
      let pieces: Json[] = [];
      if (seat && !this.gone.has(id)) {
        try {
          const made = world.area(
            this.world,
            state.game,
            id,
            (seat.lastControls ?? null) as never,
            budget,
          );
          if (Array.isArray(made)) pieces = made;
        } catch (error) {
          this.report("area threw", error);
        }
      }
      answers.push({ seat: id, pieces, ...(s !== undefined && { s }) });
    }
    this.wanted.clear();
    return answers;
  }

  /**
   * `world` games with a `near`: what each connected seat gets with this snapshot, or undefined when
   * nobody gets anything. Measured here, not on the page: the owner's page also has to draw.
   */
  private nearFor(state: RoundState<unknown>): [PlayerId, Json][] | undefined {
    const world = this.definition.world;
    if (!world?.near) return undefined;
    const list: [PlayerId, Json][] = [];
    for (const seat of this.seats) {
      if (!seat.connected || this.gone.has(seat.id)) continue;
      try {
        const controls = (seat.lastControls ?? null) as never;
        const made = world.near(this.world, state.game, seat.id, controls) ?? null;
        if (made === null) continue;
        const bytes = utf8Length(JSON.stringify(made));
        if (bytes <= NEAR_BYTES) list.push([seat.id, made]);
        else {
          this.report(
            `a near value is over the limit of ${NEAR_BYTES} bytes and was left out`,
            `${bytes} bytes for ${seat.id}`,
          );
        }
      } catch (error) {
        this.report("near threw", error);
      }
    }
    return list.length > 0 ? list : undefined;
  }

  /** A `full` or `save` message: a copy of the round and its encoded size. */
  private emitState(
    t: "full" | "save",
    state: RoundState<unknown>,
    all = false,
    area?: AreaAnswer[],
  ): void {
    const { copy, bytes } = cloneSized(state);
    if (t === "save") {
      this.emit({ t, sim: this.sim, state: copy, bytes, ...(area && { area }) });
      return;
    }
    this.emit(
      all
        ? { t, sim: this.sim, state: copy, bytes, all: true }
        : { t, sim: this.sim, state: copy, bytes },
    );
  }

  // -- output ----------------------------------------------------------------

  /** Context whose `random` writes its state back on `done()`. */
  private context(tick: number, timing: ShotTiming | null) {
    const state = this.state as RoundState<unknown>;
    const random = createRandom(state.rng);
    return {
      world: this.world,
      tick,
      random,
      seats: state.seats,
      timing,
      emit: (event: unknown) => {
        this.events.push([tick, event]);
      },
      owner: this.owner,
      keep: (key: string, value: Json) => {
        // Posted at once (not with the batch): it precedes every later save and full game.
        this.emit({ t: "keep", sim: this.sim, key, value: clone(value) });
      },
      done: () => {
        state.rng = random.state;
      },
    };
  }

  /** After a tick, action or playerGone: ends the round if the rules say so. */
  private checkResult(): boolean {
    const state = this.state as RoundState<unknown>;
    const result: RealtimeResult | null = this.definition.result(state.game);
    if (!result) return false;
    this.running = false;
    this.cancelTimer();
    this.flushSnapshot();
    this.emit({ t: "over", sim: this.sim, state: clone(state), result });
    return true;
  }

  private flushSnapshot(): void {
    const state = this.state as RoundState<unknown>;
    const snapshot = this.definition.snapshot(state.game, this.scratch);
    const near = this.nearFor(state);
    this.emit({
      t: "snapshot",
      sim: this.sim,
      tick: state.tick,
      acks: this.seats.map((s) => s.lastN),
      snapshot,
      ...(this.late && { sg: state.seatGen ?? 0 }),
      ...(near && { near }),
    });
    this.flushBatch();
  }

  /** One numbered batch if there are events, verdicts or seat changes. */
  private flushBatch(): void {
    if (this.events.length === 0 && this.verdicts.length === 0 && this.seatEvents.length === 0) {
      return;
    }
    const state = this.state as RoundState<unknown>;
    state.batch += 1;
    this.emit({
      t: "batch",
      sim: this.sim,
      b: state.batch,
      events: this.events,
      verdicts: this.verdicts,
      ...(this.seatEvents.length > 0 && { seats: this.seatEvents }),
    });
    this.events = [];
    this.verdicts = [];
    this.seatEvents = [];
  }

  private emit(message: SimToPage): void {
    this.outbox.push(message);
  }

  private flushOutbox(): void {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.outbox.length > 0 && !this.disposed) {
        const message = this.outbox.shift() as SimToPage;
        if (message.t !== "captured" || message.id === undefined) {
          this.send(message);
          continue;
        }
        // Posting a capture clones it here, on the simulation's time.
        const started = this.clock.now();
        this.send(message);
        this.capturePostMs = Math.max(0, this.clock.now() - started);
      }
    } finally {
      this.flushing = false;
    }
  }

  /** Logs a rules exception once per simulation, not 30 times a second. */
  private report(what: string, error: unknown): void {
    if (this.reported.has(what)) return;
    this.reported.add(what);
    console.error(`realtime: ${what}; the round goes on`, error);
  }

  private fail(error: unknown): void {
    this.running = false;
    this.cancelTimer();
    this.emit({
      t: "error",
      sim: this.sim,
      message: error instanceof Error ? error.message : String(error),
      ...(isGameError(error) && { show: true as const }),
    });
  }
}

function verdictOf(p: PlayerId, record: ActionRecord): Verdict {
  const verdict: Verdict = { p, n: record.n, ok: record.ok };
  if (record.error !== undefined) verdict.m = record.error;
  return verdict;
}

function isGameError(error: unknown): error is Error {
  return error instanceof GameError || (error instanceof Error && error.name === "GameError");
}

function isToolsAction(raw: unknown): raw is { type: "@tools"; id?: unknown; args?: unknown } {
  return typeof raw === "object" && raw !== null && (raw as { type?: unknown }).type === "@tools";
}

function defaultParseAction(raw: unknown): { type: string } {
  if (
    typeof raw === "object" &&
    raw !== null &&
    typeof (raw as { type?: unknown }).type === "string"
  ) {
    return raw as { type: string };
  }
  throw new GameError("invalid action");
}
