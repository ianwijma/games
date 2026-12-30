import { describe, expect, it } from "vitest";
import { newRun, newShelf } from "./game";
import { CHOICE, LEVELS, type Setup, setupOf } from "./setup";
import {
  clearSave,
  readBest,
  readChoice,
  readSave,
  readShelf,
  readWay,
  SAVE_KEY,
  type Save,
  SHELF_KEY,
  writeBest,
  writeChoice,
  writeSave,
  writeShelf,
  writeWay,
} from "./store";
import { TOYS } from "./toys";

const store = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};
const hard: Setup = { ...LEVELS.hard.values, level: "hard" };
const save: Save = { box: new Uint8Array([1, 2, 250]), toys: 12, setup: hard, run: null };

describe("a saved game", () => {
  it("comes back on its own machine, and each way to play has one", () => {
    const at = store();
    writeSave("endless", save, at);
    expect(readSave("endless", at)).toEqual(save);
    expect(readSave("plays", at)).toBeNull();
    const run = { left: 7, won: 3, best: 5 };
    writeSave("plays", { ...save, run }, at);
    expect(readSave("plays", at)?.run).toEqual(run);
    clearSave("plays", at);
    expect(readSave("plays", at)).toBeNull();
    expect(readSave("endless", at)).toEqual(save);
  });

  it("is not one to come back to when it is over", () => {
    const at = store();
    writeSave("plays", { ...save, run: { ...newRun(null), left: 0 } }, at);
    expect(readSave("plays", at)).toBeNull();
    const empty = { ...save, toys: 0, setup: { ...hard, refill: false } };
    writeSave("endless", empty, at);
    expect(readSave("endless", at)).toBeNull();
  });

  it("starts again when it is broken", () => {
    const at = store();
    writeSave("endless", save, at);
    const good = JSON.parse(at.getItem(SAVE_KEY) ?? "");
    const broken = [
      { version: 0 },
      { box: "%" },
      { box: 5 },
      { toys: -1 },
      { run: { left: 3 } },
      { setup: null },
      { setup: { ...hard, toys: 31 } },
      { setup: { ...hard, level: "toString" } },
    ];
    for (const part of broken) {
      at.setItem(SAVE_KEY, JSON.stringify({ ...good, ...part }));
      expect(readSave("endless", at)).toBeNull();
    }
    for (const text of ["", "{", "null", "7"]) {
      at.setItem(SAVE_KEY, text);
      expect(readSave("endless", at)).toBeNull();
    }
    expect(readSave("endless", null)).toBeNull();
  });
});

describe("your shelf", () => {
  const some = { shelf: TOYS.map((_, i) => (i === 5 ? 2 : 0)), plays: 9 };

  it("stays when a game goes, and has room for toys that came later", () => {
    const at = store();
    writeShelf(some, at);
    writeSave("endless", save, at);
    clearSave("endless", at);
    expect(readShelf(at)).toEqual(some);
    writeShelf({ shelf: [2, 0, 1], plays: 4 }, at);
    expect(readShelf(at).shelf).toEqual(TOYS.map((_, i) => [2, 0, 1][i] ?? 0));
    at.setItem(SHELF_KEY, '{"shelf":[-1],"plays":0}');
    expect(readShelf(at)).toEqual(newShelf());
  });

  it("comes along from before the lobby, with its box", () => {
    const old = JSON.stringify({ version: 1, game: some, box: btoa("abc") });
    const at = store();
    at.setItem(SAVE_KEY, old);
    expect(readShelf(at)).toEqual(some);
    expect(readSave("endless", at)).toMatchObject({ setup: setupOf(CHOICE), run: null });
    expect(readSave("plays", at)).toBeNull();
    // Also when the first thing somebody does is throwing that box away.
    clearSave("endless", at);
    expect(readShelf(at)).toEqual(some);
  });
});

describe("the lobby remembers", () => {
  it("how you play, and what you set", () => {
    const at = store();
    expect([readWay(at), readChoice(at)]).toEqual(["endless", CHOICE]);
    writeWay("plays", at);
    writeChoice({ level: "custom", own: LEVELS.easy.values }, at);
    expect(readWay(at)).toBe("plays");
    expect(readChoice(at)).toEqual({ level: "custom", own: LEVELS.easy.values });
    // Custom without settings that make sense is nothing.
    writeChoice({ level: "custom", own: { ...LEVELS.easy.values, clock: 7 } }, at);
    expect(readChoice(at)).toEqual(CHOICE);
  });

  it("your best on every level, and only when it is more", () => {
    const at = store();
    writeBest("hard", 4, at);
    writeBest("hard", 3, at);
    writeBest("custom", 9, at);
    expect([readBest("hard", at), readBest("custom", at), readBest("easy", at)]).toEqual([
      4,
      9,
      null,
    ]);
  });
});
