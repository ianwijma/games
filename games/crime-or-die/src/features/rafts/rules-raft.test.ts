/**
 * How a part of a pier floats, on paper: where it is, what it weighs, how the wind and the shore move it, how a boat pushes it, and how it
 * falls apart. Every number stands where it just counts. What a town does with them is in `town/piers.test.ts`, and a pier of a real city in
 * `rafts.test.ts`. `floating.json` has where one is after a while.
 */
import { describe, expect, test, vi } from "vitest";
import { type Box, STEP } from "../../drive/car";
import { pinsIn } from "../../map/testpins";
import type { Rider } from "../../play/vessel";
import { RIM } from "../../traffic/planks";
import { MOST_RAFTS } from "./rules";
import { hangsOn, leansOn, type Raft } from "./rules-raft";
import { along, CORNER, deck, paperPier, SLANT, tidy } from "./testrafts";

const pinned = pinsIn(new URL("./rules-raft.json", import.meta.url));
const close = (n: number) => expect.closeTo(n, 8);
const poseOf = ({ x, y, dir, vx, vy, spin }: Raft) => tidy({ x, y, dir, vx, vy, spin });
const still = { vx: 0, vy: 0, spin: 0 };

/** The pier with a corner, and all of it floats. `name`: of its first deck, and so of the dice of the raft. */
function whole(name = "2:5") {
  const decks = CORNER.map(([own, poly], k) => [k === 0 ? name : own, poly] as const);
  const pier = paperPier(decks);
  return { ...pier, raft: pier.rafts.launch(pier.all) };
}
/** A row of pieces along the map, from zero on. */
function row(long = 12, wide = 3) {
  const pier = paperPier([["1:1", deck(0, 0, long, wide, true)]]);
  return { ...pier, raft: pier.rafts.launch(pier.all) };
}

describe("one raft", () => {
  test("has its middle between its pieces, and weighs 160 kilos a square metre", () => {
    const { raft, all } = whole();
    expect(all).toHaveLength(6);
    const [x, y] = along((1.5 + 4.5 + 7.5 + 10.5 * 3) / 6, (1.5 * 4 + 4.5 + 7.5) / 6);
    expect([raft.x, raft.y, raft.dir, raft.way]).toEqual([close(x), close(y), 0, 0]);
    expect(raft.mass).toBeCloseTo(160 * 54, 6);
    // To its furthest corner: the end where it began.
    expect(raft.far).toBeCloseTo(Math.hypot(7.5, 3), 8);
    expect([...raft.planks.keys()]).toEqual(all.map((p) => p.key));
    // The smallest one is never lighter than this.
    expect(row(3, 1).raft.mass).toBe(500);
    expect(row(3, 1.2).raft.mass).toBeCloseTo(576, 8);
  });

  test("knows where each spot of its pier is now, and back", () => {
    const { raft } = whole();
    const [px, py] = along(1, 2);
    const [ex, ey] = [px - raft.x, py - raft.y];
    expect(raft.place({ x: 20, y: -30, dir: 1.1 })).toBe(raft);
    expect([raft.x, raft.y, raft.way]).toEqual([20, -30, 1.1]);
    const [c, s] = [Math.cos(1.1), Math.sin(1.1)];
    const [x, y] = raft.toMap(px, py);
    expect([x, y]).toEqual([close(20 + c * ex - s * ey), close(-30 + s * ex + c * ey)]);
    expect(raft.toOwn(x, y)).toEqual([close(px), close(py)]);
  });

  test("has a piece below a spot, or so many metres beside it", () => {
    const { raft, all } = whole();
    raft.place({ x: 20, y: -30, dir: 1.1 });
    const at = (a: number, b: number, more?: number) =>
      all.indexOf(raft.at(...raft.toMap(...along(a, b)), more) as never);
    expect([at(0.01, 1), at(2.99, 1), at(3.01, 1), at(11, 8.99)]).toEqual([0, 0, 1, 5]);
    expect([at(-0.01, 1), at(5, 3.01), at(11, 9.01), at(12.01, 1)]).toEqual([-1, -1, -1, -1]);
    expect([at(-0.9, 1, 1), at(-1.1, 1, 1), at(5, 3.9, 1), at(5, 4.1, 1)]).toEqual([0, -1, 1, -1]);
    // Straight on from its furthest corner, where the round that holds all of it just ends.
    const far = (more: number) => {
      const k = 1 + more / raft.far;
      return at(7.5 - 7.5 * k, 3 - 3 * k, 1);
    };
    expect([far(0.9), far(1.1)]).toEqual([0, -1]);
  });

  test("moves and turns with each of its pieces", () => {
    const { raft, all } = whole();
    raft.place({ x: 20, y: -30, dir: 1.1 });
    Object.assign(raft, { vx: 2, vy: -1, spin: 0.3 });
    const p = all[5];
    if (!p) throw new Error("no piece");
    const [x, y] = raft.toMap(p.x, p.y);
    expect(raft.boxOf(p)).toEqual({
      ...{ x, y, dir: close(SLANT + 1.1 + Math.PI / 2), long: close(3), wide: close(3) },
      ...{ vx: close(2 - 0.3 * (y + 30)), vy: close(-1 + 0.3 * (x - 20)), spin: 0.3 },
      mass: raft.mass,
    });
  });

  test("takes along who stands on it: where they are, where they were, and which way they look", () => {
    const { raft } = whole();
    const was = { x: 10, y: 20, dir: 0.2 };
    raft.place({ x: 13, y: 24, dir: 0.5 });
    const all: Rider[] = [
      { x: 12, y: 21 },
      { x: 12, y: 21, px: 11.9, py: 21.2, dx: 1, dy: 0, dir: 2 },
      // Of somebody who only has half of it, that half stays as it is.
      { x: 12, y: 21, px: 5 },
      { x: 12, y: 21, py: 6 },
      { x: 12, y: 21, dx: 1 },
      { x: 12, y: 21, dy: 1 },
    ];
    raft.carry(was, new Set(all));
    const [c, s] = [Math.cos(0.3), Math.sin(0.3)];
    const now = { x: close(13 + 2 * c - s), y: close(24 + 2 * s + c) };
    const [mx, my] = [1 + 2 * c - s, 3 + 2 * s + c];
    expect(all).toEqual([
      now,
      {
        ...now,
        ...{ px: close(11.9 + mx), py: close(21.2 + my), dx: close(c), dy: close(s) },
        dir: close(2.3),
      },
      ...[{ px: 5 }, { py: 6 }, { dx: 1 }, { dy: 1 }].map((own) => ({ ...now, ...own })),
    ]);
    const turned: Rider = { x: 0, y: 0, dx: 0, dy: 1 };
    raft.carry(was, [turned]);
    expect([turned.dx, turned.dy]).toEqual([close(-s), close(c)]);
  });
});

describe("the wind", () => {
  /** After one step, and after ten seconds. */
  const goes = (name: string, wind: [number, number], more: Partial<Raft> = {}) => {
    const { raft } = whole(name);
    raft.place({ x: 0, y: 0, dir: 0 });
    Object.assign(raft, more);
    raft.drifts(wind, STEP);
    const first = poseOf(raft);
    for (let t = 0; t < 600; t++) raft.drifts(wind, STEP);
    return [first, poseOf(raft)];
  };

  test("takes it along, one a bit to the left and another one to the right", () => {
    pinned("to one side", goes("2:5", [4, 3]));
    pinned("to the other side", goes("2:7", [4, 3]));
  });
  test("turns each the other way than it takes it aside, half of them to the left", () => {
    const all = Array.from({ length: 40 }, (_, k) => goes(`3:${k}`, [4, 0])[1] as Raft);
    for (const { y, dir } of all) expect(Math.sign(dir)).toBe(-Math.sign(y));
    const left = all.filter((r) => r.y > 0).length;
    expect([left > 10, left < 30]).toEqual([true, true]);
  });
  test("turns it less when it hardly blows", () => pinned("a breeze", goes("2:5", [1, -1])));
  test("has to stop it first when it was going somewhere", () => {
    pinned("it was going", goes("2:5", [-6, 2], { vx: 2, vy: 1, spin: 0.3 }));
    pinned("it turned back", goes("2:5", [-6, 2], { vx: 0.2, vy: -1, spin: -0.3 }));
  });
});

describe("the shore", () => {
  /** What one look at the shore does to it. It lies from zero to twelve metres along the map, and three wide. */
  const meets = (
    wet: (x: number, y: number) => boolean,
    more: Partial<Raft> = {},
    times = 1,
  ): unknown => {
    const { raft } = row();
    Object.assign(raft, more);
    for (let k = 0; k < times; k++) raft.bank(wet);
    return poseOf(raft);
  };
  const MOVES = { vx: 0.4, vy: 0.3, spin: 0.05 };

  test("is nothing to it as long as all of its corners are in the water", () => {
    expect(meets((x) => x < 12.001, MOVES)).toEqual({ x: 6, y: 1.5, dir: 0, ...MOVES });
  });
  test("pushes it back no further than it has to, and throws it back a bit", () => {
    pinned(
      "head on",
      meets((x) => x < 11.9, { vx: 0.5 }),
    );
    pinned(
      "at a slant",
      meets((x, y) => x + y * 0.5 < 12.9, MOVES),
    );
    pinned(
      "from the other side",
      meets((_x, y) => y > 0.12, { vx: 0.1, vy: -0.4, spin: -0.1 }),
    );
  });
  test("pushes at most 30 centimetres at a time for each corner", () => {
    pinned(
      "far on land",
      meets((x) => x < 10, { vx: 0.5 }),
    );
    pinned(
      "far on land, twice",
      meets((x) => x < 10, { vx: 0.5 }, 2),
    );
  });
  test("does not hold one that goes away from it", () => {
    expect(meets((x) => x < 11.9, { vx: -0.5 })).toMatchObject({ vx: -0.5, vy: 0, spin: 0 });
  });
  test("without water close to a corner it goes to its own middle", () => {
    pinned(
      "dry all round",
      meets(() => false, MOVES),
    );
  });
  test("never makes it turn faster than this", () => {
    const fast = (vy: number) => meets((x, y) => x < 11 || y < 2.9, { vy }) as Raft;
    expect(Math.abs(fast(40).spin)).toBe(0.4);
    expect(Math.abs(fast(0.1).spin)).toBeLessThan(0.1);
    const other = (vy: number) => meets((x, y) => x > 1 || y < 2.9, { vy }) as Raft;
    expect(other(40).spin).toBe(-fast(40).spin);
  });
  test("only the corners at its edge count, and those that two pieces share count once", () => {
    const asked = (raft: Raft) => {
      const all: string[] = [];
      raft.bank((x, y) => all.push(`${x.toFixed(2)},${y.toFixed(2)}`) > 0);
      return all;
    };
    expect(asked(row(12, 3).raft)).toHaveLength(10);
    // Three pieces wide and five long. Pieces that only touch with a corner hang together too, so here only those at its own four corners have
    // less than four others round them. That is how the game is: halfway a side it looks at nothing.
    const wide = asked(row(15, 9).raft);
    expect([wide.length, new Set(wide).size]).toEqual([16, 16]);
    expect([wide.includes("0.00,0.00"), wide.includes("6.00,0.00")]).toEqual([true, false]);
    // What broke out of its middle has an edge too.
    const { all, rafts } = paperPier([["1:1", deck(0, 0, 9, 9, true)]]);
    expect(asked(rafts.launch(all))).toHaveLength(16);
    expect(asked(rafts.launch(all.filter((_, k) => k !== 4)))).toHaveLength(16);
  });
});

describe("a boat", () => {
  const boat = (more: Partial<Box> = {}): Box => ({
    ...{ x: 6, y: -1.8, dir: Math.PI / 2, long: 4, wide: 2, mass: 3000, ...still, vy: 3 },
    ...more,
  });
  const hits = (b: Box, more: Partial<Raft> = {}) => {
    const { raft } = row();
    Object.assign(raft, more);
    const hard = raft.meets(b);
    return { hard, raft: poseOf(raft), boat: tidy(b) };
  };

  test("pushes it aside, and both give way", () => {
    pinned("in the middle", tidy(hits(boat())));
    pinned("at its end", tidy(hits(boat({ x: 11, vx: -1, mass: 12_000 }))));
    pinned("while it moves itself", tidy(hits(boat({ x: 2 }), { vx: 0.3, vy: -0.5, spin: 0.1 })));
  });
  test("says how hard, and of more pieces the hardest", () => {
    expect(hits(boat()).hard).toBeCloseTo(3, 1);
    // It lies over two of them, and after the first one it goes slower.
    const { hard } = hits(boat({ x: 3, long: 4.4 }));
    expect(hard).toBeCloseTo(3, 1);
  });
  test("that only lies against it still moves it, and is not a hit", () => {
    const { hard, raft } = hits(boat({ vy: 0 }));
    expect(hard).toBe(0);
    expect((raft as Raft).y).toBeGreaterThan(1.5);
  });
  test("against its end pushes it along, also when it lies still", () => {
    const end = (vx: number) => hits(boat({ x: -1.9, y: 1.5, dir: 0, vy: 0, vx }));
    const [sails, lies] = [end(3), end(0)];
    expect(sails.hard).toBeCloseTo(3, 8);
    expect([(sails.raft as Raft).vx > 0.5, (sails.raft as Raft).vy]).toEqual([true, 0]);
    // They lay ten centimetres in each other, and share that by their weight.
    const x = 6 + (0.1 * 3000) / (3000 + 160 * 36);
    expect([lies.hard, lies.raft]).toEqual([0, { x: close(x), y: 1.5, dir: 0, ...still }]);
    expect(sails.raft).toMatchObject({ x: close(x), y: 1.5 });
  });
  test("does the same to it anywhere on the map", () => {
    const at = (x: number, y: number) => {
      const { raft } = row();
      raft.place({ x: 6 + x, y: 1.5 + y, dir: 0 });
      const b = boat({ x: 6 + x, y: y - 1.8 });
      // Asked first: after the blow they do not touch any more.
      expect(leansOn(b, raft)).toBe(true);
      const hard = raft.meets(b);
      const { vx, vy, spin } = raft;
      const all = [hard, raft.x - x, raft.y - y, vx, vy, spin, b.y - y];
      return all.map((v) => Math.round(v * 1e6) / 1e6 + 0);
    };
    const here = at(0, 0);
    for (const [x, y] of [
      [3000, 2000],
      [-900, 4000],
    ] as const) {
      expect(at(x, y)).toEqual(here);
    }
  });
  test("beside it, or far away, does nothing at all", () => {
    const own = { x: 6, y: 1.5, dir: 0, ...still };
    for (const b of [boat({ y: -2.001 }), boat({ x: 30 }), boat({ y: -40 }), boat({ x: 14 })]) {
      const was = { ...b };
      expect(hits(b)).toEqual({ hard: 0, raft: own, boat: tidy(was) });
      expect(b).toEqual(was);
    }
  });
  test("is tied to one that lies up to 1.6 metres beside it, when nothing else holds it", () => {
    const { all } = row();
    const nothing = () => false;
    const tied = (y: number, holds: (x: number, y: number) => boolean = nothing, x = 6) =>
      hangsOn(boat({ x, y, dir: 0, long: 5 }), all, holds);
    // Its side, the metres beside that, and the rim of the pier.
    expect([tied(-2.59 - RIM), tied(-2.61 - RIM)]).toEqual([true, false]);
    expect([tied(5.59 + RIM), tied(5.61 + RIM)]).toEqual([true, false]);
    expect([tied(1.5, nothing, 12 + 4.09 + RIM), tied(1.5, nothing, 12 + 4.11 + RIM)]).toEqual([
      ...[true, false],
    ]);
    expect([tied(1.5, nothing, -4.09 - RIM), tied(1.5, nothing, -4.11 - RIM)]).toEqual([
      ...[true, false],
    ]);
    // Something on its other side, and one that only would be there below the pier itself.
    expect(tied(-2, (_x, y) => y < -4)).toBe(false);
    expect(tied(-2, (_x, y) => y > 0)).toBe(true);
  });
  test("is looked at all round: its ends, its corners, and three spots along each side", () => {
    const asked: [number, number][] = [];
    const b = boat({ x: 100, y: 200, dir: 0.7, long: 10, wide: 4 });
    hangsOn(b, [], (x, y) => asked.push([x - 100, y - 200]) === 0);
    const [c, s] = [Math.cos(0.7), Math.sin(0.7)];
    const own = asked.map(([x, y]) => [x * c + y * s, y * c - x * s]);
    const spots = [
      ...[-1, 1].flatMap((i) => [-1, 0, 1].map((j) => [i * 6.6, j * 3.6])),
      ...[-2.9, 0, 2.9].flatMap((i) => [-1, 1].map((j) => [i, j * 3.6])),
    ];
    expect(own).toEqual(spots.map(([a = 0, d = 0]) => [close(a), close(d)]));
  });
  test("has one against it when it touches its hull", () => {
    const { raft } = row();
    const leans = (x: number, y: number) => leansOn(boat({ x, y, dir: 0, long: 5, wide: 2 }), raft);
    expect([leans(6, -0.99), leans(6, -1.01), leans(6, 3.99), leans(6, 4.01)]).toEqual([
      ...[true, false, true, false],
    ]);
    expect([leans(14.49, 1.5), leans(14.51, 1.5), leans(-2.49, 1.5), leans(-2.51, 1.5)]).toEqual([
      ...[true, false, true, false],
    ]);
  });
});

describe("all of them", () => {
  // What happens with one more: `town/piers.test.ts`.
  test("are 24 at most", () => expect(MOST_RAFTS).toBe(24));

  test("get a number and a stamp of their own, and both begin again after the last one", () => {
    const { rafts, all } = paperPier();
    const [a, b] = [rafts.launch(all.slice(0, 2)), rafts.launch(all.slice(3))];
    expect([a, b].map(({ id, stamp }) => [id, stamp])).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(rafts.stamps).toBe(2);
    Object.assign(rafts, { made: 65534, stamps: 65534 });
    const next = [1, 2].map(() => rafts.launch(all.slice(2, 3)));
    // The first two are still there, so those numbers are not free.
    expect(next.map(({ id, stamp }) => [id, stamp])).toEqual([
      [65535, 65535],
      [3, 1],
    ]);
  });

  test("lie where the pier was, or where the save says", () => {
    const { rafts, all } = paperPier();
    const first = rafts.launch(all.slice(0, 1));
    expect([first.x, first.y, first.dir]).toEqual([...along(1.5, 1.5).map(close), 0]);
    const other = rafts.launch(all.slice(1, 2), { x: 7, y: 8, dir: 2 });
    expect([other.x, other.y, other.dir]).toEqual([7, 8, 2]);
    expect(rafts.all).toEqual([first, other]);
    expect([...rafts.floated]).toEqual(all.slice(0, 2).map((p) => p.key));
  });

  test("on a page one comes with its number, and takes the place of the old one", () => {
    const { rafts, all } = paperPier();
    const [a, b] = [[0, 1], [3]].map((own) => own.map((k) => all[k] as (typeof all)[0]));
    const at = { x: 7, y: 8, dir: 2 };
    const old = rafts.comes(9, 4, a ?? [], at);
    expect([old.id, old.stamp, old.x, old.y, old.dir]).toEqual([9, 4, 7, 8, 2]);
    const other = rafts.comes(3, 4, [], at);
    const fresh = rafts.comes(9, 5, b ?? [], { ...at, x: 1 });
    expect(rafts.all).toEqual([other, fresh]);
    expect([fresh.stamp, fresh.x, [...fresh.planks.values()]]).toEqual([5, 1, b]);
    expect([...rafts.floated]).toEqual([0, 1, 3].map((k) => all[k]?.key));
  });

  test("are found by a piece, and by what somebody stands on", () => {
    const { rafts, all } = paperPier();
    const [a, b] = [rafts.launch(all.slice(0, 2)), rafts.launch(all.slice(3))];
    const key = (k: number) => all[k]?.key ?? "";
    expect([0, 1, 2, 3, 5].map((k) => rafts.of(key(k)))).toEqual([a, a, null, b, b]);
    const [x, y] = along(10, 8);
    expect([rafts.under(x, y), rafts.under(...along(1, 1)), rafts.under(...along(7, 1))]).toEqual([
      ...[b, a, null],
    ]);
    // As high as a pier, or a bit below that.
    expect([0.6, 0.61, -2, -2.01].map((h) => rafts.under(x, y, h))).toEqual([b, null, b, null]);
    expect(rafts.plankAt(x, y)).toEqual({ raft: b, plank: all[5] });
    expect(rafts.plankAt(...along(7, 1))).toBeNull();
    expect(paperPier().rafts.under(x, y)).toBeNull();
  });

  test("are close to a spot when their edge is", () => {
    const { rafts, raft } = row();
    const far = Math.hypot(6, 1.5);
    expect(raft.far).toBeCloseTo(far, 10);
    const near = (x: number, y: number) => rafts.near(x, y, 5);
    expect([near(6 + far + 4.99, 1.5), near(6 + far + 5.01, 1.5)]).toEqual([true, false]);
    expect([near(6, 1.5 - far - 4.99), near(6, 1.5 - far - 5.01)]).toEqual([true, false]);
    rafts.launch([]).place({ x: 900, y: 900, dir: 0 });
    expect(near(6, 1.5)).toBe(true);
    expect(paperPier().rafts.near(0, 0, 1e6)).toBe(false);
  });

  test("one that loses a piece falls apart, and every part goes on as it went", () => {
    const { rafts, raft, all } = whole();
    const other = rafts.launch([]);
    raft.place({ x: 20, y: -30, dir: 1.1 });
    Object.assign(raft, { vx: 2, vy: -1, spin: 0.3 });
    const before = all.map((p) => raft.toMap(p.x, p.y));
    const speed = all.map((p) => raft.boxOf(p));
    // The second one: then one is left on one side, and four on the other.
    const parts = rafts.loses(all[1]?.key ?? "");
    expect(parts.map((r) => [...r.planks.values()])).toEqual([all.slice(2), all.slice(0, 1)]);
    expect(rafts.all).toEqual([other, ...parts]);
    expect(parts.map(({ id, stamp, dir, spin }) => [id, stamp, dir, spin])).toEqual([
      [raft.id, 3, 1.1, 0.3],
      [4, 4, 1.1, 0.3],
    ]);
    all.forEach((p, k) => {
      if (k === 1) return;
      const own = rafts.of(p.key);
      const [x = 0, y = 0] = before[k] ?? [];
      expect(own?.toMap(p.x, p.y)).toEqual([close(x), close(y)]);
      const { vx = 0, vy = 0 } = speed[k] ?? {};
      expect(own?.boxOf(p)).toMatchObject({ vx: close(vx), vy: close(vy) });
    });
    expect(rafts.of(all[1]?.key ?? "")).toBeNull();
    // It still floated away once: there only the posts stand.
    expect(rafts.floated.has(all[1]?.key ?? "")).toBe(true);
  });

  test("a last piece leaves nothing, and a piece that does not float changes nothing", () => {
    const { rafts, all } = paperPier();
    const raft = rafts.launch(all.slice(0, 1));
    expect([rafts.loses(all[3]?.key ?? ""), rafts.all]).toEqual([[], [raft]]);
    expect([rafts.loses(all[0]?.key ?? ""), rafts.all]).toEqual([[], []]);
    expect(rafts.stamps).toBe(1);
  });

  test("a pier that is whole again has no raft any more, and who is gone already stays gone", () => {
    const { rafts, all } = paperPier();
    const [a, b] = [rafts.launch(all.slice(0, 2)), rafts.launch(all.slice(3))];
    rafts.back(all[1]?.key ?? "");
    expect(rafts.all).toEqual([b]);
    expect([...rafts.floated]).toEqual([0, 3, 4, 5].map((k) => all[k]?.key));
    rafts.back(all[0]?.key ?? "");
    rafts.drop(a);
    expect([rafts.all, rafts.floated.size]).toEqual([[b], 3]);
  });
});

describe("one step", () => {
  /** Three in a row, each of them so far from the next one. */
  const three = (apart: number) => {
    const { rafts, all } = paperPier([["1:1", deck(0, 0, 9, 3, true)]]);
    const own = all.map((p, k) =>
      rafts.launch([p], { x: k * apart + (k === 2 ? 500 : 0), y: 0, dir: 0 }),
    );
    return { rafts, own };
  };

  test("each has the wind of its own spot, and meets every boat before that one moves", () => {
    const { rafts, own } = three(50);
    const boats = [1, 2].map((x) => ({ x, y: 0, dir: 0, long: 4, wide: 2, ...still, mass: 9 }));
    const asked: unknown[] = [];
    const seen = own.map((raft) => [
      vi.spyOn(raft, "drifts"),
      vi.spyOn(raft, "meets").mockImplementation((b) => {
        // The boat itself never gives way here.
        b.x += 100;
        return 0;
      }),
    ]);
    rafts.drift(
      () => true,
      (x, y) => {
        asked.push([x, y]);
        return [x, 7];
      },
      boats,
    );
    expect(asked).toEqual([0, 50, 600].map((x) => [x, 0]));
    seen.forEach(([drifts, meets], k) => {
      expect(drifts?.mock.calls).toEqual([[[[0, 50, 600][k], 7], STEP]]);
      expect(meets?.mock.calls).toHaveLength(2);
    });
    expect(boats.map((b) => b.x)).toEqual([1, 2]);
  });

  test("they look at the shore in every sixth step, and never two in the same one", () => {
    const { rafts, own } = three(50);
    const banks = own.map((raft) => vi.spyOn(raft, "bank").mockReturnValue());
    const when: number[][] = own.map(() => []);
    for (let n = 1; n <= 13; n++) {
      rafts.drift(
        () => true,
        () => [0, 0],
        [],
      );
      banks.forEach((bank, k) => {
        if (bank.mock.calls.length > (when[k]?.length ?? 0)) when[k]?.push(n);
      });
    }
    expect(when).toEqual([
      [6, 12],
      [5, 11],
      [4, 10],
    ]);
  });

  test("another one far down the map, or right below it, is a shore only when it is close", () => {
    const shores = (down: number, y: number) => {
      const { rafts, own } = three(0);
      own.forEach((raft, k) => {
        raft.place({ x: 700, y: y + k * down, dir: 0 });
      });
      const bank = vi.spyOn(own[0] as Raft, "bank").mockReturnValue();
      const wet = () => true;
      for (let n = 0; n < 6; n++) rafts.drift(wet, () => [0, 0], []);
      return bank.mock.calls[0]?.[0] !== wet;
    };
    expect([shores(6.2, 800), shores(6.3, 800), shores(6.3, -3.1)]).toEqual([true, false, false]);
  });

  test("another one is a shore too, but not for itself", () => {
    const wet = (x: number) => x < 1000;
    const shore = (apart: number) => {
      const { rafts, own } = three(apart);
      const [first] = own;
      const bank = vi.spyOn(first as Raft, "bank").mockReturnValue();
      for (let n = 0; n < 6; n++) rafts.drift(wet, () => [0, 0], []);
      const asks = bank.mock.calls[0]?.[0];
      if (!asks) throw new Error("it did not look");
      return { asks, isSame: asks === wet };
    };
    const { asks, isSame } = shore(4);
    expect(isSame).toBe(false);
    // Itself, between the two, the other one, and land.
    expect([asks(0, 0), asks(2, 0), asks(4, 0), asks(1000, 0)]).toEqual([true, true, false, false]);
    // Each reaches 2.12 metres from its middle, and there are two metres of water on top of that.
    expect([shore(6.2).isSame, shore(6.3).isSame]).toEqual([false, true]);
  });
});
