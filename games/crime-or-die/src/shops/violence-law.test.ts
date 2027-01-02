/** What officers in a station and the guards of a hospital do about violence. See `violence.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import type { Inside } from "./inside";
import { GUN } from "./lawconsts";
import type { Person } from "./person";
import type { Point } from "./spots";
import {
  across,
  HOUR,
  nowIn,
  type Plan,
  paperShop,
  put,
  run,
  STEP,
  type Worker,
  who,
  works,
} from "./testinside";

const [A, B] = [50, 6.3];
const left = (metres: number): Point => ({ a: A - metres, b: B });
/** People with work to do, in a hall. */
function hall(crew: Parameters<typeof works>[], plan: Plan = {}): [Inside, ...Worker[]] {
  const s = paperShop({ hall: { crew: crew.map((c) => works(...c)), ...plan.hall }, ...plan });
  return [s, ...who.crew(s)];
}
/** A step in which no time goes by: nobody walks, and only who stands in somebody else makes room. */
const noTime = (s: Inside) => s.step(0, null, nowIn(s), HOUR);

describe("officers in a station", () => {
  const officer = (a: number, b = B, more: object = {}): Parameters<typeof works> => {
    return ["officer", a, b, more];
  };
  test("go after who they see within 14 metres, and a shot they see within 36 and hear within 16 (feedback 365)", () => {
    for (const [metres, loud, sees] of [
      [13.98, false, 1],
      [14.02, false, 0],
      [35.98, true, 1],
      [36.02, true, 0],
    ] as const) {
      const [s, p] = hall([officer(A)]) as [Inside, Worker];
      // Along the building: at a slant there is a wall in between that far away.
      expect(s.alert(left(metres), loud), `${metres}`).toBe(sees);
      expect(p.duty.hunts).toBe(sees * 14);
    }
    const walls = [across(A - 3)];
    const [s, p] = hall([officer(A)], { walls }) as [Inside, Worker];
    expect([s.alert(left(5)), p.duty.hunts]).toEqual([0, 0]);
    expect([s.alert(left(16.02), true), p.duty.hunts]).toEqual([0, 0]);
    expect([s.alert(left(15.98), true), p.duty.hunts]).toEqual([1, 14]);
    // Through a window they do see it.
    const [t] = hall([officer(A)], { walls: [across(A - 3, "1")] });
    expect(t.alert(left(5))).toBe(1);
    // In a hospital somebody always shouts for the guards.
    const [h] = hall([["guard", A, B]], { walls, hospital: true });
    expect(h.alert(left(45), true)).toBe(1);
  });
  test("come at once after a shot, and after a blow as late as before (feedback 365)", () => {
    const [s, p] = hall([officer(A)]) as [Inside, Worker];
    s.panic(left(5), "shot");
    expect(p.duty.hold).toBe(1.4);
    s.alert(left(5), true);
    expect(p.duty.hold).toBe(p.look.dice * 0.5);
    // Who goes after somebody does not stop to look at the next shot.
    p.duty.hold = 0;
    s.panic(left(5), "shot");
    expect([p.duty.hold, p.duty.hunts]).toEqual([0, 14]);
    const [t, q] = hall([officer(A)]) as [Inside, Worker];
    t.stagger(t.people.indexOf(q), 1, 0);
    t.alert(left(5), true);
    expect([q.duty.hold, q.duty.hunts]).toEqual([2.4, 14]);
    // Also halfway, and when they only see somebody.
    run(t, 1.5);
    const { hold } = q.duty;
    expect(hold).toBeCloseTo(0.9, 1);
    for (const loud of [true, false]) {
      t.alert(left(5), loud);
      expect(q.duty.hold).toBe(hold);
    }
  });
  test("are not who works at a desk, sleeps, lies there or is not in", () => {
    const [s, ...all] = hall([
      officer(A),
      ["clerk", A, B],
      officer(A, B, { pose: "sleep" }),
      officer(A),
      officer(A, B, { when: [[2, 3]] }),
      officer(A + 1),
    ]) as [Inside, ...Worker[]];
    (all[3] as Worker).down = 0.5;
    expect(s.alert(left(2), true)).toBe(2);
    expect(all.map((p) => p.duty.hunts)).toEqual([14, 0, 0, 0, 0, 14]);
  });
  test("hold on to who they reach", () => {
    const [s, p] = hall([officer(A)]) as [Inside, Worker];
    const at = { a: A - 1.04 * 0.6, b: B - 1.04 * 0.8 };
    expect(s.holdsOn(at)).toBe(false);
    p.duty.hunts = 0.5;
    expect(s.holdsOn(at)).toBe(true);
    expect(s.holdsOn({ a: A - 1.06 * 0.6, b: B - 1.06 * 0.8 })).toBe(false);
    for (const not of [{ hold: 0.5 }, { down: 0.5 }]) {
      const { down = 0, hold = 0 } = not as { down?: number; hold?: number };
      p.down = down;
      p.duty.hold = hold;
      expect(s.holdsOn(at)).toBe(false);
    }
  });

  /** Officers in a row who go after whoever stands at `A`, with dice that fall in the middle. */
  function row(metres: number[], plan: Plan = {}): [Inside, ...Worker[]] {
    const [s, ...all] = hall(
      metres.map((m) => officer(A + m)),
      plan,
    ) as [Inside, ...Worker[]];
    vi.spyOn(s.rng, "next").mockReturnValue(0.5);
    for (const p of all) p.duty.hunts = 14;
    return [s, ...all];
  }
  /** Who shoots in each step: which of them, and when. */
  const shots = (s: Inside, all: Worker[], seconds: number) => {
    const out: [n: number, step: number][] = [];
    for (let k = 1; k <= Math.round(seconds / STEP); k++) {
      for (const p of s.shoots({ a: A, b: B }, STEP)) out.push([all.indexOf(p as Worker), k]);
    }
    return out;
  };
  const steps = (seconds: number) => Math.ceil(seconds / STEP - 1e-9);
  test("draw for a moment, and then shoot every second or so", () => {
    const [s, p] = row([4]) as [Inside, Worker];
    const first = steps(GUN.draws);
    const again = steps(GUN.every * 1.05);
    expect(shots(s, [p], 3)).toEqual([
      [0, first],
      [0, first + again],
      [0, first + again * 2],
    ]);
    expect(p.duty.aims).toBe(3);
  });
  test("throw the dice again for every shot", () => {
    const [s, p] = row([4]) as [Inside, Worker];
    vi.spyOn(s.rng, "next").mockReturnValueOnce(0).mockReturnValueOnce(1);
    const all = [GUN.draws, GUN.every * 0.8, GUN.every * 1.3].map(steps) as [
      number,
      number,
      number,
    ];
    expect(shots(s, [p], 3)).toEqual([
      [0, all[0]],
      [0, all[0] + all[1]],
      [0, all[0] + all[1] + all[2]],
    ]);
  });
  test("only who sees them, and close enough", () => {
    const [s, ...all] = row([9.98, 10.02, 3, 4, 5]) as [Inside, ...Worker[]];
    (all[2] as Worker).duty.hold = 9;
    (all[3] as Worker).down = 9;
    expect(new Set(shots(s, all, 1).map(([n]) => n))).toEqual(new Set([0, 4]));
    expect(all.map((p) => p.duty.aims)).toEqual([1, 0, 0, 0, 1]);
    const [t, q] = row([5], { walls: [across(A + 2)] }) as [Inside, Worker];
    q.duty.aims = 3;
    expect(shots(t, [q], 1)).toEqual([]);
    expect(q.duty.aims).toBe(0);
  });
  test("only as long as they go after somebody, and to the very end of that", () => {
    for (const [not, aims] of [
      [{ hunts: 0 }, 0],
      [{ hunts: 0.5 }, STEP],
      [{ hold: 0.5 }, 0],
      [{ down: 0.5 }, 0],
    ] as const) {
      const { down = 0, ...duty } = { ...not } as { down?: number };
      const [s, p] = row([4]) as [Inside, Worker];
      Object.assign(p, { down });
      Object.assign(p.duty, duty);
      shots(s, [p], STEP);
      expect(p.duty.aims, JSON.stringify(not)).toBe(aims);
    }
  });
  test("have customers between them, who do none of this", () => {
    const s = paperShop({ hall: { crew: [works("officer", A, B)] }, guests: 2 });
    const [p] = who.crew(s) as [Worker];
    const [c, d] = who.guests(s) as [Person, Person];
    put(c, A + 1, B);
    put(d, A + 1.1, B);
    expect(s.alert(left(2), true)).toBe(1);
    expect(s.holdsOn({ a: A + 9, b: B })).toBe(false);
    shots(s, [p], 0.5);
    s.callsHelp();
    s.strikes(left(1), STEP, 2, 1, true);
    s.lowers();
    s.calm();
    s.dismiss();
    noTime(s);
    expect([c.a, d.a, c.duty, d.duty]).toEqual([A + 1, A + 1.1, undefined, undefined]);
  });
  test("all of them have a gun out at the same time, however many they are (feedback 367)", () => {
    const [s, ...all] = row([3, 4, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9]) as [Inside, ...Worker[]];
    expect(new Set(shots(s, all, 1).map(([n]) => n)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.duty.aims))).toEqual(new Set([1]));
  });
  test("keep their distance while they shoot, and come closer once they stop", () => {
    const [s, p] = row([4.9]) as [Inside, Worker];
    shots(s, [p], STEP);
    const were = p.a;
    p.duty.aims = 0;
    run(s, 0.5, undefined, { a: A, b: B });
    expect(p.a).toBe(were);
    p.duty.aims = 2;
    s.lowers();
    expect(p.duty.aims).toBe(0);
    run(s, 0.5, undefined, { a: A, b: B });
    expect(p.a).toBeLessThan(were - 1);
    // Nobody has one out: then there is nothing to lower.
    p.duty.aims = 2;
    s.lowers();
    expect(p.duty.aims).toBe(2);
  });
  test("go back to work", () => {
    const [s, p] = row([4]) as [Inside, Worker];
    shots(s, [p], 1);
    s.calm();
    expect([p.duty.aims, p.duty.hunts]).toEqual([0, 0]);
  });
  test("do not stand in each other, and not in a shelf", () => {
    const [s, p, q] = row([20, 20.5]) as [Inside, Worker, Worker];
    // They stand still for a moment, so this is all that moves them.
    for (const { duty } of [p, q]) duty.hold = 9;
    const apart = () => noTime(s);
    Object.assign(q, { b: B + 0.1 });
    const [da, db] = [0.5, 0.1].map((v) => v / Math.hypot(0.5, 0.1)) as [number, number];
    apart();
    // The second one makes room, a bit at a time.
    expect([p.a, p.b]).toEqual([A + 20, B]);
    expect(q.a).toBeCloseTo(A + 20.5 + da * 0.06, 9);
    expect(q.b).toBeCloseTo(B + 0.1 + db * 0.06, 9);
    for (let k = 0; k < 20; k++) apart();
    expect(Math.hypot(q.a - p.a, q.b - p.b)).toBeCloseTo(0.75, 9);
    // On the very same spot each has a side of their own.
    Object.assign(q, { a: p.a, b: p.b });
    apart();
    expect(q.a - p.a).toBeCloseTo(Math.cos(1) * 0.06, 9);
    expect(q.b - p.b).toBeCloseTo(Math.sin(1) * 0.06, 9);
    // A hair's breadth away they go the way they already lie.
    Object.assign(q, { a: p.a + 0.012, b: p.b });
    apart();
    expect([q.a, q.b]).toEqual([expect.closeTo(p.a + 0.072, 9), p.b]);
    // Who is far enough away stays there.
    Object.assign(q, { a: p.a + 2, b: p.b });
    apart();
    expect(q.a).toBe(p.a + 2);
    Object.assign(q, { a: p.a + 0.2 });
    q.duty.hunts = 0.5;
    apart();
    expect(q.a).toBeCloseTo(p.a + 0.26, 9);
    for (const not of [{ down: 0.5 }, { hunts: 0 }]) {
      const { down = 0, hunts = 14 } = not as { down?: number; hunts?: number };
      Object.assign(q, { a: p.a + 0.2, b: p.b, down });
      q.duty.hunts = hunts;
      apart();
      expect(q.a).toBe(p.a + 0.2);
    }
    const shelf = { a0: A + 20.5, a1: A + 22, b0: 0.3, b1: 12.3 };
    const [t, o, r] = row([20.2, 20.49], { shelves: [shelf] }) as [Inside, Worker, Worker];
    for (const { duty } of [o, r]) duty.hold = 9;
    noTime(t);
    expect([o.a, r.a]).toEqual([A + 20.2, A + 20.49]);
    // And in every step of the game.
    const [u, v, w] = row([20, 20.1]) as [Inside, Worker, Worker];
    for (const { duty } of [v, w]) duty.hold = 9;
    run(u, STEP);
    expect(w.a - v.a).toBeCloseTo(0.16, 9);
  });
  test("are not pushed into a wall that the floor does not know, as the post of a door (feedback 366)", () => {
    for (const glass of [undefined, "1"]) {
      // The wall begins 0.4 metres past the second one.
      const plan = { walls: [across(A + 20.8, glass)] };
      const [s, p, q] = row([20.3, 20.4], plan) as [Inside, Worker, Worker];
      s.room.grid.cells.fill(0);
      for (const { duty } of [p, q]) duty.hold = 9;
      for (let k = 0; k < 20; k++) noTime(s);
      expect(q.a).toBeGreaterThan(A + 20.4);
      expect(q.a).toBeLessThanOrEqual(A + 20.8 - 0.25);
      // Nor is a customer by who plays, who walks on against them.
      const t = paperShop({ guests: 1, ...plan });
      const [c] = who.guests(t) as [Person];
      t.room.grid.cells.fill(0);
      put(c, A + 20.3, B);
      for (let k = 0; k < 40; k++) t.push({ a: c.a - 0.3, b: c.b }, 0.3);
      expect(c.a).toBeGreaterThan(A + 20.3);
      expect(c.a).toBeLessThan(A + 20.8);
    }
  });
  test("are pushed away from a wall they stand against (feedback 366)", () => {
    const plan = { walls: [across(A + 20.8)] };
    const [s, p, q] = row([20.9, 20.8], plan) as [Inside, Worker, Worker];
    for (const { duty } of [p, q]) duty.hold = 9;
    const { grid } = s.room;
    // The floor calls this the wall too.
    expect(grid.isOpen(q.a, q.b)).toBe(false);
    noTime(s);
    expect(q.a).toBeCloseTo(A + 20.74, 9);
    // And on, until there is room between the two.
    for (let k = 0; k < 20; k++) noTime(s);
    expect(p.a - q.a).toBeCloseTo(0.75, 9);
    // The same for a customer, by who plays at the other side of it.
    const t = paperShop({ guests: 1, ...plan });
    const [c] = who.guests(t) as [Person];
    put(c, A + 20.8, B);
    t.push({ a: A + 21.12, b: B }, 0);
    expect(c.a).toBeCloseTo(A + 20.73, 9);
  });
  test("stand before a wall that there is no way round, and go on as soon as there is (feedback 366)", () => {
    for (const way of [undefined, (from: Point, to: Point) => [from, to]]) {
      const hero = { a: A, b: B };
      const own = { crew: [works("officer", A + 5, B)], ...(way && { more: { way } }) };
      const s = paperShop({ hall: own, walls: [across(A + 2)] });
      const [p] = who.crew(s) as [Worker];
      p.duty.hunts = 14;
      run(s, 3, undefined, hero);
      expect([p.a, p.v]).toEqual([A + 5, 0]);
      expect(p.da).toBeCloseTo(-1, 2);
      // The wall is gone.
      s.room.walls.splice(-1);
      run(s, 1.5, undefined, hero);
      expect(p.a).toBeLessThan(A + 1);
    }
  });
  test("go all the way to a corner when the next one is not in sight before that (feedback 366)", () => {
    // The wall ends a few centimetres before the corner, and they begin seven centimetres from that.
    const wall = { a0: A + 2, a1: A + 2.3, b0: 0, b1: B + 1.27 };
    const corners = [A + 2.6, A + 1.7].map((a) => ({ a, b: B + 1.3 }));
    const way = (from: Point, to: Point) => [from, ...corners, to];
    const s = paperShop({
      hall: { crew: [works("officer", A + 2.6, B + 1.23)], more: { way } },
      walls: [wall],
    });
    const [p] = who.crew(s) as [Worker];
    p.duty.hunts = 14;
    run(s, 1.5, () => expect(s.sees(p, p)).toBe(true), { a: A, b: B });
    expect(p.a).toBeLessThan(A + 1);
  });
  test("make room after they walked, and not before", () => {
    // In one step the second one walks up to 0.7 metres from the first. Where they stood before, neither was in the way.
    const walks = 5.4 * STEP;
    const [s, p, q] = row([0, 0.7 + walks]) as [Inside, Worker, Worker];
    p.duty.hold = 9;
    run(s, STEP, undefined, left(5));
    expect(q.steps).toBeCloseTo(walks, 9);
    expect(p.a).toBe(A);
    expect(q.a - p.a).toBeCloseTo(0.75, 9);
  });
});

describe("the guards of a hospital", () => {
  const guard = (a: number, more: object = {}): Parameters<typeof works> => ["guard", a, B, more];
  test("are counted: who is on their feet, and who is not", () => {
    const [s, p] = hall([
      guard(A),
      guard(A + 2),
      ["officer", A, B],
      guard(A, { when: [[2, 3]] }),
    ]) as [Inside, Worker];
    expect(s.guards).toEqual({ up: 2, down: 0 });
    p.down = 0.5;
    expect(s.guards).toEqual({ up: 1, down: 1 });
  });
  test("hit who they reach, one at a time, and then wait a while", () => {
    const [s, p, q] = hall([guard(A), guard(A + 0.5)]) as [Inside, Worker, Worker];
    vi.spyOn(s.rng, "next").mockReturnValue(0.5);
    const at = { a: A, b: B + 1 };
    const hits = (free = true, reach = 1.5) => s.strikes(at, STEP, reach, 2, free);
    expect(hits()).toBeNull();
    for (const { duty } of [p, q]) [duty.hunts, duty.swung] = [9, 3];
    expect(hits(false)).toBeNull();
    expect(p.duty.swung).toBe(3 + STEP);
    expect(hits()).toBe(p);
    expect(p.duty).toMatchObject({ shot: 2 * 1.1, swung: 0 });
    expect(q.duty.swung).toBe(3 + 2 * STEP);
    expect(hits()).toBe(q);
    expect(hits()).toBeNull();
    expect(p.duty.shot).toBeCloseTo(2.2 - 2 * STEP, 9);
    p.duty.shot = 0.5;
    expect(hits()).toBeNull();
    Object.assign(p.duty, { shot: STEP, hunts: 0.5 });
    expect(hits()).toBe(p);
    for (const not of [{ hold: 0.5 }, { down: 0.5 }]) {
      const { down = 0, hold = 0 } = not as { down?: number; hold?: number };
      Object.assign(p, { down });
      Object.assign(p.duty, { shot: 0, hold });
      expect(hits(), JSON.stringify(not)).toBeNull();
    }
  });
  test("throw the dice again for every blow", () => {
    const [s, p] = hall([guard(A)]) as [Inside, Worker];
    vi.spyOn(s.rng, "next").mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValue(0.5);
    p.duty.hunts = 9;
    const hits: number[] = [];
    for (let k = 1; k <= 6 / STEP; k++) if (s.strikes(left(1), STEP, 1.5, 2, true)) hits.push(k);
    const waits = [2 * 0.9, 2 * 1.3].map((v) => Math.ceil(v / STEP)) as [number, number];
    expect(hits).toEqual([1, 1 + waits[0], 1 + waits[0] + waits[1]]);
  });
  test("never hit through a wall or from too far", () => {
    const cases: [off: number, plan: Plan, lands: boolean][] = [
      [0.99, {}, true],
      [1.01, {}, false],
      [0.99, { walls: [across(A - 0.5)] }, false],
    ];
    for (const [off, plan, lands] of cases) {
      const [s, p] = hall([guard(A)], plan) as [Inside, Worker];
      p.duty.hunts = 9;
      const at = { a: A - off * 0.8, b: B - off * 0.6 };
      expect(s.strikes(at, STEP, 1, 2, true)).toBe(lands ? p : null);
    }
  });
  test("come one after the other when somebody calls, and go home when it is over", () => {
    const [s, ...all] = hall([
      guard(A),
      guard(A, { when: [] }),
      guard(A, { when: [[2, 3]] }),
      guard(A, { when: [] }),
    ]) as [Inside, ...Worker[]];
    const called = () => all.map(({ duty }) => [duty.called, duty.hunts]);
    const [no, yes] = [
      [false, 0],
      [true, 14],
    ];
    s.callsHelp();
    expect(called()).toEqual([no, yes, no, no]);
    s.callsHelp();
    expect(called()).toEqual([no, yes, no, yes]);
    s.callsHelp();
    expect(called()).toEqual([no, yes, no, yes]);
    run(s, STEP, undefined, left(5));
    expect(all.map(({ duty }) => duty.here)).toEqual([true, true, false, true]);
    expect(all[1]?.duty.hunts).toBe(14 - STEP);
    s.dismiss();
    expect(called()).toEqual([no, no, no, no]);
  });
});
