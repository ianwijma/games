/**
 * Round flow (plan S8): setup, one tick, knock-outs and placements, the winner, spectating.
 *
 * Knock-outs are settled together at the end of every tick (and on a leave). Actions, melee
 * included, only take health; a swing between two ticks is settled with that next tick's:
 * the ones falling now are ranked best first by damage dealt, then seat order, and take the places
 * just below the survivors. A tick that leaves one player alive crowns them; a tick that leaves
 * nobody crowns the best of those who fell. Placements across ticks give "later tick wins".
 */
import { GameError, type PlayerId, type Random } from "@games/game";
import {
  MAX_SEATS,
  type RealtimeContext,
  type RealtimeResult,
  type RealtimeSetup,
  type TickInput,
} from "@games/realtime";
import { applyAction } from "./act";
import { afterSettle, dropPicks, markGone, stepBet } from "./bet";
import { type BotOutput, newBotMem, stepBots } from "./bot/brain";
import { BOT_NAMES, botId } from "./bot/names";
import { firstBotSeat } from "./bot/seats";
import { PERSONALITIES } from "./bot/types";
import {
  LOOT_FACTOR,
  maxHpOfSeat,
  normaliseConfig,
  roundRulesOf,
  STARTER_GUN,
  TUTORIAL,
} from "./config";
import { creditAssists, currentTargets } from "./damage";
import { glidePos, planGlide, planGround, stepGliders } from "./dropin";
import { finishReload, stepBullets, triggerStep } from "./guns";
import { recordHistory } from "./lagcomp";
import {
  autoPickup,
  dropEverything,
  emitInventory,
  finishHeal,
  resolveClaims,
  spawnInitialLoot,
} from "./loot";
import { walk } from "./movement";
import {
  type BulletRec,
  type Config,
  type Controls,
  type Event,
  HEARD_TICKS,
  HIT_SOUND_MIN,
  KIND,
  NEUTRAL_CONTROLS,
  type Player,
  type Scratch,
  SOUND,
  type State,
  TICK_RATE,
} from "./types";
import { GUNS } from "./weapons";
import { mapById, mapOf, pl, q3, wrapAngle } from "./world";
import { buildLid, LID_GRACE_S, LID_K, stepZone } from "./zone";

export { BET_S, backersOf, RUSH_LID, RUSH_MAX_S } from "./bet";

type Ctx = RealtimeContext<Event>;

function newPlayer(maxHp: number, armed: boolean): Player {
  const gun = GUNS[STARTER_GUN];
  return {
    x: 0,
    y: 0,
    aim: 0,
    hp: maxHp,
    armour: 0,
    // "A gun": the weakest gun, a full magazine and one spare magazine.
    guns: [armed && gun ? [STARTER_GUN, gun.magazine] : null, null],
    slot: 0,
    melee: KIND.flick,
    bag: false,
    heals: 0,
    ammo: armed && gun ? gun.magazine : 0,
    reloadAt: 0,
    healAt: 0,
    nextFire: 0,
    nextMelee: 0,
    dealt: 0,
    kos: 0,
    assists: 0,
    koAt: 0,
    hitBy: [],
    landedAt: 0,
    place: 0,
    alive: true,
    gliding: true,
  };
}

/** Builds the round: loot on the board, the drop-in path, the lid, everyone on their card. */
export function setupRound(ctx: RealtimeSetup<Config>): State {
  const cfg = normaliseConfig(ctx.config);
  if (!cfg.bots && ctx.players.length < 2) throw new GameError("At least 2 players are needed");
  const rules = roundRulesOf(cfg);
  const map = mapById(cfg.map);
  const state: State = {
    map: map.id,
    ids: ctx.players.map((p) => p.id),
    players: ctx.players.map(() => newPlayer(rules.maxHp, cfg.start === "armed")),
    loot: [],
    nextLoot: 1,
    firstDrop: 1,
    bullets: [],
    lid: { n: 0, r: [], k: 1, at: 0 },
    rules,
    path: [0, 0, 0, 0],
    glideTicks: 1,
    over: false,
  };
  spawnInitialLoot(state, ctx.random, LOOT_FACTOR[cfg.loot]);
  planGlide(state, ctx.random);
  state.lid.r = buildLid(state, ctx.random);
  // Tutorial mode overrides the lid choice: extra slow, with a long grace period.
  const speed = cfg.lid === "off" ? "normal" : cfg.lid;
  const k = cfg.tutorial ? TUTORIAL.lidK : LID_K[speed];
  const graceS = cfg.tutorial ? TUTORIAL.graceS : LID_GRACE_S[speed];
  const ground = cfg.dropIn === "ground";
  state.lid.k = k;
  // On the ground there is no glide: the grace period starts at tick 0.
  state.lid.at = (ground ? 0 : state.glideTicks) + graceS * TICK_RATE;
  if (cfg.pace !== undefined) state.lid.pace = cfg.pace;
  if (cfg.lid === "off" && !cfg.tutorial) {
    // The lid never closes: no rectangles, so no damage, events or warnings anywhere.
    state.lid.off = true;
    state.lid.r = [];
  }
  // Bot seats come after the people. They are in `players` before the spots are planned, and get
  // their ids and memory below, after every draw a round without bots makes.
  const humans = state.ids.length;
  const botCount = cfg.bots ? Math.max(0, MAX_SEATS - humans) : 0;
  const botHp = rules.botHp ?? rules.maxHp;
  for (let i = 0; i < botCount; i++) state.players.push(newPlayer(botHp, cfg.start === "armed"));
  if (ground) planGround(state, ctx.random);
  else {
    state.players.forEach((p, seat) => {
      [p.x, p.y] = glidePos(state, seat, 0);
    });
  }
  if (botCount > 0) addBots(state, botCount, ctx.random);
  return state;
}

/** Names the bot seats (no repeats) and deals the personalities evenly. Draws from `random`. */
function addBots(state: State, count: number, random: Random): void {
  const names = random.shuffle(Array.from({ length: BOT_NAMES.length }, (_, i) => i));
  const kinds = random.shuffle(Array.from({ length: count }, (_, i) => i % PERSONALITIES.length));
  state.bots = [];
  for (let i = 0; i < count; i++) {
    state.ids.push(botId(names[i] as number));
    state.bots.push(newBotMem(kinds[i] as number, Math.floor(random.next() * 4294967296)));
  }
}

// -- knock-outs --------------------------------------------------------------

/** Knocks out everyone at 0 health (and the seats in `leaving`), settles placements and the winner. */
export function settle(state: State, ctx: Ctx, leaving: readonly number[] = []): void {
  if (state.over) return;
  const dying: number[] = [];
  let aliveBefore = 0;
  state.players.forEach((p, seat) => {
    if (!p.alive) return;
    aliveBefore++;
    if (p.hp <= 0 || leaving.includes(seat)) dying.push(seat);
  });
  if (dying.length === 0) return;
  dying.sort((a, b) => pl(state, b).dealt - pl(state, a).dealt || a - b);
  const survivors = aliveBefore - dying.length;
  dying.forEach((seat, k) => {
    const p = pl(state, seat);
    p.place = survivors + 1 + k;
    p.alive = false;
    // Knocked out before landing: play never began for this seat, so it survived 0 ticks.
    if (p.gliding) p.landedAt = Math.max(1, ctx.tick);
    p.gliding = false;
    p.hp = Math.max(0, p.hp);
    // A lethal hit already set `koAt` and paid the kill and the assists. Anything else (the lid, a
    // leave) was not a hit; the lid gives the knock-out to whoever hurt the seat last within the
    // assist window (nobody if no one did) and assists to the others. A leave pays nothing.
    if (p.koAt === 0) {
      p.koAt = Math.max(1, ctx.tick);
      if (!leaving.includes(seat)) creditAssists(state, seat, ctx.tick, -1);
    }
    ctx.emit({ t: "ko", seat, place: p.place });
    dropEverything(state, ctx, seat);
    // Someone who left cannot back a bot afterwards.
    if (leaving.includes(seat)) markGone(state, ctx, seat);
  });
  if (survivors === 1) {
    const seat = state.players.findIndex((p) => p.alive);
    pl(state, seat).place = 1;
    state.over = true;
    state.endTick = ctx.tick;
    ctx.emit({ t: "win", seat });
  } else if (survivors === 0) {
    state.over = true;
    state.endTick = ctx.tick;
    ctx.emit({ t: "win", seat: dying[0] as number });
  } else {
    dropPicks(state, ctx, dying);
    afterSettle(state, ctx);
  }
}

/**
 * `playerGone` (a live leave or kick): knocked out once; an earlier placement stands. Like every
 * other knock-out it is settled at the end of the next tick, together with that tick's, so a
 * leave between two same-tick swings cannot decide which of them counts first.
 */
export function leave(state: State, scratch: Scratch, player: PlayerId, ctx: Ctx): void {
  const seat = state.ids.indexOf(player);
  if (seat < 0) return;
  if (!pl(state, seat).alive) {
    // Already out: it only costs the right to back a bot.
    markGone(state, ctx, seat);
    return;
  }
  if (state.over || scratch.leaving.includes(seat)) return;
  scratch.leaving.push(seat);
}

/**
 * `playersGone`: several seats missing on a new host, knocked out together in one settle, so the
 * order of the list decides nothing; the winner is then chosen with the normal tie-break.
 */
export function leaveAll(state: State, ctx: Ctx, players: readonly PlayerId[]): void {
  const all = players.map((id) => state.ids.indexOf(id)).filter((seat) => seat >= 0);
  for (const seat of all) if (!pl(state, seat).alive) markGone(state, ctx, seat);
  const seats = all.filter((seat) => pl(state, seat).alive);
  if (seats.length > 0) settle(state, ctx, seats);
}

export function resultOf(state: State): RealtimeResult | null {
  if (!state.over) return null;
  const order = state.ids
    .map((id, seat) => ({ id, place: pl(state, seat).place || 99, seat }))
    .sort((a, b) => a.place - b.place || a.seat - b.seat);
  const first = order[0];
  // Survival time starts when the seat's play does (`landedAt`: its own landing, 1 on the ground)
  // and ends at its knock-out, or at the end of the round.
  const end = state.endTick ?? 0;
  const stats: Record<string, Record<string, number>> = {};
  state.ids.forEach((id, seat) => {
    const p = pl(state, seat);
    const to = p.koAt > 0 ? p.koAt : end;
    stats[id] = {
      kos: p.kos,
      assists: p.assists,
      dealt: Math.round(p.dealt),
      alive: Math.max(0, to - p.landedAt),
    };
  });
  return { winner: first ? first.id : null, placements: order.map((o) => o.id), stats };
}

/** Who a knocked-out viewer may follow: the living, in seat order. Null while the viewer plays. */
export function spectateOf(state: State, viewer: PlayerId): PlayerId[] | null {
  const seat = state.ids.indexOf(viewer);
  if (seat < 0 || pl(state, seat).alive) return null;
  return state.ids.filter((_, i) => pl(state, i).alive);
}

// -- one tick ----------------------------------------------------------------

/**
 * Whether a sample says nothing about aim: all zero. With `fresh` (the runtime says it is a real
 * current sample) a stationary aim of exactly 0 (due east) is a valid aim; without the flag all
 * zero is taken as "nothing pressed".
 */
function isNeutral(c: Controls, fresh: boolean | undefined): boolean {
  if (fresh === true) return false;
  return c.x === 0 && c.y === 0 && c.aim === 0 && !c.fire;
}

/** The whole simulation step. Never throws for valid seats. */
export function stepRound(
  state: State,
  scratch: Scratch,
  runtimeInputs: readonly TickInput<Controls>[],
  ctx: Ctx,
): void {
  const t = ctx.tick;
  const map = mapOf(state);
  const n = state.players.length;
  // Health at the start of the tick: what drops by its end was a hit (or a knock-out) the bots hear.
  const hp0 = state.bots?.length ? state.players.map((p) => (p.alive ? p.hp : -1)) : null;

  // Sounds older than a few ticks are forgotten (snapshots never touch this list).
  const heard = scratch.heard;
  let stale = 0;
  while (stale < heard.length && (heard[stale]?.[0] as number) < t - HEARD_TICKS) stale++;
  if (stale > 0) heard.splice(0, stale);

  // The bots think first: their actions go through the same rules as a person's, their held
  // controls join the people's below.
  const inputs = withBots(state, scratch, runtimeInputs, ctx);

  resolveClaims(state, scratch, ctx);
  for (let seat = 0; seat < n; seat++) {
    const p = pl(state, seat);
    if (p.alive && finishReload(p, t)) emitInventory(state, ctx, seat);
    if (p.alive && finishHeal(p, t, maxHpOfSeat(state, seat))) emitInventory(state, ctx, seat);
  }
  stepGliders(state, ctx);

  // Held controls: aim and walking. A dropped seat stands still.
  const held: Controls[] = [];
  for (let seat = 0; seat < n; seat++) {
    const p = pl(state, seat);
    const input = inputs[seat];
    const c = input?.connected ? input.controls : NEUTRAL_CONTROLS;
    held.push(c);
    if (!p.alive || p.gliding) continue;
    if (!isNeutral(c, input?.connected ? input.fresh : false)) p.aim = q3(wrapAngle(c.aim));
    [p.x, p.y] = walk(map, p.x, p.y, c.x, c.y);
  }

  stepBullets(state, t, currentTargets(state));

  const targets = currentTargets(state);
  for (let seat = 0; seat < n; seat++) {
    const input = inputs[seat];
    const c = held[seat];
    if (!input?.connected || !c) continue;
    const fired = triggerStep(
      state,
      seat,
      c.fire || input.shots.length > 0,
      targets,
      ctx.random,
      t,
      () => emitInventory(state, ctx, seat),
      // The shot that actually fires is the newest one, so it gets the newest timing.
      input.shots[input.shots.length - 1] ?? null,
      scratch,
    );
    for (const b of fired) recordShot(scratch, b, t);
  }

  autoPickup(state, ctx);
  stepZone(state, ctx);
  const leaving = scratch.leaving;
  scratch.leaving = [];
  settle(state, ctx, leaving);
  if (hp0) recordHurt(state, scratch, hp0, t);
  stepBet(state, ctx);
  recordHistory(state, scratch, t);
}

/**
 * Runs the bots' brains and applies their actions (a refused one is dropped). Returns the inputs of
 * every seat: the runtime's for the people, then one per bot. Without bots: the runtime's own.
 */
function withBots(
  state: State,
  scratch: Scratch,
  inputs: readonly TickInput<Controls>[],
  ctx: Ctx,
): readonly TickInput<Controls>[] {
  if (!state.bots?.length) return inputs;
  const humans = firstBotSeat(state);
  const people = inputs.slice(0, humans);
  if (state.over) return people;
  let out: BotOutput;
  try {
    out = stepBots(state, ctx.tick, scratch);
  } catch {
    // A brain bug must never end a round: the bots stand still for this tick.
    out = { controls: [], actions: [] };
  }
  const actionCtx = { ...ctx, timing: null };
  for (const [seat, action] of out.actions) {
    if (!state.players[seat]?.alive) continue;
    try {
      applyAction(state, scratch, seat, action, actionCtx);
    } catch {
      // Refused or buggy: drop this action; one bot must never stop the round.
    }
  }
  const botInputs: TickInput<Controls>[] = state.bots.map((_, i) => {
    const seat = humans + i;
    return {
      player: state.ids[seat] as PlayerId,
      seat,
      controls: out.controls[i] ?? NEUTRAL_CONTROLS,
      connected: true,
      fresh: true,
      shots: [],
    };
  });
  return [...people, ...botInputs];
}

/**
 * The sounds a person hears from a health drop and a knock-out (the client's `hit` and `ko`): they
 * go where the token was, for the bots to turn towards. Own sounds are skipped by the listener.
 */
function recordHurt(state: State, scratch: Scratch, hp0: readonly number[], tick: number): void {
  state.players.forEach((p, seat) => {
    const before = hp0[seat] ?? -1;
    if (before < 0) return;
    const kind = !p.alive ? SOUND.ko : before - p.hp >= HIT_SOUND_MIN ? SOUND.hit : -1;
    if (kind < 0) return;
    scratch.heard.push([tick, Math.round(p.x * 32), Math.round(p.y * 32), kind, seat, 0]);
  });
}

function recordShot(scratch: Scratch, b: BulletRec, tick: number): void {
  scratch.shots.push([
    Math.round(b[0] * 32),
    Math.round(b[1] * 32),
    Math.round(b[2] * 1000),
    b[4],
    b[5],
    tick,
  ]);
  if (scratch.shots.length > 200) scratch.shots.shift();
  scratch.heard.push([
    tick,
    Math.round(b[0] * 32),
    Math.round(b[1] * 32),
    SOUND.shot,
    b[5],
    Math.round(b[2] * 1000),
  ]);
}
