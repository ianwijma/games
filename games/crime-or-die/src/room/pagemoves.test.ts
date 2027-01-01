/**
 * Where a page shows everything between two messages: the traffic, trams and buses, people and loose cars. It hears of them 15 times a
 * second and draws them 60 times, so nearly every picture lies in between, or a bit past the last one.
 *
 * It asks what is in a picture, and not who put it there. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { giveHeft, tiltOf } from "../drive/heft";
import { FLEET, HITCH, type Rgb } from "../drive/vehicles";
import { hashText } from "../map/num";
import { withQuays } from "../map/quays";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import { curve, mix, mixTurn } from "../play/track";
import type { Service } from "../traffic/body";
import { body, car, carLook, folkLook, HERE, near, pierCity, quiet, walker } from "./testnear";
import { Page } from "./testroom";
import { type Near, type NearBody, type NearCar, type NearWalker, packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const numberOf = (name: string) => FLEET.findIndex((v) => v.name === name);

/** The page of somebody out at sea at 100 seconds, that hears exactly what a test says. */
function open(first: Partial<Near> = {}) {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet(first)).text, "", []);
  const { mirror, me, flow } = page;
  const shows = (now: number) =>
    flow.advance(now, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  shows(100);
  const hears = (t: number, more: Partial<Near> = {}) => mirror.hear(t, quiet(more));
  const numbered = (id: number) => must(mirror.numbered(id));
  const knows = (c: Loose) => must(mirror.cars.get(c));
  return { mirror, me, flow, shows, hears, numbered, knows };
}

const PAINT: Rgb = [9, 8, 7];
const look = (vehicle: number, trailer: "logs" | null = null) => ({
  ...{ vehicle, colour: PAINT, dice: 0.3, trailer },
});

describe("something in the traffic", () => {
  const cab = (more: Partial<NearBody>) => body(1, { look: look(numberOf("cab")), ...more });
  const A = { ...near(0, 0), dir: 0.2, tail: 0.2, v: 4, h: 0, braking: true };
  const B = { ...near(9, 5), dir: 1.4, tail: 1.4, v: 12, h: -2, siren: true };
  /** Two messages, half a second apart. */
  const between = (now: number, a: Partial<NearBody> = A, b: Partial<NearBody> = B) => {
    const own = open();
    own.hears(101, { bodies: [cab(a)] });
    own.hears(101.5, { bodies: [cab(b)] });
    own.shows(now);
    return must(own.flow.bodies[0]);
  };
  const way = (o: { dir: number; v: number }) => [Math.cos(o.dir) * o.v, Math.sin(o.dir) * o.v];

  test("goes round the bend between two messages, as fast as it does at both", () => {
    const p = between(101.2);
    const [[ax, ay], [bx, by]] = [way(A), way(B)] as [[number, number], [number, number]];
    expect(p.x).toBeCloseTo(curve(A.x, ax, B.x, bx, 0.4, 0.5), 6);
    expect(p.y).toBeCloseTo(curve(A.y, ay, B.y, by, 0.4, 0.5), 6);
    const dir = mixTurn(A.dir, B.dir, 0.4);
    expect([p.dx, p.dy]).toEqual([
      expect.closeTo(Math.cos(dir), 6),
      expect.closeTo(Math.sin(dir), 6),
    ]);
    expect(p.h).toBeCloseTo(-0.8, 6);
    // Of these the last word counts.
    expect(p).toMatchObject({ v: 12, braking: false, stop: 0, s: 0, was: 0 });
    expect(between(101.2, B, A)).toMatchObject({ v: 4, braking: true, stop: null });
  });

  test("past the last message it goes straight on, for at most twice as long as that took", () => {
    const [bx, by] = way(B) as [number, number];
    const past = (now: number, seconds: number) => {
      const p = between(now);
      expect(p.x).toBeCloseTo(B.x + bx * seconds, 6);
      expect(p.y).toBeCloseTo(B.y + by * seconds, 6);
      expect([p.dx, p.dy, p.h]).toEqual([
        expect.closeTo(Math.cos(B.dir), 6),
        expect.closeTo(Math.sin(B.dir), 6),
        -2,
      ]);
      // What hangs behind it does not turn any further either.
      expect((p as unknown as { tail: number }).tail).toBeCloseTo(B.tail, 6);
    };
    past(102, 0.5);
    past(102.5, 1);
    past(103.5, 1);
  });

  test("a trailer follows its lorry round the bend, and its middle is that of the whole", () => {
    const own = open();
    const goliard = numberOf("goliard");
    const lorry = (more: Partial<NearBody>) => body(1, { look: look(goliard, "logs"), ...more });
    own.hears(101, { bodies: [lorry({ ...A, tail: 0 })] });
    own.hears(102, { bodies: [lorry({ ...A, dir: 0.2, tail: 0.6 })] });
    own.shows(101.5);
    const [p] = own.flow.bodies;
    const front = 16.5 / 2 - must(FLEET[goliard]).long / 2;
    const f = { x: A.x, y: A.y };
    f.x = curve(A.x, Math.cos(0.2) * 4, A.x, Math.cos(0.2) * 4, 0.5, 1);
    f.y = curve(A.y, Math.sin(0.2) * 4, A.y, Math.sin(0.2) * 4, 0.5, 1);
    // From the lorry back to where the trailer hangs on it, and from there along the trailer.
    const joint = { x: f.x - Math.cos(0.2) * HITCH.behind, y: f.y - Math.sin(0.2) * HITCH.behind };
    const back = front - HITCH.behind;
    expect(back).toBeGreaterThan(1);
    expect(p?.x).toBeCloseTo(joint.x - Math.cos(0.3) * back, 6);
    expect(p?.y).toBeCloseTo(joint.y - Math.sin(0.3) * back, 6);
    // The lorry itself is straight.
    const nose = p?.locate(front + 2, { x: 0, y: 0 });
    expect(nose?.x).toBeCloseTo(f.x + Math.cos(0.2) * 2, 6);
    expect(nose?.y).toBeCloseTo(f.y + Math.sin(0.2) * 2, 6);
    expect(p?.highAt(3)).toBe(0);
  });

  test("how big it is follows from what it is", () => {
    const sizes = [numberOf("cab"), numberOf("citybus"), numberOf("goliard")].map((vehicle) => {
      const own = open({ bodies: [body(1, { look: look(vehicle) })] });
      const { kind, long, wide, dice, colour } = must(own.flow.bodies[0]);
      expect(long).toBe(must(FLEET[vehicle]).long);
      expect(wide).toBe(Math.min(2.6, must(FLEET[vehicle]).wide));
      expect([Math.round(dice * 10) / 10, colour]).toEqual([0.3, PAINT]);
      return kind;
    });
    // A lorry with nothing behind it is not that long.
    expect(sizes).toEqual(["car", "heavy", "car"]);
  });

  test("it is gone when the last message before that moment did not say it", () => {
    const own = open();
    own.hears(101, { bodies: [cab(A)] });
    own.hears(102);
    const there = [101, 101.9, 102].map((now) => {
      own.shows(now);
      return own.flow.bodies.length;
    });
    expect(there).toEqual([1, 1, 0]);
    // When it comes back nobody knows any more what it looks like, until the town says it again.
    own.hears(103, { bodies: [cab({ ...A, look: null })] });
    own.shows(103);
    expect(own.flow.bodies).toEqual([]);
  });
});

describe("a tram or a bus", () => {
  /** Straight to the east, and another way back: to the north and the west. */
  const LINE = {
    ...{ id: 4, kind: "tram", long: 30, wide: 2.4, count: 3, round: 100, phases: [] },
    legs: [
      { long: 500, ring: false, spot: (s: number) => [HERE.x + s, HERE.y + 9] },
      { long: 500, ring: false, spot: (s: number) => [HERE.x + 500 - s * 0.6, HERE.y - s * 0.8] },
    ],
    ...{ timeOf: () => 0, place: () => null, colour: [1, 2, 3] },
  } as unknown as Service;
  type At = { leg?: number; at: number };
  function rides(now: number, a: At, b: At) {
    const own = open();
    (own.flow.timetable as Map<number, Service>).set(4, LINE);
    const tram = ({ leg = 0, at }: At) => ({
      bodies: [body(3, { line: { service: 4, number: 2, leg, at }, dir: 2, h: 0 })],
    });
    own.hears(101, tram(a));
    own.hears(102, tram(b));
    own.shows(now);
    return { p: must(own.flow.bodies[0]), flow: own.flow };
  }

  test("keeps to its line between two messages, and a bit past the last", () => {
    const { p, flow } = rides(101.5, { at: 30 }, { at: 50 });
    expect(p).toMatchObject({ s: 40, was: 40, leg: 0, number: 2, dx: 1, dy: 0 });
    expect([p.x, p.y]).toEqual([expect.closeTo(HERE.x + 40, 6), expect.closeTo(HERE.y + 9, 6)]);
    expect(p).toMatchObject({ kind: "tram", long: 30, wide: 2.4, colour: [1, 2, 3] });
    expect([flow.riding(4, 2), flow.riding(4, 1)]).toEqual([{ leg: 0, at: 40 }, null]);
    expect(rides(103, { at: 30 }, { at: 50 }).p.s).toBe(70);
    expect(rides(110, { at: 30 }, { at: 50 }).p.s).toBe(90);
  });

  test("on its way back it looks the other way", () => {
    const { p } = rides(101.5, { leg: 1, at: 30 }, { leg: 1, at: 50 });
    expect(p).toMatchObject({ s: 40, leg: 1 });
    expect([p.dx, p.dy]).toEqual([expect.closeTo(-0.6, 6), expect.closeTo(-0.8, 6)]);
    expect([p.x, p.y]).toEqual([expect.closeTo(HERE.x + 476, 6), expect.closeTo(HERE.y - 32, 6)]);
  });

  test("one that somebody drives off with goes on from there", () => {
    const own = open();
    (own.flow.timetable as Map<number, Service>).set(4, LINE);
    own.hears(101, { bodies: [body(3, { line: { service: 4, number: 2, leg: 0, at: 40 } })] });
    own.shows(101);
    own.hears(102, { cars: [car(7, { look: carLook({ was: hashText("b:3") }) })] });
    expect(own.numbered(7)).toMatchObject({ x: HERE.x + 40, y: HERE.y + 9, dir: 0 });
  });

  test("where the line begins again it does not go all the way back", () => {
    expect(rides(101.5, { at: 0 }, { at: 59 }).p.s).toBe(29.5);
    for (const at of [60, 61]) expect(rides(101.5, { at: 0 }, { at }).p.s).toBe(at);
    expect(rides(101.5, { at: 495 }, { at: 5 }).p.s).toBe(5);
    expect(rides(101.5, { leg: 0, at: 30 }, { leg: 1, at: 50 }).p).toMatchObject({ s: 50, leg: 1 });
  });

  test("one that is gone is not to be ridden any more", () => {
    const own = open();
    (own.flow.timetable as Map<number, Service>).set(4, LINE);
    own.hears(101, { bodies: [body(3, { line: { service: 4, number: 2, leg: 0, at: 5 } })] });
    own.shows(101);
    expect(own.flow.riding(4, 2)).not.toBeNull();
    own.hears(102);
    own.shows(102);
    expect(own.flow.riding(4, 2)).toBeNull();
  });
});

describe("somebody on the street", () => {
  const looks = { look: folkLook(FOLK[0] as Kind), hangs: false };
  const A = { ...near(0, 0), z: 1, low: 0, dir: 0.2, v: 1, look: looks };
  const B = { ...near(4, -2), z: 2, low: -1, dir: 1.2, v: 2, look: looks };
  function walks(a: Partial<NearWalker> = {}, b: Partial<NearWalker> = {}) {
    const own = open();
    own.hears(101, { walkers: [walker(3, { ...A, ...a })] });
    own.shows(101);
    const w = must(own.flow.people.walkers[0]);
    own.hears(101.5, { walkers: [walker(3, { ...B, ...b })] });
    return { ...own, w };
  }

  test("goes in a straight line, and past the last message for as long as that took", () => {
    const { shows, w } = walks();
    shows(101.1);
    expect(w.x).toBeCloseTo(HERE.x + 0.8, 6);
    expect(w.y).toBeCloseTo(HERE.y - 0.4, 6);
    expect([w.z, w.low]).toEqual([expect.closeTo(1.2, 6), expect.closeTo(-0.2, 6)]);
    expect([w.px, w.py, w.pz]).toEqual([w.x, w.y, w.z]);
    // Their ragdoll goes along at that speed.
    expect([w.vx, w.vy]).toEqual([expect.closeTo(8, 6), expect.closeTo(-4, 6)]);
    expect(Math.atan2(w.dy, w.dx)).toBeCloseTo(0.4, 6);
    expect(w.v).toBe(2);
    shows(101.75);
    expect([w.x, w.z, w.low]).toEqual([expect.closeTo(HERE.x + 6, 6), 2, -1]);
    expect(Math.atan2(w.dy, w.dx)).toBeCloseTo(1.2, 6);
    shows(103);
    expect(w.x).toBeCloseTo(HERE.x + 8, 6);
  });

  test("their legs go on as fast as they walk, but not through a pause of the picture", () => {
    const { shows, w } = walks();
    const { steps } = w;
    shows(101.05);
    expect(w.steps - steps).toBeCloseTo(0.1, 6);
    shows(101.45);
    expect(w.steps - steps).toBeCloseTo(0.3, 6);
    // A picture of a moment before that.
    shows(101.4);
    expect(w.steps - steps).toBeCloseTo(0.3, 6);
  });

  test("what they do is what the last message says, and who kneels is at work", () => {
    const kneels = walks({ state: "walk" }, { state: "kneel", hurt: true });
    kneels.shows(101.1);
    expect(kneels.w).toMatchObject({ state: "work", kneels: true, hurt: true });
    expect(kneels.flow.rescue.kneels(kneels.w)).toBe(true);
    const flees = walks({ state: "kneel" }, { state: "flee" });
    flees.shows(101.1);
    expect(flees.w).toMatchObject({ state: "flee", kneels: false, hurt: false });
    expect(flees.flow.rescue.kneels(flees.w)).toBe(false);
  });

  test("who burns there burns here, for a moment", () => {
    const { mirror, shows, w } = walks({ burns: false }, { burns: true });
    const ignite = vi.spyOn(mirror.mess, "ignite");
    shows(101.1);
    expect(ignite.mock.calls).toEqual([[w, 0.3]]);
    const cold = walks({ burns: true }, { burns: false });
    cold.mirror.mess.fires.clear();
    cold.shows(101.1);
    expect(cold.mirror.mess.burns(cold.w)).toBe(false);
  });

  test("who is gone comes back when their looks do", () => {
    const { flow, shows, hears } = walks();
    hears(102);
    shows(102);
    hears(103, { walkers: [walker(3, { ...A, look: null })] });
    shows(103);
    expect(flow.people.walkers).toEqual([]);
  });

  test("in a fight another word than before is another blow, but not the first one", () => {
    const own = open();
    const fights = (t: number, hurt: boolean, state: "fight" | "walk" = "fight") => {
      own.hears(t, { walkers: [walker(3, { ...A, state, hurt })] });
      own.shows(t);
      const w = must(own.flow.people.walkers[0]);
      return [w.swings, w.swungAt];
    };
    const never = Number.NEGATIVE_INFINITY;
    expect(fights(101, false, "walk")).toEqual([0, never]);
    // They began to fight before this page saw them do it.
    expect(fights(102, true)).toEqual([1, never]);
    expect(fights(103, true)).toEqual([1, never]);
    expect(fights(104, false)).toEqual([2, 104]);
    for (const t of [105, 106]) expect(fights(t, true)).toEqual([3, 105]);
    expect(fights(107, false, "walk")).toEqual([3, 105]);
  });

  describe("that the player hit", () => {
    test("flies by themselves until the town knows it, for at most a second", () => {
      const { mirror, me, flow, shows, hears, w } = walks();
      shows(101.1);
      mirror.runDown(w, 6, 0, me);
      expect(w.state).toBe("fly");
      const glide = vi.spyOn(flow.people, "glide").mockReturnValue(0);
      Object.assign(w, { z: 1, vz: 3 });
      shows(101.15);
      expect(glide.mock.calls).toEqual([[w, expect.closeTo(0.05, 6)]]);
      expect(w.z).toBeCloseTo(1.15, 6);
      expect(w.vz).toBeCloseTo(3 - 0.49, 6);
      expect([w.px, w.py, w.pz]).toEqual([w.x, w.y, w.z]);
      expect(w.state).toBe("fly");
      // They do not go through the street.
      Object.assign(w, { z: 0.01, vz: -9 });
      shows(101.2);
      expect(w.z).toBe(0);
      // Now it does, and says where they are.
      hears(101.6, { walkers: [walker(3, { ...B, state: "fly" })] });
      shows(101.6);
      expect(glide).toHaveBeenCalledTimes(2);
      expect(w.x).toBeCloseTo(B.x, 6);
    });

    test("the same when the town says that they lie there, and after that second", () => {
      const hit = (state: "lie" | "walk", now: number) => {
        const { mirror, me, flow, shows, hears, w } = walks();
        shows(101.1);
        mirror.runDown(w, 6, 0, me);
        const glide = vi.spyOn(flow.people, "glide").mockReturnValue(0);
        hears(101.6, { walkers: [walker(3, { ...B, state })] });
        shows(now);
        return glide.mock.calls.length;
      };
      expect([hit("walk", 102), hit("walk", 102.2), hit("lie", 101.6)]).toEqual([1, 0, 0]);
    });

    test("is still there when the town says nothing about them for that long", () => {
      const { mirror, me, flow, shows, hears, w } = walks();
      shows(101.1);
      mirror.runDown(w, 6, 0, me);
      hears(101.7);
      const there = [101.8, 102.05, 102.2].map((now) => {
        shows(now);
        return flow.people.walkers.length;
      });
      expect(there).toEqual([1, 1, 0]);
    });
  });
});

describe("a loose car", () => {
  const A = { ...near(0, 0), dir: 0.2, vx: 4, vy: 1, spin: 0.1, h: 0 };
  const B = { ...near(9, 5), dir: 1.4, vx: 2, vy: 8, spin: 0.6, h: -2 };
  const lorry = (more: Partial<NearCar>) =>
    car(7, { look: carLook({ was: 7, aboard: 0 }), ...more });
  function rolls(a: Partial<NearCar> = {}, b: Partial<NearCar> = {}) {
    const own = open();
    own.hears(101, { cars: [lorry({ ...A, ...a })] });
    own.shows(101);
    own.hears(101.5, { cars: [lorry({ ...B, ...b })] });
    return { ...own, c: own.numbered(7) };
  }
  /** Where the town has it at that moment. */
  const there = (now: number) => {
    const t = (now - 101) / 0.5;
    return {
      x: curve(A.x, A.vx, B.x, B.vx, t, 0.5),
      y: curve(A.y, A.vy, B.y, B.vy, t, 0.5),
      dir: mixTurn(A.dir, B.dir, Math.min(1, t)),
    };
  };

  test("goes round the bend between two messages, and straight on past the last", () => {
    const { shows, c } = rolls();
    shows(101.2);
    const { x, y, dir } = there(101.2);
    expect([c.x, c.y, c.dir]).toEqual([
      expect.closeTo(x, 6),
      expect.closeTo(y, 6),
      expect.closeTo(dir, 6),
    ]);
    expect([c.vx, c.vy, c.h]).toEqual([
      expect.closeTo(3.2, 6),
      expect.closeTo(3.8, 6),
      expect.closeTo(-0.8, 6),
    ]);
    expect(c.spin).toBe(0.6);
    shows(102);
    expect([c.x, c.y]).toEqual([expect.closeTo(B.x + 1, 6), expect.closeTo(B.y + 4, 6)]);
    expect([c.dir, c.vx, c.h]).toEqual([expect.closeTo(1.4, 6), 2, -2]);
    // For at most one and a half times as long as the last two messages lay apart.
    for (const now of [102.25, 104]) {
      shows(now);
      expect([c.x, c.y]).toEqual([expect.closeTo(B.x + 1.5, 6), expect.closeTo(B.y + 6, 6)]);
    }
  });

  test("its turret or its arm turns along, the short way round", () => {
    const { shows, c } = rolls({ arm: 3 }, { arm: -3 });
    shows(101.25);
    expect(Math.abs(must(c.arm))).toBeCloseTo(Math.PI, 5);
    shows(101.5);
    expect(c.arm).toBeCloseTo(-3, 6);
    // It had none a moment ago, and in the other one it has none any more.
    const [first, last] = [rolls({ arm: null }, { arm: 1 }), rolls({ arm: 1 }, { arm: null })];
    for (const own of [first, last]) own.shows(101.1);
    expect([first.c.arm, last.c.arm]).toEqual([expect.closeTo(1, 6), undefined]);
  });

  test("it turns over slowly, and stands on its wheels again", () => {
    const over = [0, 1, 0, 0] as const;
    const { shows, hears, c } = rolls({}, { tilt: [...over] });
    shows(101.5);
    expect(tiltOf(c)?.map((v) => Math.round(Math.abs(v)))).toEqual([...over]);
    shows(101.25);
    expect(Math.abs(must(tiltOf(c))[1])).toBeLessThan(0.95);
    hears(102, { cars: [lorry(B)] });
    hears(102.5, { cars: [lorry(B)] });
    giveHeft(c, [...over]);
    shows(102.4);
    expect(c.heft).toBeNull();
  });

  test("its trailer goes from where it was to where it is", () => {
    const [a, b] = [
      { ...near(-9, 0), dir: 0 },
      { ...near(-3, 2), dir: 1 },
    ];
    const own = open();
    const with_ = (trailer: typeof a) =>
      car(7, { ...A, trailer, look: carLook({ was: 7, trailer: "logs" }) });
    own.hears(101, { cars: [with_(a)] });
    own.shows(101);
    own.hears(102, { cars: [with_(b)] });
    own.shows(101.25);
    const t = must(own.numbered(7).trailer);
    expect([t.x, t.y, t.dir]).toEqual([
      expect.closeTo(mix(a.x, b.x, 0.25), 6),
      expect.closeTo(mix(a.y, b.y, 0.25), 6),
      expect.closeTo(0.25, 6),
    ]);
    own.shows(103);
    expect([t.x, t.y, t.dir]).toEqual([b.x, b.y, 1]);
  });

  test("a trailer that is there in only one of two messages waits for the next one", () => {
    const trailer = { ...near(-9, 0), dir: 0 };
    const logs = { look: carLook({ was: 7, aboard: 0, trailer: "logs" as const }) };
    const hung = rolls({}, { trailer, ...logs });
    const { x, y } = must(hung.c.trailer);
    hung.shows(101.25);
    expect(hung.c.trailer).toMatchObject({ x, y });
    // Put down and hooked on again, with the picture still between those two.
    const again = rolls({ trailer, ...logs }, {});
    again.hears(102, { cars: [lorry({ ...B, trailer, ...logs })] });
    const at = { ...must(again.c.trailer) };
    again.shows(101.25);
    expect(again.c.trailer).toMatchObject({ x: at.x, y: at.y });
    // What it is nobody said yet.
    const unknown = rolls({ trailer }, { trailer });
    unknown.shows(101.25);
    expect(unknown.c.trailer).toBeNull();
  });

  test("one that moved by itself slides to where the town has it, in 0.4 seconds", () => {
    const { shows, knows, c } = rolls();
    shows(101.05);
    knows(c).own = 101.1;
    const off = { x: 3, y: -2 };
    Object.assign(c, { x: c.x + off.x, y: c.y + off.y, dir: c.dir + 0.5 });
    const was = { x: c.x, y: c.y, dir: c.dir };
    shows(101.08);
    // Not yet.
    expect(c).toMatchObject(was);
    shows(101.1);
    expect(c).toMatchObject({ x: expect.closeTo(was.x, 6), y: expect.closeTo(was.y, 6) });
    expect(c.dir).toBeCloseTo(was.dir, 6);
    const [first, half] = [there(101.1), there(101.3)];
    shows(101.3);
    // Half of the time is gone, and three quarters of the way.
    expect(c.x).toBeCloseTo(half.x + (was.x - first.x) / 4, 6);
    expect(c.y).toBeCloseTo(half.y + (was.y - first.y) / 4, 6);
    expect(c.dir).toBeCloseTo(half.dir + (was.dir - first.dir) / 4, 6);
    for (const now of [101.5, 101.7]) {
      shows(now);
      expect(c.x).toBeCloseTo(there(now).x, 6);
    }
  });

  test("and so does what hangs behind it", () => {
    const own = open();
    const trailer = { ...near(-9, 0), dir: 0 };
    const all = [car(7, { ...near(0, 0), trailer, look: carLook({ was: 7, trailer: "logs" }) })];
    for (const t of [101, 102, 103]) own.hears(t, { cars: all });
    own.shows(101);
    const c = own.numbered(7);
    own.knows(c).own = 101.1;
    Object.assign(c, near(4, -8));
    own.shows(101.2);
    const t = must(c.trailer);
    expect([t.x, t.y]).toEqual([
      expect.closeTo(trailer.x + 4, 6),
      expect.closeTo(trailer.y - 8, 6),
    ]);
    own.shows(101.4);
    expect([t.x, t.y]).toEqual([
      expect.closeTo(trailer.x + 1, 6),
      expect.closeTo(trailer.y - 2, 6),
    ]);
  });

  test("their own, what they lifted and what a buyer has go nowhere by the messages", () => {
    const ways: ((own: ReturnType<typeof rolls>) => void)[] = [
      ({ me, c }) => {
        me.hero.car = c;
      },
      ({ me, c }) => {
        me.machines.holds = c;
      },
      ({ mirror, c }) => {
        vi.spyOn(mirror.systems.dealers, "holds").mockImplementation((o) => o === c);
      },
    ];
    for (const theirs of ways) {
      const own = rolls();
      theirs(own);
      own.shows(101.4);
      expect(own.c).toMatchObject(near(0, 0));
      // It stays there too when the town does not say where it is.
      own.hears(102, { car: 7 });
      own.shows(102);
      expect(own.mirror.loose).toContain(own.c);
    }
  });

  test("it is gone when the last message before that moment did not say it", () => {
    const { mirror, shows, hears } = rolls();
    hears(102);
    const all = [101.9, 102].map((now) => {
      shows(now);
      return mirror.loose.length;
    });
    expect(all).toEqual([1, 0]);
    // The very first one of a town as well.
    const own = open({ cars: [car(1, { look: carLook({ was: 1 }) })] });
    own.hears(101);
    own.shows(101);
    expect(own.mirror.loose).toEqual([]);
  });

  test("one that lost its number goes on by what was heard of it before", () => {
    const { mirror, me, hears, shows, c, knows } = rolls();
    mirror.board(me, c);
    me.hero.car = c;
    const cab = carLook({ was: 7, vehicle: numberOf("cab") });
    hears(102, { cars: [car(7, { look: cab })] });
    expect(knows(c).id).toBe(0);
    me.hero.car = null;
    knows(c).own = 102;
    for (const t of [103, 104]) hears(t, { cars: [car(7, { look: cab })] });
    shows(104);
    expect(mirror.loose).toContain(c);
  });

  test("of one that just came loose nothing is known", () => {
    const { mirror, shows, knows } = open();
    shows(101);
    const c = mirror.free(must(FLEET[0]), PAINT, 0.5, HERE.x, HERE.y, 0);
    const { track, ...known } = knows(c);
    expect(track.last).toBeNull();
    expect(known).toEqual({
      ...{ id: 0, was: 0, own: 101.45, since: Number.NEGATIVE_INFINITY, made: 101 },
      ...{ off: { x: 0, y: 0, dir: 0 }, give: { dvx: 0, dvy: 0, dspin: 0, hard: 0 } },
      ...{ driver: null, along: 0, held: false, police: null },
      ...{ pushed: -9, rammed: -9, told: -9, warned: -9, reeled: -9 },
    });
  });

  test("after a break nobody knows how old it is, so it does not wait for word of it", () => {
    const { mirror, me, shows } = open();
    const c = mirror.free(must(FLEET[0]), PAINT, 0.5, HERE.x, HERE.y, 0);
    me.hero.rides = c;
    mirror.forget();
    expect(mirror.loose).toEqual([c]);
    shows(100.1);
    expect(mirror.loose).toEqual([]);
  });

  test("one that they took loose waits two seconds for word of it", () => {
    const { mirror, shows, hears } = open();
    shows(101);
    mirror.free(must(FLEET[0]), PAINT, 0.5, HERE.x, HERE.y, 0);
    const all = [101.4, 102.9, 103.1].map((now) => {
      hears(now);
      shows(now);
      return mirror.loose.length;
    });
    expect(all).toEqual([1, 1, 0]);
  });

  test("what they push another player with goes there in small pieces", () => {
    const own = rolls();
    const { mirror, shows, knows, c } = own;
    const send = vi.spyOn(mirror, "send");
    const push = () => Object.assign(knows(c).give, { dvx: 1, dvy: 2, dspin: 3, hard: 4 });
    mirror.now = 50;
    shows(101.05);
    expect(knows(c).pushed).toBe(-9);
    push();
    shows(101.1);
    expect(send.mock.calls).toEqual([[["ram", "c:7", 1, 2, 3, 4]]]);
    expect(knows(c)).toMatchObject({ pushed: 50, give: { dvx: 0, dvy: 0, dspin: 0, hard: 0 } });
    push();
    mirror.now = 50.09;
    shows(101.2);
    expect(send).toHaveBeenCalledTimes(1);
    mirror.now = 50.11;
    shows(101.3);
    expect(send).toHaveBeenCalledTimes(2);
    // Nothing worth a report.
    Object.assign(knows(c).give, { dvx: 0.02, dvy: 0, dspin: -0.02, hard: 1 });
    mirror.now = 60;
    shows(101.4);
    expect(send).toHaveBeenCalledTimes(2);
    expect(knows(c).give.hard).toBe(0);
    Object.assign(knows(c).give, { dvx: 0.03, dvy: 0, dspin: -0.03, hard: 1 });
    mirror.now = 70;
    shows(101.45);
    expect(send).toHaveBeenCalledTimes(3);
  });

  test("a push that waited still goes there when they sit in that car themselves by then", () => {
    const { mirror, me, shows, knows, c } = rolls();
    const send = vi.spyOn(mirror, "send");
    mirror.now = 50;
    knows(c).pushed = 49.95;
    Object.assign(knows(c).give, { dvx: 1, dvy: 2, dspin: 3, hard: 4 });
    shows(101.1);
    expect(send).not.toHaveBeenCalled();
    me.hero.car = c;
    mirror.now = 50.1;
    shows(101.2);
    expect(send.mock.calls).toEqual([[["ram", "c:7", 1, 2, 3, 4]]]);
  });

  test("every car has a push of its own", () => {
    const own = open();
    // From the first picture on: a car begins without any push, also when others had one before.
    const send = vi.spyOn(own.mirror, "send");
    own.hears(101, { cars: [7, 8].map((id) => car(id, { look: carLook({ was: id }) })) });
    own.shows(101);
    const [seven, eight] = [7, 8].map((id) => own.knows(own.numbered(id)).give);
    // As `meet` does: it adds to what is there.
    must(seven).dvx += 1;
    must(seven).hard = 4;
    must(eight).dvy += 2;
    must(eight).hard = 5;
    own.mirror.now = 50;
    own.shows(101.05);
    expect(send.mock.calls).toEqual([[["ram", "c:7", 1, 0, 0, 4]], [["ram", "c:8", 0, 2, 0, 5]]]);
  });
});
