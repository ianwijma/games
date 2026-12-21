/**
 * The day: its clock, the quota, the price list, the per-minute samples and the phase changes
 * (spec 1B "Rules", "Day samples", "Kept reports"). Everything here is whole numbers.
 */
import type { PlayerId } from "@games/game";
import type { Stack } from "./items";
import { MONEY_MAX, PIT_VALUES, TICK_RATE, TUNING } from "./tuning";
import type { DayReport, DaySamples, Difficulty, Event, Phase, SampleRow, State } from "./types";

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
export const priceOf = (state: State, item: string): number =>
  (state.prices as Record<string, number | undefined>)[item] ?? 0;

/** Today's price list: the fixed pit values of step 1 (d129). */
export const fixedPrices = (): State["prices"] => ({ ...PIT_VALUES });

/** Money stops at `MONEY_MAX`; it never goes down in step 1. */
export const addMoney = (state: State, amount: number): void => {
  state.money = Math.min(MONEY_MAX, state.money + amount);
  state.earned = Math.min(MONEY_MAX, state.earned + amount);
};

/** Sells a stack into the pit: the whole stack, at today's price. */
export function sellStack(state: State, stack: Stack): number {
  const worth = priceOf(state, stack.item) * stack.n;
  if (worth > 0) addMoney(state, worth);
  return worth;
}

export function emptySamples(seats: readonly PlayerId[], startMoney: number): DaySamples {
  const cur: DaySamples["cur"] = {};
  for (const id of seats) cur[id] = { act: 0, walk: 0 };
  return { minute: 0, startMoney, money: [], players: {}, cur };
}

/** One action of a player, counted in the minute in progress. */
export function countAction(state: State, player: PlayerId): void {
  const c = Object.hasOwn(state.samples.cur, player) ? state.samples.cur[player] : undefined;
  if (c) c.act = Math.min(TUNING.actPerMinuteMax, c.act + 1);
}

/** `hundredths` of a tile walked, counted in the minute in progress. Not while carried. */
export function countWalk(state: State, player: PlayerId, tiles: number): void {
  const c = Object.hasOwn(state.samples.cur, player) ? state.samples.cur[player] : undefined;
  if (!c || !(tiles > 0)) return;
  c.walk = Math.min(TUNING.walkPerMinuteMax, c.walk + Math.round(tiles * 100));
}

/**
 * Appends one minute to the samples. The host and a guest (from the `samples` event) both call it,
 * so the two copies grow the same way. A player coming back first gets a 0 for each minute away.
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

/** The minute's counts of the seated players; whole tiles leave `cur`, the rest stays there. */
export function takeMinute(state: State, seated: readonly PlayerId[]): SampleRow[] {
  const rows: SampleRow[] = [];
  for (const p of seated) {
    const c = Object.hasOwn(state.samples.cur, p) ? state.samples.cur[p] : undefined;
    if (!c) continue;
    const tiles = Math.floor(c.walk / 100);
    rows.push({ p, act: c.act, walk: tiles });
    c.act = 0;
    c.walk -= tiles * 100;
  }
  return rows;
}

/** The report of the day in `samples`: copies, without `cur` (d169). */
export function reportOf(state: State): DayReport {
  const s = state.samples;
  return {
    id: state.day,
    day: state.day,
    startMoney: s.startMoney,
    quota: state.quota,
    money: [...s.money],
    rows: Object.keys(s.players).map((p) => {
      const row = s.players[p] as DaySamples["players"][string];
      return {
        p,
        name: Object.hasOwn(state.names, p) ? (state.names[p] as string) : p,
        from: row.from,
        act: [...row.act],
        walk: [...row.walk],
      };
    }),
  };
}

/**
 * Starts day `n` (1B `continueDay`, and the cheat that jumps to a day): the clock, today's
 * earnings, the quota, the day length picked for it, the prices and the samples start over; the
 * phase is "day". It keeps no report and emits nothing; the caller sends `dayEvent(state, true)`.
 */
export function startDay(state: State, n: number): void {
  state.day = n;
  state.dayTick = 0;
  state.earned = 0;
  state.quota = quotaOf(n, state.settings.difficulty);
  state.settings.dayMinutes = state.nextDayMinutes;
  state.prices = fixedPrices();
  state.samples = emptySamples(state.seats, state.money);
  state.votes = [];
  state.phase = "day";
}

/** The `day` event for the state as it is now. */
export function dayEvent(state: State, started: boolean): Event {
  return {
    t: "day",
    day: state.day,
    phase: state.phase,
    quota: state.quota,
    money: state.money,
    earned: state.earned,
    minutes: state.settings.dayMinutes,
    next: state.nextDayMinutes,
    finished: state.finished,
    started,
  };
}

/** A guest takes the `day` event: the clock, phase and day lengths, and a new day's reset samples. */
export function applyDay(state: State, e: Extract<Event, { t: "day" }>): void {
  state.day = e.day;
  state.phase = e.phase as Phase;
  state.quota = e.quota;
  state.settings.dayMinutes = e.minutes;
  state.nextDayMinutes = e.next;
  state.finished = e.finished;
  // A page's copy never sells; only the snapshot and this event bring it the day's totals.
  state.earned = e.earned;
  state.money = e.money;
  if (e.started) {
    state.dayTick = 0;
    state.votes = [];
    state.prices = fixedPrices();
    state.samples = emptySamples(state.seats, e.money);
  }
}

/** Seconds left of the day, whole, rounded up. */
export function secondsLeft(state: State): number {
  const left = dayTicks(state.settings.dayMinutes) - state.dayTick;
  return Math.max(0, Math.ceil(left / TICK_RATE));
}
