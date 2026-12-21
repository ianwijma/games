/**
 * Mine or Die's host cheats (test tools, 1C): the appliers for `@tools` calls and the bot brain.
 * Loaded only by a test build's worker (`worker.ts` guards the import). Pure and deterministic like
 * the rules: no `Math.random()`, no clocks. Every call checks its args first and refuses with a
 * `GameError`; the note it returns is the chat line.
 */
import { GameError, type PlayerId } from "@games/game";
import { defineHostTools, type RealtimeContext } from "@games/realtime";
import { work } from "../act";
import { botName, botNumber, botsOf } from "../bots";
import { groupDigits } from "../client/format";
import { dayEvent, dayTicks, startDay } from "../day";
import { pruneChunk } from "../edit";
import { emitInventory } from "../emit";
import { emitPicture } from "../factory";
import { hash, unit } from "../gen/hash";
import { addItem, canTake } from "../inventory";
import { type ItemId, isItem, stackSize } from "../items";
import { bound, worldLimit } from "../limit";
import { boxFree } from "../move";
import { TUNING, WORLD } from "../tuning";
import type { BotState, Controls, Event, PlayerState, Scratch, State } from "../types";
import { buildingAt, inMap, isBlocked, locate, tileAt } from "../world";
import { CHEAT, REFUSE } from "./constants";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The args as an object; a missing one reads as empty. */
function argsOf(args: unknown): Record<string, unknown> {
  if (args === undefined || args === null) return {};
  if (!isRecord(args)) throw new GameError(REFUSE.badArgs);
  return args;
}

/** A whole number `min` to `max`, or a refusal. */
function whole(v: unknown, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw new GameError(REFUSE.badArgs);
  }
  return v;
}

/** Choices of the panel arrive as text ("5"); a number is taken as it is. */
const asNumber = (v: unknown): unknown => (typeof v === "string" && v !== "" ? Number(v) : v);

const flag = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw new GameError(REFUSE.badArgs);
  return v;
};

const nameOf = (state: State, actor: PlayerId): string =>
  Object.hasOwn(state.names, actor) ? (state.names[actor] as string) : actor;

const itemName = (item: ItemId): string => item.replace("-", " ");

const playerOf = (state: State, actor: PlayerId): PlayerState => {
  const p = Object.hasOwn(state.players, actor) ? state.players[actor] : undefined;
  if (!p) throw new GameError(REFUSE.unknown);
  return p;
};

/** Tells the pages a player's flags, so their switches show the host's truth. */
function emitFlags(actor: PlayerId, p: PlayerState, emit: (e: Event) => void): void {
  emit({
    t: "flags",
    p: actor,
    ...(p.speed && { speed: p.speed }),
    ...(p.ghost && { ghost: true as const }),
    ...(p.instant && { instant: true as const }),
    ...(p.free && { free: true as const }),
  });
}

const onOff = (on: boolean): string => (on ? "on" : "off");

/** The nearest tile centre (to the pose) that a player can stand on, rings outward. */
function nearestFree(state: State, x: number, y: number): { x: number; y: number } {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r <= state.settings.side && best === null; r++) {
    for (let ty = cy - r; ty <= cy + r; ty++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (Math.max(Math.abs(tx - cx), Math.abs(ty - cy)) !== r) continue;
        if (!inMap(state, tx, ty) || isBlocked(state, tx, ty)) continue;
        const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
  }
  // A ring can hold a nearer tile than the first one found; look one ring further for it.
  if (best) {
    const r = Math.ceil(Math.sqrt(bestD)) + 1;
    for (let ty = cy - r; ty <= cy + r; ty++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (!inMap(state, tx, ty) || isBlocked(state, tx, ty)) continue;
        const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
  }
  if (!best) throw new GameError(REFUSE.blocked);
  return best;
}

/** Gives the ore back in the player's chunk and the chunks around it. Returns the chunks changed. */
function refillAround(state: State, p: PlayerState, emit: (e: Event) => void): void {
  const cx = Math.floor(p.x / WORLD.chunk);
  const cy = Math.floor(p.y / WORLD.chunk);
  for (let y = cy - CHEAT.refillChunks; y <= cy + CHEAT.refillChunks; y++) {
    for (let x = cx - CHEAT.refillChunks; x <= cx + CHEAT.refillChunks; x++) {
      const key = `${x},${y}`;
      const delta = state.chunks[key];
      if (!delta?.taken) continue;
      delete delta.taken;
      pruneChunk(state, key);
      emit({ t: "refill", k: key });
    }
  }
}

/** The next free bot id, `bot-1` to `bot-8`. */
function freeBotId(state: State): string {
  for (let n = 1; n <= CHEAT.maxBots; n++) {
    if (!Object.hasOwn(state.bots ?? {}, `bot-${n}`)) return `bot-${n}`;
  }
  throw new GameError(REFUSE.tooManyBots);
}

const noteOf = (note: string, resync = false) =>
  resync ? ({ note, resync: true } as const) : ({ note } as const);

export const tools = defineHostTools<State, Event, Scratch>({
  apply(state, scratch, actor, id, raw, ctx) {
    const args = argsOf(raw);
    const who = nameOf(state, actor);
    switch (id) {
      case "give": {
        const p = playerOf(state, actor);
        if (!isItem(args.item)) throw new GameError(REFUSE.badArgs);
        const n = whole(args.amount, CHEAT.giveMin, CHEAT.giveMax);
        if (!canTake(p.inv, [{ item: args.item, n }])) throw new GameError(REFUSE.noRoom);
        addItem(p.inv, args.item, n);
        emitInventory(actor, p, ctx.emit);
        return noteOf(`${who} gave themselves ${n} ${itemName(args.item)}`);
      }
      case "money": {
        const amount = whole(args.amount, 0, CHEAT.moneyMax);
        state.money = amount;
        return noteOf(`${who} set money to ${groupDigits(amount)}`);
      }
      case "instant":
      case "free": {
        const p = playerOf(state, actor);
        const on = flag(args.on);
        if (on) p[id] = true;
        else delete p[id];
        emitFlags(actor, p, ctx.emit);
        return noteOf(
          id === "instant"
            ? `${who} turned ${onOff(on)} instant crafting`
            : `${who} turned ${onOff(on)} free building`,
        );
      }
      case "rate": {
        const rate = whole(asNumber(args.rate), 0, TUNING.cheatRateMax);
        if (!(CHEAT.rates as readonly number[]).includes(rate)) throw new GameError(REFUSE.badArgs);
        if (rate === 1) delete state.rate;
        else state.rate = rate;
        return noteOf(rate === 0 ? `${who} paused time` : `${who} set time to x${rate}`);
      }
      case "dayEnd": {
        if (state.phase !== "day") throw new GameError(REFUSE.notDay);
        // One tick before the end: the next tick runs the normal day end.
        state.dayTick = Math.max(state.dayTick, dayTicks(state.settings.dayMinutes) - 1);
        return noteOf(`${who} skipped to the day end`);
      }
      case "quota": {
        if (state.phase !== "day") throw new GameError(REFUSE.notDay);
        if (state.earned >= state.quota) throw new GameError(REFUSE.met);
        const gap = state.quota - state.earned;
        state.earned = state.quota;
        state.money = Math.min(Number.MAX_SAFE_INTEGER, state.money + gap);
        ctx.emit(dayEvent(state, false));
        return noteOf(`${who} met today's quota`);
      }
      case "day": {
        const n = whole(args.day, CHEAT.dayMin, CHEAT.dayMax);
        if (state.finished) throw new GameError(REFUSE.over);
        // The day in progress keeps no report; a later end of day N replaces a kept one of day N.
        startDay(state, n);
        ctx.emit(dayEvent(state, true));
        return noteOf(`${who} jumped to day ${n}`, true);
      }
      case "teleport": {
        const p = playerOf(state, actor);
        const x = whole(args.x, -1e9, 1e9);
        const y = whole(args.y, -1e9, 1e9);
        if (!inMap(state, x, y)) throw new GameError(REFUSE.offMap);
        if (!p.ghost && isBlocked(state, x, y)) throw new GameError(REFUSE.blocked);
        p.x = x + 0.5;
        p.y = y + 0.5;
        p.job = null;
        return noteOf(`${who} teleported`);
      }
      case "speed": {
        const p = playerOf(state, actor);
        const speed = whole(asNumber(args.speed), 1, 3);
        if (!(CHEAT.speeds as readonly number[]).includes(speed))
          throw new GameError(REFUSE.badArgs);
        if (speed === 1) delete p.speed;
        else p.speed = speed as 2 | 3;
        emitFlags(actor, p, ctx.emit);
        return noteOf(`${who} set walk speed x${speed}`);
      }
      case "ghost": {
        const p = playerOf(state, actor);
        const on = flag(args.on);
        if (on) p.ghost = true;
        else {
          delete p.ghost;
          // Off on a blocked tile: stand on the nearest free one.
          if (!boxFree(state, p.x, p.y)) {
            const at = nearestFree(state, p.x, p.y);
            p.x = at.x;
            p.y = at.y;
            p.job = null;
          }
        }
        emitFlags(actor, p, ctx.emit);
        return noteOf(`${who} turned ${onOff(on)} walk through walls`);
      }
      case "refill": {
        refillAround(state, playerOf(state, actor), ctx.emit);
        return noteOf(`${who} refilled ore nearby`);
      }
      case "chest": {
        // Tap a chest: fill every stack with the chosen item, or empty it ("empty").
        const x = whole(args.x, -1e9, 1e9);
        const y = whole(args.y, -1e9, 1e9);
        const what = args.item;
        if (what !== "empty" && !isItem(what)) throw new GameError(REFUSE.badArgs);
        const b = inMap(state, x, y) ? buildingAt(state, x, y) : undefined;
        if (b?.kind !== "chest") throw new GameError(REFUSE.notChest);
        const { key, index } = locate(b.x, b.y);
        const slots = state.chunks[key]?.chest?.[index];
        if (!slots) throw new GameError(REFUSE.notChest);
        for (let i = 0; i < slots.length; i++) {
          slots[i] = what === "empty" ? null : { item: what, n: stackSize(what) };
        }
        emitPicture(state, scratch, ctx.tick, b, key, index, ctx.emit);
        return noteOf(`${who} ${what === "empty" ? "emptied" : "filled"} a chest`);
      }
      case "bots": {
        const what = args.what === undefined ? "add" : args.what;
        if (what === "remove") {
          delete state.bots;
          return noteOf(`${who} removed the bots`, true);
        }
        if (what !== "add") throw new GameError(REFUSE.badArgs);
        const botId = freeBotId(state);
        // The bound counts every bot at its widest: refused when this one would pass the limit.
        if (bound(state, ctx.seats, [], 1) > worldLimit()) throw new GameError(REFUSE.full);
        const spawn = playerOf(state, actor);
        const bots = state.bots ?? {};
        state.bots = bots;
        bots[botId] = {
          x: spawn.x,
          y: spawn.y,
          face: spawn.face,
          controls: { x: 0, y: 0 },
          inv: Array.from({ length: TUNING.inventorySlots }, () => null),
          job: null,
          target: null,
          wander: null,
          think: 0,
        };
        return noteOf(`${who} added ${botName(botId)}`, true);
      }
      default:
        throw new GameError(REFUSE.unknown);
    }
  },

  // The bot brain: sets each bot's held controls and starts its work jobs. The game's normal step
  // moves bots and runs their jobs with the code it uses for seats.
  tick(state, _scratch, ctx) {
    if (state.phase !== "day" || state.rate === 0) return;
    for (const [id, bot] of botsOf(state)) think(state, id, bot, ctx);
  },
});

/** A held control axis in steps of 1/8 (never -0). */
const eighth = (v: number): number => Math.round(Math.max(-1, Math.min(1, v)) * 8) / 8 + 0;

/** A PRNG draw from the round seed, the tick, the bot and a salt: same inputs, same bot paths. */
const draw = (state: State, tick: number, id: string, salt: number): number =>
  unit(hash(state.seed, tick, botNumber(id), salt));

const full = (bot: BotState): boolean =>
  bot.inv.every((s) => s !== null && s.n >= stackSize(s.item));

/** The nearest ore or tree tile with something left within reach; ties by the PRNG. */
function findTarget(
  state: State,
  id: string,
  bot: BotState,
  tick: number,
): { x: number; y: number } | null {
  const r = CHEAT.botReachTiles;
  const cx = Math.floor(bot.x);
  const cy = Math.floor(bot.y);
  let best: { x: number; y: number }[] = [];
  let bestD = Infinity;
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const d = (x + 0.5 - bot.x) ** 2 + (y + 0.5 - bot.y) ** 2;
      if (d > r * r || d > bestD) continue;
      const t = tileAt(state, x, y);
      if (t.ore === null && !t.tree) continue;
      if (d < bestD) {
        bestD = d;
        best = [];
      }
      best.push({ x, y });
    }
  }
  if (best.length === 0) return null;
  return best[Math.floor(draw(state, tick, id, 1) * best.length)] ?? null;
}

function think(state: State, id: string, bot: BotState, ctx: RealtimeContext<Event>): void {
  const tick = ctx.tick;
  const target = bot.target;
  // Reaching the target: stand and work; a finished tile sends the bot looking again.
  if (target && !full(bot)) {
    const dx = target.x + 0.5 - bot.x;
    const dy = target.y + 0.5 - bot.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= CHEAT.botWorkTiles) {
      bot.controls = { x: 0, y: 0 };
      if (bot.job === null) {
        try {
          work(state, bot, { type: "work", x: target.x, y: target.y });
        } catch (error) {
          if (!(error instanceof GameError)) throw error;
          bot.target = null; // nothing left to work on: look again at once
          bot.think = tick;
        }
      }
    } else {
      bot.controls = { x: eighth(dx / dist), y: eighth(dy / dist) };
    }
  }
  if (tick < bot.think) return;
  bot.think = tick + CHEAT.botThinkTicks;
  const before = bot.target;
  const next = full(bot) ? null : findTarget(state, id, bot, tick);
  // The same target still out of reach after a whole think: walk elsewhere for this one.
  const stuck =
    next !== null &&
    before !== null &&
    next.x === before.x &&
    next.y === before.y &&
    Math.hypot(next.x + 0.5 - bot.x, next.y + 0.5 - bot.y) > CHEAT.botWorkTiles &&
    bot.job === null;
  bot.target = stuck ? null : next;
  if (bot.target === null) {
    const dir = Math.floor(draw(state, tick, id, 2) * 8);
    const dirs: Controls[] = [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: -1, y: 1 },
      { x: -1, y: 0 },
      { x: -1, y: -1 },
      { x: 0, y: -1 },
      { x: 1, y: -1 },
    ];
    bot.wander = dirs[dir] ?? { x: 0, y: 0 };
    bot.controls = { x: bot.wander.x, y: bot.wander.y };
    bot.job = null;
  } else {
    bot.wander = null;
  }
}
