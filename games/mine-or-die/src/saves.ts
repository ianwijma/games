/**
 * Mine or Die's save (2B, d114): the hooks of `GameSaves`. `toSave` writes the whole round state
 * (everything of step 1 plus the characters); `fromSave` reads it back and checks every field, since
 * an imported file can be edited by hand. A file that passes is a legal world: edited money or
 * items are accepted, it is the importer's own world (d28). The finished days' reports are not in
 * the state; the envelope carries them beside it (`kept`, d170) and `checkKept` vets them.
 */
import type { GameSaves, PlayerId, RejoinContext, SaveContext, SaveMeta } from "@games/game";
import { charactersIn, charNumber, isCharId, isDevice, noteCharacter, shelve } from "./characters";
import { dayTicks } from "./day";
import { GENERATOR_VERSION } from "./gen";
import { ITEM_IDS, ORE_ITEMS, type Slot, stackSize } from "./items";
import { isKind, KINDS } from "./kinds";
import { bound, worldLimit } from "./limit";
import { recipeOf } from "./recipes";
import { freeSpawn } from "./seats";
import { BELT_TICKS_PER_TILE, MONEY_MAX, SPLITTER_SLOTS, TICK_RATE, TUNING, WORLD } from "./tuning";
import type {
  ArmState,
  BeltTile,
  BotState,
  Building,
  Character,
  ChunkDelta,
  Controls,
  DayReport,
  DaySamples,
  Face,
  Job,
  MineState,
  Phase,
  Pick,
  PlayerState,
  Plays,
  Rot,
  State,
} from "./types";
import { locate } from "./world";

/** What `toSave` returns: plain JSON (the type lives in the protocol; this package does not import it). */
type Json = ReturnType<GameSaves<State>["toSave"]>;

type Rec = Record<string, unknown>;

const bad = (what: string): never => {
  throw new Error(`bad save: ${what}`);
};

const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

const rec = (v: unknown, what: string): Rec => (isRec(v) ? v : bad(what));

const int = (v: unknown, what: string, min: number, max: number): number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : bad(what);

const num = (v: unknown, what: string, min: number, max: number): number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : bad(what);

const str = (v: unknown, what: string, max: number, min = 0): string =>
  typeof v === "string" && v.length >= min && v.length <= max ? v : bad(what);

const arr = (v: unknown, what: string, max: number): unknown[] =>
  Array.isArray(v) && v.length <= max ? v : bad(what);

const oneOf = <T>(v: unknown, list: readonly T[], what: string): T =>
  (list as readonly unknown[]).includes(v) ? (v as T) : bad(what);

const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/** An id that keys a record: no `__proto__`, no inherited name. */
const key = (v: string, what: string): string =>
  /^[A-Za-z0-9_-]{1,64}$/.test(v) && v !== "__proto__" ? v : bad(what);

/** The keys of a record of `at most` entries. */
function keys(r: Rec, what: string, max: number): string[] {
  const list = Object.keys(r);
  return list.length <= max ? list.map((k) => key(k, what)) : bad(what);
}

// -- pieces of the state ----------------------------------------------------------------------

function slotOf(v: unknown, what: string): Slot {
  if (v === null) return null;
  const r = rec(v, what);
  const item = oneOf(r.item, ITEM_IDS, `${what}.item`);
  return { item, n: int(r.n, `${what}.n`, 1, stackSize(item)) };
}

function slots(v: unknown, what: string, length: number): Slot[] {
  const list = arr(v, what, length);
  if (list.length !== length) bad(what);
  return list.map((s, i) => slotOf(s, `${what}[${i}]`));
}

function jobOf(v: unknown, side: number, what: string): Job | null {
  if (v === null) return null;
  const r = rec(v, what);
  return {
    kind: oneOf(r.kind, ["mine", "chop"] as const, `${what}.kind`),
    x: int(r.x, `${what}.x`, 0, side - 1),
    y: int(r.y, `${what}.y`, 0, side - 1),
    left: int(r.left, `${what}.left`, 0, 100_000),
  };
}

function craftOf(v: unknown, what: string): PlayerState["craft"] {
  return arr(v, what, TUNING.craftQueueMax).map((g, i) => {
    const r = rec(g, `${what}[${i}]`);
    const recipe = recipeOf(r.recipe) ?? bad(`${what}[${i}].recipe`);
    const held = arr(r.held, `${what}[${i}].held`, recipe.inputs.length);
    if (held.length !== recipe.inputs.length) bad(`${what}[${i}].held`);
    return {
      recipe: recipe.id,
      n: int(r.n, `${what}[${i}].n`, 1, TUNING.craftGroupMax),
      left: int(r.left, `${what}[${i}].left`, 0, recipe.ticks),
      held: held.map((h) => int(h, `${what}[${i}].held`, 0, TUNING.craftGroupMax * 5)),
    };
  });
}

function playerOf(v: unknown, side: number, what: string): PlayerState {
  const r = rec(v, what);
  const p: PlayerState = {
    x: num(r.x, `${what}.x`, 0, side),
    y: num(r.y, `${what}.y`, 0, side),
    face: oneOf(r.face, [0, 1, 2, 3] as const, `${what}.face`) as Face,
    inv: slots(r.inv, `${what}.inv`, TUNING.inventorySlots),
    job: jobOf(r.job, side, `${what}.job`),
    craft: craftOf(r.craft, `${what}.craft`),
  };
  if (r.speed !== undefined) p.speed = oneOf(r.speed, [2, 3] as const, `${what}.speed`);
  for (const flag of ["ghost", "instant", "free"] as const) {
    if (r[flag] !== undefined) p[flag] = oneOf(r[flag], [true] as const, `${what}.${flag}`);
  }
  return p;
}

function controlsOf(v: unknown, what: string): Controls {
  const r = rec(v, what);
  return { x: num(r.x, `${what}.x`, -1, 1), y: num(r.y, `${what}.y`, -1, 1) };
}

function botOf(v: unknown, side: number, what: string): BotState {
  const r = rec(v, what);
  const target = r.target === null ? null : rec(r.target, `${what}.target`);
  return {
    x: num(r.x, `${what}.x`, 0, side),
    y: num(r.y, `${what}.y`, 0, side),
    face: oneOf(r.face, [0, 1, 2, 3] as const, `${what}.face`) as Face,
    controls: controlsOf(r.controls, `${what}.controls`),
    inv: slots(r.inv, `${what}.inv`, TUNING.inventorySlots),
    job: jobOf(r.job, side, `${what}.job`),
    target: target
      ? {
          x: int(target.x, `${what}.target.x`, 0, side - 1),
          y: int(target.y, `${what}.target.y`, 0, side - 1),
        }
      : null,
    wander: r.wander === null ? null : controlsOf(r.wander, `${what}.wander`),
    think: int(r.think, `${what}.think`, 0, MONEY_MAX),
  };
}

function characterOf(v: unknown, side: number, what: string): Character {
  const r = rec(v, what);
  if (!isCharId(r.id)) bad(`${what}.id`);
  if (!isDevice(r.lastDevice)) bad(`${what}.lastDevice`);
  return {
    id: r.id as string,
    name: str(r.name, `${what}.name`, TUNING.nameMax),
    inv: slots(r.inv, `${what}.inv`, TUNING.inventorySlots),
    x: num(r.x, `${what}.x`, 0, side),
    y: num(r.y, `${what}.y`, 0, side),
    lastDevice: r.lastDevice as string,
  };
}

function playsOf(v: unknown, what: string): Plays {
  const r = rec(v, what);
  if (!isCharId(r.c)) bad(`${what}.c`);
  if (!isDevice(r.device)) bad(`${what}.device`);
  return {
    c: r.c as string,
    name: str(r.name, `${what}.name`, TUNING.nameMax),
    device: r.device as string,
  };
}

function pickOf(v: unknown, what: string): Pick {
  const r = rec(v, what);
  if (r.c !== null && !isCharId(r.c)) bad(`${what}.c`);
  if (!isDevice(r.device)) bad(`${what}.device`);
  return { c: r.c as string | null, device: r.device as string };
}

function beltOf(v: unknown, cap: number, what: string): BeltTile {
  const r = rec(v, what);
  const q = arr(r.q, `${what}.q`, cap).map((e, i) => {
    const pair = arr(e, `${what}.q[${i}]`, 2);
    if (pair.length !== 2) bad(`${what}.q[${i}]`);
    return [
      oneOf(pair[0], ITEM_IDS, `${what}.q[${i}][0]`),
      num(pair[1], `${what}.q[${i}][1]`, 0, BELT_TICKS_PER_TILE),
    ] as [(typeof ITEM_IDS)[number], number];
  });
  const tile: BeltTile = { q };
  if (r.r !== undefined) tile.r = int(r.r, `${what}.r`, 0, 3);
  if (r.ri !== undefined) tile.ri = int(r.ri, `${what}.ri`, 0, 3);
  return tile;
}

function mineOf(v: unknown, what: string): MineState {
  const r = rec(v, what);
  return {
    held: r.held === null ? null : oneOf(r.held, ITEM_IDS, `${what}.held`),
    t: num(r.t, `${what}.t`, 0, TUNING.mineSecondsPerOre * TICK_RATE),
    ore: oneOf(r.ore, ORE_ITEMS, `${what}.ore`),
  };
}

function armOf(v: unknown, what: string): ArmState {
  const r = rec(v, what);
  const arm: ArmState = {
    p: oneOf(r.p, [0, 1, 2, 3] as const, `${what}.p`),
    t: int(r.t, `${what}.t`, 0, TUNING.armSwingTicks),
  };
  if (r.i !== undefined) arm.i = oneOf(r.i, ITEM_IDS, `${what}.i`);
  return arm;
}

/** One chunk's delta: every record keyed by a tile index inside the map, buildings and their state paired. */
function chunkOf(v: unknown, cx: number, cy: number, side: number, what: string): ChunkDelta {
  const r = rec(v, what);
  const index = (k: string, w: string): number => {
    if (!/^[0-9]{1,3}$/.test(k)) bad(w);
    const i = Number(k);
    if (i > 255 || cx * WORLD.chunk + (i % WORLD.chunk) >= side) bad(w);
    if (cy * WORLD.chunk + Math.floor(i / WORLD.chunk) >= side) bad(w);
    return i;
  };
  const each = <T>(
    name: string,
    read: (value: unknown, w: string) => T,
  ): Record<string, T> | undefined => {
    if (r[name] === undefined) return undefined;
    const map = rec(r[name], `${what}.${name}`);
    const out: Record<string, T> = {};
    for (const k of Object.keys(map)) {
      index(k, `${what}.${name} key`);
      out[k] = read(map[k], `${what}.${name}[${k}]`);
    }
    return out;
  };
  const delta: ChunkDelta = {};
  const taken = each("taken", (x, w) => int(x, w, 0, TUNING.oreRich));
  if (taken) delta.taken = taken;
  const trees = each("trees", (x, w) => oneOf(x, [0, 1] as const, w));
  if (trees) delta.trees = trees;
  const b = each("b", (x, w): Building => {
    const o = rec(x, w);
    const kind = isKind(o.kind) ? o.kind : bad(`${w}.kind`);
    return {
      id: int(o.id, `${w}.id`, 1, MONEY_MAX),
      kind,
      x: int(o.x, `${w}.x`, 0, side - 1),
      y: int(o.y, `${w}.y`, 0, side - 1),
      rot: oneOf(o.rot, [0, 1, 2, 3] as const, `${w}.rot`) as Rot,
      by: key(str(o.by, `${w}.by`, 64), `${w}.by`),
    };
  });
  if (b) delta.b = b;
  const belt = each("belt", (x, w) => beltOf(x, TUNING.beltCap, w));
  if (belt) delta.belt = belt;
  const split = each("split", (x, w) => beltOf(x, SPLITTER_SLOTS, w));
  if (split) delta.split = split;
  const mine = each("mine", mineOf);
  if (mine) delta.mine = mine;
  const chest = each("chest", (x, w) => slots(x, w, TUNING.chestSlots));
  if (chest) delta.chest = chest;
  const arm = each("arm", armOf);
  if (arm) delta.arm = arm;
  // A building and the record that holds its state come as a pair; a building sits at its own index.
  for (const [k, building] of Object.entries(delta.b ?? {})) {
    const at = locate(building.x, building.y);
    if (at.key !== `${cx},${cy}` || String(at.index) !== k) bad(`${what}.b[${k}] place`);
    if (delta[KINDS[building.kind].holds]?.[k] === undefined) bad(`${what}.b[${k}] state`);
  }
  for (const map of ["belt", "split", "mine", "chest", "arm"] as const) {
    for (const k of Object.keys(delta[map] ?? {})) {
      const building = delta.b?.[k];
      if (!building || KINDS[building.kind].holds !== map) bad(`${what}.${map}[${k}] building`);
    }
  }
  return delta;
}

function samplesOf(v: unknown, names: Record<PlayerId, string>, what: string): DaySamples {
  const r = rec(v, what);
  const minute = int(r.minute, `${what}.minute`, 0, 60);
  const money = arr(r.money, `${what}.money`, 60).map((m) => int(m, `${what}.money`, 0, MONEY_MAX));
  if (money.length !== minute) bad(`${what}.money`);
  const players: DaySamples["players"] = {};
  const rows = rec(r.players, `${what}.players`);
  for (const id of keys(rows, `${what}.players`, 256)) {
    if (!Object.hasOwn(names, id)) bad(`${what}.players name`);
    const row = rec(rows[id], `${what}.players[${id}]`);
    const from = int(row.from, `${what}.players.from`, 0, minute);
    const act = arr(row.act, `${what}.players.act`, 60).map((n) =>
      int(n, `${what}.players.act`, 0, TUNING.actPerMinuteMax),
    );
    const walk = arr(row.walk, `${what}.players.walk`, 60).map((n) =>
      int(n, `${what}.players.walk`, 0, Math.floor(TUNING.walkPerMinuteMax / 100)),
    );
    if (act.length !== walk.length || from + act.length > minute) bad(`${what}.players length`);
    players[id] = { from, act, walk };
  }
  const cur: DaySamples["cur"] = {};
  const counts = rec(r.cur, `${what}.cur`);
  for (const id of keys(counts, `${what}.cur`, 256)) {
    if (!Object.hasOwn(names, id)) bad(`${what}.cur name`);
    const c = rec(counts[id], `${what}.cur[${id}]`);
    cur[id] = {
      act: int(c.act, `${what}.cur.act`, 0, TUNING.actPerMinuteMax),
      walk: int(c.walk, `${what}.cur.walk`, 0, TUNING.walkPerMinuteMax),
    };
  }
  return {
    minute,
    startMoney: int(r.startMoney, `${what}.startMoney`, 0, MONEY_MAX),
    money,
    players,
    cur,
  };
}

// -- the hooks --------------------------------------------------------------------------------

/** The whole round state as plain JSON. The waiting slip is not saved: a resumed world sets it. */
function toSave(state: State): Json {
  const data = JSON.parse(JSON.stringify(state)) as Rec;
  delete data.waiting;
  // `fresh` marks a lobby seat of a room that may continue a save: it belongs to the room, not the world.
  for (const play of Object.values(data.plays as Record<string, Rec>)) delete play.fresh;
  return data as unknown as Json;
}

function parseState(data: Json): State {
  const r = rec(data, "world");
  if (int(r.gen, "gen", 0, 1_000_000) !== GENERATOR_VERSION) bad("generator");
  const s = rec(r.settings, "settings");
  const side = int(s.side, "settings.side", WORLD.minSide, WORLD.maxSide);
  if (side % WORLD.sideStep !== 0) bad("settings.side");
  const settings: State["settings"] = {
    side,
    orePlenty: oneOf(s.orePlenty, ["scarce", "normal", "rich"] as const, "settings.orePlenty"),
    difficulty: oneOf(s.difficulty, ["easy", "normal", "hard"] as const, "settings.difficulty"),
    dayMinutes: oneOf(s.dayMinutes, TUNING.dayMinutesChoices, "settings.dayMinutes"),
  };

  const namesRec = rec(r.names, "names");
  const names: State["names"] = {};
  for (const id of keys(namesRec, "names", 256))
    names[id] = str(namesRec[id], "names", TUNING.nameMax);

  const seatList = arr(r.seats, "seats", TUNING.maxSeats).map((id) =>
    key(str(id, "seats", 64, 1), "seats"),
  );
  if (new Set(seatList).size !== seatList.length) bad("seats");
  for (const id of seatList) if (!Object.hasOwn(names, id)) bad("seats name");

  const playersRec = rec(r.players, "players");
  const playsRec = rec(r.plays, "plays");
  const idsOf = (o: Rec, w: string) => keys(o, w, TUNING.maxSeats);
  const sameSet = (a: string[], b: string[]) =>
    a.length === b.length && a.every((x) => b.includes(x));
  if (!sameSet(idsOf(playersRec, "players"), seatList)) bad("players");
  if (!sameSet(idsOf(playsRec, "plays"), seatList)) bad("plays");
  const players: State["players"] = {};
  const plays: State["plays"] = {};
  for (const id of seatList) {
    players[id] = playerOf(playersRec[id], side, `players[${id}]`);
    plays[id] = playsOf(playsRec[id], `plays[${id}]`);
  }

  const charsRec = rec(r.characters, "characters");
  const characters: State["characters"] = {};
  for (const id of keys(charsRec, "characters", 256)) {
    const ch = characterOf(charsRec[id], side, `characters[${id}]`);
    if (ch.id !== id) bad("characters id");
    characters[id] = ch;
  }
  const ids = [...Object.keys(characters), ...Object.values(plays).map((p) => p.c)];
  if (new Set(ids).size !== ids.length) bad("character ids");
  const nextChar = int(r.nextChar, "nextChar", 1, MONEY_MAX);
  for (const id of ids) {
    const n = charNumber(id);
    if (n !== null && n >= nextChar) bad("nextChar");
  }

  const picksRec = rec(r.picks, "picks");
  const picks: State["picks"] = {};
  for (const id of keys(picksRec, "picks", TUNING.picksMax)) {
    const pick = pickOf(picksRec[id], `picks[${id}]`);
    if (seatList.includes(id) || (pick.c !== null && !Object.hasOwn(characters, pick.c))) {
      bad("picks");
    }
    picks[id] = pick;
  }

  const chunksRec = rec(r.chunks, "chunks");
  const chunks: State["chunks"] = {};
  const maxChunks = Math.ceil(side / WORLD.chunk);
  let nextIdMin = 1;
  for (const k of Object.keys(chunksRec)) {
    const m = /^([0-9]{1,4}),([0-9]{1,4})$/.exec(k);
    if (!m) bad("chunk key");
    const cx = Number(m?.[1]);
    const cy = Number(m?.[2]);
    if (cx >= maxChunks || cy >= maxChunks) bad("chunk key");
    const delta = chunkOf(chunksRec[k], cx, cy, side, `chunks[${k}]`);
    for (const b of Object.values(delta.b ?? {})) nextIdMin = Math.max(nextIdMin, b.id + 1);
    chunks[k] = delta;
  }

  const phase: Phase = oneOf(r.phase, ["day", "shift", "over"] as const, "phase");
  const dayMinutes = settings.dayMinutes;
  const pricesRec = rec(r.prices, "prices");
  const prices: State["prices"] = {};
  for (const item of Object.keys(pricesRec)) {
    prices[oneOf(item, ITEM_IDS, "prices")] = int(pricesRec[item], "prices", 0, MONEY_MAX);
  }
  const votes = arr(r.votes, "votes", TUNING.maxSeats).map((v) => str(v, "votes", 64, 1));
  if (votes.some((v) => !seatList.includes(v)) || new Set(votes).size !== votes.length)
    bad("votes");

  const state: State = {
    gen: GENERATOR_VERSION,
    seed: int(r.seed, "seed", 0, 4_294_967_295),
    settings,
    seats: seatList,
    players,
    chunks,
    day: int(r.day, "day", 1, MONEY_MAX),
    dayTick: int(r.dayTick, "dayTick", 0, dayTicks(dayMinutes)),
    phase,
    money: int(r.money, "money", 0, MONEY_MAX),
    earned: int(r.earned, "earned", 0, MONEY_MAX),
    quota: int(r.quota, "quota", 0, MONEY_MAX),
    nextDayMinutes: oneOf(r.nextDayMinutes, TUNING.dayMinutesChoices, "nextDayMinutes"),
    ownerWait: oneOf(r.ownerWait, TUNING.ownerWaitChoices, "ownerWait"),
    prices,
    samples: samplesOf(r.samples, names, "samples"),
    names,
    finished: oneOf(r.finished, [true, false] as const, "finished"),
    nextId: int(r.nextId, "nextId", nextIdMin, MONEY_MAX),
    votes,
    voters: int(r.voters, "voters", 0, TUNING.maxSeats),
    characters,
    plays,
    picks,
    nextChar,
  };
  if (r.rate !== undefined) state.rate = int(r.rate, "rate", 0, TUNING.cheatRateMax);
  if (r.bots !== undefined) {
    const botsRec = rec(r.bots, "bots");
    const bots: Record<string, BotState> = {};
    for (const id of keys(botsRec, "bots", 8)) {
      if (!/^bot-[1-8]$/.test(id)) bad("bots id");
      bots[id] = botOf(botsRec[id], side, `bots[${id}]`);
    }
    state.bots = bots;
  }
  return state;
}

/**
 * Builds the state from `data`. A world saved in the day waits on the slip until the owner goes
 * on (a room opened from the entry screen); `rejoin` takes the slip down again for the same room.
 */
function fromSave(data: Json, _ctx: SaveContext): State {
  const state = parseState(data);
  if (state.phase === "day") state.waiting = true;
  return state;
}

/** The list columns: day, money and who played (units as in the state, d148). */
function meta(state: State): SaveMeta {
  return {
    day: state.day,
    money: state.money,
    players: state.seats.map((id) => {
      const device = own(state.plays, id)?.device;
      return { id, name: own(state.names, id) ?? id, ...(device ? { device } : {}) };
    }),
  };
}

interface Spec {
  seat: PlayerId;
  /** keep: the seat's own saved record; take: a character of the world; create: a new one. */
  how: "keep" | "take" | "create";
  /** Whether a refusal may drop this seat (it was not seated in the saved world). */
  isNew: boolean;
  c: string;
}

/**
 * Same-room recovery (`ctx.mode` "recover": `current` is the room's checkpoint) and Continue
 * ("continue": `current` is the fresh setup state of a new room): the save holds the world,
 * `current` holds who is in the room (spec "rejoin"). Seats follow `current.seats`; a seat plays
 * the character `current` says, with its place and items from the save, or a new one next to the
 * pit. Every other saved character is unassigned. A seat the world cannot hold (d143) is refused,
 * the last new one first.
 */
function rejoin(
  saved: State,
  current: State,
  ctx: RejoinContext,
): { state: State; refused: PlayerId[] } {
  const lineage = ctx.mode === "recover";
  // Every character of the saved world, played or not.
  const pool = new Map<string, Character>();
  for (const id of saved.seats) {
    const ch = shelve(saved, id);
    if (ch) pool.set(ch.id, ch);
  }
  for (const ch of Object.values(saved.characters)) pool.set(ch.id, ch);

  let nextChar = Math.max(saved.nextChar, lineage ? current.nextChar : 1);
  const used = new Set<string>();
  const specs: Spec[] = current.seats.map((seat) => {
    const cur = own(current.plays, seat);
    // A lobby seat of a room that continues a save (not the same room) picked no saved character.
    const want = !cur || (!lineage && cur.fresh) ? "" : cur.c;
    const savedSeat = own(saved.plays, seat);
    if (
      lineage &&
      want !== "" &&
      !used.has(want) &&
      savedSeat?.c === want &&
      own(saved.players, seat)
    ) {
      used.add(want);
      return { seat, how: "keep", isNew: false, c: want };
    }
    if (want !== "" && !used.has(want) && pool.has(want)) {
      used.add(want);
      return { seat, how: "take", isNew: true, c: want };
    }
    // A character the save does not have: one made after it (same lineage, its id is above every
    // saved one), or a lobby character; a lobby or clashing id gets the next real one.
    const n = charNumber(want);
    if (lineage && n !== null && n >= saved.nextChar && !used.has(want)) {
      used.add(want);
      nextChar = Math.max(nextChar, n + 1);
      return { seat, how: "create", isNew: true, c: want };
    }
    const id = `c${nextChar}`;
    nextChar += 1;
    used.add(id);
    return { seat, how: "create", isNew: true, c: id };
  });

  const refused: PlayerId[] = [];
  const build = (list: Spec[]): State => {
    const out = structuredClone(saved);
    out.seats = [];
    out.players = {};
    out.plays = {};
    out.characters = {};
    for (const [id, ch] of pool) out.characters[id] = structuredClone(ch);
    out.nextChar = nextChar;
    out.votes = [];
    for (const spec of list) {
      const cur = own(current.plays, spec.seat);
      const device = cur?.device ?? "";
      const name = own(current.names, spec.seat) ?? own(saved.names, spec.seat) ?? spec.seat;
      if (spec.how === "keep") {
        const was = own(saved.plays, spec.seat) as Plays;
        out.players[spec.seat] = structuredClone(own(saved.players, spec.seat) as PlayerState);
        out.plays[spec.seat] = { c: was.c, name: was.name, device: device || was.device };
        delete out.characters[spec.c];
      } else if (spec.how === "take") {
        const ch = out.characters[spec.c] as Character;
        out.players[spec.seat] = { x: ch.x, y: ch.y, face: 0, inv: ch.inv, job: null, craft: [] };
        out.plays[spec.seat] = { c: ch.id, name: ch.name, device: device || ch.lastDevice };
        delete out.characters[spec.c];
      } else {
        const at = freeSpawn(out);
        out.players[spec.seat] = {
          x: at.x,
          y: at.y,
          face: at.face,
          inv: emptyInv(),
          job: null,
          craft: [],
        };
        out.plays[spec.seat] = { c: spec.c, name: cur?.name ?? name, device };
      }
      out.seats.push(spec.seat);
      out.names[spec.seat] = name;
      if (!Object.hasOwn(out.samples.cur, spec.seat))
        out.samples.cur[spec.seat] = { act: 0, walk: 0 };
      noteCharacter(out, spec.c);
    }
    out.votes = saved.votes.filter((v) => out.seats.includes(v));
    out.voters = out.seats.length;
    out.ownerWait = current.ownerWait;
    return out;
  };

  let list = specs;
  let out = build(list);
  while (bound(out, out.seats) > worldLimit()) {
    let last = -1;
    list.forEach((spec, i) => {
      if (spec.isNew) last = i;
    });
    if (last < 0) break; // a saved world is never over the limit; nothing left to drop
    refused.unshift((list[last] as Spec).seat);
    list = list.filter((_, i) => i !== last);
    out = build(list);
  }

  if (!lineage) {
    // A new room: the old players' ids are gone; their names stay only while today's graph reads them.
    const keep = new Set<string>([...out.seats, ...Object.keys(out.samples.players)]);
    for (const id of Object.keys(out.names)) if (!keep.has(id)) delete out.names[id];
    for (const id of Object.keys(out.samples.cur)) if (!keep.has(id)) delete out.samples.cur[id];
  }

  if (lineage) {
    // The owner's picks for players who wait stay as the room has them.
    out.picks = {};
    for (const [id, pick] of Object.entries(current.picks)) {
      if (out.seats.includes(id)) continue;
      if (pick.c !== null && !Object.hasOwn(out.characters, pick.c)) continue;
      out.picks[id] = { ...pick };
    }
    delete out.waiting;
  } else {
    out.picks = {};
  }
  return { state: out, refused };
}

const emptyInv = (): Slot[] => Array.from({ length: TUNING.inventorySlots }, () => null);

// -- kept reports -----------------------------------------------------------------------------

const KEPT_KEY = /^day:([1-9][0-9]{0,5})$/;

function isDayReport(v: unknown, n: number): v is DayReport {
  try {
    const r = rec(v, "report");
    if (int(r.id, "id", 1, MONEY_MAX) !== n || int(r.day, "day", 1, MONEY_MAX) !== n) return false;
    int(r.startMoney, "startMoney", 0, MONEY_MAX);
    int(r.quota, "quota", 0, MONEY_MAX);
    for (const m of arr(r.money, "money", 60)) int(m, "money", 0, MONEY_MAX);
    for (const row of arr(r.rows, "rows", 256)) {
      const o = rec(row, "row");
      key(str(o.p, "p", 64, 1), "p");
      str(o.name, "name", TUNING.nameMax);
      int(o.from, "from", 0, 60);
      for (const a of arr(o.act, "act", 60)) int(a, "act", 0, TUNING.actPerMinuteMax);
      for (const w of arr(o.walk, "walk", 60)) int(w, "walk", 0, TUNING.walkPerMinuteMax);
    }
    return true;
  } catch {
    return false;
  }
}

/** The bytes of a value as JSON, as the relay counts them. */
const jsonBytes = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length;

/**
 * The owner page's host store: only `day:<n>` keys (1 to 6 digits, no leading zero) of days that
 * are over (`n` below the state's day), each a whole `DayReport` that fits the world limit; at most
 * 1,000 of them (spec "Security").
 */
function checkKept(kept: Record<string, unknown>, m: SaveMeta): boolean {
  const names = Object.keys(kept);
  if (names.length > 1000) return false;
  for (const k of names) {
    const match = KEPT_KEY.exec(k);
    if (!match) return false;
    const n = Number(match[1]);
    if (n >= m.day) return false;
    const report = kept[k];
    if (!isDayReport(report, n) || jsonBytes(report) > worldLimit()) return false;
  }
  return true;
}

/** The world's size limit (d143): a loaded save is never over it. */
const fits = (state: State): boolean => bound(state, state.seats) <= worldLimit();

/** Mine or Die's `saves` opt-in; `version` 15 is the first that has one (a fixture per version). */
export const saves: GameSaves<State> = {
  toSave,
  fromSave,
  meta,
  rejoin,
  checkKept: checkKept as GameSaves<State>["checkKept"],
  fits,
  supportsGenerator: (version) => version === GENERATOR_VERSION,
};

/** The characters of a saved world, for the lobby's pick before the room starts (played ones first). */
export function charactersOfSave(data: Json): ReturnType<typeof charactersIn> {
  return charactersIn(parseState(data));
}
