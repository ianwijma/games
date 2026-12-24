/**
 * A tiny `world` game for the 2C tests (fixed owner, up to 20 seats). Not a real game. The head is
 * a tick counter and a pad string (to make the head as large as a test wants). The world is a
 * list of `items` items, each `itemBytes` of filler split into pieces of `pieceBytes`; every seat
 * is sent every item once, nearest first (here: in order), and installs it into a cache that
 * reports what it installed. The world counts what the core does to it, so tests can see.
 */
import { GameError, type SaveContext } from "@games/game";
import type { Json } from "@games/protocol";
import { createRealtimeTable, type RealtimeTable, type RealtimeTableOptions } from "./testing";
import { defineRealtimeGame, type WorldSave } from "./types";

export interface Head {
  ticks: number;
  pad: string;
}
export type WControls = { dx: number };
export type WAction = { type: "noop" };
export type WSnap = { t: number };
export interface WConfig {
  /** Items every seat is sent. */
  items: number;
  itemBytes: number;
  pieceBytes: number;
  /** Characters of filler in the head. */
  headPad: number;
  /** Characters of one repeated letter added after `headPad` (they pack to almost nothing). */
  headFlat?: number;
  /** Opt-in: the world has a `near`, which gives every seat `{ for: seat, t: ticks }`. */
  near?: true;
}

export const DEFAULT_CONFIG: WConfig = {
  items: 3,
  itemBytes: 30_000,
  pieceBytes: 6_000,
  headPad: 0,
};

/**
 * `n` characters that do not compress (a fixed pseudo-random walk over the base64 alphabet): a head
 * pad of them is as long on the wire, packed, as it is raw. The 48,000 limit counts packed bytes.
 */
export function noise(n: number): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let x = 0x9e3779b9;
  let out = "";
  for (let i = 0; i < n; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    out += alphabet[(x >>> 0) % 64];
  }
  return out;
}

export class TestWorld {
  /** `JSON.stringify` of the world: the core must never do it. */
  jsonCalls = 0;
  toSaves = 0;
  ticks = 0;
  /** Items on the belt: one more every tick, so it equals the head's tick when nothing was lost. */
  belt = 0;
  /** Items each seat holds: one more every 5th tick for every seated player. */
  held = new Map<string, number>();
  areaCalls: { seat: string; budget: number; controls: unknown }[] = [];
  acks: { seat: string; news: Json }[] = [];
  resets: string[] = [];
  /** Per seat: items sent in the current stream, and items its cache reported installed. */
  sent = new Map<string, Set<string>>();
  have = new Map<string, Set<string>>();
  /** A test takes over what `area` returns (null: the normal items). */
  override: ((seat: string, budget: number) => Json[] | null) | null = null;
  nearCalls: { seat: string; tick: number; controls: unknown }[] = [];
  /** A test takes over what `near` returns (undefined: the normal value). */
  nearOverride: ((seat: string) => Json | null | undefined) | null = null;
  /** A test sets a length: from the next tick the head's pad is this long (an incompressible head). */
  growHead: number | null = null;
  constructor(
    readonly config: WConfig,
    readonly seed: number,
    readonly loaded: Json | null,
  ) {
    const saved = loaded as { belt?: number; held?: Record<string, number> } | null;
    if (typeof saved?.belt === "number") this.belt = saved.belt;
    for (const [seat, n] of Object.entries(saved?.held ?? {})) this.held.set(seat, n);
  }
  toJSON() {
    this.jsonCalls++;
    return {};
  }
  set(map: Map<string, Set<string>>, seat: string): Set<string> {
    let s = map.get(seat);
    if (!s) {
      s = new Set();
      map.set(seat, s);
    }
    return s;
  }
}

export interface TCache {
  id: number;
  items: Set<string>;
  partial: { key: string; n: number; got: number } | null;
  fresh: string[];
  dropped: string[];
  /** Things the cache wants told again (a piece `{want}` adds one; it finishes no item). */
  wants: string[];
}

/** A game of its own for every test (its own registries), as `createWorldGame(config)`. */
export function createWorldGame(
  config: Partial<WConfig> = {},
  options: { lateJoin?: boolean } = {},
) {
  const full: WConfig = { ...DEFAULT_CONFIG, ...config };
  const worlds: TestWorld[] = [];
  const installs: { cache: number; key: string }[] = [];
  const caches: TCache[] = [];
  /** The cache `predict` was last given, per seat index. */
  const predictCache = new Map<number, TCache | undefined>();
  let cacheCounter = 0;
  /** Every `playerGone` call, in order. */
  const gone: string[] = [];
  /** A test sets `when`: the round is over from then on. */
  const ending = { when: false };

  const game = defineRealtimeGame<
    Head,
    WControls,
    WAction,
    WConfig,
    WSnap,
    string,
    null,
    TestWorld,
    TCache
  >({
    id: "world-test",
    version: 1,
    minPlayers: 2,
    maxPlayers: 20,
    defaultConfig: full,
    owner: "fixed",
    ...(options.lateJoin && { lateJoin: true as const }),
    ownerWaitMs: () => 20_000,
    neutralControls: { dx: 0 },
    parseControls: (raw) =>
      typeof (raw as WControls)?.dx === "number" ? (raw as WControls) : null,
    parseAction(raw) {
      if ((raw as WAction)?.type !== "noop") throw new GameError("bad action");
      return raw as WAction;
    },
    setup: ({ config: c }) => ({
      ticks: 0,
      pad: noise(c.headPad) + "a".repeat(c.headFlat ?? 0),
    }),
    createScratch: () => null,
    tick(state, _scratch, _inputs, ctx) {
      state.ticks++;
      const grow = ctx.world.growHead;
      if (grow !== null && state.pad.length !== grow) state.pad = noise(grow);
      ctx.world.ticks++;
      ctx.world.belt++;
      if (state.ticks % 5 === 0) {
        for (const seat of ctx.seats) ctx.world.held.set(seat, (ctx.world.held.get(seat) ?? 0) + 1);
      }
    },
    action() {},
    playerGone(_state, _scratch, player) {
      gone.push(player);
    },
    result: () => (ending.when ? { winner: null, placements: [] } : null),
    snapshot: (state) => ({ t: state.ticks }),
    applyEvent() {},
    predict(_snapshot, seat, _controls, _head, cache) {
      predictCache.set(seat, cache);
      return { x: 0, y: 0 };
    },
    world: {
      create({ config: c, seed, save }) {
        const world = new TestWorld(c, seed, save);
        worlds.push(world);
        return world;
      },
      area(world, _head, seat, controls, budget) {
        world.areaCalls.push({ seat, budget, controls });
        const over = world.override?.(seat, budget);
        if (over) return over;
        const have = world.set(world.have, seat);
        const sent = world.set(world.sent, seat);
        const out: Json[] = [];
        let used = 0;
        const { items, itemBytes, pieceBytes } = world.config;
        for (let k = 0; k < items; k++) {
          const key = `c${k}`;
          if (have.has(key) || sent.has(key)) continue;
          if (used >= budget) break;
          const n = Math.ceil(itemBytes / pieceBytes);
          for (let i = 0; i < n; i++) out.push({ key, i, n, pad: "x".repeat(pieceBytes) });
          used += n * pieceBytes;
          sent.add(key);
        }
        return out;
      },
      ...(full.near && {
        near(world: TestWorld, head: Head, seat: string, controls: WControls | null): Json | null {
          world.nearCalls.push({ seat, tick: head.ticks, controls });
          const over = world.nearOverride?.(seat);
          return over === undefined ? { for: seat, t: head.ticks } : over;
        },
      }),
      areaAck(world, seat, news) {
        world.acks.push({ seat, news });
        const installed = (news as { installed?: string[] } | null)?.installed ?? [];
        for (const key of installed) world.set(world.have, seat).add(key);
      },
      areaReset(world, seat) {
        world.resets.push(seat);
        world.sent.delete(seat);
        world.have.delete(seat);
      },
      toSave(head, world) {
        world.toSaves++;
        return {
          head: { ticks: head.ticks, pad: head.pad },
          seed: world.seed,
          ticks: world.ticks,
          belt: world.belt,
          held: Object.fromEntries(world.held),
        };
      },
      fromSave(data: Json, _ctx: SaveContext): WorldSave<Head> {
        const d = data as {
          head?: Head;
          seed?: number;
          ticks?: number;
          belt?: number;
          held?: Record<string, number>;
        } | null;
        if (!d || typeof d !== "object" || !d.head || typeof d.head.ticks !== "number") {
          throw new Error("bad save");
        }
        return {
          head: { ticks: d.head.ticks, pad: String(d.head.pad ?? "") },
          world: {
            seed: d.seed ?? 0,
            ticks: d.ticks ?? 0,
            ...(d.belt !== undefined && { belt: d.belt }),
            ...(d.held !== undefined && { held: d.held }),
          },
        };
      },
      meta: (head) => ({ day: head.ticks, money: 0, players: [] }),
      cache: {
        create() {
          const cache: TCache = {
            id: ++cacheCounter,
            items: new Set(),
            partial: null,
            fresh: [],
            dropped: [],
            wants: [],
          };
          caches.push(cache);
          return cache;
        },
        apply(cache, d) {
          const want = (d as { want?: string }).want;
          if (typeof want === "string") {
            cache.wants.push(want);
            return false;
          }
          const m = d as { key: string; i: number; n: number };
          if (m.i === 0) cache.partial = { key: m.key, n: m.n, got: 1 };
          else if (cache.partial && cache.partial.key === m.key && m.i === cache.partial.got) {
            cache.partial.got++;
          } else {
            cache.partial = null;
            cache.dropped.push(m.key);
            return true;
          }
          if (cache.partial && cache.partial.got === cache.partial.n) {
            cache.items.add(m.key);
            cache.fresh.push(m.key);
            installs.push({ cache: cache.id, key: m.key });
            cache.partial = null;
            return true;
          }
          return false;
        },
        reset(cache) {
          cache.partial = null;
        },
        news(cache) {
          const out = {
            installed: cache.fresh,
            dropped: cache.dropped,
            ...(cache.wants.length > 0 && { wants: cache.wants }),
          };
          cache.fresh = [];
          cache.dropped = [];
          cache.wants = [];
          return out;
        },
        pending: (cache) => cache.wants.length > 0,
      },
    },
  });

  return {
    game,
    config: full,
    worlds,
    installs,
    caches,
    predictCache,
    gone,
    ending,
    /** The newest world (the owner's run). */
    world: () => worlds[worlds.length - 1] as TestWorld,
  };
}

export type WorldFixture = ReturnType<typeof createWorldGame>;
export type WorldTable = RealtimeTable<Head, WControls, WAction, WConfig, WSnap, string>;

/** A started table of `players` seats on a fresh world game. */
export async function startWorldTable(
  fixture: WorldFixture,
  players: number | string[],
  options: Omit<RealtimeTableOptions, "players"> = {},
): Promise<WorldTable> {
  const t = (await createRealtimeTable(fixture.game, {
    seed: 5,
    ...options,
    players,
  })) as WorldTable;
  await t.start();
  return t;
}
