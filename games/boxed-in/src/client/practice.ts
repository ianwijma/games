/**
 * The practice round's engine: a solo round that runs on this page, with no room and no relay. It
 * builds a round with the real rules (`game.setup`, `game.tick`, `game.action`), steps it at
 * `TICK_RATE`, and gives the real Board a fake `RealtimeHandle`, so the Board, the sticks and the
 * keys are the real ones. Two seats: you and a cardboard dummy that stands still.
 *
 * What is scripted: the glide is slow so the card waits for "Hop off"; loot is put on the ground per
 * coach step (`enter`); you are never knocked out (health has a floor); the dummy comes back when a
 * step needs it; a "win" never ends the round; the lid stays hidden until its step, then runs ten
 * times faster. Timers live here, never in the rules.
 */
import { createRandom, GameError } from "@games/game";
import type {
  ActionAnswer,
  FrameEvent,
  RealtimeContext,
  RealtimeFrame,
  RealtimeHandle,
  RealtimeView,
  ReceivedSnapshot,
  RoundState,
  TickInput,
} from "@games/realtime";
import { INTERPOLATION_DELAY_MS, TICK_RATE } from "@games/realtime";
import { game } from "../game";
import { glidePos } from "../rules/dropin";
import { addLoot, emitInventory } from "../rules/loot";
import { parseAction } from "../rules/parse";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  KIND,
  NEUTRAL_CONTROLS,
  type Snapshot,
  type State,
} from "../rules/types";
import { GUNS } from "../rules/weapons";
import { freeSpot, isFree, mapOf, segmentWallHit } from "../rules/world";
import { insideLid, lidAt } from "../rules/zone";
import type { CoachEvent, Obs, StepId } from "./coach";

export type PracticeHandle = RealtimeHandle<State, Controls, Action, Snapshot, Event>;
export type PracticeFrame = RealtimeFrame<State, Snapshot, Event>;

export const PRACTICE_CONFIG: Config = { map: "test", lid: "normal" };
export const YOU = "you";
export const DUMMY = "dummy";
const IDS = [YOU, DUMMY];
const SEAT_YOU = 0;
const SEAT_DUMMY = 1;

/** The glide lasts a minute, so the card hovers until the player hops off. */
const GLIDE_TICKS = 60 * TICK_RATE;
/** A tick no schedule reaches: the lid has not started. */
const FAR = 1e9;
/** The lid step runs the lid this many times faster than a real round (about 6 s warn, 6 s shrink). */
const LID_PACE = 10;
/** You are never knocked out: health does not go below this. */
const LOW_HP = 20;
const SNAPSHOT_EVERY = 2;
const MS_PER_TICK = 1000 / TICK_RATE;
const PUMP_MS = 16;
const MAX_CATCHUP_MS = 250;

export interface PracticeOptions {
  seed?: number;
  /** Local clock in ms. Default `performance.now()`. */
  now?: () => number;
}

export interface Practice {
  handle: PracticeHandle;
  /** The live round state (read only; tests look at it). */
  state: State;
  /** What the Board gets as `view`. A new object whenever the inventory or the ground changed. */
  view(): RealtimeView<State>;
  /** Called when `view()` has a new value. */
  subscribe(listener: () => void): () => void;
  /** Called after every tick with what the coach needs. */
  onTick(listener: (prev: Obs, next: Obs, events: readonly CoachEvent[]) => void): () => void;
  /** The coach moved to this step: put what it needs on the ground. */
  enter(id: StepId): void;
  observe(): Obs;
  /** Runs `n` ticks now (the timer calls this; tests call it directly). */
  step(n?: number): void;
  start(): void;
  stop(): void;
}

/** What the coach sees of a round. Pure: the lid is read at `tick`. */
export function observe(state: State, tick: number): Obs {
  const me = state.players[SEAT_YOU];
  const dummy = state.players[SEAT_DUMMY];
  const rects = state.lid.r;
  let lidMoving = false;
  let inOpening = false;
  if (rects.length > 0 && me) {
    const now = lidAt(rects, tick, state.lid.pace ?? 1, state.lid.k, state.lid.at);
    lidMoving = now.phase >= 1;
    // Phase n is warn/shrink of stage floor(n / 2) + 1; the opening is the stage's target.
    const target = rects[Math.min(Math.floor(now.phase / 2) + 1, rects.length - 1)];
    inOpening = target !== undefined && insideLid(target, me.x, me.y);
  }
  return {
    tick,
    x: me?.x ?? 0,
    y: me?.y ?? 0,
    gliding: me?.gliding ?? false,
    hp: me?.hp ?? 0,
    hasGun: me ? me.guns.some((g) => g !== null) : false,
    heals: me?.heals ?? 0,
    healing: (me?.healAt ?? 0) > 0,
    dummyAlive: dummy?.alive ?? false,
    lidMoving,
    inOpening,
  };
}

/**
 * Square lids nested around `(cx, cy)`: the board, then the openings. The last one never closes to
 * a point, so a slow player can still get inside and finish the step.
 */
export function practiceLid(cx: number, cy: number, width: number, height: number): number[][] {
  const box = (s: number): number[] => [cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2];
  return [[0, 0, width, height], box(16), box(10), box(6), box(3.5), box(3.5)];
}

export function createPractice(options: PracticeOptions = {}): Practice {
  const now =
    options.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const seed = options.seed ?? 20240607;

  const state = game.setup({
    players: IDS.map((id) => ({ id, name: id })),
    config: PRACTICE_CONFIG,
    random: createRandom(seed),
    round: 1,
  });
  // Loot is scripted per step. A short, slow glide along the open top of the test map.
  state.loot = [];
  state.nextLoot = 1;
  state.firstDrop = 1;
  state.path = [4, 8, 34, 8];
  state.glideTicks = GLIDE_TICKS;
  state.players.forEach((p, seat) => {
    [p.x, p.y] = glidePos(state, seat, 0);
  });
  state.lid = { n: 0, r: [], k: 1, at: FAR };
  const scratch = game.createScratch(state, { tick: 0, seats: IDS });
  const random = createRandom(seed + 1);
  const map = mapOf(state);

  const live: RoundState<State> = {
    f: 1,
    round: 1,
    tick: 0,
    rng: 0,
    seats: IDS,
    game: state,
    batch: 0,
    acts: {},
  };
  const me = () => state.players[SEAT_YOU] as State["players"][number];
  const dummy = () => state.players[SEAT_DUMMY] as State["players"][number];

  let held: Controls = NEUTRAL_CONTROLS;
  let fireLatch = false;
  const frameEvents: FrameEvent<Event>[] = [];
  let tickEvents: Event[] = [];
  let actEvents: CoachEvent[] = [];
  const snaps: ReceivedSnapshot<Snapshot>[] = [];
  let restoredPending = true;
  let dirty = true;
  const viewListeners = new Set<() => void>();
  const tickListeners = new Set<(prev: Obs, next: Obs, events: readonly CoachEvent[]) => void>();

  const ctx = (): RealtimeContext<Event> => ({
    tick: live.tick,
    random,
    seats: IDS,
    emit(e) {
      // The practice never ends: nobody "wins".
      if (e.t === "win") return;
      frameEvents.push({ tick: live.tick, event: e });
      tickEvents.push(e);
      dirty = true;
    },
  });

  const pushSnapshot = (at: number): void => {
    snaps.push({ tick: live.tick, at, acks: [], snapshot: game.snapshot(state, scratch) });
    if (snaps.length > 8) snaps.shift();
  };
  pushSnapshot(now() - 500);

  let cachedView: RealtimeView<State> | null = null;
  const refreshView = (): void => {
    dirty = false;
    cachedView = {
      round: 1,
      seat: SEAT_YOU,
      game: { ...live, game: structuredClone(state) },
      result: null,
      overlay: null,
      inputEnabled: true,
      spectate: null,
    };
    for (const l of [...viewListeners]) l();
  };
  refreshView();

  // -- the script ------------------------------------------------------------

  /** A free spot `dist` tiles from you with a clear line, trying `from` first and turning away. */
  function spotAhead(dist: number, from: number): [number, number] {
    const p = me();
    for (let i = 0; i < 16; i++) {
      const a = from + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
      const x = p.x + Math.cos(a) * dist;
      const y = p.y + Math.sin(a) * dist;
      if (!isFree(map, x, y, 0.7) || segmentWallHit(map, p.x, p.y, x, y) !== null) continue;
      if (state.loot.some((l) => Math.hypot(l[2] - x, l[3] - y) < 1.5)) continue;
      return [x, y];
    }
    return freeSpot(state, p.x + Math.cos(from) * dist, p.y + Math.sin(from) * dist, SEAT_YOU);
  }

  function dropDummy(dist: number): void {
    const d = dummy();
    const [x, y] = spotAhead(dist, me().aim);
    d.alive = true;
    d.gliding = false;
    d.hp = 100;
    d.place = 0;
    d.x = x;
    d.y = y;
    ctx().emit({ t: "land", seat: SEAT_DUMMY, x, y });
  }

  /** A full magazine and plenty in reserve, or a half-empty one, for the step about to start. */
  function setAmmo(reserve: number, mag: "full" | number): void {
    const p = me();
    const g = p.guns[p.slot];
    p.ammo = Math.max(p.ammo, reserve);
    p.reloadAt = 0;
    if (g) {
      const full = GUNS[g[0]]?.magazine ?? g[1];
      g[1] = mag === "full" ? full : Math.min(g[1], mag);
    }
    emitInventory(state, ctx(), SEAT_YOU);
  }

  function enter(id: StepId): void {
    const p = me();
    switch (id) {
      case "card": {
        const [x, y] = spotAhead(4.5, p.aim);
        addLoot(state, ctx(), 0, x, y);
        break;
      }
      case "shoot":
        setAmmo(90, "full");
        dropDummy(6.5);
        break;
      case "reload":
        setAmmo(30, 4);
        break;
      case "swap": {
        const [x, y] = spotAhead(4.5, p.aim);
        addLoot(state, ctx(), 1, x, y);
        break;
      }
      case "heal": {
        p.hp = Math.min(p.hp, 50);
        p.healAt = 0;
        const [x, y] = spotAhead(4, p.aim);
        addLoot(state, ctx(), KIND.bandage, x, y);
        break;
      }
      case "melee":
        dropDummy(2.4);
        break;
      case "lid": {
        // An opening at least 10 tiles away, so you have to run for it.
        const spots: [number, number][] = [
          [30, 32],
          [14, 30],
          [48, 36],
          [30, 50],
          [10, 50],
          [30, 30],
        ];
        const far = spots.find(
          ([x, y]) => isFree(map, x, y) && Math.hypot(x - p.x, y - p.y) >= 10,
        ) ?? [30, 30];
        state.lid = {
          n: 0,
          r: practiceLid(far[0], far[1], map.width, map.height),
          k: 1,
          at: live.tick + 1,
          pace: LID_PACE,
        };
        break;
      }
      case "end":
        // The lid is over: hide it and stop its damage.
        state.lid = { n: 0, r: [], k: 1, at: FAR };
        break;
      default:
        break;
    }
    if (dirty) refreshView();
  }

  // -- the simulation --------------------------------------------------------

  // What the coach saw after the last tick: an action answered since then (a hop off) shows as the
  // difference to the next tick.
  let lastObs = observe(state, 0);

  function stepOnce(): void {
    const before = lastObs;
    live.tick += 1;
    const c = held;
    const inputs: TickInput<Controls>[] = [
      {
        player: YOU,
        seat: SEAT_YOU,
        controls: fireLatch && !c.fire ? { ...c, fire: true } : c,
        fresh: true,
        shots: [],
        connected: true,
      },
      {
        player: DUMMY,
        seat: SEAT_DUMMY,
        controls: NEUTRAL_CONTROLS,
        fresh: false,
        shots: [],
        connected: true,
      },
    ];
    fireLatch = false;
    game.tick(state, scratch, inputs, ctx());

    // Nothing ends the practice and nothing takes you out.
    state.over = false;
    const p = me();
    if (!p.alive) {
      p.alive = true;
      p.place = 0;
      p.hp = 60;
    } else {
      p.place = 0;
      if (p.hp < LOW_HP) p.hp = LOW_HP;
    }

    if (live.tick % SNAPSHOT_EVERY === 0) pushSnapshot(now());
    const after = observe(state, live.tick);
    lastObs = after;
    const events: CoachEvent[] = [...tickEvents, ...actEvents];
    tickEvents = [];
    actEvents = [];
    for (const l of [...tickListeners]) l(before, after, events);
    if (dirty) refreshView();
  }

  function step(n = 1): void {
    for (let i = 0; i < n; i++) stepOnce();
  }

  // -- the handle the Board talks to ---------------------------------------

  function shownAt(t: number): PracticeFrame["shown"] {
    const first = snaps[0];
    const last = snaps[snaps.length - 1];
    if (!first || !last) return null;
    const target = t - INTERPOLATION_DELAY_MS;
    if (target <= first.at) return { from: first, to: first, frac: 0 };
    if (target >= last.at) return { from: last, to: last, frac: 0 };
    for (let i = 1; i < snaps.length; i++) {
      const to = snaps[i] as ReceivedSnapshot<Snapshot>;
      if (to.at < target) continue;
      const from = snaps[i - 1] as ReceivedSnapshot<Snapshot>;
      const span = to.at - from.at;
      return { from, to, frac: span > 0 ? (target - from.at) / span : 0 };
    }
    return { from: last, to: last, frac: 0 };
  }

  const handle: PracticeHandle = {
    setControls(controls) {
      held = controls;
      if (controls.fire) fireLatch = true;
    },
    act(action): Promise<ActionAnswer> {
      let type = "";
      try {
        const parsed = parseAction(action);
        type = parsed.type;
        game.action(state, scratch, YOU, parsed, { ...ctx(), timing: null });
        actEvents.push({ t: "act", type, ok: true });
        if (dirty) refreshView();
        return Promise.resolve({ outcome: "accepted" });
      } catch (error) {
        if (!(error instanceof GameError)) throw error;
        actEvents.push({ t: "act", type, ok: false });
        return Promise.resolve({ outcome: "refused", message: error.message });
      }
    },
    frame(): PracticeFrame {
      const t = now();
      const p = me();
      const frame: PracticeFrame = {
        now: t,
        latest: snaps[snaps.length - 1] ?? null,
        shown: shownAt(t),
        predicted: p.alive && !p.gliding ? { x: p.x, y: p.y } : null,
        events: frameEvents.splice(0),
        restored: restoredPending,
        game: live,
      };
      restoredPending = false;
      return frame;
    },
    follow() {},
    detach() {
      held = NEUTRAL_CONTROLS;
      fireLatch = false;
    },
  };

  // -- the clock -------------------------------------------------------------

  let timer: ReturnType<typeof setInterval> | null = null;
  let last = 0;
  let acc = 0;
  const pump = (): void => {
    const t = now();
    acc += Math.min(MAX_CATCHUP_MS, Math.max(0, t - last));
    last = t;
    while (acc >= MS_PER_TICK) {
      acc -= MS_PER_TICK;
      stepOnce();
    }
  };

  return {
    handle,
    state,
    view: () => cachedView as RealtimeView<State>,
    subscribe(listener) {
      viewListeners.add(listener);
      return () => void viewListeners.delete(listener);
    },
    onTick(listener) {
      tickListeners.add(listener);
      return () => void tickListeners.delete(listener);
    },
    enter,
    observe: () => observe(state, live.tick),
    step,
    start() {
      if (timer !== null) return;
      last = now();
      acc = 0;
      timer = setInterval(pump, PUMP_MS);
    },
    stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
      handle.detach();
    },
  };
}
