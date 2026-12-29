import { readFileSync } from "node:fs";
import { loadEngine, type Table } from "@games/chip-pusher";
import { beforeAll, describe, expect, it } from "vitest";
import {
  BONUS,
  type Dice,
  drop,
  fell,
  fullAt,
  type Game,
  isFull,
  newGame,
  prize,
  refill,
  worth,
} from "./game";
import { kitOf, rulesOf, SETUP } from "./setup";
import { readSave, SAVE_KEY, writeSave } from "./store";

const rules = rulesOf(SETUP);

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
    if (kind === 0 && !gone.has(serials[i] as number)) tags.push(tag);
  }
  return tags;
}

/** Plays `drops` chips, as somebody who aims anywhere. */
function play(seed: number, drops: number) {
  const roll = dice(seed);
  const { game, table: start } = newGame(roll, rules);
  const table = engine.openPlayed({ seed, ...start, kit: kitOf(SETUP), lighter: true });
  // Close to the next prize, and cards enough, so that new chips come in this short game.
  game.lit = fullAt(rules) - 5;
  game.out = rules.most + 2;
  // One card that falls over the front, and one at the side: by themselves they need hundreds of chips.
  const { front, halfWidth } = table.facts;
  table.deal({ x: 0, z: front + 5, turn: 0, faceDown: false, tag: 50 });
  table.deal({ x: halfWidth + 5, z: front - 3, turn: 0, faceDown: false, tag: 51 });
  const gone = new Set<number>();
  const all = () => [...game.rack, ...game.pot, ...onTable(table, gone)];
  const [before, worthBefore] = [all().length, worth(all())];
  const got = {
    ...{ front: 0, side: 0, jackpots: 0, cardsLost: 0 },
    ...{ dealt: 0, given: [] as number[], free: 0 },
  };
  for (let k = 0; k < drops; k++) {
    const chip = drop(game, rules);
    if (chip !== null) table.drop((roll(240) - 120) / 10, chip);
    else if (refill(game)) got.free++;
    for (let i = 0; i < 10; i++) {
      table.step();
      for (const { what, kind, tag, serial } of table.fallen) {
        gone.add(serial);
        const news = fell(game, { front: what === "front", card: kind === "card", tag }, rules);
        if (news.what === "won") got.front++;
        if (news.what === "lost") got.side++;
        if (news.what === "jackpot") got.jackpots++;
        if (news.what === "card lost") got.cardsLost++;
      }
      if (isFull(game, rules)) {
        const it = prize(game, roll, rules);
        const from = got.dealt++ % 2 === 0 ? "left" : "right";
        if ("card" in it) {
          expect(table.dispense({ from, kind: "card", tag: it.card })).toBe(true);
          continue;
        }
        for (const tag of it.chips) {
          got.given.push(tag);
          expect(table.dispense({ from, kind: "chip", tag })).toBe(true);
        }
      }
    }
  }
  return { game, got, before, worthBefore, after: all().length, worthAfter: worth(all()) };
}

describe("the rules on a real table", () => {
  it("loses no chip and makes none, except for the ones it gives away", () => {
    // Three seconds of play, because CI is ten times slower than a desktop and this may take 20 there.
    // What a table pays in a long game is in the checks of the engine (`check pays`).
    const { got, before, worthBefore, after, worthAfter } = play(3, 18);
    expect(got.front).toBeGreaterThan(5);
    expect(got.front).toBeGreaterThan(got.side);
    expect([got.jackpots, got.cardsLost]).toEqual([1, 1]);
    // Every jackpot leaves one chip of 25 behind for the next. (Free chips empty the jackpot.)
    expect(got.free).toBe(0);
    expect(got.dealt).toBeGreaterThan(0);
    expect(got.given.length).toBeGreaterThanOrEqual(BONUS);
    expect(after - before).toBe(got.jackpots + got.given.length);
    expect(worthAfter - worthBefore).toBe(got.jackpots * 25 + worth(got.given));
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
  const some = (): { game: Game; bytes: Uint8Array } => {
    const { game, table } = newGame(dice(1), rules);
    return { game, bytes: engine.openPlayed({ seed: 1, ...table }).save() };
  };

  it("brings back the game and the table", () => {
    const { game, bytes } = some();
    const area = storage();
    writeSave(game, bytes, area);
    const back = readSave(area);
    expect(back?.game).toEqual(game);
    expect(back?.table).toEqual(bytes);
    expect(engine.load(back?.table as Uint8Array)?.onTable).toBeGreaterThan(400);
    // A browser keeps about 5 MB.
    expect(area.kept[SAVE_KEY]?.length).toBeLessThan(30_000);
  });

  it("starts over when it is broken, old or not there", () => {
    const { game, bytes } = some();
    const area = storage();
    expect(readSave(area)).toBeNull();
    expect(readSave(null)).toBeNull();
    writeSave(game, bytes, area);
    const good = JSON.parse(area.kept[SAVE_KEY] as string);
    const broken = [
      "{",
      JSON.stringify({ ...good, version: 99 }),
      JSON.stringify({ ...good, game: { ...game, rack: [77] } }),
      JSON.stringify({ ...good, game: { ...game, lit: -1 } }),
      JSON.stringify({ ...good, table: "%%%" }),
    ];
    for (const text of broken) expect(readSave(storage({ [SAVE_KEY]: text }))).toBeNull();
  });

  it("goes on when the storage is full", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    const { game, bytes } = some();
    expect(() => writeSave(game, bytes, full)).not.toThrow();
  });
});
