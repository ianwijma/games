/**
 * A small rig for testing the pure rules without the real-time runtime: it builds a round with
 * `game.setup`, steps it with given inputs and collects events.
 */
import { createRandom, type Random } from "@games/game";
import type { ActionContext, RealtimeContext, ShotTiming, TickInput } from "@games/realtime";
import { game } from "./game";
import {
  type Action,
  type Config,
  type Controls,
  type Event,
  NEUTRAL_CONTROLS,
  type Scratch,
  type State,
} from "./rules/types";

/** A generator that always answers 0.5: every spread offset is exactly zero. */
export const zeroSpreadRandom: Random = {
  next: () => 0.5,
  int: () => 0,
  pick: (items) => items[0] as never,
  shuffle: (items) => items,
};

export interface RigOptions {
  map?: "test" | "board";
  /** Room settings beyond the map (`validateConfig` is not applied: `setup` fills the defaults). */
  config?: Partial<Config>;
  /** Constant-0.5 random during play: no spread. */
  zeroSpread?: boolean;
  /** Keep the initial loot. Default: cleared. */
  keepLoot?: boolean;
  /** Leave everyone on their drop-in card. Default: landed. */
  gliding?: boolean;
  seed?: number;
  /** Player id length, to test the biggest save. */
  idLength?: number;
}

export interface Rig {
  state: State;
  scratch: Scratch;
  /** The last tick simulated (0 = the state `setup` made). */
  tick: number;
  /** Every event emitted so far, in order. */
  events: Event[];
  disconnected: Set<number>;
  /** `shots[seat]`: the latched shot timings handled this tick (a tap with fire released). */
  step(controls?: (Controls | undefined)[], shots?: (ShotTiming[] | undefined)[]): Event[];
  /** Runs `n` ticks with the same controls; returns all events. */
  run(n: number, controls?: (Controls | undefined)[]): Event[];
  act(seat: number, action: Action): Event[];
  gone(seat: number): Event[];
  place(seat: number, x: number, y: number, aim?: number): void;
  /** Puts a card on the ground without an event. */
  putLoot(kind: number, x: number, y: number, mag?: number): number;
}

export function createRig(players: number, options: RigOptions = {}): Rig {
  const ids = Array.from({ length: players }, (_, i) => `p${i}`.padEnd(options.idLength ?? 2, "x"));
  const setupRandom = createRandom(options.seed ?? 12345);
  const state = game.setup({
    players: ids.map((id) => ({ id, name: id })),
    config: { map: options.map ?? "test", ...options.config },
    random: setupRandom,
    round: 1,
  });
  if (!options.keepLoot) state.loot = [];
  // Landed already (a "ground" drop-in keeps the spots it chose).
  if (!options.gliding) for (const p of state.players) p.gliding = false;
  const scratch = game.createScratch(state, { tick: 0, seats: ids });
  const random = options.zeroSpread ? zeroSpreadRandom : createRandom((options.seed ?? 12345) + 1);
  const events: Event[] = [];

  const ctxFor = (): RealtimeContext<Event> => ({
    tick: rig.tick,
    random,
    seats: ids,
    emit: (e) => events.push(e),
    owner: null,
    keep: () => {},
  });

  const rig: Rig = {
    state,
    scratch,
    tick: 0,
    events,
    disconnected: new Set(),
    step(controls = [], shots = []) {
      const from = events.length;
      rig.tick += 1;
      const inputs: TickInput<Controls>[] = ids.map((player, seat) => ({
        player,
        seat,
        controls: controls[seat] ?? NEUTRAL_CONTROLS,
        fresh: controls[seat] !== undefined,
        shots: shots[seat] ?? [],
        connected: !rig.disconnected.has(seat),
      }));
      game.tick(state, scratch, inputs, ctxFor());
      return events.slice(from);
    },
    run(n, controls = []) {
      const from = events.length;
      for (let i = 0; i < n; i++) rig.step(controls);
      return events.slice(from);
    },
    act(seat, action) {
      const from = events.length;
      const ctx: ActionContext<Event> = { ...ctxFor(), timing: null };
      game.action(state, scratch, ids[seat] as string, action, ctx);
      return events.slice(from);
    },
    gone(seat) {
      const from = events.length;
      game.playerGone(state, scratch, ids[seat] as string, ctxFor());
      return events.slice(from);
    },
    place(seat, x, y, aim) {
      const p = state.players[seat];
      if (!p) throw new Error("no seat");
      p.x = x;
      p.y = y;
      if (aim !== undefined) p.aim = aim;
    },
    putLoot(kind, x, y, mag) {
      const id = state.nextLoot++;
      state.loot.push(mag === undefined ? [id, kind, x, y] : [id, kind, x, y, mag]);
      return id;
    },
  };
  return rig;
}
