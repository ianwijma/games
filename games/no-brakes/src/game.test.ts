import { newDrive, step, tap } from "@games/road";
import { describe, expect, it } from "vitest";
import { bestOn, dayOf, finish, newGame, roadOf, type Trip } from "./game";
import { count, doneBy, GOALS, newTally, open, textOf } from "./goals";
import { between, CARS, nextAfter, PRIZES, STREETS } from "./prizes";
import { readSave, SAVE_KEY, writeSave } from "./store";

const HOME: Trip = { street: "dusk", day: null };
const tally = (more: Partial<ReturnType<typeof newTally>>) => ({ ...newTally(), ...more });
function box(text?: string) {
  const all = new Map<string, string>(text === undefined ? [] : [[SAVE_KEY, text]]);
  return {
    getItem: (key: string) => all.get(key) ?? null,
    setItem: (key: string, value: string) => void all.set(key, value),
  };
}

describe("goals", () => {
  it("are three at a time, and a new one comes for each that you did", () => {
    expect(open([])).toEqual([0, 1, 2]);
    expect(open([1])).toEqual([0, 2, 3]);
    expect(open(GOALS.map((_, i) => i))).toEqual([]);
    expect(open(GOALS.map((_, i) => i).slice(1))).toEqual([0]);
  });
  it("get harder: the same thing never asks less later on", () => {
    const most = new Map<string, number>();
    for (const { kind, n } of GOALS) {
      expect(n).toBeGreaterThan(most.get(kind) ?? 0);
      most.set(kind, n);
    }
    expect(new Set(GOALS.map(textOf)).size).toBe(GOALS.length);
  });
  it("only the three open ones count in a drive", () => {
    // Enough for a lot of them, also for the fourth.
    const all = tally({ misses: 9, metres: 900, chain: 5, trucks: 9 });
    expect(doneBy(all, [])).toEqual([0, 1, 2]);
    // The seventh asks for 5 near misses. There are 9, but it is not open yet.
    expect(doneBy(all, [0, 1, 2])).toEqual([3]);
  });
  it("count what really happens on the road", () => {
    const drive = newDrive(4);
    drive.traffic = [];
    drive.next = 1e9;
    const sum = newTally();
    let from = 0;
    for (let k = 0; k < 240; k++) {
      if (k === 60) tap(drive, 1);
      step(drive);
      from = count(sum, drive, drive.told, true, from);
    }
    from = count(sum, drive, [{ what: "scrape", id: 1, side: 1 }], true, from);
    expect(from).toBe(drive.far);
    const near = { what: "near", id: 2, side: 1, grade: 3, chain: 4 } as const;
    count(sum, drive, [near, { what: "free" }], true, from);
    expect(sum).toMatchObject({ misses: 1, hairs: 1, chain: 4, shaken: 1, trucks: 0 });
    expect(sum.metres).toBeGreaterThan(100);
    expect(sum.today).toBe(sum.metres);
    expect(sum.clean).toBe(sum.metres);
    expect(sum.speed).toBeGreaterThan(190);
  });
});

describe("the garage", () => {
  it("has a first car and a first street, and then something new again and again", () => {
    expect(CARS[0]?.at).toBe(0);
    expect(STREETS[0]?.at).toBe(0);
    const at = PRIZES.map((p) => p.it.at).filter((n) => n > 0);
    expect(new Set(at).size).toBe(at.length);
    expect(new Set([...CARS, ...STREETS].map((x) => x.id)).size).toBe(PRIZES.length);
  });
  it("gives everything that you drove past, once", () => {
    expect(between(0, 1499)).toEqual([]);
    expect(between(1000, 4000).map((p) => p.it.id)).toEqual(["taxi", "pickup"]);
    expect(between(4000, 4000)).toEqual([]);
    expect(nextAfter(4000)?.it.id).toBe("night");
    expect(nextAfter(100_000)).toBe(null);
  });
});

describe("after a drive", () => {
  it("your first one is no record, a better one is", () => {
    const game = newGame();
    const first = finish(game, HOME, tally({ points: 800, metres: 700 }), "crash");
    expect([first.record, first.further]).toEqual([false, false]);
    // More points, but not as far.
    const next = finish(game, HOME, tally({ points: 900, metres: 400 }), "caught");
    expect([next.record, next.further]).toEqual([true, false]);
    expect(bestOn(game, HOME)).toEqual({ points: 900, metres: 700 });
    // Another street has a record of its own.
    expect(bestOn(game, { street: "night", day: null })).toBe(null);
    expect(game.drives).toBe(2);
  });
  it("the metres count for the next car, and goals add to them", () => {
    const game = newGame();
    const news = finish(game, HOME, tally({ metres: 600, misses: 1 }), "crash");
    expect(news.goals).toEqual([0, 1]);
    // 600 and twice 500: enough for the taxi.
    expect(game.metres).toBe(1600);
    expect(news.prizes.map((p) => p.it.id)).toEqual(["taxi"]);
    expect(finish(game, HOME, tally({ metres: 600, misses: 1 }), "crash").goals).toEqual([]);
  });
});

describe("the road of today", () => {
  it("is the same all day and another one tomorrow, and comes to every street", () => {
    expect(roadOf("2026-12-30")).toEqual(roadOf("2026-12-30"));
    const days = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"].map(roadOf);
    expect(new Set(days.map((d) => d.seed)).size).toBe(4);
    expect(new Set(days.map((d) => d.street))).toEqual(new Set(STREETS.map((s) => s.id)));
  });
  it("follows the clock on the wall", () => {
    expect(dayOf(new Date(2026, 11, 30, 23, 59))).toBe("2026-12-30");
    expect(dayOf(new Date(2027, 0, 1, 0, 1))).toBe("2027-01-01");
  });
  it("has a best of its own that begins again the next day", () => {
    const game = newGame();
    finish(
      game,
      { street: "night", day: "2026-12-30" },
      tally({ points: 50, metres: 50 }),
      "crash",
    );
    expect(bestOn(game, { street: "night", day: "2026-12-30" })?.points).toBe(50);
    expect(bestOn(game, { street: "night", day: "2026-12-31" })).toBe(null);
    expect(game.best).toEqual({});
  });
});

describe("what is kept", () => {
  it("comes back as it was", () => {
    const game = newGame();
    finish(game, HOME, tally({ metres: 5000, points: 9000, misses: 3 }), "crash");
    game.car = "taxi";
    const place = box();
    writeSave(game, place);
    expect(readSave(place)).toEqual(game);
  });
  it("is a new game when there is nothing or only nonsense", () => {
    for (const text of [undefined, "", "{", "[]", '{"version":99,"game":{}}', '{"version":1}']) {
      expect(readSave(box(text))).toEqual(newGame());
    }
    expect(readSave(null)).toEqual(newGame());
  });
  it("leaves out what is broken and keeps the rest", () => {
    const game = {
      ...{ metres: 5000, done: [0, 0, 999, "x", 3], drives: -1, car: "gold", street: "moon" },
      ...{ best: { dusk: { points: 5, metres: 6 }, night: { points: "a" }, moon: {} }, today: 7 },
    };
    expect(readSave(box(JSON.stringify({ version: 1, game })))).toEqual({
      ...{ metres: 5000, done: [0, 3], drives: 0, car: "wedge", street: "dusk" },
      ...{ best: { dusk: { points: 5, metres: 6 } }, today: null },
    });
  });
  it("never breaks the game when the storage is full", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => writeSave(newGame(), full)).not.toThrow();
  });
});
