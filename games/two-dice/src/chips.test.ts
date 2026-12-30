/** The cloth, the chips on it, and the words: nothing overlaps, jumps, or stays behind, and nothing reads wrong. */
import { createRandom } from "@games/game";
import { createChips } from "@games/tumble/table";
import { describe, expect, it } from "vitest";
import { betChips, onChips } from "./chips";
import {
  BETS,
  type Box,
  betSpot,
  CHIP,
  GONE,
  LADDER,
  LIGHTS,
  ON,
  onSpot,
  puckAt,
  ringAt,
} from "./cloth";
import { CREW, guestBets } from "./crew";
import { DEFAULTS, game, type State, type View } from "./game";
import { COLOURS } from "./look";
import { BOARD_TURNS, BOXES, boxField, FIELDS, FIRST, SEVEN, type Stake } from "./odds";
import { lineOf, shoutOf, toldOf } from "./tells";
import { endName, endText, farText, howItGoes, lettersFor, namesAt, short } from "./words";

/** How far this circle goes over the edge of its box. */
const over = ({ x0, x1, z0, z1 }: Box, { x, z, size }: { x: number; z: number; size: number }) => {
  const r = CHIP.radius * size;
  return Math.max(x0 - (x - r), x + r - x1, z0 - (z - r), z + r - z1);
};
const crowd = (seed: number): Stake[][] => {
  const random = createRandom(seed);
  return CREW.map((guest) => guestBets(guest, { point: 6, much: 100, chip: 10 }, random));
};

describe("the cloth", () => {
  it.each([
    ["number", BETS],
    ["jump", [...LADDER, GONE, ON]],
    ["board", LIGHTS],
  ] as const)("of %s has no two fields over each other", (_, boxes) => {
    for (const [k, a] of boxes.entries()) {
      for (const b of boxes.slice(k + 1)) {
        const wide = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const deep = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
        expect(Math.min(wide, deep)).toBeLessThan(1e-9);
      }
    }
  });

  it("keeps every chip on its own field, and yours free of the others", () => {
    for (let field = 0; field < FIELDS; field++) {
      const box = BETS[field] as Box;
      const own = betSpot(field, true);
      expect(over(box, own), `yours on ${field}`).toBeLessThan(0);
      for (const many of [1, 3, 19]) {
        for (let nth = 0; nth < many; nth++) {
          const spot = betSpot(field, false, nth, many);
          expect(over(box, spot), `${nth} of ${many} on ${field}`).toBeLessThan(0);
          const far = Math.hypot(spot.x - own.x, spot.z - own.z);
          expect(far).toBeGreaterThan(CHIP.radius * (own.size + spot.size));
        }
      }
    }
  });

  it("puts chips that lie over each other a bit higher every time, so they do not flicker", () => {
    const all = Array.from({ length: 12 }, (_, k) => betSpot(boxField(8), false, k, 12));
    for (const [k, spot] of all.entries()) {
      if (k > 0) expect(spot.y).toBeGreaterThan((all[k - 1]?.y ?? 0) + 0.02);
    }
    // With a few of them they lie beside each other, on the cloth.
    expect([0, 1].map((k) => betSpot(boxField(8), false, k, 2).y)).toEqual([0, 0]);
  });

  it("has room for twenty who are still on", () => {
    const others = Array.from({ length: 19 }, (_, k) => onSpot(false, k, 19));
    const all = [onSpot(true, 0, 19), ...others];
    for (const [k, a] of all.entries()) {
      expect(over(ON, a)).toBeLessThan(0);
      for (const b of all.slice(k + 1)) {
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(CHIP.radius * (a.size + b.size));
      }
    }
  });

  it("stands the marker in the box of the number, and the turns beside each other", () => {
    for (const n of BOXES) {
      expect(over(BETS[boxField(n)] as Box, { ...puckAt(n), size: 1.2 })).toBeLessThan(0);
    }
    const rings = Array.from({ length: BOARD_TURNS }, (_, k) => ringAt(k, BOARD_TURNS).x);
    expect(rings.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
    expect((rings[1] ?? 0) - (rings[0] ?? 0)).toBeGreaterThan(2.7);
  });
});

describe("chips", () => {
  it("go where they belong and nothing jumps, whatever happens in between", () => {
    const chips = createChips(0);
    const random = createRandom(4);
    let now = 0;
    let last = new Map<string, { x: number; y: number; z: number }>();
    const run = (seconds: number) => {
      for (const until = now + seconds; now < until; now += 1 / 120) {
        const at = new Map(chips.at(now).map(({ id, pose }) => [id, pose]));
        for (const [id, p] of at) {
          const was = last.get(id);
          const far = was ? Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) : 0;
          expect(far, `${id} at ${now.toFixed(2)}`).toBeLessThan(3);
        }
        last = at;
      }
    };
    const theirs = crowd(5);
    let bets: Stake[][] = [[[FIRST, 10]], ...theirs];
    chips.next(betChips(bets, 0), () => false, now);
    run(0.3);
    for (let k = 0; k < 10; k++) {
      const field = [FIRST, SEVEN, boxField(9)][random.int(3)] as number;
      bets = [random.int(3) ? [[field, 10 + 10 * random.int(4)]] : [], ...theirs];
      chips.next(betChips(bets, 0), () => false, now);
      run(0.05 + random.next() * 0.3);
    }
    run(3);
    const want = betChips(bets, 0);
    const at = new Map(chips.at(now).map(({ id, pose }) => [id, pose]));
    expect([...at.keys()].sort()).toEqual(want.map((c) => c.id).sort());
    for (const { id, spot } of want) {
      expect(at.get(id)?.x).toBeCloseTo(spot.x, 5);
      expect(at.get(id)?.y).toBeCloseTo(spot.y, 5);
      expect(at.get(id)?.z).toBeCloseTo(spot.z, 5);
    }
    // A 7: all of it goes, and nothing stays behind.
    chips.next([], () => true, now);
    run(2);
    expect(chips.at(now)).toEqual([]);
  });

  it("lie there at once for who wants no movement", () => {
    const chips = createChips(0);
    chips.rest(onChips([true, true, false], [120, 120, 0], 0), 5);
    expect(chips.at(5).map((c) => c.seat)).toEqual([0, 1]);
    expect(chips.heard(0, 9)).toEqual([]);
  });

  it("are gone at once when a 7 took what was on them", () => {
    expect(onChips([true, true, false], [0, 0, 0], 0)).toEqual([]);
  });

  it("are not all heard at once when a whole table bets", () => {
    const chips = createChips(0);
    chips.next(betChips([[], ...crowd(6)], 0), () => false, 0);
    const all = chips.heard(-1, 3).length;
    let most = 0;
    for (let t = 0; t < 3; t += 0.1) most = Math.max(most, chips.heard(t, t + 0.1).length);
    expect(all).toBeGreaterThan(40);
    expect(most).toBeLessThan(all / 3);
  });
});

/** A table of three, somewhere in an evening. */
function table(now: Partial<State>, mode: View["config"]["mode"] = "number"): View {
  const config = { ...DEFAULTS, mode, fill: 0 as const };
  const ctx = { now: 0, random: createRandom(2) };
  const state = game.setup({ ...ctx, players: ["a", "b", "c"], config });
  return { ...game.view(Object.assign(state, now), "a"), ...now };
}

describe("words", () => {
  const says = (view: View, sum: number, own = 0) => toldOf(view, sum, own, "Mo").text;

  it("say what a throw did, for you", () => {
    const told = { phase: "told" } as const;
    expect(says(table(told), 8)).toBe("The number is 8");
    expect(says(table(told), 11)).toBe("No box for an 11: once more");
    const point = { ...told, point: 6 };
    expect(says(table({ ...point, gains: [44, 0, 0] }), 6)).toBe("The 6 came first: you win $44");
    expect(says(table({ ...point, losses: [30, 0, 0] }), 7)).toBe("The 7 came first: you lose $30");
    expect(says(table({ ...point, gains: [14, 0, 0] }), 8)).toBe("You win $14");
    expect(says(table(point), 9)).toBe("Still 6 or 7");
    // Who only watches wins nothing.
    expect(says(table({ ...point, gains: [44, 0, 0] }), 6, -1)).toBe("The 6 came first");
  });

  it("say what it did to who is on, and to who was off in time", () => {
    const told = { phase: "told" } as const;
    expect(says(table({ ...told, gains: [20, 0, 0] }, "jump"), 4)).toBe("+20% for who is on");
    expect(says(table({ ...told, losses: [160, 0, 0] }, "jump"), 7)).toBe("Too long: $160 gone");
    expect(says(table({ ...told, losses: [0, 160, 0] }, "jump"), 7)).toBe("You were off in time");
  });

  it("say what is lit, and what goes out", () => {
    const told = { phase: "told" } as const;
    expect(says(table({ ...told, lit: [5], gains: [1, 0, 0] }, "board"), 5)).toBe("The 5 is lit");
    expect(says(table({ ...told, lit: [5] }, "board"), 5)).toBe("The 5 was lit already");
    expect(says(table({ ...told, lit: [5, 6] }, "board"), 7)).toBe("2 boxes go out");
    expect(says(table({ ...told, kept: [5, 6] }, "board"), 7)).toContain("Nothing lost");
    expect(says(table({ ...told, kept: [...BOXES] }, "board"), 10)).toBe("The board is full!");
  });

  it("shout for what somebody has money on", () => {
    const point = { point: 9 };
    expect(shoutOf(table({}), 1)).toBe("Come on!");
    expect(shoutOf(table({ ...point, bets: [[], [[FIRST, 10]], []] }), 1)).toBe("9!");
    expect(shoutOf(table({ ...point, bets: [[], [[SEVEN, 10]], []] }), 1)).toBe("Seven!");
    expect(shoutOf(table({ on: [true, false, true] }, "jump"), 0)).toBe("No seven!");
    expect(shoutOf(table({ on: [true, false, true] }, "jump"), 1)).toBe("Seven!");
    expect(shoutOf(table({ kept: [4, 5, 6, 8, 9] }, "board"), 1)).toBe("10!");
  });

  it("fit on the plate of a small phone", () => {
    const names = ["Ann", "Mo", "Sam"];
    const views = [
      ...[4, 8, 10].map((point) => table({ phase: "bet", point })),
      ...[0, 1].map((thrower) => table({ phase: "throw", thrower })),
      ...[0, 1].map((thrower) => table({ phase: "throw", point: 10, thrower })),
      ...[0, 1].map((thrower) => table({ phase: "choose", thrower }, "board")),
      table({ phase: "choose" }, "jump"),
      table({ phase: "over" }),
    ];
    for (const view of views) expect(lineOf(view, 0, names).length).toBeLessThan(28);
  });

  it("say when the evening is over, and how far it is", () => {
    expect(endName(DEFAULTS)).toBe("After 10 sevens");
    expect(endName({ ...DEFAULTS, mode: "board", boards: 1 })).toBe("After 1 board");
    expect(endName({ ...DEFAULTS, end: "each", times: 1 })).toBe(
      "When everybody had the dice 1 time",
    );
    expect(farText(table({ passed: 3 }))).toBe("3 of 10 sevens");
    expect(farText(table({ passed: 3 }, "jump"))).toBe("Turn 4 of 10");
    expect(farText(table({ boards: 3 }, "board"))).toBe("Board 3 of 3");
    for (const mode of ["number", "jump", "board"] as const) {
      expect(howItGoes({ ...DEFAULTS, mode }).at(-1)).toMatch(/^The evening is over: after/);
    }
  });

  it("say who has won", () => {
    const names = ["a", "b", "c"];
    const end = (money: number[], own: number, now: Partial<State> = {}, mode?: "board") =>
      endText(table({ money, ...now }, mode), own, names);
    expect(end([10, 40, 20], 1)).toBe("You have the most");
    expect(end([10, 40, 20], 0)).toBe("b has the most");
    expect(end([40, 40, 20], 0)).toBe("You share the first place");
    expect(end([1240], 0)).toBe("You have $1,240");
    expect(end([6, 6, 6], 0, { full: 1, boards: 3 }, "board")).toBe("1 of 3 boards full");
    expect(end([6, 6, 6], 0, { full: 0, boards: 3 }, "board")).toBe("The 7 won every board");
  });

  it("have a colour and letters for everybody", () => {
    expect(new Set(COLOURS).size).toBeGreaterThanOrEqual(20);
    const chairs = CREW.map((_, guest) => ({ player: null, guest }));
    const names = namesAt({ chairs }, () => undefined);
    expect(new Set(lettersFor(names)).size).toBe(names.length);
    expect(lettersFor([""])).toEqual(["?"]);
  });

  it("have short amounts, never more than there is", () => {
    const all = [5, 250, 999, 1000, 2590, 99_990, 100_000, 1_234_567].map(short);
    expect(all).toEqual(["5", "250", "999", "1k", "2.5k", "99.9k", "100k", "1234k"]);
  });
});
