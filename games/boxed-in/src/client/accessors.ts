/**
 * The ONE place the client reads the rules' wire shapes (`Snapshot` rows, `State` fields). The
 * renderer, scene, animation and sound modules only call these functions, so a change to the
 * snapshot or state shape is a change here and nowhere else.
 *
 * Everything is read defensively: a missing row or field gives a neutral value, never a throw.
 */
import type { RoundState } from "@games/realtime";
import { DEFAULT_RULES, type RoundRules } from "../rules/config";
import type { MapData } from "../rules/map";
import { FLAG, type LootEntry, type Snapshot, type State } from "../rules/types";
import { mapById } from "../rules/world";

export type Game = RoundState<State>;

const TURN = Math.PI * 2;

// -- snapshot ----------------------------------------------------------------

/** One seat of a snapshot, decoded. Filled in place by `readRow` (no allocation). */
export interface SeatRow {
  /** World units. */
  x: number;
  y: number;
  /** Radians. */
  aim: number;
  hp: number;
  armour: number;
  alive: boolean;
  gliding: boolean;
  reloading: boolean;
  /** A bandage is being applied. */
  healing: boolean;
  /** Active gun kind code (0..4), or -1 for none. */
  gun: number;
  rulebook: boolean;
  /** Rounds in the active magazine, or null when the row does not carry it. */
  mag: number | null;
  /** The shared ammo reserve, or null when the row does not carry it. */
  ammo: number | null;
}

export function newSeatRow(): SeatRow {
  return {
    x: 0,
    y: 0,
    aim: 0,
    hp: 0,
    armour: 0,
    alive: false,
    gliding: false,
    reloading: false,
    healing: false,
    gun: -1,
    rulebook: false,
    mag: null,
    ammo: null,
  };
}

export function snapSeatCount(s: Snapshot): number {
  return s.p?.length ?? 0;
}

/** Decodes seat `seat` into `out`. Returns false when the snapshot has no such seat. */
export function readRow(s: Snapshot, seat: number, out: SeatRow): boolean {
  const row = s.p?.[seat];
  if (!row) return false;
  const flags = row[5] ?? 0;
  out.x = (row[0] ?? 0) / 32;
  out.y = (row[1] ?? 0) / 32;
  out.aim = ((row[2] ?? 0) / 256) * TURN;
  out.hp = row[3] ?? 0;
  out.armour = row[4] ?? 0;
  out.alive = (flags & FLAG.alive) !== 0;
  out.gliding = (flags & FLAG.gliding) !== 0;
  out.reloading = (flags & FLAG.reloading) !== 0;
  out.healing = (flags & FLAG.healing) !== 0;
  out.gun = ((flags >> 3) & 7) - 1;
  out.rulebook = (flags & FLAG.rulebook) !== 0;
  out.mag = typeof row[6] === "number" ? row[6] : null;
  out.ammo = typeof row[7] === "number" ? row[7] : null;
  return true;
}

/** A shot (one bullet or pellet) fired since the previous snapshot. */
export interface ShotRec {
  x: number;
  y: number;
  angle: number;
  /** Gun kind code. */
  gun: number;
  seat: number;
  tick: number;
}

export function readShots(s: Snapshot): ShotRec[] {
  const out: ShotRec[] = [];
  for (const b of s.b ?? []) {
    out.push({
      x: (b[0] ?? 0) / 32,
      y: (b[1] ?? 0) / 32,
      angle: (b[2] ?? 0) / 1000,
      gun: b[3] ?? 0,
      seat: b[4] ?? 0,
      tick: b[5] ?? 0,
    });
  }
  return out;
}

/** A melee swing since the previous snapshot. */
export interface SwingRec {
  seat: number;
  angle: number;
  tick: number;
  /** Melee kind code (5 flick, 6 rulebook). */
  kind: number;
}

export function readSwings(s: Snapshot): SwingRec[] {
  const out: SwingRec[] = [];
  for (const m of s.m ?? []) {
    out.push({ seat: m[0] ?? 0, angle: (m[1] ?? 0) / 1000, tick: m[2] ?? 0, kind: m[3] ?? 5 });
  }
  return out;
}

// -- round copy --------------------------------------------------------------

export function gameTick(g: Game): number {
  return g.tick;
}

export function gameSeatCount(g: Game): number {
  return g.game.players.length;
}

export function gameMap(g: Game): MapData {
  return mapById(g.game.map);
}

export function gameLoot(g: Game): readonly LootEntry[] {
  return g.game.loot ?? [];
}

/** Nested lid rectangles `[x0, y0, x1, y1]`. */
export function gameLidRects(g: Game): readonly number[][] {
  return g.game.lid?.r ?? [];
}

/** The Config `pace` the round's lid runs at (1 when absent). */
export function gameLidPace(g: Game): number {
  return g.game.lid?.pace ?? 1;
}

/** The lid's time factor `k` and the tick `at` its schedule starts. */
export function gameLidTiming(g: Game): { k: number; at: number } {
  return { k: g.game.lid?.k ?? 1, at: g.game.lid?.at ?? 0 };
}

/** Tutorial mode is on in this round (the coach shows its tips only then). */
export function gameTutorial(g: Game): boolean {
  return g.game.rules?.tutorial === true;
}

/** Room settings as the round runs them (defaults for a round saved without them). */
export function gameRules(g: Game): RoundRules {
  return g.game.rules ?? DEFAULT_RULES;
}

/** Everyone's starting and maximum health. */
export function gameMaxHp(g: Game): number {
  return gameRules(g).maxHp;
}

/** The box lid never closes in this round. */
export function gameLidOff(g: Game): boolean {
  return g.game.lid?.off === true;
}

export function gameAlive(g: Game, seat: number): boolean {
  return g.game.players[seat]?.alive ?? false;
}

/** True once a winner is decided: the round is over and nothing in it is hidden any more. */
export function gameOver(g: Game): boolean {
  return g.game.over === true;
}

export function gameAliveCount(g: Game): number {
  let n = 0;
  for (const p of g.game.players) if (p.alive) n++;
  return n;
}

/** Last known position of a seat in the round copy (used for events without a position). */
export function gamePos(g: Game, seat: number): { x: number; y: number } | null {
  const p = g.game.players[seat];
  return p ? { x: p.x, y: p.y } : null;
}
