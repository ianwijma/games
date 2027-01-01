/**
 * How who is in a shop and whoever plays get along: pushed out of what stands there, back to work, out of a seat, and looked at. And what is
 * asked again each time, because it can be something else by then: what still stands, a lock, and an alarm after the clock jumped. On paper:
 * see `testinside.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { Look } from "../people/look";
import { dares, reactionTo, temperOf, toolOf } from "../people/temper";
import type { Inside } from "./inside";
import type { Person } from "./person";
import type { Lock } from "./roomparts";
import type { Point } from "./spots";
import {
  across,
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
  thing,
  who,
  works,
} from "./testinside";

const [A, B] = [50, 6.3];
const left = (metres: number): Point => ({ a: A - metres, b: B });
/** One who works there, on that spot. */
function clerk(look?: Look, plan: Plan = {}): [Inside, Person] {
  const s = paperShop({ staff: 1, ...plan });
  return [s, put(who.staff(s)[0] as Person, A, B, look)];
}

describe("whoever plays is pushed", () => {
  test("out of what stands there, until it breaks", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken, things: [thing("oven", 40, 6)] });
    const oven = s.pieces.find((p) => !p.wall);
    const at = { a: 40, b: 6.6 };
    // 6 centimetres of its edge do not count, and they are 30 wide to each side.
    expect(s.push(at, 0.3)).toEqual({ a: 40, b: expect.closeTo(6.74, 9) });
    taken.add(oven?.key as string);
    expect(s.push(at, 0.3)).toEqual(at);
    taken.delete(oven?.key as string);
    expect(s.push(at, 0.3).b).toBeCloseTo(6.74, 9);
  });
  test("out of a locked door, until somebody opens it", () => {
    const lock: Lock = {
      ...{ number: 7, open: false, a0: 40, a1: 41, b0: 5, b1: 5.2 },
      before: { a: 40.5, b: 5.6, da: 0, db: -1 },
    };
    const s = paperShop({ hall: { more: { locks: [lock] } } });
    const at = { a: 40.5, b: 5.4 };
    expect(s.push(at, 0.3)).toEqual({ a: 40.5, b: expect.closeTo(5.5, 9) });
    s.opened.set(7, "key");
    expect(s.push(at, 0.3)).toEqual(at);
    s.opened.delete(7);
    expect(s.push(at, 0.3).b).toBeCloseTo(5.5, 9);
  });
});

describe("an alarm", () => {
  const RUNS = lookLike((l) => reactionTo(l, "shot", true, null) === "runs");
  /** Somebody shoots while the one who works there is out. Then the clock goes on by so many seconds in one step. */
  const jumps = (seconds: number, before = 0) => {
    const [s, p] = clerk(RUNS);
    vi.spyOn(s.rng, "next").mockReturnValue(0.5);
    Object.assign(p, { gone: true, a: -999, b: -999, back: 1e9 });
    s.panic(left(5), "shot", null, "runs");
    expect(isCalm(p)).toBe(true);
    run(s, before);
    s.step(STEP, null, nowIn(s) + seconds, HOUR);
    return p;
  };
  test("is heard once more by who is only there after the clock jumped", () => {
    const p = jumps(4);
    expect([p.gone, p.a, p.b]).toEqual([false, A, B]);
    expect(p.scare).toMatchObject({ at: left(5), haste: "runs", fire: false });
  });
  test("is over when the clock went on as always", () => {
    expect(jumps(1).gone).toBe(true);
    // They are back by the clock of much later, and nobody tells them any more.
    const p = jumps(4, STEP);
    expect(p.gone).toBe(false);
    expect(isCalm(p)).toBe(true);
  });
});

describe("who works there goes back to their place", () => {
  /** They stand four metres from it, and nobody finds a way. */
  const back = (plan: Plan = {}) => {
    const [s, p] = clerk(undefined, plan);
    Object.assign(p, { ...left(4), wait: 0 });
    vi.spyOn(s, "way").mockReturnValue(null);
    run(s, STEP);
    return { s, p, path: p.path.length };
  };
  test("straight, when there is no way and nothing in between", () => {
    const { s, p, path } = back();
    expect(path).toBe(2);
    expect(p.path.at(-1)).toBe(p.post);
    run(s, 6);
    expect(Math.hypot(p.a - A, p.b - B)).toBeLessThan(0.2);
  });
  test("but never through a wall or a window", () => {
    for (const glass of [undefined, "1"]) {
      const { s, p, path } = back({ walls: [across(A - 2, glass)] });
      expect(path, `glass: ${glass}`).toBe(0);
      run(s, 6);
      expect(p.a, `glass: ${glass}`).toBe(A - 4);
    }
  });
});

describe("what nobody says", () => {
  const FISTS = lookLike(
    (l) => temperOf(l) === "fights" && toolOf(l) === "fists" && dares(l, 0) && dares(l, 1),
  );
  const two = (): [Inside, Person, Person] => {
    const s = paperShop({ guests: 2 });
    const [p, q] = who.guests(s) as [Person, Person];
    return [s, put(p, A, B, FISTS), put(q, A + 2, B)];
  };
  test("is a shot, that nobody knows who fired, and then somebody calls the police", () => {
    const [s, p] = two();
    const hears = vi.spyOn(s.nerves, "runsFrom");
    s.panic(left(2));
    expect(hears.mock.calls[0]).toEqual([
      p,
      { what: "shot", at: left(2), foe: null, haste: "calls" },
      false,
    ]);
  });
  test("is a blow of somebody that nobody knows", () => {
    const [s, p, q] = two();
    const [hit, hears] = [vi.spyOn(s.nerves, "hit"), vi.spyOn(s.nerves, "runsFrom")];
    s.stagger(0, 1, 0);
    expect(hit.mock.calls).toEqual([[p, null]]);
    s.floor(0, 1, 0, false, false);
    expect(p.grudge).toBeNull();
    for (const [what, { foe: by }] of hears.mock.calls) {
      expect([what, by]).toEqual([q, null]);
    }
    expect(hears).toHaveBeenCalledTimes(2);
  });
  test("is a gun of somebody that nobody knows", () => {
    const s = paperShop({ staff: 1, guests: 1 });
    const p = put(who.staff(s)[0] as Person, A, B);
    const q = put(who.guests(s)[0] as Person, A + 2, B);
    const hears = vi.spyOn(s.nerves, "runsFrom");
    s.handsUp(p, left(2), 1);
    const gun = { what: "gun", at: left(2), foe: null, haste: "runs" };
    expect(hears.mock.calls).toEqual([[q, gun, false]]);
  });
  test("and who was floored twice minds the last one who did it", () => {
    const [s, p] = two();
    const [one, other] = [foe(left(1)), foe(left(1.1))];
    for (const by of [one, other]) {
      s.floor(0, 0, 0, false, false, by);
      // At once, and not in the next step.
      expect(p.grudge).toBe(by);
      p.down = STEP;
      run(s, STEP);
      expect(p.nerve).toMatchObject({ does: "fights" });
      expect(p.nerve?.foe).toBe(by);
    }
  });
});

describe("whoever plays takes a seat", () => {
  test("and who sat there steps back and looks for something else", () => {
    const s = paperShop({ guests: 4, staff: 1, hall: { crew: [works("clerk", A, B)] } });
    const [sits, near, away, lies] = who.guests(s) as [Person, Person, Person, Person];
    put(sits, A, B);
    put(near, A + 0.3, B + 0.39);
    put(away, A + 0.3, B + 0.41);
    Object.assign(put(lies, A, B), { down: 0.5 });
    // Who works there stays, also right on that spot.
    put(who.staff(s)[0] as Person, A, B);
    const at = (p: Person) => [p.a, p.b];
    const others = s.people.filter((p) => !p.place || p === away || p === lies);
    const were = others.map(at);
    const path = [left(1)];
    Object.assign(sits, { path, wait: 5 });
    s.clear({ a: A, b: B, da: 0.6, db: 0.8 });
    for (const p of [sits, near]) {
      expect(at(p)).toEqual([expect.closeTo(A - 0.45, 9), expect.closeTo(B - 0.6, 9)]);
      expect([p.wait, p.path]).toEqual([0, []]);
      expect(s.room.spots).toContain(p.goal);
    }
    expect(others.map(at)).toEqual(were);
  });
});

describe("somebody they do not trust", () => {
  test("is looked at by the closest one, then by all around, and then by nobody", () => {
    const s = paperShop({ staff: 4, guests: 1 });
    const [near, next, away, lies] = who.staff(s) as [Person, Person, Person, Person];
    put(who.guests(s)[0] as Person, A, B + 0.5);
    put(next, A, B + 4);
    put(near, A + 3, B);
    put(away, A + 7.01, B);
    Object.assign(put(lies, A, B + 1), { down: 0.5 });
    const all = [near, next, away, lies];
    const posts = all.map((p) => p.post);
    /** Who of them looks there, and not where they always look. */
    const look = (nerves: 0 | 1 | 2) => {
      s.stares(nerves, { a: A, b: B });
      return all.map((p) => p.goal !== p.post);
    };
    expect(look(0)).toEqual([false, false, false, false]);
    expect(look(1)).toEqual([true, false, false, false]);
    expect(near.goal).toEqual({ a: A + 3, b: B, da: -1, db: 0 });
    expect(look(2)).toEqual([true, true, false, false]);
    expect(next.goal).toEqual({ a: A, b: B + 4, da: 0, db: -1 });
    // Somebody else is the closest now: the first one goes on with their work.
    Object.assign(near, { a: A + 6 });
    expect(look(1)).toEqual([false, true, false, false]);
    expect(look(0)).toEqual([false, false, false, false]);
    expect(all.map((p) => p.post)).toEqual(posts);
  });
});
