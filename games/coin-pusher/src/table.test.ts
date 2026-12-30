import { readFileSync } from "node:fs";
import { KIND, loadEngine, type Table } from "@games/chip-pusher";
import { beforeAll, describe, expect, it } from "vitest";
import {
  BONUS,
  type Dice,
  drop,
  fell,
  GIFT_CARD,
  GIFTS,
  newGame,
  refill,
  STOPS,
  TOWER,
  takeCard,
  takeGift,
  takeTower,
  worth,
} from "./game";
import { kitOf, laid, rulesOf, SETUP, type Setup, writeSetup } from "./setup";
import {
  readBest,
  readSave,
  readWay,
  SAVE_KEY,
  type Save,
  writeBest,
  writeSave,
  writeWay,
} from "./store";

/** Usual chips and no towers: a jackpot that you get at once is quick to count. */
const PLAIN = { ...SETUP, sizes: false, towers: false, wheel: false };
const rules = rulesOf(PLAIN);

/** The rules on the real table. */
let engine: Awaited<ReturnType<typeof loadEngine>>;
beforeAll(async () => {
  const file = new URL("../../../packages/chip-pusher/src/engine.wasm", import.meta.url);
  engine = await loadEngine(new Uint8Array(readFileSync(file)));
});

const dice = (seed: number): Dice => {
  let state = seed;
  return (n) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * n);
  };
};

/** The tags of the chips that are on the table: not those that fell and are still seen. */
function onTable(table: Table, gone: ReadonlySet<number>) {
  const [poses, serials] = [table.poses(), table.serials()];
  const tags: number[] = [];
  for (let i = 0; i < table.places; i++) {
    const [tag, kind] = poses.subarray(i * 8 + 6, i * 8 + 8) as unknown as [number, number];
    // A chip of any size.
    const chip = kind === KIND.chip || kind > KIND.sized;
    if (chip && !gone.has(serials[i] as number)) tags.push(tag);
  }
  return tags;
}

/** Plays `drops` chips, as somebody who aims anywhere, on a small table that is too full: a lot falls soon. */
function play(seed: number, drops: number) {
  const roll = dice(seed);
  const { game, table: start } = newGame(roll, rules);
  // Without cards of its own: the two below are the only ones that fall.
  const chips = start.chips.slice(0, 260);
  const table = engine.open({ seed, size: 0.5, chips, kit: kitOf(PLAIN), lighter: true });
  // Chips enough for the whole game: free ones would empty the jackpot.
  game.rack.push(...game.rack);
  // Close to the last blue lamp: new chips come in this short game.
  game.gifts = GIFTS.length - 1;
  game.lit = (GIFTS.at(-1) as number) * rules.each - 5;
  // One card that falls over the front, and one at the side: by themselves they need hundreds of chips.
  const { front, halfWidth } = table.facts;
  table.deal({ x: 0, z: front + 5, turn: 0, faceDown: false, tag: 50 });
  table.deal({ x: halfWidth + 5, z: front - 3, turn: 0, faceDown: false, tag: 51 });
  const gone = new Set<number>();
  const all = () => [...game.rack, ...game.pot, ...onTable(table, gone)];
  const [before, worthBefore] = [all().length, worth(all())];
  const got = {
    ...{ front: 0, side: 0, jackpots: 0, cardsLost: 0 },
    ...{ given: [] as number[], free: 0 },
  };
  for (let k = 0; k < drops; k++) {
    const chip = drop(game, rules);
    if (chip !== null) table.drop((roll(200) / 100 - 1) * (halfWidth - 2), chip);
    else if (refill(game)) got.free++;
    for (let i = 0; i < 6; i++) {
      table.step();
      for (const { what, kind, tag, serial } of table.fallen) {
        gone.add(serial);
        const news = fell(game, { front: what === "front", card: kind === "card", tag }, rules);
        if (news.what === "won") got.front++;
        if (news.what === "lost") got.side++;
        if (news.what === "jackpot") got.jackpots++;
        if (news.what === "card lost") got.cardsLost++;
      }
      for (const tag of takeGift(game, roll, rules) ?? []) {
        got.given.push(tag);
        expect(table.dispense({ from: "left", kind: "chip", tag })).toBe(true);
      }
    }
  }
  const card = takeCard(game, roll, rules);
  expect(table.dispense({ from: "right", kind: "card", tag: card })).toBe(true);
  return { game, got, before, worthBefore, after: all().length, worthAfter: worth(all()) };
}

describe("the rules on a real table", () => {
  it("loses no chip and makes none, except for the ones it gives away", () => {
    // Short, because CI is ten times slower than a desktop, and other tests wait for the same computer.
    // What a table pays in a long game is in the checks of the engine (`check pays`).
    const { got, before, worthBefore, after, worthAfter } = play(2, 60);
    // Both ways off the table have to count.
    expect(got.front).toBeGreaterThan(5);
    expect(got.side).toBeGreaterThan(2);
    expect([got.jackpots, got.cardsLost]).toEqual([1, 1]);
    // Every jackpot leaves one chip of 25 behind for the next. (Free chips empty the jackpot.)
    expect(got.free).toBe(0);
    expect(got.given).toHaveLength(BONUS);
    expect(after - before).toBe(got.jackpots + got.given.length);
    expect(worthAfter - worthBefore).toBe(got.jackpots * 25 + worth(got.given));
  });
});

describe("a tower on a real table", () => {
  it("brings the jackpot back, every chip in its own size, with a present on it", () => {
    const roll = dice(3);
    const { game } = newGame(roll, rulesOf(SETUP));
    game.pot = Array.from({ length: 70 }, (_, i) => i % 5);
    game.toTower = TOWER.cards;
    const kit = kitOf(SETUP);
    const table = engine.open({ seed: 3, chips: Array(60).fill(1), kit });
    for (let i = 0; i < 30; i++) table.step();
    table.moving = false;
    const tags = takeTower(game, "cards", roll);
    expect(table.raise({ tags, top: { kind: 0, tag: 0 } })).toBe(true);
    let steps = 0;
    while (table.rising && steps++ < 400) table.step();
    expect(steps).toBeLessThan(300);
    // Nothing had to make room, and nothing came from nowhere.
    expect(worth(onTable(table, new Set()))).toBe(60 * 5 + worth(tags));
    expect(table.onTable).toBe(60 + 70 + 1);
    // A save has all of it, and a machine without towers still loads that.
    for (const setup of [SETUP, PLAIN]) {
      expect(engine.load(table.save(), { kit: kitOf(setup) })?.onTable).toBe(table.onTable);
    }
  });
});

describe("a new table", () => {
  /** The cards on it, from the back to the front. */
  const cardsOn = (setup: Setup) => {
    const { chips, cards } = newGame(dice(4), rulesOf(setup)).table;
    const table = engine.openPlayed({
      ...{ seed: 4, chips, cards: laid(setup, cards), kit: kitOf(setup) },
    });
    const all = Array.from(table.poses());
    return Array.from({ length: table.places }, (_, i) => all.slice(i * 8, i * 8 + 8))
      .filter((pose) => pose[7] === KIND.card)
      .map((pose) => ({ tag: pose[6] as number, z: pose[2] as number }))
      .sort((a, b) => a.z - b.z);
  };

  it("has a gift card in front, and the other cards where they were", () => {
    for (const sizes of [true, false]) {
      for (const level of ["normal", "hard"] as const) {
        const setup = { ...SETUP, sizes, level };
        const [now, before] = [cardsOn(setup), cardsOn({ ...setup, wheel: false })];
        const own = now.filter(({ tag }) => tag !== GIFT_CARD);
        expect(now).toHaveLength(before.length + 1);
        // To a centimetre: two can lie next to each other.
        const gift = now.find(({ tag }) => tag === GIFT_CARD)?.z as number;
        for (const { z } of own) expect(gift).toBeGreaterThan(z - 1);
        for (const [i, { z }] of own.entries()) expect(z).toBeCloseTo(before[i]?.z as number, 0);
      }
    }
  });
});

describe("the side flaps on a real table", () => {
  it("let nothing get lost at the sides", () => {
    const kit = kitOf(SETUP);
    const table = engine.open({ seed: 5, chips: Array(40).fill(1), kit });
    const { wallEnd, front, halfWidth } = table.facts;
    table.flaps = true;
    for (let i = 0; i < 60; i++) table.step();
    expect(table.flapsOut).toBe(1);
    // Cards that would fall into the gap.
    for (const s of [-1, 1]) {
      const at = { x: s * (halfWidth - 1.5), z: (wallEnd + front) / 2, turn: 0 };
      table.deal({ ...at, faceDown: false, tag: 1 });
    }
    const fallen: string[] = [];
    for (let i = 0; i < 240; i++) {
      table.step();
      fallen.push(...table.fallen.map(({ what }) => what));
    }
    expect(fallen).not.toContain("side");
  });
});

describe("the save", () => {
  const storage = (start: Record<string, string> = {}) => {
    const kept = { ...start };
    return {
      kept,
      getItem: (key: string) => kept[key] ?? null,
      setItem: (key: string, value: string) => {
        kept[key] = value;
      },
    };
  };
  const some = (): Save => {
    const { game, table } = newGame(dice(1), rules);
    return { game, table: engine.openPlayed({ seed: 1, ...table }).save(), setup: PLAIN };
  };

  it("brings back the game, the table and the machine it is on", () => {
    const save = some();
    const area = storage();
    writeSave("endless", save, area);
    // What is chosen for the next game does not change this one.
    writeSetup({ ...SETUP, level: "hard" }, area);
    const back = readSave("endless", area);
    expect(back).toEqual(save);
    expect(engine.load(back?.table as Uint8Array)?.onTable).toBeGreaterThan(400);
    // A browser keeps about 5 MB.
    expect(area.kept[SAVE_KEY]?.length).toBeLessThan(30_000);
  });

  it("goes on with a game from before the lobby, on the machine of this device", () => {
    const area = storage();
    writeSave("endless", some(), area);
    const { setup: _, ...before } = JSON.parse(area.kept[SAVE_KEY] as string);
    area.setItem(SAVE_KEY, JSON.stringify(before));
    expect(readSave("endless", area)?.setup).toEqual(SETUP);
    writeSetup({ ...SETUP, pins: false }, area);
    expect(readSave("endless", area)?.setup).toEqual({ ...SETUP, pins: false });
  });

  it("goes on with a game from before the extra parts, on the machine without them", () => {
    const save = some();
    const area = storage();
    writeSave("endless", { ...save, setup: SETUP }, area);
    const old = JSON.parse(area.kept[SAVE_KEY] as string);
    for (const key of ["hand", "token", "wheel", "flaps"]) delete old.setup[key];
    for (const key of ["tokens", "owed", "spins", "flaps"]) delete old.game[key];
    area.setItem(SAVE_KEY, JSON.stringify(old));
    const off = { hand: false, token: false, wheel: false, flaps: false };
    expect(readSave("endless", area)).toEqual({ ...save, setup: { ...SETUP, ...off } });
  });

  it("keeps a wheel that still turns, a tower that still comes and the flaps", () => {
    const save = some();
    const more = { tokens: 2, owed: ["wheel" as const], spins: [7, 0], flaps: 300 };
    Object.assign(save.game, more);
    const area = storage();
    writeSave("endless", save, area);
    expect(readSave("endless", area)?.game).toMatchObject(more);
    for (const bad of [{ spins: [8] }, { owed: ["hat"] }, { flaps: -1 }, { tokens: "no" }]) {
      const data = JSON.parse(area.kept[SAVE_KEY] as string);
      Object.assign(data.game, bad);
      expect(readSave("endless", storage({ [SAVE_KEY]: JSON.stringify(data) }))).toBeNull();
    }
  });

  it("goes on with a game from before the half moon", () => {
    const save = some();
    const { game } = save;
    const area = storage();
    writeSave("endless", save, area);
    const old = JSON.parse(area.kept[SAVE_KEY] as string);
    const { gifts: _, stops: __, ...before } = { ...game, lit: 30, out: 2 };
    area.setItem(SAVE_KEY, JSON.stringify({ ...old, game: before }));
    expect(readSave("endless", area)?.game).toEqual({ ...game, lit: 30, gifts: 0, stops: STOPS });
  });

  it("goes on with a game from before the towers, on the machine as it is now", () => {
    const save = some();
    const { game } = save;
    const area = storage();
    writeSave("endless", save, area);
    const old = JSON.parse(area.kept[SAVE_KEY] as string);
    const { toTower: _, hand: __, ...before } = game;
    area.setItem(SAVE_KEY, JSON.stringify({ ...old, game: before }));
    const back = readSave("endless", area);
    expect(back?.game).toEqual({ ...game, toTower: 0, hand: [] });
    const table = engine.load(back?.table as Uint8Array, { kit: kitOf(SETUP) });
    expect(table?.onTable).toBeGreaterThan(700);
  });

  it("starts over when it is broken, old or not there", () => {
    const save = some();
    const { game } = save;
    const area = storage();
    expect(readSave("endless", area)).toBeNull();
    expect(readSave("endless", null)).toBeNull();
    writeSave("endless", save, area);
    const good = JSON.parse(area.kept[SAVE_KEY] as string);
    const broken = [
      "{",
      JSON.stringify({ ...good, version: 99 }),
      JSON.stringify({ ...good, game: { ...game, rack: [77] } }),
      JSON.stringify({ ...good, game: { ...game, lit: -1 } }),
      JSON.stringify({ ...good, table: "%%%" }),
    ];
    for (const text of broken) {
      expect(readSave("endless", storage({ [SAVE_KEY]: text }))).toBeNull();
    }
  });

  it("keeps a quota game beside the endless one", () => {
    const [endless, quota] = [some(), some()];
    quota.game.run = { round: 3, points: 1200, over: false };
    const area = storage();
    writeSave("endless", endless, area);
    writeSave("quota", quota, area);
    expect(readSave("endless", area)?.game.run).toBeNull();
    expect(readSave("quota", area)?.game.run).toEqual(quota.game.run);
    // Neither of them is taken for the other.
    const swapped = storage({ [SAVE_KEY]: area.kept[`${SAVE_KEY}:quota`] as string });
    expect(readSave("endless", swapped)).toBeNull();
  });

  it("remembers how you played, and how far you came", () => {
    const area = storage();
    expect([readWay(area), readBest(area)]).toEqual(["endless", null]);
    writeWay("quota", area);
    expect(readWay(area)).toBe("quota");
    expect(writeBest({ round: 2, points: 500 }, area)).toBe(true);
    expect(writeBest({ round: 1, points: 9000 }, area)).toBe(false);
    expect(writeBest({ round: 2, points: 501 }, area)).toBe(true);
    expect(readBest(area)).toEqual({ round: 2, points: 501 });
    for (const key of Object.keys(area.kept)) area.kept[key] = "{";
    expect([readWay(area), readBest(area)]).toEqual(["endless", null]);
  });

  it("goes on when the storage is full", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => writeSave("endless", some(), full)).not.toThrow();
  });
});
