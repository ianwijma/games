/**
 * The rules side of a real-time game (plan R5, used by S1–S8).
 *
 * Rules are pure and deterministic. They run at a fixed step of 1/30 s inside a worker on the
 * host's device. No `Math.random()`, `Date.now()`, timers or I/O anywhere in a definition: use
 * `ctx.random` and `ctx.tick`. State, Controls, Action, Config, Snapshot and Event are plain JSON.
 */
import type {
  GameSaves,
  PlayerId,
  Random,
  RejoinContext,
  SaveContext,
  SaveMeta,
} from "@games/game";
import type { Json } from "@games/protocol";

// -- timing ------------------------------------------------------------------

/** Simulation steps per second. */
export const TICK_RATE = 30;
/** Length of one step, ms. */
export const TICK_MS = 1000 / TICK_RATE;
/** One shared snapshot (and at most one event batch) every this many ticks: 15 a second. */
export const SNAPSHOT_EVERY = 2;
/** The host commits the whole round every this many ticks (233 ms, about 4.3 a second). */
export const SAVE_EVERY = 7;
/** The host never sends or plays game time more than this past the last save the relay confirmed. */
export const MAX_AHEAD_MS = 500;
/** `MAX_AHEAD_MS` in ticks. */
export const MAX_AHEAD_TICKS = 15;
/** Held movement and fire end this long after the newest control sample, by sample age. */
export const CONTROL_HOLD_MS = 250;
/** After a stall the loop runs at most this many ticks at once; a longer gap is not simulated. */
export const MAX_CATCHUP_TICKS = 5;
/** One-off actions a player may send per second, retries included. */
export const MAX_ACTIONS_PER_SECOND = 10;
/** Host tool calls (`@tools` actions) one player may make per second; more are refused "Slow down". */
export const TOOL_CALLS_PER_SECOND = 4;
/** Guests send controls this often per second. */
export const CONTROLS_PER_SECOND = 30;
/** The host treats a guest's "my tab is in front" flag as stale after this long. */
export const IN_FRONT_STALE_MS = 1000;
/** A foreground device waiting for a host or a full game sends "I am here" this often. */
export const HERE_EVERY_MS = 1000;
/** The host answers one guest's host-store requests (`kq`) at most this often per second. */
export const KEPT_ANSWERS_PER_SECOND = 4;
/** A guest asks again when its one open host-store request has no answer after this long. */
export const KEPT_RETRY_MS = 2000;
/** A guest's "missing" answer and key list are asked again after this long (a key may be kept later). */
export const KEPT_FRESH_MS = 5000;
/** How much position history the host keeps for lag compensation. */
export const HISTORY_MS = 500;
/** Other players are drawn this far behind the newest received snapshot. */
export const INTERPOLATION_DELAY_MS = 100;
/** Seats in a real-time room. */
export const MAX_SEATS = 20;
/** The worker has this long to answer a capture (2B); later the answer is dropped and the worker ends. */
export const CAPTURE_TIMEOUT_MS = 1000;
/**
 * A retained `world` run (2C, "World lifetime") that is rebinding and has no `captured` after this
 * long fails through the teardown drain. Counted from when every pending disk capture has answered.
 */
export const REBIND_TIMEOUT_MS = 2000;
/** A refused capture rebinds again at most this often per host term; then the run fails. */
export const MAX_REBIND_REFUSALS = 5;
/** While the owner's page holds the run back (restore) or a finalization fence, it re-commits this often. */
export const HOLD_HEARTBEAT_MS = 2000;

// -- sizes -------------------------------------------------------------------

/**
 * UTF-8 bytes of a whole `commit` message (the save) as it goes on the wire, after packing (a big
 * state travels deflated and base64 coded). Our own budget, not the relay's: it caps the host's
 * upload (a save goes out every `SAVE_EVERY` ticks, so 48 KB is about 1.6 Mbit/s). Keep it well
 * under 64 KB: the relay stops sending snapshots to a guest with that much queued.
 */
export const MAX_SAVE_BYTES = 48_000;
/** UTF-8 bytes of a whole full-game `send` message as it goes on the wire, after packing. */
export const MAX_FULL_GAME_BYTES = 48_000;

// -- area transport (games with a `world`, 2C) ---------------------------------

/**
 * One area piece measured as the whole relay message its guest receives (`{t: "msg", from, ch,
 * d}`) in UTF-8, wrapper and escapes included. A larger piece is a game bug: reported, dropped,
 * and the seat's stream is reset.
 */
export const AREA_PIECE_BYTES = 8_192;
/** Area bytes in flight (sent, not yet acknowledged) to one seat. Half of it is one piece at most. */
export const AREA_WINDOW_BYTES = 16_384;
/** A guest sends at most this many area acknowledgements a second. */
export const AREA_ACKS_PER_SECOND = 8;
/** The whole encoded commit, `out` included. The commit without `out` stays under `MAX_SAVE_BYTES`. */
export const AREA_COMMIT_BYTES = 64_000;
/** The owner page's upload bucket, bytes a second (2 Mbit/s is 250,000). All owner traffic is charged to it. */
export const OWNER_UPLOAD_BYTES_PER_S = 230_000;
/** The bucket's burst, bytes. */
export const OWNER_UPLOAD_BURST_BYTES = 65_536;
/** Area only gets what is in the bucket above this floor. */
export const AREA_FLOOR = 16_384;
/** The most area bytes one commit carries, whatever the bucket holds. */
export const AREA_COMMIT_ALLOWANCE_BYTES = 40_000;
/** The most area bytes one seat gets in one commit. */
export const AREA_SEAT_COMMIT_BYTES = 8_192;
/** While the owner's socket has more than this queued, no area piece is placed. */
export const AREA_QUEUED_STOP_BYTES = 65_536;
/** An area piece's acknowledgement goes out after this long at the latest, ms. */
export const AREA_ACK_AFTER_MS = 250;
/** Unacknowledged credit that triggers an acknowledgement, bytes. */
export const AREA_ACK_CREDIT_BYTES = 8_192;
/** What the shell shows when a world's save is missing or damaged on a reload (`RealtimeView.saveLost`). */
export const WORLD_SAVE_LOST_MESSAGE = "This world's save is missing or damaged on this device.";
/** A reload that finds no usable save reads it this many times before the owner sees the sheet. */
export const WORLD_LOAD_TRIES = 5;
/** The wait between those reads, ms (about 4 s of waiting in all). */
export const WORLD_LOAD_RETRY_MS = 1_000;
/**
 * A `world` worker may take this long to make its world (`create`). It hears nothing until that is
 * done, so the page keeps the relay's watchdog fed meanwhile. A big map on a phone takes many seconds.
 */
export const WORLD_MAKE_TIMEOUT_MS = 120_000;
/** Target size of one snapshot for 20 players, bytes. Not enforced; checked in P2. */
export const SNAPSHOT_TARGET_BYTES = 1_500;
/**
 * One seat's `near` value (`WorldDef.near`), encoded, in UTF-8 bytes. A larger one is a game bug:
 * reported once per run, and that seat's snapshot goes out without it.
 */
export const NEAR_BYTES = 4_096;

// -- the saved round ---------------------------------------------------------

/** The last handled action of one seat and its verdict. Saved, so a retry learns the answer. */
export interface ActionRecord {
  /** Action number within the round. */
  n: number;
  ok: boolean;
  /** Refusal message (from GameError) when `ok` is false. */
  error?: string;
}

/**
 * Everything about a running round: what the host saves every `SAVE_EVERY` ticks and what the
 * full-game message carries. The runtime owns these fields; the game owns `game`.
 */
export interface RoundState<S> {
  /** Format of this envelope. */
  f: 1;
  /** Round id: the seq of the commit that started it (see DriverSetup.round). */
  round: number;
  /** Ticks simulated so far. Tick 0 is the state `setup` returned. */
  tick: number;
  /** State of the seeded generator behind `ctx.random`. */
  rng: number;
  /** The round's players in seat order, fixed at Start. A seat index is a position here. */
  seats: PlayerId[];
  /**
   * `lateJoin` rounds only: the seat generation, +1 on every admission or removal of a seat. Absent
   * (not 0) in a round without `lateJoin`, so such a head is byte for byte what it always was.
   */
  seatGen?: number;
  /**
   * Games with a `world` only (absent otherwise): the world epoch, owned by the core and kept in
   * the round, never in the game's head. It starts at 1 with the round and goes up when a saved
   * world is loaded. Every area stream names it (`we`); a change resets every stream.
   */
  worldEpoch?: number;
  /** The game's own state. With a `world` it is the head: small, never the world's data. */
  game: S;
  /** Number of the last event batch whose events this state already contains (0 = none). */
  batch: number;
  /** Per player: last handled action and its verdict. */
  acts: Record<PlayerId, ActionRecord>;
  /**
   * Set by a host whose worker has tool code (a test build): this round may take `@tools`
   * actions. Every run start takes it from the loading page's own build (on or off), never from a
   * save or a checkpoint; a stored flag is overwritten.
   */
  tools?: true;
}

// -- shot timing (R10, S4) ---------------------------------------------------

/** Muzzle position and aim as drawn on the shooter's screen. The board passes this when firing. */
export interface Muzzle {
  /** World units. */
  x: number;
  y: number;
  /** Radians, in the game's own convention. */
  aim: number;
}

/**
 * What the shooter was shown when firing or swinging. Sent with every firing control sample and
 * every melee action, also on a resend. The host rewinds targets to `from`..`to` at `frac`.
 */
export interface ShotTiming extends Muzzle {
  /** Older of the two snapshot ticks being shown. */
  from: number;
  /** Newer of the two snapshot ticks being shown. */
  to: number;
  /** How far between them, 0..1. */
  frac: number;
}

/** One seat's input for one tick. */
export interface TickInput<Controls> {
  player: PlayerId;
  seat: number;
  /**
   * Held controls: the newest valid sample if younger than `CONTROL_HOLD_MS` (by sample time),
   * else `neutralControls`. Neutral while disconnected and after a host change or restore until a
   * fresh sample arrives.
   */
  controls: Controls;
  /**
   * True when `controls` is a real, current sample (also one that happens to equal the neutral
   * value); false when it stands in for none: expired, disconnected, or not yet received. Optional
   * so hand-built inputs in tests keep working: absent means "treat the controls as given".
   */
  fresh?: boolean;
  /** Timing of each firing sample handled since the previous tick, oldest first. Usually 0 or 1. */
  shots: ShotTiming[];
  /** The relay says the seat is connected. A dropped seat's token stands still and can be hit. */
  connected: boolean;
}

// -- contexts ----------------------------------------------------------------

/** Everything of `RealtimeContext` but the world. */
interface RealtimeContextBase<Event> {
  /** The tick being simulated (state.tick + 1 inside `tick`; the current tick elsewhere). */
  readonly tick: number;
  /** Seeded; its state is saved as `RoundState.rng`. */
  readonly random: Random;
  /** Seat order of the round. */
  readonly seats: readonly PlayerId[];
  /**
   * Records an event for this tick. Events are things not in snapshots (loot taken, inventory,
   * knock-out, lid stage, winner). They go to every device in the next numbered reliable batch and
   * guests apply them with `applyEvent`.
   */
  emit(event: Event): void;
  /**
   * The room owner as the host's driver last learned it, or null (none known yet). Kept in memory
   * by the simulation, not saved in `RoundState`. Rules may guard owner-only commands with it.
   */
  readonly owner: PlayerId | null;
  /**
   * Host store: keeps `value` under `key` on the host's page, outside the saved round. Later
   * calls with the same key replace it. Guests read it through `RealtimeBoardProps.kept`.
   */
  keep(key: string, value: Json): void;
}

/**
 * `world`: the host-only world object of a game with a `world`, the same one in every call, never
 * copied, never sent. Required (typed `World`) in a game that names its `World`; an optional
 * `unknown` otherwise, so a game without a world, and hand-made contexts in tests, are unchanged.
 */
type WorldPart<World> = unknown extends World
  ? { readonly world?: unknown }
  : { readonly world: World };

export type RealtimeContext<Event, World = unknown> = RealtimeContextBase<Event> & WorldPart<World>;

export type ActionContext<Event, World = unknown> = RealtimeContext<Event, World> & {
  /** Shot timing sent with the action (melee swing), else null. */
  readonly timing: ShotTiming | null;
};

export interface RealtimeSetup<Config> {
  /** Seat order, fixed for the round. */
  players: { id: PlayerId; name: string; device?: string }[];
  config: Config;
  /** Seeded from the session's generator. */
  random: Random;
  /** Round id. */
  round: number;
}

/** How a round ended. */
export interface RealtimeResult {
  winner: PlayerId | null;
  /** Every seat, best first; `placements[0]` is the winner. */
  placements: PlayerId[];
  /**
   * Optional per-player numeric stats for the results screen (at most 8 keys per player, finite
   * numbers). Keys are ids in `placements`; a malformed value is dropped by the session.
   */
  stats?: Record<PlayerId, Record<string, number>>;
}

/** A position, world units. */
export interface Point {
  x: number;
  y: number;
}

// -- the world (2C) ----------------------------------------------------------

/**
 * What a `world` game saves and loads: the head and the world's own save data (plain JSON, the
 * shape `WorldDef.create` takes as `save`). `fromSave` returns one. In a capture the `world` field
 * holds the data `toSave` made in the worker, already serialised.
 */
export interface WorldSave<Head> {
  head: Head;
  world: Json;
}

/**
 * The page's side of the area: what a device keeps of the world it was sent. One per round (a new
 * round makes a new one). `predict` reads it as its fifth argument.
 */
export interface WorldCache<Cache> {
  /** Makes an empty cache. */
  create(): Cache;
  /**
   * Takes the next piece (`d` of one area piece) in order. The game assembles pieces and installs
   * whole, valid items. Returns true when this piece finished or dropped an item, so there is news
   * to report (the core then acknowledges at once, within its rate).
   */
  apply(cache: Cache, d: Json): boolean;
  /** Drops partly received items. Installed items stay (last seen, d87). */
  reset(cache: Cache): void;
  /** What was installed, dropped or is needed since the last call; read when an acknowledgement goes out. */
  news(cache: Cache): Json;
  /**
   * True when `news` has something the owner must hear that `apply` did not report (the cache wants
   * an item told again). Optional. The owner's own page acknowledges at once when it is true, after
   * the pieces of an answer, without waiting for an item to finish; a guest's acknowledgement goes
   * out on its own schedule and carries it anyway.
   */
  pending?(cache: Cache): boolean;
}

/**
 * Opt-in `world` of a definition (needs `owner: "fixed"`): the round's `game` state becomes the
 * head, small and committed every save tick, and the host-only world object lives in the worker.
 * The world is never copied, never sent whole and never counted against `MAX_SAVE_BYTES`; guests
 * get pieces of it (the area) next to their snapshots. Seats are player ids.
 */
export interface WorldDef<Head, World, Controls, Config, Cache> {
  /**
   * Builds the world in the worker: from `save` (a loaded world) or, with `save` null, new from `seed`.
   * Throw a GameError when it cannot be made: the owner reads its text above Retry and Leave.
   */
  create(input: { config: Config; seed: number; save: Json | null }): World;
  /**
   * Runs in the worker at a save tick for each seat the page asked for. `controls` is that seat's
   * last accepted controls sample (null if none yet), kept apart from the held input. Returns the
   * pieces of whole items in send order (nearest first), one item's pieces back to back. It may
   * pass `budget` (bytes the core can take for the seat now) only by its last item.
   */
  area(world: World, head: Head, seat: PlayerId, controls: Controls | null, budget: number): Json[];
  /**
   * Opt-in: what this one seat gets with the snapshot, next to the shared part, for a world nobody
   * needs whole. Runs in the worker each time a snapshot is made (also the last one of a round),
   * once for every seat that is connected and not gone. `controls` as for `area`. Null: nothing for
   * this seat now. Volatile like the snapshot: a lost one is not sent again, so a value must not
   * build on the one before it. At most `NEAR_BYTES`. The board reads it from `RealtimeFrame.near`.
   */
  near?(world: World, head: Head, seat: PlayerId, controls: Controls | null): Json | null;
  /**
   * Runs in the worker when a loaded run starts in a build without tool code (`own`, no tools):
   * puts what the test tools changed (cheat flags, time rate, bots) back to normal, in `head` and
   * `world` as they were loaded. A build with tool code keeps them as saved.
   */
  withoutTools?(head: Head, world: World): void;
  /** The seat reported news from its cache (`WorldCache.news`). */
  areaAck(world: World, seat: PlayerId, news: Json): void;
  /** The seat's stream restarted: forget what the seat holds. */
  areaReset(world: World, seat: PlayerId): void;
  /** Taken in the worker at a tick boundary, so head and world are from one tick. */
  toSave(head: Head, world: World): Json;
  /** Runs on the page (2B's checks, a save is untrusted): validates strictly and throws on a bad shape. */
  fromSave(data: Json, ctx: SaveContext): WorldSave<Head>;
  /** The list columns of a save; recomputed on every load. */
  meta(head: Head): SaveMeta;
  migrate?(data: Json, fromVersion: number, kept?: Record<string, Json>): Json;
  /** Maps the room's current seats onto the saved world (`GameSaves.rejoin`); `current` is the room's head. */
  rejoin?(
    saved: WorldSave<Head>,
    current: Head,
    ctx: RejoinContext,
  ): { state: WorldSave<Head>; refused: PlayerId[] };
  checkKept?(kept: Record<string, Json>, meta: SaveMeta): boolean;
  fits?(head: Head, world: Json): boolean;
  supportsGenerator?(version: number): boolean;
  /** The guest side. */
  cache: WorldCache<Cache>;
}

// -- the definition ----------------------------------------------------------

/**
 * A real-time game. Mutate `state` and `scratch` in place: the worker owns them and does not copy.
 * `tick` must not throw. `action` must check everything before its first change: a GameError
 * thrown after a change leaves that change in place.
 *
 * Generic parameters: State (the game's part of the round), Controls (held input, sampled 30/s),
 * Action (one-off commands), Config (lobby settings), Snapshot (the shared 15/s message), Event
 * (reliable changes), Scratch (host-only, never saved), World (the host-only world object of a
 * `world` game) and Cache (a guest's area cache).
 */
export interface RealtimeGameDefinition<
  State,
  Controls,
  Action extends { type: string },
  Config = Record<string, never>,
  Snapshot = unknown,
  Event = unknown,
  Scratch = unknown,
  World = unknown,
  Cache = unknown,
> {
  /** Lowercase letters, digits and dashes. */
  id: string;
  /** Bump when State, Controls, Action, Snapshot or Event change shape. */
  version: number;
  minPlayers: number;
  /** At most `MAX_SEATS`. */
  maxPlayers: number;
  defaultConfig: Config;
  validateConfig?(config: unknown): Config;
  /**
   * Opt-in (2A, d116): the owner's device is always the host and the owner role never passes on.
   * If the owner drops or its page is hidden, everyone freezes and waits with a countdown to the
   * relay's deadline (`ownerWaitMs`); then the relay closes the room. No hidden-tab handoff. See
   * `@games/game`'s `GameDefinition.owner`.
   */
  owner?: "fixed";
  /**
   * With `owner: "fixed"`: how long the room waits for a gone owner, ms (default 120,000, clamped
   * to 10,000 to 3,600,000). `game` is the round's state, null outside a round (lobby, results
   * of a restored room). Pure. While a round runs the worker evaluates it after every tick and
   * tells the page when the result changes; with no run the page evaluates it after each commit.
   */
  ownerWaitMs?(config: Config, game: State | null): number;
  /**
   * With `lateJoin` (the seat lifecycle): whether the owner's let-in control has a "Refuse"
   * button. Default false. Evaluated like `ownerWaitMs`; the page exposes the current value as
   * `RealtimeSession.approveJoiners()`.
   */
  approveJoiners?(config: Config, game: State | null): boolean;
  /**
   * Opt-in (2A, d44, d125; needs `owner: "fixed"`): players may join a round that is running, up
   * to `maxPlayers`. The relay keeps the room open until the round has ended. A joiner is pending
   * (a roster entry only, no game data) until the owner taps "Let in"; the worker then adds the
   * seat at a tick boundary: departures first, then admissions (`admit`, then the seat is
   * appended, `seatGen` + 1 and `playerJoined` runs). `seats` stays the current seat list; a seat's
   * index is its place in it, so a game must not keep seat indices across ticks.
   */
  lateJoin?: true;
  /**
   * With `lateJoin`, optional: may this let-in pass? Returns null to admit, or a reason (shown to
   * the owner and on the joiner's pending screen) to refuse. The joiner stays pending and nothing
   * in the round changes. Called for each let-in at a tick boundary, never for a seat that was
   * already admitted. Pure, like the rules.
   */
  admit?(state: State, player: { id: PlayerId; name: string }): string | null;
  /**
   * With `lateJoin`: the seat was added (`ctx.seats` already holds it, last). Give the player their
   * place in `state` and `scratch`. Runs once per admission, before the tick's actions and rules.
   */
  playerJoined?(
    state: State,
    scratch: Scratch,
    player: { id: PlayerId; name: string },
    ctx: RealtimeContext<Event, World>,
  ): void;

  /** Controls of a player with nothing pressed. Used when a sample is stale, on drop and restore. */
  neutralControls: Controls;
  /** Checks untrusted controls from a guest; null drops the sample. Default: accept as-is. */
  parseControls?(raw: unknown): Controls | null;
  /** Checks an untrusted action; throw GameError to refuse it. Default: needs a string `type`. */
  parseAction?(raw: unknown): Action;

  /** Builds the round at Start. */
  setup(ctx: RealtimeSetup<Config>): State;
  /**
   * Builds the host-only scratch (lag-compensation history) from a state: at Start, and on a new
   * host from the restored state, which fills its history with the restored positions.
   */
  createScratch(state: State, ctx: { tick: number; seats: readonly PlayerId[] }): Scratch;
  /** One fixed step. `inputs` has one entry per seat, in seat order. */
  tick(
    state: State,
    scratch: Scratch,
    inputs: readonly TickInput<Controls>[],
    ctx: RealtimeContext<Event, World>,
  ): void;
  /** A one-off action (pick up, swap, use, drop, reload, hop off, melee). Throw GameError to refuse. */
  action(
    state: State,
    scratch: Scratch,
    actor: PlayerId,
    action: Action,
    ctx: ActionContext<Event, World>,
  ): void;
  /**
   * The player left or was kicked: knock them out. Called at most once per player per round, also
   * by a new host for seats missing from the relay (all missing seats first, then `result`).
   * With `lateJoin` it runs at the next tick boundary and the seat leaves `seats` right after
   * (the game's own record of the player stays as this hook leaves it); `playersGone` is not used.
   */
  playerGone(
    state: State,
    scratch: Scratch,
    player: PlayerId,
    ctx: RealtimeContext<Event, World>,
  ): void;
  /**
   * Optional. When present, a new host calls it once with all seats missing from the relay instead
   * of `playerGone` once per seat, so a game can knock them out together and only then pick the
   * winner (the order of the relay's seat list must decide nothing). Each id is a seat of the round
   * that is not knocked out yet, listed once.
   */
  playersGone?(
    state: State,
    scratch: Scratch,
    players: readonly PlayerId[],
    ctx: RealtimeContext<Event, World>,
  ): void;
  /** Null while the round runs; checked after every tick, action and playerGone. */
  result(state: State): RealtimeResult | null;
  /** The shared volatile snapshot: positions, aim, shots fired since the previous one. */
  snapshot(state: State, scratch: Scratch): Snapshot;

  /**
   * Guests (and the host's own page) keep a copy of the round from the last full-game message and
   * apply each event to it, so inventories, loot and the lid stay current between full games.
   * Positions in that copy go stale; snapshots carry those.
   */
  applyEvent(state: State, event: Event): void;
  /**
   * Own-movement prediction (R10). From the viewer's pose in `snapshot`, replay `controls` (the
   * samples the host has not handled yet, one tick each, oldest first) against `world` (the
   * page's copy of the round, for walls). Null when the viewer has no token to move. `cache` is the
   * page's area cache of this round (games with a `world`: terrain and buildings arrive there, not
   * in `world`); `undefined` without one.
   */
  predict?(
    snapshot: Snapshot,
    seat: number,
    controls: readonly Controls[],
    world: State,
    cache?: Cache,
  ): Point | null;
  /**
   * Who `viewer` may follow as a spectator, in switching order; null while the viewer still plays.
   * Absent: nobody spectates.
   */
  spectate?(state: State, viewer: PlayerId): PlayerId[] | null;
  /**
   * Opt-in (2B, d114): the owner's device can save a world of this game and continue it later, also
   * in another room. `State` here is the game's own part of the round (`RoundState.game`); the
   * runtime owns the rest of a save (`SaveRun`: `rng`, `tick`, `round`, `acts`). Absent: nothing
   * about saves is active (no capture, no teardown capture, no restore).
   */
  saves?: GameSaves<State>;
  /**
   * Opt-in (2C, needs `owner: "fixed"`, excludes `saves`): the round's `game` state is the head and
   * the world lives in the worker; see `WorldDef`. `defineRealtimeGame` derives the saves hooks
   * (`saves`, over `WorldSave`) from it, so 2B's store and shell work unchanged.
   */
  world?: WorldDef<State, World, Controls, Config, Cache>;
}

/** The 2B saves hooks of a `world` game, derived from its `WorldDef` (over `WorldSave`). */
function deriveWorldSaves<Head, World, Controls, Config, Cache>(
  world: WorldDef<Head, World, Controls, Config, Cache>,
): GameSaves<WorldSave<Head>> {
  const { migrate, checkKept, fits } = world;
  const supports = world.supportsGenerator;
  return {
    // A capture's `world` is the data the worker's `toSave` already made.
    toSave: (state) => state.world,
    fromSave: (data, ctx) => world.fromSave(data, ctx),
    meta: (state) => world.meta(state.head),
    ...(migrate && {
      migrate: (data: Json, from: number, kept?: Record<string, Json>) =>
        migrate.call(world, data, from, kept),
    }),
    ...(checkKept && {
      checkKept: (kept: Record<string, Json>, meta: SaveMeta) => checkKept.call(world, kept, meta),
    }),
    ...(fits && { fits: (state: WorldSave<Head>) => fits.call(world, state.head, state.world) }),
    ...(supports && { supportsGenerator: (version: number) => supports.call(world, version) }),
  };
}

/** Identity helper for full type inference (a `world` game gets its derived `saves` added). */
export function defineRealtimeGame<
  State,
  Controls,
  Action extends { type: string },
  Config = Record<string, never>,
  Snapshot = unknown,
  Event = unknown,
  Scratch = unknown,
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
): RealtimeGameDefinition<State, Controls, Action, Config, Snapshot, Event, Scratch, World, Cache> {
  if (definition.lateJoin && definition.owner !== "fixed") {
    throw new Error(
      `${definition.id}: lateJoin needs owner: "fixed" (the owner's tap lets a joiner in, so the owner must always host)`,
    );
  }
  if (definition.world) {
    if (definition.owner !== "fixed") {
      throw new Error(
        `${definition.id}: world needs owner: "fixed" (only the owner's page holds the world)`,
      );
    }
    if (definition.saves) {
      throw new Error(
        `${definition.id}: world and saves exclude each other (the world's toSave, fromSave and meta replace them)`,
      );
    }
    return {
      ...definition,
      saves: deriveWorldSaves(definition.world) as unknown as GameSaves<State>,
    };
  }
  return definition;
}

// -- host tools ----------------------------------------------------------------

/** What `HostTools.apply` returns. */
export interface HostToolResult {
  /** The line announced in chat ("Bo gave themselves 50 iron ore"), or null for none. */
  note: string | null;
  /** The call changed the shape of the state: send a full game to every seat and the host's page. */
  resync?: true;
}

/**
 * Host tool code (test tools), loaded in the worker next to the rules. Pure and deterministic like
 * the rules. A call comes from any player of a round whose `RoundState.tools` is set, as the
 * action `{ type: "@tools", id, args }`, and never reaches the game's `parseAction`.
 */
export interface HostTools<State, Event, Scratch = unknown> {
  /** Applies one call; throw GameError to refuse (check everything before the first change). */
  apply(
    state: State,
    scratch: Scratch,
    actor: PlayerId,
    id: string,
    args: unknown,
    ctx: ActionContext<Event>,
  ): HostToolResult;
  /** Optional: runs before the game's tick, every tick (bots). A throw turns it off for the run. */
  tick?(state: State, scratch: Scratch, ctx: RealtimeContext<Event>): void;
}

/** Identity helper for full type inference. */
export function defineHostTools<State, Event, Scratch = unknown>(
  tools: HostTools<State, Event, Scratch>,
): HostTools<State, Event, Scratch> {
  return tools;
}

// biome-ignore lint/suspicious/noExplicitAny: generic over every real-time game
export type AnyHostTools = HostTools<any, any, any>;

// biome-ignore lint/suspicious/noExplicitAny: generic over every real-time game
export type AnyRealtimeGame = RealtimeGameDefinition<any, any, any, any, any, any, any, any, any>;
