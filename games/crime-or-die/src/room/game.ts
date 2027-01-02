/**
 * Crime or Die as a game for a room: 1 to 8 players in one city. The owner's device runs that city in a
 * worker (`city.ts`); every player moves their own character. See docs/crime-or-die/into-the-game.md.
 */
import type { SaveContext } from "@games/game";
import { defineRealtimeGame, type TickInput, type WorldSave } from "@games/realtime";
import { makeCity } from "../map/generate";
import { fromQuery, isNewer, isOurs, makerName, renewed, toQuery } from "../map/link";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";
import { CARRIES, LATE } from "../people/arms";
import { homesOf } from "../play/homes";
import { STRENGTHS } from "../play/law";
import { quotaOf } from "../play/quota";
import { isDay, isWaiting, madeIt } from "../play/run";
import { DAYS } from "../play/systems";
import type { Day } from "../play/theday";
import { BREAKS } from "../shops/pieces";
import { doAction, parseAction } from "./acts";
import { USUAL_WAIT, WAITS } from "./acts/rules";
import { count, isBag, num, oneOf, text } from "./checks";
import { type Dice, seedOf, slowly, tomorrow } from "./cities";
import { LiveCity, POCKET } from "./city";
import { hourAt, momentAt, TICK } from "./clock";
import {
  type Config,
  chosenFor,
  LONGEST_SEED,
  MODE_NAMES,
  newSettings,
  settingsOf,
  tidyConfig,
} from "./config";
import type { Action, Gone, Head } from "./head";
import { Leavers } from "./leavers";
import { opens, takeReady } from "./levels";
import { keepsNews, pathNews } from "./pathnews";
import type { Tick } from "./roundpart";
import {
  dayBreaks,
  duskFalls,
  hearsPart,
  type Memories,
  newMemories,
  newParts,
  partsStep,
  partsTell,
  readParts,
  reseated,
  roundOpens,
  travelled,
} from "./roundparts";
import {
  bank,
  better,
  type Member,
  MORNING,
  newRun,
  readRun,
  reseat,
  say,
  spend,
  step as timePasses,
} from "./run";
import { paint, readWorld, type SavedWorld, type Took } from "./saved";
import { Standers } from "./standers";
import { TELLS } from "./tells";
import {
  type Controls,
  NEUTRAL,
  packSeats,
  parseControls,
  type Snapshot,
  type TownEvent,
  type Whereabouts,
} from "./wire";

export const MOST_PLAYERS = 8;
type Json = WorldSave<unknown>["world"];

/** The hour a round begins for who roams free. */
const BEGINS = 9;
/** Bytes of small things that are gone in one piece for a player who comes in later. */
const PIECE = 5000;

/** What somebody wears who bought nothing. */
const PLAIN = { top: null, hair: null, legs: null } as const;

function readHead(raw: unknown): Head {
  if (!isBag(raw) || !isBag(raw.players)) throw new Error("no head");
  const players: Head["players"] = {};
  const maybe = (v: unknown) => (v === null ? null : paint(v));
  for (const [id, p] of Object.entries(raw.players)) {
    if (!isBag(p)) throw new Error("bad player");
    // Of before there were trousers for sale: they have their own on.
    const { legs = null } = p;
    const looks = { top: maybe(p.top), hair: maybe(p.hair), legs: maybe(legs) };
    players[text(id, 80)] = { name: text(p.name, 64), money: num(p.money), ...looks };
  }
  // A save of before there was a choice: it was on.
  const { friendly = true } = raw;
  if (typeof friendly !== "boolean") throw new Error("bad rule");
  const { later = 0, sky = null } = raw;
  const mood = { later: num(later), sky: sky === null ? null : text(sky, 24) };
  const map = { map: text(raw.map, 20_000), code: text(raw.code, 12), start: num(raw.start) };
  // Nor were there days. Then they roam free. Where everybody begins the city says again.
  const run = raw.run ? readRun(raw.run) : null;
  const dice = readDice(raw.dice ?? null);
  // Nor police, and everybody carried as much.
  const police = oneOf(STRENGTHS, raw.police ?? "normal");
  const ammo = oneOf(CARRIES, raw.ammo ?? "normal");
  const breaks = oneOf(BREAKS, raw.breaks ?? "walls");
  const wait = oneOf(WAITS, raw.wait ?? USUAL_WAIT);
  const rules = { friendly, wait, police, ammo, breaks };
  const own = { run, ...readParts(raw), players };
  return { ...map, ...mood, ...rules, since: 0, home: null, dice, ...own };
}
function readDice(raw: unknown): Dice | null {
  if (raw === null) return null;
  if (!isBag(raw)) throw new Error("bad dice");
  const nr = count(raw.nr, 1e6);
  if (nr < 1) throw new Error("no such city");
  return { seed: text(raw.seed, LONGEST_SEED), nr };
}

/** The city that the next Start is in. Who roams free is in another one every time. */
const coming = (head: Head): Dice | null =>
  tomorrow(head) ?? (head.run || !head.dice ? head.dice : { ...head.dice, nr: head.dice.nr + 1 });

/** What the lobby shows of a saved game: its name there, and the settings it keeps. */
export interface SavedLobby extends Omit<Config, "goesOn"> {
  name: string;
}
/** Undefined for a save that does not open: then the runtime says so. */
export function lobbyOf(data: unknown): SavedLobby | undefined {
  try {
    const head = readHead((data as { head: unknown }).head);
    const { run, friendly, police, ammo, breaks, map } = head;
    const { difficulty, growth, minutes } = tidyConfig(run?.rules);
    const mode = run ? "quota" : "roam";
    const name = MODE_NAMES[mode] + (run ? `, day ${run.day}` : "");
    // An older one of these maps still has the name of that map.
    const link = fromQuery(map);
    const city = chosenFor(renewed(link));
    // With Random the lobby shows the city they are about to go to.
    const next = coming(head);
    if (next) city.seed = seedOf(next);
    const random = next !== null;
    const rules = { friendly, police, ammo, breaks, difficulty, growth, minutes };
    const madeIn = isOurs(link.maker) ? "" : makerName(link.maker);
    return { name, mode, ...rules, ...city, random, madeIn };
  } catch {
    return undefined;
  }
}

/**
 * A save on its way to the city. `again`: another round of who roams free, so everybody comes in again. `moved`: and in
 * another city, so only the players come along. `fresh`: another release made its city. So nothing of its streets comes along either, but
 * the day and the clock go on. It is the head as it was in the save.
 */
interface Loaded {
  head: Head;
  world: SavedWorld;
  again?: boolean;
  moved?: boolean;
  fresh?: Head | null;
}

/** The map of a city, for every other device. */
const linkOf = ({ settings }: LiveCity) => toQuery(settings, { changedOnly: true });

/** What only the owner's device has, next to the city: whether it began, and where everybody is. */
interface Own {
  ready: boolean;
  seats: string;
  /** The owner does not want to wait for who is not ready. */
  forced: boolean;
  /** The city of tomorrow, while it is made. */
  next: { settings: Settings; parts: Generator<undefined, City> } | null;
  /** How many of the small things that are gone everybody heard of. */
  told: number;
  /** Who went out of the safehouse this morning. */
  leavers: Leavers;
  /** Who stands on NEXT DAY by day, to end it early. */
  standers: Standers;
}
/** And beside that what the parts of the head remember. */
export type Scratch = Own & Memories;
/** The compiler says here which name of a part is taken already: as one that is missing in `{}`. */
const withMemories = (own: Own, _taken: Record<keyof Own & keyof Memories, never>): Scratch => ({
  ...own,
  ...newMemories(),
});

/** Tells everybody what went since the last time, however it went. */
function tells(scratch: Scratch, { world: { log }, emit }: Tick) {
  const { told } = scratch;
  if (log.length <= told) return;
  const keys = log.slice(told).flatMap(([n, x, y]) => [n, fine(x), fine(y)]);
  scratch.told = log.length;
  emit({ k: "took", at: told, keys: keys.map(String) });
}
/** Tells everybody which city they are in now. */
function here(head: Head, ctx: Tick) {
  const { world: city, tick } = ctx;
  const start = city.time - (tick - 1) * TICK;
  const { dice } = head;
  const made = { map: linkOf(city), code: city.city.code, start, since: tick, dice };
  const all: Whereabouts = { ...made, home: { ...city.home } };
  Object.assign(head, all);
  ctx.emit({ k: "city", ...all });
}
/**
 * With Random the team wakes up in another city. It is made while they look at how the day went, a part every tick, so
 * the owner's device goes on. Nobody can be ready before it is there.
 */
function travel(head: Head, scratch: Scratch, ctx: Tick) {
  const dice = tomorrow(head);
  if (!dice) return;
  if (!scratch.next) {
    const settings = { ...ctx.world.settings, seed: seedOf(dice) };
    scratch.next = { settings, parts: slowly(settings) };
  }
  const { settings, parts } = scratch.next;
  const { done, value } = parts.next();
  if (!done) return;
  scratch.next = null;
  ctx.world.move(value, settings);
  scratch.told = 0;
  head.dice = dice;
  if (head.run) head.run.place = 0;
  here(head, ctx);
}
/** What the town hears of this day. `many`: how many players are in the city already. */
function dayOf({ run }: Head, many: number, { random }: Tick): Day {
  const first = (crew: number) => quotaOf(1, crew, tidyConfig({}));
  return {
    ...{ nr: run?.day ?? null, quota: run?.quota ?? null },
    asks: run?.quota ?? first(Math.max(1, many)),
    alone: run ? quotaOf(run.day, 1, run.rules) : first(1),
    isOn: isDay(run),
    first,
    throws: (sides) => random.int(sides),
  };
}
/** Hours that the morning may go on before it is put back, while everybody is still in the safehouse. */
const SLACK = 0.1;
/** The days and the quota, after everything that happened in the city this time. */
function turn(head: Head, scratch: Scratch, inputs: readonly TickInput<Controls>[], ctx: Tick) {
  const { run } = head;
  const { world: city } = ctx;
  const [tellers, bought] = [city.tellers.splice(0), city.bought.splice(0)];
  let news = false;
  for (const { by, id, step } of city.wishes.splice(0)) {
    const who = city.guests.get(by);
    if (who && better(run, who, id, step)) news = true;
  }
  city.town.shared = run?.ups ?? null;
  if (!run) return;
  const team = ctx.seats.flatMap((id): Member[] => {
    const v = city.guests.get(id);
    const here = inputs.find((i) => i.player === id)?.connected === true;
    const name = head.players[id]?.name ?? "";
    const heat = v?.law.heat ?? 0;
    const out = isWaiting(run) && scratch.leavers.look(id, city.isInDen(id));
    return v ? [{ id, name, here, arrived: v.pose !== null, out, heat, has: v }] : [];
  });
  for (const id of tellers) {
    const who = team.find((m) => m.id === id);
    const much = who ? bank(run, who) : 0;
    if (much === 0) continue;
    news = true;
    ctx.emit({ k: "banked", by: id, much });
  }
  for (const much of bought) spend(run, much);
  news ||= bought.length > 0;
  const { phase } = run;
  const waited = isWaiting(run);
  // At night whoever stands at the spot for it is ready (row 397). Not before the city of tomorrow is there.
  for (const { id, here } of phase === "night" ? team : []) {
    const at = city.isAtGo(id);
    const on = at === true && here && !tomorrow(head);
    if (at === null || on === run.yes.includes(id)) continue;
    say(run, id, on);
    news = true;
  }
  // By day the same spot ends it early, once the quota is there (feedback 278). Then they have to stand still on it.
  if (phase !== "day" || waited || !madeIt(run)) scratch.standers.clear();
  else {
    for (const { id, here } of team) {
      const hero = here && city.isAtGo(id) ? city.guests.get(id)?.hero : null;
      const says = scratch.standers.look(id, hero ?? null, city.time);
      if (says === null || says === run.yes.includes(id)) continue;
      say(run, id, says);
      news = true;
    }
  }
  const homes = homesOf(city.city).length;
  const terms = { forced: scratch.forced, homes, inside: city.hasDens, owner: ctx.owner };
  const what = timePasses(run, city.time, team, terms);
  scratch.forced = false;
  if (what === "dawn") {
    scratch.leavers.clear();
    city.place = run.place;
    city.dawn();
    scratch.told = 0;
    here(head, ctx);
    dayBreaks(head, ctx);
  }
  if (run.phase === "night" && phase === "day") {
    city.rests();
    duskFalls(head, ctx);
  }
  if (run.phase === "day" && (phase !== "day" || waited)) {
    // It is morning now, however late it was. Only the clock goes ahead. As long as nobody goes out it stays that early, and it is
    // put back every time it went on a bit.
    const own = hourAt(city.settings, city.time);
    const late = (((own + head.later - MORNING) % 24) + 24) % 24;
    if (phase !== "day" || !isWaiting(run) || late > SLACK) {
      head.later = (MORNING - own + 24) % 24;
      ctx.emit({ k: "mood", later: head.later, sky: head.sky });
    }
  }
  if (news || what !== "none") ctx.emit({ k: "run", run });
}

export const game = defineRealtimeGame<
  Head,
  Controls,
  Action,
  Config,
  Snapshot,
  TownEvent,
  Scratch,
  LiveCity,
  Gone
>({
  id: "crime-or-die",
  // Everybody in a room has the same one. It is 2 since links say which release made a map: a page of before that cannot read those, and
  // would wait for ever. Nothing in a save changed with it, so there is no `migrate`.
  version: 2,
  minPlayers: 1,
  maxPlayers: MOST_PLAYERS,
  defaultConfig: tidyConfig(undefined),
  validateConfig: tidyConfig,
  owner: "fixed",
  ownerWaitMs: (_config, head) => (head?.wait ?? USUAL_WAIT) * 60_000,
  lateJoin: true,
  approveJoiners: () => true,
  neutralControls: NEUTRAL,
  parseControls,
  parseAction,

  setup({ players, config, random }) {
    // These dice are not those of the world, so what the seed becomes is not known here.
    const settings = settingsOf(config, () => 0);
    const { difficulty, growth, minutes, mode } = config;
    // In the morning, and a bit later every time, so the traffic is not the same in every round.
    const start = momentAt(settings, BEGINS) + random.int(60);
    const quota = mode === "quota";
    const head: Head = {
      ...{ map: "", code: "", start, since: 0, home: null },
      // Its seed too is known once the city is there.
      dice: config.random ? { seed: "", nr: 1 } : null,
      friendly: config.friendly,
      wait: USUAL_WAIT,
      police: config.police,
      ammo: config.ammo,
      breaks: config.breaks,
      later: 0,
      sky: null,
      run: quota ? newRun({ difficulty, growth, minutes }, start, players.length) : null,
      ...newParts(),
      players: {},
    };
    for (const p of players) {
      head.players[p.id] = { name: p.name, money: quota ? 0 : POCKET, ...PLAIN };
    }
    return head;
  },
  createScratch: () =>
    withMemories(
      {
        ...{ ready: false, seats: "", forced: false },
        ...{ next: null, told: 0, leavers: new Leavers(), standers: new Standers() },
      },
      {},
    ),

  tick(head, scratch, inputs, ctx) {
    const city = ctx.world;
    if (!scratch.ready) {
      scratch.ready = true;
      // What was gone in a save already, the pages get as one list.
      scratch.told = city.log.length;
      // A round that goes on from a save has its own clock already.
      if (city.time < 0) city.time = head.start;
      const { dice } = head;
      if (dice?.seed === "") {
        head.dice = { ...dice, seed: String(city.settings.seed).slice(0, LONGEST_SEED) };
      }
      // Another city can have fewer safehouses. Also at night: when nobody says where the next day begins, it is there again.
      if (head.run && !homesOf(city.city)[head.run.place]) head.run.place = 0;
      roundOpens(head, city);
      // In the middle of a day the cars of the team stand before the door again, as in the morning. Who roams free takes them out themselves,
      // once they said where they come in.
      if (city.fresh && head.run && isDay(head.run)) dayBreaks(head, ctx);
      city.fresh = null;
      if (head.run) city.pocket = 0;
      // With one place to begin at there is nothing to say.
      else city.asks = homesOf(city.city).length > 1;
      here(head, ctx);
      city.dressed = (id, looks) => {
        const p = head.players[id];
        if (!p) return;
        Object.assign(p, looks);
        city.town.events.push({ k: "who", id, p: { name: p.name, ...looks } });
      };
    }
    travel(head, scratch, ctx);
    city.police = head.police;
    city.mood = head;
    for (const tell of TELLS) tell(city.town, head);
    const day = dayOf(head, city.guests.size, ctx);
    for (const tell of DAYS) tell(city.town, day);
    partsTell(city.town, head);
    for (const id of ctx.seats) city.join(id);
    const nr = head.dice?.nr ?? 1;
    city.step(
      inputs.map(({ player, controls, fresh }) => ({
        id: player,
        // Without news from a device its player stands still where they were. News from a device that still is in the
        // city of yesterday says nothing about this one.
        controls: fresh === false || (controls.city ?? 1) !== nr ? null : controls,
      })),
    );
    for (const id of ctx.seats) {
      const [p, v] = [head.players[id], city.guests.get(id)];
      if (p && v) p.money = v.money;
    }
    tells(scratch, ctx);
    for (const e of city.town.events.splice(0)) ctx.emit(e);
    turn(head, scratch, inputs, ctx);
    partsStep(head, ctx, scratch);
    // Cars of the team and wanted cars just took the place of parked ones.
    tells(scratch, ctx);
    city.seats = ctx.seats;
    scratch.seats = packSeats(ctx.seats.map((id) => city.seen(id)));
  },
  action: (head, scratch, who, action, ctx) => doAction(head, who, action, ctx, scratch),
  playerJoined(head, _scratch, { id, name }, ctx) {
    const old = head.players[id];
    const kept = ctx.world.gone.get(id);
    const money = kept?.money ?? old?.money ?? ctx.world.pocket;
    const { top, hair, legs } = old ?? PLAIN;
    head.players[id] = { name, money, top, hair, legs };
    const who = ctx.world.join(id);
    // The others had some days to find one already.
    if (!old && !kept && (head.run?.day ?? 1) > 1) who.gear = LATE;
    ctx.emit({ k: "who", id, p: { name, top, hair, legs } });
  },
  playerGone(head, _scratch, id, ctx) {
    ctx.world.leave(id);
    // Whoever leaves in the middle of a day leaves their cash behind (row 84).
    const kept = ctx.world.gone.get(id);
    if (head.run && kept) kept.money = 0;
    ctx.emit({ k: "left", id });
  },
  // Also after a missed quota everybody looks at the end for as long as they like: the owner ends the round.
  result: () => null,
  // For everybody only where the players are. What is round each of them goes with `near`.
  snapshot: (_head, scratch) => ({ p: scratch.seats }),
  applyEvent(head, e) {
    if (hearsPart(head, e)) return;
    if (e.k === "city") {
      const { map, code, start, since, home, dice } = e;
      Object.assign(head, { map, code, start, since, home, dice });
    } else if (e.k === "run") head.run = e.run;
    else if (e.k === "rules") Object.assign(head, { friendly: e.friendly, wait: e.wait });
    else if (e.k === "mood") Object.assign(head, { later: e.later, sky: e.sky });
    else if (e.k === "who") {
      head.players[e.id] = { money: POCKET, ...head.players[e.id], ...e.p };
    }
  },

  world: {
    create({ config, seed, save }) {
      const saved = save as unknown as Loaded | null;
      if (!saved) {
        // `keptcity.ts` looks for the file of this city before this, so both have to take the same settings.
        const settings = newSettings(config, seed);
        return new LiveCity(takeReady(settings) ?? makeCity(settings), settings, -1);
      }
      const { settings } = fromQuery(saved.head.map);
      const { world, again, moved, fresh } = saved;
      const own = takeReady(settings) ?? makeCity(settings);
      const city = new LiveCity(own, settings, moved ? -1 : world.time);
      if (!moved && !fresh) city.load(world);
      // The day goes on from where the team began it. In another city they come in there at night too, because nobody stands anywhere yet.
      const { run } = saved.head;
      if (run && (fresh || run.phase === "day")) city.begins(run.place);
      if (again || fresh) city.arrive(world.kept);
      if (fresh) city.fresh = { head: fresh, world };
      return city;
    },
    near: (city, _head, id) => city.message(id),
    area(city, _head, id, _controls, budget) {
      const v = city.guests.get(id);
      if (!v) return [];
      // First what is cut round them on a land: that they see at once. It also has to begin before the list does, because a page that waits
      // for the list of another city does not look at either of them until then.
      const paths = pathNews(city, v, budget);
      const out: Json[] = [...paths];
      let room = paths.length > 0 ? budget - JSON.stringify(paths).length : budget;
      const of = city.log.length;
      if (v.sent < 0) {
        v.sent = 0;
        // That nothing is gone they have to know too: before a save was loaded that could be different.
        if (of === 0) out.push({ at: 0, of, keys: [] });
      }
      while (v.sent < of && room > 0) {
        const at = v.sent;
        const keys: string[] = [];
        let bytes = 0;
        while (v.sent < of && bytes < PIECE) {
          const [name, x, y] = city.log[v.sent++] as Took;
          keys.push(name, String(fine(x)), String(fine(y)));
          bytes += name.length + 26;
        }
        out.push({ at, of, keys });
        room -= bytes;
      }
      return out;
    },
    // A release has no cheats, so there a save goes on without what they did to the sky.
    withoutTools(head) {
      head.sky = null;
      // With days the clock was put ahead by the rules: every one of them begins in the morning.
      if (!head.run) head.later = 0;
    },
    areaAck() {},
    areaReset(city, id) {
      const v = city.guests.get(id);
      if (v) [v.sent, v.paths] = [-1, null];
    },
    toSave(head, city) {
      const { later, sky } = head;
      // Before the first tick in another release it is still the save that they came with, without what a cheat did when this one has none.
      if (city.fresh) {
        const was = { head: { ...city.fresh.head, later, sky }, world: city.fresh.world };
        return JSON.parse(JSON.stringify(was));
      }
      // Also before the first tick, when the head does not know the map yet. What is undefined goes into no save.
      const own = { ...head, map: linkOf(city), code: city.city.code, madeIn: undefined };
      return JSON.parse(JSON.stringify({ head: own, world: city.save() }));
    },
    fromSave(data: Json, _ctx: SaveContext): WorldSave<Head> {
      if (!isBag(data)) throw new Error("no save");
      const [head, world] = [readHead(data.head), readWorld(data.world)];
      // The envelope has the number too, but not always. And from 19 on the number does not say which release it was.
      const { maker } = fromQuery(head.map);
      if (!opens(maker.generator) || isNewer(maker)) throw new Error("no such map maker");
      return { head, world: { head, world } as unknown as Json };
    },
    meta({ players, run }) {
      const all = Object.entries(players);
      // What is in the bank is what counts. Who roams free has no bank and no days.
      const money = run ? run.total : all.reduce((sum, [, p]) => sum + p.money, 0);
      const own = { day: run?.day ?? 0, mode: MODE_NAMES[run ? "quota" : "roam"] };
      return { ...own, money, players: all.map(([id, { name }]) => ({ id, name })) };
    },
    rejoin(saved, current, { mode }) {
      const world = saved.world as unknown as Loaded;
      const players: Head["players"] = {};
      /** Who sits on another seat now. */
      const seats = new Map<string, string>();
      for (const [id, p] of Object.entries(current.players)) {
        // The same seat, or else somebody with the same name.
        const [was] =
          Object.entries(saved.head.players).find(([o]) => o === id) ??
          Object.entries(saved.head.players).find(([, o]) => o.name === p.name) ??
          [];
        const old = was === undefined ? undefined : saved.head.players[was];
        players[id] = { ...(old ?? p), name: p.name };
        const place = was === undefined ? undefined : world.world.kept[was];
        if (place) world.world.kept[id] = place;
        if (was !== undefined) seats.set(was, id);
      }
      const run = saved.head.run && reseat(saved.head.run, seats);
      const { dice } = saved.head;
      // Who roams free comes in again at every Start, and with Random in another city. After a reload they go on where
      // they were.
      const again = run === null && mode === "continue";
      const moved = again && dice !== null;
      const head: Head = { ...saved.head, run, ...reseated(saved.head, seats), players };
      const link = fromQuery(head.map);
      if (!isOurs(link.maker)) head.madeIn = makerName(link.maker);
      if (moved) {
        head.dice = { ...dice, nr: dice.nr + 1 };
        const settings = { ...renewed(link), seed: seedOf(head.dice) };
        Object.assign(head, { map: toQuery(settings, { changedOnly: true }), code: "" });
        Object.assign(head, { start: current.start, later: 0, sky: null, ...travelled(head) });
      }
      // Another release makes another city of the same settings, so nothing in the save would be where it was. It takes what that link says:
      // what its map maker did not have yet stays away.
      const fresh = moved || isOurs(link.maker) ? null : saved.head;
      if (fresh) {
        Object.assign(head, { map: toQuery(link.settings, { changedOnly: true }), code: "" });
        Object.assign(head, travelled(head));
      }
      const next: Loaded = { head, world: world.world, again, moved, fresh };
      return { state: { head, world: next as unknown as Json }, refused: [] };
    },
    // Only for the saves of long ago. Another release is another city, and then a world opens in that one: see `fresh`.
    supportsGenerator: opens,
    cache: {
      create: () => ({ list: [], whole: false, paths: [] }),
      apply(cache, d) {
        const paths = keepsNews(cache.paths, d);
        if (paths) {
          cache.paths = paths;
          return true;
        }
        if (!isBag(d) || !Array.isArray(d.keys)) return false;
        const { at, of, keys } = d;
        const list: Took[] = at === 0 ? [] : (cache.list as Took[]);
        if (at !== list.length) return false;
        for (let i = 0; i + 2 < keys.length; i += 3) {
          list.push([String(keys[i]), Number(keys[i + 1]), Number(keys[i + 2])]);
        }
        Object.assign(cache, { list, whole: list.length >= Number(of) });
        return true;
      },
      reset() {},
      news: () => null,
    },
  },
});

const fine = (v: number) => Math.round(v * 10) / 10;
