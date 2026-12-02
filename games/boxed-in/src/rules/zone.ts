/**
 * The box lid (plan S6): a rectangle that closes in stages. Each stage first shows the next
 * rectangle (warn), then shrinks to it (shrink). Outside the lid a token takes damage a second
 * (armour does not help). After the last shrink the lid is closed completely, nobody is inside,
 * and everyone left keeps taking damage until one remains.
 *
 * The schedule starts after the drop-in glide plus a grace period (`lid.at`), then runs about
 * 7 minutes at normal speed (`lid.k` scales its time), then a few seconds of closed-lid damage.
 */
import type { Random } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { type Event, type State, TICK_RATE } from "./types";
import { isFree, mapOf, pl, q3, q4 } from "./world";

type Ctx = RealtimeContext<Event>;

export interface LidStage {
  /** Seconds the next rectangle is shown before it starts closing. */
  warn: number;
  /** Seconds the lid takes to close to the next rectangle. */
  shrink: number;
  /** Damage a second outside the lid while this stage shrinks and until the next one starts. */
  dps: number;
  /** Side length of the next rectangle compared to the previous one; 0 = closes completely. */
  frac: number;
}

/** The "normal" schedule. The room setting scales its time (never its damage) by `LID_K`. */
export const LID_STAGES: readonly LidStage[] = [
  { warn: 60, shrink: 60, dps: 2, frac: 0.65 },
  { warn: 45, shrink: 50, dps: 4, frac: 0.6 },
  { warn: 40, shrink: 40, dps: 6, frac: 0.55 },
  { warn: 30, shrink: 35, dps: 9, frac: 0.5 },
  { warn: 25, shrink: 30, dps: 14, frac: 0 },
];

export type LidSpeed = "slow" | "normal" | "fast";
export const LID_SPEEDS: readonly LidSpeed[] = ["slow", "normal", "fast"];
/** Time factor per setting: the schedule's seconds are multiplied by this. */
export const LID_K: Record<LidSpeed, number> = { slow: 1.4, normal: 1, fast: 0.65 };
/** Real seconds after the drop-in glide before the schedule starts (not scaled by `LID_K`). */
export const LID_GRACE_S: Record<LidSpeed, number> = { slow: 45, normal: 30, fast: 15 };
/** Damage a second everywhere once the lid is closed. */
export const CLOSED_DPS = 25;

export interface LidPhase {
  kind: "warn" | "shrink" | "closed";
  /** 1-based stage, or LID_STAGES.length + 1 when closed. */
  stage: number;
  start: number;
  end: number;
  dps: number;
}

/** Phases in order: warn 1, shrink 1, warn 2, shrink 2, ..., closed. Phase index = lid `n`. */
export const LID_PHASES: readonly LidPhase[] = (() => {
  const out: LidPhase[] = [];
  let t = 0;
  LID_STAGES.forEach((s, i) => {
    const before = LID_STAGES[i - 1]?.dps ?? 0;
    const w = s.warn * TICK_RATE;
    const sh = s.shrink * TICK_RATE;
    out.push({ kind: "warn", stage: i + 1, start: t, end: t + w, dps: before });
    out.push({ kind: "shrink", stage: i + 1, start: t + w, end: t + w + sh, dps: s.dps });
    t += w + sh;
  });
  out.push({
    kind: "closed",
    stage: LID_STAGES.length + 1,
    start: t,
    end: Number.POSITIVE_INFINITY,
    dps: CLOSED_DPS,
  });
  return out;
})();

/** Tick the lid is fully closed. */
export const LID_CLOSED_TICK = LID_PHASES[LID_PHASES.length - 1]?.start ?? 0;

/** The nested rectangles of a round: the whole board, then one per stage, the last a point. */
export function buildLid(state: Pick<State, "map">, random: Random): number[][] {
  const map = mapOf(state);
  const rects: number[][] = [[0, 0, map.width, map.height]];
  for (const s of LID_STAGES) {
    const [x0, y0, x1, y1] = rects[rects.length - 1] as number[];
    const w = ((x1 as number) - (x0 as number)) * s.frac;
    const h = ((y1 as number) - (y0 as number)) * s.frac;
    const spanX = (x1 as number) - (x0 as number) - w;
    const spanY = (y1 as number) - (y0 as number) - h;
    let nx = 0;
    let ny = 0;
    let found = false;
    // A token can stand at the centre of the rectangle as stored (rounded).
    const centreFree = (px: number, py: number): boolean =>
      onBoard(map, (q3(px) + q3(px + w)) / 2, (q3(py) + q3(py + h)) / 2);
    // The opening's centre must be on the board (the outline is not a rectangle).
    for (let tries = 0; tries < 8 && !found; tries++) {
      nx = (x0 as number) + random.next() * spanX;
      ny = (y0 as number) + random.next() * spanY;
      found = centreFree(nx, ny);
    }
    if (!found) {
      // Town centres, nearest to the last try first, kept inside the previous rectangle. A town
      // centre pulled in by the clamp must still be free where the opening ends up.
      const cx = nx + w / 2;
      const cy = ny + h / 2;
      const towns = map.towns
        .filter((t) => onBoard(map, t.x, t.y))
        .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
      for (const t of towns) {
        const tx = Math.min(Math.max(t.x - w / 2, x0 as number), (x0 as number) + spanX);
        const ty = Math.min(Math.max(t.y - h / 2, y0 as number), (y0 as number) + spanY);
        if (!centreFree(tx, ty)) continue;
        nx = tx;
        ny = ty;
        found = true;
        break;
      }
      if (!found) {
        // The previous opening's centre (verified, or the board's) stays the centre.
        nx = ((x0 as number) + (x1 as number)) / 2 - w / 2;
        ny = ((y0 as number) + (y1 as number)) / 2 - h / 2;
      }
    }
    rects.push([q3(nx), q3(ny), q3(nx + w), q3(ny + h)]);
  }
  return rects;
}

function onBoard(map: ReturnType<typeof mapOf>, x: number, y: number): boolean {
  return isFree(map, x, y);
}

export interface LidNow {
  /** Phase index (the lid `n`). */
  phase: number;
  rect: [number, number, number, number];
  dps: number;
}

/**
 * Where the lid is at `tick`, given the state's rectangles, the time factor `k` and the start tick
 * `at`. Before `at` it is phase 0: full board, no damage. Also used by the client to draw it.
 */
export function lidAt(
  rects: readonly number[][],
  realTick: number,
  pace = 1,
  k = 1,
  at = 0,
): LidNow {
  const tick = (Math.max(0, realTick - at) / k) * pace;
  let i = 0;
  while (i < LID_PHASES.length - 1 && tick >= (LID_PHASES[i] as LidPhase).end) i++;
  const ph = LID_PHASES[i] as LidPhase;
  const rectAt = (n: number) => (rects[n] ?? rects[0] ?? [0, 0, 0, 0]) as number[];
  let rect: number[];
  if (ph.kind === "closed") {
    rect = rectAt(LID_STAGES.length);
  } else if (ph.kind === "warn") {
    rect = rectAt(ph.stage - 1);
  } else {
    const f = Math.max(0, Math.min(1, (tick - ph.start) / (ph.end - ph.start)));
    const a = rectAt(ph.stage - 1);
    const b = rectAt(ph.stage);
    rect = a.map((v, k) => v + ((b[k] as number) - v) * f);
  }
  return {
    phase: i,
    rect: rect as [number, number, number, number],
    dps: ph.dps,
  };
}

/** Strictly inside: a closed (zero-size) lid holds nobody, not even a token at its centre. */
export function insideLid(rect: readonly number[], x: number, y: number): boolean {
  return (
    x >= (rect[0] as number) &&
    x < (rect[2] as number) &&
    y >= (rect[1] as number) &&
    y < (rect[3] as number)
  );
}

/**
 * Runs the rest of the schedule `factor` times faster from `tick` on, without a jump: the schedule
 * clock `(tick - at) / k` is the same at `tick`, and ticks every `factor` times faster after. Damage
 * a second per phase is unchanged (it is the schedule's time that is scaled). No lid, nothing to do.
 */
export function speedUpLid(lid: State["lid"], tick: number, factor: number): void {
  if (lid.off) return;
  lid.at = tick - (tick - lid.at) / factor;
  lid.k /= factor;
}

/** One tick of the lid: phase change event and damage outside it. */
export function stepZone(state: State, ctx: Ctx): void {
  if (state.lid.off) return;
  const pace = state.lid.pace ?? 1;
  const now = lidAt(state.lid.r, ctx.tick, pace, state.lid.k, state.lid.at);
  if (now.phase !== state.lid.n) {
    state.lid.n = now.phase;
    ctx.emit({ t: "lid", stage: now.phase });
  }
  if (now.dps <= 0) return;
  const dmg = (now.dps * pace) / TICK_RATE;
  for (let seat = 0; seat < state.players.length; seat++) {
    const p = pl(state, seat);
    if (!p.alive || p.gliding || insideLid(now.rect, p.x, p.y)) continue;
    p.hp = q4(p.hp - dmg);
  }
}
