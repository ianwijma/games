/**
 * The day: its clock, the quota, the price list, the per-minute samples, the phase changes and the
 * day report (spec 1B "Rules", "Day samples"; 2C "Day report"). Everything here is whole numbers.
 * The head holds the clock, money and phase; the samples and the finished days' reports are the
 * world's.
 */
import type { PlayerId, Random } from "@games/game";
import type { Stack } from "./items";
import { advanceMarket, dayPrices, noteSold } from "./prices";
import { MONEY_MAX, TICK_RATE, TUNING } from "./tuning";
import type {
  DayReport,
  DaySamples,
  Difficulty,
  Event,
  Head,
  Phase,
  SampleRow,
  WorldData,
} from "./types";

export const TICKS_PER_MINUTE = 60 * TICK_RATE;

/** Ticks in a day of `minutes` minutes. */
export const dayTicks = (minutes: number): number => minutes * TICKS_PER_MINUTE;

/**
 * `quota(day) = min(round(10000 x (1 + g)^(day - 1)), MONEY_MAX)`, half up (d148). The growth is
 * worked in whole hundredths, so the result never depends on a floating point power.
 */
export function quotaOf(day: number, difficulty: Difficulty): number {
  const percent = BigInt(100 + Math.round(TUNING.quotaGrowth[difficulty] * 100));
  const turns = BigInt(Math.max(0, Math.floor(day) - 1));
  const scale = 100n ** turns;
  const exact = BigInt(TUNING.quotaDay1) * percent ** turns;
  const rounded = (2n * exact + scale) / (2n * scale);
  return rounded > BigInt(MONEY_MAX) ? MONEY_MAX : Number(rounded);
}

/** What one item is worth today: 0 for an item without a price (d156). */
export const priceOf = (state: Pick<Head, "prices">, item: string): number =>
  (state.prices as Record<string, number | undefined>)[item] ?? 0;

/** Money stops at `MONEY_MAX`; it never goes down in step 1. */
export const addMoney = (state: Pick<Head, "money" | "earned">, amount: number): void => {
  state.money = Math.min(MONEY_MAX, state.money + amount);
  state.earned = Math.min(MONEY_MAX, state.earned + amount);
};

/** Sells a stack into the pit: the whole stack, at today's price. A priced item is counted in the market. */
export function sellStack(
  state: Pick<Head, "prices" | "money" | "earned">,
  world: Pick<WorldData, "market">,
  stack: Stack,
): number {
  const worth = priceOf(state, stack.item) * stack.n;
  if (worth > 0) {
    addMoney(state, worth);
    noteSold(world.market, stack.item, stack.n);
  }
  return worth;
}

export function emptySamples(seats: readonly PlayerId[], startMoney: number): DaySamples {
  const cur: DaySamples["cur"] = {};
  for (const id of seats) cur[id] = { act: 0, walk: 0 };
  return { minute: 0, startMoney, money: [], players: {}, cur };
}

/**
 * Every seat has counts for the minute in progress. The world is made before the seats are known
 * (the head holds them), so the first tick and the first action make them.
 */
export function ensureCounts(head: Pick<Head, "seats">, world: Pick<WorldData, "samples">): void {
  const cur = world.samples.cur;
  for (const id of head.seats) if (!Object.hasOwn(cur, id)) cur[id] = { act: 0, walk: 0 };
}

/** One action of a player, counted in the minute in progress. */
export function countAction(world: Pick<WorldData, "samples">, player: PlayerId): void {
  const cur = world.samples.cur;
  const c = Object.hasOwn(cur, player) ? cur[player] : undefined;
  if (c) c.act = Math.min(TUNING.actPerMinuteMax, c.act + 1);
}

/** `hundredths` of a tile walked, counted in the minute in progress. Not while carried. */
export function countWalk(
  world: Pick<WorldData, "samples">,
  player: PlayerId,
  tiles: number,
): void {
  const cur = world.samples.cur;
  const c = Object.hasOwn(cur, player) ? cur[player] : undefined;
  if (!c || !(tiles > 0)) return;
  c.walk = Math.min(TUNING.walkPerMinuteMax, c.walk + Math.round(tiles * 100));
}

/**
 * Appends one minute to the samples. A player coming back first gets a 0 for each minute away.
 * Only the host folds: guests get the day's graphs from the report.
 */
export function foldMinute(s: DaySamples, money: number, rows: readonly SampleRow[]): void {
  const m = s.minute;
  s.money.push(money);
  s.minute = m + 1;
  for (const r of rows) {
    let row = Object.hasOwn(s.players, r.p) ? s.players[r.p] : undefined;
    if (!row) {
      row = { from: m, act: [], walk: [] };
      s.players[r.p] = row;
    }
    while (row.act.length < m - row.from) {
      row.act.push(0);
      row.walk.push(0);
    }
    row.act.push(r.act);
    row.walk.push(r.walk);
  }
}

/**
 * The minute's counts of the seated players; whole tiles leave `cur`, the rest stays there. A
 * seated player with no counts yet starts at zero (the world is made before the seats are known).
 */
export function takeMinute(
  world: Pick<WorldData, "samples">,
  seated: readonly PlayerId[],
): SampleRow[] {
  const rows: SampleRow[] = [];
  const cur = world.samples.cur;
  for (const p of seated) {
    let c = Object.hasOwn(cur, p) ? cur[p] : undefined;
    if (!c) {
      c = { act: 0, walk: 0 };
      cur[p] = c;
    }
    const tiles = Math.floor(c.walk / 100);
    rows.push({ p, act: c.act, walk: tiles });
    c.act = 0;
    c.walk -= tiles * 100;
  }
  return rows;
}

/**
 * The report of the day in `samples` (d169): copies, without `cur`, one row per player with an
 * entry, seated or gone, each with the name from the head (`id` is the head's `reportId`).
 */
export function reportOf(
  head: Pick<Head, "reportId" | "day" | "quota" | "names">,
  world: Pick<WorldData, "samples">,
): DayReport {
  const s = world.samples;
  return {
    id: head.reportId,
    day: head.day,
    startMoney: s.startMoney,
    quota: head.quota,
    money: [...s.money],
    rows: Object.keys(s.players).map((p) => {
      const row = s.players[p] as DaySamples["players"][string];
      return {
        p,
        name: Object.hasOwn(head.names, p) ? (head.names[p] as string) : p,
        from: row.from,
        act: [...row.act],
        walk: [...row.walk],
      };
    }),
  };
}

/**
 * A day ended (the phase became "shift" or "over"): `reportId` goes up by one, so it is the day
 * number, and the world builds the day's report from its samples and keeps it, encoded, for the
 * rest of the run. Nothing is emitted and nothing is deleted: a slow guest holds no one up.
 */
export function endDay(head: Head, world: Pick<WorldData, "samples" | "reports">): void {
  head.reportId += 1;
  world.reports[String(head.reportId)] = JSON.stringify(reportOf(head, world));
}

/**
 * Starts day `n` (1B `continueDay`, and the cheat that jumps to a day): the clock, today's
 * earnings, the quota, the day length picked for it, the prices and the samples start over; the
 * phase is "day". The price mode makes the new list (`random` is only drawn from in the random
 * mode) and the market moves on a day. It emits nothing; the caller sends `dayEvent(head, true)`.
 */
export function startDay(
  head: Head,
  world: Pick<WorldData, "samples" | "market">,
  n: number,
  random: Random,
): void {
  head.day = n;
  head.dayTick = 0;
  head.earned = 0;
  head.quota = quotaOf(n, head.settings.difficulty);
  head.settings.dayMinutes = head.nextDayMinutes;
  advanceMarket(world.market, head.settings.priceMode);
  head.prices = dayPrices(head.settings.priceMode, world.market, random);
  world.samples = emptySamples(head.seats, head.money);
  head.votes = [];
  head.phase = "day";
}

/** The `day` event for the head as it is now. */
export function dayEvent(head: Head, started: boolean): Event {
  return {
    t: "day",
    day: head.day,
    phase: head.phase,
    quota: head.quota,
    money: head.money,
    earned: head.earned,
    minutes: head.settings.dayMinutes,
    next: head.nextDayMinutes,
    finished: head.finished,
    started,
    reportId: head.reportId,
    prices: { ...head.prices },
  };
}

/** A guest takes the `day` event: the clock, phase, day lengths and the id of the newest report. */
export function applyDay(head: Head, e: Extract<Event, { t: "day" }>): void {
  head.day = e.day;
  head.phase = e.phase as Phase;
  head.quota = e.quota;
  head.settings.dayMinutes = e.minutes;
  head.nextDayMinutes = e.next;
  head.finished = e.finished;
  // A page's copy never sells; only the snapshot and this event bring it the day's totals.
  head.earned = e.earned;
  head.money = e.money;
  head.reportId = e.reportId;
  if (e.started) {
    head.dayTick = 0;
    head.votes = [];
    head.prices = { ...e.prices };
  }
}

/** Seconds left of the day, whole, rounded up. */
export function secondsLeft(head: Pick<Head, "settings" | "dayTick">): number {
  const left = dayTicks(head.settings.dayMinutes) - head.dayTick;
  return Math.max(0, Math.ceil(left / TICK_RATE));
}
