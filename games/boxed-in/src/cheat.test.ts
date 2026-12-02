/** Dev cheats: only with `Config.dev`, never in a production build, all through the normal knock-out. */
import { GameError } from "@games/game";
import { afterEach, describe, expect, it, vi } from "vitest";
import { maxHpOfSeat, normaliseConfig, roundRulesOf } from "./rules/config";
import { parseAction } from "./rules/parse";
import { backersOf, resultOf } from "./rules/round";
import { CHEAT_IDS, type Config } from "./rules/types";
import { createRig, type Rig } from "./testing";

function devRig(humans = 1, config: Partial<Config> = {}): Rig {
  return createRig(humans, { map: "board", config: { bots: true, dev: true, ...config } });
}

const aliveBots = (r: Rig, from = 1) =>
  r.state.players.flatMap((p, seat) => (seat >= from && p.alive ? [seat] : []));

afterEach(() => vi.unstubAllEnvs());

describe("dev cheats", () => {
  it("is parsed, and unknown ids are refused", () => {
    expect(parseAction({ type: "cheat", id: "win" })).toEqual({ type: "cheat", id: "win" });
    expect(() => parseAction({ type: "cheat", id: "fly" })).toThrow(GameError);
    expect(() => parseAction({ type: "cheat" })).toThrow(GameError);
  });

  it("is refused with dev off, for every cheat", () => {
    const r = createRig(1, { map: "board", config: { bots: true } });
    expect(r.state.rules?.dev).toBeUndefined();
    for (const id of CHEAT_IDS) {
      expect(() => r.act(0, { type: "cheat", id })).toThrow("Cheats are off");
    }
    expect(r.state.players[0]?.alive).toBe(true);
  });

  it("normaliseConfig drops dev in a production build", () => {
    expect(normaliseConfig({ dev: true }).dev).toBe(true);
    expect(roundRulesOf(normaliseConfig({ dev: true })).dev).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(normaliseConfig({ dev: true }).dev).toBe(false);
    expect(roundRulesOf(normaliseConfig({ dev: true })).dev).toBeUndefined();
    const r = createRig(1, { map: "board", config: { bots: true, dev: true } });
    expect(r.state.rules?.dev).toBeUndefined();
    expect(() => r.act(0, { type: "cheat", id: "ko" })).toThrow("Cheats are off");
  });

  it("ko knocks the sender out the normal way and opens the bets", () => {
    const r = devRig();
    expect(r.state.rules?.dev).toBe(true);
    const events = r.act(0, { type: "cheat", id: "ko" });
    expect(r.state.players[0]?.alive).toBe(false);
    expect(r.state.players[0]?.place).toBe(20);
    expect(events).toContainEqual({ t: "ko", seat: 0, place: 20 });
    expect(r.state.bet?.rush).toBe(0);
    expect(() => r.act(0, { type: "cheat", id: "ko" })).toThrow("You are out");
  });

  it("heal restores full health", () => {
    const r = devRig(1, { health: 150 });
    (r.state.players[0] as { hp: number }).hp = 7;
    r.act(0, { type: "cheat", id: "heal" });
    expect(r.state.players[0]?.hp).toBe(maxHpOfSeat(r.state, 0));
    expect(r.state.players[0]?.hp).toBe(150);
  });

  it("thin leaves two bots, the lowest seats", () => {
    const r = devRig();
    r.act(0, { type: "cheat", id: "thin" });
    expect(aliveBots(r)).toEqual([1, 2]);
    expect(r.state.players[0]?.alive).toBe(true);
    expect(() => r.act(0, { type: "cheat", id: "thin" })).toThrow(GameError);
  });

  it("thin keeps the sender's pick and the lowest other bot", () => {
    const r = devRig();
    r.act(0, { type: "cheat", id: "ko" });
    r.act(0, { type: "bet", seat: 9 });
    r.act(0, { type: "cheat", id: "thin" });
    expect(aliveBots(r)).toEqual([1, 9]);
    expect(r.state.bet?.picks).toEqual([9]);
  });

  it("win after a bet ends the round with the picker among the winners", () => {
    const r = devRig();
    r.act(0, { type: "cheat", id: "ko" });
    r.act(0, { type: "bet", seat: 12 });
    const events = r.act(0, { type: "cheat", id: "win" });
    expect(aliveBots(r)).toEqual([12]);
    expect(r.state.over).toBe(true);
    expect(r.state.players[12]?.place).toBe(1);
    expect(events).toContainEqual({ t: "win", seat: 12 });
    expect(resultOf(r.state)?.winner).toBe(r.state.ids[12]);
    expect(backersOf(r.state)).toEqual([0]);
    expect(() => r.act(0, { type: "cheat", id: "win" })).toThrow("The round is over");
  });

  it("win without a pick keeps the lowest living bot", () => {
    const r = devRig();
    r.act(0, { type: "cheat", id: "ko" });
    r.act(0, { type: "cheat", id: "win" });
    expect(r.state.over).toBe(true);
    expect(r.state.players[1]?.place).toBe(1);
    expect(backersOf(r.state)).toEqual([]);
  });

  it("works for any seat, also in the rush", () => {
    const r = devRig(2);
    r.act(1, { type: "cheat", id: "ko" });
    r.act(0, { type: "cheat", id: "ko" });
    r.act(0, { type: "bet", seat: 5 });
    r.act(1, { type: "bet", seat: 6 });
    r.step();
    expect(r.state.bet?.rush).toBeGreaterThan(0);
    r.act(1, { type: "cheat", id: "win" });
    expect(r.state.over).toBe(true);
    expect(r.state.players[6]?.place).toBe(1);
    expect(backersOf(r.state)).toEqual([1]);
  });
});
