/**
 * The save envelope (2B, d114): the shape of one saved world, how a definition opts in (`saves`),
 * how an untrusted envelope is checked (`validateEnvelope`) and how it becomes a state again
 * (`loadSave`: migrate chain, version fences, the game's own checks).
 *
 * Pure: no browser APIs, no storage, no compression and no clock. The shell (`@games/react`) owns
 * IndexedDB, gzip and the export file; the real-time runtime (`@games/realtime`) owns `run`.
 * Everything here works on plain JSON, in the browser, in a worker and under test alike.
 */
import type { Json } from "@games/protocol";
import type { PlayerId } from "./types";

/** The envelope's own version. A change to the envelope bumps this, never the game's version. */
export const SAVE_FORMAT = 1;

/** Why a capture was taken (see the 2B spec, "When the owner's device saves"). */
export const SAVE_KINDS = ["dayEnd", "leave", "background", "release", "linkLost"] as const;
export type SaveKind = (typeof SAVE_KINDS)[number];

/** Caps the shell and the validator share (2B spec, "Security"). */
export const SAVE_LIMITS = {
  /** An import file is read up to this many bytes. */
  fileBytes: 4 * 1024 * 1024,
  /** A gzip file is unpacked up to this many bytes (a stream that goes past it stops). */
  unpackedBytes: 16 * 1024 * 1024,
  /** World name length after trim. */
  nameMax: 64,
  /** `kept` keys and the JSON size of the whole record. */
  keptKeys: 1000,
  keptBytes: 16 * 1024 * 1024,
  /** The JSON size of `setup`, in characters. */
  setupChars: 64 * 1024,
  /** Entries of `meta.players` and of `run.acts`. */
  players: 64,
  acts: 256,
  /** Deepest nesting of the whole envelope. */
  depth: 100,
} as const;

/** What the host remembers about the newest action of one player (the runtime's own record). */
export interface SaveActionRecord {
  /** The action number, 1 or more. */
  n: number;
  ok: boolean;
  error?: string;
}

/** The runtime-owned part of a capture: the random state and the action marks. */
export interface SaveRun {
  /** A uint32: `ctx.random` continues the same sequence. */
  rng: number;
  tick: number;
  round: number;
  /** Newest action record per player id (same-room recovery settles actions with it). */
  acts: Record<string, SaveActionRecord>;
}

export interface SavePlayer {
  id: PlayerId;
  name: string;
  /** The device id of the seat's player (`PeerInfo.meta.device`), when it had one. */
  device?: string;
}

/** The list columns of a save: what the Continue list shows without unpacking `data`. */
export interface SaveMeta {
  /** 0 for a game without days: the list then leaves it out. */
  day: number;
  money: number;
  players: SavePlayer[];
  /** Which mode it is in, for a game with more than one: a few words, as the list shows them. */
  mode?: string;
}

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  gameId: string;
  /** Random UUID made at world creation. */
  worldId: string;
  /** World name, editable by the owner. */
  name: string;
  /** The definition's `version` at save time. */
  gameVersion: number;
  /** For games with a seeded generator. */
  generatorVersion?: number;
  createdAt: number;
  /** ms */
  savedAt: number;
  kind: SaveKind;
  /** d31: the world is over and can only be deleted. */
  ended: boolean;
  /** Per world, +1 for every capture of one writer. */
  revision: number;
  run: SaveRun;
  /** Recomputed from the state on every load (`GameSaves.meta`), never trusted from a file. */
  meta: SaveMeta;
  /** The game's own save (`GameSaves.toSave`). */
  data: Json;
  /** The owner page's host store at the capture; absent for games that never keep. */
  kept?: Record<string, Json>;
  /**
   * What the world was made with: the settings of the room when it began, such as the seed, the map and
   * the rules (decision 299 of Crime or Die). The lobby shows them. Absent in saves of before that.
   */
  setup?: Json;
  /** Nobody played in it yet: `data` is null, and its first round starts from `setup`. */
  unplayed?: true;
}

/** What a hook learns about the save it works on. */
export interface SaveContext {
  /** The `gameVersion` of the envelope (before migration). */
  gameVersion: number;
  generatorVersion?: number;
}

/** What `rejoin` learns: the save context plus why it runs. */
export interface RejoinContext extends SaveContext {
  /**
   * "recover": same-room recovery (Install step 2): `current` is the room's checkpoint, with seats
   * and characters as the room has them now. "continue": a world opened from the entry screen or an
   * import into a new room: `current` is the fresh setup state of that room.
   */
  mode: "recover" | "continue";
  /** The room's owner (the seat that created it), when the session knows it. */
  owner?: PlayerId;
}

/**
 * A definition's opt-in to saves. `State` is the game's own state (for a real-time game the state
 * of step 1). Every hook is pure and deterministic.
 */
export interface GameSaves<State> {
  /** Everything the game keeps outside the runtime's `run`: clocks and every ongoing job. */
  toSave(state: State): Json;
  /**
   * Builds the state from `data` (already migrated, on a private copy). Must validate strictly and
   * throw on any bad shape: a save is untrusted input (an import can be edited).
   */
  fromSave(data: Json, ctx: SaveContext): State;
  /** The list columns of `state`; recomputed on every load. */
  meta(state: State): SaveMeta;
  /**
   * Brings `data` of `fromVersion` to the next version, `fromVersion + 1`; `loadSave` calls it for
   * every version from the save's up to the build's (a chain). Absent, or a step that changes
   * nothing: return `data`. Throwing makes the save "incompatible with this game version" (d22).
   * `kept` is a private copy of the envelope's kept reports (the owner page's host store); a game
   * that moves them into its data does it in the step that reads them.
   */
  migrate?(data: Json, fromVersion: number, kept?: Record<string, Json>): Json;
  /**
   * Maps the room's current seats (`current`) onto the saved world; `ctx.mode` says whether this is
   * same-room recovery (`current` from the checkpoint) or a Continue into a new room (`current` is
   * the fresh setup state). `refused` lists seats it could not seat; the runtime leaves them out of
   * the round.
   */
  rejoin?(saved: State, current: State, ctx: RejoinContext): { state: State; refused: PlayerId[] };
  /**
   * Checks `kept` (the owner page's host store) against the state's recomputed `meta`. Absent: a
   * save with a non-empty `kept` is refused.
   */
  checkKept?(kept: Record<string, Json>, meta: SaveMeta): boolean;
  /** The game's own size limit on the loaded state. False: refused as incompatible. */
  fits?(state: State): boolean;
  /** False for a `generatorVersion` this build cannot generate. Absent: every version is accepted. */
  supportsGenerator?(version: number): boolean;
}

/** The part of a game definition the save functions need. */
export interface SaveGame<State> {
  id: string;
  version: number;
  saves: GameSaves<State>;
}

export type SaveFailureCode = "invalid" | "incompatible" | "newer" | "wrongGame" | "ended";

export interface SaveFailure {
  ok: false;
  code: SaveFailureCode;
  /** Text for the player. */
  message: string;
}

/** The texts a player sees. `newer` is d23, `incompatible` d22. */
export const SAVE_MESSAGES: Record<SaveFailureCode, string> = {
  invalid: "This is not a valid save file",
  incompatible: "This save is incompatible with this game version",
  newer: "This world was saved by a newer version",
  wrongGame: "This save belongs to another game",
  ended: "This world has ended and can only be deleted",
};

const fail = (code: SaveFailureCode): SaveFailure => ({
  ok: false,
  code,
  message: SAVE_MESSAGES[code],
});

// -- checks -------------------------------------------------------------------------------

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isPlain = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * True when `value` is a JSON tree and nothing in it can poison an object: plain objects and
 * arrays only, finite numbers, no `__proto__`, `constructor` or `prototype` key anywhere, nested
 * at most `SAVE_LIMITS.depth` deep. Iterative, so a deep file cannot overflow the stack.
 */
export function isCleanJson(value: unknown): value is Json {
  const stack: [unknown, number][] = [[value, 0]];
  while (stack.length > 0) {
    const [v, depth] = stack.pop() as [unknown, number];
    if (v === null || typeof v === "string" || typeof v === "boolean") continue;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) return false;
      continue;
    }
    if (typeof v !== "object" || depth >= SAVE_LIMITS.depth) return false;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        if (!(i in v)) return false; // a hole
        stack.push([v[i], depth + 1]);
      }
    } else {
      if (!isPlain(v)) return false;
      for (const key of Object.keys(v)) {
        if (FORBIDDEN_KEYS.has(key)) return false;
        stack.push([v[key], depth + 1]);
      }
    }
  }
  return true;
}

const isInt = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isStr = (v: unknown, min: number, max: number): v is string =>
  typeof v === "string" && v.length >= min && v.length <= max;
const isTime = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 8.64e15;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

function readRun(raw: unknown): SaveRun | null {
  if (!isPlain(raw)) return null;
  const { rng, tick, round, acts } = raw;
  if (!isInt(rng, 0, 0xffff_ffff) || !isInt(tick, 0) || !isInt(round, 0) || !isPlain(acts)) {
    return null;
  }
  const keys = Object.keys(acts);
  if (keys.length > SAVE_LIMITS.acts) return null;
  const out: Record<string, SaveActionRecord> = {};
  for (const key of keys) {
    const a = acts[key];
    if (!isPlain(a) || !isInt(a.n, 1) || typeof a.ok !== "boolean") return null;
    if (a.error !== undefined && !isStr(a.error, 0, 500)) return null;
    out[key] = { n: a.n, ok: a.ok, ...(a.error !== undefined && { error: a.error as string }) };
  }
  return { rng, tick, round, acts: out };
}

/** Checks the list columns; returns a copy with only the known fields, or null. */
export function readMeta(raw: unknown): SaveMeta | null {
  if (!isPlain(raw)) return null;
  const { day, money, players, mode } = raw;
  if (!isInt(day, 0) || typeof money !== "number" || !Number.isFinite(money)) return null;
  if (mode !== undefined && !isStr(mode, 1, 24)) return null;
  if (!Array.isArray(players) || players.length > SAVE_LIMITS.players) return null;
  const list: SavePlayer[] = [];
  for (const p of players) {
    if (!isPlain(p) || !isStr(p.id, 1, 64) || !isStr(p.name, 0, 256)) return null;
    if (p.device !== undefined && !isStr(p.device, 1, 64)) return null;
    list.push({ id: p.id, name: p.name, ...(p.device !== undefined && { device: p.device }) });
  }
  return { day, money, players: list, ...(mode !== undefined && { mode }) };
}

/**
 * Checks an untrusted envelope (a file, a stored row, a capture) for shape, types and ranges and
 * returns a copy that holds only the known fields, with `name` trimmed. Does not run any game
 * code: `loadSave` does that. `meta` is only shape-checked here; `loadSave` recomputes it.
 */
export function validateEnvelope(
  input: unknown,
  options: { gameId: string },
): { ok: true; envelope: SaveEnvelope } | SaveFailure {
  if (!isPlain(input) || !isCleanJson(input)) return fail("invalid");
  const e = input;
  if (typeof e.format !== "number" || !Number.isInteger(e.format) || e.format < 1) {
    return fail("invalid");
  }
  if (e.format > SAVE_FORMAT) return fail("newer");
  if (typeof e.gameId !== "string") return fail("invalid");
  if (e.gameId !== options.gameId) return fail("wrongGame");
  const name = typeof e.name === "string" ? e.name.trim() : "";
  const kind = SAVE_KINDS.find((k) => k === e.kind);
  const run = readRun(e.run);
  const meta = readMeta(e.meta);
  if (
    !(typeof e.worldId === "string" && ID.test(e.worldId)) ||
    name.length < 1 ||
    name.length > SAVE_LIMITS.nameMax ||
    !isInt(e.gameVersion, 1, 2 ** 31) ||
    (e.generatorVersion !== undefined && !isInt(e.generatorVersion, 0, 2 ** 31)) ||
    !isTime(e.createdAt) ||
    !isTime(e.savedAt) ||
    kind === undefined ||
    typeof e.ended !== "boolean" ||
    !isInt(e.revision, 1) ||
    run === null ||
    meta === null ||
    e.data === undefined
  ) {
    return fail("invalid");
  }
  let kept: Record<string, Json> | undefined;
  if (e.kept !== undefined) {
    if (!isPlain(e.kept)) return fail("invalid");
    const keys = Object.keys(e.kept);
    if (keys.length > SAVE_LIMITS.keptKeys) return fail("invalid");
    if (keys.some((k) => k.length > 64)) return fail("invalid");
    if (JSON.stringify(e.kept).length > SAVE_LIMITS.keptBytes) return fail("invalid");
    kept = e.kept as Record<string, Json>;
  }
  const { setup, unplayed } = e as { setup?: Json; unplayed?: unknown };
  if (setup !== undefined && JSON.stringify(setup).length > SAVE_LIMITS.setupChars) {
    return fail("invalid");
  }
  // A world nobody played in has no state, and it cannot be over.
  if (unplayed !== undefined && (unplayed !== true || e.data !== null || e.ended)) {
    return fail("invalid");
  }
  return {
    ok: true,
    envelope: {
      format: SAVE_FORMAT,
      gameId: e.gameId,
      worldId: e.worldId as string,
      name,
      gameVersion: e.gameVersion as number,
      ...(e.generatorVersion !== undefined && { generatorVersion: e.generatorVersion as number }),
      createdAt: e.createdAt,
      savedAt: e.savedAt,
      kind,
      ended: e.ended,
      revision: e.revision as number,
      run,
      meta,
      data: e.data as Json,
      ...(kept !== undefined && { kept }),
      ...(setup !== undefined && { setup }),
      ...(unplayed === true && { unplayed }),
    },
  };
}

// -- load -----------------------------------------------------------------------------------

export interface LoadedSave<State> {
  ok: true;
  /** The validated envelope as stored (`gameVersion` and `data` before migration). */
  envelope: SaveEnvelope;
  /** `envelope.data` migrated to the build's version. */
  data: Json;
  /** Null for a world nobody played in (`envelope.unplayed`): it has none yet. */
  state: State;
  /** Recomputed from `state`; the one to store and show. */
  meta: SaveMeta;
}

export interface LoadOptions {
  /** Continue and import refuse an ended world (d31); same-room recovery loads it for the report. */
  refuseEnded?: boolean;
}

/**
 * Turns an envelope into a state, or says why not. Order: shape (`validateEnvelope`), ended, newer
 * (d23), generator, the migrate chain, `fromSave`, `meta`, `kept` against it, the game's `fits`.
 * `migrate` and `fromSave` run on a private copy of `data`; a throw is "incompatible" (d22). Never
 * throws and never changes `input`.
 */
export function loadSave<State>(
  game: SaveGame<State>,
  input: unknown,
  options: LoadOptions = {},
): LoadedSave<State> | SaveFailure {
  const checked = validateEnvelope(input, { gameId: game.id });
  if (!checked.ok) return checked;
  const { envelope } = checked;
  const { saves } = game;
  if (options.refuseEnded && envelope.ended) return fail("ended");
  if (envelope.gameVersion > game.version) return fail("newer");
  if (
    envelope.generatorVersion !== undefined &&
    saves.supportsGenerator?.(envelope.generatorVersion) === false
  ) {
    return fail("incompatible");
  }
  if (envelope.unplayed) {
    return { ok: true, envelope, data: null, state: null as State, meta: noMeta() };
  }
  try {
    let data = structuredClone(envelope.data);
    if (saves.migrate) {
      for (let from = envelope.gameVersion; from < game.version; from++) {
        data = saves.migrate(data, from, structuredClone(envelope.kept ?? {}));
        if (!isCleanJson(data)) return fail("incompatible");
      }
    }
    const ctx: SaveContext = {
      gameVersion: envelope.gameVersion,
      ...(envelope.generatorVersion !== undefined && {
        generatorVersion: envelope.generatorVersion,
      }),
    };
    const state = saves.fromSave(structuredClone(data), ctx);
    const meta = readMeta(saves.meta(state));
    if (meta === null) return fail("incompatible");
    if (saves.fits?.(state) === false) return fail("incompatible");
    const kept = envelope.kept;
    if (kept !== undefined && Object.keys(kept).length > 0) {
      if (saves.checkKept?.(structuredClone(kept), meta) !== true) {
        return fail("invalid");
      }
    }
    return { ok: true, envelope, data, state, meta };
  } catch {
    return fail("incompatible");
  }
}

// -- capture ------------------------------------------------------------------------------

export interface CaptureInput<State> {
  worldId: string;
  name: string;
  createdAt: number;
  savedAt: number;
  kind: SaveKind;
  ended: boolean;
  revision: number;
  generatorVersion?: number;
  run: SaveRun;
  state: State;
  kept?: Record<string, Json>;
  setup?: Json;
}

const noMeta = (): SaveMeta => ({ day: 0, money: 0, players: [] });

/** The envelope of a world that was made, and that nobody played in yet: its name and its settings. */
export function createUnplayed(
  game: Pick<SaveGame<unknown>, "id" | "version">,
  input: Pick<
    CaptureInput<unknown>,
    "worldId" | "name" | "createdAt" | "savedAt" | "revision" | "generatorVersion"
  > & { setup: Json },
): SaveEnvelope {
  const { name, setup, generatorVersion, ...own } = input;
  return {
    format: SAVE_FORMAT,
    gameId: game.id,
    gameVersion: game.version,
    ...own,
    name: name.trim(),
    ...(generatorVersion !== undefined && { generatorVersion }),
    kind: "leave",
    ended: false,
    run: { rng: 0, tick: 0, round: 0, acts: {} },
    meta: noMeta(),
    data: null,
    setup: structuredClone(setup),
    unplayed: true,
  };
}

/**
 * Builds the envelope of a capture: `data` from `toSave`, `meta` from `meta`, `gameVersion` from
 * the build. Copies everything it takes (the caller may go on changing `state`). Throws what the
 * hooks throw; the writer treats that as a Failed capture.
 */
export function createEnvelope<State>(
  game: SaveGame<State>,
  input: CaptureInput<State>,
): SaveEnvelope {
  return {
    format: SAVE_FORMAT,
    gameId: game.id,
    worldId: input.worldId,
    name: input.name.trim(),
    gameVersion: game.version,
    ...(input.generatorVersion !== undefined && { generatorVersion: input.generatorVersion }),
    createdAt: input.createdAt,
    savedAt: input.savedAt,
    kind: input.kind,
    ended: input.ended,
    revision: input.revision,
    run: structuredClone(input.run),
    meta: structuredClone(game.saves.meta(input.state)),
    data: structuredClone(game.saves.toSave(input.state)),
    ...(input.kept !== undefined && { kept: structuredClone(input.kept) }),
    ...(input.setup !== undefined && { setup: structuredClone(input.setup) }),
  };
}
