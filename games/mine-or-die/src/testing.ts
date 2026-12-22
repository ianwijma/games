/**
 * A small rig for testing the pure rules without the real-time runtime: it builds a round with
 * `game.setup` and the world with the definition's `create`, steps them with given inputs and
 * collects events. `rig.head` and `rig.world` are the real parts; `rig.state` is a view that reads
 * and writes through to both (`liveState`), in the legacy full shape, for tests that say
 * `rig.state.chunks` or `rig.state.players[id].inv`.
 */
import { createRandom, type Random } from "@games/game";
import type { ActionContext, RealtimeContext, TickInput } from "@games/realtime";
import { emptyChest } from "./contents";
import { ensureCounts } from "./day";
import { footprint, touchBuildings } from "./factory";
import { game } from "./game";
import { GROUND } from "./gen";
import { addItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { KINDS } from "./kinds";
import { emptyMachine } from "./machine";
import { joinState, liveState } from "./picture";
import { BELT_GAP, BELT_TICKS_PER_TILE } from "./tuning";
import {
  type Action,
  type ArmState,
  type BeltTile,
  type Building,
  type BuildingKind,
  type Config,
  type Controls,
  type Event,
  type Head,
  type MachineState,
  type MineState,
  NEUTRAL_CONTROLS,
  newScratch,
  type Rot,
  type Scratch,
  type State,
  type World,
} from "./types";
import { defaultOre, deltaOf, isPit, locate, tileAt, type WorldTile } from "./world";
import { dataOf, invOf } from "./worldstate";

/** A generator that always answers the same number: `next()` is `value`, `int(n)` is 0. */
export const fixedRandom = (value: number): Random => ({
  next: () => value,
  int: () => 0,
  pick: (items) => items[0] as never,
  shuffle: (items) => items,
});

export interface RigOptions {
  seed?: number;
  config?: Config;
  /** The dice for chopping. Default: a seeded generator. */
  random?: Random;
}

export interface Rig {
  /** The round's head, as the real-time state keeps it. */
  head: Head;
  /** The host-only world, as `ctx.world` gives it. */
  world: World;
  /** A view of both in the legacy full shape: reads and writes go through to `head` and `world`. */
  state: State;
  /** A plain deep copy of `state` (a proxy cannot be `structuredClone`d). */
  copy(): State;
  ids: string[];
  /** The host-only scratch of the round. */
  scratch: Scratch;
  /** The last tick simulated (0 = the state `setup` made). */
  tick: number;
  /** The room owner as the host's driver knows it; seat 0 at the start. Change it to move the role. */
  owner: string | null;
  /** The seats the relay says are connected; all of them at the start. */
  connected: boolean[];
  /** Every event emitted so far, in order. */
  events: Event[];
  /** The context the rules get (a new object each call): for tests that call a rule directly. */
  ctx(): RealtimeContext<Event, World>;
  step(controls?: (Controls | undefined)[]): Event[];
  run(n: number, controls?: (Controls | undefined)[]): Event[];
  act(seat: number, action: Action): Event[];
  /** Puts a player at a position without an event. */
  place(seat: number, x: number, y: number): void;
  /** Adds items to a player's inventory without an event. */
  give(seat: number, item: ItemId, n: number): void;
  /** The first tile near the pit that matches, scanning outwards from the pit centre. */
  find(match: (t: WorldTile, x: number, y: number) => boolean): { x: number; y: number } | null;
  /** Puts a planted tree on a tile (blocks walking). */
  plant(x: number, y: number): void;
  /** Puts a building and its records on the map without any check, event or cost. */
  put(kind: BuildingKind, x: number, y: number, rot: Rot, by?: string): Building;
  /** The top corner of a free 2 x 2 spot that covers some of `ore`, nearest the pit first. */
  mineSpot(ore?: ItemId, minOre?: number): { x: number; y: number } | null;
  /**
   * Fills a belt tile with items (front first; `[item, n]` is n of them) without any check. The
   * front item sits at `front` ticks along the tile (default: the end, ready to go on), each next
   * one a gap behind it.
   */
  fill(x: number, y: number, q: [ItemId, number][], front?: number): void;
  /** The belt tile at (x, y), or undefined. */
  beltAt(x: number, y: number): BeltTile | undefined;
  /** The record of the splitter anchored at (x, y), or undefined. */
  splitAt(x: number, y: number): BeltTile | undefined;
  /** The record of the arm at (x, y), or undefined. */
  armAt(x: number, y: number): ArmState | undefined;
  /** The slots of the chest at (x, y), or undefined. */
  chestAt(x: number, y: number): Slot[] | undefined;
  /** The mine record at a mine's origin tile, or undefined. */
  mineAt(x: number, y: number): MineState | undefined;
  /** The record of the smelter or crafter whose origin is (x, y), or undefined. */
  machineAt(x: number, y: number): MachineState | undefined;
}

/**
 * The game with its world tracked: whatever world the runtime makes (`createRealtimeTable` runs the
 * worker's code in process) is kept, so a test can read it. `world()` is the newest.
 */
export function trackedGame() {
  const def = game.world;
  if (!def) throw new Error("mine-or-die has no world");
  const worlds: World[] = [];
  const calls = { toSave: 0 };
  const tracked: typeof game = {
    ...game,
    world: {
      ...def,
      create(input) {
        const world = def.create(input);
        worlds.push(world);
        return world;
      },
      toSave(head, world) {
        calls.toSave += 1;
        return def.toSave(head, world);
      },
    },
  };
  return {
    game: tracked,
    worlds,
    world: (): World => worlds[worlds.length - 1] as World,
    /** How many times the core serialised the world (`toSave`): only at a capture. */
    toSaves: (): number => calls.toSave,
  };
}

/** The world of a new round, as the definition's `create` makes it (the worker does the same). */
export function createRigWorld(seed: number, config: Config): World {
  const def = game.world;
  if (!def) throw new Error("mine-or-die has no world");
  return def.create({ config, seed, save: null });
}

export function createRig(players: number, options: RigOptions = {}): Rig {
  const ids = Array.from({ length: players }, (_, i) => `p${i}`);
  const seed = options.seed ?? 12345;
  const config: Config = { seed, ...options.config };
  const head = game.setup({
    players: ids.map((id) => ({ id, name: id })),
    config,
    random: createRandom(seed),
    round: 1,
  });
  const world = createRigWorld(seed, config);
  return rigFrom(head, world, { random: options.random ?? createRandom(seed + 1) });
}

/**
 * A rig over a head and a world that exist already (a loaded save's): its seats are the head's.
 * The dice default to a generator of `head.seed + 1`.
 */
export function rigFrom(head: Head, world: World, options: { random?: Random } = {}): Rig {
  const ids = [...head.seats];
  ensureCounts(head, world);
  const random = options.random ?? createRandom(head.seed + 1);
  const events: Event[] = [];
  const scratch = newScratch();
  const ctxFor = (): RealtimeContext<Event, World> => ({
    tick: rig.tick,
    random,
    seats: ids,
    emit: (e) => events.push(e),
    owner: rig.owner,
    keep: () => {
      throw new Error("Mine or Die keeps nothing in the host store any more (2C)");
    },
    world,
  });
  const player = (seat: number) => {
    const p = head.players[ids[seat] as string];
    if (!p) throw new Error("no seat");
    return p;
  };

  const rig: Rig = {
    head,
    world,
    state: liveState(head, world),
    copy: () => joinState(head, dataOf(world)),
    ids,
    scratch,
    tick: 0,
    owner: ids[0] ?? null,
    connected: ids.map(() => true),
    events,
    ctx: ctxFor,
    step(controls = []) {
      const from = events.length;
      rig.tick += 1;
      const inputs: TickInput<Controls>[] = ids.map((id, seat) => ({
        player: id,
        seat,
        controls: controls[seat] ?? NEUTRAL_CONTROLS,
        fresh: controls[seat] !== undefined,
        shots: [],
        connected: rig.connected[seat] ?? true,
      }));
      game.tick(head, scratch, inputs, ctxFor());
      return events.slice(from);
    },
    run(n, controls = []) {
      const from = events.length;
      for (let i = 0; i < n; i++) rig.step(controls);
      return events.slice(from);
    },
    act(seat, action) {
      const from = events.length;
      const ctx: ActionContext<Event, World> = { ...ctxFor(), timing: null };
      game.action(head, scratch, ids[seat] as string, action, ctx);
      return events.slice(from);
    },
    place(seat, x, y) {
      const p = player(seat);
      p.x = x;
      p.y = y;
    },
    give(seat, item, n) {
      const left = addItem(invOf(world, ids[seat] as string), item, n);
      if (left > 0) throw new Error("inventory full");
    },
    find(match) {
      const c = head.settings.side / 2;
      for (let r = 0; r < head.settings.side / 2; r++) {
        for (let y = c - r; y <= c + r; y++) {
          for (let x = c - r; x <= c + r; x++) {
            if (Math.max(Math.abs(x - c), Math.abs(y - c)) !== r) continue;
            if (match(tileAt(world, x, y), x, y)) return { x, y };
          }
        }
      }
      return null;
    },
    plant(x, y) {
      const { key, index } = locate(x, y);
      const delta = deltaOf(world, key);
      const trees = delta.trees ?? {};
      delta.trees = trees;
      trees[index] = 1;
      world.overview.touch(x, y);
    },
    put(kind, x, y, rot, by = ids[0] as string) {
      const { key, index } = locate(x, y);
      const delta = deltaOf(world, key);
      const b: Building = { id: world.nextId, kind, x, y, rot, by };
      world.nextId += 1;
      delta.b = { ...delta.b, [index]: b };
      touchBuildings(world);
      world.overview.buildingAdded(x, y);
      if (kind === "belt") delta.belt = { ...delta.belt, [index]: { q: [] } };
      else if (kind === "splitter") {
        delta.split = { ...delta.split, [index]: { q: [] } };
      } else if (kind === "arm") delta.arm = { ...delta.arm, [index]: { p: 0, t: 0 } };
      else if (kind === "chest") delta.chest = { ...delta.chest, [index]: emptyChest() };
      else if (KINDS[kind].works) {
        delta.machine = { ...delta.machine, [index]: emptyMachine() };
      } else {
        const ore = defaultOre(world, x, y) ?? "iron-ore";
        delta.mine = { ...delta.mine, [index]: { held: null, t: 0, ore } };
        for (const t of footprint("mine", x, y)) {
          if (tileAt(world, t.x, t.y).ore === null) continue;
          const at = locate(t.x, t.y);
          const d = deltaOf(world, at.key);
          d.taken = { ...d.taken, [at.index]: d.taken?.[at.index] ?? 0 };
        }
      }
      return b;
    },
    mineSpot(ore = "iron-ore", minOre = 1) {
      const c = head.settings.side / 2;
      for (let r = 0; r < head.settings.side / 2 - 2; r++) {
        for (let y = c - r; y <= c + r; y++) {
          for (let x = c - r; x <= c + r; x++) {
            if (Math.max(Math.abs(x - c), Math.abs(y - c)) !== r) continue;
            const tiles = footprint("mine", x, y).map((t) => tileAt(world, t.x, t.y));
            const free = footprint("mine", x, y).every(
              (t, i) =>
                (tiles[i] as WorldTile).ground === GROUND &&
                !(tiles[i] as WorldTile).tree &&
                !isPit(world, t.x, t.y),
            );
            if (free && tiles.filter((t) => t.ore === ore).length >= minOre) return { x, y };
          }
        }
      }
      return null;
    },
    fill(x, y, q, front = BELT_TICKS_PER_TILE) {
      const belt = rig.beltAt(x, y) ?? rig.splitAt(x, y);
      if (!belt) throw new Error("no belt there");
      const items = q.flatMap(([item, n]) => Array.from({ length: n }, () => item));
      belt.q = items.map((item, j) => {
        const pos = front - j * BELT_GAP;
        if (pos < 0) throw new Error("does not fit behind the front item");
        return [item, pos];
      });
    },
    beltAt(x, y) {
      const { key, index } = locate(x, y);
      return world.chunks[key]?.belt?.[index];
    },
    splitAt(x, y) {
      const { key, index } = locate(x, y);
      return world.chunks[key]?.split?.[index];
    },
    armAt(x, y) {
      const { key, index } = locate(x, y);
      return world.chunks[key]?.arm?.[index];
    },
    chestAt(x, y) {
      const { key, index } = locate(x, y);
      return world.chunks[key]?.chest?.[index];
    },
    mineAt(x, y) {
      const { key, index } = locate(x, y);
      return world.chunks[key]?.mine?.[index];
    },
    machineAt(x, y) {
      const { key, index } = locate(x, y);
      return world.chunks[key]?.machine?.[index];
    },
  };
  return rig;
}
