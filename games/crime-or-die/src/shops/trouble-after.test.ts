/** Trouble in a shop as time goes on: who goes to have a look, and who goes after somebody. See `trouble.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { dares, temperOf } from "../people/temper";
import type { Inside } from "./inside";
import type { Person } from "./person";
import type { Point } from "./spots";
import {
  across,
  closet,
  foe,
  lookLike,
  type Plan,
  paperShop,
  put,
  run,
  STEP,
  who,
} from "./testinside";
import { A, B, guard, left, one, tempers } from "./testtrouble";

const { FREEZES, STARES, FISTS, GUN } = tempers();

/** How far somebody gets in so many steps, from standing still: never faster than that. */
function gets(steps: number, fast: number): number {
  let [v, all] = [0, 0];
  for (let k = 0; k < steps; k++) {
    v = Math.min(fast, v + 14 * STEP);
    all += v * STEP;
  }
  return all;
}

describe("as time goes on", () => {
  test("who looks turns to it, stands still, and goes on where they were", () => {
    const [s, p] = one(STARES);
    const path = [{ a: A, b: B + 2 }];
    Object.assign(p, { path, wait: 5 });
    s.panic(left(2), "blow");
    (p.nerve as { left: number }).left = 1;
    run(s, 1 - STEP);
    expect(p.nerve?.does).toBe("looks");
    expect(p.nerve?.swung).toBeCloseTo(9 + 1 - STEP, 9);
    expect([p.a, p.b, p.v, p.pose]).toEqual([A, B, 0, undefined]);
    expect(p.da).toBeLessThan(-0.99);
    expect(Math.abs(p.db)).toBeLessThan(0.1);
    run(s, STEP);
    expect(p.nerve).toBeUndefined();
    // That same step they walk again.
    expect(p.b).toBeGreaterThan(B);
    expect(p.path).toBe(path);
  });
  test("they turn to it from every side, and not when they stand on it", () => {
    for (const [da, db] of [
      [3, 1],
      [-1, 3],
      [-2, -2],
    ] as const) {
      const [s, p] = one(STARES);
      s.panic({ a: A + da, b: B + db }, "blow");
      run(s, 1);
      const long = Math.hypot(da, db);
      expect([p.da, p.db].map((v) => v.toFixed(2))).toEqual(
        [da / long, db / long].map((v) => v.toFixed(2)),
      );
    }
    for (const [off, turns] of [
      [0.049, false],
      [0.051, true],
    ] as const) {
      const [s, p] = one(STARES);
      s.panic(left(off), "blow");
      run(s, 1);
      expect(p.da < -0.9).toBe(turns);
    }
  });
  test("who keeps still makes themselves small, and a customer has seen enough after it", () => {
    const [s, p] = one(FREEZES);
    s.panic(left(2), "shot", foe(left(2)));
    (p.nerve as { left: number }).left = 1;
    run(s, 0.5);
    expect([p.pose, p.v]).toEqual(["cower", 0]);
    expect(p.da).toBeLessThan(-0.9);
    Object.assign(p, { rush: 5, wait: 5, path: [left(1)] });
    run(s, 0.5);
    expect([p.nerve, p.pose, p.rush]).toEqual([undefined, undefined, 0]);
    expect(p.place?.over).toBe(p.place?.trip);
    expect(p.exit?.haste).toBe("walks");
  });
  test("who works there and kept still goes back to their place", () => {
    const s = paperShop({ staff: 1 });
    const p = put(who.staff(s)[0] as Person, A, B, FREEZES);
    const { post } = p;
    s.panic(left(2), "shot", foe(left(2)));
    run(s, STEP);
    expect(p.pose).toBe("cower");
    // Somewhere else by now, and before that they looked the other way.
    Object.assign(p, { a: A - 4, da: 0, db: 1, goal: { ...left(9), da: -1, db: 0 } });
    (p.nerve as { left: number }).left = 0;
    run(s, STEP);
    expect([p.nerve, p.pose]).toEqual([undefined, undefined]);
    expect(p.goal).toBe(post);
    expect([p.da, p.db]).toEqual([0, 1]);
    // At once, and not after a moment.
    expect(p.path.length).toBeGreaterThan(3);
  });
  test("who keeps another pose than that keeps it", () => {
    const [s, p] = one(STARES);
    p.pose = "sit";
    s.panic(left(2), "blow");
    (p.nerve as { left: number }).left = STEP;
    run(s, STEP);
    expect(p.pose).toBe("sit");
  });
});

describe("on the way to have a look", () => {
  const comes = (metres: number, plan: Plan = {}): [Inside, Person] => {
    const s = paperShop({ staff: 1, ...plan });
    const p = put(who.staff(s)[0] as Person, A - metres, B);
    s.nerves.calls(left(0));
    return [s, p];
  };
  test("walks there at their own pace, stops before it, looks round and goes back", () => {
    const [s, p] = comes(8);
    run(s, 3 * STEP);
    expect(p.a - (A - 8)).toBeCloseTo(gets(3, 2.1), 9);
    expect(p.steps).toBeCloseTo(gets(3, 2.1), 9);
    // At every corner of their way a step ends, so after a while they are a bit behind that.
    run(s, 1);
    expect(p.a - (A - 8)).toBeLessThanOrEqual(gets(19, 2.1));
    expect(p.a - (A - 8)).toBeGreaterThan(gets(19, 2.1) * 0.9);
    expect([p.v, p.b]).toEqual([2.1, B]);
    expect(p.da).toBeGreaterThan(0.99);
    let there = 0;
    run(s, 4, (t) => {
      if (there || (p.nerve?.again ?? 0) >= 0) return;
      there = t;
      expect(A - p.a).toBeLessThan(1.6);
      expect(A - p.a).toBeGreaterThan(1.6 - 2.1 * STEP - 0.01);
      expect(p.nerve?.left).toBe(4 + p.look.dice * 2);
      expect(p.path).toEqual([]);
      expect(p.nerve?.again).toBe(-1);
    });
    expect(there).toBeGreaterThan(0);
    const at = p.a;
    p.da = 0;
    p.db = 1;
    run(s, 1);
    expect([p.a, p.v]).toEqual([at, 0]);
    expect(p.da).toBeGreaterThan(0.99);
    run(s, 16);
    expect(p.nerve).toBeUndefined();
    expect(Math.hypot(p.a - (A - 8), p.b - B)).toBeLessThan(0.45);
  });
  test("goes round a wall, and does not stop behind it", () => {
    // A wall with room past its end, right before what fell.
    const walls = [{ a0: A - 1, a1: A - 0.7, b0: 2, b1: SPLIT_END }];
    const [s, p] = comes(6, { walls });
    let most = 0;
    run(s, 9, () => {
      most = Math.max(most, Math.abs(p.b - B));
    });
    expect(most).toBeGreaterThan(3);
    expect(s.sees(p, left(0))).toBe(true);
    expect(Math.hypot(p.a - A, p.b - B)).toBeLessThan(1.6);
  });
  test("waits beside a shelf when it is in the middle of that, and too far to see what it was", () => {
    const shelf = { a0: A - 1.5, a1: A + 1.5, b0: B - 1.5, b1: B + 1.5 };
    const [s, p] = comes(7, { shelves: [shelf] });
    run(s, 6);
    const off = Math.hypot(p.a - A, p.b - B);
    expect(off).toBeGreaterThan(1.7);
    expect(off).toBeLessThan(3);
    expect(p.v).toBe(0);
    expect(p.nerve).toMatchObject({ does: "comes", again: 0, left: 14 - 6 });
  });
  test("stays where they are when there is no way", () => {
    const s = paperShop({ staff: 1, walls: closet(left(0)) });
    const p = put(who.staff(s)[0] as Person, A - 6, B);
    p.da = 0;
    s.nerves.calls(left(0));
    run(s, STEP);
    expect(p.nerve).toMatchObject({ again: -1, left: 14 - STEP });
    run(s, 1);
    expect([p.a, p.b]).toEqual([A - 6, B]);
    expect(p.da).toBeGreaterThan(0.99);
  });
});
/** Where a wall in the middle of the shop ends, before the back room. */
const SPLIT_END = 12.3;

describe("who goes after somebody", () => {
  /** With dice that always fall in the middle, so the time between two blows is exactly that of the weapon. */
  function fight(make: () => [Inside, Person], metres: number, threat = 0) {
    const [s, p] = make();
    vi.spyOn(s.rng, "next").mockReturnValue(0.5);
    const you = foe(left(metres), threat);
    return { s, p, you };
  }
  /** When each blow falls, in steps. */
  function blows(s: Inside, seconds: number): number[] {
    const out: number[] = [];
    run(s, seconds, (t) => {
      for (const _ of s.nerves.blows.splice(0)) out.push(Math.round(t / STEP));
    });
    return out;
  }
  const steps = (seconds: number) => Math.ceil(seconds / STEP - 1e-9);

  test("walks up to them, and hits once they are close enough", () => {
    const { s, p, you } = fight(() => guard(), 6);
    s.panic(left(6), "blow", you);
    run(s, 3 * STEP);
    expect(A - p.a).toBeCloseTo(gets(3, 3.9), 9);
    expect(p.steps).toBeCloseTo(gets(3, 3.9), 9);
    run(s, 2 * STEP);
    expect(p.v).toBe(3.9);
    let first = 0;
    run(s, 2, () => {
      if (!first && s.nerves.blows.length > 0) first = p.a - left(6).a;
    });
    // 0.85 of what the stick reaches, and no more than one step closer.
    expect(first).toBeLessThanOrEqual(1.7 * 0.85);
    expect(first).toBeGreaterThan(1.7 * 0.85 - 3.9 * STEP - 1e-6);
    expect([p.v, p.path]).toEqual([0, []]);
    expect(p.da).toBeLessThan(-0.99);
  });
  test("hits again when it is their turn, with the other hand", () => {
    const { s, p, you } = fight(() => one(FISTS), 1);
    s.nerves.hit(p, you);
    const wait = steps(0.5);
    const again = steps(0.9);
    expect(blows(s, 3).slice(0, 3)).toEqual([wait, wait + again, wait + again * 2]);
    expect(p.nerve?.side).toBe(-1);
    run(s, STEP);
    const { swung = 0, rests = 0 } = p.nerve ?? {};
    expect(swung).toBeLessThan(0.9 + STEP);
    expect(rests).toBeLessThan(0.9);
  });
  test("the dice make that a bit more or less", () => {
    for (const [dice, much] of [
      [0, 0.85],
      [1, 1.15],
    ] as const) {
      const { s, p, you } = fight(() => one(FISTS), 1);
      vi.spyOn(s.rng, "next").mockReturnValue(dice);
      s.nerves.hit(p, you);
      run(s, 0.5);
      expect(p.nerve?.rests, `dice: ${dice}`).toBeCloseTo(0.9 * much, 9);
      expect(p.nerve?.swung, `dice: ${dice}`).toBe(0);
    }
    // And they fall again for every blow.
    const { s, p, you } = fight(() => one(FISTS), 1);
    vi.spyOn(s.rng, "next").mockReturnValueOnce(0).mockReturnValueOnce(1);
    s.nerves.hit(p, you);
    const waits = [0.5, 0.9 * 0.85, 0.9 * 1.15].map(steps) as [number, number, number];
    expect(blows(s, 2.5).slice(0, 3)).toEqual([
      ...[waits[0], waits[0] + waits[1], waits[0] + waits[1] + waits[2]],
    ]);
  });
  test("guards take turns, and customers do not wait for each other", () => {
    for (const [what, least] of [
      ["blow", 0.95],
      ["shot", 0.7],
    ] as const) {
      const s = paperShop({ guards: 2 });
      vi.spyOn(s.rng, "next").mockReturnValue(0.5);
      who.guards(s).forEach((p, k) => {
        put(p, A, B + k * 0.5);
      });
      s.panic(left(1), what, foe(left(1)));
      const all = blows(s, 4);
      expect(all.length).toBeGreaterThan(3);
      const gaps = all.slice(1).map((t, k) => t - (all[k] as number));
      expect(Math.min(...gaps), what).toBe(steps(least));
      // The very first one waits for nobody.
      expect(all[0]).toBe(steps(what === "blow" ? 0.3 : 1));
    }
    const s = paperShop({ guests: 2 });
    vi.spyOn(s.rng, "next").mockReturnValue(0.5);
    for (const p of who.guests(s)) s.nerves.hit(put(p, A, B, FISTS), foe(left(1)));
    expect(blows(s, 1).slice(0, 2)).toEqual([steps(0.5), steps(0.5)]);
  });
  test("a guard and a customer do not wait for each other either", () => {
    /** When each of them hits, in steps. With `both` they do it side by side. */
    const times = (both: boolean) => {
      const out: Record<"guest" | "guard", number[]> = { guest: [], guard: [] };
      for (const only of both ? [null] : (["guest", "guard"] as const)) {
        const s = paperShop({ guests: 1, guards: 1 });
        vi.spyOn(s.rng, "next").mockReturnValue(0.5);
        const [g] = who.guards(s) as [Person];
        const [c] = who.guests(s) as [Person];
        put(g, A, B);
        put(c, A, B + 0.5, FISTS);
        if (only !== "guard") s.nerves.hit(c, foe(left(1)));
        if (only !== "guest") s.nerves.hit(g, foe(left(1)));
        run(s, 4, (t) => {
          for (const p of s.nerves.blows.splice(0)) out[p === g ? "guard" : "guest"].push(t);
        });
      }
      return out;
    };
    const alone = times(false);
    expect(alone.guard.length).toBeGreaterThan(2);
    expect(alone.guest.length).toBeGreaterThan(2);
    expect(times(true)).toEqual(alone);
  });
  test("with a gun they keep six metres, and never shoot through a wall", () => {
    const { s, p, you } = fight(() => one(GUN), 9, 2);
    s.nerves.hit(p, you);
    run(s, 2);
    expect(p.a - left(9).a).toBeLessThanOrEqual(6);
    expect(p.a - left(9).a).toBeGreaterThan(6 - 3.9 * STEP - 1e-6);
    const walls = [{ a0: A - 2, a1: A - 1.7, b0: 2, b1: SPLIT_END }];
    const other = fight(() => one(GUN, { walls }), 4, 2);
    other.s.nerves.hit(other.p, other.you);
    other.s.nerves.step(other.p, 1.5);
    expect(other.s.nerves.blows).toEqual([]);
    expect(other.p.path.length).toBeGreaterThan(3);
  });
  test("looks for another way every 0.4 seconds, right up to them", () => {
    const { s, p, you } = fight(() => guard(), 9);
    s.panic(left(9), "blow", you);
    const way = vi.spyOn(s, "way");
    const asked: number[] = [];
    run(s, 1, (t) => {
      if (way.mock.calls.length > asked.length) asked.push(Math.round(t / STEP));
    });
    expect(asked).toEqual([1, 1 + steps(0.4), 1 + 2 * steps(0.4)]);
    expect(p.path.at(-1)).toBe(you.at);
    // Round a wall too: what counts is what they see from the end of their way, and not from here.
    const walls = [{ a0: A - 2, a1: A - 1.7, b0: 2, b1: SPLIT_END }];
    const other = fight(() => guard("casino", { walls }), 9);
    other.s.nerves.hit(other.p, other.you);
    expect(other.s.sees(other.p, other.you.at as Point)).toBe(false);
    run(other.s, STEP);
    expect(other.p.path.at(-1)).toBe(other.you.at);
    // And when they would not see them from there, they do not go through what is in between.
    vi.spyOn(other.s, "sees").mockReturnValue(false);
    run(other.s, 0.5);
    expect(other.p.path.at(-1)).not.toBe(other.you.at);
  });
  test("gives up sooner when there is no way, and looks at them", () => {
    const at = left(9);
    const { s, p, you } = fight(() => guard("casino", { walls: closet(at) }), 9);
    s.nerves.hit(p, you);
    p.da = 0;
    run(s, 0.5);
    // Without a way they ask again in every step, and each time that costs twice the time until they would have.
    expect(p.nerve?.left).toBeCloseTo(12 - 0.5 - 8 * 0.8, 9);
    expect([p.a, p.b]).toEqual([A, B]);
    expect(p.da).toBeLessThan(-0.98);
  });
  test("a guard who sees them goes on, and a customer forgets it", () => {
    for (const [make, end] of [
      [() => guard(), 6],
      [() => one(FISTS), 1 - STEP],
    ] as const) {
      const { s, p, you } = fight(make, 6);
      s.nerves.hit(p, you);
      (p.nerve as { left: number }).left = 1;
      run(s, STEP);
      expect(p.nerve?.left).toBeCloseTo(end, 9);
    }
    // One who does not see them counts down.
    const { s, p, you } = fight(() => guard("casino", { walls: [across(A - 3)] }), 9);
    s.nerves.hit(p, you);
    (p.nerve as { left: number }).left = 3;
    run(s, STEP);
    expect(p.nerve?.left).toBeLessThan(3);
  });
  test("it is over once they are outside", () => {
    const { s, p, you } = fight(() => guard(), 5);
    s.panic(left(5), "blow", you);
    run(s, 0.5);
    you.at = null;
    run(s, STEP);
    expect(p.nerve?.left).toBe(0);
    run(s, STEP);
    expect(p.nerve).toBeUndefined();
    expect(p.goal).toBe(p.post);
  });
  test("who is no guard runs when they take something better in their hands", () => {
    const shy = lookLike((l) => temperOf(l) === "fights" && dares(l, 0) && !dares(l, 2));
    const { s, p, you } = fight(() => one(shy), 3);
    s.nerves.hit(p, you);
    run(s, 0.25);
    you.threat = 2;
    run(s, STEP);
    expect(p.nerve).toBeUndefined();
    expect(p.scare).toMatchObject({ at: you.at, haste: "runs" });
    const other = fight(() => guard(), 3);
    other.s.nerves.hit(other.p, other.you);
    other.you.threat = 2;
    run(other.s, STEP);
    expect(other.p.nerve?.does).toBe("fights");
  });
});
