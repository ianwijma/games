/**
 * Mine or Die's save (2B, d114; 2C head plus world): the hooks of the game's `world` definition.
 * `toSave(head, world)` writes `{ head, world }` as plain JSON, taken in the worker at a tick
 * boundary; `fromSave` reads it back and checks every field, since an imported file can be edited
 * by hand. A file that passes is a legal world: edited money or items are accepted, it is the
 * importer's own world (d28). The finished days' reports are in the world, each encoded once.
 *
 * A version 15 save (2B: the whole round as one state, `kept` beside it) is turned into head plus
 * world by `migrate`; a version 16 save is the game's own `{ head, world }`.
 */
import type { GameSaves, PlayerId, RejoinContext, SaveContext, SaveMeta } from "@games/game";
import type { WorldSave } from "@games/realtime";
import {
  charactersIn,
  charId,
  charNumber,
  isCharId,
  isDevice,
  noteCharacter,
  shelveFrom,
  suggestFor,
} from "./characters";
import { dayTicks, reportOf } from "./day";
import { GENERATOR_VERSION } from "./gen";
import { addItem, canTake } from "./inventory";
import { ITEM_IDS, ORE_ITEMS, type Slot, stackSize } from "./items";
import { HOLD_MAPS, isKind, KINDS } from "./kinds";
import { craftTicks } from "./machine";
import { PRICE_MODES, validSide } from "./parse";
import { joinState, splitState } from "./picture";
import { emptyMarket, fixedPrices } from "./prices";
import { recipeOf, recipesFor } from "./recipes";
import { freeSpawn } from "./seats";
import {
  BELT_TICKS_PER_TILE,
  MONEY_MAX,
  PIT_VALUES,
  SMELTER_COAL_TICKS,
  SPLITTER_SLOTS,
  TICK_RATE,
  TUNING,
  WORLD,
} from "./tuning";
import type {
  ArmState,
  BeltTile,
  BotHead,
  Building,
  BuildingKind,
  CharacterHead,
  ChunkDelta,
  Controls,
  CraftGroup,
  DayReport,
  DaySamples,
  Face,
  Head,
  Job,
  MachineState,
  Market,
  MineState,
  Pick as OwnerPick,
  Phase,
  PlayerHead,
  Plays,
  Rot,
  SavedLobby,
  State,
  Upgrades,
  World,
  WorldData,
} from "./types";
import { unstick } from "./unstick";
import { isTool, TOOLS, takeFinished, upgradesOf } from "./upgrades";
import { GAME_VERSION } from "./version";
import { locate } from "./world";
import { dataOf } from "./worldstate";

/** What `toSave` returns: plain JSON (the type lives in the protocol; this package does not import it). */
type Json = ReturnType<GameSaves<unknown>["toSave"]>;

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

/** The most bytes one encoded report may take in a save (a day of heavy churn is about 37 KB). */
const REPORT_BYTES_MAX = 250_000;

// -- pieces of the head and the world ---------------------------------------------------------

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

function craftOf(v: unknown, what: string): PlayerHead["craft"] {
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

/** A player's, bot's or character's iron tools: each is `true` or absent. */
function toolsOf(r: Rec, what: string): Upgrades {
  const out: Upgrades = {};
  for (const tool of TOOLS) {
    if (r[tool] !== undefined) out[tool] = oneOf(r[tool], [true] as const, `${what}.${tool}`);
  }
  return out;
}

function playerOf(v: unknown, side: number, what: string): PlayerHead {
  const r = rec(v, what);
  const p: PlayerHead = {
    x: num(r.x, `${what}.x`, 0, side),
    y: num(r.y, `${what}.y`, 0, side),
    face: oneOf(r.face, [0, 1, 2, 3] as const, `${what}.face`) as Face,
    job: jobOf(r.job, side, `${what}.job`),
    craft: craftOf(r.craft, `${what}.craft`),
  };
  if (r.speed !== undefined) p.speed = oneOf(r.speed, [2, 3] as const, `${what}.speed`);
  Object.assign(p, toolsOf(r, what));
  for (const flag of ["ghost", "instant", "free"] as const) {
    if (r[flag] !== undefined) p[flag] = oneOf(r[flag], [true] as const, `${what}.${flag}`);
  }
  return p;
}

function controlsOf(v: unknown, what: string): Controls {
  const r = rec(v, what);
  return { x: num(r.x, `${what}.x`, -1, 1), y: num(r.y, `${what}.y`, -1, 1) };
}

function botOf(v: unknown, side: number, what: string): BotHead {
  const r = rec(v, what);
  const target = r.target === null ? null : rec(r.target, `${what}.target`);
  return {
    x: num(r.x, `${what}.x`, 0, side),
    y: num(r.y, `${what}.y`, 0, side),
    face: oneOf(r.face, [0, 1, 2, 3] as const, `${what}.face`) as Face,
    controls: controlsOf(r.controls, `${what}.controls`),
    job: jobOf(r.job, side, `${what}.job`),
    target: target
      ? {
          x: int(target.x, `${what}.target.x`, 0, side - 1),
          y: int(target.y, `${what}.target.y`, 0, side - 1),
        }
      : null,
    wander: r.wander === null ? null : controlsOf(r.wander, `${what}.wander`),
    think: int(r.think, `${what}.think`, 0, MONEY_MAX),
    ...toolsOf(r, what),
  };
}

function characterOf(v: unknown, side: number, what: string): CharacterHead {
  const r = rec(v, what);
  if (!isCharId(r.id)) bad(`${what}.id`);
  if (!isDevice(r.lastDevice)) bad(`${what}.lastDevice`);
  return {
    id: r.id as string,
    name: str(r.name, `${what}.name`, TUNING.nameMax),
    x: num(r.x, `${what}.x`, 0, side),
    y: num(r.y, `${what}.y`, 0, side),
    lastDevice: r.lastDevice as string,
    ...toolsOf(r, what),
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

function pickOf(v: unknown, what: string): OwnerPick {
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

/** A machine's record read as data; `checkMachine` then checks it against the kind it belongs to. */
function machineOf(v: unknown, what: string): MachineState {
  const r = rec(v, what);
  const full = stackSize("coal");
  const m: MachineState = {
    in: arr(r.in, `${what}.in`, 3).map((n) => int(n, `${what}.in`, 0, full)),
    out: int(r.out, `${what}.out`, 0, full),
    t: int(r.t, `${what}.t`, 0, MONEY_MAX),
  };
  if (r.r !== undefined) {
    const recipe = recipeOf(r.r);
    if (!recipe) bad(`${what}.r`);
    m.r = recipe?.id;
  }
  if (r.f !== undefined) m.f = int(r.f, `${what}.f`, 0, full);
  if (r.b !== undefined) m.b = int(r.b, `${what}.b`, 0, SMELTER_COAL_TICKS);
  if (r.w !== undefined) m.w = oneOf(r.w, [1] as const, `${what}.w`);
  return m;
}

/** A machine's record against its building: a recipe its kind makes, the slots that recipe has, a craft that can be running. */
function checkMachine(kind: BuildingKind, m: MachineState, what: string): void {
  const works = KINDS[kind].works;
  if (!works) bad(`${what} kind`);
  if (!works?.fuel && (m.f !== undefined || m.b !== undefined)) bad(`${what} fuel`);
  const recipe = m.r === undefined ? undefined : recipesFor(kind).find((x) => x.id === m.r);
  if (m.r !== undefined && !recipe) bad(`${what}.r`);
  if (!recipe) {
    if (m.in.length !== 0 || m.out !== 0 || m.w !== undefined || m.t !== 0) bad(`${what} state`);
    return;
  }
  if (m.in.length !== recipe.fed.length) bad(`${what}.in`);
  if (m.out > stackSize(recipe.output.item)) bad(`${what}.out`);
  // A craft only starts with room for its output, and the output slot only fills by that craft.
  if (m.w !== undefined && m.out + recipe.output.n > stackSize(recipe.output.item)) {
    bad(`${what}.out`);
  }
  if (m.w === undefined ? m.t !== 0 : m.t >= craftTicks(recipe, works?.speed ?? 1))
    bad(`${what}.t`);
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
  const trees = each("trees", (x, w) => oneOf(x, [0, 1, 2] as const, w));
  if (trees) delta.trees = trees;
  // The time a young tree has left is not bound to today's `treeGrowMinutes`: retuning never breaks a save.
  const grow = each("grow", (x, w) => int(x, w, 1, 1_000_000));
  if (grow) delta.grow = grow;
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
  const machine = each("machine", machineOf);
  if (machine) delta.machine = machine;
  // A young tree and its time left come as a pair, and never on a building's origin tile.
  for (const [k, v] of Object.entries(delta.trees ?? {})) {
    if ((v === 2) !== (delta.grow?.[k] !== undefined)) bad(`${what}.trees[${k}] grow`);
    if (v === 2 && delta.b?.[k] !== undefined) bad(`${what}.trees[${k}] building`);
  }
  for (const k of Object.keys(delta.grow ?? {})) {
    if (delta.trees?.[k] !== 2) bad(`${what}.grow[${k}] tree`);
  }
  // A building and the record that holds its state come as a pair; a building sits at its own index.
  for (const [k, building] of Object.entries(delta.b ?? {})) {
    const at = locate(building.x, building.y);
    if (at.key !== `${cx},${cy}` || String(at.index) !== k) bad(`${what}.b[${k}] place`);
    if (delta[KINDS[building.kind].holds]?.[k] === undefined) bad(`${what}.b[${k}] state`);
    const m = delta.machine?.[k];
    if (m && KINDS[building.kind].holds === "machine") {
      checkMachine(building.kind, m, `${what}.machine[${k}]`);
    }
  }
  for (const map of HOLD_MAPS) {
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

/**
 * The save of one tick boundary: the head and the world's data as plain JSON. The waiting slip is
 * not saved (a resumed world sets it). `fresh` marks a lobby seat of a room that may continue a
 * save: it belongs to the room, not to the world.
 */
export function toSave(head: Head, world: World): Json {
  const h = structuredClone(head) as unknown as Rec;
  delete h.waiting;
  for (const play of Object.values(h.plays as Record<string, Rec>)) {
    delete play.fresh;
    delete play.want;
  }
  // Names only for who still needs one: a seat, a waiting pick, a row of today's samples. A player
  // who left and came back under a new id would otherwise grow `names` past what a save takes.
  const keep = new Set<string>([
    ...head.seats,
    ...Object.keys(head.picks),
    ...Object.keys(world.samples.players),
    ...Object.keys(world.samples.cur),
  ]);
  const names: Record<string, unknown> = {};
  for (const [id, name] of Object.entries(head.names)) if (keep.has(id)) names[id] = name;
  h.names = names;
  return { head: h, world: dataOf(world) } as unknown as Json;
}

function parseHead(v: unknown): Head {
  const r = rec(v, "head");
  if (int(r.gen, "gen", 0, 1_000_000) !== GENERATOR_VERSION) bad("generator");
  const s = rec(r.settings, "settings");
  // The size the owner page also checks before Start: a hand-made config cannot bring another map.
  const side = int(s.side, "settings.side", WORLD.minSide, WORLD.maxSide);
  if (!validSide(side)) bad("settings.side");
  const settings: Head["settings"] = {
    side,
    orePlenty: oneOf(s.orePlenty, ["scarce", "normal", "rich"] as const, "settings.orePlenty"),
    difficulty: oneOf(s.difficulty, ["easy", "normal", "hard"] as const, "settings.difficulty"),
    dayMinutes: oneOf(s.dayMinutes, TUNING.dayMinutesChoices, "settings.dayMinutes"),
    priceMode: oneOf(s.priceMode, PRICE_MODES, "settings.priceMode"),
  };

  const namesRec = rec(r.names, "names");
  const names: Head["names"] = {};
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
  const players: Head["players"] = {};
  const plays: Head["plays"] = {};
  for (const id of seatList) {
    players[id] = playerOf(playersRec[id], side, `players[${id}]`);
    plays[id] = playsOf(playsRec[id], `plays[${id}]`);
  }

  const charsRec = rec(r.characters, "characters");
  const characters: Head["characters"] = {};
  for (const id of keys(charsRec, "characters", 256)) {
    const ch = characterOf(charsRec[id], side, `characters[${id}]`);
    if (ch.id !== id) bad("characters id");
    characters[id] = ch;
  }
  // Repair (d332): up to v0.4.0 the lobby's picks reached a Start without a save, which left
  // `nextChar` too low or two seats with one id. `nextChar` goes above every id, and a seat whose
  // id is taken gets a new one. No item moves: a seat's are under the seat, a put-down
  // character's under its id, which it keeps.
  let nextChar = int(r.nextChar, "nextChar", 1, MONEY_MAX);
  for (const id of [...Object.keys(characters), ...Object.values(plays).map((p) => p.c)]) {
    const n = charNumber(id);
    if (n !== null) nextChar = Math.max(nextChar, n + 1);
  }
  const taken = new Set(Object.keys(characters));
  for (const seat of seatList) {
    const play = plays[seat] as Plays;
    if (taken.has(play.c)) play.c = charId(nextChar++);
    taken.add(play.c);
  }

  const picksRec = rec(r.picks, "picks");
  const picks: Head["picks"] = {};
  for (const id of keys(picksRec, "picks", TUNING.picksMax)) {
    const pick = pickOf(picksRec[id], `picks[${id}]`);
    if (seatList.includes(id) || (pick.c !== null && !Object.hasOwn(characters, pick.c))) {
      bad("picks");
    }
    picks[id] = pick;
  }

  const phase: Phase = oneOf(r.phase, ["day", "shift", "over"] as const, "phase");
  const day = int(r.day, "day", 1, MONEY_MAX);
  const pricesRec = rec(r.prices, "prices");
  const prices: Head["prices"] = {};
  for (const item of Object.keys(pricesRec)) {
    prices[oneOf(item, ITEM_IDS, "prices")] = int(pricesRec[item], "prices", 0, MONEY_MAX);
  }
  const votes = arr(r.votes, "votes", TUNING.maxSeats).map((v) => str(v, "votes", 64, 1));
  if (votes.some((v) => !seatList.includes(v)) || new Set(votes).size !== votes.length)
    bad("votes");

  // The last ended day: today's while the day is over, yesterday's while it runs.
  const reportId = int(r.reportId, "reportId", 0, MONEY_MAX);
  if (reportId !== (phase === "day" ? day - 1 : day)) bad("reportId");
  const reportFirst = int(r.reportFirst, "reportFirst", 1, reportId + 1);

  const head: Head = {
    gen: GENERATOR_VERSION,
    seed: int(r.seed, "seed", 0, 4_294_967_295),
    settings,
    seats: seatList,
    players,
    day,
    dayTick: int(r.dayTick, "dayTick", 0, dayTicks(settings.dayMinutes)),
    phase,
    money: int(r.money, "money", 0, MONEY_MAX),
    earned: int(r.earned, "earned", 0, MONEY_MAX),
    quota: int(r.quota, "quota", 0, MONEY_MAX),
    nextDayMinutes: oneOf(r.nextDayMinutes, TUNING.dayMinutesChoices, "nextDayMinutes"),
    ownerWait: oneOf(r.ownerWait, TUNING.ownerWaitChoices, "ownerWait"),
    prices,
    names,
    finished: oneOf(r.finished, [true, false] as const, "finished"),
    votes,
    voters: int(r.voters, "voters", 0, TUNING.maxSeats),
    characters,
    plays,
    picks,
    nextChar,
    reportId,
    reportFirst,
  };
  if (r.rate !== undefined) head.rate = int(r.rate, "rate", 0, TUNING.cheatRateMax);
  if (r.bots !== undefined) {
    const botsRec = rec(r.bots, "bots");
    const bots: Record<string, BotHead> = {};
    for (const id of keys(botsRec, "bots", 8)) {
      if (!/^bot-[1-8]$/.test(id)) bad("bots id");
      bots[id] = botOf(botsRec[id], side, `bots[${id}]`);
    }
    head.bots = bots;
  }
  return head;
}

/** The market: only priced items, sales counts and demand stages 0 to 2. */
function marketOf(v: unknown, what: string): Market {
  const r = rec(v, what);
  const priced = Object.keys(PIT_VALUES);
  const sold: Market["sold"] = {};
  const soldRec = rec(r.sold, `${what}.sold`);
  for (const item of Object.keys(soldRec)) {
    sold[oneOf(item, priced, `${what}.sold`) as keyof Market["sold"]] = int(
      soldRec[item],
      `${what}.sold`,
      0,
      MONEY_MAX,
    );
  }
  const stage: Market["stage"] = {};
  const stageRec = rec(r.stage, `${what}.stage`);
  for (const item of Object.keys(stageRec)) {
    stage[oneOf(item, priced, `${what}.stage`) as keyof Market["stage"]] = oneOf(
      stageRec[item],
      [0, 1, 2] as const,
      `${what}.stage`,
    );
  }
  return { sold, stage };
}

function parseWorld(v: unknown, head: Head): WorldData {
  const r = rec(v, "world");
  const side = head.settings.side;
  if (int(r.seed, "world.seed", 0, 4_294_967_295) !== head.seed) bad("world.seed");
  const s = rec(r.settings, "world.settings");
  if (s.side !== side || s.orePlenty !== head.settings.orePlenty) bad("world.settings");

  const chunksRec = rec(r.chunks, "chunks");
  const chunks: WorldData["chunks"] = {};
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

  const invRec = rec(r.inv, "inv");
  const inv: WorldData["inv"] = {};
  for (const id of keys(invRec, "inv", TUNING.maxSeats + 8)) {
    if (!Object.hasOwn(head.players, id) && !Object.hasOwn(head.bots ?? {}, id)) bad("inv owner");
    inv[id] = slots(invRec[id], `inv[${id}]`, TUNING.inventorySlots);
  }
  const charInvRec = rec(r.charInv, "charInv");
  const charInv: WorldData["charInv"] = {};
  for (const id of keys(charInvRec, "charInv", 256)) {
    if (!Object.hasOwn(head.characters, id)) bad("charInv owner");
    charInv[id] = slots(charInvRec[id], `charInv[${id}]`, TUNING.inventorySlots);
  }

  // Every id from `reportFirst` to `reportId` is kept, whole, and nothing else.
  const reportsRec = rec(r.reports, "reports");
  const reports: WorldData["reports"] = {};
  const wanted = new Set<string>();
  for (let n = head.reportFirst; n <= head.reportId; n++) wanted.add(String(n));
  const have = Object.keys(reportsRec);
  if (have.length !== wanted.size || have.some((k) => !wanted.has(k))) bad("reports");
  for (const k of have) {
    const text = str(reportsRec[k], `reports[${k}]`, REPORT_BYTES_MAX);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      bad(`reports[${k}]`);
    }
    if (!isDayReport(parsed, Number(k))) bad(`reports[${k}]`);
    reports[k] = text;
  }

  return {
    seed: head.seed,
    settings: { side, orePlenty: head.settings.orePlenty },
    chunks,
    nextId: int(r.nextId, "nextId", nextIdMin, MONEY_MAX),
    inv,
    charInv,
    samples: samplesOf(r.samples, head.names, "samples"),
    reports,
    // A save from before the belts had their own clock has none: it starts at 0.
    beltTick: r.beltTick === undefined ? 0 : int(r.beltTick, "beltTick", 0, 2 ** 48),
    market: marketOf(r.market, "market"),
  };
}

/**
 * Builds head and world data from `data`. A world saved in the day waits on the slip until the owner
 * goes on (a room opened from the entry screen); `rejoin` takes the slip down again for the same room.
 */
export function fromSave(data: Json, _ctx: SaveContext): WorldSave<Head> {
  const r = rec(data, "save");
  const head = parseHead(r.head);
  const world = parseWorld(r.world, head);
  for (const p of Object.values(head.players)) unstick(world, p);
  for (const ch of Object.values(head.characters)) unstick(world, ch);
  if (head.phase === "day") head.waiting = true;
  return { head, world: world as unknown as Json };
}

/** The list columns: day, money and who played (units as in the head, d148). */
export function meta(head: Head): SaveMeta {
  return {
    day: head.day,
    money: head.money,
    players: head.seats.map((id) => {
      const device = own(head.plays, id)?.device;
      return { id, name: own(head.names, id) ?? id, ...(device ? { device } : {}) };
    }),
  };
}

interface Spec {
  seat: PlayerId;
  /** keep: the seat's own saved record; take: a character of the world; create: a new one. */
  how: "keep" | "take" | "create" | "wait";
  c: string;
}

/**
 * Same-room recovery (`ctx.mode` "recover": `current` is the room's checkpoint) and Continue
 * ("continue": `current` is the fresh setup state of a new room): the save holds the world,
 * `current` holds who is in the room (spec "rejoin"). Seats follow `current.seats`; a seat plays
 * the character `current` says, with its place and items from the save, or a new one next to the
 * pit. Every other saved character is unassigned. A world holds `TUNING.maxCharacters`: the owner
 * always gets in (an existing character when the world is full); any other seat that would add
 * one beyond it is returned in `refused`, so the core does not seat it.
 */
function rejoinState(
  saved: State,
  current: Head,
  ctx: RejoinContext,
): { state: State; refused: PlayerId[] } {
  const lineage = ctx.mode === "recover";
  // Every character of the saved world, played or not.
  const pool = new Map<string, State["characters"][string]>();
  for (const id of saved.seats) {
    const p = own(saved.players, id);
    const plays = own(saved.plays, id);
    if (p && plays) {
      const ch = shelveFrom(p, p.inv, plays);
      pool.set(ch.id, ch);
    }
  }
  for (const ch of Object.values(saved.characters)) pool.set(ch.id, ch);

  let nextChar = Math.max(saved.nextChar, lineage ? current.nextChar : 1);
  const used = new Set<string>();
  let created = 0;
  const wantOf = (seat: PlayerId): string => {
    const cur = own(current.plays, seat);
    // A lobby seat of a room that continues a save (not the same room) has only its pick.
    if (!cur) return "";
    return !lineage && cur.fresh ? (cur.want ?? "") : cur.c;
  };
  // The owner is decided first and always gets in: a world at its cap gives them an existing
  // character, a free one no other seat asked for by name.
  const ownerSeat: PlayerId | null =
    ctx.owner !== undefined && current.seats.includes(ctx.owner)
      ? ctx.owner
      : (current.seats[0] ?? null);
  const decide = (seat: PlayerId): Spec => {
    const want = wantOf(seat);
    const savedSeat = own(saved.plays, seat);
    if (
      lineage &&
      want !== "" &&
      !used.has(want) &&
      savedSeat?.c === want &&
      own(saved.players, seat)
    ) {
      used.add(want);
      return { seat, how: "keep", c: want };
    }
    if (want !== "" && !used.has(want) && pool.has(want)) {
      used.add(want);
      return { seat, how: "take", c: want };
    }
    // A character the save does not have: one made after it (same lineage, its id is above every
    // saved one), or a lobby character; a lobby or clashing id gets the next real one.
    // The world holds `TUNING.maxCharacters`: a seat that would add one beyond it is refused, a
    // joiner waiting for the owner, who is told the world has no room (`admitReason`).
    // Every saved character is kept.
    if (pool.size + created >= TUNING.maxCharacters) {
      if (seat !== ownerSeat) return { seat, how: "wait", c: "" };
      const asked = new Set(current.seats.filter((s) => s !== seat).map(wantOf));
      const free = [...pool.keys()].filter((id) => !used.has(id));
      const pickFrom = free.filter((id) => !asked.has(id));
      const device = own(current.plays, seat)?.device;
      const best =
        suggestFor(
          (pickFrom.length > 0 ? pickFrom : free).map((id) => pool.get(id) as CharacterHead),
          device,
        ) ?? (pickFrom.length > 0 ? pickFrom : free)[0];
      if (best === undefined) return { seat, how: "wait", c: "" };
      used.add(best);
      return { seat, how: "take", c: best };
    }
    created += 1;
    const n = charNumber(want);
    if (lineage && n !== null && n >= saved.nextChar && !used.has(want)) {
      used.add(want);
      nextChar = Math.max(nextChar, n + 1);
      return { seat, how: "create", c: want };
    }
    const id = `c${nextChar}`;
    nextChar += 1;
    used.add(id);
    return { seat, how: "create", c: id };
  };
  const decided = new Map<PlayerId, Spec>();
  if (ownerSeat !== null) decided.set(ownerSeat, decide(ownerSeat));
  for (const seat of current.seats) if (!decided.has(seat)) decided.set(seat, decide(seat));
  const specs: Spec[] = current.seats.map((seat) => decided.get(seat) as Spec);
  // Seats left out of the round: the core does not seat them, they wait for the owner's let-in.
  const refused = specs.filter((s) => s.how === "wait").map((s) => s.seat);

  const out = structuredClone(saved);
  out.seats = [];
  out.players = {};
  out.plays = {};
  out.characters = {};
  for (const [id, ch] of pool) out.characters[id] = structuredClone(ch);
  out.nextChar = nextChar;
  out.votes = [];
  for (const spec of specs) {
    if (spec.how === "wait") continue;
    const cur = own(current.plays, spec.seat);
    const device = cur?.device ?? "";
    const name = own(current.names, spec.seat) ?? own(saved.names, spec.seat) ?? spec.seat;
    if (spec.how === "keep") {
      const was = own(saved.plays, spec.seat) as Plays;
      out.players[spec.seat] = structuredClone(
        own(saved.players, spec.seat) as State["players"][string],
      );
      out.plays[spec.seat] = { c: was.c, name: was.name, device: device || was.device };
      delete out.characters[spec.c];
    } else if (spec.how === "take") {
      const ch = out.characters[spec.c] as State["characters"][string];
      out.players[spec.seat] = {
        x: ch.x,
        y: ch.y,
        face: 0,
        inv: ch.inv,
        job: null,
        craft: [],
        ...upgradesOf(ch),
      };
      out.plays[spec.seat] = { c: ch.id, name: ch.name, device: device || ch.lastDevice };
      delete out.characters[spec.c];
    } else {
      const at = freeSpawn(out, out);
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
  // A character taken up again has no ghost flag any more, wherever it was left.
  for (const p of Object.values(out.players)) unstick(out, p);
  out.votes = saved.votes.filter((v) => out.seats.includes(v));
  out.voters = out.seats.length;
  out.ownerWait = current.ownerWait;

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

/** `rejoinState` over a save: the world's data goes through the legacy full shape and back. */
export function rejoin(
  saved: WorldSave<Head>,
  current: Head,
  ctx: RejoinContext,
): { state: WorldSave<Head>; refused: PlayerId[] } {
  const data = saved.world as unknown as WorldData;
  const { state: out, refused } = rejoinState(joinState(saved.head, data), current, ctx);
  const split = splitState(out, {
    reportId: saved.head.reportId,
    reportFirst: saved.head.reportFirst,
  });
  split.world.reports = structuredClone(data.reports);
  // The belts' clock goes on from the save (a legacy `State` has none).
  split.world.beltTick = data.beltTick;
  return { state: { head: split.head, world: split.world as unknown as Json }, refused };
}

const emptyInv = (): Slot[] => Array.from({ length: TUNING.inventorySlots }, () => null);

// -- reports ----------------------------------------------------------------------------------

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
 * The host store of a 2B save: only `day:<n>` keys (1 to 6 digits, no leading zero) of days that
 * are over (`n` below the state's day), each a whole `DayReport`; at most 1,000 of them (spec
 * "Security"). Mine or Die keeps nothing there any more; `migrate` moves what a 2B save has into
 * the world.
 */
export function checkKept(kept: Record<string, unknown>, m: SaveMeta): boolean {
  const names = Object.keys(kept);
  if (names.length > 1000) return false;
  for (const k of names) {
    const match = KEPT_KEY.exec(k);
    if (!match) return false;
    const n = Number(match[1]);
    if (n >= m.day) return false;
    const report = kept[k];
    if (!isDayReport(report, n) || jsonBytes(report) > REPORT_BYTES_MAX) return false;
  }
  return true;
}

/**
 * 16 to 17 (3A): the world has a price mode (fixed) and a market with no sales. The day's price
 * list becomes the whole fixed list: a list saved mid-day has only the eight old items, and the
 * new ones would sell for nothing.
 */
function migrate16(data: Json): Json {
  const save = structuredClone(data) as unknown as { head: Head; world: WorldData };
  save.head.settings.priceMode = "fixed";
  save.head.prices = fixedPrices();
  save.world.market = emptyMarket();
  return save as unknown as Json;
}

/**
 * A character's iron tools out of its slots and queue (18 to 19, d348). A tool in a slot becomes the
 * upgrade and frees the slot. Each spare gives back its ingredients where they all fit, else stays as
 * an item. Of a queued tool one craft stays, none when the tool is owned; the ingredients held for
 * the others go back where they fit, else the queue keeps them and makes spares.
 */
function upgradeTools(who: Upgrades & { craft?: CraftGroup[] }, inv: Slot[]): void {
  for (const tool of TOOLS) {
    const recipe = recipeOf(tool);
    let at = inv.findIndex((s) => s?.item === tool);
    if (at < 0 || !recipe) continue;
    who[tool] = true;
    inv[at] = null;
    for (at = inv.length - 1; at >= 0; at--) {
      if (inv[at]?.item !== tool) continue;
      inv[at] = null;
      if (canTake(inv, recipe.inputs)) for (const i of recipe.inputs) addItem(inv, i.item, i.n);
      else inv[at] = { item: tool, n: 1 };
    }
  }
  if (!who.craft) return;
  takeFinished(who as Upgrades & { craft: CraftGroup[] });
  const queued = new Set<string>();
  const queue: CraftGroup[] = [];
  for (const g of who.craft) {
    const recipe = recipeOf(g.recipe);
    let group = g;
    if (recipe && isTool(recipe.output.item)) {
      const wanted = who[recipe.output.item] || queued.has(g.recipe) ? 0 : 1;
      queued.add(g.recipe);
      const held = recipe.inputs.map((input, i) => Math.min(g.held[i] ?? 0, wanted * input.n));
      const back = recipe.inputs.map((input, i) => ({
        item: input.item,
        n: (g.held[i] ?? 0) - (held[i] ?? 0),
      }));
      if (g.n > wanted && canTake(inv, back)) {
        for (const s of back) addItem(inv, s.item, s.n);
        if (wanted === 0) continue;
        group = { ...g, n: wanted, held };
      }
    }
    const last = queue[queue.length - 1];
    if (last && last.recipe === group.recipe) {
      last.n += group.n;
      last.held = last.held.map((h, i) => h + (group.held[i] ?? 0));
    } else queue.push(group);
  }
  who.craft = queue;
}

/** 18 to 19: every character's and bot's tools become upgrades. Tools in buildings stay items. */
function migrate18(data: Json): Json {
  const save = structuredClone(data) as unknown as { head: Head; world: WorldData };
  const { head, world } = save;
  const of = <T>(record: Record<string, T>, id: string): T | undefined => own(record, id);
  for (const [id, p] of [...Object.entries(head.players), ...Object.entries(head.bots ?? {})]) {
    const inv = of(world.inv, id);
    if (inv) upgradeTools(p, inv);
  }
  for (const [id, ch] of Object.entries(head.characters)) {
    const inv = of(world.charInv, id);
    if (inv) upgradeTools(ch, inv);
  }
  return save as unknown as Json;
}

/**
 * Brings a save of version `from` to `from + 1`. 18 to 19: `migrate18`. 17 to 18: as it is. 16 to 17: `migrate16`. 15 to 16 (2C): the one state of 2B becomes head
 * plus world. Its kept reports (the envelope's `kept`, each already one whole `DayReport`) move
 * into the world as they are; a save taken in "shift" or "over" also builds that day's report from
 * its samples. `reportId` is the last ended day; `reportFirst` the first day with a report: the
 * lowest kept day, else `reportId` when this save's day has ended, else `reportId` + 1 (an empty
 * range: a mid-day save has no report of the running day).
 */
export function migrate(data: Json, from: number, kept?: Record<string, Json>): Json {
  if (from === 16) return migrate16(data);
  // 17 to 18 (3B): nothing changes. `grow` is optional and an old `trees` holds 0 or 1.
  if (from === 17) return data;
  if (from === 18) return migrate18(data);
  if (from !== 15) return data;
  const old = data as unknown as State;
  const ended = old.phase !== "day";
  const reportId = ended ? old.day : old.day - 1;
  const reports: Record<string, string> = {};
  let lowest: number | null = null;
  for (const [k, report] of Object.entries(kept ?? {})) {
    const match = KEPT_KEY.exec(k);
    if (!match) continue;
    const n = Number(match[1]);
    // A day that has not ended has no report: `checkKept` refuses it against the state's day.
    if (n > reportId) continue;
    reports[String(n)] = JSON.stringify(report);
    lowest = lowest === null ? n : Math.min(lowest, n);
  }
  const reportFirst = lowest ?? (ended ? reportId : reportId + 1);
  const { head, world } = splitState(old, { reportId, reportFirst });
  // A 2B state has no market (and a version 16 world none): `migrate16` makes it.
  delete (world as Partial<WorldData>).market;
  if (ended) reports[String(reportId)] = JSON.stringify(reportOf(head, world));
  world.reports = reports;
  delete head.waiting;
  return { head, world } as unknown as Json;
}

/**
 * What a Continue lobby shows of a saved world: its characters for the pick before the room starts
 * (played ones first) and what it was made with, which the lobby cannot change (3A, d130).
 */
export function lobbyOfSave(data: Json): SavedLobby {
  const { head, world } = fromSave(data, { gameVersion: GAME_VERSION });
  const { side, orePlenty, difficulty, priceMode } = head.settings;
  // The length of a day can change at the end of one, so it is the one of the next.
  const dayMinutes = head.nextDayMinutes;
  return {
    characters: charactersIn(joinState(head, world as unknown as WorldData)),
    made: { seed: head.seed, side, orePlenty, difficulty, priceMode, dayMinutes },
  };
}

/** The save hooks of the game's `world` definition. */
export const saves = {
  toSave,
  fromSave,
  meta,
  migrate,
  rejoin,
  checkKept: checkKept as (kept: Record<string, Json>, meta: SaveMeta) => boolean,
  supportsGenerator: (version: number) => version === GENERATOR_VERSION,
};
