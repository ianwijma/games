/**
 * Crime or Die as a game for a room: 1 to 8 players in one city. The owner's device runs that city in a
 * worker (`city.ts`); every player moves their own character. See docs/crime-or-die/into-the-game.md.
 */
import { createRandom, GameError, type SaveContext } from "@games/game";
import { defineRealtimeGame, type WorldSave } from "@games/realtime";
import { fromQuery, GENERATOR_VERSION, makeCity, type Settings, toQuery } from "../map/index";
import { type Kept, LiveCity, momentAt, POCKET, TICK, type Took } from "./city";
import { type Config, settingsOf, tidyConfig } from "./config";
import {
  type Controls,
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
export interface Head {
  /** The map as a link of the map page: all its settings, so every device makes the same one. */
  map: string;
  /** The code of that map as the owner's device made it. Empty until it is ready. */
  code: string;
  /** Seconds on the clock of the city when the round began. */
  start: number;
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
}
export type Action = { type: "none" };

interface SavedWorld {
  time: number;
  log: Took[];
  kept: Record<string, Kept>;
}

/** The hour a round begins. */
const MORNING = 9;
/** Bytes of small things that are gone in one piece for a player who comes in later. */
const PIECE = 5000;
/** The most of them in a save. A bit more may come in, from a save of another version. */
const MOST_GONE = 50_000;

const isBag = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error("not a number");
  return v;
};
const text = (v: unknown, most: number): string => {
  if (typeof v !== "string" || v.length > most) throw new Error("not a text");
  return v;
};
const paint = (v: unknown): PlayerLook["top"] => {
  if (v === null) return null;
  if (!Array.isArray(v) || v.length !== 3) throw new Error("not a colour");
  return [num(v[0]), num(v[1]), num(v[2])];
};

function readLog(raw: unknown): Took[] {
  if (!Array.isArray(raw) || raw.length > 60_000) throw new Error("bad list");
  return raw.map((t): Took => {
    if (!Array.isArray(t)) throw new Error("bad thing");
    return [text(t[0], 80), num(t[1]), num(t[2])];
  });
}
function readHead(raw: unknown): Head {
  if (!isBag(raw) || !isBag(raw.players)) throw new Error("no head");
  const players: Head["players"] = {};
  for (const [id, p] of Object.entries(raw.players)) {
    if (!isBag(p)) throw new Error("bad player");
    const looks = { top: paint(p.top), hair: paint(p.hair) };
    players[text(id, 80)] = { name: text(p.name, 64), money: num(p.money), ...looks };
  }
  return { map: text(raw.map, 20_000), code: text(raw.code, 12), start: num(raw.start), players };
}
function readWorld(raw: unknown): SavedWorld {
  if (!isBag(raw) || !isBag(raw.kept)) throw new Error("no world");
  const kept: Record<string, Kept> = {};
  for (const [id, k] of Object.entries(raw.kept)) {
    if (!isBag(k)) throw new Error("bad player");
    kept[text(id, 80)] = { x: num(k.x), y: num(k.y), money: num(k.money) };
  }
  return { time: num(raw.time), log: readLog(raw.log), kept };
}

/** The map of a new round. The first throw of its dice is the seed, here and in the worker. */
const mapOf = (config: Config, random: { int(below: number): number }): Settings =>
  settingsOf(config, () => random.int(0x7fffffff));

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
  parseAction() {
    throw new GameError("Nothing to do");
  },

  setup({ players, config, random }) {
    const settings = mapOf(config, random);
    const head: Head = {
      map: toQuery(settings, { changedOnly: true }),
      code: "",
      // In the morning, and a bit later every time, so the traffic is not the same in every round.
      start: momentAt(settings, MORNING) + random.int(60),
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
      head.start = city.time - (ctx.tick - 1) * TICK;
      head.code = city.city.code;
      ctx.emit({ k: "code", code: head.code });
      city.dressed = (id, top, hair) => {
        const p = head.players[id];
        if (!p) return;
        Object.assign(p, { top, hair });
        city.town.events.push({ k: "who", id, p: { name: p.name, top, hair } });
      };
    }
    const from = city.log.length;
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
  action() {
    throw new GameError("Nothing to do");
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
    if (e.k === "code") head.code = e.code;
    else if (e.k === "who") {
      head.players[e.id] = { money: POCKET, ...head.players[e.id], ...e.p };
    }
  },

  world: {
    create({ config, seed, save }) {
      const saved = save as unknown as { head: Head; world: SavedWorld } | null;
      const settings = saved
        ? fromQuery(saved.head.map).settings
        : mapOf(tidyConfig(config), createRandom(seed));
      const city = new LiveCity(makeCity(settings), settings, saved?.world.time ?? -1);
      if (saved) {
        for (const [name, x, y] of saved.world.log) city.town.stands.gone(name, x, y);
        for (const [id, k] of Object.entries(saved.world.kept)) city.gone.set(id, k);
      }
      return city;
    },
    near: (city, _head, id) => city.message(id),
    area(city, _head, id, _controls, budget) {
      const v = city.guests.get(id);
      if (!v) return [];
      const out: Json[] = [];
      let room = budget;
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
    areaAck() {},
    areaReset(city, id) {
      const v = city.guests.get(id);
      if (v) v.sent = -1;
    },
    toSave(head, city) {
      const kept = Object.fromEntries([
        ...city.gone,
        ...[...city.guests].map(([id, v]) => [id, city.keep(v)] as const),
      ]);
      // What went first comes back when it is that much: a save has to stay small.
      const world: SavedWorld = { time: city.time, log: city.log.slice(-MOST_GONE), kept };
      return JSON.parse(JSON.stringify({ head, world }));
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
    // Another generator makes another map, and then nothing would be where it was.
    supportsGenerator: (version) => version === GENERATOR_VERSION,
    cache: {
      create: () => ({ list: [], whole: false }),
      apply(cache, d) {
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
