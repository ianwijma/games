/**
 * Who notices something bad in a shop, and what each of them does then: run, keep still, look, come and see, or fight back, and with what
 * (decisions 560 to 563). On paper: see `testinside.ts`. As time goes on, and who goes after somebody: `trouble-after.test.ts`. In the shops
 * of a real city: `nerves.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Look } from "../people/look";
import { dares, reactionTo, type Trouble, temperOf, toolOf } from "../people/temper";
import type { Inside } from "./inside";
import type { Foe, Person } from "./person";
import { across, CANE, foe, isCalm, lookLike, type Plan, paperShop, put, who } from "./testinside";
import { A, B, fighter, guard, left, near, one, tempers } from "./testtrouble";

const away = (what: Trouble) => (l: Look) => reactionTo(l, what, false, 0);

/** Runs when it is right beside them, and only looks from further away. */
const JUMPY = lookLike((l) => near("blow")(l) === "runs" && away("blow")(l) === "looks");

const { FREEZES, STARES, FISTS, GUN } = tempers();
const FRESH = { swung: 9, again: 0, side: 1 };

describe("who notices it", () => {
  const REACH: readonly [Trouble, sees: number, hears: number, near: number | null][] = [
    ["blow", 7, 0, 5],
    ["gun", 11, 0, 6],
    ["shot", 36, 16, 9],
    ["kill", 12, 0, 8],
    // From an explosion everybody runs, near or not.
    ["blast", 60, 45, null],
  ];
  /** What they do about it, so many metres away. */
  const does = (what: Trouble, metres: number, plan: Plan = {}) => {
    const [s, p] = one(JUMPY, plan);
    s.panic(left(metres), what, foe(left(metres)));
    return p.scare ? "runs" : (p.nerve?.does ?? "nothing");
  };
  test.each(REACH)("of a %s from %d metres when they see it", (what, sees) => {
    expect(does(what, sees - 0.02)).not.toBe("nothing");
    expect(does(what, sees + 0.02)).toBe("nothing");
  });
  test.each(REACH)("of a %s, seen from %d metres, from %d through a wall", (what, _, hears) => {
    if (hears === 0) {
      expect(does(what, 0.6, { walls: [across(A - 0.5)] })).toBe("nothing");
      return;
    }
    const walls = [across(A - 5)];
    expect(does(what, hears - 0.02, { walls })).not.toBe("nothing");
    expect(does(what, hears + 0.02, { walls })).toBe("nothing");
  });
  test("through a window they see it", () => {
    expect(does("blow", 4, { walls: [across(A - 2, "1")] })).toBe("runs");
    expect(does("blow", 4, { walls: [across(A - 2)] })).toBe("nothing");
  });
  test.each(REACH)("a %s right beside them is something else", (what, _, __, close) => {
    if (close === null) return expect(does(what, 50)).toBe("runs");
    expect(does(what, close - 0.02)).toBe("runs");
    expect(does(what, close + 0.02)).toBe("looks");
  });
});

describe("what a customer does", () => {
  test("keeps still for a while, and drops what they were up to", () => {
    const [s, p] = one(FREEZES);
    Object.assign(p, { path: [{ a: 1, b: 1 }], v: 1, pose: "sit" });
    s.panic(left(2), "shot", foe(left(2)));
    expect(p.pose).toBeUndefined();
    const at = left(2);
    const rest = { foe: null, tool: "fists", rests: 0, ...FRESH };
    expect(p.nerve).toEqual({ does: "freezes", left: 4 + p.look.dice * 5, at, ...rest });
    expect([p.path, p.v]).toEqual([[], 0]);
    expect(p.nerve?.at).not.toBe(at);
  });
  test("only looks, and goes on with what they did", () => {
    const [s, p] = one(STARES);
    const path = [{ a: 70, b: B }];
    Object.assign(p, { path, v: 1 });
    s.panic(left(2), "blow");
    expect(p.nerve).toMatchObject({ does: "looks", left: 2.5 + p.look.dice * 2.5, at: left(2) });
    expect(p.path).toBe(path);
    expect(p.v).toBe(0);
  });
  test("fights when they have something good enough, with what they have", () => {
    for (const [look, rests] of [
      [GUN, 0.5 + 0.7],
      [fighter("bat"), 0.5],
    ] as const) {
      const [s, p] = one(look);
      const you = foe(left(3), 2);
      Object.assign(p, { path: [left(1)], rush: 0, v: 1, pose: "sit" });
      s.panic(left(3), "shot", you);
      expect(p.pose).toBeUndefined();
      const how = { does: "fights", left: 9 + look.dice * 6, foe: you, tool: toolOf(look), rests };
      expect(p.nerve).toEqual({ ...how, at: null, ...FRESH });
      expect([p.path, p.v, p.rush, p.wait]).toEqual([[], 0, 0, 1]);
    }
  });
  test("runs when nobody gets at who did it from in here", () => {
    const [s, p] = one(GUN);
    s.panic(left(3), "shot", foe(null, 2));
    expect(p.nerve).toBeUndefined();
    expect(p.scare).toBeDefined();
  });
  test("is too angry already for anything else", () => {
    const [s, p] = one(GUN);
    s.panic(left(3), "shot", foe(left(3), 2));
    const { nerve } = p;
    // Without anybody to fight this one would run.
    s.panic(left(3), "shot", foe(null, 2));
    expect(p.nerve).toBe(nerve);
    expect(p.scare).toBeUndefined();
  });
  test("runs or hides already: then it is about that", () => {
    for (const busy of [
      { hides: 3, rush: 0 },
      { rush: 0.5 },
      { exit: { door: 0, haste: "walks" } },
    ]) {
      const [s, p] = one(STARES);
      Object.assign(p, busy);
      s.panic(left(5), "shot");
      expect(p.nerve, JSON.stringify(busy)).toBeUndefined();
      expect(p.hides === 22 || p.scare !== undefined, JSON.stringify(busy)).toBe(true);
    }
    // But only of what they notice.
    const [s, p] = one(STARES);
    p.hides = 3;
    s.panic(left(37), "shot");
    expect(p.hides).toBe(3);
  });
});

describe("who comes to look", () => {
  /** Two who work there, so many metres from where something falls. Which of them comes, if anybody. */
  function comes(
    first: number,
    second: number,
    more: (s: Inside, all: Person[]) => void = () => {},
  ) {
    const s = paperShop({ staff: 2, guards: 1 });
    const [p, q] = who.staff(s) as [Person, Person];
    const [g] = who.guards(s) as [Person];
    put(p, A - first, B);
    put(q, A - second, B);
    put(g, 2, B);
    more(s, [p, q, g]);
    s.nerves.calls(left(0));
    return [p, q, g].findIndex((o) => o.nerve?.does === "comes");
  }
  test("is the closest one of who works there, within 16 metres", () => {
    expect(comes(9, 8)).toBe(1);
    expect(comes(8, 9)).toBe(0);
    expect(comes(15.98, 30)).toBe(0);
    expect(comes(16.02, 30)).toBe(-1);
  });
  test("is a guard when there is one, also from further away", () => {
    expect(comes(3, 4, (_, [, , g]) => put(g as Person, A - 12, B))).toBe(2);
  });
  test("is nobody who lies there, hides, is on their way out or cannot leave their place", () => {
    for (const not of [
      ...[{ gone: true }, { down: 1 }, { up: 1 }, { hides: 1 }, { rush: 1 }, { stays: true }],
      ...[{ exit: { door: 0, haste: "walks" } }, { guard: "bank" }, { nerve: { does: "looks" } }],
    ]) {
      const says = JSON.stringify(not);
      expect(
        comes(3, 9, (_, [p]) => Object.assign(p as Person, not)),
        says,
      ).toBe(1);
    }
  });
  test("is nobody when somebody is there already, or a guard has it in hand", () => {
    expect(
      comes(3, 9, (_, [, q]) => Object.assign(q as Person, { nerve: { does: "comes" } })),
    ).toBe(1);
    const fights = { nerve: { does: "fights" } };
    expect(comes(3, 9, (_, [, , g]) => Object.assign(g as Person, fights))).toBe(-1);
    // Who works there and is angry has nothing in hand.
    expect(comes(3, 9, (_, [, q]) => Object.assign(q as Person, fights))).toBe(0);
  });
  test("drops what they did, for 14 seconds at most", () => {
    const s = paperShop({ staff: 1, guests: 1 });
    const [p] = who.staff(s) as [Person];
    put(p, A - 9, B);
    p.path = [{ a: 1, b: 1 }];
    // A customer never comes, however close.
    put(who.guests(s)[0] as Person, A - 7.5, B, STARES);
    s.panic(left(0), "blow");
    expect(p.nerve).toMatchObject({ does: "comes", left: 14, at: left(0) });
    expect(p.path).toEqual([]);
  });
});

describe("a guard of a casino", () => {
  test("comes with a stick for what they see within 18 metres", () => {
    const [s, p] = guard();
    const you = foe(left(17.98));
    s.panic(left(17.98), "blow", you);
    const how = { does: "fights", left: 12, foe: you, tool: "bat", rests: 0.3 };
    expect(p.nerve).toEqual({ ...how, at: null, ...FRESH });
    const [t, q] = guard();
    t.panic(left(18.02), "blow", foe(left(18.02)));
    expect(q.nerve).toBeUndefined();
    const [u, r] = guard("casino", { walls: [across(A - 3)] });
    u.panic(left(6), "kill", foe(left(6)));
    expect(r.nerve).toBeUndefined();
  });
  test("takes a gun for a shot within 70 metres, also through a wall", () => {
    const walls = [across(A - 3)];
    for (const [metres, tool] of [
      [69.98, "pistol"],
      [70.02, undefined],
    ] as const) {
      const [s, p] = guard("casino", { walls });
      s.panic(left(metres), "shot", foe(left(metres)));
      expect(p.nerve?.tool).toBe(tool);
      if (tool) expect(p.nerve?.rests).toBeCloseTo(0.3 + 0.7, 9);
    }
  });
  test("takes one when somebody is dead or something explodes, and not for a gun that is only shown", () => {
    for (const what of ["kill", "blast"] as const) {
      const [s, p] = guard();
      s.panic(left(5), what, foe(left(5)));
      expect(p.nerve?.tool, what).toBe("pistol");
    }
    const [s, p] = guard();
    s.panic(left(5), "gun", foe(left(5)));
    expect(p.nerve).toBeUndefined();
  });
  test("looks for a moment when nobody knows who did it, but not while they fight", () => {
    for (const by of [null, foe(null)]) {
      const [s, p] = guard();
      s.panic(left(5), "blow", by);
      expect(p.nerve).toMatchObject({ does: "looks", left: 3, at: left(5) });
    }
    const [s, p] = guard();
    s.panic(left(5), "blow", foe(left(5)));
    const { nerve } = p;
    s.panic(left(5), "blow");
    expect(p.nerve).toBe(nerve);
  });
  test("keeps the gun once it is out, and needs a moment to take it", () => {
    const [s, p] = guard();
    const [one, two] = [foe(left(5)), foe(left(4))];
    s.panic(left(5), "blow", one);
    Object.assign(p.nerve as object, { rests: 0, left: 1 });
    s.panic(left(5), "blow", one);
    // The same stick: no moment, but it begins again.
    expect(p.nerve).toMatchObject({ tool: "bat", rests: 0, left: 12 });
    s.panic(left(4), "shot", two);
    expect(p.nerve).toMatchObject({ tool: "pistol", rests: 0.7, foe: two });
    Object.assign(p.nerve as object, { left: 20 });
    s.panic(left(5), "blow", one);
    expect(p.nerve).toMatchObject({ tool: "pistol", left: 20, foe: one });
  });
  test("does nothing when they lie there or are not in", () => {
    for (const not of [{ down: 0.5 }, { gone: true }]) {
      const [s, p] = guard();
      Object.assign(p, not);
      s.nerves.runsFrom(p, { what: "shot", at: left(5), foe: foe(left(5)), haste: "runs" }, false);
      expect(p.nerve).toBeUndefined();
    }
  });
});

describe("a guard of a bank", () => {
  test("only minds a shot, and then only when they know who it was", () => {
    for (const what of ["blow", "gun", "kill", "blast"] as const) {
      const [s, p] = guard("bank");
      s.panic(left(3), what, foe(left(3)));
      expect(isCalm(p), what).toBe(true);
    }
    const [s, p] = guard("bank");
    s.panic(left(3), "shot");
    expect(isCalm(p)).toBe(true);
    s.panic(left(3), "shot", foe(left(3)));
    expect(p.nerve?.tool).toBe("pistol");
  });
  test("joins in when the police shoot", () => {
    const s = paperShop({ hall: { guards: 3 }, guards: 1, guests: 1 });
    const [up, down, gone, casino] = who.guards(s) as Person[];
    Object.assign(down as Person, { down: 0.5 });
    Object.assign(gone as Person, { gone: true });
    const you = foe(left(3));
    s.nerves.joins(you);
    expect(up?.nerve).toMatchObject({ tool: "pistol", foe: you, left: 12 });
    expect(up?.nerve?.rests).toBeCloseTo(1, 9);
    for (const p of [down, gone, casino, ...who.guests(s)]) expect(p?.nerve).toBeUndefined();
  });
});

describe("who was hit themselves", () => {
  const hit = (p: Person, s: Inside, by: Foe | null) => s.nerves.hit(p, by);
  test("runs when nobody is there to hit back, and a guard stays", () => {
    for (const by of [null, foe(null)]) {
      const [s, p] = one(FISTS);
      expect(hit(p, s, by)).toBe(true);
      const [t, g] = guard();
      expect(hit(g, t, by)).toBe(false);
      expect([p.nerve, g.nerve]).toEqual([undefined, undefined]);
    }
  });
  test("a guard always hits back, with a stick, or with the gun they have out", () => {
    const [s, g] = guard("bank");
    expect(hit(g, s, foe(left(1), 2))).toBe(false);
    expect(g.nerve).toMatchObject({ does: "fights", tool: "bat", rests: 0.4, left: 12 });
    hit(g, s, foe(left(1)));
    expect(g.nerve?.tool).toBe("bat");
    (g.nerve as { tool: string }).tool = "pistol";
    hit(g, s, foe(left(1)));
    expect(g.nerve?.tool).toBe("pistol");
    // A gun from before that they only look with counts for nothing.
    Object.assign(g.nerve as object, { does: "looks" });
    hit(g, s, foe(left(1)));
    expect(g.nerve?.tool).toBe("bat");
  });
  test("stares, runs, or hits back, as they are", () => {
    const [s, p] = one(STARES);
    expect(hit(p, s, foe(left(1)))).toBe(false);
    expect(p.nerve).toMatchObject({ does: "looks", at: left(1), left: 3 + p.look.dice * 3 });
    const [t, q] = one(JUMPY);
    expect([hit(q, t, foe(left(1))), q.nerve]).toEqual([true, undefined]);
    const [u, r] = one(FISTS);
    expect(hit(r, u, foe(left(1)))).toBe(false);
    expect(r.nerve).toMatchObject({ does: "fights", tool: "fists", rests: 0.5 });
  });
  test("runs from something better than they have, and with a cane", () => {
    const shy = lookLike((l) => temperOf(l) === "fights" && dares(l, 0) && !dares(l, 2));
    const [s, p] = one(shy);
    expect([hit(p, s, foe(left(1), 2)), p.nerve]).toEqual([true, undefined]);
    const [t, q] = one(lookLike((l) => temperOf(l) === "fights", CANE));
    expect([hit(q, t, foe(left(1))), q.nerve]).toEqual([true, undefined]);
  });
});
