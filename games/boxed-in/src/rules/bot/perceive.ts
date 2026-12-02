/**
 * What a bot may know: exactly what a person in its seat could. The host state knows everything,
 * so every read of another player goes through here.
 *
 * - Players: only those its own view (pose, aim, active gun, the round's vision setting) shows,
 *   the dots the minimap shows (positions only), and what it hears.
 * - Sounds: the client's sound rings (gun shots, swings, hits, knock-outs) give a place to turn towards.
 * - The lid: the current and the next rectangle and the countdown, as the HUD shows them.
 * - Cards are handled in `brain.ts` (`CARD_SIGHT`, `CARD_FLIP`).
 */
import { RADAR_NEAR, rulesOf } from "../config";
import type { MapData } from "../map";
import { type Player, type Scratch, SOUND, type State } from "../types";
import { angleDiff, FOV, type Viewer, viewerFor, viewerSeesToken } from "../vision";
import { LID_PHASES, lidAt } from "../zone";

/**
 * How far a person hears things, in tokens: the client's sound rings (`HEAR` in `client/sound.ts`),
 * copied here because the rules must not import the client. Keep the two in step.
 */
export const HEAR = { shot: 38, swing: 14, hit: 16, ko: 24 } as const;
/** How far a swing, a hit or a knock-out carries (a shot is handled on its own). */
function reachOf(kind: number): number {
  switch (kind) {
    case SOUND.swing:
      return HEAR.swing;
    case SOUND.hit:
      return HEAR.hit;
    case SOUND.ko:
      return HEAR.ko;
    default:
      return 0;
  }
}
/** A person sees face-down cards anywhere on screen (walls do not hide them). */
export const CARD_SIGHT = 24;
/** A card shows what it is once the token is this close (it flips). */
export const CARD_FLIP = 1.9;

export interface Seen {
  seat: number;
  x: number;
  y: number;
  d: number;
}

export interface LidView {
  /** The lid now. */
  cur: number[];
  /** The rectangle it closes to next (the HUD's outline), null once closed. */
  next: number[] | null;
  shrinking: boolean;
  /** Real ticks until the next shrink starts; 0 while shrinking or closed. */
  left: number;
  /** Real ticks the warning lasts in all (0 outside a warning): `1 - left / span` is how far along it is. */
  span: number;
  /** 1-based stage (6 when closed). */
  stage: number;
}

export interface Percept {
  viewer: Viewer;
  /** Players in view, nearest first. */
  foes: Seen[];
  /** Minimap dots not in view (radar near/all), nearest first. */
  dots: Seen[];
  /** The nearest sound it heard since its last think, or null. */
  heard: Seen | null;
  /** Where the shot came from when it was hurt by a bullet (a person sees the trail). */
  shooter: Seen | null;
  lid: LidView | null;
  /** Players still in (the HUD counter). */
  alive: number;
}

/** The lid as the HUD shows it at `tick`. Null when the round has no lid. */
export function lidView(state: State, tick: number): LidView | null {
  const lid = state.lid;
  if (lid.off || lid.r.length === 0) return null;
  const pace = lid.pace ?? 1;
  const now = lidAt(lid.r, tick, pace, lid.k, lid.at);
  const ph = LID_PHASES[now.phase];
  const closed = !ph || ph.kind === "closed";
  const next = closed ? null : (lid.r[ph.stage] ?? null);
  const left = ph?.kind === "warn" ? Math.max(0, (ph.end * lid.k) / pace + lid.at - tick) : 0;
  const span = ph?.kind === "warn" ? ((ph.end - ph.start) * lid.k) / pace : 0;
  return {
    cur: now.rect,
    next,
    shrinking: ph?.kind === "shrink",
    left,
    span,
    stage: ph?.stage ?? 6,
  };
}

/** Everything one bot notices this think. `since`: the first tick whose sounds are new. */
export function perceive(
  state: State,
  scratch: Scratch | undefined,
  map: MapData,
  seat: number,
  me: Player,
  tick: number,
  since: number,
): Percept {
  const rules = rulesOf(state);
  const gun = me.guns[me.slot];
  const viewer = viewerFor(map, me, gun ? gun[0] : null, rules.vision);
  const reach = rules.vision === "full" ? FOV.fullRange : Math.max(viewer.range, viewer.near) + 0.5;
  const radar =
    rules.radar === "all" ? Number.POSITIVE_INFINITY : rules.radar === "near" ? RADAR_NEAR : 0;
  const foes: Seen[] = [];
  const dots: Seen[] = [];
  let alive = 0;
  for (let s = 0; s < state.players.length; s++) {
    const o = state.players[s] as Player;
    if (!o.alive) continue;
    alive++;
    if (s === seat || o.gliding) continue;
    const d = Math.hypot(o.x - me.x, o.y - me.y);
    if (d <= reach + 0.5 && viewerSeesToken(viewer, o.x, o.y))
      foes.push({ seat: s, x: o.x, y: o.y, d });
    else if (d <= radar) dots.push({ seat: s, x: o.x, y: o.y, d });
  }
  foes.sort((a, b) => a.d - b.d || a.seat - b.seat);
  dots.sort((a, b) => a.d - b.d || a.seat - b.seat);

  let heard: Seen | null = null;
  let shooter: Seen | null = null;
  if (scratch) {
    // Newest last: walk back to the first one it has not heard yet.
    // `scratch.heard` is not drained by snapshots. Newest last: walk back to the first one it has
    // not heard yet.
    const list = scratch.heard;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i] as number[];
      if ((s[0] as number) < since) break;
      const owner = s[4] as number;
      if (owner === seat) continue;
      const x = (s[1] as number) / 32;
      const y = (s[2] as number) / 32;
      const d = Math.hypot(x - me.x, y - me.y);
      if (s[3] === SOUND.shot) {
        if (d <= HEAR.shot && (!heard || d < heard.d)) heard = { seat: owner, x, y, d };
        // Coming this way: where it is hurt from.
        const toMe = Math.atan2(me.y - y, me.x - x);
        if (
          d > 0.5 &&
          d <= HEAR.shot &&
          Math.abs(angleDiff((s[5] as number) / 1000, toMe)) < 0.25
        ) {
          if (!shooter || d < shooter.d) shooter = { seat: owner, x, y, d };
        }
      } else if (d <= reachOf(s[3] as number) && (!heard || d < heard.d)) {
        heard = { seat: owner, x, y, d };
      }
    }
  }
  return { viewer, foes, dots, heard, shooter, lid: lidView(state, tick), alive };
}
