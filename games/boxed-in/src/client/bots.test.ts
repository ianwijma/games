import type { PlayerId } from "@games/game";
import { describe, expect, test } from "vitest";
import { botId, botName } from "../rules/bot/names";
import {
  backerCounts,
  backersOf,
  betFromState,
  betKey,
  betSecondsLeft,
  canVote,
  nameFor,
  personCount,
  pickOf,
  seatNames,
} from "./bots";

const players = [
  { id: "a" as PlayerId, name: "Ann" },
  { id: "b" as PlayerId, name: "Ben" },
];

describe("bot names", () => {
  test("seats beyond the people are bots, named from their ids", () => {
    const ids = ["a" as PlayerId, "b" as PlayerId, botId(3), botId(5)];
    const { names, bots } = seatNames(ids, players);
    expect(names).toEqual(["Ann", "Ben", botName(botId(3)), botName(botId(5))]);
    expect(bots).toEqual([false, false, true, true]);
    expect(personCount(ids)).toBe(2);
  });

  test("a person who left the lobby keeps a fallback name", () => {
    expect(nameFor("zz" as PlayerId, players)).toEqual({ name: "Player", bot: false });
    expect(nameFor(botId(1), []).bot).toBe(true);
  });
});

const open = (picks: number[], rush = 0) => ({ bet: { until: 300, rush, picks } });

describe("bets", () => {
  test("the UI copy reads the state: picks, counts, rush", () => {
    expect(betFromState({ bet: undefined })).toBeNull();
    let bet = betFromState(open([4, 4]));
    expect(bet).toEqual({ until: 300, rushed: false, picks: [4, 4] });
    expect([...backerCounts(bet?.picks ?? [])]).toEqual([[4, 2]]);
    bet = betFromState(open([-1, 4], 5));
    expect(bet?.rushed).toBe(true);
    expect(backersOf(bet?.picks ?? [], 4)).toEqual([1]);
    expect(backersOf(bet?.picks ?? [], 5)).toEqual([]);
  });

  test("someone who left (-2) cannot vote and is never a pick or a backer", () => {
    const bet = betFromState(open([-2, 4, -1]));
    expect(bet).not.toBeNull();
    if (!bet) return;
    expect(canVote(bet, 0)).toBe(false);
    expect(canVote(bet, 1)).toBe(true);
    expect(canVote(bet, 2)).toBe(true);
    expect(canVote(bet, null)).toBe(false);
    expect(pickOf(bet, 0)).toBe(-1);
    expect(pickOf(bet, 1)).toBe(4);
    expect([...backerCounts(bet.picks)]).toEqual([[4, 1]]);
    expect(backersOf(bet.picks, 4)).toEqual([1]);
    expect(backersOf(bet.picks, -2)).toEqual([]);
  });

  test("the key changes with the picks and the countdown rounds up", () => {
    const a = betFromState(open([-1]));
    const b = betFromState(open([3]));
    expect(betKey(a)).not.toBe(betKey(b));
    expect(betKey(null)).toBe("");
    expect(betSecondsLeft(300, 0, 30)).toBe(10);
    expect(betSecondsLeft(300, 299, 30)).toBe(1);
    expect(betSecondsLeft(300, 400, 30)).toBe(0);
  });
});
