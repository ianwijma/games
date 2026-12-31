/**
 * Crime or Die as a game for a room: 1 to 8 players in one city. The owner's device runs that city in a
 * worker (`city.ts`); every player moves their own character. See docs/crime-or-die/into-the-game.md.
 */
import { createRandom, GameError, type SaveContext } from "@games/game";
import {
  defineRealtimeGame,
  type RealtimeContext,
  type TickInput,
  type WorldSave,
} from "@games/realtime";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { drivable } from "../map/farislands";
import { makeCity } from "../map/generate";
import { fromQuery, renewed, toQuery } from "../map/link";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";
import { CARRIES, type Carry, LATE } from "../people/arms";
import {
  costOf,
  dealt,
  evening,
  type Garage,
  left,
  lost,
  morning,
  noGarage,
  readGarage,
  STOCK,
} from "../play/garage";
import { type HitList, isDone, lookAt, readHits } from "../play/hitlist";
import { ASKED, type Asked, JOB_IDS, type JobBoard, type JobId, NO_JOBS } from "../play/jobs";
import { STRENGTHS, type Strength } from "../play/law";
import { DAYS } from "../play/systems";
import { NOTHING_WANTED, picksOf, readWanted, type Wanted, type WantedCar } from "../play/wanted";
import { BREAKS, type Breaks } from "../shops/pieces";
import { count, isBag, num, oneOf, text } from "./checks";
import { type Dice, seedOf, slowly } from "./cities";
import { LiveCity, POCKET } from "./city";
import { hourAt, momentAt, TICK } from "./clock";
import { type Config, chosenFor, LONGEST_SEED, MODE_NAMES, settingsOf, tidyConfig } from "./config";
import { homesOf, todayOf } from "./homes";
import { Leavers } from "./leavers";
import { Incoming, isOld, LEVEL_PIECE, opens, takeOld, toText } from "./levels";
import type { Run } from "./run";
import * as days from "./run";
import { paint, readWorld, type SavedWorld, type Took } from "./saved";
import { Standers } from "./standers";
import {
  type Controls,
  type Mood,
  NEUTRAL,
  type PlayerLook,
  packSeats,
  parseControls,
  type Snapshot,
  type TownEvent,
  type Whereabouts,
} from "./wire";

export const MOST_PLAYERS = 8;
type Json = WorldSave<unknown>["world"];

/** What every device knows, and what the relay keeps: small, because it goes out four times a second. */
export interface Head extends Mood, Whereabouts {
  /** Friendly fire: what players do to each other hurts. */
  friendly: boolean;
  /** Minutes that the room waits for an owner whose connection is gone (rows 52 and 84). One of `WAITS`. */
  wait: number;
  /** How strong the police are. It belongs to the world, so a saved game keeps it (row 323). */
  police: Strength;
  /** How many bullets everybody can carry. It belongs to the world too (row 336). */
  ammo: Carry;
  /** What of a building a car can go through. The same (row 375). */
  breaks: Breaks;
  /** The days and the quota. Null: they roam free. A saved game keeps its mode (row 290). */
  run: Run | null;
  /** The job that some of them do together. A save only keeps which ones there were: after a reload nobody is in one. */
  jobs: JobBoard;
  /** The cars that the team bought. Who roams free has them together too (rows 400 and 401). */
  garage: Garage;
  /** The cars that somebody wants today (row 135). */
  wanted: Wanted;
  /** Three jobs of today for everybody, by player (row 50). Also of who left, so coming back does not give you others. */
  hits: Record<string, HitList>;
  players: Record<string, PlayerLook & { money: number }>;
}
/**
 * The small things that are gone, as this device knows them. It begins as a new list when this device was
 * away, or when the owner's device went on from a save.
 */
export interface Gone {
  list: readonly Took[];
  /** Everything that was gone when this list began is in it. */
  whole: boolean;
  /** The file of an old city, for a device that does not have it. */
  file: Incoming | null;
}
/**
 * - friendly: the owner puts friendly fire on or off during the round (row 48).
 * - wait: the owner says how many minutes the others wait when their connection is gone (row 52).
 * - ready: somebody wants to end the day, or is ready for the next one (rows 84 and 113). Or takes that back.
 * - go: the owner begins the next day without who is not ready (row 84).
 * - pick: at which safehouse somebody wants the day to begin (row 55).
 * - job: what somebody wants with this job of the group, see `ASKED`.
 */
export type Action =
  | { type: "friendly" | "ready"; on: boolean }
  | { type: "job"; id: JobId; what: Asked }
  | { type: "go" }
  | { type: "wait"; minutes: number }
  | { type: "pick"; place: number };

/** Minutes that the room can wait for its owner, and how many that are as long as nobody said so. */
export const WAITS = [1, 3, 5, 10] as const;
const USUAL_WAIT = 3;

/** The hour a round begins for who roams free. */
const MORNING = 9;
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
  const run = raw.run ? days.readRun(raw.run) : null;
  const dice = readDice(raw.dice ?? null);
  // Nor police, and everybody carried as much.
  const police = oneOf(STRENGTHS, raw.police ?? "normal");
  const ammo = oneOf(CARRIES, raw.ammo ?? "normal");
  const breaks = oneOf(BREAKS, raw.breaks ?? "walls");
  const wait = oneOf(WAITS, raw.wait ?? USUAL_WAIT);
  const rules = { friendly, wait, police, ammo, breaks };
  // A job that went on is over, and they can do it again: it does not count as one of today (row 405).
  const { done: were = [], now: went = null } = isBag(raw.jobs) ? raw.jobs : {};
  const broke = isBag(went) && went.phase === "on" ? went.id : null;
  const is = (id: JobId) => Array.isArray(were) && were.includes(id) && id !== broke;
  const jobs = { ...NO_JOBS, done: JOB_IDS.filter(is) };
  const cars = { garage: readGarage(raw.garage), wanted: readWanted(raw.wanted) };
  // Older saves have no lists, and then everybody gets one.
  const lists = Object.entries(isBag(raw.hits) ? raw.hits : {});
  const hits = Object.fromEntries(lists.map(([id, l]) => [text(id, 80), readHits(l)]));
  const own = { run, jobs, ...cars, hits, players };
  return { ...map, ...mood, ...rules, since: 0, home: null, dice, ...own };
}
function readDice(raw: unknown): Dice | null {
  if (raw === null) return null;
  if (!isBag(raw)) throw new Error("bad dice");
  const nr = count(raw.nr, 1e6);
  if (nr < 1) throw new Error("no such city");
  return { seed: text(raw.seed, LONGEST_SEED), nr };
}

/** The city the team goes to overnight, as long as they are not there yet. Null: they stay where they are. */
export function tomorrow({ dice, run }: Pick<Head, "dice" | "run">): Dice | null {
  if (!dice || run?.phase !== "night" || dice.nr > run.day) return null;
  return { ...dice, nr: run.day + 1 };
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
    const city = chosenFor(renewed(fromQuery(map)));
    // With Random the lobby shows the city they are about to go to.
    const next = coming(head);
    if (next) city.seed = seedOf(next);
    const random = next !== null;
    const rules = { friendly, police, ammo, breaks, difficulty, growth, minutes };
    return { name, mode, ...rules, ...city, random };
  } catch {
    return undefined;
  }
}

/**
 * A save on its way to the city. `again`: another round of who roams free, so everybody comes in again. `moved`: and in
 * another city, so only the players come along.
 */
interface Loaded {
  head: Head;
  world: SavedWorld;
  again?: boolean;
  moved?: boolean;
}

/** The map of a city, for every other device. */
const linkOf = ({ settings, old }: LiveCity) =>
  toQuery(settings, { changedOnly: true, ...(old && { generator: old.generator }) });

/** What only the owner's device has, next to the city: whether it began, and where everybody is. */
export interface Scratch {
  ready: boolean;
  seats: string;
  /** The owner does not want to wait for who is not ready. */
  forced: boolean;
  /** The city of tomorrow, while it is made. */
  next: { settings: Settings; parts: Generator<undefined, City> } | null;
  /** When the last car that somebody wanted was sold, on the clock of the city. */
  empty: number;
  /** How many of the small things that are gone everybody heard of. */
  told: number;
  /** Who went out of the safehouse this morning. */
  leavers: Leavers;
  /** Who stands on NEXT DAY by day, to end it early. */
  standers: Standers;
}

type Tick = RealtimeContext<TownEvent, LiveCity>;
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
/** The cars of the team: who does something with one, which ones are wrecks now, and where they were left. */
function garage(head: Head, ctx: Tick) {
  const { world: city, random } = ctx;
  const day = !head.run || head.run.phase === "day";
  const before = head.garage;
  for (const { by, place, deal } of city.deals.splice(0)) {
    const who = city.guests.get(by);
    const { colours } = vehicleOf(STOCK[deal.stock]?.name ?? "");
    const [colour] = colours[random.int(colours.length)] ?? [[200, 200, 200] as Rgb];
    const next = dealt(head.garage, place, deal, day, colour);
    const price = costOf(head.garage, place, deal);
    if (!who || !next || !days.pays(head.run, who, price)) continue;
    const [old, own] = [head.garage[place], next[place]];
    head.garage = next;
    // A part for one that is out already gets built in where it is.
    if (own?.stands === "out" && old?.stands !== "out") city.sendsOut(place, own, by);
    if (price !== 0 && head.run) ctx.emit({ k: "run", run: head.run });
  }
  for (const [place, own] of head.garage.entries()) {
    if (own?.stands !== "out") continue;
    const car = city.ownCar(place);
    if (!car || car.damage >= 100) head.garage = lost(head.garage, place);
    // Everybody finds it back on the map, once it stands still somewhere else.
    else if (!city.town.driverOf(car) && Math.hypot(car.vx, car.vy) < 0.5) {
      const [x, y] = own.at ?? [Number.NaN, Number.NaN];
      const same = Math.hypot(car.x - x, car.y - y) < 4;
      if (!same) head.garage = left(head.garage, place, car.x, car.y);
    }
  }
  if (head.garage !== before) ctx.emit({ k: "garage", garage: head.garage });
}
/** Seconds until who roams free gets a new list, after they sold everything on the last one. */
const NEW_LIST = 60;
/** The cars that somebody wants: another list every morning, and another car when one of them is a wreck (row 135). */
function hunts(head: Head, scratch: Scratch, ctx: Tick) {
  const { world: city, random } = ctx;
  const { dealers } = city.town;
  const before = head.wanted;
  // What was sold in the last moment.
  head.wanted = dealers.wanted;
  const { run } = head;
  const dice = () => random.int(1_000_000) / 1_000_000;
  const empty = head.wanted.cars.every((c) => c.sold);
  if (!empty) scratch.empty = city.time;
  const late = head.wanted.nr === 0 || city.time - scratch.empty > NEW_LIST;
  const nr = run ? run.day : head.wanted.nr + (empty && late ? 1 : 0);
  if (nr !== head.wanted.nr && (!run || run.phase === "day")) {
    const picks = picksOf(drivable(city.city).length, dice);
    const cars = picks.flatMap(({ name, price, island }, k): WantedCar[] => {
      const spot = city.hides(k, name, island, dice);
      return spot ? [{ name, price, ...spot, sold: false }] : [];
    });
    head.wanted = { nr, cars };
    scratch.empty = city.time;
  } else if (!run || run.phase === "day") {
    // One at a time: whoever drives one still has it, and nothing is hidden twice.
    const k = head.wanted.cars.findIndex((c, i) => !c.sold && city.hidden(i) === null);
    const lost = head.wanted.cars[k];
    const spot = lost && city.hides(k, lost.name, random.int(drivable(city.city).length), dice);
    if (lost && spot) {
      const cars = head.wanted.cars.map((c, i) => (i === k ? { ...c, ...spot } : c));
      head.wanted = { ...head.wanted, cars };
    }
  }
  dealers.wanted = head.wanted;
  if (head.wanted !== before) ctx.emit({ k: "wanted", wanted: head.wanted });
}
/** Every so many ticks it looks at the lists, and how many of those looks later also at which shops burned. */
const [LOOKS, BURNT] = [3, 15] as const;
/** What everybody has on their own list (row 50): another one every morning, and what became of each job. */
function errands(head: Head, ctx: Tick) {
  const { world: city, random, tick } = ctx;
  const { run } = head;
  if (tick % LOOKS !== 0) return;
  const robbed = city.robbed.length;
  const dice = () => random.int(1_000_000) / 1_000_000;
  let made = false;
  for (const id of run && run.phase !== "day" ? [] : ctx.seats) {
    const v = city.guests.get(id);
    // Before they are in the city nobody knows what they have with them.
    if (!v?.pose) continue;
    const before = head.hits[id];
    const known = Object.entries(head.hits).flatMap(([o, l]) => {
      return !run || l.nr === run.day ? (o === id ? [] : [...l.hits]) : [];
    });
    const nr = run?.day ?? (before?.nr ?? 0) + 1;
    /** When they did the last one. Who roams free has no morning, so then the new ones come a while after that. */
    const last = Math.max(0, ...(before?.hits ?? []).map((h) => h.until));
    const again = before && isDone(before) && city.time - last > NEW_LIST;
    if (!before || before.nr === 0 || (run ? before.nr !== nr : again)) {
      // Finding all those places takes a moment, so one player at a time.
      if (made) continue;
      made = true;
      // In the first moment of a day their page can still say where they stood before it.
      const from = run ? city.home : v.hero;
      const list = city.aims.list(v, nr, from, known, head.police !== "off", dice);
      head.hits[id] = list;
      ctx.emit({ k: "hits", id, list });
      continue;
    }
    const whole = tick % (LOOKS * BURNT) === 0;
    const hits = before.hits.map((hit) => {
      if (hit.state === "done") return hit;
      const [now, what] = lookAt(hit, city.time, city.aims.facts(hit, v, whole));
      if (what === "done") {
        // Also when the bang that wrecked it knocked them over.
        v.earned(hit.pays);
        city.town.show({ kind: "money", x: v.hero.x, y: v.hero.y, h: 0, size: hit.pays });
        v.tally.hits++;
      }
      const all = [...known, ...before.hits];
      const next = what === "gone" ? city.aims.again(hit, v, all, dice) : now;
      // Nowhere to put another one: then it looks again in a moment, and nobody has to know.
      if (!next) return hit;
      if (what) ctx.emit({ k: "hit", to: id, hit, what });
      return city.aims.follow(next);
    });
    v.fell = false;
    if (hits.every((h, k) => h === before.hits[k])) continue;
    const list = { nr: before.nr, hits };
    head.hits[id] = list;
    ctx.emit({ k: "hits", id, list });
  }
  city.robbed.splice(0, robbed);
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
    if (who && days.better(run, who, id, step)) news = true;
  }
  city.town.shared = run?.ups ?? null;
  if (!run) return;
  const team = ctx.seats.flatMap((id): days.Member[] => {
    const v = city.guests.get(id);
    const here = inputs.find((i) => i.player === id)?.connected === true;
    const name = head.players[id]?.name ?? "";
    const heat = v?.law.heat ?? 0;
    const out = days.isWaiting(run) && scratch.leavers.look(id, city.isInDen(id));
    return v ? [{ id, name, here, arrived: v.pose !== null, out, heat, has: v }] : [];
  });
  for (const id of tellers) {
    const who = team.find((m) => m.id === id);
    const much = who ? days.bank(run, who) : 0;
    if (much === 0) continue;
    news = true;
    ctx.emit({ k: "banked", by: id, much });
  }
  for (const much of bought) days.spend(run, much);
  news ||= bought.length > 0;
  const { phase } = run;
  const waited = days.isWaiting(run);
  // At night whoever stands at the spot for it is ready (row 397). Not before the city of tomorrow is there.
  for (const { id, here } of phase === "night" ? team : []) {
    const at = city.isAtGo(id);
    const on = at === true && here && !tomorrow(head);
    if (at === null || on === run.yes.includes(id)) continue;
    days.say(run, id, on);
    news = true;
  }
  // By day the same spot ends it early, once the quota is there (feedback 278). Then they have to stand still on it.
  if (phase !== "day" || waited || !days.madeIt(run)) scratch.standers.clear();
  else {
    for (const { id, here } of team) {
      const hero = here && city.isAtGo(id) ? city.guests.get(id)?.hero : null;
      const says = scratch.standers.look(id, hero ?? null, city.time);
      if (says === null || says === run.yes.includes(id)) continue;
      days.say(run, id, says);
      news = true;
    }
  }
  const homes = homesOf(city.city).length;
  const terms = { forced: scratch.forced, homes, inside: city.hasDens, owner: ctx.owner };
  const what = days.step(run, city.time, team, terms);
  scratch.forced = false;
  if (what === "dawn") {
    scratch.leavers.clear();
    city.place = run.place;
    city.dawn();
    scratch.told = 0;
    here(head, ctx);
    head.garage = morning(head.garage);
    for (const [place, own] of head.garage.entries()) {
      if (own?.stands === "out") city.sendsOut(place, own);
    }
    ctx.emit({ k: "garage", garage: head.garage });
  }
  if (run.phase === "night" && phase === "day") {
    city.rests();
    head.garage = evening(head.garage);
    ctx.emit({ k: "garage", garage: head.garage });
  }
  if (run.phase === "day" && (phase !== "day" || waited)) {
    // It is morning now, however late it was. Only the clock goes ahead. As long as nobody goes out it stays that early, and it is
    // put back every time it went on a bit.
    const own = hourAt(city.settings, city.time);
    const late = (((own + head.later - days.MORNING) % 24) + 24) % 24;
    if (phase !== "day" || !days.isWaiting(run) || late > SLACK) {
      head.later = (days.MORNING - own + 24) % 24;
      ctx.emit({ k: "mood", later: head.later, sky: head.sky });
    }
  }
  if (news || what !== "none") ctx.emit({ k: "run", run });
}

/** The job of the group, whenever anything about it changed. Its clock is that of the city: the pages know no other. */
function works(head: Head, ctx: Tick) {
  const { town, time } = ctx.world;
  const { jobs } = town;
  if (head.run && head.run.phase !== "day") jobs.stop();
  const { now, done, won, rests } = jobs;
  if (!jobs.fresh && rests === head.jobs.rests) return;
  jobs.fresh = false;
  const until = now ? time + now.until - town.now : 0;
  head.jobs = { now: now && { ...now, crew: [...now.crew], until }, done: [...done], won, rests };
  ctx.emit({ k: "jobs", jobs: head.jobs });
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
  version: 1,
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
  parseAction(raw) {
    if (isBag(raw)) {
      const { type, on, place, id, what } = raw;
      if (type === "go") return { type };
      const minutes = WAITS.find((m) => m === raw.minutes);
      if (type === "wait" && minutes) return { type, minutes };
      if (type === "pick" && typeof place === "number") return { type, place };
      const job = JOB_IDS.find((o) => o === id);
      const asked = ASKED.find((o) => o === what);
      if (type === "job" && job && asked) return { type, id: job, what: asked };
      if ((type === "friendly" || type === "ready") && typeof on === "boolean") return { type, on };
    }
    throw new GameError("Nothing to do");
  },

  setup({ players, config, random }) {
    // These dice are not those of the world, so what the seed becomes is not known here.
    const settings = settingsOf(config, () => 0);
    const { difficulty, growth, minutes, mode } = config;
    // In the morning, and a bit later every time, so the traffic is not the same in every round.
    const start = momentAt(settings, MORNING) + random.int(60);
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
      run: quota ? days.newRun({ difficulty, growth, minutes }, start, players.length) : null,
      jobs: NO_JOBS,
      garage: noGarage(),
      wanted: NOTHING_WANTED,
      hits: {},
      players: {},
    };
    for (const p of players) {
      head.players[p.id] = { name: p.name, money: quota ? 0 : POCKET, ...PLAIN };
    }
    return head;
  },
  createScratch: () => ({
    ...{ ready: false, seats: "", forced: false },
    ...{ next: null, empty: 0, told: 0, leavers: new Leavers(), standers: new Standers() },
  }),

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
      city.town.jobs.done = [...head.jobs.done];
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
    const { friendly, ammo, breaks } = head;
    Object.assign(city.town, { friendlyFire: friendly, carry: ammo, breaks });
    city.police = head.police;
    city.mood = head;
    const { casinos, jobs } = city.town;
    jobs.quota = head.run?.quota ?? null;
    jobs.day = head.run?.day ?? null;
    jobs.firstDay = (crew) => days.quotaOf(1, crew, tidyConfig({}));
    const asks = jobs.quota ?? jobs.firstDay(Math.max(1, city.guests.size));
    const day = { asks, isOn: !head.run || head.run.phase === "day" };
    for (const tell of DAYS) tell(city.town, day);
    city.town.today = todayOf(city.city, head);
    city.town.dealers.wanted = head.wanted;
    city.town.garage = { places: head.garage, day: !head.run || head.run.phase === "day" };
    // Every city and every day has luck of its own.
    if (casinos.secret === 0) casinos.secret = 1 + ctx.random.int(0x7ffffffe);
    const { run } = head;
    if (run) {
      casinos.stakes = { all: run.quota, each: days.quotaOf(run.day, 1, run.rules), free: false };
    }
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
    garage(head, ctx);
    hunts(head, scratch, ctx);
    errands(head, ctx);
    works(head, ctx);
    // Cars of the team and wanted cars just took the place of parked ones.
    tells(scratch, ctx);
    city.seats = ctx.seats;
    scratch.seats = packSeats(ctx.seats.map((id) => city.seen(id)));
  },
  action(head, scratch, actor, a, ctx) {
    if (a.type === "ready") {
      const { run } = head;
      // At night they are ready by standing there, unless this city has no safehouse to stand in.
      const walks = run?.phase === "night" && ctx.world.isAtGo(actor) !== null;
      if (!run || walks || tomorrow(head) || !days.say(run, actor, a.on)) {
        throw new GameError("Not now");
      }
      ctx.emit({ k: "run", run });
      return;
    }
    if (a.type === "pick") {
      const { run } = head;
      const homes = homesOf(ctx.world.city).length;
      if (!run || !days.pick(run, actor, a.place, homes)) throw new GameError("Not now");
      ctx.emit({ k: "run", run });
      return;
    }
    if (a.type === "job") {
      const { jobs } = ctx.world.town;
      const who = ctx.world.guests.get(actor);
      const day = !head.run || head.run.phase === "day";
      if (!who || !day) throw new GameError("Not now");
      if (a.what === "leave") return jobs.leave(who);
      const joins = a.what === "join" || a.what === "alone";
      // Whoever begins one has to be where it begins. The others can say yes from anywhere (row 402).
      const goes = jobs.now?.id === a.id && jobs.now.phase !== "over";
      if (joins && !goes && !ctx.world.mayAsk(actor, a.id)) throw new GameError("Go there first");
      const did = joins ? jobs.join(who, a.id) : jobs.go(who);
      if (!did) throw new GameError("Not now");
      // Whoever is the only one in the city is everybody, and still waits: see `join`.
      if (a.what === "alone") jobs.go(who, true);
      return;
    }
    if (actor !== ctx.owner) throw new GameError("Only the owner can change this");
    if (a.type === "go") {
      const { run } = head;
      if (!run || tomorrow(head) || !days.canForce(run, ctx.world.time)) {
        throw new GameError("Not yet");
      }
      scratch.forced = true;
      return;
    }
    const { friendly, wait } = head;
    const rules = a.type === "wait" ? { friendly, wait: a.minutes } : { friendly: a.on, wait };
    if (rules.friendly === friendly && rules.wait === wait) return;
    Object.assign(head, rules);
    ctx.emit({ k: "rules", ...rules });
  },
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
    if (e.k === "city") {
      const { map, code, start, since, home, dice } = e;
      Object.assign(head, { map, code, start, since, home, dice });
    } else if (e.k === "run") head.run = e.run;
    else if (e.k === "jobs") head.jobs = e.jobs;
    else if (e.k === "garage") head.garage = e.garage;
    else if (e.k === "wanted") head.wanted = e.wanted;
    else if (e.k === "hits") head.hits[e.id] = e.list;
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
        const settings = settingsOf(tidyConfig(config), () => createRandom(seed).int(0x7fffffff));
        return new LiveCity(makeCity(settings), settings, -1);
      }
      const { map, code } = saved.head;
      const { settings, generator } = fromQuery(map);
      const { world, again, moved } = saved;
      const file = isOld(map) ? takeOld(code) : null;
      const old = file && { bytes: file.bytes, generator };
      const own = file ? file.level.city : makeCity(settings);
      const city = new LiveCity(own, settings, moved ? -1 : world.time, old);
      if (!moved) city.load(world);
      // The day goes on from where the team began it.
      const { run } = saved.head;
      if (run?.phase === "day") city.begins(run.place);
      if (again) city.arrive(world.kept);
      return city;
    },
    near: (city, _head, id) => city.message(id),
    area(city, _head, id, controls, budget) {
      const v = city.guests.get(id);
      if (!v) return [];
      const out: Json[] = [];
      let room = budget;
      if (controls?.want && city.old) {
        // First the map itself: without it they cannot do a thing with the rest.
        const { bytes } = city.old;
        while (v.file < bytes.length && room > 0) {
          const file = toText(bytes.subarray(v.file, v.file + LEVEL_PIECE));
          out.push({ file, at: v.file, of: bytes.length });
          v.file = Math.min(bytes.length, v.file + LEVEL_PIECE);
          room -= file.length;
        }
        if (out.length > 0) return out;
      }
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
      if (v) [v.sent, v.file] = [-1, 0];
    },
    toSave(head, city) {
      // Also before the first tick, when the head does not know the map yet.
      const own = { ...head, map: linkOf(city), code: city.city.code };
      return JSON.parse(JSON.stringify({ head: own, world: city.save() }));
    },
    fromSave(data: Json, _ctx: SaveContext): WorldSave<Head> {
      if (!isBag(data)) throw new Error("no save");
      const [head, world] = [readHead(data.head), readWorld(data.world)];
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
      const run = saved.head.run && days.reseat(saved.head.run, seats);
      const { dice } = saved.head;
      // Who roams free comes in again at every Start, and with Random in another city. After a reload they go on where
      // they were.
      const again = run === null && mode === "continue";
      const moved = again && dice !== null;
      const lists = Object.entries(saved.head.hits).map(([id, l]) => [seats.get(id) ?? id, l]);
      const hits: Head["hits"] = Object.fromEntries(lists);
      const head: Head = { ...saved.head, run, hits, players };
      if (moved) {
        head.dice = { ...dice, nr: dice.nr + 1 };
        const settings = { ...renewed(fromQuery(head.map)), seed: seedOf(head.dice) };
        Object.assign(head, { map: toQuery(settings, { changedOnly: true }), code: "" });
        // Their own cars come along in the garage. From there they can go out.
        const own = { garage: evening(head.garage), wanted: NOTHING_WANTED, hits: {} };
        Object.assign(head, { start: current.start, later: 0, sky: null, ...own });
      }
      const next: Loaded = { head, world: world.world, again, moved };
      return { state: { head, world: next as unknown as Json }, refused: [] };
    },
    // Another map maker makes another map. Then the city comes from the file that was kept: see `levels.ts`.
    supportsGenerator: opens,
    cache: {
      create: () => ({ list: [], whole: false, file: null }),
      apply(cache, d) {
        if (isBag(d) && typeof d.file === "string") {
          const [at, of] = [Number(d.at), Number(d.of)];
          if (at === 0) cache.file = new Incoming(of);
          return cache.file?.add(at, d.file) === true && cache.file.got >= of;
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
