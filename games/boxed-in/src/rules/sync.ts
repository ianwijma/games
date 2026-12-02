/**
 * What goes to the guests: the snapshot (positions, shots), and the events that keep a guest's copy
 * of loot, inventories, lid, alive flags and placements equal to the host's (`applyEvent`).
 * Health, armour and positions are in the snapshot instead.
 */
import type { Point } from "@games/realtime";
import { startRush } from "./bet";
import { firstBotSeat } from "./bot/seats";
import { newHistory } from "./lagcomp";
import { applyInventory } from "./loot";
import { walkAll } from "./movement";
import {
  type Controls,
  type Event,
  FLAG,
  KIND,
  type Scratch,
  type Snapshot,
  type State,
} from "./types";
import { mapOf } from "./world";

/** A new host's scratch: the whole history holds the (restored) positions of `ctx.tick`. */
export function createScratchFor(state: State, ctx?: { tick: number }): Scratch {
  return {
    history: newHistory(state, ctx?.tick ?? 0),
    shots: [],
    swings: [],
    heard: [],
    claims: [],
    leaving: [],
  };
}

const TURN = Math.PI * 2;

export function aimCode(aim: number): number {
  return Math.round(((((aim % TURN) + TURN) % TURN) / TURN) * 256) % 256;
}

/** Builds the shared snapshot and drains the shots and swings recorded since the last one. */
export function snapshotOf(state: State, scratch: Scratch): Snapshot {
  const p = state.players.map((o) => {
    const gun = o.guns[o.slot];
    const flags =
      (o.alive ? FLAG.alive : 0) |
      (o.gliding ? FLAG.gliding : 0) |
      (o.reloadAt > 0 ? FLAG.reloading : 0) |
      (o.healAt > 0 ? FLAG.healing : 0) |
      ((gun ? gun[0] + 1 : 0) * FLAG.gunShift) |
      (o.melee === KIND.rulebook ? FLAG.rulebook : 0);
    return [
      Math.round(o.x * 32),
      Math.round(o.y * 32),
      aimCode(o.aim),
      o.alive ? Math.ceil(Math.max(0, o.hp)) : 0,
      o.armour,
      flags,
      gun ? gun[1] : 0,
      o.ammo,
    ];
  });
  return { p, b: scratch.shots.splice(0), m: scratch.swings.splice(0) };
}

export function applyEventTo(state: State, e: Event): void {
  switch (e.t) {
    case "spawn":
      state.loot.push([...e.loot] as typeof e.loot);
      state.nextLoot = Math.max(state.nextLoot, e.loot[0] + 1);
      break;
    case "take": {
      const i = state.loot.findIndex((l) => l[0] === e.id);
      if (i >= 0) state.loot.splice(i, 1);
      break;
    }
    case "inv": {
      const p = state.players[e.seat];
      if (p) applyInventory(p, e.inv);
      break;
    }
    case "ko": {
      const p = state.players[e.seat];
      if (p) {
        p.alive = false;
        p.gliding = false;
        p.hp = 0;
        p.place = e.place;
      }
      break;
    }
    case "lid":
      state.lid.n = e.stage;
      break;
    case "land": {
      const p = state.players[e.seat];
      if (p) {
        p.gliding = false;
        p.x = e.x;
        p.y = e.y;
      }
      break;
    }
    case "bet":
      // `picks` has one entry per person's seat (the bots sit after them).
      state.bet = {
        until: e.until,
        rush: 0,
        picks: Array.from({ length: firstBotSeat(state) }, (_, seat) =>
          state.gone?.includes(seat) ? -2 : -1,
        ),
      };
      break;
    case "pick":
      // -2: the person left the room (the host's `markGone`); keep the same list here.
      if (e.on === -2 && state.bots) {
        const gone = state.gone ?? [];
        if (!gone.includes(e.seat)) gone.push(e.seat);
        state.gone = gone;
      }
      if (state.bet) state.bet.picks[e.seat] = e.on;
      break;
    case "rush":
      startRush(state, e.tick);
      break;
    case "win": {
      const p = state.players[e.seat];
      if (p) p.place = 1;
      state.over = true;
      break;
    }
  }
}

/** Own-movement prediction: replay unhandled controls from the viewer's pose in the snapshot. */
export function predictFrom(
  snapshot: Snapshot,
  seat: number,
  controls: readonly Controls[],
  world: State,
): Point | null {
  const row = snapshot.p[seat];
  if (!row) return null;
  const flags = row[5] as number;
  if (!(flags & FLAG.alive) || flags & FLAG.gliding) return null;
  const [x, y] = walkAll(mapOf(world), (row[0] as number) / 32, (row[1] as number) / 32, controls);
  return { x, y };
}
