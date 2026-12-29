import { readFileSync } from "node:fs";
import { loadEngine } from "@games/claw";
import { describe, expect, it } from "vitest";
import { type Dice, FULL, fill, found, newGame, win } from "./game";
import { arrows, push } from "./stick";
import { readSave, SAVE_KEY, writeSave } from "./store";
import { TOYS } from "./toys";

/** Always the same row of numbers. */
const dice = (seed: number): Dice => {
  let state = seed;
  return (n) => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
    return Math.floor((state / 2 ** 31) * n);
  };
};

describe("the shelf", () => {
  it("counts what you win, and knows what is new", () => {
    const game = newGame();
    expect(win(game, 4)).toEqual({ kind: 4, fresh: true, count: 1 });
    expect(win(game, 4)).toEqual({ kind: 4, fresh: false, count: 2 });
    expect(found(game)).toBe(1);
  });

  it("has a name of its own for every toy, and three of each animal", () => {
    expect(new Set(TOYS.map((toy) => toy.name)).size).toBe(TOYS.length);
    for (let i = 0; i < TOYS.length; i += 3) {
      const row = TOYS.slice(i, i + 3);
      expect(row.map((toy) => toy.rarity)).toEqual(["common", "rare", "gold"]);
      // Gold is only rare. The claw holds it as well as the others.
      expect(row[2]?.shape).toBe(row[0]?.shape);
    }
  });
});

describe("the box", () => {
  it("gets as many as asked, never more than three of the same, and gold seldom", () => {
    let gold = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const kinds = fill(newGame(), [], FULL, dice(seed));
      expect(kinds).toHaveLength(FULL);
      for (const kind of kinds) {
        expect(kinds.filter((k) => k === kind).length).toBeLessThanOrEqual(3);
        if (TOYS[kind]?.rarity === "gold") gold++;
      }
    }
    // One or two in every box.
    expect(gold / 60).toBeGreaterThan(0.8);
    expect(gold / 60).toBeLessThan(4);
  });

  it("always has something in it that you do not have yet, and gold is luck", () => {
    const game = newGame();
    // Only one rare toy is missing: that one is not in the box by itself.
    for (const kind of TOYS.keys()) if (kind !== 10) win(game, kind);
    for (let seed = 1; seed <= 40; seed++) {
      expect(fill(game, [], FULL, dice(seed))).toContain(10);
      expect(fill(game, [0, 3, 6], 8, dice(seed))).toContain(10);
    }
    // Only one of gold is missing: most of the time it is not there.
    win(game, 10);
    game.shelf[11] = 0;
    const boxes = Array.from({ length: 60 }, (_, i) => fill(game, [], FULL, dice(i + 1)));
    const with11 = boxes.filter((kinds) => kinds.includes(11)).length;
    expect(with11).toBeGreaterThan(3);
    expect(with11).toBeLessThan(35);
    // And when you have them all, it still fills.
    win(game, 11);
    expect(fill(game, [], FULL, dice(1))).toHaveLength(FULL);
  });

  it("can be emptied: whoever plays on finds all of them", () => {
    const all: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const game = newGame();
      const roll = dice(seed);
      let box = fill(game, [], FULL, roll);
      let won = 0;
      while (found(game) < TOYS.length && won < 5000) {
        const [kind] = box.splice(roll(box.length), 1);
        win(game, kind as number);
        won++;
        if (box.length <= 22) box = [...box, ...fill(game, box, FULL - box.length, roll)];
      }
      expect(found(game)).toBe(TOYS.length);
      all.push(won);
    }
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    // Not in an evening, and not in a year: you win about four times in ten plays.
    expect(mean).toBeGreaterThan(150);
    expect(mean).toBeLessThan(600);
  });
});

describe("a saved game", () => {
  const store = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  };

  it("comes back with its shelf and every toy in the box", async () => {
    const file = new URL("../../../packages/claw/src/engine.wasm", import.meta.url);
    const engine = await loadEngine(new Uint8Array(readFileSync(file)));
    const shapes = TOYS.map((toy) => toy.shape);
    const game = newGame();
    win(game, 5);
    game.plays = 9;
    const toys = fill(game, [], FULL, dice(3)).map((kind) => ({ kind, tag: kind }));
    const box = engine.open({ seed: 3, shapes, toys, full: true });
    const at = store();
    writeSave(game, box.save(), at);
    const saved = readSave(at);
    expect(saved?.game).toEqual(game);
    expect(engine.load(saved?.box ?? new Uint8Array(), { seed: 1, shapes })?.left).toBe(FULL);
  });

  it("starts again when it is broken, and has room for toys that came later", () => {
    const at = store();
    for (const text of ["", "{", "null", '{"version":0}', '{"version":1,"game":{"shelf":[-1]}}']) {
      at.setItem(SAVE_KEY, text);
      expect(readSave(at)).toBeNull();
    }
    writeSave({ shelf: [2, 0, 1], plays: 4 }, new Uint8Array([1]), at);
    expect(readSave(at)?.game.shelf).toEqual(TOYS.map((_, i) => [2, 0, 1][i] ?? 0));
  });
});

describe("the stick", () => {
  it("does nothing for a thumb that only rests, and goes fastest at the edge", () => {
    expect(push(0, 0, 40)).toMatchObject({ x: 0, y: 0 });
    expect(push(3, -2, 40)).toMatchObject({ x: 0 });
    const [half, edge, off] = [push(20, 0, 40), push(40, 0, 40), push(400, 0, 40)];
    expect(half.x).toBeGreaterThan(0.1);
    expect(half.x).toBeLessThan(0.5);
    expect(edge.x).toBeCloseTo(1);
    expect(off).toMatchObject({ x: edge.x, knob: { x: 40, y: 0 } });
  });

  it("goes as fast slanting as straight, with keys too", () => {
    const { x, y } = arrows(["ArrowLeft", "ArrowUp"]);
    expect(Math.hypot(x, y)).toBeCloseTo(1);
    expect(arrows(["ArrowLeft", "ArrowRight"])).toEqual({ x: 0, y: 0 });
  });
});
