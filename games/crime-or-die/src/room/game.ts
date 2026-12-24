/**
 * Crime or Die as a game for a room: 1 to 8 players in one city. The owner's device runs that city in a
 * worker (`city.ts`); every player moves their own character. See docs/crime-or-die/into-the-game.md.
 */
import { createRandom, GameError, type SaveContext } from "@games/game";
import { defineRealtimeGame, type WorldSave } from "@games/realtime";
import { fromQuery, makeCity, type Settings, toQuery } from "../map/index";
import { LiveCity, momentAt, POCKET, TICK } from "./city";
import { type Config, settingsOf, tidyConfig } from "./config";
import { Incoming, isOld, LEVEL_PIECE, opens, takeOld, toText } from "./levels";
import { isBag, num, paint, readWorld, type SavedWorld, type Took, text } from "./saved";
import {
  type Controls,
  type Mood,
  NEUTRAL,
  type PlayerLook,
  packSeats,
  parseControls,
  type Snapshot,
  type TownEvent,
} from "./wire";

export const MOST_PLAYERS = 8;
type Json = WorldSave<unknown>["world"];

/** What every device knows, and what the relay keeps: small, because it goes out four times a second. */
export interface Head extends Mood {
  /**
   * The map as a link of the map page: all its settings, so every device makes the same one. Empty until the
   * owner's device made it: only there the seed is thrown.
   */
  map: string;
  /** The code of that map as the owner's device made it. Empty until it is ready. */
  code: string;
  /** Seconds on the clock of the city when the round began. */
  start: number;
  /** Friendly fire: what players do to each other hurts. */
  friendly: boolean;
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
/** The owner puts friendly fire on or off during the round (row 48). */
export type Action = { type: "friendly"; on: boolean };

/** The hour a round begins. */
const MORNING = 9;
/** Bytes of small things that are gone in one piece for a player who comes in later. */
const PIECE = 5000;

function readHead(raw: unknown): Head {
  if (!isBag(raw) || !isBag(raw.players)) throw new Error("no head");
  const players: Head["players"] = {};
  const maybe = (v: unknown) => (v === null ? null : paint(v));
  for (const [id, p] of Object.entries(raw.players)) {
    if (!isBag(p)) throw new Error("bad player");
    const looks = { top: maybe(p.top), hair: maybe(p.hair) };
    players[text(id, 80)] = { name: text(p.name, 64), money: num(p.money), ...looks };
  }
  // A save of before there was a choice: it was on.
  const { friendly = true } = raw;
  if (typeof friendly !== "boolean") throw new Error("bad rule");
  const { later = 0, sky = null } = raw;
  const mood = { later: num(later), sky: sky === null ? null : text(sky, 24) };
  const map = { map: text(raw.map, 20_000), code: text(raw.code, 12), start: num(raw.start) };
  return { ...map, ...mood, friendly, players };
}

/** The map of a city, for every other device. */
const linkOf = ({ settings, old }: LiveCity) =>
  toQuery(settings, { changedOnly: true, ...(old && { generator: old.generator }) });

/** What only the owner's device has, next to the city: whether it began, and where everybody is. */
export interface Scratch {
  ready: boolean;
  seats: string;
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
  ownerWaitMs: () => 180_000,
  lateJoin: true,
  approveJoiners: () => true,
  neutralControls: NEUTRAL,
  parseControls,
  parseAction(raw) {
    if (!isBag(raw) || raw.type !== "friendly" || typeof raw.on !== "boolean") {
      throw new GameError("Nothing to do");
    }
    return { type: "friendly", on: raw.on };
  },

  setup({ players, config, random }) {
    // These dice are not those of the world, so what the seed becomes is not known here.
    const settings = settingsOf(config, () => 0);
    const head: Head = {
      map: "",
      code: "",
      // In the morning, and a bit later every time, so the traffic is not the same in every round.
      start: momentAt(settings, MORNING) + random.int(60),
      friendly: config.friendly,
      later: 0,
      sky: null,
      players: {},
    };
    for (const p of players) {
      head.players[p.id] = { name: p.name, money: POCKET, top: null, hair: null };
    }
    return head;
  },
  createScratch: () => ({ ready: false, seats: "" }),

  tick(head, scratch, inputs, ctx) {
    const city = ctx.world;
    if (!scratch.ready) {
      scratch.ready = true;
      // A round that goes on from a save has its own clock already.
      if (city.time < 0) city.time = head.start;
      const start = city.time - (ctx.tick - 1) * TICK;
      const made = { map: linkOf(city), code: city.city.code, start };
      Object.assign(head, made);
      ctx.emit({ k: "city", ...made });
      city.dressed = (id, top, hair) => {
        const p = head.players[id];
        if (!p) return;
        Object.assign(p, { top, hair });
        city.town.events.push({ k: "who", id, p: { name: p.name, top, hair } });
      };
    }
    const from = city.log.length;
    city.town.friendlyFire = head.friendly;
    city.mood = head;
    for (const id of ctx.seats) city.join(id);
    city.step(
      inputs.map(({ player, controls, fresh }) => ({
        id: player,
        // Without news from a device its player stands still where they were.
        controls: fresh === false ? null : controls,
      })),
    );
    for (const id of ctx.seats) {
      const [p, v] = [head.players[id], city.guests.get(id)];
      if (p && v) p.money = v.money;
    }
    if (city.log.length > from) {
      const keys = city.log.slice(from).flatMap(([n, x, y]) => [n, fine(x), fine(y)]);
      ctx.emit({ k: "took", at: from, keys: keys.map(String) });
    }
    for (const e of city.town.events.splice(0)) ctx.emit(e);
    city.seats = ctx.seats;
    scratch.seats = packSeats(ctx.seats.map((id) => city.seen(id)));
  },
  action(head, _scratch, actor, { on }, ctx) {
    if (actor !== ctx.owner) throw new GameError("Only the owner can change this");
    if (head.friendly === on) return;
    head.friendly = on;
    ctx.emit({ k: "rules", friendly: on });
  },
  playerJoined(head, _scratch, { id, name }, ctx) {
    const old = head.players[id];
    const kept = ctx.world.gone.get(id);
    const money = kept?.money ?? old?.money ?? POCKET;
    head.players[id] = { name, money, top: old?.top ?? null, hair: old?.hair ?? null };
    ctx.world.join(id);
    ctx.emit({ k: "who", id, p: { name, top: old?.top ?? null, hair: old?.hair ?? null } });
  },
  playerGone(_head, _scratch, id, ctx) {
    ctx.world.leave(id);
    ctx.emit({ k: "left", id });
  },
  // There is no quota yet, so a round ends only when the owner says so.
  result: () => null,
  // For everybody only where the players are. What is round each of them goes with `near`.
  snapshot: (_head, scratch) => ({ p: scratch.seats }),
  applyEvent(head, e) {
    if (e.k === "city") Object.assign(head, { map: e.map, code: e.code, start: e.start });
    else if (e.k === "rules") head.friendly = e.friendly;
    else if (e.k === "mood") Object.assign(head, { later: e.later, sky: e.sky });
    else if (e.k === "who") {
      head.players[e.id] = { money: POCKET, ...head.players[e.id], ...e.p };
    }
  },

  world: {
    create({ config, seed, save }) {
      const saved = save as unknown as { head: Head; world: SavedWorld } | null;
      if (!saved) {
        const settings = settingsOf(tidyConfig(config), () => createRandom(seed).int(0x7fffffff));
        return new LiveCity(makeCity(settings), settings, -1);
      }
      const { map, code } = saved.head;
      const { settings, generator } = fromQuery(map);
      const file = isOld(map) ? takeOld(code) : null;
      const old = file && { bytes: file.bytes, generator };
      const own = file ? file.level.city : makeCity(settings);
      const city = new LiveCity(own, settings, saved.world.time, old);
      city.load(saved.world);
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
      Object.assign(head, { later: 0, sky: null });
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
    meta(head) {
      const all = Object.entries(head.players);
      const money = all.reduce((sum, [, p]) => sum + p.money, 0);
      return { day: 1, money, players: all.map(([id, { name }]) => ({ id, name })) };
    },
    rejoin(saved, current) {
      const world = saved.world as unknown as { head: Head; world: SavedWorld };
      const players: Head["players"] = {};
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
      }
      const head = { ...saved.head, players };
      return {
        state: { head, world: { head, world: world.world } as unknown as Json },
        refused: [],
      };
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
