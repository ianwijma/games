/**
 * What a blow, a bang or a gun does to who is in a shop: who goes down and gets up again, who hears it, who goes out of which door, and
 * whose hands go up. Then those who go after somebody: officers in a station, and the guards of a hospital. On paper: see `testinside.ts`.
 * What somebody does who notices something is in `trouble.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { Look } from "../people/look";
import { dares, reactionTo, temperOf, toolOf } from "../people/temper";
import type { Inside } from "./inside";
import { GUN } from "./lawconsts";
import { DAZED, HURT, type Person } from "./person";
import type { Point } from "./spots";
import {
  across,
  DOOR,
  foe,
  HOUR,
  isCalm,
  lookLike,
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
const RUNS = lookLike(
  (l) => reactionTo(l, "blow", true, 0) === "runs" && reactionTo(l, "blow", false, 0) === "looks",
);
const STARES = lookLike((l) => temperOf(l) === "stares");
const FISTS = lookLike(
  (l) => temperOf(l) === "fights" && toolOf(l) === "fists" && dares(l, 0) && dares(l, 1),
);
/** So many customers, the first at `A, B` and each next one so many metres further. */
function guests(looks: readonly Look[], apart = 30, plan: Plan = {}): [Inside, ...Person[]] {
  const s = paperShop({ guests: looks.length, ...plan });
  who.guests(s).forEach((p, k) => {
    put(p, A + k * apart, B, looks[k] as Look);
  });
  return [s, ...who.guests(s)];
}
/** People with work to do, in a hall. */
function hall(crew: Parameters<typeof works>[], plan: Plan = {}): [Inside, ...Worker[]] {
  const s = paperShop({ hall: { crew: crew.map((c) => works(...c)), ...plan.hall }, ...plan });
  return [s, ...who.crew(s)];
}
const numberOf = (s: Inside, p: Person) => s.people.indexOf(p);
/** A step in which no time goes by: nobody walks, and only who stands in somebody else makes room. */
const noTime = (s: Inside) => s.step(0, null, nowIn(s), HOUR);

describe("who goes down", () => {
  test("slides the way they were pushed, in the directions of the shop", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    const you = foe(left(1));
    Object.assign(p, { v: 1, rush: 3, path: [left(1)], hides: 4 });
    s.floor(0, 2, 1, false, false, you);
    expect(p).toMatchObject({ down: DAZED, hurt: false, v: 0, path: [], rush: 0, burns: 0 });
    expect(p.hides).toBeUndefined();
    expect(p.grudge).toBe(you);
    // The front of this shop runs along (0.6, -0.8), and inwards is (0.8, 0.6).
    expect(p.va).toBeCloseTo((2 * 0.6 - 1 * 0.8) * 0.8, 9);
    expect(p.vb).toBeCloseTo((1 * 0.6 + 2 * 0.8) * 0.8, 9);
  });
  test("lies there for good from something worse, and burns when it was fire", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    s.floor(0, 0, 0, true, true);
    expect([HURT, DAZED]).toEqual([300, 5]);
    expect(p).toMatchObject({ down: 300, hurt: true, burns: 5, grudge: null });
  });
  test("is nobody who lies there already, is not in, or is not there at all", () => {
    for (const not of [{ down: 0.5 }, { gone: true }]) {
      const [s, p] = guests([RUNS]) as [Inside, Person];
      Object.assign(p, not);
      const was = { ...p };
      s.floor(0, 2, 1, true, true);
      s.stagger(0, 2, 1);
      expect(p).toEqual(was);
    }
    const [s] = guests([RUNS]);
    expect(() => s.floor(7, 1, 1, true, true)).not.toThrow();
    expect(() => s.stagger(7, 1, 1)).not.toThrow();
    expect(() => s.lay(7, 1)).not.toThrow();
  });
  test("is seen by who stands by, and that is worse when they stay down", () => {
    for (const [hurts, metres, does] of [
      // From 7 metres they see a blow, and from 12 that somebody is dead.
      [false, 6.9, "looks"],
      [false, 7.1, undefined],
      [true, 11.9, "looks"],
      [true, 12.1, undefined],
    ] as const) {
      const [s, , q] = guests([RUNS, STARES], metres) as [Inside, Person, Person];
      s.floor(0, 1, 0, hurts, false);
      expect(q.nerve?.does, `${hurts} ${metres}`).toBe(does);
    }
  });
  test("is not scared of it themselves", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    s.stagger(0, 1, 0, foe(left(1)));
    // Only what comes of being hit: half a second, and not the moment that a fright takes. Each blow counts again.
    expect(p.scare?.left).toBe(0.5);
    (p.scare as { left: number }).left = 0.1;
    s.stagger(0, 1, 0, foe(left(1)));
    expect(p.scare?.left).toBe(0.5);
    // Nor does a guard see what happens to somebody else.
    const t = paperShop({ guards: 1 });
    const g = put(who.guards(t)[0] as Person, A, B);
    t.stagger(numberOf(t, g), 1, 0, foe(left(1)));
    expect(g.nerve?.rests).toBe(0.4);
  });
});

describe("who lies there", () => {
  test("slides on and slows down, seven metres per second in a second", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    s.floor(0, 5, 0, false, false);
    const v = Math.hypot(p.va, p.vb);
    const [ua, ub] = [p.va / v, p.vb / v];
    expect(v).toBeCloseTo(4, 9);
    let [far, now] = [0, v];
    for (let k = 1; k <= 5; k++) {
      far += now * STEP;
      now -= 7 * STEP;
      run(s, STEP);
      expect(Math.hypot(p.va, p.vb)).toBeCloseTo(now, 9);
    }
    expect([p.a, p.b]).toEqual([expect.closeTo(A + ua * far, 9), expect.closeTo(B + ub * far, 9)]);
    expect(p.down).toBeCloseTo(DAZED - 5 * STEP, 9);
    run(s, 1);
    expect([p.va, p.vb]).toEqual([0, 0]);
  });
  test("stops at what stands there", () => {
    const shelf = { a0: A + 0.5, a1: A + 3, b0: 0.3, b1: 12.3 };
    const [s, p] = guests([RUNS], 30, { shelves: [shelf] }) as [Inside, Person];
    s.floor(0, 0.6 * 9, -0.8 * 9, false, false);
    expect(p.va).toBeCloseTo(7.2, 9);
    run(s, 0.5);
    expect([p.va, p.vb].map(Math.abs)).toEqual([0, 0]);
    expect(p.a).toBeLessThan(A + 0.5);
    expect(p.a).toBeGreaterThan(A);
  });
  test("gets up, and is gone as fast as they can, from where it happened", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    const you = foe(left(1));
    s.floor(0, 1, 0, false, false, you);
    Object.assign(p, { down: 0.5, va: 0, vb: 0 });
    run(s, 0.5 - STEP);
    expect([p.down, p.grudge, p.scare]).toEqual([STEP, you, undefined]);
    run(s, STEP);
    expect(p).toMatchObject({ down: 0, wait: 0, grudge: null, va: 0, vb: 0 });
    expect(p.scare).toMatchObject({ at: { a: A, b: B }, haste: "runs", left: 0 });
  });
  test("still slides a bit at the end, and that is over too", () => {
    const [s, p] = guests([STARES]) as [Inside, Person];
    s.floor(0, 9, 0, false, false, foe(left(1)));
    p.down = STEP;
    run(s, STEP);
    expect([p.va, p.vb, p.wait]).toEqual([0, 0, 0]);
  });
  test("hits back when they are like that, and who does not know who it was runs", () => {
    const you = foe(left(1));
    for (const [by, does] of [
      [you, "fights"],
      [null, undefined],
    ] as const) {
      const [s, p] = guests([FISTS]) as [Inside, Person];
      s.floor(0, 1, 0, false, false, by);
      Object.assign(p, { down: STEP });
      run(s, STEP);
      expect(p.nerve?.does).toBe(does);
      expect(p.scare !== undefined).toBe(does === undefined);
      expect(p.grudge).toBeNull();
    }
  });
  test("is somebody else when they were dead", () => {
    const [s, p] = guests([FISTS]) as [Inside, Person];
    s.floor(0, 1, 0, true, false, foe(left(1)));
    p.down = STEP;
    run(s, STEP);
    expect([p.gone, p.hurt, p.nerve]).toEqual([true, false, undefined]);
    expect(p.place?.over).toBe(p.place?.trip);
  });
  test("with work to do goes back to it, and for who is dead another one comes", () => {
    for (const hurts of [false, true]) {
      const [s, p] = hall([["clerk", A, B]]) as [Inside, Worker];
      s.floor(numberOf(s, p), 1, 0, hurts, false);
      p.down = STEP;
      run(s, STEP);
      expect(p.duty).toMatchObject(hurts ? { here: false } : { here: true, away: true });
      expect(p.hurt).toBe(false);
      expect(p.duty.hold).toBe(hurts ? 0 : 1.2);
    }
  });
  test("lay there before anybody came in to see it", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    Object.assign(p, { rush: 2, v: 1, path: [left(1)], hides: 2 });
    s.lay(0, 40);
    expect(p).toMatchObject({ a: A, b: B, down: 40, hurt: true, v: 0, path: [], rush: 0 });
    expect(p.hides).toBeUndefined();
    s.lay(0, 90);
    expect(p.down).toBe(40);
    Object.assign(p, { down: 0.5 });
    s.lay(0, 90);
    expect(p.down).toBe(0.5);
    // By the clock they left: then they lie somewhere in the shop.
    Object.assign(p, { down: 0, gone: true, a: -999, b: -999 });
    s.lay(0, 30);
    expect([p.gone, p.down]).toEqual([false, 30]);
    expect(s.room.spots.some((o) => o.a === p.a && o.b === p.b)).toBe(true);
  });
});

describe("a blow that leaves them standing", () => {
  test("turns them to who did it", () => {
    const [s, p] = guests([STARES]) as [Inside, Person];
    s.stagger(0, 2, 1, foe(left(1)));
    const long = Math.hypot(2, 1);
    expect(p.da).toBeCloseTo(-(2 * 0.6 - 1 * 0.8) / long, 9);
    expect(p.db).toBeCloseTo(-(1 * 0.6 + 2 * 0.8) / long, 9);
    expect(p.nerve?.does).toBe("looks");
    expect(p.scare).toBeUndefined();
    s.stagger(0, 0, 0, foe(left(1)));
    expect([p.da, p.db].map(Math.abs)).toEqual([0, 0]);
  });
  test("makes them run, and not past who did it", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    Object.assign(p, { hides: 3, pose: "cower" });
    s.stagger(0, 2, 1, foe(left(1)));
    expect([p.hides, p.pose]).toEqual([undefined, undefined]);
    expect(p.scare).toEqual({
      at: { a: p.a + p.da, b: p.b + p.db },
      ...{ fire: false, haste: "runs", left: 0.5 },
    });
  });
  test("is seen by who stands by", () => {
    const you = foe(left(1));
    const [s, , q] = guests([STARES, STARES], 6) as [Inside, Person, Person];
    s.stagger(0, 1, 0, you);
    expect(q.nerve).toMatchObject({ does: "looks", at: { a: A, b: B } });
  });
  test("only keeps who has work to do for a moment", () => {
    const [s, p] = hall([["clerk", A, B]]) as [Inside, Worker];
    s.stagger(numberOf(s, p), 1, 0, foe(left(1)));
    expect(p.duty).toMatchObject({ hold: 2.4, away: true });
    expect([p.nerve, p.scare]).toEqual([undefined, undefined]);
  });
});

describe("who hears it", () => {
  test("is nobody who lies there, is not in, or has their hands up", () => {
    for (const not of [{ down: 0.5 }, { gone: true }, { up: 2 }]) {
      const [s, p] = guests([STARES]) as [Inside, Person];
      Object.assign(p, not);
      s.panic(left(2), "blow");
      expect(p.nerve, JSON.stringify(not)).toBeUndefined();
    }
  });
  test("is everybody when it burns, also through a wall", () => {
    const [s, p] = guests([STARES], 30, { walls: [across(A - 3)] }) as [Inside, Person];
    s.panic(left(48), "fire");
    expect(p.scare).toMatchObject({ fire: true, at: left(48), haste: "calls" });
  });
  test("calls the police or not, as it was said", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    s.panic(left(2), "blow", null, "runs");
    expect(p.scare?.haste).toBe("runs");
    // A copy of the spot: whoever did it walks on.
    const at = left(2);
    const [t, q] = guests([RUNS]) as [Inside, Person];
    t.panic(at, "blow");
    expect(q.scare?.at).toEqual(at);
    expect(q.scare?.at).not.toBe(at);
  });
  test("somebody comes to look after a blow, and after nothing else", () => {
    for (const [what, comes] of [
      ["blow", true],
      ["gun", false],
      ["kill", false],
    ] as const) {
      const s = paperShop({ staff: 1 });
      const p = put(who.staff(s)[0] as Person, A - 13, B);
      s.panic(left(0), what);
      expect(p.nerve?.does === "comes", what).toBe(comes);
    }
  });
  test("with work to do: of a blow who is within 7 metres, and of a bang everybody", () => {
    const hold = (what: Parameters<Inside["panic"]>[1], metres: number) => {
      const [s, p] = hall([["clerk", A, B]]) as [Inside, Worker];
      s.panic({ a: A - metres * 0.6, b: B - metres * 0.8 + 0 }, what);
      return [p.duty.hold, p.nerve, p.scare];
    };
    const [nothing, looks] = [
      [0, undefined, undefined],
      [1.4, undefined, undefined],
    ];
    expect(hold("blow", 6.98)).toEqual(looks);
    expect(hold("blow", 7.02)).toEqual(nothing);
    expect(hold("kill", 7.02)).toEqual(nothing);
    expect(hold("gun", 6.98)).toEqual(looks);
    for (const what of ["shot", "blast", "fire"] as const) expect(hold(what, 45)).toEqual(looks);
  });
  test("in a hospital who works there runs out for a fire, and only hides from a gun", () => {
    for (const [what, leaves] of [
      ["fire", true],
      ["shot", false],
    ] as const) {
      const [s, p] = hall([["nurse", A, B]], { hospital: true }) as [Inside, Worker];
      s.panic(left(-9), what);
      expect(p.duty.leaves, what).toBe(leaves);
      expect(p.rush).toBe(18);
    }
  });
});

describe("who went out of a door", () => {
  const exits = [
    { a: DOOR, b: 0, da: 0, db: -1, half: 1 },
    { a: 60, b: 3, da: 0, db: -1, half: 1 },
    { a: 60, b: 9, da: 0, db: -1, half: 1 },
  ];
  /** A visitor who came in there runs out for a fire. Who went out, and by which door. */
  const gone = (from: Point, turn = 0) => {
    const visitor = { works: false, from };
    const crew: Parameters<typeof works>[] = [
      ["clerk", 5, B],
      ["visitor", from.a + 2, from.b + 2, visitor],
    ];
    const [s, , p] = hall(crew, {
      hall: { crew: crew.map((c) => works(...c)), more: { exits } },
    }) as [Inside, Worker, Worker];
    p.duty.turn = turn;
    s.panic({ a: 85, b: 10 }, "fire");
    const at = p.duty.turn;
    run(s, 2);
    expect(p.duty.here).toBe(false);
    return { out: s.leavers(), again: s.leavers(), turn: at, n: numberOf(s, p) };
  };
  test("is told once, with the door closest to where they came in", () => {
    for (const [from, door] of [
      [{ a: DOOR, b: 0 }, 0],
      [{ a: 59, b: 0 }, 1],
      // From before the front, out on the street.
      [{ a: 59, b: -9 }, 1],
    ] as const) {
      const { out, again, turn, n } = gone(from);
      expect(n).toBe(1);
      expect(out).toEqual([{ who: -2, trip: turn, door, haste: "calls" }]);
      expect(again).toEqual([]);
    }
  });
  test("is nobody who only got to the stairs", () => {
    expect(gone({ a: 59, b: 0.5 }).out).toEqual([]);
  });
  test("is a customer too, and those come first", () => {
    const [s, p] = guests([RUNS]) as [Inside, Person];
    put(p, DOOR, 1.3);
    s.panic({ a: DOOR, b: 6 }, "blow", foe({ a: DOOR, b: 6 }));
    run(s, 2);
    expect(s.leavers()).toEqual([{ who: 0, trip: p.place?.trip, door: 0, haste: "calls" }]);
    expect(s.leavers()).toEqual([]);
  });
});

describe("a hold-up", () => {
  test("is with the closest one who works there and is on their feet, within 4.5 metres", () => {
    const s = paperShop({ staff: 3, guests: 1 });
    const [p, q, r] = who.staff(s) as [Person, Person, Person];
    put(who.guests(s)[0] as Person, A, B);
    put(p, A - 2, B + 1);
    put(q, A - 1, B + 1);
    put(r, 5, B);
    expect(s.clerkAt({ a: A, b: B })).toBe(q);
    q.down = 0.5;
    expect(s.clerkAt({ a: A, b: B })).toBe(p);
    p.down = 3;
    expect(s.clerkAt({ a: A, b: B })).toBeNull();
    for (const [da, db] of [
      [1, 0],
      [-0.6, 0.8],
    ] as const) {
      expect(s.clerkAt({ a: 5 + da * 4.48, b: B + db * 4.48 })).toBe(r);
      expect(s.clerkAt({ a: 5 + da * 4.52, b: B + db * 4.52 })).toBeNull();
    }
  });
  test("has their hands up, looking at who it is, and everybody else gets out without calling", () => {
    const s = paperShop({ staff: 1, guests: 2 });
    const p = put(who.staff(s)[0] as Person, A, B);
    const [near, away] = who.guests(s) as [Person, Person];
    put(near, A + 2, B, RUNS);
    put(away, A - 20, B, RUNS);
    Object.assign(p, { rush: 3, v: 1, path: [left(1)], hides: 3 });
    const at = { a: A + 3, b: B - 4 };
    s.handsUp(p, at, 2);
    expect(p).toMatchObject({ up: 2, rush: 0, v: 0, path: [], da: 0.6, db: -0.8 });
    expect([p.hides, p.scare]).toEqual([undefined, undefined]);
    expect(near.scare).toMatchObject({ haste: "runs", at });
    expect(isCalm(away)).toBe(true);
    s.handsUp(p, { a: A, b: B }, 1);
    expect([p.up, p.da, p.db]).toEqual([1, 0, 0]);
  });
  test("is about who did it", () => {
    const s = paperShop({ staff: 1, guests: 1 });
    const p = put(who.staff(s)[0] as Person, A, B);
    const gun = lookLike((l) => reactionTo(l, "gun", true, 0) === "fights");
    const q = put(who.guests(s)[0] as Person, A + 2, B, gun);
    const you = foe(left(1));
    s.handsUp(p, left(1), 2, you);
    expect(q.nerve?.foe).toBe(you);
  });
});

describe("officers in a station", () => {
  const officer = (a: number, b = B, more: object = {}): Parameters<typeof works> => {
    return ["officer", a, b, more];
  };
  test("go after who they see within 14 metres, and of something loud everybody does", () => {
    for (const [metres, loud, sees] of [
      [13.98, false, 1],
      [14.02, false, 0],
      [45, true, 1],
    ] as const) {
      const [s, p] = hall([officer(A)]) as [Inside, Worker];
      expect(s.alert({ a: A - metres * 0.96, b: B - metres * 0.28 }, loud)).toBe(sees);
      expect(p.duty.hunts).toBe(sees * 14);
    }
    const walls = [across(A - 3)];
    const [s, p] = hall([officer(A)], { walls }) as [Inside, Worker];
    expect([s.alert(left(5)), p.duty.hunts]).toEqual([0, 0]);
    expect([s.alert(left(5), true), p.duty.hunts]).toEqual([1, 14]);
    // Through a window they do see it.
    const [t] = hall([officer(A)], { walls: [across(A - 3, "1")] });
    expect(t.alert(left(5))).toBe(1);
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
  const shots = (s: Inside, all: Worker[], seconds: number, many = 9) => {
    const out: [n: number, step: number][] = [];
    for (let k = 1; k <= Math.round(seconds / STEP); k++) {
      for (const p of s.shoots({ a: A, b: B }, STEP, many)) out.push([all.indexOf(p as Worker), k]);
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
  test("only who sees them, close enough, and not too many at once", () => {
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
  test("who has a gun out goes first", () => {
    const [s, p, q, r] = row([3, 4, 5]) as [Inside, Worker, Worker, Worker];
    q.duty.aims = 0.5;
    r.duty.aims = 0.25;
    shots(s, [p, q, r], STEP, 2);
    expect([p.duty.aims, q.duty.aims, r.duty.aims]).toEqual([0, 0.5 + STEP, 0.25 + STEP]);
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
