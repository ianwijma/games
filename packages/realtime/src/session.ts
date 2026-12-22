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
  createRandom,
  createSessionCore,
  type DriverContext,
  type LiveDriver,
  type Phase,
  type PlayDriver,
  type PlayerId,
} from "@games/game";
import { memoryStorage } from "@games/net";
import type { Json, PeerInfo } from "@games/protocol";
import { type Clock, systemClock } from "@games/relay-core";
import { ActionQueue, type ActionStore, type SavedActions } from "./actions";
import type {
  ActionAnswer,
  ConnectionOverlay,
  KeptEntry,
  KeptReader,
  PendingJoiner,
  RealtimeHandle,
  RealtimeSession,
  RealtimeSessionOptions,
  RealtimeStats,
  RealtimeView,
  SpectateInfo,
  Visibility,
} from "./client";
import { type FrameSink, pickFollowing, Replica, type Shown } from "./replica";
import {
  CONTROLS_PER_SECOND,
  HERE_EVERY_MS,
  IN_FRONT_STALE_MS,
  KEPT_ANSWERS_PER_SECOND,
  KEPT_FRESH_MS,
  KEPT_RETRY_MS,
  MAX_ACTIONS_PER_SECOND,
  MAX_FULL_GAME_BYTES,
  MAX_SAVE_BYTES,
  type Muzzle,
  type RealtimeGameDefinition,
  type RealtimeResult,
  type RoundState,
  type ShotTiming,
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
  return result ? json({ winner: result.winner, placements: result.placements }) : null;
}

/** One simulation run on this device (a host term). */
interface Run {
  port: SimulationPort;
  id: number;
  term: number;
  epoch: number;
  round: number;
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
}

export function createRealtimeSession<
  State,
  Controls,
  Action extends { type: string },
  Config,
  Snapshot,
  Event,
  Scratch,
>(
  definition: RealtimeGameDefinition<State, Controls, Action, Config, Snapshot, Event, Scratch>,
  options: RealtimeSessionOptions,
): RealtimeSession<State, Controls, Action, Config, Snapshot, Event> {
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
  /** Late joining (the seat lifecycle): `seatGen`, `sg`, the `seats` event and the hooks exist only with it. */
  const lateJoin = definition.lateJoin === true;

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
    setup({ players, config, random, round }) {
      const gameRandom = createRandom(random.int(0x7fffffff));
      const game = definition.setup({
        players: players.map((p) => ({ id: p.id, name: p.name })),
        config,
        random: gameRandom,
        round,
      });
      return {
        f: 1,
        round,
        tick: 0,
        rng: gameRandom.state,
        seats: players.map((p) => p.id),
        ...(lateJoin && { seatGen: 0 }),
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
  } {
    const replica = new Replica<State, Controls, Snapshot, Event>(definition);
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
    /**
     * This page took over hidden, or hid itself in a round and sent `away`: when it is visible
     * again it tells the relay (`ownerBack`) and, with no run to restart, commits `ready`.
     */
    let awaySent = false;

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
      if (!current) return;
      current.off();
      current.port.terminate();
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
        .map((p) => ({ id: p.id, name: p.name, why: refusedWhy.get(p.id) ?? null }));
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

    /** `fresh`: `state` is the round a real Start just made (never one loaded from a save). */
    const startRun = (state: Round, restore: boolean, fresh = false) => {
      stopRun();
      loadFailed = false;
      const room = ctx.room();
      const peers = room?.peers ?? [];
      const present = new Set(peers.map((p) => p.id));
      const r: Run = {
        port: createSim(),
        id: ++runCounter,
        term: ctx.term(),
        epoch: ctx.epoch(),
        round: state.round,
        seats: new Set(state.seats),
        admitted: new Set(),
        first: true,
        restore,
        off: () => {},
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
        ...(fresh && { fresh: true as const }),
        ...(ctx.config() !== null && { config: ctx.config() }),
      });
      if (run !== r) return;
      for (const peer of peers) {
        if (!peer.connected && peer.id !== me() && r.seats.has(peer.id)) {
          r.port.post({ t: "connected", player: peer.id, connected: false });
        }
      }
    };

    function onSim(r: Run, message: SimToPage) {
      if (disposed || run !== r || message.sim !== r.id) return;
      if (!runValid(r)) {
        stopRun();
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
          } else {
            fullInflight = false;
            const peers = ctx.room()?.peers ?? [];
            for (const id of fullFor) {
              if (id === me()) {
                // The host's own page repairing its copy (a failed `applyEvent`).
                guestFull(clone(state), true);
                continue;
              }
              if (!peers.some((p) => p.id === id && p.connected)) continue;
              if (sendFull(id, state, true, message.bytes)) ready.add(id);
            }
            fullFor.clear();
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
          const to = playAudience(r);
          if (to !== null) ctx.send(to, json(m), "volatile");
          if (stats) keep(stats.snapshots, [message.tick, wall()]);
          guestSnapshot(m);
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
          // A fixed owner marks its run's commits: `ready` while visible (the session sends it
          // once per term, from the first commit after the first full game), `away` hidden.
          // The size limit is on the frame as it goes on the wire (after packing), checked by the
          // net client: a frame over it is dropped, `onWire` says so.
          const seqBox: { seq: number | null } = { seq: null };
          const seq = ctx.commit(
            state,
            undefined,
            ownerInfo() === null ? undefined : inFront() ? "ready" : "away",
            {
              ...(message.bytes !== undefined && { maxBytes: MAX_SAVE_BYTES }),
              onWire: (bytes, sent) => {
                const q = seqBox.seq;
                if (!sent) {
                  // No commit, so no confirmation, and the simulation pauses 500 ms ahead.
                  reportTooBig("save", bytes, MAX_SAVE_BYTES);
                  if (q !== null) {
                    sentSaves.delete(q);
                    commitTicks.delete(q);
                    commitSentAt.delete(q);
                  }
                  return;
                }
                saveTooBig = false;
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
        case "over": {
          latest = message.state as Round;
          ctx.end(latest);
          return;
        }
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
        case "error": {
          console.error(`realtime simulation failed: ${message.message}`);
          const loading = r.first;
          stopRun();
          // A fixed owner whose world did not load sees Retry and Leave; the heartbeat goes on, so
          // the guests stay in Loading and nothing closes the room.
          if (loading && ownerInfo() !== null) {
            loadFailed = true;
            invalidate();
          }
          return;
        }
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
        if (!fullInflight) {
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
        stopRun();
        awaySent = true;
        // At once and raw: a hidden iOS page may freeze before a deflate finishes.
        ctx.recommit({ now: true });
        return;
      }
      const info = ownerInfo();
      const waiting = awaySent || (info !== null && info.deadline !== null);
      awaySent = false;
      if (waiting) ctx.ownerBack();
      if (phase === "playing") {
        // A failed load restarts only with the owner's Retry tap, never by the page coming back.
        if (!run && !loadFailed && (confirmed ?? latest)) {
          const from = (confirmed ?? latest) as Round;
          latest = from;
          startRun(from, true);
        }
      } else if (waiting) {
        ctx.recommit();
      }
    };

    const retryLoad = () => {
      if (!ctx.isHost() || run || !playingPhase()) return;
      const from = confirmed ?? latest;
      if (!from) return;
      latest = from;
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
      } else if (!run && (confirmed ?? latest)) {
        // Restart from what the relay confirmed: the last save sent may never have arrived.
        const from = (confirmed ?? latest) as Round;
        latest = from;
        startRun(from, true);
      }
    });

    // -- the live driver -----------------------------------------------------------------

    const resetHostTerm = () => {
      stopRun();
      sentSaves.clear();
      confirmed = null;
      ready.clear();
      tracks.clear();
      fronts.clear();
      actionTimes.clear();
      fullAt.clear();
      clearHeld();
      loadFailed = false;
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
        if (phase === "playing") return inFront() ? null : "away";
        // Lobby and results: the takeover commit is already a playable head.
        return inFront() ? "ready" : awaySent ? "away" : null;
      },

      ownerChanged() {
        // The owner came back (or went): nothing arrived from a host while it was away, so the
        // "waiting for the host" timer starts afresh.
        lastHostMsg = now();
        recompute();
        invalidate();
      },

      host(event) {
        resetHostTerm();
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
            // A hidden tab that gets the role does nothing; the relay's watchdog moves on.
            if (inFront()) startRun(event.play, true);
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
        resetHostTerm();
        earlyFull = null;
        dropSeatsWait();
        if (status === "connected") {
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
          r?.port.post({ t: "gone", player: id });
        } else if (r) {
          // Join or rejoin: a new input sequence starts, and the device needs the whole game.
          ready.delete(id);
          tracks.delete(id);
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
          case "pj":
            // The owner's `admit` refused the let-in: shown on the pending screen.
            if (lateJoin && typeof d.why === "string" && fromHost(from, d.e) && mySeat() === null) {
              pendingWhy = d.why;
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

      committed(seq) {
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
        seatsConfirmed();
        const r = run;
        if (!r || !runValid(r)) return;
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
            // Only a Start made on this page is fresh: a reload (`rejoin`) or a round with ticks
            // behind it comes from a save and keeps the flag it was saved with.
            if (inFront()) startRun(play, false, !rejoin && play.tick === 0 && play.batch === 0);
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
        stopRun();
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
      return { winner: v.winner as PlayerId | null, placements: v.placements as PlayerId[] };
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
      const sink: FrameSink = { events: [], restored: false };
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
            sink.restored = false;
            return {
              now: now(),
              latest: null,
              shown: null,
              predicted: null,
              events: [],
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
    retryLoad: () => retryRun?.(),
    approveJoiners: () => approveReader?.() ?? false,
    joiners: () => joinersReader?.() ?? [],
    letIn: (id) => letInCall?.(id) ?? false,
    refuse: (id) => refuseCall?.(id) ?? false,
    stats: () => stats,
  };
}
