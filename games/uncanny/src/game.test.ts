import { createKept } from "@games/react/solo";
import { SHELVES } from "@games/tumble/cans";
import { describe, expect, it } from "vitest";
import {
  canFire,
  canSwitch,
  clear,
  fire,
  hasTool,
  isOpen,
  MOST_STARS,
  newProgress,
  newRound,
  nextTool,
  starsFor,
  TOOLS,
  toolOf,
  total,
} from "./game";
import { readSave, SAVE_KEY, writeSave } from "./store";

describe("a round", () => {
  it("gives two turns more than you need, and then it is over", () => {
    const round = newRound(2);
    const ball = toolOf("leather");
    expect([1, 2, 3, 4, 5].map(() => fire(round, ball))).toEqual([true, true, true, true, false]);
    expect(round.used).toBe(4);
  });

  it("counts four shots of the cork gun as one turn, and keeps you at the gun until then", () => {
    const round = newRound(1);
    const gun = toolOf("cork");
    fire(round, gun);
    expect(round).toEqual({ turns: 2, used: 1, shots: 3 });
    expect(canSwitch(round)).toBe(false);
    for (let i = 0; i < 3; i++) fire(round, gun);
    expect(canSwitch(round)).toBe(true);
    fire(round, gun);
    expect(round.used).toBe(2);
  });

  it("lets you shoot what is left of the last turn", () => {
    const round = newRound(0);
    const gun = toolOf("shot");
    for (let i = 0; i < 3; i++) fire(round, gun);
    expect([round.turns, round.shots, canFire(round)]).toEqual([0, 1, true]);
    fire(round, gun);
    expect(canFire(round)).toBe(false);
  });

  it("gives three stars for the best, and always one for an empty shelf", () => {
    expect([1, 2, 3, 4, 5].map((used) => starsFor(2, used))).toEqual([3, 3, 2, 1, 1]);
  });
});

describe("progress", () => {
  it("opens two shelves at first, and always one past what you cannot do", () => {
    const progress = newProgress();
    expect([0, 1, 2].map((n) => isOpen(progress, n))).toEqual([true, true, false]);
    // The first one was too hard: the second one opens the way all the same.
    clear(progress, 1, 1);
    expect([2, 3, 4].map((n) => isOpen(progress, n))).toEqual([true, true, false]);
    progress.stars.fill(3);
    expect(isOpen(progress, SHELVES.length)).toBe(false);
  });

  it("gives a tool at so many stars, once, and says so", () => {
    const progress = newProgress();
    expect(nextTool(progress)?.id).toBe("cork");
    expect(clear(progress, 0, 3).tools).toEqual([]);
    expect(clear(progress, 1, 3).tools.map((t) => t.id)).toEqual(["cork"]);
    expect(clear(progress, 1, 3)).toEqual({ stars: 3, better: false, tools: [], place: null });
  });

  it("keeps your most stars, and counts what an old shelf gives more", () => {
    const progress = newProgress();
    clear(progress, 0, 2);
    expect(clear(progress, 0, 1).better).toBe(false);
    expect(total(progress)).toBe(2);
    expect(clear(progress, 0, 3).better).toBe(true);
    expect(total(progress)).toBe(3);
  });

  it("says when another place opens", () => {
    const progress = newProgress();
    for (let n = 0; n < 8; n++) expect(clear(progress, n, 1).place).toBeNull();
    expect(clear(progress, 8, 1).place).toBe("The fence");
    expect(clear(progress, 9, 1).place).toBeNull();
  });

  it("has everything long before you have every star", () => {
    const last = Math.max(...TOOLS.map((t) => t.stars));
    // Somebody with two stars on every shelf has it all.
    expect(last).toBeLessThanOrEqual(SHELVES.length * 2);
    expect(MOST_STARS).toBe(90);
    // And with one star on each you still get something in every place.
    expect(TOOLS.filter((t) => t.stars > 0 && t.stars <= SHELVES.length)).toHaveLength(3);
  });
});

describe("what stays in the browser", () => {
  const area = (text: string | null = null) => {
    const kept = new Map<string, string>(text === null ? [] : [[SAVE_KEY, text]]);
    return createKept(SAVE_KEY, 1, () => ({
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
    }));
  };

  it("comes back as it was", () => {
    const [store, progress] = [area(), newProgress()];
    clear(progress, 0, 3);
    clear(progress, 1, 2);
    Object.assign(progress, { shelf: 2, tool: "cork" });
    writeSave(progress, store);
    expect(readSave(store)).toEqual(progress);
  });

  it("begins again when it is broken, and keeps what is good", () => {
    expect(readSave(area("{"))).toEqual(newProgress());
    expect(readSave(area(JSON.stringify({ version: 99 })))).toEqual(newProgress());
    const odd = { stars: [3, "x", 17, -4], shelf: 28, tool: "iron" };
    const read = readSave(area(JSON.stringify({ version: 1, game: odd })));
    expect(read.stars.slice(0, 5)).toEqual([3, 0, 3, 0, 0]);
    expect(read.stars).toHaveLength(SHELVES.length);
    // Not open, and not theirs.
    expect([read.shelf, read.tool]).toEqual([0, "leather"]);
    expect(hasTool(read, toolOf("iron"))).toBe(false);
  });
});
