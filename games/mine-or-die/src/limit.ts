/**
 * The world-full limit (spec 1B, "World-full limit", d143). Step 1 keeps the whole world in the
 * real-time state, and a save or full game over 48,000 bytes is never sent. So every growth is
 * checked against `bound`: the encoded length of the widest form of the round. Reserved parts
 * (seats, samples, counters, names) are counted at their widest from the start, so only world
 * records (buildings, belt tiles, mine states, taken ore, felled trees) can ever be refused.
 */
import type { PlayerId } from "@games/game";
import type { RoundState } from "@games/realtime";
import { ITEM_IDS, type Slot } from "./items";
import { KIND_IDS } from "./kinds";
import { LONGEST_MESSAGE } from "./messages";
import { RECIPE_LIST } from "./recipes";
import {
  BELT_GAP,
  BELT_TICKS_PER_TILE,
  DAY_MINUTES_MAX,
  MONEY_MAX,
  SPLITTER_SLOTS,
  TICK_RATE,
  TUNING,
  ticksOf,
} from "./tuning";
import type {
  ArmState,
  BeltTile,
  BotState,
  Building,
  BuildingKind,
  Character,
  ChunkDelta,
  MineState,
  PlayerState,
  State,
} from "./types";

/** The most bytes of a message around the round state (envelope, roster, ids, kept rejects). */
export const OVERHEAD_MAX = 4096;
/** Bytes kept free for the wrapper of the compressed envelope (0C); fixed from the start (d172). */
export const WRAPPER_RESERVE = 64;
/** What the relay takes of a save or a full game, bytes. */
export const MESSAGE_CAP = 48_000;

const longest = <T extends string>(items: readonly T[]): T =>
  items.reduce((a, b) => (b.length > a.length ? b : a));

const LONGEST_ITEM = longest(ITEM_IDS);
/** The widest building kind: a `b` record is sized for it, whichever kind it is. */
const LONGEST_KIND = longest(KIND_IDS);
const LONGEST_RECIPE = longest(RECIPE_LIST.map((r) => r.id));
/** The widest id of a seat: "p" and 10 symbols. */
const WIDE_ID = "p0123456789";
/** The widest JSON of any finite number. */
const WIDE_FLOAT = -2.2250738585072014e-308;
/** A name: 32 control characters, each written as a 6-byte escape. */
const WIDE_NAME = "\u0001".repeat(32);

/** One world record that a change would add: its chunk, its map and its tile index. */
export interface Add {
  key: string;
  map: "b" | "belt" | "split" | "mine" | "chest" | "arm" | "taken" | "trees";
  index: number | string;
  /** For a "b" record: the kind of the building (its name is part of the width); default the widest. */
  kind?: BuildingKind;
}

const widePlayer = (side: number): PlayerState => {
  const coord = side - 1;
  const inv = Array.from({ length: TUNING.inventorySlots }, () => ({
    item: LONGEST_ITEM,
    n: TUNING.stackSize,
  })) as PlayerState["inv"];
  const ticks = Math.max(...RECIPE_LIST.map((r) => r.ticks));
  const inputs = Math.max(...RECIPE_LIST.map((r) => r.inputs.length));
  const group = {
    recipe: LONGEST_RECIPE,
    n: TUNING.craftGroupMax,
    left: ticks,
    held: Array.from({ length: inputs }, () => TUNING.craftGroupMax * 5),
  };
  return {
    x: WIDE_FLOAT,
    y: WIDE_FLOAT,
    face: 3,
    inv,
    job: {
      kind: "chop",
      x: coord,
      y: coord,
      left: Math.max(ticksOf(TUNING.handMineSeconds), ticksOf(TUNING.chopSeconds)),
    },
    craft: Array.from({ length: TUNING.craftQueueMax }, () => ({
      ...group,
      held: [...group.held],
    })),
    // The cheat flags (1C) can be set any time: counted from the start like the rest.
    speed: 3,
    ghost: true,
    instant: true,
    free: true,
  } as PlayerState;
};

/** The widest id of a character: "c" and ten digits, distinct by number. */
const wideCharId = (i: number): string => `c${String(i).padStart(10, "0")}`;
/** A device id at its widest: 36 characters that never need an escape. */
const WIDE_DEVICE = "0123456789abcdef0123456789abcdef0123";

/** A character at its widest (2B): a full inventory, a 24-char position, a wide name and device. */
function wideCharacter(id: string): Character {
  return {
    id,
    name: WIDE_NAME,
    inv: Array.from({ length: TUNING.inventorySlots }, () => ({
      item: LONGEST_ITEM,
      n: TUNING.stackSize,
    })) as Character["inv"],
    x: WIDE_FLOAT,
    y: WIDE_FLOAT,
    lastDevice: WIDE_DEVICE,
  };
}

/** A bot at its widest: pose, controls, a full inventory, a job and its memory. */
const wideBot = (side: number): BotState => {
  const coord = side - 1;
  const p = widePlayer(side);
  return {
    x: WIDE_FLOAT,
    y: WIDE_FLOAT,
    face: 3,
    controls: { x: -0.875, y: -0.875 },
    inv: p.inv,
    job: p.job,
    target: { x: coord, y: coord },
    wander: { x: -0.875, y: -0.875 },
    think: MONEY_MAX,
  };
};

/** The bots as they are, each widest, and `extra` more that a change would add. */
function wideBots(game: State, extra: number): State["bots"] {
  const ids = Object.keys(game.bots ?? {});
  if (ids.length === 0 && extra === 0) return undefined;
  const out: Record<string, BotState> = {};
  for (const id of ids) out[id] = wideBot(game.settings.side);
  // The ids of the bots to come are as wide as a real one (`bot-1` to `bot-8`).
  for (let i = 0; i < extra; i++) out[`bot-${9 + i}`] = wideBot(game.settings.side);
  return out;
}

function wideSamples(seats: readonly PlayerId[]): State["samples"] {
  const minutes = DAY_MINUTES_MAX;
  const players: State["samples"]["players"] = {};
  const cur: State["samples"]["cur"] = {};
  for (const id of seats) {
    players[id] = {
      from: minutes,
      act: Array.from({ length: minutes }, () => TUNING.actPerMinuteMax),
      walk: Array.from({ length: minutes }, () => Math.floor(TUNING.walkPerMinuteMax / 100)),
    };
    cur[id] = { act: TUNING.actPerMinuteMax, walk: TUNING.walkPerMinuteMax };
  }
  return {
    minute: minutes,
    startMoney: MONEY_MAX,
    money: Array.from({ length: minutes }, () => MONEY_MAX),
    players,
    cur,
  };
}

/** A chunk's records, each at its widest, with their real keys and the `extra` ones. */
function wideChunks(game: State, extra: readonly Add[]): Record<string, ChunkDelta> {
  const coord = game.settings.side - 1;
  const building = (kind: BuildingKind = LONGEST_KIND): Building => ({
    id: MONEY_MAX,
    kind,
    x: coord,
    y: coord,
    rot: 3,
    by: WIDE_ID,
  });
  // `beltCap` items packed against the end of the tile: the most two-digit positions a tile can hold,
  // and a turn `r` (a belt with feeders, a splitter).
  const belt = (): BeltTile => ({
    q: Array.from({ length: TUNING.beltCap }, (_, j) => [
      LONGEST_ITEM,
      BELT_TICKS_PER_TILE - j * BELT_GAP,
    ]) as BeltTile["q"],
    r: 2,
  });
  // A splitter's items (every slot full, as far along as they get) and its two turns.
  const split = (): BeltTile => ({
    q: Array.from({ length: SPLITTER_SLOTS }, () => [
      LONGEST_ITEM,
      BELT_TICKS_PER_TILE,
    ]) as BeltTile["q"],
    r: 1,
    ri: 1,
  });
  // An arm at its widest: an item in hand, the last phase and a full swing.
  const arm = (): ArmState => ({ i: LONGEST_ITEM, p: 3, t: TUNING.armSwingTicks });
  const mine = (): MineState => ({
    held: LONGEST_ITEM,
    t: TUNING.mineSecondsPerOre * TICK_RATE,
    ore: LONGEST_ITEM,
  });
  // Every slot a full stack of the longest item name.
  const chest = (): Slot[] =>
    Array.from({ length: TUNING.chestSlots }, () => ({ item: LONGEST_ITEM, n: TUNING.stackSize }));
  const make = {
    b: building,
    belt,
    split,
    mine,
    chest,
    arm,
    taken: () => TUNING.oreRich,
    trees: () => 0 as const,
  };
  const out: Record<string, Record<string, Record<string, unknown>>> = {};
  const put = (key: string, map: Add["map"], index: number | string, kind?: BuildingKind): void => {
    const chunk = out[key] ?? {};
    out[key] = chunk;
    const records = chunk[map] ?? {};
    chunk[map] = records;
    records[String(index)] = map === "b" ? building(kind) : make[map]();
  };
  for (const [key, delta] of Object.entries(game.chunks)) {
    out[key] = out[key] ?? {}; // a chunk that exists costs its key, even with nothing in it
    for (const map of Object.keys(make) as Add["map"][]) {
      for (const index of Object.keys(delta[map] ?? {})) {
        put(key, map, index, map === "b" ? delta.b?.[index]?.kind : undefined);
      }
    }
  }
  for (const a of extra) put(a.key, a.map, a.index, a.kind);
  return out as Record<string, ChunkDelta>;
}

/**
 * The round with every reserved or growing part at its widest (spec "The bound"). `seats` are the
 * runtime's seats; `extra` are records a change would add on top of the ones that exist.
 */
export function widest(
  game: State,
  seats: readonly PlayerId[],
  extra: readonly Add[] = [],
  extraBots = 0,
  extraChars = 0,
): RoundState<State> {
  const players: State["players"] = {};
  const plays: State["plays"] = {};
  const names: State["names"] = {};
  const acts: RoundState<State>["acts"] = {};
  // Whoever plays has a record at its widest. A departed player's character is in `characters`
  // (2B), but their name and samples stay (2A), so those ids stay in the bound too.
  const played = [...new Set([...seats, ...Object.keys(game.players)])];
  const records = [...new Set([...played, ...Object.keys(game.names)])];
  for (const id of played) {
    players[id] = widePlayer(game.settings.side);
    plays[id] = { c: wideCharId(0), name: WIDE_NAME, device: WIDE_DEVICE, fresh: true };
  }
  for (const id of records) names[id] = WIDE_NAME;
  // Every unassigned character at a full record; `extraChars` is the change a step would make
  // (a new character that is put down: +1, one taken out: -1).
  const characters: State["characters"] = {};
  const count = Math.max(0, Object.keys(game.characters).length + extraChars);
  for (let i = 0; i < count; i++) characters[wideCharId(i)] = wideCharacter(wideCharId(i));
  // The owner's picks are reserved from the start: `picksMax` of them at their widest.
  const picks: State["picks"] = {};
  for (let i = 0; i < TUNING.picksMax; i++) {
    picks[`p${String(i).padStart(10, "0")}`] = { c: wideCharId(i), device: WIDE_DEVICE };
  }
  for (const id of seats) acts[id] = { n: MONEY_MAX, ok: false, error: LONGEST_MESSAGE };
  const wide: State = {
    gen: game.gen,
    seed: game.seed,
    settings: game.settings,
    seats: [...seats],
    players,
    chunks: wideChunks(game, extra),
    day: MONEY_MAX,
    dayTick: TICKS_IN_LONGEST_DAY,
    phase: "shift",
    money: MONEY_MAX,
    earned: MONEY_MAX,
    quota: MONEY_MAX,
    nextDayMinutes: DAY_MINUTES_MAX,
    ownerWait: Math.max(...TUNING.ownerWaitChoices),
    prices: game.prices,
    samples: wideSamples(records),
    names,
    finished: false,
    nextId: MONEY_MAX,
    votes: seats.map(() => WIDE_ID),
    voters: MONEY_MAX,
    characters,
    plays,
    picks,
    nextChar: MONEY_MAX,
    waiting: true,
    rate: TUNING.cheatRateMax,
  };
  const bots = wideBots(game, extraBots);
  if (bots) wide.bots = bots;
  return {
    f: 1,
    round: MONEY_MAX,
    tick: MONEY_MAX,
    rng: -2147483648,
    seats: [...seats],
    game: wide,
    batch: MONEY_MAX,
    // The seat generation of a `lateJoin` round (2A): +1 on every admission or removal.
    seatGen: MONEY_MAX,
    acts,
  };
}

const TICKS_IN_LONGEST_DAY = DAY_MINUTES_MAX * 60 * TICK_RATE;

/** The UTF-8 length of a string, as the runtime counts a message. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/** The bound of a round: the encoded length of its widest form. */
export function bound(
  game: State,
  seats: readonly PlayerId[],
  extra: readonly Add[] = [],
  extraBots = 0,
  extraChars = 0,
): number {
  return utf8Length(JSON.stringify(widest(game, seats, extra, extraBots, extraChars)));
}

/** `worldLimitBytes`; a test may lower it for one round (the worked example sets B + 175). */
let limitBytes: number = TUNING.worldLimitBytes;

export const worldLimit = (): number => limitBytes;

/** Runs `fn` with another limit, then puts the real one back. For tests. */
export function withWorldLimit<T>(bytes: number, fn: () => T): T {
  const before = limitBytes;
  limitBytes = bytes;
  try {
    return fn();
  } finally {
    limitBytes = before;
  }
}

/** Sets another limit until `setWorldLimit(null)`. For tests. */
export function setWorldLimit(bytes: number | null): void {
  limitBytes = bytes ?? TUNING.worldLimitBytes;
}

/**
 * True when the world can not take these records on top of what it has: `bound` with them is over
 * `worldLimitBytes`. The caller writes the records in the same call when this is false.
 */
export function worldFull(
  game: State,
  seats: readonly PlayerId[],
  change: readonly Add[],
  extraChars = 0,
): boolean {
  return bound(game, seats, change, 0, extraChars) > limitBytes;
}
