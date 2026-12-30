import { dayOf, doneGoals, nextAfter, wonBetween } from "@games/react/solo";
import { newDrive, step, tap } from "@games/road";
import { describe, expect, it } from "vitest";
import { bestOn, finish, newGame, roadOf, type Trip } from "./game";
import { count, GOALS, newTally, textOf } from "./goals";
import { CARS, PRIZES, STREETS } from "./prizes";
import { keptIn, readSave, writeSave } from "./store";

const HOME: Trip = { street: "dusk", day: null };
const tally = (more: Partial<ReturnType<typeof newTally>>) => ({ ...newTally(), ...more });
/** Never another name than this: everybody would start over. */
const SAVE_KEY = "games:no-brakes";
function box(text?: string) {
  const all = new Map<string, string>(text === undefined ? [] : [[SAVE_KEY, text]]);
  const area = {
    getItem: (key: string) => all.get(key) ?? null,
    setItem: (key: string, value: string) => void all.set(key, value),
  };
  return { kept: keptIn(() => area), text: () => all.get(SAVE_KEY) };
}

describe("goals", () => {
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
    expect(doneGoals(GOALS, all, [])).toEqual([0, 1, 2]);
    // The seventh asks for 5 near misses. There are 9, but it is not open yet.
    expect(doneGoals(GOALS, all, [0, 1, 2])).toEqual([3]);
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
    const at = PRIZES.map((p) => p.at).filter((n) => n > 0);
    expect(new Set(at).size).toBe(at.length);
    expect(new Set([...CARS, ...STREETS].map((x) => x.id)).size).toBe(PRIZES.length);
  });
  it("gives everything that you drove past, once", () => {
    const won = (from: number, to: number) => wonBetween(PRIZES, from, to).map((p) => p.id);
    expect(won(0, 749)).toEqual([]);
    expect(won(1000, 4000)).toEqual(["taxi", "pizza", "pickup"]);
    expect(won(4000, 4000)).toEqual([]);
    expect(nextAfter(PRIZES, 5500)).toMatchObject({ what: "street", id: "night" });
    expect(nextAfter(PRIZES, 100_000)).toBe(null);
  });
  it("never lets you wait longer than a few good drives", () => {
    const at = PRIZES.map((p) => p.at).filter((n) => n > 0);
    const waits = at.map((n, k) => n - (at[k - 1] ?? 0));
    expect(Math.max(...waits)).toBeLessThanOrEqual(8000);
    // And a car that nobody can tell from another one is no prize.
    expect(new Set(CARS.map((x) => x.name)).size).toBe(CARS.length);
  });
  it("takes nothing away from those who drove before there was so much", () => {
    const had = { taxi: 1500, pickup: 4000, night: 8000, oldtimer: 13_000, buggy: 20_000 };
    const later = { day: 30_000, racer: 42_000, toy: 56_000, table: 75_000, gold: 100_000 };
    for (const [id, at] of Object.entries({ ...had, ...later })) {
      expect([id, PRIZES.find((p) => p.id === id)?.at]).toEqual([id, at]);
    }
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
    expect(news.prizes.map((p) => p.id)).toEqual(["bubble", "taxi"]);
    expect(finish(game, HOME, tally({ metres: 600, misses: 1 }), "crash").goals).toEqual([]);
  });
});

describe("the road of today", () => {
  it("is the same all day and another one tomorrow, and comes to every street", () => {
    expect(roadOf("2026-12-30")).toEqual(roadOf("2026-12-30"));
    const days = STREETS.map((_, k) => roadOf(dayOf(new Date(2026, 11, 28 + k))));
    expect(new Set(days.map((d) => d.seed)).size).toBe(STREETS.length);
    expect(new Set(days.map((d) => d.street))).toEqual(new Set(STREETS.map((s) => s.id)));
  });
  it("never changes for a day that somebody drove already", () => {
    // Another road here, and everybody has another road of today and a best on it that means nothing.
    expect(roadOf("2026-12-30")).toEqual({ seed: 1375108060, street: "day" });
    expect(roadOf("2026-12-31")).toEqual({ seed: 1391885679, street: "snow" });
    expect(roadOf("2027-02-14")).toEqual({ seed: 2353503062, street: "night" });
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
    const { kept } = box();
    writeSave(game, kept);
    expect(readSave(false, kept)).toEqual(game);
  });
  it("still reads what the first version wrote", () => {
    // Word for word as release 0.6.0 kept it.
    const was =
      '{"version":1,"game":{"metres":23000,"done":[0,1,2],"best":{"dusk":{"points":3400,"metres":620}},"today":{"day":"2026-12-30","best":{"points":50,"metres":60}},"car":"borrowed","street":"desert","drives":9}}';
    const { kept, text } = box(was);
    const game = readSave(false, kept);
    expect(game).toMatchObject({ metres: 23_000, car: "borrowed", street: "desert", drives: 9 });
    writeSave(newGame(), kept);
    expect(text()).not.toBe(was);
    writeSave(game, kept);
    expect(text()).toBe(was);
  });
  it("has only what is yours, unless everything is", () => {
    const { kept } = box();
    writeSave({ ...newGame(), metres: 2000, car: "rocket", street: "snow" }, kept);
    expect(readSave(false, kept)).toMatchObject({ metres: 2000, car: "wedge", street: "dusk" });
    expect(readSave(true, kept)).toMatchObject({ metres: 2000, car: "rocket", street: "snow" });
  });
  it("is a new game when there is nothing or only nonsense", () => {
    for (const text of [undefined, "", "{", "[]", '{"version":99,"game":{}}', '{"version":1}']) {
      expect(readSave(false, box(text).kept)).toEqual(newGame());
    }
    const odd = { metres: "9", done: 3, best: null, today: { day: 5 }, car: {}, street: [] };
    const text = JSON.stringify({ version: 1, game: odd });
    expect(readSave(false, box(text).kept)).toEqual(newGame());
  });
  it("leaves out what is broken and keeps the rest", () => {
    const game = {
      ...{ metres: 5000, done: [0, 0, 999, "x", 3], drives: -1, car: "gold", street: "moon" },
      ...{ best: { dusk: { points: 5, metres: 6 }, night: { points: "a" }, moon: {} }, today: 7 },
    };
    expect(readSave(false, box(JSON.stringify({ version: 1, game })).kept)).toEqual({
      ...{ metres: 5000, done: [0, 3], drives: 0, car: "wedge", street: "dusk" },
      ...{ best: { dusk: { points: 5, metres: 6 } }, today: null },
    });
  });
});
