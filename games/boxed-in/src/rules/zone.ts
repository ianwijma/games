/**
 * The box lid (plan S6): a rectangle that closes in stages. Each stage first shows the next
 * rectangle (warn), then shrinks to it (shrink). Outside the lid a token takes damage a second
 * (armour does not help). After the last shrink the lid is closed completely, nobody is inside,
 * and everyone left keeps taking damage until one remains.
 *
 * The whole schedule runs from tick 0 of the round: about 4.5 minutes, then a few seconds of
 * closed-lid damage.
 */
import type { Random } from "@games/game";
import type { RealtimeContext } from "@games/realtime";
import { type Event, type State, TICK_RATE } from "./types";
import { mapOf, pl, q3, q4 } from "./world";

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

export const LID_STAGES: readonly LidStage[] = [
  { warn: 45, shrink: 30, dps: 2, frac: 0.65 },
  { warn: 30, shrink: 25, dps: 4, frac: 0.6 },
  { warn: 25, shrink: 25, dps: 7, frac: 0.55 },
  { warn: 20, shrink: 20, dps: 11, frac: 0.5 },
  { warn: 15, shrink: 20, dps: 16, frac: 0 },
];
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
    const nx = (x0 as number) + random.next() * ((x1 as number) - (x0 as number) - w);
    const ny = (y0 as number) + random.next() * ((y1 as number) - (y0 as number) - h);
    rects.push([q3(nx), q3(ny), q3(nx + w), q3(ny + h)]);
  }
  return rects;
}

export interface LidNow {
  /** Phase index (the lid `n`). */
  phase: number;
  rect: [number, number, number, number];
  dps: number;
}

/** Where the lid is at `tick`, given the state's rectangles. Also used by the client to draw it. */
export function lidAt(rects: readonly number[][], realTick: number, pace = 1): LidNow {
  const tick = realTick * pace;
  let i = 0;
  while (i < LID_PHASES.length - 1 && tick >= (LID_PHASES[i] as LidPhase).end) i++;
  const ph = LID_PHASES[i] as LidPhase;
  const at = (k: number) => (rects[k] ?? rects[0] ?? [0, 0, 0, 0]) as number[];
  let rect: number[];
  if (ph.kind === "closed") {
    rect = at(LID_STAGES.length);
  } else if (ph.kind === "warn") {
    rect = at(ph.stage - 1);
  } else {
    const f = Math.max(0, Math.min(1, (tick - ph.start) / (ph.end - ph.start)));
    const a = at(ph.stage - 1);
    const b = at(ph.stage);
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

/** One tick of the lid: phase change event and damage outside it. */
export function stepZone(state: State, ctx: Ctx): void {
  const pace = state.lid.pace ?? 1;
  const now = lidAt(state.lid.r, ctx.tick, pace);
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
