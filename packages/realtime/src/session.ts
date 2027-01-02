/**
 * `createRealtimeSession` (plan R7 to R10, page side): the core session with an internal real-time
 * driver in its slot. The driver does three jobs on one device:
 *
 * - Host: owns the simulation (a worker), checks guest messages against round, epoch, relay sender,
 *   generation and order, forwards them, broadcasts what the simulation produces and commits its saves.
 * - Guest: keeps a copy of the round from full games and batches, buffers snapshots, predicts, sends
 *   controls and actions. The host's own page uses this same path for its simulation's output.
 * - Both: freeze and show an overlay when the link or the host is gone.
 *
 * Every simulation message is tied to the session term (connection, host change, phase), the epoch
 * and the run id it started under, and is dropped when any of them changed.
 */
import {
  createEnvelope,
  createRandom,
  createSessionCore,
  type DriverContext,
  GameError,
  type LiveDriver,
  loadSave,
  type Phase,
  type PlayDriver,
  type PlayerId,
  type SaveGame,
  type SaveKind,
  type SaveRun,
} from "@games/game";
import { memoryStorage } from "@games/net";
import type { Json, PeerInfo } from "@games/protocol";
import { type Clock, systemClock } from "@games/relay-core";
import { ActionQueue, type ActionStore, type SavedActions } from "./actions";
import { AreaGuest, AreaOwner, type AreaPlan, relayMessageBytes } from "./area";
import type {
  ActionAnswer,
  AreaCacheReader,
  CaptureOptions,
  CaptureStamp,
  ConnectionOverlay,
  FinalizationFence,
  KeptEntry,
  KeptReader,
  PendingJoiner,
  RealtimeCapture,
  RealtimeHandle,
  RealtimeSession,
  RealtimeSessionOptions,
  RealtimeStats,
  RealtimeView,
  RestoreOutcome,
  SpectateInfo,
  Visibility,
} from "./client";
import { type FrameSink, pickFollowing, Replica, type Shown } from "./replica";
import {
  type ActionRecord,
  AREA_COMMIT_ALLOWANCE_BYTES,
  AREA_COMMIT_BYTES,
  AREA_PIECE_BYTES,
  CAPTURE_TIMEOUT_MS,
  CONTROLS_PER_SECOND,
  HERE_EVERY_MS,
  HOLD_HEARTBEAT_MS,
  IN_FRONT_STALE_MS,
  KEPT_ANSWERS_PER_SECOND,
  KEPT_FRESH_MS,
  KEPT_RETRY_MS,
  MAX_ACTIONS_PER_SECOND,
  MAX_FULL_GAME_BYTES,
  MAX_REBIND_REFUSALS,
  MAX_SAVE_BYTES,
  type Muzzle,
  REBIND_TIMEOUT_MS,
  type RealtimeGameDefinition,
  type RealtimeResult,
  type RoundState,
  type ShotTiming,
  WORLD_LOAD_RETRY_MS,
  WORLD_LOAD_TRIES,
  WORLD_MAKE_TIMEOUT_MS,
  WORLD_SAVE_LOST_MESSAGE,
  type WorldSave,
} from "./types";
import type { BatchMessage, FullGameMessage, SnapshotMessage } from "./wire";
import { inProcessSimulation, type SimToPage, type SimulationPort } from "./worker";

/** Nothing arrived from the host for this long: show "waiting". */
const WAITING_AFTER_MS = 1000;
/** A control sample stamped further than this into the future is dropped. */
const FUTURE_SLACK_MS = 500;
/** A seat gets at most one full game this often, however often it asks. */
const FULL_MIN_GAP_MS = 1000;
/** How often the host refreshes the simulation's relay-clock offset. */
const CLOCK_EVERY_MS = 1000;
/** A snapshot of a newer seat generation with no `seats` event within this long asks for a full game. */
const SEATS_WAIT_MS = 1000;

const json = (value: unknown) => value as Json;
const isRec = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const isInt = (value: unknown): value is number => Number.isInteger(value);
const clone = <T>(value: T): T => structuredClone(value);

/** The area cache's identity: random per page load, so the owner can tell a reloaded guest from one that dropped. */
function newCacheId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

function validShot(value: unknown): value is ShotTiming {
  if (!isRec(value)) return false;
  return ["x", "y", "aim", "from", "to", "frac"].every(
    (key) => typeof value[key] === "number" && Number.isFinite(value[key]),
  );
}

function documentVisibility(): Visibility {
  const doc = typeof document === "undefined" ? null : document;
  return {
    visible: () => (doc ? doc.visibilityState !== "hidden" : true),
    subscribe(listener) {
      if (!doc) return () => {};
      doc.addEventListener("visibilitychange", listener);
      return () => doc.removeEventListener("visibilitychange", listener);
    },
  };
}

/**
 * What the session's own view message carries of a round, the same for every room member: the
 * result once there is one, else null. Exported so size checks can build the real commit envelope.
 */
export function roundViewOf<State>(
  definition: Pick<
    RealtimeGameDefinition<State, never, never, never, never, never, never>,
    "result"
  >,
  play: RoundState<State>,
): Json | null {
  const result = definition.result(play.game);
  if (!result) return null;
  const view: Record<string, unknown> = { winner: result.winner, placements: result.placements };
  if (result.stats !== undefined) view.stats = result.stats;
  return json(view);
}

/** Most keys one player's stats may carry. */
const MAX_STAT_KEYS = 8;

/** The shared `stats` when well formed, else undefined (the rest of the result stays valid). */
function validStats(value: unknown, placements: readonly string[]): RealtimeResult["stats"] {
  if (!isRec(value) || Array.isArray(value)) return undefined;
  const ids = new Set(placements);
  for (const [id, row] of Object.entries(value)) {
    if (!ids.has(id) || !isRec(row) || Array.isArray(row)) return undefined;
    const entries = Object.values(row);
    if (entries.length > MAX_STAT_KEYS) return undefined;
    if (!entries.every((n) => typeof n === "number" && Number.isFinite(n))) return undefined;
  }
  return value as RealtimeResult["stats"];
}

/** One simulation run on this device (a host term). */
interface Run {
  port: SimulationPort;
  id: number;
  term: number;
  epoch: number;
  round: number;
  /** `world` games: the world epoch the run's area streams name (`we`); constant for the run. */
  worldEpoch: number;
  seats: Set<PlayerId>;
  /**
   * `lateJoin` only: seats the simulation added that no `committed` has confirmed yet (Admitted).
   * They are in `seats` but get no snapshot, batch or full game until their head is confirmed.
   */
  admitted: Set<PlayerId>;
  /** The next `full` from the simulation is the shared copy for everyone. */
  first: boolean;
  /** That copy is a restore (x: 1), not a fresh Start. */
  restore: boolean;
  off: () => void;
  /** Captures asked of this worker and not answered yet (2B): `stopRun` waits for them. */
  pending: number;
  /** `stopRun` ran while a capture was pending: the worker ends when the last one is answered. */
  stopped: boolean;
  /**
   * `world` games, "World lifetime": where the retained run is. `running` ticks; `held` (the term
   * ended) does nothing; `rebinding` waits for the worker's `captured`; `confirming` has committed
   * it and waits for the relay. Other games stay `running`.
   */
  mode: "running" | "held" | "rebinding" | "confirming";
  /** `confirming`: the capture's commit `seq` and the tick it holds. */
  capture: { seq: number; tick: number } | null;
  /** The committed head the last rebind started from (a refused capture rebinds again). */
  head: RoundState<unknown> | null;
  /** Captures the relay refused in this term (`MAX_REBIND_REFUSALS` rebinds, then the run fails). */
  refusals: number;
  /** The rebinding timeout (`REBIND_TIMEOUT_MS`), null while not armed. */
  rebindTimer: unknown;
  /**
   * The worker has said something, so its world is there. Before that it hears nothing: it is still
   * making the world, which can take many seconds (`WORLD_MAKE_TIMEOUT_MS`). `from`: since when.
   */
  made: boolean;
  from: number;
}

export function createRealtimeSession<
  State,
  Controls,
  Action extends { type: string },
  Config,
  Snapshot,
  Event,
  Scratch,
  World = unknown,
  Cache = unknown,
>(
  definition: RealtimeGameDefinition<
    State,
    Controls,
    Action,
    Config,
    Snapshot,
    Event,
    Scratch,
    World,
    Cache
  >,
  options: RealtimeSessionOptions,
): RealtimeSession<State, Controls, Action, Config, Snapshot, Event, Cache> {
  type Round = RoundState<State>;
  type Handle = RealtimeHandle<State, Controls, Action, Snapshot, Event>;

  const clock: Clock = options.clock ?? systemClock;
  const now =
    options.now ??
    (options.clock
      ? () => clock.now()
      : typeof performance === "undefined"
        ? () => Date.now()
        : () => performance.now());
  const storage = options.storage ?? memoryStorage();
  const visibility = options.visibility ?? documentVisibility();
  const createSim: () => SimulationPort =
    options.createSimulation ??
    (() =>
      inProcessSimulation(definition, {
        clock,
        ...(options.tools && { tools: options.tools }),
      }));

  let attachHandle: (() => Handle) | null = null;
  let keptReader: KeptReader | null = null;
  let toolCall: ((id: string, args?: unknown) => Promise<ActionAnswer>) | null = null;
  let approveReader: (() => boolean) | null = null;
  let retryRun: (() => void) | null = null;
  let joinersReader: (() => PendingJoiner[]) | null = null;
  let letInCall: ((id: PlayerId) => boolean) | null = null;
  let refuseCall: ((id: PlayerId) => boolean) | null = null;
  let captureCall: ((options?: CaptureOptions) => Promise<RealtimeCapture<State> | null>) | null =
    null;
  let resumeCall: (() => void) | null = null;
  let fenceCall: (() => FinalizationFence) | null = null;
  /** Where the live driver's replica keeps the area cache; set by `makeLive`. */
  let areaCacheGet: (() => unknown) | null = null;
  let areaVersion = 0;
  const areaListeners = new Set<() => void>();
  /** The area cache changed (an item installed or dropped, a new round's cache): readers re-render. */
  const bumpArea = () => {
    areaVersion++;
    for (const listener of [...areaListeners]) listener();
  };
  /** `world` games only; undefined for a game without `world`. */
  const areaReader: AreaCacheReader<Cache> | undefined = definition.world
    ? {
        get: () => areaCacheGet?.() as Cache | undefined,
        version: () => areaVersion,
        subscribe(listener) {
          areaListeners.add(listener);
          return () => {
            areaListeners.delete(listener);
          };
        },
      }
    : undefined;

  // -- saves (2B): only active when the definition has `saves` ------------------------------
  const saveGame: SaveGame<State> | null = definition.saves
    ? { id: definition.id, version: definition.version, saves: definition.saves }
    : null;
  /** Continue: the stored envelope the first Start of this page loads (`options.fromSave`). */
  let startSave: unknown = saveGame ? (options.fromSave ?? null) : null;
  /** The loaded save's host store, set by that Start and put into the store by the host's `phase`. */
  let startKept: Record<string, Json> | null = null;
  /**
   * A Continue room reloaded in the lobby has no `fromSave`: the shell's `loadForStart` hands the
   * row over. "idle": not asked (or the shell had no world yet), "pending", "done" (also once any
   * Start used a save: the save is used once).
   */
  let startAsk: "idle" | "pending" | "done" = options.fromSave !== undefined ? "done" : "idle";
  /**
   * The page's one read of its world: `loadForStart` (lobby) and `load` (a running round) share
   * it, so the shell opens and claims the world once, and a row read in one phase is never
   * mistaken for the answer of another. Cleared only by Retry.
   */
  let sharedLoad: Promise<RestoreOutcome> | null = null;
  const askLoad = (viaStart: boolean): Promise<RestoreOutcome> | null => {
    if (sharedLoad !== null) return sharedLoad;
    const asked = (viaStart ? options.restore?.loadForStart?.() : options.restore?.load()) ?? null;
    if (asked !== null) sharedLoad = asked;
    return asked;
  };
  /** A round was seen on this page: whatever was read for a Start is stale from now on. */
  const dropStartSave = () => {
    startSave = null;
    startAsk = "done";
  };
  /** Asked only in the lobby (`phase`); any round seen instead drops what a Start would use. */
  const askStartLoad = (phase: Phase | null) => {
    if (!saveGame) return;
    if (phase !== null && phase !== "lobby") dropStartSave();
    if (phase !== "lobby" || startSave !== null || startAsk !== "idle") return;
    let asked: Promise<RestoreOutcome> | null;
    try {
      asked = askLoad(true);
    } catch {
      asked = null;
    }
    if (asked === null) return;
    startAsk = "pending";
    void asked.then(
      (outcome) => {
        // A round began meanwhile: this answer is for a Start that no longer exists.
        if (startAsk !== "pending") return;
        startAsk = "done";
        // An ended world cannot be continued: that Start is a fresh world (its own identity).
        if (
          outcome.status === "save" &&
          startSave === null &&
          loadSave(saveGame, outcome.envelope, { refuseEnded: true }).ok
        ) {
          startSave = outcome.envelope;
        }
      },
      () => {
        if (startAsk === "pending") startAsk = "done";
      },
    );
  };
  /** Late joining (the seat lifecycle): `seatGen`, `sg`, the `seats` event and the hooks exist only with it. */
  const lateJoin = definition.lateJoin === true;
  /** The `world` opt-in (2C): the round's `game` is the head and the world lives in the worker. */
  const worldDef = definition.world ?? null;
  /**
   * How the next run builds its world: a new one from `seed` (`save` null) or a loaded one. Set by
   * `setup` (Start, Continue) and by the install of a same-room recovery; dropped when the run's
   * first save shows the world has moved on, so a restart can never rebuild an older world under a
   * newer head (until the world outlives a term, a `world` run that ends is not restarted).
   */
  let worldBoot: { round: number; seed: number; save: Json | null } | null = null;
  /** Seats a Continue's `rejoin` refused: out of the round, off the player list once it runs. */
  let startRefused: PlayerId[] = [];
  /** Why this device's world save was found missing or damaged on a reload (the owner left the room). */
  let saveLost: "missing" | "invalid" | null = null;
  /** Teardown captures asked for and not yet handed to `onCapture` (`teardownPending`). */
  let teardownOut = 0;

  // Debug counters (see RealtimeStats): off unless asked for, so a normal session pays nothing.
  const stats: RealtimeStats | null =
    (options.stats ?? (globalThis as { __RT_STATS__?: unknown }).__RT_STATS__ === true)
      ? {
          pauses: 0,
          saves: 0,
          saveBytes: 0,
          maxSaveBytes: 0,
          saveLatencies: [],
          snapshots: [],
          fulls: [],
          restoredFrames: [],
          pose: null,
        }
      : null;
  if (stats) (globalThis as { __rtStats?: RealtimeStats }).__rtStats = stats;
  const wall = () =>
    typeof performance === "undefined" ? Date.now() : performance.timeOrigin + performance.now();
  const keep = <T>(list: T[], item: T) => {
    list.push(item);
    if (list.length > 6000) list.splice(0, 3000);
  };
  const commitSentAt = new Map<number, number>();

  const driver: PlayDriver<Round, RealtimeView<State>, Config> = {
    mode: "realtime",
    maxPeers: (game) => game.maxPlayers,
    seatsAtStart: "connected",
    setup({ players, config, random, round, peers, owner }) {
      const gameRandom = createRandom(random.int(0x7fffffff));
      // A `world` game's seed for a new world; drawn only then, so other games' draws are unchanged.
      const worldSeed = worldDef ? random.int(0x7fffffff) : 0;
      let worldSave: Json | null = null;
      let game = definition.setup({
        players: players.map((p) => {
          // The device id the peer joined with (2B d123), when it is a sane string.
          const device = (peers?.find((x) => x.id === p.id)?.meta as { device?: unknown } | null)
            ?.device;
          return {
            id: p.id,
            name: p.name,
            ...(typeof device === "string" &&
              device.length >= 1 &&
              device.length <= 64 && { device }),
          };
        }),
        config,
        random: gameRandom,
        round,
      });
      let tick = 0;
      let rng = gameRandom.state;
      startRefused = [];
      if (saveGame && startSave === null) {
        askStartLoad("lobby");
        if (startAsk === "pending") {
          throw new GameError("The saved world is still loading. Try again.");
        }
      }
      // A world nobody played in has nothing to go on from: its first round is a fresh one.
      if ((startSave as { unplayed?: unknown } | null)?.unplayed === true) dropStartSave();
      const usedSave = saveGame !== null && startSave !== null;
      if (saveGame && startSave !== null) {
        // Continue (2B): the world of a stored save. Ended worlds cannot be continued (d31). A save
        // that does not load refuses Start with its text and stays for another try.
        const loaded = loadSave(saveGame, startSave, { refuseEnded: true });
        if (!loaded.ok) throw new GameError(loaded.message);
        const { envelope } = loaded;
        let state = loaded.state;
        const rejoinContext = {
          mode: "continue" as const,
          gameVersion: envelope.gameVersion,
          ...(envelope.generatorVersion !== undefined && {
            generatorVersion: envelope.generatorVersion,
          }),
          ...(owner !== undefined && { owner }),
        };
        /**
         * Seats `rejoin` refused. With late joining they stay out of the round and wait for the
         * owner's let-in; otherwise (or when nobody is left) the Start is refused.
         */
        const leftOut = (refused: PlayerId[]) => {
          if (refused.length === 0) return;
          if (!lateJoin || refused.length >= players.length) {
            throw new GameError("The world is full for this version.");
          }
          startRefused = [...refused];
        };
        if (worldDef) {
          // The loaded state is the head plus the world's save data (`fromSave`'s result).
          let saved = loaded.state as unknown as WorldSave<State>;
          if (worldDef.rejoin) {
            const joined = worldDef.rejoin(saved, game, rejoinContext);
            leftOut(joined.refused);
            saved = joined.state;
          }
          state = saved.head;
          worldSave = saved.world;
        } else if (saveGame.saves.rejoin) {
          // `game` is the fresh state for these seats: who is in the room now.
          const joined = saveGame.saves.rejoin(loaded.state, game, rejoinContext);
          leftOut(joined.refused);
          state = joined.state;
        }
        game = state;
        tick = envelope.run.tick;
        rng = envelope.run.rng;
        startKept = envelope.kept ? structuredClone(envelope.kept) : null;
        startSave = null;
        startAsk = "done";
      }
      if (saveGame) {
        try {
          options.onRunStart?.({ usedSave, round });
        } catch {
          // the shell's bookkeeping must not refuse a Start
        }
      }
      if (worldDef) worldBoot = { round, seed: worldSeed, save: worldSave };
      return {
        f: 1,
        round,
        tick,
        rng,
        seats: players.map((p) => p.id).filter((id) => !startRefused.includes(id)),
        ...(lateJoin && { seatGen: 0 }),
        ...(worldDef && { worldEpoch: 1 }),
        game,
        batch: 0,
        acts: {},
      };
    },
    isOver: () => false,
    // The only thing every room member learns from the session's own view: how the round ended,
    // so a seat that waited for the next lobby sees the same results (null while the round runs).
    view: (play) => roundViewOf(definition, play),
    roundOf: (play) => play.round,
    // The page's evaluation (lobby, results, a takeover, a stopped run); a running worker's own
    // arrives as a `hooks` message.
    ...(definition.ownerWaitMs && {
      ownerWaitMs: (config: Config, play: Round | null) =>
        (definition.ownerWaitMs as NonNullable<typeof definition.ownerWaitMs>)(
          config,
          play?.game ?? null,
        ),
    }),
    live(ctx) {
      const built = makeLive(ctx);
      attachHandle = built.attach;
      keptReader = built.kept;
      toolCall = built.tool;
      approveReader = built.approve;
      retryRun = built.retry;
      joinersReader = built.joiners;
      letInCall = built.letIn;
      refuseCall = built.refuse;
      captureCall = built.capture;
      resumeCall = built.resume;
      fenceCall = built.fence;
      return built.live;
    },
  };

  function makeLive(ctx: DriverContext<Round>): {
    live: LiveDriver<Round, RealtimeView<State>>;
    attach: () => Handle;
    kept: KeptReader;
    tool: (id: string, args?: unknown) => Promise<ActionAnswer>;
    approve: () => boolean;
    retry: () => void;
    joiners: () => PendingJoiner[];
    letIn: (id: PlayerId) => boolean;
    refuse: (id: PlayerId) => boolean;
    capture: (options?: CaptureOptions) => Promise<RealtimeCapture<State> | null>;
    resume: () => void;
    fence: () => FinalizationFence;
  } {
    const replica = new Replica<State, Controls, Snapshot, Event>(definition);
    areaCacheGet = () => replica.cache;
    replica.onCacheDropped = bumpArea;
    const store: ActionStore = {
      read() {
        const code = ctx.room()?.code;
        if (!code) return null;
        try {
          const raw = storage.get(`games:rt-actions:${definition.id}:${code}`);
          return raw === null ? null : (JSON.parse(raw) as SavedActions);
        } catch {
          return null;
        }
      },
      write(value) {
        const code = ctx.room()?.code;
        if (!code) return;
        const key = `games:rt-actions:${definition.id}:${code}`;
        if (value === null) storage.remove(key);
        else storage.set(key, JSON.stringify(value));
      },
    };
    const actions = new ActionQueue<Action>(store);

    let disposed = false;
    /** Last phase the driver was told about; null until the first news. */
    let phaseSeen: Phase | null = null;

    // -- guest state -----------------------------------------------------------------
    /** Waiting for a full game: nothing else from the host is applied meanwhile. */
    let needFull = false;
    /** The relay named a new host since the copy was installed. */
    let hostChanged = false;
    let lastHostMsg = now();
    let overlay: ConnectionOverlay = null;
    let frozenAt: number | null = null;
    /** Input generation: relay ms when this connection opened. */
    let generation = 0;
    let controlN = 0;
    /** `timing`: the shot's muzzle with the pair the shooter was shown when it was set (see `shotTiming`). */
    let held: { controls: Controls; shot?: Muzzle; timing?: ShotTiming } = {
      controls: definition.neutralControls,
    };
    /**
     * A fire sample the board set since the last control sample: it is sent once even when the board
     * has already replaced it (a press and release between two samples is still one shot).
     */
    let latched: { controls: Controls; shot: Muzzle; timing: ShotTiming } | null = null;
    /** Held controls never cross a round, a restore, an end or a link change. */
    const clearHeld = () => {
      held = { controls: definition.neutralControls };
      latched = null;
      supplied = false;
    };
    /**
     * The board has given controls since the last `clearHeld`. Until then the neutral default is
     * sent as a stand-in (its aim means nothing), also while input is enabled.
     */
    let supplied = false;
    let roundResult: RealtimeResult | null = null;
    let followed: PlayerId | null = null;
    let followOrder: PlayerId[] = [];
    let viewCache: RealtimeView<State> | null = null;
    let viewDirty = true;
    let sharedSeen: Json | null = null;
    let lastHere = Number.NEGATIVE_INFINITY;
    /** A host's full game that arrived while this page had no view yet (see `message` "f"). */
    let earlyFull: { from: PlayerId; m: FullGameMessage<State> } | null = null;
    let lastClock = Number.NEGATIVE_INFINITY;

    // -- fixed owner (2A) ------------------------------------------------------------
    /** `approveJoiners` as last evaluated: the worker's while a run is active, else the page's. */
    let approve = false;
    /** The run's worker failed before its first full game (fixed owner only): Retry or Leave. */
    let loadFailed = false;
    /** The shell's text when the load settled as an error (shown with `loadFailed`). */
    let loadMessage: string | null = null;
    /**
     * Wire bytes over raw bytes of the last commit this run sent without pieces (the head packs
     * well or not), or null before one. The area plan counts the head by its packed size.
     */
    let headRatio: number | null = null;
    /** Streaming to the guests is stopped because the head leaves no room for pieces (`areaStopped`). */
    let areaStopped = false;
    /**
     * This page took over hidden, or hid itself in a round and sent `away`: when it is visible
     * again it tells the relay (`ownerBack`) and, with no run to restart, commits `ready`.
     */
    let awaySent = false;
    /** Guest: the owner was away or loading, and the full game after it has not come yet. */
    let ownerGap = false;

    /** The owner's state, or null in a room without a fixed owner. */
    const ownerInfo = () => ctx.ownerState();
    /** A guest of a fixed-owner room while the owner is away or loading: frozen, controls ignored. */
    const ownerBlocked = (): boolean => {
      const info = ownerInfo();
      return info !== null && ctx.me() !== info.creator && (info.deadline !== null || info.loading);
    };

    // -- late joining (the seat lifecycle) ----------------------------------------------
    /** Guest: why the owner's last let-in of this device was refused (`pj`), until a full game. */
    let pendingWhy: string | null = null;
    /** Guest: a snapshot of a newer seat generation arrived; asks for a full game if no `seats` event follows. */
    let seatsWait: { sg: number; timer: unknown } | null = null;
    /** Host: why `admit` refused each pending peer's last let-in. */
    const refusedWhy = new Map<PlayerId, string>();
    /** The pending list and flags the cached view was built from. */
    let pendingKey = "";

    const dropSeatsWait = () => {
      if (seatsWait) clock.clearTimer(seatsWait.timer);
      seatsWait = null;
    };

    // -- host state ------------------------------------------------------------------
    let run: Run | null = null;
    let runCounter = 0;
    /** The newest state the host knows: its last save, or the round as restored. */
    let latest: Round | null = null;
    /** Devices that were sent a full game in this term: only they may send controls and actions. */
    const ready = new Set<PlayerId>();
    const tracks = new Map<PlayerId, { g: number; n: number }>();
    const fronts = new Map<PlayerId, { front: boolean; at: number }>();
    const actionTimes = new Map<PlayerId, number[]>();
    const fullFor = new Set<PlayerId>();
    let fullInflight = false;
    /** When each seat's last full-game request was accepted (see `requestFull`). */
    const fullAt = new Map<PlayerId, number>();
    const commitTicks = new Map<number, number>();
    /** Saves sent and not yet confirmed, by commit seq. Survives `stopRun`: a late confirmation still counts. */
    const sentSaves = new Map<number, Round>();
    /** The newest state the relay confirmed (or that came from its checkpoint): where a restart begins. */
    let confirmed: Round | null = null;

    // -- area (2C, `world` games only) -------------------------------------------------------
    /** Owner: the streams to the guests and the one upload bucket. */
    const area: AreaOwner | null = worldDef
      ? new AreaOwner({
          now: () => now(),
          sentBytes: () => ctx.sentBytes(),
          queuedBytes: () => ctx.queuedBytes(),
          post(message) {
            const r = run;
            if (r && runValid(r)) r.port.post(message);
          },
          report: (what) => console.error(`realtime: ${what}`),
        })
      : null;
    /** Guest: what this page keeps of the stream it is sent; `cid` is random per page load. */
    const areaGuest: AreaGuest | null = worldDef ? new AreaGuest(newCacheId()) : null;
    /** Owner: a request for pieces for the owner's own seat is open (the next save answers it). */
    let ownAsked = false;
    if (stats && area) stats.area = area.stats;

    // -- saves (2B) ----------------------------------------------------------------------
    /**
     * Same-room recovery (d118), owner's page: `idle` (not in a term that waits for the save),
     * `holding` (host in "playing", no run, waiting for the load), `installing` (`R` committed,
     * waiting for the relay's `committed`), `running` (installed: as without `restore`).
     */
    let restoreState: "idle" | "holding" | "installing" | "running" = "idle";
    /** This page has installed the world (or fallen back to the checkpoint): later terms are ordinary. */
    let installed = false;
    /** The page's one load, kept for its life (a re-election never loads twice), and what it settled as. */
    let loadPromise: Promise<RestoreOutcome> | null = null;
    let loadOutcome: RestoreOutcome | null = null;
    /** The term a holding or installing driver belongs to; `seq` is the newest commit of `R`. */
    let hold: {
      term: number;
      epoch: number;
      round: number;
      seq: number | null;
      /** Seats `rejoin` left out of `R`: told they are pending again once `R` is confirmed. */
      refused: PlayerId[];
    } | null = null;
    /** Finalization fences held (R3-M6); `error`: the caller's save error shows. */
    const fences = new Set<{ error: boolean }>();
    /**
     * The keepalive of a holding restore or a fence: it re-commits the head a little after the last
     * commit the relay confirmed, so the watchdog (3 s) never fires. Rolling: 2A's own heartbeat,
     * when it runs, keeps pushing it back, and only one of the two commits.
     */
    let keepTimer: unknown = null;
    /**
     * A `world` game's read that found no usable row is asked again (the old tab's last write may
     * still be landing): `lostReads` counts the reads that came back empty, `lostTimer` is the wait
     * before the next one. Only after the last one does the owner see the sheet.
     */
    let lostReads = 0;
    let lostTimer: unknown = null;
    /** The round and tick of the newest capture of this world: one more at the same tick is no new save. */
    let lastCapture: { round: number; tick: number } | null = null;
    let captureCounter = 0;

    const restoreBlocking = () => restoreState === "holding" || restoreState === "installing";
    const fenced = () => fences.size > 0;
    /** No run may start, and a takeover commits the checkpoint unchanged (`LiveDriver.holding`). */
    const heldBack = () => restoreBlocking() || fenced();
    const fenceError = () => [...fences].some((f) => f.error);

    // -- host store (`RealtimeContext.keep`) -------------------------------------------
    // Page memory, outside the run and the saved round: it survives `stopRun` and `startRun`, and
    // is dropped with the round, when another device is named host, and when the page goes.
    const kept = new Map<string, Json>();
    /** Per guest: times of the answers sent in the last second (`KEPT_ANSWERS_PER_SECOND`). */
    const keptTimes = new Map<PlayerId, number[]>();
    /** Guest side: what the current host answered. `at` decides when a "missing" is asked again. */
    const keptCache = new Map<string, { value: Json | null; at: number }>();
    let keptList: { keys: string[]; at: number } | null = null;
    /** Host epoch and round the cache belongs to. */
    let keptScope: { epoch: number; round: number | null } | null = null;
    /** The one open request of this guest, and the keys waiting behind it (null = the key list). */
    let keptOpen: { key: string | null; timer: unknown } | null = null;
    const keptWanted: (string | null)[] = [];

    const dropKeptCache = () => {
      keptCache.clear();
      keptList = null;
      keptScope = null;
      keptWanted.length = 0;
      if (keptOpen) clock.clearTimer(keptOpen.timer);
      keptOpen = null;
    };
    const dropKept = () => {
      kept.clear();
      keptTimes.clear();
      dropKeptCache();
    };

    // -- small helpers ---------------------------------------------------------------

    const me = () => ctx.me();
    const hostId = () => ctx.room()?.hostId ?? null;
    const playingPhase = () => ctx.phase() === "playing";
    const roundPhase = () => {
      const phase = ctx.phase();
      return phase === "playing" || phase === "ended";
    };

    /** My seat index in the round, or null when I wait for the next lobby. */
    const mySeat = (): number | null => {
      const id = me();
      if (id === null || !roundPhase()) return null;
      // A late-join round changes its seats while it runs: the installed copy's `seats` is the
      // order (the session's player list stays the Start list and the roster).
      const copy = lateJoin ? replica.game : null;
      if (copy) {
        const at = copy.seats.indexOf(id);
        return at < 0 ? null : at;
      }
      // The session's player list is the round's seat list in seat order and always the current
      // round's; an old copy in the replica (a missed Start) must not decide who plays.
      const index = ctx.players().findIndex((p) => p.id === id);
      return index < 0 ? null : index;
    };

    const invalidate = () => {
      viewDirty = true;
      if (!disposed) ctx.refresh();
    };

    const updateResult = () => {
      const game = replica.game;
      roundResult = game ? definition.result(game.game) : null;
    };

    const computeOverlay = (): ConnectionOverlay => {
      if (mySeat() === null || !playingPhase()) return null;
      if (ctx.status() !== "connected") return "reconnecting";
      // The owner is away or loading: the shell's own slip says so, not "waiting for the host".
      if (ownerBlocked()) return null;
      if (needFull && hostChanged) return "switching-host";
      if (hostId() === null) return "waiting";
      if (now() - lastHostMsg > WAITING_AFTER_MS) return "waiting";
      return null;
    };

    const inputEnabled = (): boolean =>
      mySeat() !== null &&
      replica.game !== null &&
      !needFull &&
      overlay === null &&
      !ownerBlocked() &&
      playingPhase() &&
      roundResult === null;

    /** Moves the overlay and the frozen frame time; true when the overlay changed. */
    const recompute = () => {
      // The owner's wait or load is over but the restore's full game has not come: still loading.
      if (ownerBlocked()) ownerGap = true;
      else if (!needFull) ownerGap = false;
      const next = computeOverlay();
      const frozen =
        next !== null ||
        (ownerBlocked() && mySeat() !== null && playingPhase()) ||
        (needFull && mySeat() !== null && playingPhase());
      if (frozen && frozenAt === null) frozenAt = now();
      if (!frozen) frozenAt = null;
      if (next !== overlay) {
        overlay = next;
        invalidate();
      }
    };

    // -- host: simulation ------------------------------------------------------------

    const roundSeats = (): Set<PlayerId> => new Set(run ? run.seats : (latest?.seats ?? []));

    const stopRun = () => {
      const current = run;
      run = null;
      fullFor.clear();
      fullInflight = false;
      commitTicks.clear();
      headRatio = null;
      if (areaStopped) {
        areaStopped = false;
        invalidate();
      }
      if (!current) return;
      if (current.rebindTimer !== null) clock.clearTimer(current.rebindTimer);
      current.rebindTimer = null;
      current.off();
      // A capture the worker has not answered yet (the background save asks and the page hides in
      // the same tick): the worker ends with its answer, or at the capture's timeout.
      if (current.pending > 0) current.stopped = true;
      else current.port.terminate();
    };

    /** Sizes already reported as too big, so a repeating problem logs once, not 4 times a second. */
    let saveTooBig = false;
    let fullTooBig = false;
    const reportTooBig = (what: "save" | "full game", bytes: number, max: number) => {
      const seen = what === "save" ? saveTooBig : fullTooBig;
      if (what === "save") saveTooBig = true;
      else fullTooBig = true;
      if (seen) return;
      console.error(
        `realtime: the ${what} message is ${bytes} bytes, over the limit of ${max}; it was not sent`,
      );
    };

    /**
     * Who gameplay broadcasts go to: the round's seats only (a seat that waits for the next lobby
     * must never see positions), always as explicit ids and never "all": the relay would expand
     * "all" against its own, newer roster, which can already hold a guest whose join raced Start.
     * Null when nobody else is a seat.
     */
    const audience = (r: Run): PlayerId[] | null => {
      const seated = (ctx.room()?.peers ?? []).filter(
        (p) => p.id !== me() && r.seats.has(p.id) && !r.admitted.has(p.id),
      );
      return seated.length === 0 ? null : seated.map((p) => p.id);
    };

    /**
     * Who snapshots and batches go to. Late join: only a `ready` seat (it got a full game of this
     * generation), so a seat whose full has not gone out hears nothing. Otherwise the audience.
     */
    const playAudience = (r: Run): PlayerId[] | null => {
      const to = audience(r);
      if (!lateJoin || to === null) return to;
      const list = to.filter((id) => ready.has(id));
      return list.length === 0 ? null : list;
    };

    /**
     * Sends a full game, packed. The net client drops it when the whole `send` frame, as it goes on
     * the wire, is over the limit; true here means queued. A dropped one leaves its seats not
     * `ready`, unless a later full game was sent to the seat since (that one counts).
     */
    const sendFull = (
      to: PlayerId | PlayerId[],
      state: Round,
      restore: boolean,
      bytes: number | undefined,
    ): boolean => {
      const data = json({ k: "f", e: ctx.epoch(), x: restore ? 1 : 0, s: state });
      const ids = Array.isArray(to) ? to : [to];
      const attempt = ++fullCounter;
      for (const id of ids) fullAttempt.set(id, attempt);
      return ctx.send(to, data, "reliable", {
        pack: true,
        // A full game sent without a size (`bytes` undefined) is a host's own repair: not limited.
        ...(bytes !== undefined && { maxBytes: MAX_FULL_GAME_BYTES }),
        onWire: (wireBytes, sent) => {
          if (!sent) {
            reportTooBig("full game", wireBytes, MAX_FULL_GAME_BYTES);
            for (const id of ids) if (fullAttempt.get(id) === attempt) ready.delete(id);
          } else fullTooBig = false;
        },
      });
    };
    /** The newest full-game attempt per seat, so only the latest one's drop un-readies it. */
    let fullCounter = 0;
    const fullAttempt = new Map<PlayerId, number>();

    const runValid = (r: Run) =>
      run === r && ctx.isHost() && ctx.term() === r.term && ctx.epoch() === r.epoch;

    // -- host: the seat lifecycle (`lateJoin`) -----------------------------------------

    /** Forgets everything the page keeps about a departed seat (its wire records). */
    const dropSeat = (r: Run, id: PlayerId) => {
      r.seats.delete(id);
      r.admitted.delete(id);
      ready.delete(id);
      fullAttempt.delete(id);
      tracks.delete(id);
      fronts.delete(id);
      actionTimes.delete(id);
      fullFor.delete(id);
      fullAt.delete(id);
      keptTimes.delete(id);
      refusedWhy.delete(id);
      area?.drop(id);
      ctx.removePlayer(id);
    };

    /** The simulation changed the seats: departures are forgotten, new seats are Admitted. */
    const applySeatEvents = (r: Run, changes: { g: number; seats: PlayerId[] }[]) => {
      for (const change of changes) {
        const now = new Set(change.seats);
        for (const id of [...r.seats]) if (!now.has(id)) dropSeat(r, id);
        for (const id of change.seats) {
          if (r.seats.has(id)) continue;
          r.seats.add(id);
          r.admitted.add(id);
          refusedWhy.delete(id);
        }
      }
      invalidate();
    };

    /** Roster peers named by a head's seats join the session's player list (`isPlayer`, names). */
    const syncPlayers = (seats: readonly PlayerId[]) => {
      const have = new Set(ctx.players().map((p) => p.id));
      const peers = ctx.room()?.peers ?? [];
      for (const id of seats) {
        if (have.has(id)) continue;
        const peer = peers.find((p) => p.id === id);
        if (peer) ctx.addPlayer({ id: peer.id, name: peer.name });
      }
    };

    /**
     * The relay confirmed a head: its seats are Seated. A seat the simulation added (Admitted) now
     * gets its full game, joins the audience and the session's player list. Only here.
     */
    const seatsConfirmed = () => {
      if (!lateJoin || !confirmed) return;
      syncPlayers(confirmed.seats);
      const r = run;
      if (!r || !runValid(r)) return;
      for (const id of [...r.admitted]) {
        if (!confirmed.seats.includes(id)) continue;
        r.admitted.delete(id);
        const peer = ctx.room()?.peers.find((p) => p.id === id);
        if (peer?.connected) requestFull(id, true);
      }
    };

    /** Peers in the room that are in no seat of the head the host runs: they wait for the owner's tap. */
    const pendingJoiners = (): PendingJoiner[] => {
      if (!lateJoin || !ctx.isHost() || ctx.phase() !== "playing") return [];
      const head = new Set<PlayerId>([...(latest?.seats ?? []), ...(run?.seats ?? [])]);
      if (head.size === 0) return [];
      return [...(ctx.room()?.peers ?? [])]
        .filter((p) => p.connected && p.id !== me() && !head.has(p.id))
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .map((p) => {
          // The device id the peer joined with (2B d123): a hint for the owner's character prompt.
          const device = (p.meta as { device?: unknown } | null | undefined)?.device;
          return {
            id: p.id,
            name: p.name,
            why: refusedWhy.get(p.id) ?? null,
            ...(typeof device === "string" &&
              device.length >= 1 &&
              device.length <= 64 && { device }),
          };
        });
    };

    const letIn = (id: PlayerId): boolean => {
      const r = run;
      if (!r || !runValid(r) || ctx.phase() !== "playing") return false;
      const peer = ctx.room()?.peers.find((p) => p.id === id);
      if (!peer || id === me() || r.seats.has(id) || latest?.seats.includes(id)) return false;
      refusedWhy.delete(id);
      r.port.post({
        t: "letin",
        player: { id: peer.id, name: peer.name },
        connected: peer.connected,
      });
      invalidate();
      return true;
    };

    const refuse = (id: PlayerId): boolean => {
      if (!pendingJoiners().some((p) => p.id === id)) return false;
      return ctx.kick(id, "The owner did not let you in");
    };

    /**
     * Every run start tells the worker `own`: whether the test tools are on is this page's own
     * build, never what a save, the room's checkpoint or an earlier run said (a restart before the
     * first save, a Continue, an import, a restore, a takeover).
     */
    const startRun = (state: Round, restore: boolean) => {
      stopRun();
      loadFailed = false;
      loadMessage = null;
      // A new run, a new round or a new world epoch: every area stream starts again.
      area?.resetAll();
      area?.rebase();
      ownAsked = false;
      let world: { seed: number; save: Json | null } | undefined;
      if (worldDef) {
        const boot = worldBoot;
        if (!boot || boot.round !== state.round) {
          // The world lives in the worker that ended; a head alone cannot rebuild it. Only the
          // owner's own load (a save) can: Retry and Leave show, nothing is committed.
          console.error("realtime: the world cannot be rebuilt from the checkpoint; not started");
          loadFailed = true;
          invalidate();
          return;
        }
        world = { seed: boot.seed, save: boot.save };
        // A new worker's world restarts its version counters: the owner's cache (its own
        // overview and chunk versions) would ignore the lower ones. A new cache, readers told.
        replica.cache = worldDef.cache.create();
        bumpArea();
      }
      const room = ctx.room();
      const peers = room?.peers ?? [];
      const present = new Set(peers.map((p) => p.id));
      const r: Run = {
        port: createSim(),
        id: ++runCounter,
        term: ctx.term(),
        epoch: ctx.epoch(),
        round: state.round,
        worldEpoch: state.worldEpoch ?? 1,
        seats: new Set(state.seats),
        admitted: new Set(),
        first: true,
        restore,
        off: () => {},
        pending: 0,
        stopped: false,
        mode: "running",
        capture: null,
        head: null,
        refusals: 0,
        rebindTimer: null,
        made: false,
        from: now(),
      };
      run = r;
      confirmed = state;
      sentSaves.clear();
      r.off = r.port.listen((message) => onSim(r, message));
      // A new host compares its seats with the relay's: all missing seats are knocked out together.
      const missing = state.seats.filter((id) => !present.has(id));
      lastClock = now();
      r.port.post({
        t: "load",
        sim: r.id,
        state: clone(state),
        offset: ctx.serverNow() - clock.now(),
        missing,
        owner: ctx.owner(),
        own: true as const,
        ...(ctx.config() !== null && { config: ctx.config() }),
        ...(world && { world }),
      });
      if (run !== r) return;
      armKeep();
      // A world run that starts under a hidden owner page does not tick until the page shows.
      if (worldDef && ownerInfo() !== null && !inFront())
        r.port.post({ t: "hidden", hidden: true });
      for (const peer of peers) {
        if (!peer.connected && peer.id !== me() && r.seats.has(peer.id)) {
          r.port.post({ t: "connected", player: peer.id, connected: false });
        }
      }
    };

    // -- host: area (2C) ---------------------------------------------------------------------

    /** Seats other than the owner's that may be sent area now: connected, with their full game. */
    const areaSeats = (r: Run): PlayerId[] => {
      const peers = ctx.room()?.peers ?? [];
      return [...r.seats].filter(
        (id) =>
          id !== me() &&
          !r.admitted.has(id) &&
          ready.has(id) &&
          peers.some((p) => p.id === id && p.connected),
      );
    };

    /**
     * The worker's answers for the seats asked for. The owner's own seat takes its pieces
     * straight into its cache (no relay, no window, no bucket) and tells the worker the news at
     * once; every other seat's pieces go to the back of its queue.
     */
    const takeArea = (
      r: Run,
      answers: { seat: PlayerId; pieces: Json[]; s?: number }[] | undefined,
    ) => {
      if (!area || !worldDef || !answers) return;
      for (const answer of answers) {
        if (answer.seat !== me()) {
          area.enqueue(answer.seat, answer.s, answer.pieces);
          continue;
        }
        ownAsked = false;
        const cache = replica.cache as Cache | undefined;
        if (cache === undefined) continue;
        let news = false;
        for (const d of answer.pieces) {
          try {
            if (worldDef.cache.apply(cache, d)) news = true;
          } catch (error) {
            console.error("realtime: the area cache threw on a piece; it is dropped", error);
            worldDef.cache.reset(cache);
            news = true;
          }
        }
        // A cache that wants something told again (and no item finished) still tells the worker now:
        // the owner's own page has no ack schedule to carry it later.
        const asks = worldDef.cache.pending?.(cache) === true;
        if (news || asks) {
          if (news) bumpArea();
          r.port.post({ t: "areaAck", seat: answer.seat, news: worldDef.cache.news(cache) });
        }
      }
    };

    /**
     * What the head (with the commit's overhead) takes on the wire, estimated from `raw` bytes: the
     * raw size until a commit without pieces has shown how well it packs, then that ratio with a
     * tenth to spare (the net client still enforces the limits on the real frame).
     */
    const packedHeadBytes = (raw: number): number =>
      headRatio === null ? raw : Math.min(raw, Math.ceil(raw * Math.min(1, headRatio * 1.1)));

    /** Says once, and shows the owner (`RealtimeView.areaStopped`), that no pieces fit beside the head. */
    const setAreaStopped = (stopped: boolean, headBytes: number) => {
      if (stopped === areaStopped) return;
      areaStopped = stopped;
      if (stopped) {
        console.error(
          `realtime: the head takes ${headBytes} of the ${AREA_COMMIT_BYTES} bytes of a commit, so no area piece fits beside it; the area stream to the guests is stopped until the head is smaller`,
        );
      }
      invalidate();
    };

    /** The pieces this commit carries, within what is left of the 64,000 bytes after the head. */
    const planArea = (r: Run, headAndOverhead: number): AreaPlan | null => {
      const host = me();
      if (!area || host === null) return null;
      const open = new Set(areaSeats(r));
      const order = [...r.seats].filter((id) => id !== host);
      const room = AREA_COMMIT_BYTES - headAndOverhead - 2;
      const plan = area.plan({
        host,
        round: r.round,
        worldEpoch: r.worldEpoch,
        order,
        eligible: (id) => open.has(id),
        maxBytes: room,
      });
      // Stopped: there are guests and not even a piece of the largest size fits beside the head.
      // Streaming is back as soon as a commit has room, or carries pieces.
      if (room < AREA_PIECE_BYTES && plan.out.length === 0) {
        if (order.length > 0) setAreaStopped(true, headAndOverhead);
      } else setAreaStopped(false, headAndOverhead);
      return plan;
    };

    /**
     * After a save: asks the worker for the seats whose queue is empty (the owner's own seat every
     * time), and serves one waiting full game of a `world` game (at most one per save tick).
     */
    const askArea = (r: Run) => {
      if (!area || !runValid(r)) return;
      const open = new Set(areaSeats(r));
      const asks = area.wants(
        [...r.seats].filter((id) => id !== me()),
        (id) => open.has(id),
      );
      const own = me();
      if (own !== null && !ownAsked && replica.cache !== undefined && r.seats.has(own)) {
        ownAsked = true;
        asks.push({ seat: own, budget: AREA_COMMIT_ALLOWANCE_BYTES, s: 0 });
      }
      if (asks.length > 0) r.port.post({ t: "areaWant", seats: asks });
      if (fullFor.size > 0 && !fullInflight) {
        fullInflight = true;
        r.port.post({ t: "full" });
      }
    };

    // -- host: the retained world (2C, "World lifetime") ---------------------------------------

    /** W1 and W5: the term ended. The worker stops ticking and keeps its world; nothing else of it is heard. */
    const holdRun = () => {
      const r = run;
      if (!r) return;
      if (r.rebindTimer !== null) clock.clearTimer(r.rebindTimer);
      r.rebindTimer = null;
      r.mode = "held";
      r.capture = null;
      fullFor.clear();
      fullInflight = false;
      commitTicks.clear();
      r.port.post({ t: "hold" });
    };

    /** A `world` run whose worker is still making the world: it cannot answer anything yet. */
    const making = () => Boolean(worldDef) && run !== null && !run.made;

    /**
     * Rebinding without `captured` fails the run after `REBIND_TIMEOUT_MS`, counted from when every
     * pending disk capture has answered (`requestCapture` arms it again then) and from when the
     * worker has made its world (`onSim` arms it again then).
     */
    const armRebind = (r: Run) => {
      if (r.rebindTimer !== null) clock.clearTimer(r.rebindTimer);
      r.rebindTimer = null;
      if (r.mode !== "rebinding" || r.pending > 0 || !r.made) return;
      const id = r.id;
      r.rebindTimer = clock.setTimer(() => {
        r.rebindTimer = null;
        if (disposed || run !== r || r.mode !== "rebinding" || r.id !== id || r.pending > 0) return;
        console.error("realtime: the held world did not answer its rebind; the run fails");
        loadFailed = true;
        stopRun();
        invalidate();
      }, REBIND_TIMEOUT_MS);
    };

    /**
     * W2: this term takes the held run over. `head` is the committed head (the relay checkpoint, or
     * the same one again after a refused capture). The worker keeps its own seating and departs the
     * `missing` seats it still has; the page reads the seats from its `captured` (`onRebound`).
     */
    const rebindRun = (r: Run, head: Round) => {
      const peers = ctx.room()?.peers ?? [];
      const present = new Set(peers.map((p) => p.id));
      const missing = [...r.seats].filter((id) => !present.has(id));
      r.id = ++runCounter;
      if (r.term !== ctx.term()) r.refusals = 0;
      r.term = ctx.term();
      r.epoch = ctx.epoch();
      r.mode = "rebinding";
      r.capture = null;
      r.head = head;
      confirmed = head;
      if (lateJoin) r.admitted.clear();
      r.port.post({
        t: "rebind",
        sim: r.id,
        missing,
        offset: ctx.serverNow() - clock.now(),
      });
      if (run !== r) return;
      for (const id of r.seats) {
        if (id === me()) continue;
        const peer = peers.find((p) => p.id === id);
        r.port.post({ t: "connected", player: id, connected: peer?.connected === true });
      }
      armRebind(r);
    };

    /** W3: the worker's head at its held tick. Committed as the page's newest head. */
    const onRebound = (r: Run, message: Extract<SimToPage, { t: "captured" }>) => {
      if (r.mode !== "rebinding" || !runValid(r)) return;
      const state = message.state as Round;
      if (lateJoin) {
        // The worker's seating is the truth: the departed seats go, the page's run follows it.
        const seated = new Set(state.seats);
        for (const id of [...r.seats]) if (!seated.has(id)) dropSeat(r, id);
        for (const id of seated) r.seats.add(id);
      }
      // The size limit is on the packed frame, checked by the net client. A capture over it fails
      // the run like a refused one: it cannot be committed, so it cannot be the page's head.
      const seqBox: { seq: number | null } = { seq: null };
      const seq = ctx.commit(
        state,
        undefined,
        ownerInfo() === null ? undefined : inFront() ? "ready" : "away",
        {
          ...(message.bytes !== undefined && { maxBytes: MAX_SAVE_BYTES }),
          onWire: (bytes, sent) => {
            if (sent) {
              saveTooBig = false;
              latest = state;
              return;
            }
            // The relay never stored it: no later `committed` may count as this head.
            const q = seqBox.seq;
            if (q !== null) {
              sentSaves.delete(q);
              commitTicks.delete(q);
              commitSentAt.delete(q);
            }
            reportTooBig("save", bytes, MAX_SAVE_BYTES);
            if (disposed || run !== r || r.mode !== "confirming") return;
            loadFailed = true;
            stopRun();
            invalidate();
          },
        },
      );
      // No link: the status change that follows holds the run again (W5).
      if (seq === null) return;
      seqBox.seq = seq;
      if (r.rebindTimer !== null) clock.clearTimer(r.rebindTimer);
      r.rebindTimer = null;
      r.worldEpoch = state.worldEpoch ?? r.worldEpoch + 1;
      r.mode = "confirming";
      r.capture = { seq, tick: state.tick };
      sentSaves.set(seq, state);
    };

    /** W4: the relay stored the capture. Play goes on from the captured tick. */
    const resumeWorld = (r: Run) => {
      const capture = r.capture;
      if (!capture) return;
      r.mode = "running";
      r.capture = null;
      r.port.post({ t: "unhold", sim: r.id, tick: capture.tick });
      // No `rebase` here: the takeover and the capture commit are this run's traffic and are charged.
      area?.resetAll();
      ownAsked = false;
      const own = me();
      // The owner's own seat has no stream (its items go straight into its cache), so `resetAll`
      // skips it: what the worker sent it while the link was down was dropped here, yet the game
      // marked it sent. Its stream restarts like a guest's: the game forgets what it holds, and the
      // cache drops what was half received.
      if (worldDef && own !== null && r.seats.has(own)) {
        const cache = replica.cache as Cache | undefined;
        if (cache !== undefined) {
          try {
            worldDef.cache.reset(cache);
          } catch (error) {
            console.error("realtime: the area cache threw on a reset", error);
          }
          bumpArea();
        }
        r.port.post({ t: "areaReset", seat: own });
      }
      if (own !== null && r.seats.has(own)) fullFor.add(own);
      if (fullFor.size > 0 && !fullInflight) {
        fullInflight = true;
        r.port.post({ t: "full" });
      }
    };

    function onSim(r: Run, message: SimToPage) {
      if (disposed || run !== r) return;
      if (!r.made) {
        // Its first word, also when that is still under the run id of before a rebind.
        r.made = true;
        armKeep();
        armRebind(r);
      }
      if (message.t === "error" && r.first) {
        // The round or its world could not be made. This is the run's own worker, and it has stopped: also
        // when the run was held or got another id meanwhile, nothing else will come.
        console.error(`realtime simulation failed: ${message.message}`);
        stopRun();
        // A fixed owner whose world did not load sees Retry and Leave; the heartbeat goes on, so
        // the guests stay in Loading and nothing closes the room.
        if (ownerInfo() !== null) {
          loadFailed = true;
          loadMessage = message.show ? message.message : null;
          invalidate();
        }
        return;
      }
      if (message.sim !== r.id) return;
      if (message.t === "captured") {
        // A disk capture answers its own request (`requestCapture`); only a rebind's answer has no id.
        if (worldDef && message.id === undefined) onRebound(r, message);
        return;
      }
      if (message.t === "over" && r.mode !== "held" && runValid(r)) {
        // The round ended whatever the run was doing (a departure at the rebind can end it).
        latest = message.state as Round;
        ctx.end(latest);
        return;
      }
      if (r.mode !== "running") {
        // Held, rebinding, confirming: every output is dropped (the world is the truth, the page
        // asks for what it needs after the resume). The host store still takes a key.
        if (message.t === "keep") kept.set(message.key, message.value);
        else if (message.t === "error") {
          console.error(`realtime simulation failed: ${message.message}`);
          stopRun();
        }
        return;
      }
      if (!runValid(r)) {
        // W1: a `world` run outlives its term.
        if (worldDef) holdRun();
        else stopRun();
        return;
      }
      const epoch = r.epoch;
      switch (message.t) {
        case "full": {
          const state = message.state as Round;
          if (message.all && !r.first) {
            // A host tool changed the state's shape: one full game to every seat, and the host's
            // own page installs it like a guest would.
            // Not a restore (x: 0): the round is the same, so held controls and the camera stay;
            // only the copy and the prediction are rebuilt.
            latest = state;
            const to = audience(r);
            if (to !== null && sendFull(to, state, false, message.bytes)) {
              const peers = ctx.room()?.peers ?? [];
              for (const id of to) {
                if (peers.some((p) => p.id === id && p.connected)) ready.add(id);
              }
            }
            guestFull(clone(state), false);
            return;
          }
          if (r.first) {
            r.first = false;
            latest = state;
            const to = audience(r);
            const sent = to === null ? false : sendFull(to, state, r.restore, message.bytes);
            ready.clear();
            for (const peer of ctx.room()?.peers ?? []) {
              if (sent && peer.connected && peer.id !== me() && r.seats.has(peer.id)) {
                ready.add(peer.id);
              }
            }
            guestFull(clone(state), r.restore);
            // This answer may be to a request of the resume (W4), not the load's own full game
            // (the load's was dropped while the run was held): it ends that request too, and a seat
            // that asked meanwhile and is not served by it gets its own.
            fullInflight = false;
            for (const id of [...fullFor]) {
              if (id === me() || ready.has(id)) fullFor.delete(id);
            }
            if (fullFor.size > 0) {
              fullInflight = true;
              r.port.post({ t: "full" });
            }
          } else {
            fullInflight = false;
            const peers = ctx.room()?.peers ?? [];
            // A `world` game serves at most one guest's full game per save tick; the others wait.
            let served = false;
            for (const id of [...fullFor]) {
              if (id === me()) {
                // The host's own page repairing its copy (a failed `applyEvent`).
                guestFull(clone(state), true);
                fullFor.delete(id);
                continue;
              }
              if (!peers.some((p) => p.id === id && p.connected)) {
                fullFor.delete(id);
                continue;
              }
              if (worldDef && served) continue;
              if (sendFull(id, state, true, message.bytes)) ready.add(id);
              fullFor.delete(id);
              served = true;
            }
          }
          return;
        }
        case "snapshot": {
          const m: SnapshotMessage<Snapshot> = {
            k: "s",
            r: r.round,
            e: epoch,
            t: message.tick,
            a: message.acks,
            ...(message.sg !== undefined && { sg: message.sg }),
            d: message.snapshot as Snapshot,
          };
          // A seat with a `near` value gets a message of its own, the others share one: either way
          // one `s` per tick for every seat.
          const near = new Map(message.near);
          const own = (id: PlayerId): SnapshotMessage<Snapshot> => {
            const n = near.get(id);
            return n === undefined ? m : { ...m, n };
          };
          const to = playAudience(r);
          if (to !== null) {
            const shared = to.filter((id) => !near.has(id));
            if (shared.length > 0) ctx.send(shared, json(m), "volatile");
            for (const id of to) if (near.has(id)) ctx.send(id, json(own(id)), "volatile");
          }
          if (stats) keep(stats.snapshots, [message.tick, wall()]);
          const id = me();
          guestSnapshot(id === null ? m : own(id));
          return;
        }
        case "batch": {
          if (message.seats) applySeatEvents(r, message.seats);
          const m: BatchMessage<Event> = {
            k: "b",
            r: r.round,
            e: epoch,
            b: message.b,
            ev: message.events as [number, Event][],
            v: message.verdicts,
            ...(message.seats && { sv: message.seats }),
          };
          const to = playAudience(r);
          if (to !== null) ctx.send(to, json(m), "reliable");
          guestBatch(m);
          return;
        }
        case "save": {
          const state = message.state as Round;
          // The world has moved on from what the run was built from: a restart must not rebuild it.
          worldBoot = null;
          if (area) takeArea(r, message.area);
          // The raw size (never less than the packed one) only plans the area allowance, so the
          // pieces always fit the whole commit. The limits themselves are enforced by the net client
          // on the packed frame: the whole commit within `AREA_COMMIT_BYTES`, the commit without
          // `out` (the checkpoint part) within `MAX_SAVE_BYTES`.
          const rawBytes = (message.bytes ?? 0) + ctx.commitOverhead();
          // The head goes on the wire packed: the plan counts it so (a head over 64,000 raw that
          // packs small must not stop the stream).
          const bytes = packedHeadBytes(rawBytes);
          // Area pieces ride as `out`. The pieces are numbered only once sent.
          const plan = area ? planArea(r, bytes) : null;
          // A fixed owner marks its run's commits: `ready` while visible (the session sends it
          // once per term, from the first commit after the first full game), `away` hidden.
          // The size limit is on the frame as it goes on the wire (after packing), checked by the
          // net client: a frame over it is dropped, `onWire` says so.
          const seqBox: { seq: number | null } = { seq: null };
          const seq = ctx.commit(
            state,
            plan && plan.out.length > 0 ? plan.out : undefined,
            ownerInfo() === null ? undefined : inFront() ? "ready" : "away",
            {
              ...(message.bytes !== undefined && {
                maxBytes: plan && plan.out.length > 0 ? AREA_COMMIT_BYTES : MAX_SAVE_BYTES,
                headMaxBytes: MAX_SAVE_BYTES,
              }),
              onWire: (bytes, sent) => {
                const q = seqBox.seq;
                if (!sent) {
                  // The estimate of the packed head may have been too low: plan with raw again.
                  headRatio = null;
                  // No commit, so no confirmation, and the simulation pauses 500 ms ahead.
                  // The limit that applied: the whole commit within `AREA_COMMIT_BYTES` when it
                  // carried pieces and was over that, else the head within `MAX_SAVE_BYTES`.
                  reportTooBig(
                    "save",
                    bytes,
                    plan && plan.out.length > 0 && bytes > AREA_COMMIT_BYTES
                      ? AREA_COMMIT_BYTES
                      : MAX_SAVE_BYTES,
                  );
                  // Its pieces reached nobody: the seats' streams restart.
                  if (q !== null) area?.commitRefused(q);
                  if (q !== null) {
                    sentSaves.delete(q);
                    commitTicks.delete(q);
                    commitSentAt.delete(q);
                  }
                  return;
                }
                saveTooBig = false;
                // A frame with no pieces is the head alone: how well it packed.
                if (!(plan && plan.out.length > 0) && message.bytes !== undefined && rawBytes > 0) {
                  headRatio = Math.min(1, bytes / rawBytes);
                }
                // `latest` is where a restart without a confirmed save begins: it moves only for
                // a frame that was not dropped.
                latest = state;
                if (stats) {
                  stats.saves++;
                  stats.saveBytes += bytes;
                  stats.maxSaveBytes = Math.max(stats.maxSaveBytes, bytes);
                }
              },
            },
          );
          seqBox.seq = seq;
          if (seq !== null) plan?.commit(seq);
          if (area) askArea(r);
          if (seq !== null) {
            commitTicks.set(seq, state.tick);
            sentSaves.set(seq, state);
            if (stats) commitSentAt.set(seq, wall());
          }
          return;
        }
        case "waiting":
          if (stats) stats.pauses++;
          return;
        case "note":
          ctx.note(message.player, message.text);
          return;
        case "keep":
          // Taken like every worker message: only from the valid run (checked above). Before any
          // later save, since the worker posted it first.
          kept.set(message.key, message.value);
          invalidate();
          return;
        case "hooks":
          if (message.ownerWaitMs !== undefined) ctx.setOwnerWaitMs(message.ownerWaitMs);
          if (message.approveJoiners !== undefined && message.approveJoiners !== approve) {
            approve = message.approveJoiners;
            invalidate();
          }
          return;
        case "refused":
          // `admit` said no: the peer stays pending; the owner's control and its screen show why.
          refusedWhy.set(message.player, message.why);
          ctx.send(message.player, json({ k: "pj", e: epoch, why: message.why }), "reliable");
          invalidate();
          return;
        case "error":
          console.error(`realtime simulation failed: ${message.message}`);
          stopRun();
          return;
        default:
      }
    }

    // -- host: messages from guests ----------------------------------------------------

    const onControls = (from: PlayerId, d: Record<string, unknown>) => {
      const r = run;
      if (!r || !runValid(r)) return;
      if (d.r !== r.round || d.e !== r.epoch || !r.seats.has(from) || !ready.has(from)) return;
      const { n, g, t } = d;
      if (!isInt(n) || n < 1 || !isInt(g) || typeof t !== "number" || !Number.isFinite(t)) return;
      if (t > ctx.serverNow() + FUTURE_SLACK_MS) return;
      let track = tracks.get(from);
      if (!track || g > track.g) {
        track = { g, n: 0 };
        tracks.set(from, track);
      } else if (g < track.g) return;
      if (n <= track.n) return;
      track.n = n;
      fronts.set(from, { front: d.f === 1, at: now() });
      r.port.post({
        t: "controls",
        player: from,
        n,
        at: t,
        controls: d.c,
        ...(validShot(d.s) && { shot: d.s }),
        ...(d.z === 1 && { standIn: true }),
      });
    };

    const onAction = (from: PlayerId, d: Record<string, unknown>) => {
      const r = run;
      if (!r || !runValid(r)) return;
      if (d.r !== r.round || d.e !== r.epoch || !r.seats.has(from) || !ready.has(from)) return;
      if (!isInt(d.n) || d.n < 1) return;
      const t = now();
      const times = (actionTimes.get(from) ?? []).filter((x) => t - x < 1000);
      if (times.length >= MAX_ACTIONS_PER_SECOND) return;
      times.push(t);
      actionTimes.set(from, times);
      r.port.post({
        t: "action",
        player: from,
        n: d.n,
        action: d.a,
        ...(validShot(d.s) && { shot: d.s }),
      });
    };

    /** One full-game copy to one device; repeated requests are merged into one answer. */
    const requestFull = (from: PlayerId, force = false) => {
      if (!ctx.isHost()) return;
      // Holding or installing a restore: there is no run, and the restore full goes to everyone.
      if (restoreBlocking()) return;
      if (lateJoin) {
        // Only a seat of the last head the relay confirmed in this term (never an Admitted seat
        // whose head is not confirmed yet, nor a peer outside the seats).
        const head = confirmed ?? (ctx.phase() === "ended" ? latest : null);
        if (!head?.seats.includes(from)) return;
      } else if (!roundSeats().has(from)) return;
      // A guest that keeps asking gets one full game a second at most (each is a copy of up to 48 KB and a
      // reliable send, paid from the host's relay allowance). It asks again while it still waits.
      const t = now();
      const last = fullAt.get(from);
      if (!force && last !== undefined && t - last < FULL_MIN_GAP_MS) return;
      fullAt.set(from, t);
      if (run) {
        fullFor.add(from);
        // A held, rebinding or confirming run answers nothing: the requests wait for the resume.
        if (run.mode !== "running") return;
        // A `world` game serves a guest's full game at the next save tick (at most one per tick),
        // so a rejoin storm cannot bury the uplink; the owner's own page is served at once.
        if (!fullInflight && (!worldDef || from === me())) {
          fullInflight = true;
          run.port.post({ t: "full" });
        }
        return;
      }
      if (ctx.phase() === "ended" && latest) {
        // Results: the state's JSON is not at hand, so measure it here (a rare, single request).
        const bytes = new TextEncoder().encode(JSON.stringify(latest)).length;
        if (sendFull(from, latest, true, bytes)) ready.add(from);
      }
    };

    /**
     * The host answers one request for the host store: to the asking id only, and at most
     * `KEPT_ANSWERS_PER_SECOND` a second per guest (the rest are dropped; the guest retries).
     */
    const onKeptRequest = (from: PlayerId, d: Record<string, unknown>) => {
      if (!ctx.isHost()) return;
      // A late-join round answers only a seat that got a full game of the current generation.
      if (lateJoin ? !ready.has(from) : !roundSeats().has(from)) return;
      const round = run?.round ?? latest?.round ?? null;
      if (round === null || d.r !== round) return;
      const key = d.key;
      if (key !== null && typeof key !== "string") return;
      const t = now();
      const times = (keptTimes.get(from) ?? []).filter((x) => t - x < 1000);
      keptTimes.set(from, times);
      if (times.length >= KEPT_ANSWERS_PER_SECOND) return;
      times.push(t);
      const value: Json = key === null ? [...kept.keys()] : (kept.get(key) ?? null);
      ctx.send(from, json({ k: "ka", e: ctx.epoch(), r: round, key, d: value }), "reliable");
    };

    // -- guest: messages from the host ---------------------------------------------------

    /** Messages count only from the host the relay names, on the current epoch and connection. */
    const fromHost = (from: PlayerId, e: unknown) =>
      from === hostId() && e === ctx.epoch() && ctx.status() === "connected" && roundPhase();

    function guestFull(state: Round, restore: boolean) {
      if (lateJoin) {
        // A pending device leaves its screen on a full game that seats it. The full comes from the
        // host the relay names, in the current epoch (`fromHost`), so a guest cannot forge it.
        const id = me();
        if (id === null || !state.seats.includes(id)) return;
        pendingWhy = null;
        dropSeatsWait();
      } else if (mySeat() === null) return; // waits for the next lobby: nothing gameplay on its handle
      if (stats) keep(stats.fulls, { at: wall(), restore });
      if (restore || replica.game?.round !== state.round) clearHeld();
      // The area cache belongs to one round: a new round makes a new one (a restore of the same
      // round keeps it, last seen, until new items replace it).
      if (worldDef && (replica.cache === undefined || replica.game?.round !== state.round)) {
        replica.cache = worldDef.cache.create();
        bumpArea();
        areaGuest?.forget(state.round);
        ownAsked = false;
      }
      replica.install(state, restore);
      needFull = false;
      hostChanged = false;
      lastHostMsg = now();
      frozenAt = null;
      updateResult();
      const id = me();
      if (id !== null && mySeat() !== null) actions.adopt(state, id);
      recompute();
      invalidate();
    }

    function guestSnapshot(m: SnapshotMessage<Snapshot>) {
      const game = replica.game;
      if (needFull || !game || m.r !== game.round || mySeat() === null) return;
      if (!isInt(m.t) || !Array.isArray(m.a)) return;
      if (lateJoin) {
        // Its acks and the game's seat indices belong to one seat generation: only the installed one.
        const sg = m.sg ?? 0;
        const have = game.seatGen ?? 0;
        if (sg !== have) {
          if (sg > have) awaitSeats(sg);
          return;
        }
      }
      lastHostMsg = now();
      replica.snapshot(m, now());
    }

    /** A newer seat generation was seen: its `seats` event should follow within `SEATS_WAIT_MS`. */
    function awaitSeats(sg: number) {
      if (seatsWait && seatsWait.sg >= sg) return;
      dropSeatsWait();
      const wait = { sg, timer: null as unknown };
      wait.timer = clock.setTimer(() => {
        if (seatsWait !== wait) return;
        seatsWait = null;
        if ((replica.game?.seatGen ?? 0) >= sg || disposed) return;
        const id = me();
        if (ctx.isHost()) {
          if (id !== null) requestFull(id, true);
        } else sendRequestFull();
      }, SEATS_WAIT_MS);
      seatsWait = wait;
    }

    function guestBatch(m: BatchMessage<Event>) {
      const game = replica.game;
      if (needFull || !game || m.r !== game.round || mySeat() === null) return;
      lastHostMsg = now();
      const id = me();
      const result = replica.batch(m, (v) => {
        if (v.p === id) actions.verdict(v);
      });
      if (result === "gap") {
        // A missing batch, or one whose events failed to apply: the copy is wrong until a full game.
        needFull = true;
        if (ctx.isHost()) {
          if (id !== null) requestFull(id, true); // our own simulation repairs our own page
        } else sendRequestFull();
        recompute();
        invalidate();
      } else if (result === "applied") {
        if (seatsWait && (replica.game?.seatGen ?? 0) >= seatsWait.sg) dropSeatsWait();
        updateResult();
        invalidate();
      }
    }

    function sendRequestFull() {
      if (ctx.isHost()) return;
      ctx.send(
        "host",
        json({ k: "rf", r: replica.game?.round ?? null, b: replica.game?.batch ?? 0 }),
        "reliable",
      );
    }

    // -- area: acknowledgements (host) and pieces (guest) -----------------------------------

    /** Host: a seat's acknowledgement. Only a seat of the run that got its full game counts. */
    const onAreaAck = (from: PlayerId, d: Record<string, unknown>) => {
      const r = run;
      if (!area || !r || !runValid(r) || !r.seats.has(from) || !ready.has(from)) return;
      area.onAck(from, d, r.round, r.worldEpoch);
    };

    /** Guest: a piece from the host the relay names, for the round this device has. */
    const onAreaPiece = (from: PlayerId, d: Record<string, unknown>) => {
      if (!worldDef || !areaGuest || ctx.isHost() || from !== hostId()) return;
      if (ctx.status() !== "connected" || !roundPhase()) return;
      const game = replica.game;
      const cache = replica.cache as Cache | undefined;
      const { r, we, s, q } = d;
      if (!isInt(r) || !isInt(we) || !isInt(s) || !isInt(q) || q < 1) return;
      if (!game || cache === undefined || mySeat() === null) {
        // Dropped without credit or gap: the first ack after the install restarts the stream.
        areaGuest.missed({ r, we, s });
        return;
      }
      if (r !== game.round) {
        // The next round's first pieces can beat its full game.
        if (r > game.round) areaGuest.missed({ r, we, s });
        return;
      }
      const installed = areaGuest.piece(
        { r, we, s, q, d: (d.d ?? null) as Json },
        relayMessageBytes(from, d as unknown as Json),
        now(),
        cache,
        worldDef.cache,
      );
      if (installed) bumpArea();
    };

    // -- guest: reading the host's store ---------------------------------------------------

    const guestRound = () => replica.game?.round ?? ctx.round();

    /** Drops the cache when the host epoch or the round changed (a new host has another store). */
    const checkKeptScope = (): number | null => {
      const round = guestRound();
      const epoch = ctx.epoch();
      if (keptScope && (keptScope.epoch !== epoch || keptScope.round !== round)) dropKeptCache();
      keptScope ??= { epoch, round };
      return round;
    };

    /** Sends the next wanted request if none is open. One open request per guest, retried after 2 s. */
    const askKept = () => {
      if (keptOpen || disposed || ctx.isHost() || ctx.status() !== "connected") return;
      if (hostId() === null || mySeat() === null || keptWanted.length === 0) return;
      const round = guestRound();
      if (round === null) return;
      const key = keptWanted.shift() as string | null;
      const open: { key: string | null; timer: unknown } = { key, timer: null };
      keptOpen = open;
      ctx.send("host", json({ k: "kq", r: round, key }), "reliable");
      open.timer = clock.setTimer(() => {
        if (keptOpen !== open) return;
        keptOpen = null;
        keptWanted.unshift(key);
        askKept();
      }, KEPT_RETRY_MS);
    };

    const wantKept = (key: string | null) => {
      if (keptOpen && keptOpen.key === key) return;
      if (!keptWanted.includes(key)) keptWanted.push(key);
      askKept();
    };

    /** An answer counts only from the current host, epoch and round, and only for the open request. */
    const onKeptAnswer = (from: PlayerId, d: Record<string, unknown>) => {
      if (ctx.isHost() || !fromHost(from, d.e)) return;
      const round = checkKeptScope();
      const open = keptOpen;
      if (d.r !== round || !open || d.key !== open.key) return;
      clock.clearTimer(open.timer);
      keptOpen = null;
      const at = now();
      if (open.key === null) {
        const list = Array.isArray(d.d)
          ? d.d.filter((k): k is string => typeof k === "string")
          : [];
        keptList = { keys: list, at };
      } else {
        keptCache.set(open.key, { value: d.d === undefined ? null : (d.d as Json), at });
      }
      askKept();
      invalidate();
    };

    const reader: KeptReader = {
      get(key): KeptEntry {
        if (ctx.isHost()) {
          return kept.has(key)
            ? { state: "ready", value: kept.get(key) as Json }
            : { state: "missing" };
        }
        checkKeptScope();
        const entry = keptCache.get(key);
        if (entry && entry.value !== null) return { state: "ready", value: entry.value };
        // "Missing" is asked again after a while: the host may keep the key later.
        if (entry && now() - entry.at < KEPT_FRESH_MS) return { state: "missing" };
        wantKept(key);
        return entry ? { state: "missing" } : { state: "loading" };
      },
      keys() {
        if (ctx.isHost()) return [...kept.keys()];
        checkKeptScope();
        if (!keptList || now() - keptList.at >= KEPT_FRESH_MS) wantKept(null);
        return keptList ? keptList.keys : null;
      },
    };

    // -- sending: controls, actions, "I am here" -------------------------------------------

    const inFront = () => visibility.visible();

    const sendControls = () => {
      const game = replica.game;
      const id = me();
      if (!game || id === null) return;
      const enabled = inputEnabled();
      // A latched press (pressed and released between two samples) adds its one shot timing to
      // this sample; the controls are always the newest held ones, so a released trigger is not
      // sent as still held (the host would keep firing for the hold window).
      const fresh = enabled ? latched : null;
      latched = null;
      const controls = enabled ? held.controls : definition.neutralControls;
      // While the trigger is held the pair captured when the shot was set is resent with every
      // sample.
      const muzzle = enabled ? held.shot : undefined;
      const timing = enabled
        ? (fresh?.timing ?? (muzzle ? (held.timing ?? replica.timing(muzzle, now())) : undefined))
        : undefined;
      // Neutral stand-in: input is off, or the board has not supplied controls since the last clear.
      const standIn = !enabled || !supplied;
      const n = ++controlN;
      const t = ctx.serverNow();
      replica.noteSample(n, controls);
      const r = run;
      if (r && runValid(r)) {
        r.port.post({
          t: "controls",
          player: id,
          n,
          at: t,
          controls,
          ...(timing && { shot: timing }),
          ...(standIn && { standIn: true }),
        });
      } else if (!ctx.isHost()) {
        ctx.send(
          "host",
          json({
            k: "c",
            r: game.round,
            e: ctx.epoch(),
            g: generation,
            n,
            t,
            f: inFront() ? 1 : 0,
            c: controls,
            ...(timing && { s: timing }),
            ...(standIn && { z: 1 }),
          }),
          "volatile",
        );
      }
    };

    const sendAction = (n: number, round: number, action: Action, timing: ShotTiming | null) => {
      const id = me();
      const r = run;
      if (r && runValid(r) && id !== null) {
        // The host's own action is held to the round like a guest's (`onAction`): one made for
        // another round must not run in this one; the queue cancels it when it adopts this round.
        if (round !== r.round) return;
        r.port.post({
          t: "action",
          player: id,
          n,
          action,
          ...(timing && { shot: timing }),
        });
      } else {
        ctx.send(
          "host",
          json({ k: "a", r: round, e: ctx.epoch(), n, a: action, ...(timing && { s: timing }) }),
          "reliable",
        );
      }
    };

    const step = () => {
      recompute();
      const t = now();
      const connected = ctx.status() === "connected";
      const active = connected && mySeat() !== null && playingPhase();
      const owned = !ownerBlocked();
      if (active && replica.game && !needFull && owned) sendControls();
      if (
        worldDef &&
        areaGuest &&
        connected &&
        !ctx.isHost() &&
        hostId() !== null &&
        replica.cache !== undefined
      ) {
        // At most `AREA_ACKS_PER_SECOND` a second; the guest decides when one is due.
        const ack = areaGuest.take(t, replica.cache as Cache, worldDef.cache);
        if (ack) ctx.send("host", json(ack), "reliable");
      }
      actions.pump(
        t,
        active && replica.game !== null && !needFull && roundResult === null && owned,
        sendAction,
      );
      // "I am here": any visible, connected device says so about once a second while it waits for
      // a host or a full game, and while the room has no host at all, whether or not it plays in
      // the round (a seat that missed Start can host: it loads the save and serves it). Without
      // this, a room whose candidates all were hidden stays without a host.
      if (connected && !ctx.isHost() && owned && inFront() && t - lastHere >= HERE_EVERY_MS) {
        const noHost = hostId() === null;
        const waiting =
          noHost || (active && (needFull || overlay === "waiting" || overlay === "switching-host"));
        if (waiting) {
          lastHere = t;
          ctx.send("host", json({ k: "here" }), "volatile");
          if (active && needFull && !noHost) sendRequestFull();
        }
      }
      const r = run;
      if (r && runValid(r) && t - lastClock >= CLOCK_EVERY_MS) {
        lastClock = t;
        r.port.post({ t: "clock", offset: ctx.serverNow() - clock.now() });
      }
    };

    // -- the loop that drives sampling ---------------------------------------------------

    let pump: unknown = null;
    const startPump = () => {
      if (pump !== null || disposed) return;
      const tick = () => {
        pump = null;
        if (disposed || !playingPhase()) return;
        step();
        pump = clock.setTimer(tick, 1000 / CONTROLS_PER_SECOND);
      };
      pump = clock.setTimer(tick, 1000 / CONTROLS_PER_SECOND);
    };
    const stopPump = () => {
      if (pump !== null) clock.clearTimer(pump);
      pump = null;
    };

    // -- hidden tab ----------------------------------------------------------------------

    const pickHandoff = (): PlayerId | null => {
      const t = now();
      const peers: PeerInfo[] = ctx.room()?.peers ?? [];
      for (const peer of peers) {
        if (peer.id === me() || !peer.connected || !peer.canHost) continue;
        const f = fronts.get(peer.id);
        if (f?.front && t - f.at < IN_FRONT_STALE_MS) return peer.id;
      }
      return null;
    };

    /**
     * A fixed owner's page hides or shows (d117, d150, d226). In a round, hiding pauses the run and
     * commits the head marked `away`, which starts the countdown; showing sends `ownerBack` and
     * starts the run again from that head (its first commit after the first full is `ready`). In
     * lobby and results hiding starts nothing: a socket the phone closes is a drop like any other;
     * only a page that took over hidden (or sent `away`) tells the relay when it is visible again,
     * and commits `ready` at once, as it already has a playable head.
     */
    const onOwnerVisibility = () => {
      const phase = ctx.phase();
      if (!inFront()) {
        if (phase !== "playing") return;
        // A `world` run is the world: it stays and only stops ticking (2A background pause).
        if (worldDef && run) run.port.post({ t: "hidden", hidden: true });
        else stopRun();
        awaySent = true;
        // At once and raw: a hidden iOS page may freeze before a deflate finishes.
        const seq = ctx.recommit({ now: true });
        // Installing: this commit holds `R` again (marked `away`) and is the one that counts.
        if (restoreState === "installing" && hold && seq !== null) hold.seq = seq;
        return;
      }
      const info = ownerInfo();
      const waiting = awaySent || (info !== null && info.deadline !== null);
      awaySent = false;
      if (waiting) ctx.ownerBack();
      if (phase === "playing") {
        // A kept world run goes on from now; the hidden time is not caught up.
        if (worldDef && run) run.port.post({ t: "hidden", hidden: false });
        // A failed load restarts only with the owner's Retry tap, never by the page coming back.
        // Holding a restore or a fence: no run starts from the checkpoint (2B).
        if (!run && !loadFailed && !heldBack() && (confirmed ?? latest)) {
          const from = (confirmed ?? latest) as Round;
          latest = from;
          startRun(from, true);
        }
      } else if (waiting) {
        ctx.recommit();
      }
    };

    const retryLoad = () => {
      if (restoreBlocking()) {
        // The install threw: Install again under the same guard (no run exists to restart).
        if (!loadFailed || !ctx.isHost()) return;
        loadFailed = false;
        if (loadOutcome?.status === "error") {
          // The load itself failed: ask the shell again (a new promise), still holding.
          loadMessage = null;
          loadOutcome = null;
          loadPromise = null;
          sharedLoad = null;
          // Retry on the lost-save sheet is one read, then the sheet again.
          saveLost = null;
          lostReads = WORLD_LOAD_TRIES - 1;
          const again = ensureLoad();
          const mine = hold;
          if (again === null) {
            if (worldDef) worldSaveGone("missing");
            else installFromCheckpoint();
          } else {
            void again.then(() => {
              if (!disposed && hold === mine) tryInstall();
            });
          }
          invalidate();
          return;
        }
        invalidate();
        tryInstall();
        return;
      }
      if (!ctx.isHost() || run || !playingPhase() || fenced()) return;
      const from = confirmed ?? latest;
      if (!from) return;
      latest = from;
      if (worldDef) {
        // The world lived in the worker that ended: a head cannot rebuild it. Load again (2B), so
        // the newest device save is read and installed.
        loadFailed = false;
        loadMessage = null;
        loadOutcome = null;
        loadPromise = null;
        installed = false;
        if (enterHolding(from)) {
          invalidate();
          return;
        }
      }
      startRun(from, true);
      invalidate();
    };

    /** The page's evaluation of `approveJoiners` when no run does it (lobby, results, stopped). */
    const evalApprove = () => {
      if (run || !definition.approveJoiners) return;
      const config = ctx.config();
      if (config === null) return;
      const value = definition.approveJoiners(config as Config, latest?.game ?? null) === true;
      if (value === approve) return;
      approve = value;
      invalidate();
    };

    const offVisibility = visibility.subscribe(() => {
      if (disposed || !ctx.isHost()) return;
      if (ownerInfo() !== null) return onOwnerVisibility();
      if (!playingPhase()) return;
      if (!inFront()) {
        if (!run) return;
        const to = pickHandoff();
        stopRun(); // nobody in front: stop simulating and let the watchdog move on
        if (to !== null) ctx.handoff(to);
      } else if (!run && !heldBack() && (confirmed ?? latest)) {
        // Restart from what the relay confirmed: the last save sent may never have arrived.
        const from = (confirmed ?? latest) as Round;
        latest = from;
        startRun(from, true);
      }
    });

    // -- the live driver -----------------------------------------------------------------

    /** `retain`: a `world` run outlives the term (W1); else it ends as it always did. */
    const resetHostTerm = (retain = false) => {
      if (retain && worldDef && run) holdRun();
      else stopRun();
      // The term ended: pieces on the wire are lost with the link, so every stream starts again.
      area?.resetAll();
      ownAsked = false;
      sentSaves.clear();
      confirmed = null;
      ready.clear();
      tracks.clear();
      fronts.clear();
      actionTimes.clear();
      fullAt.clear();
      clearHeld();
      loadFailed = false;
      loadMessage = null;
      restoreReset();
    };

    // -- capture (2B) ------------------------------------------------------------------------

    /**
     * Builds the capture of a round copy the worker posted, with the host store as it is now (or
     * `store`: the copy a teardown took at its trigger, the session's own is cleared by then).
     */
    const buildCapture = (
      state: Round,
      opts: { kind: SaveKind; ended: boolean },
      store: Map<string, Json> = kept,
      worldData?: Json,
    ): RealtimeCapture<State> => {
      // A `world` capture saves the head plus the data the worker's `toSave` made at the same tick.
      if (worldDef && worldData === undefined) throw new Error("the worker sent no world save");
      const saved: SaveRun = {
        rng: state.rng,
        tick: state.tick,
        round: state.round,
        acts: clone(state.acts as Record<string, ActionRecord>),
      };
      const copy = store.size > 0 ? clone(Object.fromEntries(store)) : undefined;
      const capture: RealtimeCapture<State> = {
        kind: opts.kind,
        tick: state.tick,
        round: state.round,
        ended: opts.ended,
        state: state.game,
        run: saved,
        ...(copy && { kept: copy }),
        toEnvelope: (world) =>
          createEnvelope(saveGame as SaveGame<State>, {
            ...world,
            kind: capture.kind,
            ended: capture.ended,
            run: capture.run,
            state: worldDef
              ? ({ head: capture.state, world: worldData } as unknown as State)
              : capture.state,
            ...(capture.kept && { kept: capture.kept }),
          }),
      };
      return capture;
    };

    /**
     * Asks a worker for a capture and resolves with it, or with null when it does not answer within
     * `CAPTURE_TIMEOUT_MS`. `detached`: the run is no longer the session's (teardown), so its `keep`
     * messages that come before the answer are taken here (into `store`, the teardown's copy of
     * the host store, when given), and its worker is the caller's to end.
     */
    const requestCapture = (
      target: Run,
      opts: { pause: boolean; kind: SaveKind; ended: boolean },
      detached: boolean,
      store?: Map<string, Json>,
      wait: {
        timeoutMs?: number;
        /** The request timed out, then the worker answered: that capture, once. */
        onLate?: (capture: RealtimeCapture<State>) => void;
      } = {},
    ): Promise<RealtimeCapture<State> | null> =>
      new Promise((resolve) => {
        const id = ++captureCounter;
        let done = false;
        let timer: unknown = null;
        let off = () => {};
        // A capture allowed longer than a person waits (a recovery copy, an autosave) is nobody's
        // step: it neither holds off the rebinding timeout nor keeps a stopped worker alive, so a
        // worker that died without a word still fails the run on time.
        const counted =
          !detached && !(wait.timeoutMs !== undefined && wait.timeoutMs > CAPTURE_TIMEOUT_MS);
        if (counted) {
          target.pending++;
          // The rebinding timeout counts from when every pending disk capture has answered.
          if (target.rebindTimer !== null) {
            clock.clearTimer(target.rebindTimer);
            target.rebindTimer = null;
          }
        }
        const finish = (value: RealtimeCapture<State> | null) => {
          if (done) return;
          done = true;
          off();
          if (timer !== null) clock.clearTimer(timer);
          if (value === null && !detached && opts.pause) {
            // The worker may still answer late and pause: a resume follows it, unless the page's
            // holds keep the run paused (it resumes the run itself when they end).
            if (pageHolds()) capturePaused = target;
            else target.port.post({ t: "resume" });
          }
          if (counted && --target.pending === 0) {
            if (target.stopped) target.port.terminate();
            else armRebind(target);
          }
          resolve(value);
        };
        off = target.port.listen((message) => {
          // A disk capture is its own answer, matched by its request id alone: never fenced by the
          // run id (a rebind changes it) or by held state.
          if (message.t === "captured") {
            if (message.id !== id) return;
          } else if (message.sim !== target.id) return;
          if (message.t === "keep") {
            // Before the answer, by the worker's order: the store must hold every key up to the
            // tick. A run the session no longer listens to cannot do it itself.
            if (detached || target.stopped) (store ?? kept).set(message.key, message.value);
          } else if (message.t === "captured" && message.id === id) {
            finish(built(message));
          } else if (message.t === "error" && (detached || target.stopped)) finish(null);
        });
        const built = (message: Extract<SimToPage, { t: "captured" }>) => {
          try {
            const capture = buildCapture(message.state as Round, opts, store, message.save);
            if (message.block !== undefined) capture.blockMs = message.block;
            return capture;
          } catch (error) {
            console.error("realtime: the capture could not be built", error);
            return null;
          }
        };
        timer = clock.setTimer(() => {
          finish(null);
          const onLate = wait.onLate;
          if (!onLate) return;
          // The worker may still answer: that answer goes to `onLate`, once, and nowhere else.
          const lateOff = target.port.listen((message) => {
            if (message.t !== "captured" || message.id !== id) return;
            lateOff();
            const capture = built(message);
            if (capture) onLate(capture);
          });
        }, wait.timeoutMs ?? CAPTURE_TIMEOUT_MS);
        target.port.post({ t: "capture", id, pause: opts.pause });
      });

    const sameTickAsLast = (capture: { round: number; tick: number }) =>
      lastCapture !== null &&
      lastCapture.round === capture.round &&
      lastCapture.tick === capture.tick;
    const noteCapture = (capture: { round: number; tick: number }) => {
      lastCapture = { round: capture.round, tick: capture.tick };
    };

    /** The shell's run binding, read at a capture's trigger (2B). Never throws. */
    const takeStamp = (): CaptureStamp | null | undefined => {
      if (!options.stampCapture) return undefined;
      try {
        return options.stampCapture();
      } catch {
        return null;
      }
    };
    const stamped = (
      result: RealtimeCapture<State> | null,
      stamp: CaptureStamp | null | undefined,
    ) => {
      if (result && stamp !== undefined) result.stamp = stamp;
      return result;
    };

    /** `handle.capture`: this page's run, paused at the captured tick unless `pause` is false. */
    const capture = (given: CaptureOptions = {}): Promise<RealtimeCapture<State> | null> => {
      const r = run;
      // A retained world answers a disk capture in every state (held: the held tick).
      if (!saveGame || !r || (!worldDef && !runValid(r))) return Promise.resolve(null);
      const stamp = takeStamp();
      const onLate = given.onLate;
      return requestCapture(
        r,
        { pause: given.pause ?? true, kind: given.kind ?? "leave", ended: given.ended ?? false },
        false,
        undefined,
        {
          ...(given.timeoutMs !== undefined && { timeoutMs: given.timeoutMs }),
          ...(onLate && {
            onLate: (late: RealtimeCapture<State>) => {
              if (given.recovery !== true) noteCapture(late);
              onLate(stamped(late, stamp) as RealtimeCapture);
            },
          }),
        },
      ).then((result) => {
        if (result && given.recovery !== true) noteCapture(result);
        if (result && (given.pause ?? true) && run === r) capturePaused = r;
        return stamped(result, stamp);
      });
    };

    /** The run a capture paused and nothing has resumed yet (null: none, or another run now). */
    let capturePaused: Run | null = null;
    /** The page's save holds still keep the run paused (`captureHeld`). Never throws. */
    const pageHolds = () => {
      try {
        return options.captureHeld?.() === true;
      } catch {
        return false;
      }
    };
    /** A resume was asked for (the page's, or a cancelled fence's) that no run could take then. */
    let owed = false;
    const resumeRun = (r: Run) => {
      if (capturePaused === r) capturePaused = null;
      owed = false;
      r.port.post({ t: "resume" });
    };

    const resume = () => {
      const r = run;
      // A retained world is paused by a capture in any state, so it is resumed in any state.
      if (r && (worldDef || runValid(r))) resumeRun(r);
      else if (capturePaused !== null) owed = true;
    };

    /**
     * Right after a reconnect: a resume that was owed (asked while no run could take it) goes to
     * the run the capture paused, unless the page's holds or a fence still keep it.
     */
    const resumeOwed = () => {
      const r = run;
      if (!owed || !r || capturePaused !== r || pageHolds() || fenced()) return;
      resumeRun(r);
    };

    const captureKind = (): SaveKind => {
      const info = ctx.closeInfo();
      return ctx.drainAt() !== null || info?.why === "update" || info?.reason === "outdated"
        ? "release"
        : "linkLost";
    };

    /**
     * A `world` page lost its link: the worker stays (it is held next), but 2B's disk save of the
     * world as it is goes out all the same. No pause, the worker is not ended.
     */
    const linkCapture = (kind: SaveKind = captureKind()) => {
      const r = run;
      if (!r || !saveGame || !options.onCapture) return;
      // Read at the trigger (2B): a rebind or a new run may come before the worker answers.
      const stamp = takeStamp();
      void requestCapture(r, { pause: false, kind, ended: false }, false).then((result) => {
        if (!result || sameTickAsLast(result)) return;
        noteCapture(result);
        // The run ended while the worker answered (the page went, a new run replaced it): this
        // is its last state, and the teardown capture of the same tick is dropped as the same.
        if (run !== r) result.teardown = true;
        options.onCapture?.(stamped(result, stamp) as RealtimeCapture<State>);
      });
    };

    /**
     * Teardown capture (steps 1 to 6): the host's run is detached from the session at once (as
     * `stopRun` does) but its worker lives until it answered or `CAPTURE_TIMEOUT_MS` passed. Kind
     * and reason are read here, at the trigger, with the close in hand (`closeInfo`, `drainAt`).
     * The run is gone afterwards, so a second loss finds nothing to capture (one per loss).
     */
    const teardownCapture = () => {
      const r = run;
      if (!r || !saveGame || !options.onCapture) return;
      teardownOut++;
      const kind = captureKind();
      // The session's store goes with `closed` and `dispose`, before the worker answers: the
      // capture keeps its own copy, which the worker's late `keep` messages still update.
      const store = new Map(kept);
      // Who the capture belongs to is read now, at the trigger: the page may bind another run or
      // go away before the worker answers.
      const stamp = takeStamp();
      run = null;
      fullFor.clear();
      fullInflight = false;
      commitTicks.clear();
      r.off();
      void requestCapture(r, { pause: true, kind, ended: false }, true, store).then((result) => {
        r.port.terminate();
        try {
          if (!result || sameTickAsLast(result)) return;
          noteCapture(result);
          result.teardown = true; // the run ended with it: its last state
          options.onCapture?.(stamped(result, stamp) as RealtimeCapture<State>);
        } finally {
          teardownOut--;
        }
      });
    };

    // -- same-room recovery (2B, d118) -------------------------------------------------------

    /**
     * Keeps the keepalive in step with what holds: armed while a restore holds, a fence is held or
     * the worker still makes its world, cleared otherwise. `push`: a commit of this page was just
     * sent (never "confirmed": the round trip must not add to the gap), so the next beat is due a
     * full interval from now; any other call leaves a running timer where it is.
     */
    /** Seq of the keepalive's latest own commit: older confirmations do not move the next beat. */
    let beatSeq: number | null = null;
    const beating = () => restoreState === "holding" || fenced() || making();
    function armKeep(push = false) {
      const needed = !disposed && beating();
      if (!needed || push) {
        if (keepTimer !== null) clock.clearTimer(keepTimer);
        keepTimer = null;
      }
      if (!needed) beatSeq = null;
      if (!needed || keepTimer !== null) return;
      keepTimer = clock.setTimer(() => {
        keepTimer = null;
        if (disposed || !beating()) return;
        if (making() && run && now() - run.from >= WORLD_MAKE_TIMEOUT_MS) {
          console.error("realtime: the worker did not get its world made; the run fails");
          loadFailed = true;
          stopRun();
          invalidate();
        }
        if (ctx.isHost()) beatSeq = ctx.recommit() ?? beatSeq;
        armKeep(true);
      }, HOLD_HEARTBEAT_MS + 100);
    }

    function restoreReset() {
      if (restoreBlocking()) restoreState = "idle";
      hold = null;
      stopLostRead();
      armKeep();
    }

    function stopLostRead() {
      if (lostTimer !== null) clock.clearTimer(lostTimer);
      lostTimer = null;
    }

    /** The page's one load: asked once, kept for the page's life. Null: no world for this room. */
    const ensureLoad = (): Promise<RestoreOutcome> | null => {
      if (loadPromise !== null) return loadPromise;
      let asked: Promise<RestoreOutcome> | null;
      try {
        asked = askLoad(false);
      } catch {
        asked = Promise.reject(new Error("the load threw"));
      }
      if (asked === null) return null;
      // A rejected read is an error (Retry asks again), not a corrupt row ("invalid").
      const failed = (): RestoreOutcome => ({
        status: "error",
        kind: "unreadable",
        message: "The saved world could not be read. Try again.",
      });
      loadPromise = asked.then(
        (outcome) => (loadOutcome = outcome),
        () => (loadOutcome = failed()),
      );
      return loadPromise;
    };

    /**
     * This page just became host of a running round: holds the run back and waits for the load
     * (idle to holding). False when nothing applies: the run starts as it always did.
     */
    const enterHolding = (play: Round): boolean => {
      const owner = ownerInfo();
      if (!options.restore || !saveGame || installed || owner === null || me() !== owner.creator) {
        return false;
      }
      // A running round is what this page recovers: a row read for a Start is not for it.
      dropStartSave();
      const promise = ensureLoad();
      if (promise === null) return false;
      const mine: NonNullable<typeof hold> = {
        term: ctx.term(),
        epoch: ctx.epoch(),
        round: play.round,
        seq: null,
        refused: [],
      };
      hold = mine;
      restoreState = "holding";
      // 2A's loading heartbeat, kept up here for a page that did not send `ownerBack`.
      armKeep();
      // Settled already or later: the kept promise serves every term, the guard decides.
      void promise.then(() => {
        if (!disposed && hold === mine) tryInstall();
      });
      return true;
    };

    /** Action marks of `R` (Install step 3): the save's when it is ahead, a refusal when it is behind. */
    const mergeActs = (play: Round, saved: SaveRun): Record<PlayerId, ActionRecord> => {
      const fromSave = saved.round === play.round ? saved.acts : {};
      const out: Record<PlayerId, ActionRecord> = {};
      for (const id of new Set([...Object.keys(play.acts), ...Object.keys(fromSave)])) {
        const s = fromSave[id];
        const c = play.acts[id];
        if (s && (!c || s.n >= c.n)) {
          out[id] = { n: s.n, ok: s.ok, ...(s.error !== undefined && { error: s.error }) };
        } else if (c) {
          out[id] = { n: c.n, ok: false, error: "The world went back to the last save." };
        }
      }
      return out;
    };

    /** The load found no usable save: the checkpoint holds the whole world, so play goes on from it. */
    const installFromCheckpoint = () => {
      restoreState = "running";
      installed = true;
      hold = null;
      armKeep();
      const play = latest;
      if (play && inFront() && !fenced()) startRun(play, true);
      invalidate();
    };

    /**
     * A `world` game found no usable save on a reload: the checkpoint holds only the head, so there
     * is nothing to play on. Nothing is installed and no head with an empty world is committed.
     * The row may only be late (the old tab's last write still landing), so the read is asked again
     * `WORLD_LOAD_TRIES` times, `WORLD_LOAD_RETRY_MS` apart, while the page keeps holding (the
     * guests keep waiting). When the row is really gone the owner sees the load sheet with
     * `WORLD_SAVE_LOST_MESSAGE` (Retry, Leave) and `saveLost` tells the shell why. The room closes
     * only when the owner taps Leave. The stored row, if any, is left as it is.
     */
    const worldSaveLost = (why: "missing" | "invalid", mine: NonNullable<typeof hold>) => {
      lostReads++;
      if (lostReads < WORLD_LOAD_TRIES && lostTimer === null) {
        lostTimer = clock.setTimer(() => {
          lostTimer = null;
          if (disposed || hold !== mine || restoreState !== "holding") return;
          loadOutcome = null;
          loadPromise = null;
          sharedLoad = null;
          const again = ensureLoad();
          if (again === null) return worldSaveGone(why);
          void again.then(() => {
            if (!disposed && hold === mine) tryInstall();
          });
        }, WORLD_LOAD_RETRY_MS);
        return;
      }
      worldSaveGone(why);
    };

    /** The reads are used up: the owner's sheet (the guests keep waiting; nothing is installed). */
    const worldSaveGone = (why: "missing" | "invalid") => {
      saveLost = why;
      loadFailed = true;
      loadMessage = WORLD_SAVE_LOST_MESSAGE;
      loadOutcome = { status: "error", kind: why, message: WORLD_SAVE_LOST_MESSAGE };
      invalidate();
    };

    /** Install, steps 1 to 6, in one synchronous call. Throws before it commits anything. */
    const install = (outcome: RestoreOutcome, mine: NonNullable<typeof hold>, play: Round) => {
      if (outcome.status !== "save") {
        // "error" is handled before install (Retry); never reaches here.
        if (outcome.status === "error") return;
        return worldDef ? worldSaveLost(outcome.status, mine) : installFromCheckpoint();
      }
      const loaded = loadSave(saveGame as SaveGame<State>, outcome.envelope);
      if (!loaded.ok) return worldDef ? worldSaveLost("invalid", mine) : installFromCheckpoint();
      const { envelope } = loaded;
      let game = loaded.state;
      let loadedWorld: Json | null = null;
      let refused: PlayerId[] = [];
      const rejoinContext = {
        mode: "recover" as const,
        gameVersion: envelope.gameVersion,
        ...(envelope.generatorVersion !== undefined && {
          generatorVersion: envelope.generatorVersion,
        }),
        ...(ownerInfo() !== null && { owner: (ownerInfo() as { creator: string }).creator }),
      };
      if (worldDef) {
        let saved = loaded.state as unknown as WorldSave<State>;
        if (worldDef.rejoin) {
          const joined = worldDef.rejoin(saved, play.game, rejoinContext);
          saved = joined.state;
          refused = joined.refused;
        }
        game = saved.head;
        loadedWorld = saved.world;
      } else {
        const rejoin = definition.saves?.rejoin;
        if (rejoin) {
          const joined = rejoin(loaded.state, play.game, rejoinContext);
          game = joined.state;
          refused = joined.refused;
        }
      }
      const R: Round = {
        f: 1,
        round: play.round,
        tick: envelope.run.tick,
        rng: envelope.run.rng,
        seats:
          refused.length > 0 ? play.seats.filter((id) => !refused.includes(id)) : [...play.seats],
        ...(lateJoin && { seatGen: (play.seatGen ?? 0) + (refused.length > 0 ? 1 : 0) }),
        // A saved world is loaded: the world epoch moves, so every area stream starts again.
        ...(worldDef && { worldEpoch: (play.worldEpoch ?? 0) + 1 }),
        game,
        batch: play.batch,
        acts: mergeActs(play, envelope.run),
        // No tools flag: the worker sets it from this page's own build (`own` on every load).
      };
      // A seat left out is a joiner again: gone from the player list this commit rides with.
      for (const id of refused) ctx.removePlayer(id);
      // The size limit is the frame as it goes on the wire, packed (0C, d243), the same measure as
      // every save: the net client drops a frame over it and says so in `onWire`. Raw JSON is no
      // measure: a world far over 48,000 bytes raw may pack well under it.
      const seqBox: { seq: number | null } = { seq: null };
      const seq = ctx.commit(R, undefined, inFront() ? "ready" : "away", {
        maxBytes: MAX_SAVE_BYTES,
        onWire: (bytes, sent) => {
          if (sent) return;
          console.error(
            `realtime: the restored round is ${bytes} bytes once packed, over the limit of ${MAX_SAVE_BYTES}; it was not installed`,
          );
          if (seqBox.seq !== null) installDropped(mine, seqBox.seq, play);
        },
      });
      seqBox.seq = seq;
      if (seq === null) return; // not connected: the status change that follows resets the term
      mine.refused = refused;
      actions.cancelAll();
      clearHeld();
      // The host store comes from the save (a page that reloaded has none): before the run starts.
      dropKept();
      for (const [key, value] of Object.entries(envelope.kept ?? {})) kept.set(key, clone(value));
      latest = R;
      if (worldDef) worldBoot = { round: R.round, seed: 0, save: loadedWorld };
      mine.seq = seq;
      restoreState = "installing";
      armKeep(); // no heartbeat while installing: the commit of `R` just re-armed the watchdog
      invalidate();
    };

    /**
     * The commit of `R` was over the limit once packed and was never sent: nothing was installed.
     * Back to holding on the checkpoint with the load error (Retry, Leave), as an Install that threw.
     */
    function installDropped(mine: NonNullable<typeof hold>, seq: number, play: Round) {
      if (disposed || hold !== mine || mine.seq !== seq || restoreState !== "installing") return;
      mine.seq = null;
      latest = play;
      restoreState = "holding";
      loadFailed = true;
      armKeep();
      invalidate();
    }

    /** The load settled (or Retry): installs when this is still the term it was started for. */
    function tryInstall() {
      const mine = hold;
      const outcome = loadOutcome;
      const play = latest;
      if (!mine || !outcome || !play || restoreState !== "holding") return;
      if (
        !ctx.isHost() ||
        ctx.term() !== mine.term ||
        ctx.epoch() !== mine.epoch ||
        ctx.phase() !== "playing" ||
        play.round !== mine.round
      ) {
        return;
      }
      if (outcome.status === "error") {
        // Stay holding (the heartbeat goes on, the guests stay in Loading); nothing is installed.
        loadFailed = true;
        loadMessage = outcome.message;
        invalidate();
        return;
      }
      try {
        install(outcome, mine, play);
      } catch (error) {
        console.error("realtime: the saved world could not be installed", error);
        loadFailed = true;
        invalidate();
      }
    }

    /** `committed` for the newest commit of `R`: only now may the run start. */
    const installConfirmed = (seq: number) => {
      const mine = hold;
      if (restoreState !== "installing" || !mine || mine.seq === null || seq < mine.seq) return;
      if (
        !ctx.isHost() ||
        ctx.term() !== mine.term ||
        ctx.epoch() !== mine.epoch ||
        ctx.phase() !== "playing"
      ) {
        return;
      }
      const R = latest as Round;
      restoreState = "running";
      installed = true;
      hold = null;
      confirmed = R;
      // The seats `R` left out learn it: they drop their copy and wait for the owner's let-in.
      for (const id of mine.refused) {
        const peer = ctx.room()?.peers.find((p) => p.id === id);
        if (peer?.connected)
          ctx.send(id, json({ k: "pj", e: ctx.epoch(), why: null, drop: 1 }), "reliable");
      }
      if (inFront() && !fenced()) startRun(R, true);
      invalidate();
    };

    // -- the finalization fence (2B, R3-M6) ------------------------------------------------

    /** The last fence ended by a cancel: the run goes on the way 2A's `retryLoad` restarts it. */
    const restartAfterFence = () => {
      if (disposed || !playingPhase() || restoreBlocking()) return;
      const r = run;
      if (r) {
        // The worker the Leave's capture paused is still there: it goes on from its round. A world
        // run is kept while the link is down, so it goes on then too (its host hold is separate).
        // Not while the page's own holds keep it paused: the page resumes it when they end.
        if (pageHolds()) return;
        if (worldDef || (ctx.isHost() && runValid(r))) resumeRun(r);
        else owed = true;
        return;
      }
      if (!ctx.isHost()) return;
      const from = confirmed ?? latest;
      if (!from || !inFront()) return; // a hidden page restarts when it is visible again
      latest = from;
      startRun(from, true);
      invalidate();
    };

    const fence = (): FinalizationFence => {
      const entry = { error: false };
      fences.add(entry);
      // Its own keepalive: 2A's heartbeat stops for good once `ready` went out in a term. The
      armKeep();
      const end = () => {
        if (!fences.delete(entry)) return false;
        armKeep();
        return true;
      };
      return {
        release() {
          end();
        },
        cancel() {
          if (end() && fences.size === 0) restartAfterFence();
        },
        setError(showing) {
          if (!fences.has(entry) || entry.error === showing) return;
          entry.error = showing;
          if (!ctx.isHost()) return;
          // `away` goes out now: the relay's countdown bounds the hold.
          if (showing) ctx.recommit();
          else if (inFront() && ownerInfo()?.deadline != null) ctx.ownerBack();
        },
      };
    };

    const live: LiveDriver<Round, RealtimeView<State>> = {
      owner(id) {
        // Same port as every action and departure, so the owner's place among them is the order
        // the session called us in.
        run?.port.post({ t: "owner", player: id });
      },

      ownerMark(phase) {
        if (ownerInfo() === null) return null;
        // In a round the run's own commits carry `ready` (once it holds a playable head); a
        // takeover commit that only republishes the checkpoint never does.
        // A fence whose caller shows a save error is `away` too: the relay's countdown bounds it.
        if (phase === "playing") return inFront() && !fenceError() ? null : "away";
        // Lobby and results: the takeover commit is already a playable head.
        return inFront() ? "ready" : awaySent ? "away" : null;
      },

      holding: () => heldBack(),

      ownerChanged() {
        // The owner came back (or went): nothing arrived from a host while it was away, so the
        // "waiting for the host" timer starts afresh.
        lastHostMsg = now();
        askStartLoad(ctx.phase());
        recompute();
        invalidate();
      },

      host(event) {
        resetHostTerm(true);
        const retained = run;
        if (worldDef && retained) {
          // W7: another round or phase, a newer checkpoint, another host named: the run ends.
          const head = event.play;
          const same =
            event.phase === "playing" &&
            (event.isHost
              ? head !== null && head.round === retained.round && head.tick <= (latest?.tick ?? -1)
              : event.hostId === null);
          if (!same) {
            stopRun();
          } else {
            // W6: nobody hosts yet, the run waits held. W2: this page is host again: it rebinds.
            if (event.phase !== null) phaseSeen ??= event.phase;
            startPump();
            if (event.isHost && head) {
              if (ownerInfo() !== null) {
                if (inFront()) {
                  if (ownerInfo()?.deadline !== null) ctx.ownerBack();
                  awaySent = false;
                } else awaySent = true;
              }
              if (lateJoin) syncPlayers(head.seats);
              needFull = mySeat() !== null;
              hostChanged = true;
              lastHostMsg = now();
              rebindRun(retained, head);
            }
            evalApprove();
            recompute();
            invalidate();
            return;
          }
        }
        // 2B: a host without a retained run loads its world (W7 ends here too).
        if (event.isHost) askStartLoad(ctx.phase());
        if (event.isHost && ownerInfo() !== null) {
          // Visible and the relay counts down: tell it, before the takeover commit. Hidden: the
          // takeover commit is `away` and the page tells the relay when it is visible again.
          if (inFront()) {
            if (ownerInfo()?.deadline !== null) ctx.ownerBack();
            awaySent = false;
          } else awaySent = true;
        }
        // The store is kept only while this page stays host of the round: another device named
        // host has its own, and a guest's cache belongs to the host it asked.
        if (!event.isHost || event.phase === "lobby" || event.phase === null) dropKept();
        if (event.phase !== null) phaseSeen ??= event.phase;
        // A page whose first news is "playing" (host named again after a reload) never gets
        // `phase`: start the input loop here. `startPump` runs at most once.
        if (event.phase === "playing") startPump();
        const inRound = event.phase === "playing" || event.phase === "ended";
        if (event.phase === "lobby" || event.phase === null) {
          replica.clear();
          latest = null;
        }
        if (event.isHost && event.play && inRound) {
          latest = event.play;
          // A seat the checkpoint holds is a player (a let-in whose ack was lost, a join that raced).
          if (lateJoin) syncPlayers(event.play.seats);
          if (event.phase === "playing") {
            needFull = mySeat() !== null;
            hostChanged = true;
            lastHostMsg = now();
            // Same-room recovery: no run until the owner's save is installed (2B). A fence holds
            // the run back too. A hidden tab that gets the role does nothing; the relay's watchdog
            // moves on.
            if (!enterHolding(event.play) && inFront() && !fenced()) startRun(event.play, true);
          } else {
            // Results: nothing to simulate; serve the final copy and offer back to lobby. The
            // round's connected seats get the authoritative final game now: a guest may still
            // hold the live board of another round and would not ask.
            guestFull(clone(event.play), true);
            const seats = new Set(event.play.seats);
            const to = (ctx.room()?.peers ?? [])
              .filter((p) => p.connected && p.id !== me() && seats.has(p.id))
              .map((p) => p.id);
            if (to.length > 0) {
              const bytes = new TextEncoder().encode(JSON.stringify(event.play)).length;
              if (sendFull(to, event.play, true, bytes)) {
                for (const id of to) ready.add(id);
              }
            }
          }
        } else if (inRound) {
          latest = null;
          if (event.phase === "playing" && mySeat() !== null) {
            needFull = true;
            hostChanged = true;
            lastHostMsg = now();
            replica.clearPrediction();
          } else if (event.phase === "ended" && needFull && hostId() !== null) {
            sendRequestFull();
          }
        }
        evalApprove();
        recompute();
        invalidate();
      },

      status(status) {
        // Before the run is stopped: the host's worker is asked for its round (2B, teardown). A
        // `world` run is kept: it is held, and its disk save does not end it.
        if (status !== "connected") {
          if (worldDef && run) linkCapture();
          else teardownCapture();
        }
        resetHostTerm(true);
        earlyFull = null;
        dropSeatsWait();
        if (status === "connected") {
          resumeOwed();
          askStartLoad(ctx.phase());
          generation = Math.floor(ctx.serverNow());
          if (playingPhase() && mySeat() !== null) {
            needFull = true;
            lastHostMsg = now();
          }
        } else {
          replica.clearPrediction();
        }
        recompute();
        invalidate();
      },

      peer({ ev, peer }) {
        if (!ctx.isHost()) return;
        const id = peer.id;
        const r = run;
        if (lateJoin) {
          if (ev === "leave" || ev === "kick") refusedWhy.delete(id);
          invalidate(); // the owner's list of who waits changed
        }
        if (ev === "drop") {
          ready.delete(id);
          fronts.delete(id);
          fullFor.delete(id);
          fullAt.delete(id);
          r?.port.post({ t: "connected", player: id, connected: false });
        } else if (ev === "leave" || ev === "kick") {
          ready.delete(id);
          fronts.delete(id);
          fullFor.delete(id);
          area?.drop(id);
          r?.port.post({ t: "gone", player: id });
        } else if (r) {
          // Join or rejoin: a new input sequence starts, and the device needs the whole game. Its
          // area stream starts again too: the seat is back with a cache of its own.
          ready.delete(id);
          tracks.delete(id);
          if (r.seats.has(id)) area?.reset(id);
          r.port.post({ t: "connected", player: id, connected: false });
          if (peer.connected) r.port.post({ t: "connected", player: id, connected: true });
          requestFull(id, true);
        } else if (ctx.phase() === "ended") {
          requestFull(id, true);
        }
      },

      message(from, d) {
        if (disposed || !isRec(d) || typeof d.k !== "string") return;
        switch (d.k) {
          case "c":
            onControls(from, d);
            return;
          case "a":
            onAction(from, d);
            return;
          case "rf":
            requestFull(from);
            return;
          case "kq":
            onKeptRequest(from, d);
            return;
          case "ka":
            onKeptAnswer(from, d);
            return;
          case "aa":
            onAreaAck(from, d);
            return;
          case "ar":
            onAreaPiece(from, d);
            return;
          case "pj":
            // The owner's `admit` refused the let-in: shown on the pending screen.
            if (lateJoin && typeof d.why === "string" && fromHost(from, d.e) && mySeat() === null) {
              pendingWhy = d.why;
              invalidate();
            } else if (lateJoin && d.drop === 1 && fromHost(from, d.e) && mySeat() !== null) {
              // The owner's restore left this seat out (2B): the copy of the round goes, the device
              // waits for a let-in like any joiner.
              replica.clear();
              clearHeld();
              needFull = false;
              hostChanged = false;
              roundResult = null;
              pendingWhy = null;
              recompute();
              invalidate();
            }
            return;
          case "s":
            if (fromHost(from, d.e)) guestSnapshot(d as unknown as SnapshotMessage<Snapshot>);
            return;
          case "b":
            if (fromHost(from, d.e)) guestBatch(d as unknown as BatchMessage<Event>);
            return;
          case "f":
            if (isRec(d.s) && isInt(d.s.round)) {
              const m = d as unknown as FullGameMessage<State>;
              if (fromHost(from, d.e)) guestFull(m.s, m.x === 1);
              else if (
                ctx.phase() === null &&
                from === hostId() &&
                d.e === ctx.epoch() &&
                ctx.status() === "connected"
              ) {
                // No view yet (a reload): keep it for the phase that is about to arrive.
                earlyFull = { from, m };
              }
            }
            return;
          default:
        }
      },

      commitRefused(seq) {
        // An `error` that names a commit: its `out` reached nobody. Errors without a seq never get here.
        area?.commitRefused(seq);
        // W3 refused (proven by its seq, never timed): rebind again under a new run id.
        const r = run;
        if (r && r.mode === "confirming" && r.capture?.seq === seq && r.head && runValid(r)) {
          if (++r.refusals > MAX_REBIND_REFUSALS) {
            // The relay keeps refusing: the run fails (its capture drains in `stopRun`), and Retry
            // loads the newest device save.
            console.error("realtime: the relay refused the held world's capture again and again");
            loadFailed = true;
            stopRun();
            invalidate();
            return;
          }
          rebindRun(r, r.head as Round);
        }
      },

      committed(seq) {
        // A `committed` for a later seq proves an older unconfirmed commit with pieces was refused.
        area?.committed(seq);
        // The keepalive is timed from each send, not from a confirmation: the relay re-arms on every
        // commit it receives, so a slow link must not stretch the gap. Only a commit made after
        // our last beat (2A's loading heartbeat) is confirmed here, and then it stands in for the
        // next beat; the confirmations of older commits (the worker's) say nothing about the gap.
        if (beatSeq !== null && seq > beatSeq && beating()) {
          armKeep(true);
        }
        evalApprove();
        if (stats && commitSentAt.size > 0) {
          const at = wall();
          for (const [q, sent] of commitSentAt) {
            if (q > seq) continue;
            keep(stats.saveLatencies, at - sent);
            commitSentAt.delete(q);
          }
        }
        for (const [q, state] of sentSaves) {
          if (q > seq) continue;
          if (!confirmed || state.round !== confirmed.round || state.tick >= confirmed.tick) {
            confirmed = state;
          }
          sentSaves.delete(q);
        }
        installConfirmed(seq);
        seatsConfirmed();
        const r = run;
        // W4: any `committed` at or above the capture's seq confirms it (an `error` that named it
        // moved the run to rebinding first). A duplicate finds the run running and does nothing.
        if (r && r.mode === "confirming" && r.capture && seq >= r.capture.seq && runValid(r)) {
          resumeWorld(r);
        }
        if (!r || !runValid(r) || r.mode !== "running") return;
        let tick = -1;
        for (const [q, t] of commitTicks) {
          if (q <= seq) {
            tick = Math.max(tick, t);
            commitTicks.delete(q);
          }
        }
        if (tick >= 0) r.port.post({ t: "confirmed", tick });
      },

      phase({ phase, play }: { phase: Phase; play: Round | null }) {
        resetHostTerm();
        dropSeatsWait();
        pendingWhy = null;
        // A new round or back in the lobby drops the store; the results screen keeps it.
        if (phase === "playing" || phase === "lobby") dropKept();
        // A session whose first news is "playing" rejoined a running round (a reload): the stored
        // action stays until the first full game says whether it still counts.
        const rejoin = phaseSeen === null;
        phaseSeen = phase;
        // A round on this page (own Start, a reload mid-run, results): a row read for a Start
        // before it is the stale one; the next Start gets its world from the lobby.
        if (phase !== "lobby") dropStartSave();
        needFull = false;
        hostChanged = false;
        lastHostMsg = now();
        frozenAt = null;
        // Called on every phase and every round change: a result cached for another round (a
        // rollback to an older round's results) must not outlive it. The committed result at
        // "ended" (`sharedResult`) is preferred in the view anyway.
        roundResult = null;
        if (phase === "playing") {
          if (!rejoin) actions.cancelAll();
          replica.clear();
          roundResult = null;
          followed = null;
          followOrder = [];
          needFull = mySeat() !== null;
          startPump();
          if (play && ctx.isHost()) {
            latest = play;
            // Seats a Continue left out wait for the owner's let-in, as joiners do.
            for (const id of startRefused) if (!play.seats.includes(id)) ctx.removePlayer(id);
            startRefused = [];
            if (startKept !== null) {
              // Continue: the saved host store is in place before the run's first tick.
              for (const [key, value] of Object.entries(startKept)) kept.set(key, value);
              startKept = null;
            }
            // Only a Start made on this page is fresh: a reload (`rejoin`) or a round with ticks
            // behind it comes from a save. The tools flag is no part of that: every run start
            // takes it from this page's own build.
            if (inFront()) {
              // A round this page started (Start, or Continue into a new room) is its own world:
              // a later re-election never loads a stored one over it (teardown capture, step 6).
              if (!rejoin) installed = true;
              const fresh = !rejoin && play.tick === 0 && play.batch === 0;
              startRun(play, false);
              // A new world has a row from its first moment: a reload before the first day end,
              // background or drain save finds this one, never "no row" (2C, "Missing save").
              if (fresh && worldDef) linkCapture("background");
            }
          }
        } else {
          stopPump();
          actions.cancelAll();
          if (phase === "ended") {
            if (play && ctx.isHost()) latest = play;
            // Our own copy is only good for the round that ended; keep its result then.
            if (play && replica.game?.round === play.round) updateResult();
            // The copy must be of the round whose result is shown: a restore to another round's
            // results leaves a guest with the live board of the round it was playing.
            const resultRound = play?.round ?? ctx.round();
            needFull =
              (replica.game === null ||
                (resultRound !== null && replica.game.round !== resultRound)) &&
              mySeat() !== null;
            // The pump is stopped at results, so nothing else would ask: a reloaded guest may
            // have dropped the host's full game because it arrived before this phase did.
            if (needFull && !ctx.isHost() && hostId() !== null) sendRequestFull();
          } else {
            replica.clear();
            roundResult = null;
            latest = null;
            followed = null;
            followOrder = [];
            if (phase === "lobby") askStartLoad("lobby");
          }
        }
        overlay = null;
        // A full game that arrived before this phase did (a reload: the host's answer can beat the
        // view): install it now instead of waiting for a request the limiter may suppress.
        const early = earlyFull;
        earlyFull = null;
        if (early && phase !== "lobby" && fromHost(early.from, early.m.e)) {
          guestFull(early.m.s, early.m.x === 1);
        }
        evalApprove();
        recompute();
        invalidate();
      },

      save: () => latest,

      snapshot() {
        const phase = ctx.phase();
        if (phase === null || phase === "lobby") return null;
        // At results the view also depends on the session's shared result, which arrives apart.
        const shared = phase === "ended" ? ctx.shared() : null;
        if (shared !== sharedSeen) {
          sharedSeen = shared;
          viewDirty = true;
        }
        if (lateJoin) {
          // The pending list and this device's pending state are part of the view.
          const key = JSON.stringify([pendingJoiners(), pendingWhy, mySeat() === null]);
          if (key !== pendingKey) {
            pendingKey = key;
            viewDirty = true;
          }
        }
        if (viewDirty || viewCache === null) {
          viewCache = buildView();
          viewDirty = false;
        }
        return viewCache;
      },

      dispose() {
        if (disposed) return;
        disposed = true;
        teardownCapture();
        stopRun();
        armKeep(); // disposed: clears the keepalive
        stopLostRead();
        dropSeatsWait();
        dropKept();
        stopPump();
        offVisibility();
        actions.close();
      },
    };

    /** The final result from the session's view, for every room member; only at the results screen. */
    function sharedResult(): RealtimeResult | null {
      if (ctx.phase() !== "ended") return null;
      const v = ctx.shared();
      if (
        !isRec(v) ||
        !Array.isArray(v.placements) ||
        !v.placements.every((p) => typeof p === "string")
      )
        return null;
      if (v.winner !== null && typeof v.winner !== "string") return null;
      const result: RealtimeResult = {
        winner: v.winner as PlayerId | null,
        placements: v.placements as PlayerId[],
      };
      const stats = validStats(v.stats, result.placements);
      if (stats) result.stats = stats;
      return result;
    }

    function buildView(): RealtimeView<State> {
      const seat = mySeat();
      const game = replica.game;
      const id = me();
      let spectate: SpectateInfo | null = null;
      if (seat !== null && game && id !== null && definition.spectate) {
        const candidates = definition.spectate(game.game, id);
        if (candidates) {
          followed = pickFollowing(followed, followOrder, candidates);
          followOrder = candidates;
          spectate = { following: followed, candidates };
        } else {
          followed = null;
          followOrder = [];
        }
      }
      return {
        round: game?.round ?? 0,
        seat,
        game: seat === null ? null : game,
        // At results the committed result (the same for everyone) wins over a locally cached one.
        result: sharedResult() ?? roundResult,
        overlay: seat === null ? null : overlay,
        inputEnabled: inputEnabled(),
        spectate,
        ...(loadFailed && { loadFailed: true as const }),
        ...(loadFailed && loadMessage !== null && { loadMessage }),
        ...(areaStopped && ctx.isHost() && { areaStopped: true as const }),
        ...(saveLost && { saveLost }),
        ...(((ownerGap && needFull && seat !== null && !ownerBlocked()) ||
          // The owner's own page while its world loads (Same-room recovery): nothing older is
          // shown, its own slip says the world is loading.
          (restoreBlocking() && ctx.isHost() && !loadFailed)) &&
          playingPhase() && { ownerLoading: true as const }),
        ...(lateJoin && pendingFields()),
      };
    }

    /** `pending` for a device waiting to be let in, `joiners` for the owner's page (`lateJoin`). */
    function pendingFields(): Pick<RealtimeView<State>, "pending" | "joiners"> {
      if (ctx.phase() !== "playing") return {};
      if (ctx.isHost()) return { joiners: pendingJoiners() };
      return mySeat() === null ? { pending: { why: pendingWhy } } : {};
    }

    // -- the board's handle ----------------------------------------------------------------

    const attach = (): Handle => {
      const sink: FrameSink = { events: [], near: [], restored: false };
      let attached = true;
      /** The snapshot pair of the frame this board was last given: what its player saw. */
      let shownLast: Shown<Snapshot> | null = null;
      /**
       * Timing of a shot at the moment the board reports it: the muzzle the board drew plus the pair
       * of its last frame. The input pump runs later and a snapshot may have arrived meanwhile.
       */
      const shotTiming = (muzzle: Muzzle): ShotTiming =>
        shownLast
          ? {
              x: muzzle.x,
              y: muzzle.y,
              aim: muzzle.aim,
              from: shownLast.from.tick,
              to: shownLast.to.tick,
              frac: shownLast.frac,
            }
          : replica.timing(muzzle, now());
      replica.sinks.add(sink);
      return {
        setControls(controls, shot) {
          if (!attached) return;
          supplied = true;
          held = { controls, ...(shot && { shot, timing: shotTiming(shot) }) };
          // `shot` is only given with a firing sample: keep the newest until a sample consumed it.
          if (shot && held.timing) latched = { controls, shot, timing: held.timing };
        },
        act(action, shot): Promise<ActionAnswer> {
          if (!attached || disposed || mySeat() === null || !playingPhase()) {
            return Promise.resolve({ outcome: "cancelled" });
          }
          return actions.enqueue(action, shot ? shotTiming(shot) : null);
        },
        frame() {
          const at = frozenAt ?? now();
          if (mySeat() === null) {
            // Waits for the next lobby: no positions, no round copy, no effects.
            sink.events = [];
            sink.near = [];
            sink.restored = false;
            return {
              now: now(),
              latest: null,
              shown: null,
              predicted: null,
              events: [],
              near: [],
              restored: false,
              game: null,
            };
          }
          const f = replica.frame(sink, at, mySeat(), inputEnabled());
          shownLast = f.shown;
          if (stats) {
            if (f.restored && inputEnabled()) keep(stats.restoredFrames, wall());
            if (f.predicted) {
              stats.pose = {
                x: f.predicted.x,
                y: f.predicted.y,
                tick: f.latest?.tick ?? -1,
                at: wall(),
              };
            }
          }
          return { ...f, now: now() };
        },
        capture: (given) => capture(given),
        resumeCapture: resume,
        fence,
        follow(target) {
          const cands = followOrder;
          if (cands.length === 0) return;
          if (target === "next") {
            const at = followed === null ? -1 : cands.indexOf(followed);
            followed = cands[(at + 1) % cands.length] ?? null;
          } else if (cands.includes(target)) followed = target;
          invalidate();
        },
        detach() {
          if (!attached) return;
          attached = false;
          replica.sinks.delete(sink);
          if (replica.sinks.size === 0) {
            clearHeld();
            if (!disposed && mySeat() !== null && replica.game && !needFull) sendControls();
          }
        },
      };
    };

    /** A host tool call: the action `{ type: "@tools", id, args }`, in the same queue as the board's. */
    const tool = (id: string, args?: unknown): Promise<ActionAnswer> => {
      if (disposed || mySeat() === null || !playingPhase()) {
        return Promise.resolve({ outcome: "cancelled" });
      }
      return actions.enqueue({ type: "@tools", id, args } as unknown as Action, null);
    };

    return {
      live,
      attach,
      kept: reader,
      tool,
      approve: () => approve,
      retry: retryLoad,
      joiners: pendingJoiners,
      letIn,
      refuse,
      capture,
      resume,
      fence,
    };
  }

  const core = createSessionCore<never, Round, RealtimeView<State>, Config>({
    game: definition,
    driver,
    transport: options.transport,
    storage,
    ...(options.clock && { clock: options.clock }),
    ...(options.seed !== undefined && { seed: options.seed }),
    ...(options.reconnect && { reconnect: options.reconnect }),
    ...(options.testBuild && { testBuild: true }),
  });

  return {
    ...core,
    tool(id, args) {
      if (!toolCall) throw new Error("real-time session is not ready");
      return toolCall(id, args);
    },
    attach() {
      if (!attachHandle) throw new Error("real-time session is not ready");
      return attachHandle();
    },
    get kept() {
      if (!keptReader) throw new Error("real-time session is not ready");
      return keptReader;
    },
    area: areaReader,
    retryLoad: () => retryRun?.(),
    pickSave(envelope) {
      const { phase, isOwner } = core.getSnapshot();
      if (!saveGame || phase !== "lobby" || !isOwner) return false;
      startSave = envelope ?? null;
      startKept = null;
      // Whatever is still being read was asked for the world before this one.
      startAsk = "done";
      sharedLoad = null;
      return true;
    },
    approveJoiners: () => approveReader?.() ?? false,
    joiners: () => joinersReader?.() ?? [],
    letIn: (id) => letInCall?.(id) ?? false,
    refuse: (id) => refuseCall?.(id) ?? false,
    capture: (given) => captureCall?.(given) ?? Promise.resolve(null),
    resumeCapture: () => resumeCall?.(),
    fence() {
      if (!fenceCall) throw new Error("real-time session is not ready");
      return fenceCall();
    },
    stats: () => stats,
    saveLost: () => saveLost,
    teardownPending: () => teardownOut > 0,
  };
}
