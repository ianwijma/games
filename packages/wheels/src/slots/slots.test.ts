import { describe, expect, it } from "vitest";
import { COIN, createCoins, LANDED } from "./coins";
import { createDrums, type DrumNews } from "./drums";
import { createLever, LONG } from "./lever";
import { sizeOf } from "./size";
import { createTunes, drumHits } from "./sound";

/** The same numbers in every run. */
function dice(seed = 5) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}
const FRAME = 1 / 60;

describe("the drums", () => {
  /** Every picture until they rest. */
  function watch(drums: ReturnType<typeof createDrums>, from = 0, frame = FRAME) {
    const news: (DrumNews & { at: number })[] = [];
    for (let t = from; t < from + 6; t += frame) {
      news.push({ ...drums.look(t), at: t });
      if (news.at(-1)?.rest) break;
    }
    return news;
  }

  it("lock one after the other on what was drawn, and say once that they rest", () => {
    const drums = createDrums([0, 1, 2, 3, 4], 16);
    drums.turn([7, 0, 15, 3, 9], 0, { luck: dice() });
    expect(drums.turning).toBe(true);
    const news = watch(drums);
    expect(news.flatMap((n) => n.locked.map((l) => l.drum))).toEqual([0, 1, 2, 3, 4]);
    expect(news.flatMap((n) => n.locked.map((l) => l.left))).toEqual([4, 3, 2, 1, 0]);
    expect(news.filter((n) => n.rest)).toHaveLength(1);
    expect(drums.turning).toBe(false);
    expect(drums.places).toEqual([7, 0, 15, 3, 9]);
    expect(drums.look(9).rest).toBe(false);
  });
  it("leave a drum that is held where it is", () => {
    const drums = createDrums([4, 5, 6], 16);
    drums.turn([null, 1, null], 0, { luck: dice() });
    for (let t = 0; t < 2; t += 0.1) expect(drums.at(0, t).turned).toBe(4);
    expect(watch(drums).flatMap((n) => n.locked)).toEqual([{ drum: 1, left: 0 }]);
    expect(drums.places).toEqual([4, 1, 6]);
  });
  it("miss nothing when a phone shows only a few pictures", () => {
    const drums = createDrums([0, 0, 0], 16);
    drums.turn([1, 2, 3], 0, { luck: dice() });
    const news = watch(drums, 0, 0.7);
    expect(news.flatMap((n) => n.locked)).toHaveLength(3);
    expect(news.at(-1)?.rest).toBe(true);
  });
  it("go one place on or back with a nudge, also past the end of the paper", () => {
    const drums = createDrums([0, 15], 16);
    drums.nudge(0, -1, 0);
    drums.nudge(1, 1, 0);
    expect(drums.places).toEqual([15, 0]);
  });
  it("sound a step higher with every lock", () => {
    const drums = createDrums([0, 0, 0], 16);
    drums.turn([1, 2, 3], 0, { luck: dice() });
    const locks = watch(drums)
      .flatMap((n) => drumHits(n, () => 0, 3))
      .filter((h) => h.what === "lock");
    const pitches = locks.map((h) => h.pitch ?? 0);
    expect(pitches).toHaveLength(3);
    expect([...pitches].sort((a, b) => a - b)).toEqual(pitches);
    expect(locks.at(-1)?.loud).toBe(1);
  });
});

describe("the lever", () => {
  /** Steps until it is home, and what happened. */
  function run(lever: ReturnType<typeof createLever>, frame = FRAME, open = true) {
    let [pulled, home] = [0, 0];
    for (let t = 0; t < 5; t += frame) {
      const news = lever.step(frame, open && pulled === 0);
      pulled += news.pulled ? 1 : 0;
      home += news.home ? 1 : 0;
    }
    return { pulled, home };
  }

  it("lets go once for a button, however slowly the pictures come", () => {
    for (const frame of [1 / 120, 1 / 60, 1 / 30, 0.1, 0.3]) {
      const lever = createLever();
      lever.pull();
      expect(run(lever, frame), `${frame} s a picture`).toEqual({ pulled: 1, home: 1 });
    }
  });
  it("follows a finger, and lets go near the end", () => {
    const lever = createLever();
    const at: number[] = [];
    let pulledAt = 0;
    for (let px = 0; px <= LONG * 1.1; px += 2) {
      lever.hold(px);
      if (lever.step(FRAME, true).pulled) pulledAt = px;
      at.push(lever.at);
    }
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(pulledAt).toBeGreaterThan(LONG * 0.7);
  });
  it("does nothing when you let go too early", () => {
    const lever = createLever();
    for (let i = 0; i < 30; i++) {
      lever.hold(LONG * 0.6);
      lever.step(FRAME, true);
    }
    lever.letGo();
    expect(run(lever)).toEqual({ pulled: 0, home: 1 });
  });
  it("is locked while it may not go down", () => {
    const lever = createLever();
    lever.hold(LONG);
    for (let i = 0; i < 60; i++) expect(lever.step(FRAME, false).pulled).toBe(false);
    expect(lever.at).toBeLessThan(0.12);
    lever.letGo();
    lever.step(FRAME, false);
    const button = createLever();
    button.pull();
    expect(run(button, FRAME, false).pulled).toBe(0);
    expect(button.at).toBe(0);
  });
});

describe("the coins", () => {
  const size = sizeOf({ drums: 5, places: 16, wide: 3.2, high: 3.2, gap: 0.36 });

  it("all end up in the tray, and stay there", () => {
    const { tray } = size;
    const coins = createCoins(tray, dice());
    const seconds = coins.spit(60, 0);
    const stands = coins.stands(seconds + 0.01);
    expect(stands).toHaveLength(60);
    for (const { at } of stands) {
      const [x, y, z] = at as [number, number, number];
      expect(Math.abs(x)).toBeLessThanOrEqual(tray.half - COIN.radius);
      expect(y).toBeGreaterThan(tray.floor);
      expect(z).toBeGreaterThanOrEqual(tray.deep[0] + COIN.radius);
      expect(z).toBeLessThanOrEqual(tray.deep[1] - COIN.radius);
    }
    expect(coins.stands(seconds + 5)).toEqual(stands);
  });
  it("are heard three times each, and never twice for the same hit", () => {
    const coins = createCoins(size.tray, dice());
    const seconds = coins.spit(10, 0);
    let heard = 0;
    for (let t = 0; t < seconds + 0.1; t += FRAME) heard += coins.hits(t).length;
    expect(heard).toBe(30);
    expect(coins.hits(seconds + 9)).toEqual([]);
  });
  it("never jump: no coin goes further than it can fall in one picture", () => {
    const coins = createCoins(size.tray, dice());
    coins.spit(1, 0);
    let before = coins.stands(0)[0]?.at?.[1] as number;
    for (let t = 0.004; t < LANDED + 0.1; t += 0.004) {
      const y = coins.stands(t)[0]?.at?.[1] as number;
      expect(Math.abs(y - before)).toBeLessThan(0.4);
      before = y;
    }
  });
  it("can rain from above the machine, and end up in the same tray", () => {
    const { tray } = size;
    const coins = createCoins(tray, dice());
    coins.rain(120, 0, 9, 4);
    // The first ones are still in the air, above the window.
    const falling = coins.stands(0.2).map(({ at }) => (at as [number, number, number])[1]);
    expect(Math.max(...falling)).toBeGreaterThan(size.halfHeight);
    const stands = coins.stands(9);
    expect(stands).toHaveLength(120);
    for (const { at } of stands) {
      const [x, y, z] = at as [number, number, number];
      expect(Math.abs(x)).toBeLessThanOrEqual(tray.half - COIN.radius);
      expect(y).toBeLessThan(-size.halfHeight);
      expect(z).toBeLessThanOrEqual(tray.deep[1] - COIN.radius);
    }
    expect(coins.hits(9)).toHaveLength(360);
  });
  it("take at most about three seconds, however many there are", () => {
    expect(createCoins(size.tray, dice()).spit(50, 0)).toBeLessThan(3.4);
  });
});

it("never plays the same tune twice in a row", () => {
  const tunes = createTunes(dice());
  let before = "";
  for (let i = 0; i < 40; i++) {
    const now = JSON.stringify(tunes(1));
    expect(now).not.toBe(before);
    before = now;
  }
});
