/** The world-full limit (spec 1B, "World-full limit", d143), on real rounds of the rules. */
import { createRandom, GameError } from "@games/game";
import type { RoundState } from "@games/realtime";
import { afterEach, describe, expect, it } from "vitest";
import { dayTicks, TICKS_PER_MINUTE } from "./day";
import { pitCentre } from "./gen";
import {
  type Add,
  bound,
  MESSAGE_CAP,
  OVERHEAD_MAX,
  setWorldLimit,
  utf8Length,
  WRAPPER_RESERVE,
  widest,
  worldLimit,
} from "./limit";
import { LONGEST_MESSAGE } from "./messages";
import { createRig, type Rig } from "./testing";
import { BELT_GAP, BELT_TICKS_PER_TILE, MONEY_MAX, TUNING } from "./tuning";
import type { Config, State } from "./types";
import { locate, tileAt } from "./world";

const C = pitCentre(128);
const FULL = "The world is full for this version.";
const SHORT: Config = { dayMinutes: 10 };

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

afterEach(() => setWorldLimit(null));

const roundOf = (rig: Rig): RoundState<State> => ({
  f: 1,
  round: 1,
  tick: rig.tick,
  rng: -2147483648,
  seats: rig.ids,
  game: rig.state,
  batch: 1,
  acts: Object.fromEntries(rig.ids.map((id) => [id, { n: 1, ok: true }])),
});
const sizeOf = (rig: Rig): number => utf8Length(JSON.stringify(roundOf(rig)));
const boundOf = (rig: Rig, extra: readonly Add[] = []): number => bound(rig.state, rig.ids, extra);

/** Part 7: how many world records exist, and in which chunks. */
const recordsOf = (state: State): string =>
  JSON.stringify(
    Object.entries(state.chunks).map(([k, d]) => [
      k,
      Object.keys(d.b ?? {}),
      Object.keys(d.belt ?? {}),
      Object.keys(d.mine ?? {}),
      Object.keys(d.taken ?? {}),
      Object.keys(d.trees ?? {}),
    ]),
  );

/** Free tiles of the clear start area, in a fixed order, for belts. */
function* freeTiles(rig: Rig): Generator<{ x: number; y: number }> {
  for (let y = C - 11; y <= C + 11; y++) {
    for (let x = C - 11; x <= C + 11; x++) {
      if ((x - C) ** 2 + (y - C) ** 2 > 121) continue;
      if (Math.abs(x - C) <= 1 && Math.abs(y - C) <= 1) continue;
      const { key, index } = locate(x, y);
      if (rig.state.chunks[key]?.b?.[index]) continue;
      yield { x, y };
    }
  }
}

/** Seat 0 places one belt on (x, y), standing on it. */
function placeBelt(rig: Rig, x: number, y: number, seat = 0) {
  rig.place(seat, x + 0.5, y + 0.5);
  const p = must(rig.state.players[must(rig.ids[seat])]);
  p.inv[0] = { item: "belt", n: 1 };
  return rig.act(seat, { type: "place", slot: 0, item: "belt", x, y, rot: 0 });
}

/** Fills the world with belts until the next one is refused; returns how many went down. */
function fillWithBelts(rig: Rig): number {
  let n = 0;
  for (const t of freeTiles(rig)) {
    try {
      placeBelt(rig, t.x, t.y);
      n++;
    } catch (e) {
      if (e instanceof GameError && e.message === FULL) return n;
      throw e;
    }
  }
  throw new Error("the start area is full before the limit");
}

describe("world-full limit: the bound", () => {
  it("is a pure function of the round: the same twice, and the constants leave room", () => {
    const rig = createRig(4);
    expect(boundOf(rig)).toBe(boundOf(rig));
    expect(TUNING.worldLimitBytes + OVERHEAD_MAX + WRAPPER_RESERVE).toBeLessThan(MESSAGE_CAP);
    expect(WRAPPER_RESERVE).toBe(64);
  });

  it("is at least the real size of a fresh round, and part 5 is only the names", () => {
    const rig = createRig(4);
    expect(sizeOf(rig)).toBeLessThanOrEqual(boundOf(rig));
    expect(Object.keys(rig.state)).not.toContain("reports");
  });

  it("widths: a round with every field at its cap is no bigger than its bound", () => {
    const rig = createRig(4, { config: SHORT });
    const s = rig.state;
    s.money = MONEY_MAX;
    s.earned = MONEY_MAX;
    s.quota = MONEY_MAX;
    s.day = MONEY_MAX;
    s.nextId = MONEY_MAX;
    s.dayTick = dayTicks(60);
    s.nextDayMinutes = 60;
    s.phase = "shift";
    for (const id of rig.ids) {
      const p = must(s.players[id]);
      p.x = -2.2250738585072014e-308;
      p.y = -2.2250738585072014e-308;
      p.inv = p.inv.map(() => ({ item: "copper-ore" as const, n: TUNING.stackSize }));
      p.job = { kind: "mine", x: 127, y: 127, left: 60 };
      p.craft = Array.from({ length: TUNING.craftQueueMax }, () => ({
        recipe: "iron-plate",
        n: TUNING.craftGroupMax,
        left: 96,
        held: [TUNING.craftGroupMax, TUNING.craftGroupMax],
      }));
      s.names[id] = "\u0001".repeat(32);
      s.samples.cur[id] = { act: TUNING.actPerMinuteMax, walk: TUNING.walkPerMinuteMax };
      s.samples.players[id] = {
        from: 59,
        act: Array.from({ length: 60 }, () => TUNING.actPerMinuteMax),
        walk: Array.from({ length: 60 }, () => 534),
      };
    }
    s.samples.minute = 60;
    s.samples.startMoney = MONEY_MAX;
    s.samples.money = Array.from({ length: 60 }, () => MONEY_MAX);
    const round = roundOf(rig);
    round.round = MONEY_MAX;
    round.tick = MONEY_MAX;
    round.batch = MONEY_MAX;
    for (const id of rig.ids) round.acts[id] = { n: MONEY_MAX, ok: false, error: LONGEST_MESSAGE };
    expect(utf8Length(JSON.stringify(round))).toBeLessThanOrEqual(boundOf(rig));
  });

  it("widths: the widest world records are no narrower than the real ones at their caps", () => {
    const rig = createRig(4);
    rig.put("belt", 127, 127, 3);
    rig.fill(127, 127, [
      ["copper-ore", 1],
      ["iron-plate", 1],
      ["copper-ore", 1],
      ["iron-plate", 1],
    ]);
    const b = rig.put("mine", 125, 125, 3, "p0123456789");
    b.id = MONEY_MAX;
    must(rig.state.chunks[locate(125, 125).key]?.mine)[locate(125, 125).index] = {
      held: "copper-ore",
      t: TUNING.mineSecondsPerOre * 30,
      ore: "copper-ore",
    };
    must(rig.state.chunks[locate(125, 125).key]?.taken ?? {})[1] = 1200;
    // A chest with a full stack of the longest item name in every slot.
    rig.put("chest", 123, 127, 3, "p0123456789");
    must(rig.chestAt(123, 127)).fill({ item: "copper-ore", n: TUNING.stackSize });
    expect(sizeOf(rig)).toBeLessThanOrEqual(boundOf(rig));
    // A full tile at every place its front item can be (a tile with 4 items starts 12 or more along).
    for (let front = (TUNING.beltCap - 1) * BELT_GAP; front <= BELT_TICKS_PER_TILE; front++) {
      rig.fill(127, 127, [["copper-ore", 4]], front);
      expect(sizeOf(rig)).toBeLessThanOrEqual(boundOf(rig));
    }
  });

  it("a belt tile's widest record is `beltCap` items packed against the end", () => {
    // 4 x ["copper-ore", 16 | 12 | 8 | 4]: 77 bytes with its `q` key and braces (81 before d159's
    // change), and the turn `"r":2` that a belt with feeders can get (1C): 6 bytes more.
    const rig = createRig(1);
    rig.put("belt", C + 4, C + 6, 0);
    rig.fill(C + 4, C + 6, [["copper-ore", TUNING.beltCap]]);
    expect(utf8Length(JSON.stringify(rig.beltAt(C + 4, C + 6)))).toBe(77);
    must(rig.beltAt(C + 4, C + 6)).r = 2;
    expect(utf8Length(JSON.stringify(rig.beltAt(C + 4, C + 6)))).toBe(83);
    const at = locate(C + 4, C + 6);
    const wide = widest(rig.state, rig.ids).game.chunks[at.key]?.belt?.[at.index];
    expect(utf8Length(JSON.stringify(wide))).toBe(83);
  });

  it("a splitter's widest record is every slot full, two-digit positions and both turns", () => {
    const rig = createRig(1);
    rig.put("splitter", C + 4, C + 6, 0);
    rig.fill(C + 4, C + 6, [["copper-ore", 2]]);
    must(rig.splitAt(C + 4, C + 6)).r = 1;
    must(rig.splitAt(C + 4, C + 6)).ri = 1;
    const real = utf8Length(JSON.stringify(rig.splitAt(C + 4, C + 6)));
    const at = locate(C + 4, C + 6);
    const wide = widest(rig.state, rig.ids).game.chunks[at.key]?.split?.[at.index];
    expect(utf8Length(JSON.stringify(wide))).toBe(real);
  });

  it("an arm's widest record holds an item, the last phase and a full swing", () => {
    const rig = createRig(1);
    rig.put("arm", C + 4, C + 6, 0);
    Object.assign(must(rig.armAt(C + 4, C + 6)), {
      i: "copper-ore",
      p: 3,
      t: TUNING.armSwingTicks,
    });
    const real = utf8Length(JSON.stringify(rig.armAt(C + 4, C + 6)));
    const at = locate(C + 4, C + 6);
    const wide = widest(rig.state, rig.ids).game.chunks[at.key]?.arm?.[at.index];
    expect(utf8Length(JSON.stringify(wide))).toBe(real);
  });

  it("a building record is as wide as the longest kind name, whichever kind it is", () => {
    const rig = createRig(1);
    const at = locate(C + 4, C + 6);
    const wideB = (kind: "belt" | "arm" | "splitter") => {
      const extra: Add[] = [{ key: at.key, map: "b", index: at.index, kind }];
      return boundOf(rig, extra);
    };
    expect(wideB("splitter")).toBeGreaterThan(wideB("arm"));
    // A chest costs its widest record from the moment it is placed.
    const chestBound = boundOf(rig, [
      { key: at.key, map: "b", index: at.index, kind: "chest" },
      { key: at.key, map: "chest", index: at.index },
    ]);
    rig.put("chest", C + 4, C + 6, 0);
    expect(boundOf(rig)).toBe(chestBound);
  });

  it("a chest's widest record is every slot a full stack of the longest item", () => {
    const rig = createRig(1);
    rig.put("chest", C + 4, C + 6, 0);
    must(rig.chestAt(C + 4, C + 6)).fill({ item: "copper-ore", n: TUNING.stackSize });
    const real = utf8Length(JSON.stringify(rig.chestAt(C + 4, C + 6)));
    const at = locate(C + 4, C + 6);
    const wide = widest(rig.state, rig.ids).game.chunks[at.key]?.chest?.[at.index];
    expect(utf8Length(JSON.stringify(wide))).toBe(real);
    expect(real).toBe(3 * utf8Length('{"item":"copper-ore","n":20}') + 2 + 2);
  });

  it("a mine's widest record names its ore", () => {
    const rig = createRig(1);
    const spot = must(rig.mineSpot());
    rig.put("mine", spot.x, spot.y, 0);
    const at = locate(spot.x, spot.y);
    const mine = must(rig.mineAt(spot.x, spot.y));
    mine.held = "copper-ore";
    mine.ore = "copper-ore";
    mine.t = TUNING.mineSecondsPerOre * 30;
    const wide = widest(rig.state, rig.ids).game.chunks[at.key]?.mine?.[at.index];
    expect(utf8Length(JSON.stringify(wide))).toBe(utf8Length(JSON.stringify(mine)));
  });

  it("a belt stops counting when it is backed up: positions stay in their range", () => {
    const rig = createRig(1);
    rig.put("belt", C + 4, C + 6, 0);
    rig.fill(C + 4, C + 6, [["coal", 1]]);
    rig.run(300);
    expect(rig.beltAt(C + 4, C + 6)?.q).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    const spot = must(rig.mineSpot());
    const m = rig.put("mine", spot.x, spot.y, 0);
    rig.run(TUNING.mineSecondsPerOre * 30 * 3);
    const { key, index } = locate(m.x, m.y);
    expect(rig.state.chunks[key]?.mine?.[index]?.t).toBeLessThanOrEqual(
      TUNING.mineSecondsPerOre * 30,
    );
  });
});

describe("world-full limit: the property test", () => {
  // Heavy: about 2 s here, over 5 s on a loaded CI runner. 260 steps still hit the limit.
  it("random legal actions never leave the bound over the limit, the size over the bound", {
    timeout: 30_000,
  }, () => {
    const rig = createRig(4, { config: SHORT, seed: 33 });
    const start = boundOf(rig);
    setWorldLimit(start + 1500);
    const rnd = createRandom(99);
    const spot = must(rig.mineSpot());
    const ore = must(rig.find((t) => t.ore === "iron-ore"));
    const tree = must(rig.find((t) => t.tree));
    const tiles = [...freeTiles(rig)];
    let refused = 0;
    for (let step = 0; step < 260; step++) {
      const seat = rnd.int(4);
      const id = must(rig.ids[seat]);
      const p = must(rig.state.players[id]);
      const beforeBound = boundOf(rig);
      const before = recordsOf(rig.state);
      const kind = rnd.int(10);
      try {
        if (kind <= 2) {
          const t = must(tiles[rnd.int(tiles.length)]);
          placeBelt(rig, t.x, t.y, seat);
        } else if (kind === 3) {
          const t = must(tiles[rnd.int(tiles.length)]);
          rig.place(seat, t.x + 0.5, t.y + 0.5);
          rig.act(seat, { type: "remove", x: t.x, y: t.y });
        } else if (kind === 4) {
          p.inv[1] = { item: "mine", n: 1 };
          rig.place(seat, spot.x - 1.5, spot.y + 0.5);
          rig.act(seat, { type: "place", slot: 1, item: "mine", x: spot.x, y: spot.y, rot: 0 });
        } else if (kind === 5) {
          rig.place(seat, ore.x + 0.5, ore.y + 1.5);
          rig.act(seat, { type: "work", x: ore.x, y: ore.y });
          rig.run(70);
        } else if (kind === 6) {
          rig.place(seat, tree.x + 0.5, tree.y + 1.5);
          rig.act(seat, { type: "work", x: tree.x, y: tree.y });
          rig.run(40);
        } else if (kind === 7) {
          p.inv[5] = { item: "wood", n: 1 };
          rig.act(seat, { type: "craft", recipe: "plank", n: 1 });
          rig.run(20);
        } else if (kind === 8) {
          rig.act(seat, {
            type: "setDayLength",
            minutes: [10, 20, 30, 45, 60][rnd.int(5)] as number,
          });
          rig.place(seat, C - 4.5, C + 4.5);
          p.inv[2] = { item: "iron-ore", n: 3 };
          rig.act(seat, { type: "sell", slot: 2 });
        } else {
          rig.run(200);
          if (rnd.int(6) === 0) {
            rig.state.earned = rig.state.quota;
            rig.run(lengthOfDay(rig) - rig.state.dayTick);
            if (rig.state.phase === "shift") rig.act(0, { type: "continueDay" });
          }
        }
      } catch (e) {
        if (!(e instanceof GameError)) throw e;
        if (e.message === FULL) refused++;
      }
      const after = boundOf(rig);
      expect(after, `step ${step}`).toBeLessThanOrEqual(worldLimit());
      expect(sizeOf(rig), `step ${step}`).toBeLessThanOrEqual(after);
      if (recordsOf(rig.state) === before) expect(after, `step ${step}`).toBe(beforeBound);
    }
    expect(refused).toBeGreaterThan(0);
  });
});

const lengthOfDay = (rig: Rig): number => dayTicks(rig.state.settings.dayMinutes);

/** Runs a day to its end a minute at a time, jumping the clock to the last tick of each minute. */
function playDayFast(rig: Rig): void {
  const minutes = rig.state.settings.dayMinutes;
  for (let m = 1; m <= minutes; m++) {
    for (const id of rig.ids) {
      rig.state.samples.cur[id] = { act: TUNING.actPerMinuteMax, walk: TUNING.walkPerMinuteMax };
    }
    rig.state.dayTick = m * TICKS_PER_MINUTE - 1;
    rig.step();
  }
}

describe("world-full limit: reserved growth never changes the bound", () => {
  it("at the limit, a minute fold, a day end, continueDay, setDayLength, sell, craft and a verdict", {
    timeout: 30_000,
  }, () => {
    const rig = createRig(4, { config: SHORT });
    fillWithBelts(rig);
    const b = boundOf(rig);
    rig.state.earned = rig.state.quota;
    rig.run(TICKS_PER_MINUTE);
    expect(boundOf(rig)).toBe(b); // a minute fold
    rig.place(0, C - 4.5, C + 4.5);
    must(rig.state.players.p0).inv[3] = { item: "iron-plate", n: 9 };
    rig.act(0, { type: "sell", slot: 3 });
    rig.give(0, "wood", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "setDayLength", minutes: 60 });
    expect(boundOf(rig)).toBe(b);
    expect(() => rig.act(0, { type: "move", from: 40, to: 1 })).toThrow(); // a verdict
    expect(boundOf(rig)).toBe(b);
    rig.run(lengthOfDay(rig) - rig.state.dayTick); // day end
    expect(rig.state.phase).toBe("shift");
    expect(boundOf(rig)).toBe(b);
    rig.act(0, { type: "continueDay" });
    expect(boundOf(rig)).toBe(b);
    expect(sizeOf(rig)).toBeLessThanOrEqual(b);
  });
});

describe("world-full limit: worked example", () => {
  it("replays the table row by row", { timeout: 30_000 }, () => {
    const rig = createRig(4, { config: SHORT });
    const n = fillWithBelts(rig);
    expect(n).toBeGreaterThan(50);
    const B = boundOf(rig);
    expect(B).toBeLessThanOrEqual(TUNING.worldLimitBytes);
    expect(sizeOf(rig)).toBeLessThan(B - 5000); // the real size is far below: the reserve is empty
    // The next belt in a chunk that already has both maps adds a known number of bytes.
    const next = must([...freeTiles(rig)].find((t) => locate(t.x, t.y).index >= 100));
    const at = locate(next.x, next.y);
    const add: Add[] = [
      { key: at.key, map: "b", index: at.index, kind: "belt" },
      { key: at.key, map: "belt", index: at.index },
    ];
    const grow = boundOf(rig, add) - B;
    expect(grow).toBe(177); // 171 before 1C's belt turn `"r":2` (6 bytes), 175 before d159's record
    setWorldLimit(B + grow);
    // place a belt: allowed, B + 177 = the limit
    placeBelt(rig, next.x, next.y);
    expect(boundOf(rig)).toBe(B + grow);
    // place one more belt: refused, nothing changes
    const other = must([...freeTiles(rig)][0]);
    const world = () => JSON.stringify([rig.state.chunks, rig.state.nextId]);
    const snapshot = world();
    expect(() => placeBelt(rig, other.x, other.y)).toThrow(FULL);
    expect(world()).toBe(snapshot);
    // setDayLength 60, sell a stack, craft: allowed
    rig.act(0, { type: "setDayLength", minutes: 60 });
    rig.place(0, C - 4.5, C + 4.5);
    must(rig.state.players.p0).inv[2] = { item: "gear", n: 3 };
    rig.act(0, { type: "sell", slot: 2 });
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(boundOf(rig)).toBe(B + grow);
    // Minute 1 folds, the day ends, continueDay hands the day to the store: the bound stays.
    rig.state.earned = rig.state.quota;
    rig.run(lengthOfDay(rig));
    expect(rig.state.phase).toBe("shift");
    expect(boundOf(rig)).toBe(B + grow);
    rig.act(0, { type: "continueDay" });
    expect(rig.keeps).toHaveLength(1);
    expect(boundOf(rig)).toBe(B + grow);
    // remove a belt, then place a belt: both allowed
    rig.place(0, next.x + 0.5, next.y + 0.5);
    rig.act(0, { type: "remove", x: next.x, y: next.y });
    expect(boundOf(rig)).toBe(B);
    placeBelt(rig, next.x, next.y);
    expect(boundOf(rig)).toBe(B + grow);
    // The periodic save at any row: at most the limit plus the overhead and the wrapper.
    expect(sizeOf(rig) + OVERHEAD_MAX + WRAPPER_RESERVE).toBeLessThan(MESSAGE_CAP);
  });
});

describe("world-full limit: order", () => {
  it("two places for the last bytes: the first received passes, whatever the seat order", () => {
    for (const first of [0, 3]) {
      const rig = createRig(4);
      fillWithBelts(rig);
      const B = boundOf(rig);
      // Make room for exactly one belt.
      const free = [...freeTiles(rig)];
      const a = must(free[0]);
      const b = must(free[1]);
      const at = locate(a.x, a.y);
      const one = boundOf(rig, [
        { key: at.key, map: "b", index: at.index },
        { key: at.key, map: "belt", index: at.index },
      ]);
      setWorldLimit(one);
      expect(one).toBeGreaterThan(B);
      const second = first === 0 ? 3 : 0;
      placeBelt(rig, a.x, a.y, first);
      expect(() => placeBelt(rig, b.x, b.y, second)).toThrow(FULL);
    }
  });

  it("two hand-mining growths in one tick: the lower seat index passes, the other is told", () => {
    const rig = createRig(2);
    const ores = [] as { x: number; y: number }[];
    for (let r = 0; ores.length < 2 && r < 60; r++) {
      const t = rig.find((tile, x, y) => {
        const seen = ores.some((o) => o.x === x && o.y === y);
        return tile.ore === "iron-ore" && !seen;
      });
      if (!t) break;
      ores.push(t);
    }
    const [a, b] = ores;
    expect(ores).toHaveLength(2);
    const target = [must(a), must(b)];
    target.forEach((t, seat) => {
      rig.place(seat, t.x + 0.5, t.y + 1.5);
      rig.act(seat, { type: "work", x: t.x, y: t.y });
      must(rig.state.players[must(rig.ids[seat])]).job = {
        kind: "mine",
        x: t.x,
        y: t.y,
        left: 1,
      };
    });
    const at = locate(must(a).x, must(a).y);
    setWorldLimit(boundOf(rig, [{ key: at.key, map: "taken", index: at.index }]));
    rig.step();
    expect(rig.events.filter((e) => e.t === "full")).toEqual([{ t: "full", player: "p1" }]);
    const gainers = rig.events.flatMap((e) => (e.t === "gain" ? [e.p] : []));
    expect(gainers).toEqual(["p0"]);
    expect(must(rig.state.players.p1).job).toBeNull();
  });
});

describe("world-full limit: every path at the edge", () => {
  it("refuses a belt, a mine over fresh ore, hand mining a fresh ore tile and chopping; changes nothing", () => {
    const rig = createRig(2);
    const n = fillWithBelts(rig);
    expect(n).toBeGreaterThan(0);
    setWorldLimit(boundOf(rig)); // not even a taken entry fits now
    const world = () => JSON.stringify([rig.state.chunks, rig.state.nextId]);
    const frozen = world();
    // A mine over fresh ore.
    const spot = must(rig.mineSpot());
    rig.place(0, spot.x - 1.5, spot.y + 0.5);
    must(rig.state.players.p0).inv[1] = { item: "mine", n: 1 };
    const mine = { type: "place", slot: 1, item: "mine", x: spot.x, y: spot.y, rot: 0 } as const;
    expect(() => rig.act(0, mine)).toThrow(FULL);
    // Hand mining a fresh ore tile: a `full` event for that player, the tile and the ore as they were.
    const ore = must(rig.find((t) => t.ore !== null));
    rig.place(1, ore.x + 0.5, ore.y + 1.5);
    rig.act(1, { type: "work", x: ore.x, y: ore.y });
    rig.run(70);
    expect(rig.events.filter((e) => e.t === "full")).toEqual([{ t: "full", player: "p1" }]);
    expect(must(rig.state.players.p1).job).toBeNull();
    expect(rig.events.some((e) => e.t === "gain")).toBe(false);
    // Chopping.
    const tree = must(rig.find((t) => t.tree));
    rig.place(0, tree.x + 0.5, tree.y + 1.5);
    rig.act(0, { type: "work", x: tree.x, y: tree.y });
    rig.run(40);
    expect(rig.events.filter((e) => e.t === "full")).toEqual([
      { t: "full", player: "p1" },
      { t: "full", player: "p0" },
    ]);
    expect(tileAt(rig.state, tree.x, tree.y).tree).toBe(true);
    expect(world()).toBe(frozen); // the belts of the fill are all that grew
  });

  it("never refuses remove, sell, craft, move, setDayLength, day end, continueDay or finish", {
    timeout: 30_000,
  }, () => {
    const rig = createRig(2, { config: SHORT });
    fillWithBelts(rig);
    rig.place(0, C - 4.5, C + 4.5);
    rig.give(0, "iron-ore", 2);
    rig.act(0, { type: "move", from: 0, to: 6 });
    rig.act(0, { type: "sell", slot: 6 });
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "setDayLength", minutes: 20 });
    rig.state.earned = rig.state.quota;
    rig.run(lengthOfDay(rig));
    rig.act(0, { type: "continueDay" });
    rig.run(lengthOfDay(rig));
    expect(rig.state.phase).toBe("over");
    rig.act(0, { type: "finish" });
    const b = boundOf(rig);
    // Removing a building lets the next place pass.
    const rig2 = createRig(1);
    fillWithBelts(rig2);
    const placed = must(
      Object.values(rig2.state.chunks).flatMap((d) => Object.values(d.b ?? {}))[0],
    );
    rig2.place(0, placed.x + 0.5, placed.y + 0.5);
    rig2.act(0, { type: "remove", x: placed.x, y: placed.y });
    placeBelt(rig2, placed.x, placed.y);
    expect(boundOf(rig2)).toBeLessThanOrEqual(worldLimit());
    expect(b).toBeLessThanOrEqual(worldLimit());
  });

  it("non-placement growth at the edge: mines run, belts fill, state stays under the bound", () => {
    const rig = createRig(4, { config: SHORT });
    // A mine and a belt line first, then fill the rest.
    const spot = must(rig.mineSpot());
    const m = rig.put("mine", spot.x, spot.y, 0);
    for (let i = 0; i < 5; i++) rig.put("belt", m.x + 2 + i, m.y, 0);
    fillWithBelts(rig);
    const b = boundOf(rig);
    const ore = must(rig.find((t) => t.ore !== null));
    rig.place(0, ore.x + 0.5, ore.y + 1.5);
    for (let i = 0; i < 60; i++) {
      rig.run(100);
      expect(sizeOf(rig)).toBeLessThanOrEqual(boundOf(rig));
      expect(boundOf(rig)).toBe(b);
    }
  });
});

describe("world-full limit: long runs", () => {
  it("day length: 10 to 60 minutes at the limit, the whole day played with 4 seats at their widest", () => {
    const rig = createRig(4, { config: SHORT });
    fillWithBelts(rig);
    const b = boundOf(rig);
    rig.act(0, { type: "setDayLength", minutes: 60 });
    rig.state.earned = rig.state.quota;
    playDayFast(rig);
    rig.act(0, { type: "continueDay" });
    expect(rig.state.settings.dayMinutes).toBe(60);
    for (const id of rig.ids) rig.state.samples.cur[id] = { act: 9999, walk: 53499 };
    rig.state.earned = MONEY_MAX;
    rig.state.money = MONEY_MAX;
    playDayFast(rig);
    expect(rig.state.phase).toBe("shift");
    expect(rig.state.samples.minute).toBe(60);
    expect(boundOf(rig)).toBe(b);
    expect(sizeOf(rig)).toBeLessThanOrEqual(b);
    expect(b + OVERHEAD_MAX + WRAPPER_RESERVE).toBeLessThan(MESSAGE_CAP);
  });

  it("40 ten-minute days at the limit: every day is kept whole and the bound never moves", () => {
    const rig = createRig(4, { config: SHORT });
    fillWithBelts(rig);
    const b = boundOf(rig);
    for (let day = 1; day <= 40; day++) {
      rig.state.earned = rig.state.quota;
      playDayFast(rig);
      expect(rig.state.phase, `day ${day}`).toBe("shift");
      expect(rig.state.samples.money).toHaveLength(10);
      expect(boundOf(rig), `day ${day}`).toBe(b);
      expect(sizeOf(rig), `day ${day}`).toBeLessThanOrEqual(b);
      rig.act(0, { type: "continueDay" });
      expect(rig.keeps, `day ${day}`).toHaveLength(day);
      expect(boundOf(rig), `day ${day}`).toBe(b);
    }
    rig.keeps.forEach((k, i) => {
      expect(k.key).toBe(`day:${i + 1}`);
      const report = k.value as { day: number; money: number[]; rows: unknown[] };
      expect(report.day).toBe(i + 1);
      expect(report.money).toHaveLength(10);
      expect(report.rows).toHaveLength(4);
    });
    // On day 41 removing a building lets the next place pass, exactly as on day 1.
    const victim = must(
      Object.values(rig.state.chunks).flatMap((d) => Object.values(d.b ?? {}))[0],
    );
    rig.place(0, victim.x + 0.5, victim.y + 0.5);
    rig.act(0, { type: "remove", x: victim.x, y: victim.y });
    placeBelt(rig, victim.x, victim.y);
    expect(boundOf(rig)).toBe(b);
  });
});
