/**
 * The bots' brain. Pure and deterministic: it reads the round, the bot's memory and the tick, and
 * returns what a person's device would send (held controls and one-off actions).
 *
 * Fair play: everything a bot knows about others comes from `perceive` (its own view, minimap dots,
 * sounds, the HUD's lid) and from cards it is close enough to flip. Its own state is fully known.
 *
 * Shape of a think (every `THINK` ticks per bot, staggered by seat):
 *   glide -> land -> loot -> rotate into the lid -> fight / flee / heal -> endgame.
 * A personality (`personality.ts`) turns the knobs of those shared behaviours; the level sets the
 * reaction time and the aim. Between two thinks the bot holds its controls (`BotMem.c`).
 */
import { maxHpOfSeat, rulesOf } from "../config";
import { healCapOf } from "../loot";
import type { MapData } from "../map";
import {
  type Action,
  type Controls,
  isArmourKind,
  isGunKind,
  KIND,
  type LootEntry,
  type Player,
  type Scratch,
  type State,
  TICK_RATE,
} from "../types";
import { angleDiff } from "../vision";
import { GUNS, MELEE, RULES } from "../weapons";
import { isFree, mapOf, segmentWallHit } from "../world";
import { steer } from "./nav";
import {
  CARD_FLIP,
  CARD_SIGHT,
  HEAR,
  type LidView,
  lidView,
  perceive,
  type Seen,
} from "./perceive";
import { gunValue, LEVELS, type Level, P, PERSONAS, type Persona } from "./personality";
import { firstBotSeat, isBotSeat } from "./seats";
import { type BotMem, IGNORE_MAX, MODE } from "./types";

/** Ticks between two full thinks of one bot. */
export const THINK = 3;
/** Ticks between two progress checks (stuck detection). A multiple of `THINK`. */
const CHECK = 30;
/** Ticks a bot waits at a card it wants before taking it: about a person's second E press (0.5 s). */
export const BOT_TAKE_WAIT_TICKS = Math.round(0.5 * TICK_RATE);
/** Ticks without a foe in sight before it bandages up (breaking line of sight comes first). */
const HEAL_HOLDOFF = 9;
const TAU = Math.PI * 2;

export { firstBotSeat, isBotSeat };

/** Fresh memory for a bot; `seed` is drawn from the round's generator at setup. */
export function newBotMem(personality: number, seed: number): BotMem {
  return {
    k: personality,
    rng: seed >>> 0,
    c: [0, 0, 0, 0],
    m: MODE.fresh,
    g: [0, 0, 0],
    h: 0,
    p: [0, 0],
  };
}

export interface BotOutput {
  /** Held controls per bot, in `state.bots` order. */
  controls: Controls[];
  /** One-off actions to try this tick. A refused one (GameError) is simply dropped. */
  actions: [seat: number, action: Action][];
}

/**
 * One tick of every bot. Mutates `state.bots` only. `scratch` (host-only) carries the recent shots
 * and swings a bot may hear; without it the bots are deaf.
 */
export function stepBots(state: State, tick: number, scratch?: Scratch): BotOutput {
  const bots = state.bots ?? [];
  const first = firstBotSeat(state);
  const controls: Controls[] = [];
  const actions: [number, Action][] = [];
  for (let i = 0; i < bots.length; i++) {
    const m = bots[i] as BotMem;
    const seat = first + i;
    const p = state.players[seat];
    if (!p?.alive) {
      controls.push({ x: 0, y: 0, aim: p?.aim ?? 0, fire: false });
      continue;
    }
    // One failing bot (a corrupt memory, a bug) stands still; the others carry on.
    const mark = actions.length;
    try {
      if (m.m === MODE.fresh || (tick + seat) % THINK === 0) {
        think(state, scratch, seat, p, m, tick, actions);
      }
      const c = m.c;
      const ok = [c[0], c[1], c[2]].every((v) => typeof v === "number" && Number.isFinite(v));
      controls.push(
        ok
          ? { x: c[0], y: c[1], aim: c[2], fire: c[3] === 1 }
          : { x: 0, y: 0, aim: p.aim, fire: false },
      );
    } catch {
      actions.length = mark;
      controls.push({ x: 0, y: 0, aim: p.aim, fire: false });
    }
  }
  return { controls, actions };
}

// -- small helpers -------------------------------------------------------------------------------

/** mulberry32 on the bot's own state: 0 <= r < 1. */
function roll(m: BotMem): number {
  m.rng = (m.rng + 0x6d2b79f5) >>> 0;
  let t = m.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const q1 = (v: number) => Math.round(v * 10) / 10;
const q2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function wrap(a: number): number {
  let r = (a + Math.PI) % TAU;
  if (r < 0) r += TAU;
  return r - Math.PI;
}

function inside(r: readonly number[], x: number, y: number, margin = 0): boolean {
  return (
    x >= (r[0] as number) + margin &&
    x < (r[2] as number) - margin &&
    y >= (r[1] as number) + margin &&
    y < (r[3] as number) - margin
  );
}

/** The point of `r` shrunk by `margin` (or its middle when too small) nearest to (x, y). */
function innerPoint(r: readonly number[], x: number, y: number, margin: number): [number, number] {
  const [x0, y0, x1, y1] = r as [number, number, number, number];
  const mx = Math.min(margin, (x1 - x0) / 2);
  const my = Math.min(margin, (y1 - y0) / 2);
  return [clamp(x, x0 + mx, x1 - mx), clamp(y, y0 + my, y1 - my)];
}

function rectDistance(r: readonly number[], x: number, y: number): number {
  const dx = Math.max((r[0] as number) - x, 0, x - (r[2] as number));
  const dy = Math.max((r[1] as number) - y, 0, y - (r[3] as number));
  return Math.hypot(dx, dy);
}

function centreOf(r: readonly number[]): [number, number] {
  return [((r[0] as number) + (r[2] as number)) / 2, ((r[1] as number) + (r[3] as number)) / 2];
}

function angleTo(p: { x: number; y: number }, x: number, y: number): number {
  return Math.atan2(y - p.y, x - p.x);
}

/** A gun in hand that can shoot now or after a reload. */
function gunUsable(p: Player): boolean {
  const g = p.guns[p.slot];
  return !!g && (g[1] > 0 || p.ammo > 0);
}

function anyGunUsable(p: Player): boolean {
  return p.guns.some((g) => !!g && (g[1] > 0 || p.ammo > 0));
}

function gunCount(p: Player): number {
  return (p.guns[0] ? 1 : 0) + (p.guns[1] ? 1 : 0);
}

function ignore(m: BotMem, id: number): void {
  const x = m.x ?? [];
  if (x.includes(id)) return;
  x.push(id);
  while (x.length > IGNORE_MAX) x.shift();
  m.x = x;
}

/**
 * Turns to look at `angle` for `ticks`, with an error: hearing gives a direction, not a spot.
 * `hurt` marks it as hurt by someone until then; a later sound keeps that mark.
 */
function notice(
  m: BotMem,
  angle: number,
  tick: number,
  ticks: number,
  err: number,
  hurt = false,
): void {
  const was = m.n !== undefined && m.n[2] === 1 && m.n[1] > tick;
  const until = Math.max(tick + ticks, was ? (m.n?.[1] ?? 0) : 0);
  const a = q2(wrap(angle + (roll(m) - 0.5) * 2 * err));
  m.n = hurt || was ? [a, until, 1] : [a, until];
}

/** Hurt by someone in the last few seconds. */
function isHurt(m: BotMem, tick: number): boolean {
  return m.n !== undefined && m.n[2] === 1 && m.n[1] > tick;
}

// -- what it wants from cards ----------------------------------------------------------------------

function heldGunValue(p: Player, slot: 0 | 1, persona: Persona): number {
  const g = p.guns[slot];
  if (!g) return -1;
  const v = gunValue(g[0], persona);
  return g[1] + p.ammo > 0 ? v : v * 0.4;
}

/**
 * What it does with a card it can see the face of: a slot to pick it into (guns, the rulebook), -1
 * to walk over it (picked up by itself), null when it does not want it.
 */
function wantCard(p: Player, persona: Persona, e: LootEntry): number | null {
  const k = e[1];
  if (isGunKind(k)) {
    for (const s of [0, 1] as const) {
      if (p.guns[s]) continue;
      const other = p.guns[s === 0 ? 1 : 0];
      return other && other[0] === k ? null : s;
    }
    const v0 = heldGunValue(p, 0, persona);
    const v1 = heldGunValue(p, 1, persona);
    const worst = v0 <= v1 ? 0 : 1;
    const held = p.guns[worst === 0 ? 1 : 0];
    if (held && held[0] === k) return null;
    return gunValue(k, persona) > Math.min(v0, v1) + 0.3 ? worst : null;
  }
  if (k === KIND.rulebook) return p.melee === KIND.rulebook ? null : 2;
  if (k === KIND.bandage) return p.heals < healCapOf(p) ? -1 : null;
  if (k === KIND.ammo) return p.ammo < RULES.ammoCap - 10 ? -1 : null;
  if (isArmourKind(k)) return k - KIND.ammo > p.armour ? -1 : null;
  if (k === KIND.diceBag) return p.bag ? null : -1;
  return null;
}

/** Whether it still goes out of its way for cards. */
function needsLoot(p: Player, persona: Persona, k: number): boolean {
  const guns = gunCount(p);
  switch (k) {
    case P.brawler:
      return guns === 0 || p.ammo < 30;
    case P.scavenger:
      return true;
    case P.prepper:
      return !kitted(p);
    case P.patcher:
      return guns === 0 || p.heals < healCapOf(p) || !p.bag || p.ammo < 30;
    case P.camper: {
      const best = Math.max(heldGunValue(p, 0, persona), heldGunValue(p, 1, persona));
      return guns === 0 || p.ammo < 40 || best < 3;
    }
    default:
      return guns === 0;
  }
}

function kitted(p: Player): boolean {
  return gunCount(p) === 2 && p.armour >= 1 && p.heals >= 2 && p.ammo >= 60;
}

// -- the think -------------------------------------------------------------------------------------

const NONE = 0;
const FIGHT = 1;
const FLEE = 2;
const AVOID = 3;

interface Mind {
  state: State;
  map: MapData;
  seat: number;
  p: Player;
  m: BotMem;
  tick: number;
  persona: Persona;
  level: Level;
  out: [number, Action][];
}

function think(
  state: State,
  scratch: Scratch | undefined,
  seat: number,
  p: Player,
  m: BotMem,
  tick: number,
  out: [number, Action][],
): void {
  const persona = PERSONAS[m.k] ?? (PERSONAS[0] as Persona);
  const level = LEVELS[rulesOf(state).bots ?? "normal"] ?? LEVELS.normal;
  const map = mapOf(state);
  const mind: Mind = { state, map, seat, p, m, tick, persona, level, out };
  if (p.gliding) {
    glide(mind);
    return;
  }
  if (m.m === MODE.fresh || m.m === MODE.glide) {
    m.m = MODE.roam;
    m.h = Math.ceil(p.hp);
    m.p = [Math.round(p.x), Math.round(p.y)];
    m.g = [q1(p.x), q1(p.y), 0];
  }
  const per = perceive(state, scratch, map, seat, p, tick, tick - THINK);
  const lid = per.lid;
  const maxHp = maxHpOfSeat(state, seat);
  const hpF = p.hp / maxHp;
  const inLid = !lid || inside(lid.cur, p.x, p.y);

  // What hurt it, what it heard.
  const hp = Math.ceil(p.hp);
  const nearest = per.foes[0];
  if (hp < m.h) {
    if (per.shooter) notice(m, angleTo(p, per.shooter.x, per.shooter.y), tick, 90, 0.15, true);
    else if (nearest) notice(m, angleTo(p, nearest.x, nearest.y), tick, 90, 0, true);
    // Hit by something it did not see coming (not the lid): look behind.
    else if (inLid) notice(m, p.aim + Math.PI, tick, 90, 0.6, true);
  }
  m.h = hp;
  if (per.heard && !nearest) {
    const h = per.heard;
    notice(m, angleTo(p, h.x, h.y), tick, 45, 0.2 + (0.3 * h.d) / HEAR.shot);
  }
  if (m.n && m.n[1] <= tick) delete m.n;

  const rush = !!state.bet && state.bet.rush > 0;
  // The endgame: few left (more without a lid, which never forces anyone together), or a tiny box.
  const late = rush || per.alive <= (lid ? 3 : 6) || (lid !== null && lid.stage >= 5);

  // The foe: whom it watches, and since when (the reaction time runs from the first sight).
  const foe = pickFoe(m, per.foes);
  let vx = 0;
  let vy = 0;
  if (foe) {
    const t = m.t;
    const same = t !== undefined && t[0] === foe.seat && tick - t[3] <= 30;
    if (same && tick > t[3] && tick - t[3] <= 6) {
      const max = (RULES.walkSpeed / TICK_RATE) * 1.5;
      vx = clamp((foe.x - t[1]) / (tick - t[3]), -max, max);
      vy = clamp((foe.y - t[2]) / (tick - t[3]), -max, max);
    }
    const ready = same ? t[4] : tick + level.react + Math.floor(roll(m) * (level.jitter + 1));
    m.t = [foe.seat, q1(foe.x), q1(foe.y), tick, ready];
  } else if (m.t && tick - m.t[3] > (rush ? 10 : persona.chase) * TICK_RATE) {
    delete m.t;
  }

  const stance = foe ? decide(mind, foe, hpF, late, rush, lid) : NONE;

  let goal: [number, number] | null = null;
  let arrive = 0.6;
  let mv: [number, number] | null = null;
  let look: number | null = null;
  let target: Seen | null = null;
  let mode: number = MODE.roam;
  let card: LootEntry | null = null;

  // Cards close enough to flip: take the ones it wants (one claim a think).
  if (!(stance === FIGHT && foe && foe.d < 6)) takeNearCards(mind);

  const healing = p.healAt !== 0;
  if (stance === FIGHT && foe) {
    mode = MODE.fight;
    // Healing: only the hot-heads (or someone in its face) shoot through it.
    const breakHeal = !healing || m.k === P.brawler || m.k === P.wildcard || foe.d < 4;
    if (gunUsable(p) && breakHeal) {
      target = foe;
      const spec = GUNS[(p.guns[p.slot] as [number, number])[0]];
      let want = Math.min(persona.range, (spec?.range ?? 10) * 0.8);
      if (rush) want = Math.min(want, 8);
      mv = fightMove(mind, foe, want);
    } else if (!gunUsable(p)) {
      goal = [foe.x, foe.y];
      arrive = 0.9;
      look = angleTo(p, foe.x, foe.y);
    } else {
      look = angleTo(p, foe.x, foe.y);
      goal = flee(mind, foe, lid);
    }
  } else if (stance === FLEE && foe) {
    mode = MODE.flee;
    goal = flee(mind, foe, lid);
    arrive = 0.5;
    // Most shoot back while backing off; the patcher just breaks contact.
    if (m.k !== P.patcher && gunUsable(p) && !healing) target = foe;
  } else if (stance === AVOID && foe && foe.d < 12) {
    look = angleTo(p, foe.x, foe.y);
  }

  // Bandage up when it is out of the line of fire: nobody in sight for a moment, or only someone far
  // off that has not been shooting at it. (Walking on while it heals is fine: only shooting, swinging
  // and reloading cancel a heal, for a person too.)
  const quiet = !foe && (!m.t || tick - m.t[3] > 20);
  const calm = foe
    ? !(isHurt(m, tick) && (m.n?.[1] ?? 0) - tick > 60) && foe.d >= persona.calm
    : !m.t || tick - m.t[3] > HEAL_HOLDOFF;
  // Long out of trouble: top up without waiting for the threshold, once no health is wasted.
  const topUp = !foe && (!m.t || tick - m.t[3] > 90) && p.hp <= maxHp - RULES.bandageHeal;
  const wantsHeal =
    hpF < persona.heal || topUp || (m.k === P.patcher && p.hp <= maxHp - RULES.bandageHeal * 0.8);
  if (calm && wantsHeal && p.heals > 0 && !healing && p.reloadAt === 0 && p.hp < maxHp && inLid) {
    out.push([seat, { type: "use" }]);
    mode = MODE.heal;
  }
  // A reload or a swap would cancel the heal it just started.
  if (mode !== MODE.heal && !healing) manageGuns(mind, foe, quiet);

  if (!goal && !mv) {
    const wanted = late ? null : cardGoal(mind, lid);
    const hunter =
      late || m.k === P.brawler || (m.k === P.wildcard && Math.floor(tick / 300 + seat) % 2 === 0);
    // Not while it bandages up: it stays out of sight for those seconds.
    if (m.t && !foe && (rush || (persona.agg >= 0.5 && mode !== MODE.heal && !healing))) {
      // Go where it last saw them.
      mode = MODE.chase;
      goal = [m.t[1], m.t[2]];
      look = angleTo(p, m.t[1], m.t[2]);
      if (Math.hypot(m.t[1] - p.x, m.t[2] - p.y) < 1.5) delete m.t;
    } else if (m.m === MODE.unstick && m.g[2] > tick) {
      mode = MODE.unstick;
      goal = [m.g[0], m.g[1]];
    } else if (rush) {
      mode = MODE.chase;
      // Towards the nearest dot, but only while that one is in the next opening: the lid is fast
      // now, so meet them inside instead of dying on the way out to them.
      const dot = per.dots[0];
      const open = lid ? (lid.next ?? lid.cur) : null;
      goal =
        dot && (!open || inside(open, dot.x, dot.y, 1))
          ? [dot.x, dot.y]
          : open
            ? centreOf(open)
            : [map.width / 2, map.height / 2];
    } else if (wanted) {
      card = wanted;
      mode = MODE.loot;
      goal = [card[2], card[3]];
      arrive = 0.3;
    } else if (hunter && (m.n || per.dots[0])) {
      mode = MODE.chase;
      const dot = per.dots[0];
      if (dot) goal = [dot.x, dot.y];
      else if (m.n) goal = [p.x + Math.cos(m.n[0]) * 10, p.y + Math.sin(m.n[0]) * 10];
    } else if (late && lid) {
      mode = MODE.lid;
      goal = innerPoint(lid.next ?? lid.cur, p.x, p.y, 2);
      if (inside(lid.next ?? lid.cur, p.x, p.y, 1.5)) goal = centreOf(lid.next ?? lid.cur);
    } else if (persona.hold >= 0.5 && anyGunUsable(p)) {
      mode = MODE.hold;
      goal = holdSpot(mind, lid);
      arrive = 0.8;
      if (Math.hypot(goal[0] - p.x, goal[1] - p.y) < 1.5) {
        const box = lid ? (lid.next ?? lid.cur) : [0, 0, map.width, map.height];
        const [cx, cy] = centreOf(box);
        // Facing out of the opening: the way people come in from.
        const outward =
          Math.hypot(p.x - cx, p.y - cy) > 1 ? angleTo({ x: cx, y: cy }, p.x, p.y) : 0;
        const dot = per.dots[0];
        look = dot ? angleTo(p, dot.x, dot.y) : outward + Math.sin((tick + seat * 17) * 0.05) * 0.9;
      }
    } else {
      mode = MODE.roam;
      goal = roamSpot(mind, lid);
    }
  }

  // The lid outranks everything but a fight it can finish where it stands.
  const lidGoal = lidTarget(lid, p, persona, rush);
  let ease = 1;
  if (lidGoal && !(stance === FIGHT && inLid && foe && foe.d < 6 && !lid?.shrinking)) {
    goal = lidGoal;
    arrive = 0.6;
    mv = null;
    if (stance !== FIGHT) mode = MODE.lid;
  } else if (
    !lidGoal &&
    !rush &&
    stance !== FIGHT &&
    stance !== FLEE &&
    mode !== MODE.chase &&
    mode !== MODE.unstick &&
    mode !== MODE.heal
  ) {
    // Not urgent yet: between errands, ease towards the next opening (slowly, a few at a time).
    const drift = lidDrift(lid, p, persona, seat);
    if (drift) {
      goal = drift;
      arrive = 1.5;
      mv = null;
      ease = 0.6;
      mode = MODE.lid;
    }
  }

  // Stuck: trying to move for a second without getting anywhere.
  if ((tick + seat) % CHECK === 0) {
    const moved = Math.hypot(p.x - m.p[0], p.y - m.p[1]);
    const trying = Math.hypot(m.c[0], m.c[1]) > 0.5;
    if (trying && moved < 1.2 && m.m !== MODE.fight && m.m !== MODE.hold) {
      if (card) ignore(m, card[0]);
      const a = roll(m) * TAU;
      mode = MODE.unstick;
      m.g = [q1(p.x + Math.cos(a) * 5), q1(p.y + Math.sin(a) * 5), tick + 45];
      goal = [m.g[0], m.g[1]];
      if (lidGoal) goal = lidGoal;
      mv = null;
    }
    m.p = [Math.round(p.x), Math.round(p.y)];
  }

  // Feet.
  let mx = 0;
  let my = 0;
  if (mv) [mx, my] = mv;
  else if (goal) {
    [mx, my] = steer(map, p.x, p.y, goal[0], goal[1], arrive);
    // No way there: pick another goal next think.
    if (mx === 0 && my === 0 && Math.hypot(goal[0] - p.x, goal[1] - p.y) > arrive + 0.5) m.g[2] = 0;
  }
  if (stance === AVOID && foe && foe.d < 12) {
    mx -= ((foe.x - p.x) / foe.d) * 0.7;
    my -= ((foe.y - p.y) / foe.d) * 0.7;
  }
  let len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
    len = 1;
  }
  if (ease < 1 && goal) {
    mx *= ease;
    my *= ease;
    len *= ease;
  }

  // Eyes and trigger.
  const cur = p.aim;
  let want = cur;
  let exact = cur;
  if (target) {
    const g = p.guns[p.slot] as [number, number];
    const spec = GUNS[g[0]];
    const flight = spec ? (target.d / spec.speed) * TICK_RATE : 0;
    const ex = target.x + vx * flight * level.lead;
    const ey = target.y + vy * flight * level.lead;
    exact = angleTo(p, ex, ey);
    const noise = (roll(m) + roll(m) + roll(m) - 1.5) * 2 * level.err * (len > 0.3 ? 1.25 : 1);
    want = exact + noise;
  } else if (look !== null) want = look;
  else if (m.n) want = m.n[0];
  else if (len > 0.1) want = Math.atan2(my, mx) + Math.sin((tick + seat * 17) * 0.06) * 0.45;
  else want = cur + 0.08;
  const turn = (level.turn * THINK) / TICK_RATE;
  const aim = wrap(cur + clamp(angleDiff(want, cur), -turn, turn));

  let fire = 0;
  if (target && m.t && tick >= m.t[4] && p.reloadAt === 0) {
    const g = p.guns[p.slot] as [number, number];
    const spec = GUNS[g[0]];
    if (spec && g[1] > 0) {
      const tol = Math.atan2(RULES.tokenRadius, target.d) + level.slop + spec.spread / 2;
      if (
        Math.abs(angleDiff(aim, exact)) <= tol &&
        target.d <= spec.range + 0.5 &&
        roll(m) < level.burst
      ) {
        fire = 1;
      }
    } else if (spec && g[1] === 0 && p.ammo > 0) out.push([seat, { type: "reload" }]);
  }

  // Swing at someone in reach.
  if (foe && m.t && tick >= m.t[4] && tick >= p.nextMelee && stance !== AVOID && !healing) {
    const spec = MELEE[p.melee - KIND.flick] ?? (MELEE[0] as (typeof MELEE)[number]);
    const keen =
      !gunUsable(p) ||
      persona.melee >= 0.6 ||
      (p.melee === KIND.rulebook && persona.melee >= 0.15) ||
      rush;
    const facing = Math.abs(angleDiff(p.aim, angleTo(p, foe.x, foe.y))) < (spec.arc / 2) * 0.85;
    if (keen && facing && foe.d <= spec.reach + RULES.tokenRadius - 0.1) {
      out.push([seat, { type: "melee" }]);
    }
  }

  m.m = mode;
  m.c = [q2(mx), q2(my), q2(aim), fire];
}

function glide(mind: Mind): void {
  const { state, p, m, tick, persona, seat, out } = mind;
  if (m.m !== MODE.glide) {
    const [lo, hi] = persona.hop;
    m.m = MODE.glide;
    m.g = [Math.round(state.glideTicks * (lo + (hi - lo) * roll(m))), 0, 0];
  }
  const lid = lidView(state, tick);
  // Not over the next opening yet: hold on a little longer (a person sees the outline).
  const ok = !lid?.next || inside(lid.next, p.x, p.y, 2) || tick >= m.g[0] + 90;
  if (tick >= m.g[0] && ok) out.push([seat, { type: "hopOff" }]);
  m.c = [0, 0, q2(p.aim), 0];
}

function pickFoe(m: BotMem, foes: readonly Seen[]): Seen | null {
  const nearest = foes[0];
  if (!nearest) return null;
  const t = m.t;
  const kept = t ? foes.find((f) => f.seat === t[0]) : undefined;
  if (m.k === P.wildcard && foes.length > 1 && roll(m) < 0.06) {
    return foes[Math.floor(roll(m) * foes.length)] ?? nearest;
  }
  if (kept && kept.d < nearest.d + 4) return kept;
  return nearest;
}

function decide(
  mind: Mind,
  foe: Seen,
  hpF: number,
  late: boolean,
  rush: boolean,
  lid: LidView | null,
): number {
  const { p, m, persona } = mind;
  const cornered = foe.d < 2.5;
  if (rush) return FIGHT;
  if (late) return hpF < persona.flee * 0.5 && !cornered && foe.d > 6 ? FLEE : FIGHT;
  if (hpF < persona.flee && !cornered) return foe.d < 12 ? FLEE : AVOID;
  const hurt = isHurt(m, mind.tick);
  // Losing with a bandage in the bag: break line of sight first (healing in the open gets it shot).
  // The hot-heads (brawler, wildcard) hold on longer.
  const retreatAt = persona.heal * (persona.agg >= 0.8 ? 0.7 : 1);
  if (p.heals > 0 && hurt && hpF < retreatAt && !cornered && foe.d > 4) return FLEE;
  if (m.k === P.patcher && hurt && p.heals > 0 && hpF < persona.heal && !cornered) return FLEE;
  if (m.k === P.scavenger && hurt && !cornered && foe.d > 4) return FLEE;
  // The gun in someone's hands shows (snapshots carry the active gun kind).
  const o = mind.state.players[foe.seat];
  const foeArmed = !!o?.guns[o.slot];
  if (!anyGunUsable(p) && foeArmed) {
    if (cornered || (foe.d < 5 && persona.melee >= 0.6)) return FIGHT;
    return foe.d < 8 ? FLEE : AVOID;
  }
  let will = persona.agg;
  // Bare hands against bare hands: most would rather find a gun first.
  if (!anyGunUsable(p)) will -= 0.4;
  if (m.k === P.prepper && kitted(p)) will = 0.85;
  if (hurt) will += 0.35;
  if (foe.d < 6) will += 0.25;
  if (lid && lid.stage >= 3) will += 0.2;
  // No lid to force anyone together: patience runs out over the minutes.
  if (!lid) will += Math.min(0.6, (mind.tick / (60 * TICK_RATE)) * 0.15);
  return will >= 0.5 ? FIGHT : AVOID;
}

/** Keep the liked distance and side-step; walls flip the side-step. */
function fightMove(mind: Mind, foe: Seen, want: number): [number, number] {
  const { map, p, seat, tick, persona, level } = mind;
  const ux = (foe.x - p.x) / (foe.d || 1);
  const uy = (foe.y - p.y) / (foe.d || 1);
  const amt = persona.strafe * level.strafe;
  const period = 24 + ((seat * 13) % 31);
  const sign = Math.floor((tick + seat * 7) / period) % 2 === 0 ? 1 : -1;
  let sx = -uy * sign;
  let sy = ux * sign;
  if (amt > 0 && !isFree(map, p.x + sx * 0.9, p.y + sy * 0.9)) {
    sx = -sx;
    sy = -sy;
  }
  if (foe.d > want + 2) {
    const [ax, ay] = steer(map, p.x, p.y, foe.x, foe.y, want);
    return [ax + sx * amt * 0.4, ay + sy * amt * 0.4];
  }
  const along = foe.d < want - 2 ? -0.8 : 0;
  return [ux * along + sx * amt, uy * along + sy * amt];
}

/** Somewhere away from `foe`, out of its sight when a wall allows, inside the lid. */
function flee(mind: Mind, foe: Seen, lid: LidView | null): [number, number] {
  const { map, p, m, tick } = mind;
  if (m.m === MODE.flee && m.g[2] > tick) return [m.g[0], m.g[1]];
  const box = lid ? (lid.next && inside(lid.next, p.x, p.y) ? lid.next : lid.cur) : null;
  const away = angleTo(foe, p.x, p.y);
  let best: [number, number] | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  // With a bandage to use, getting out of sight matters most: look further and wider for cover.
  const bandaged = p.heals > 0;
  const reach = bandaged ? 9 : 7;
  for (let i = 0; i < 9; i++) {
    const a = away + (i - 4) * (bandaged ? 0.4 : 0.35);
    const cx = p.x + Math.cos(a) * reach;
    const cy = p.y + Math.sin(a) * reach;
    if (box && !inside(box, cx, cy, 1)) continue;
    if (!isFree(map, cx, cy)) continue;
    const hidden = segmentWallHit(map, foe.x, foe.y, cx, cy) !== null;
    const score =
      Math.hypot(cx - foe.x, cy - foe.y) +
      (hidden ? (bandaged ? 12 : 6) : 0) -
      Math.abs(i - 4) * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = [cx, cy];
    }
  }
  const spot = best ?? [p.x + Math.cos(away) * 6, p.y + Math.sin(away) * 6];
  m.g = [q1(spot[0]), q1(spot[1]), tick + 45];
  return [m.g[0], m.g[1]];
}

/** Where the lid sends it, or null when it is fine where it is. */
function lidTarget(
  lid: LidView | null,
  p: Player,
  persona: Persona,
  rush: boolean,
): [number, number] | null {
  if (!lid) return null;
  if (!inside(lid.cur, p.x, p.y, 0.3)) return innerPoint(lid.next ?? lid.cur, p.x, p.y, 2.5);
  const next = lid.next;
  if (!next || inside(next, p.x, p.y, 1)) return null;
  const travel = (rectDistance(next, p.x, p.y) / RULES.walkSpeed) * TICK_RATE * 1.4;
  const margin = (rush ? 2 : persona.margin) * TICK_RATE;
  if (lid.shrinking || travel + margin >= lid.left) return innerPoint(next, p.x, p.y, 3);
  return null;
}

/** How far along the lid's warning is, 0..1 (1 while it shrinks). */
function warnFrac(lid: LidView): number {
  if (lid.shrinking) return 1;
  return lid.span > 0 ? clamp(1 - lid.left / lid.span, 0, 1) : 0;
}

/**
 * How much the next opening weighs in its errands, 0..1: faint in the first stage, near full by the
 * last, and growing through every warning. It makes cards and spots outside the opening cost extra.
 */
function lidWeight(lid: LidView | null): number {
  if (!lid?.next) return 0;
  return clamp((Math.min(lid.stage, 5) - 1) * 0.2 + warnFrac(lid) * 0.3, 0, 1);
}

/**
 * The point in a warning (0..1) at which this bot starts easing towards the next opening. Spread
 * out by seat and by personality (a camper wants its spot early, a brawler stays late), and earlier
 * the further into the round, so they trickle in instead of all leaving at once.
 */
export function driftStart(lid: LidView, persona: Persona, seat: number): number {
  const spread = ((seat * 37) % 19) / 18;
  const lazy = clamp(1 - persona.margin / 70, 0, 1);
  const u = 0.55 * spread + 0.45 * lazy;
  return clamp((0.03 + 0.55 * u) * (1.15 - 0.2 * (Math.min(lid.stage, 5) - 1)), 0.02, 0.7);
}

/**
 * A goal inside the next opening for a bot that is outside it and has no urgent errand, once its
 * turn comes (see `driftStart`). It walks there slowly (the caller eases the pace); the hard rule in
 * `lidTarget` still takes over when travel time runs short.
 */
function lidDrift(
  lid: LidView | null,
  p: Player,
  persona: Persona,
  seat: number,
): [number, number] | null {
  if (!lid?.next || lid.shrinking || inside(lid.next, p.x, p.y, 1.5)) return null;
  if (warnFrac(lid) < driftStart(lid, persona, seat)) return null;
  return innerPoint(lid.next, p.x, p.y, 4);
}

/** The card it is waiting to take, while it is still there, in reach and wanted. */
function committedCard(mind: Mind): LootEntry | null {
  const { state, p, m, persona } = mind;
  if (!m.w) return null;
  const e = state.loot.find((l) => l[0] === m.w?.[0]);
  if (!e || m.x?.includes(e[0])) return null;
  const d = Math.hypot(e[2] - p.x, e[3] - p.y);
  const w = wantCard(p, persona, e);
  return w !== null && w >= 0 && d <= RULES.pickupReach - 0.05 ? e : null;
}

/** The nearest card in sight worth walking to. */
function cardGoal(mind: Mind, lid: LidView | null): LootEntry | null {
  const { state, p, m, persona } = mind;
  // Once it waits on a card it stays there until it has taken it.
  const held = committedCard(mind);
  if (held && (!lid || inside(lid.cur, held[2], held[3], 0.5))) return held;
  // Hurt and out of bandages: any card might be one.
  const hpF = p.hp / maxHpOfSeat(state, mind.seat);
  const need = needsLoot(p, persona, m.k) || (p.heals === 0 && hpF < persona.heal);
  let bestD = need ? CARD_SIGHT : 3 + persona.greed * 10;
  let best: LootEntry | null = null;
  // A card outside the next opening costs extra walking, more so as the round goes on.
  const weight = lidWeight(lid);
  const next = lid?.next ?? null;
  for (const e of state.loot) {
    const d = Math.hypot(e[2] - p.x, e[3] - p.y);
    const cost = next && weight > 0 ? d + weight * 2.5 * rectDistance(next, e[2], e[3]) : d;
    if (cost >= bestD) continue;
    if (m.x?.includes(e[0])) continue;
    if (lid && !inside(lid.cur, e[2], e[3], 0.5)) continue;
    if (d <= CARD_FLIP) {
      const w = wantCard(p, persona, e);
      // Unwanted, or being picked up right now.
      if (w === null || (w >= 0 && d <= RULES.pickupReach - 0.05)) continue;
    }
    best = e;
    bestD = cost;
  }
  return best;
}

/** Flips the cards in reach: claims one it wants into a slot, remembers the ones it leaves. */
function takeNearCards(mind: Mind): void {
  const { state, p, m, persona, seat, out } = mind;
  let claimed = false;
  // The card it already waits on goes first, so the wait is never restarted on a neighbour.
  const held = committedCard(mind);
  const cards = held ? [held, ...state.loot.filter((e) => e !== held)] : state.loot;
  for (const e of cards) {
    const d = Math.hypot(e[2] - p.x, e[3] - p.y);
    if (d > CARD_FLIP || m.x?.includes(e[0])) continue;
    const w = wantCard(p, persona, e);
    if (w === null) ignore(m, e[0]);
    else if (w >= 0 && !claimed && d <= RULES.pickupReach - 0.05) {
      claimed = true;
      // Like a person's second E press: it flips the card first and takes it a moment later.
      if (m.w?.[0] !== e[0]) m.w = [e[0], mind.tick];
      if (mind.tick - m.w[1] >= BOT_TAKE_WAIT_TICKS) {
        out.push([seat, { type: "pickUp", loot: e[0], slot: w as 0 | 1 | 2 }]);
      }
    }
  }
  // Nothing to take any more (gone, out of reach): the next card starts a fresh wait.
  if (!claimed) delete m.w;
}

/** Reloads in quiet moments and keeps the gun in hand that suits the distance. */
function manageGuns(mind: Mind, foe: Seen | null, quiet: boolean): void {
  const { p, persona, seat, out } = mind;
  const slot = p.slot;
  const other = slot === 0 ? 1 : 0;
  const g = p.guns[slot];
  const o = p.guns[other];
  if (!foe) {
    if (
      o &&
      heldGunValue(p, other, persona) > heldGunValue(p, slot, persona) + 0.2 &&
      p.reloadAt === 0
    ) {
      out.push([seat, { type: "swap", a: other, b: other }]);
      return;
    }
    const spec = g ? GUNS[g[0]] : undefined;
    if (
      quiet &&
      g &&
      spec &&
      g[1] < spec.magazine * 0.6 &&
      p.ammo > 0 &&
      p.reloadAt === 0 &&
      p.healAt === 0
    ) {
      out.push([seat, { type: "reload" }]);
    }
    return;
  }
  if (!o || o[1] <= 0) return;
  // Empty in hand, loaded in the other slot: swapping is quicker than a reload.
  if (!g || g[1] === 0) {
    out.push([seat, { type: "swap", a: other, b: other }]);
    return;
  }
  if (p.reloadAt !== 0) return;
  const cur = GUNS[g[0]];
  const alt = GUNS[o[0]];
  if (cur && alt && cur.range < foe.d - 1 && alt.range >= foe.d) {
    out.push([seat, { type: "swap", a: other, b: other }]);
  }
}

/** The camper's spot: inside the next opening, next to a wall when it can find one. */
function holdSpot(mind: Mind, lid: LidView | null): [number, number] {
  const { map, p, m, tick } = mind;
  const box = lid ? (lid.next ?? lid.cur) : null;
  if (m.m === MODE.hold && m.g[2] > tick && (!box || inside(box, m.g[0], m.g[1], 1))) {
    return [m.g[0], m.g[1]];
  }
  let best: [number, number] | null = null;
  for (let i = 0; i < 4; i++) {
    let x: number;
    let y: number;
    if (box) {
      const [x0, y0, x1, y1] = box as [number, number, number, number];
      x = x0 + (x1 - x0) * (0.2 + 0.6 * roll(m));
      y = y0 + (y1 - y0) * (0.2 + 0.6 * roll(m));
    } else {
      const a = roll(m) * TAU;
      x = p.x + Math.cos(a) * 12;
      y = p.y + Math.sin(a) * 12;
    }
    if (!isFree(map, x, y)) continue;
    best = [x, y];
    // A wall close by: cover.
    if (!isFree(map, x, y, 1.8)) break;
  }
  const spot = best ?? [p.x, p.y];
  m.g = [q1(spot[0]), q1(spot[1]), tick + 900];
  return [m.g[0], m.g[1]];
}

/** Somewhere to walk to: inside the next opening (anywhere in the lid for the wildcard). */
function roamSpot(mind: Mind, lid: LidView | null): [number, number] {
  const { map, p, m, tick } = mind;
  if (m.m === MODE.roam && m.g[2] > tick && Math.hypot(m.g[0] - p.x, m.g[1] - p.y) > 1.5) {
    return [m.g[0], m.g[1]];
  }
  const box = lid
    ? !lid.next || (m.k === P.wildcard && roll(m) >= lidWeight(lid))
      ? lid.cur
      : lid.next
    : [0, 0, map.width, map.height];
  const [x0, y0, x1, y1] = box as [number, number, number, number];
  const w = x1 - x0;
  const h = y1 - y0;
  // Mostly nearby: walking across the whole board takes minutes.
  const span = m.k === P.wildcard || m.k === P.brawler ? 60 : 30;
  const x = clamp(p.x + (roll(m) - 0.5) * 2 * span, x0 + w * 0.1, x1 - w * 0.1);
  const y = clamp(p.y + (roll(m) - 0.5) * 2 * span, y0 + h * 0.1, y1 - h * 0.1);
  m.g = [q1(x), q1(y), tick + 240 + Math.floor(roll(m) * 240)];
  return [m.g[0], m.g[1]];
}
