/**
 * One patrol car as a whole, one look at a time: how it gets its orders, comes over the road, loses its car or its officers, lets them in and out,
 * and takes somebody to the station. What they do on foot, in a shop and at the wheel each has a file of its own.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, type Steering } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Body } from "../traffic/body";
import type { Walker } from "../traffic/walker";
import { TANK } from "./army";
import { FREES, RIDE } from "./law";
import type { Loose } from "./loose";
import { type Officer, PATROL } from "./officer";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { Premises } from "./premises";
import { type Looks, policeLooks } from "./testlooks";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const on = (x: number, y = 0) => ({ x: HERE.x + x, y: HERE.y + y });
/** What is hidden in a patrol, for a test that looks at it. */
type Inner = { since: number; arrived: number; dazed: number; before: number };
const inOf = (unit: Patrol) => unit as unknown as Inner;

/** A street on which patrols do have their turn, and on which nothing stands. */
function open() {
  const own = start();
  vi.mocked(Patrol.prototype.tick).mockRestore();
  vi.spyOn(own.town, "around").mockReturnValue(null);
  vi.spyOn(own.police, "clear").mockReturnValue(true);
  own.town.now += 50;
  const look = (unit: Patrol, times = 1) => {
    for (let k = 0; k < times; k++) {
      own.town.now += TICK;
      unit.tick();
    }
  };
  return { ...own, look };
}
/** One with its car there, that drives wherever it wants to: where to is written down. */
function parked(x = 0, name = "patrol") {
  const own = open();
  const unit = own.patrol(x, 0, 0, name);
  const inner = unit as unknown as Record<"follows" | "strolls", (...given: unknown[]) => Steering>;
  const follows = vi.spyOn(inner, "follows").mockReturnValue({ ...HANDS_OFF, gas: 0.11 });
  const strolls = vi.spyOn(inner, "strolls").mockReturnValue({ ...HANDS_OFF, gas: 0.22 });
  return { ...own, unit, theirs: unit.car as Loose, follows, strolls };
}
const walkersOf = (unit: Patrol) => unit.officers.map(({ w }) => w);

describe("orders", () => {
  const busy = () => {
    const own = parked();
    const who = own.player(9);
    Object.assign(own.unit, { way: {}, crumb: 7, place: on(1), post: null, arrived: 3, since: 0 });
    return { ...own, file: own.police.fileOf(who), now: own.town.now };
  };
  test("each begins a new thing: after somebody, to a place, or nothing at all", () => {
    const { unit, file, now } = busy();
    unit.chase(file);
    expect([unit.file === file, unit.place, unit.way, unit.crumb]).toEqual([true, null, null, -1]);
    expect([inOf(unit).since, unit.free, unit.idle, unit.siren]).toEqual([now, false, false, true]);
    Object.assign(unit, { way: {}, since: 0, arrived: 3 });
    unit.look(on(5));
    expect([unit.file, unit.place, unit.way]).toEqual([null, on(5), null]);
    expect(inOf(unit)).toMatchObject({ since: now, arrived: 0 });
    expect([unit.free, unit.idle, unit.siren]).toEqual([true, false, true]);
    Object.assign(unit, { arrived: 1 });
    expect(unit.siren).toBe(false);
    Object.assign(unit, { way: {}, since: 0, file });
    unit.done();
    expect([unit.file, unit.place, unit.way, inOf(unit).since]).toEqual([null, null, null, now]);
    expect([unit.free, unit.idle, unit.siren]).toEqual([true, true, false]);
  });
  test("with somebody in the back they are not free, and have their lights on. The army has none", () => {
    const own = parked();
    own.unit.prisoners.push(own.player());
    expect([own.unit.free, own.unit.idle, own.unit.siren]).toEqual([false, false, true]);
    own.unit.army = true;
    expect(own.unit.siren).toBe(false);
  });
  test("one of them gets out to stand guard, until they may go: after somebody, or home", () => {
    const own = busy();
    const post = { ...on(3), dir: 1 };
    own.unit.chase(own.file);
    own.unit.guard(post);
    expect([own.unit.post === post, walkersOf(own.unit).map((w) => w !== null)]).toEqual([
      ...[true, [true, false]],
    ]);
    own.unit.release(null);
    expect([own.unit.post, own.unit.file]).toEqual([null, null]);
    own.unit.guard(post);
    own.unit.release(own.file);
    expect([own.unit.post, own.unit.file === own.file]).toEqual([null, true]);
    // Who does not stand guard is not sent anywhere by that.
    own.unit.release(null);
    expect(own.unit.file === own.file).toBe(true);
  });
  test("what they came in says who they are, and where they are", () => {
    const own = open();
    for (const [name, army, tank, riot] of [
      ["patrol", false, false, false],
      ["patrol-riot", false, false, true],
      ["army-carrier", true, false, false],
      [TANK, true, true, false],
    ] as const) {
      const unit = own.patrol(30, 0, 0, name);
      expect([unit.name, unit.army, unit.tank, unit.riot]).toEqual([name, army, tank, riot]);
      expect(unit.spot === unit.car).toBe(true);
    }
    const walks = own.unit(own.someone(4), own.someone(7));
    expect(walks.spot === walks.officers[0]?.w).toBe(true);
    (walks.officers[0] as Officer).w = null;
    expect(walks.spot === walks.officers[1]?.w).toBe(true);
    walks.officers = [];
    expect(walks.spot.x).toBe(1e9);
    const body = { x: 3, y: 4, vehicle: own.car("patrol-van", 60).vehicle } as Body;
    Object.assign(walks, { body });
    expect([walks.spot === body, walks.name]).toEqual([true, "patrol-van"]);
    // Who lost their car is no van any more: then another one can come.
    walks.body = null;
    expect(walks.name).toBeUndefined();
  });
  test("who counts as on the street, and in which shop", () => {
    const own = open();
    const unit = own.unit(own.someone(1), own.someone(2), own.someone(3), own.someone(4));
    const [a, b, c, d] = unit.officers as [Officer, Officer, Officer, Officer];
    b.floor = { id: 7 } as Premises;
    Object.assign(c.w as Walker, { state: "lie" });
    Object.assign(d.w as Walker, { dazed: true });
    expect(unit.onStreet).toEqual([a.w, b.w]);
    expect([unit.inShop(0), unit.inShop(7), unit.inShop(8)]).toEqual([[a.w], [b.w], []]);
    expect(unit.manned).toBe(false);
    a.w = null;
    expect([unit.manned, unit.inShop(0)]).toEqual([true, []]);
    [a.w, b.w] = [b.w, null];
    expect(unit.manned).toBe(true);
  });
});

describe("over the road", () => {
  /** One that comes as part of the traffic, `x` metres away, for somebody or for a call. */
  const comes = (
    x: number,
    { call = false, body = {} as Partial<Body>, clear = true, ago = 0, there = true } = {},
  ) => {
    const own = open();
    vi.mocked(own.police.clear).mockReturnValue(clear);
    const unit = new Patrol(own.police);
    const other = own.car("patrol", x);
    const own_ = { ...on(x), s: 0, stop: 500, still: 0, vehicle: other.vehicle, ...body } as Body;
    unit.body = own_;
    if (there) own.flow.bodies = [own_];
    const who = own.player();
    own.police.accuse(who, 1);
    if (call) unit.look(on(0));
    else unit.chase(own.police.fileOf(who));
    own.town.now += ago;
    const out = vi.spyOn(own.town, "outOfTraffic").mockReturnValue(other);
    const hit = vi.spyOn(own.town, "looseFrom").mockReturnValue(other);
    own.look(unit);
    return { ...own, unit, body: own_, other, out, hit, left: out.mock.calls.length > 0, who };
  };
  test("close to who they are after, and in sight, it leaves the traffic and is theirs", () => {
    const own = comes(-44.9);
    expect(own.out.mock.calls).toEqual([[own.body]]);
    expect([own.unit.car === own.other, own.unit.body, own.unit.gone]).toEqual([true, null, false]);
    expect([own.other.by === PATROL, own.other.driven]).toEqual([true, false]);
    expect([comes(-45.1).left, comes(-44.9, { clear: false }).left]).toEqual([false, false]);
  });
  test("for a call from twenty-eight metres, whatever stands in between", () => {
    expect([comes(-27.9, { call: true }).left, comes(-28.1, { call: true }).left]).toEqual([
      ...[true, false],
    ]);
    expect(comes(-27.9, { call: true, clear: false }).left).toBe(true);
  });
  test("also where its way ends, or when it stands in a queue for a second", () => {
    const left = (body: Partial<Body>) => comes(-300, { body }).left;
    expect([left({ stop: 11.9, s: 10 }), left({ stop: 12.1, s: 10 })]).toEqual([true, false]);
    expect([left({ stop: null, s: 10 }), left({ still: 1 }), left({ still: 0.9 })]).toEqual([
      ...[false, true, false],
    ]);
  });
  test("when nobody is wanted any more, or after a minute, it drives on as any other", () => {
    const late = comes(-300, { ago: 60 });
    expect([late.unit.gone, late.body.stop]).toEqual([true, null]);
    const soon = comes(-300, { ago: 59.8 });
    expect([soon.unit.gone, soon.body.stop]).toEqual([false, 500]);
    const own = comes(-300);
    own.unit.done();
    own.look(own.unit);
    expect([own.unit.gone, own.body.stop]).toEqual([true, null]);
  });
  test("somebody ran into it: then it is loose already. Unless somebody sits in it, or it is gone", () => {
    const hit = comes(-300, { there: false });
    expect([hit.hit.mock.calls, hit.unit.car === hit.other, hit.unit.gone]).toEqual([
      ...[[[hit.body]], true, false],
    ]);
    for (const taken of [true, false]) {
      const own = comes(-300);
      own.flow.bodies = [];
      if (taken) own.who.hero.car = own.other;
      else own.hit.mockReturnValue(null);
      own.look(own.unit);
      expect([own.unit.gone, own.unit.car]).toEqual([true, null]);
    }
    const stuck = comes(-300);
    stuck.out.mockReturnValue(null);
    Object.assign(stuck.body, { still: 2 });
    stuck.look(stuck.unit);
    expect([stuck.unit.gone, stuck.unit.car]).toEqual([true, null]);
  });
});

describe("what is left of them", () => {
  test("a wreck they leave, and are angry at who did it. Also when it lies on its side", () => {
    const wreck = (is: Partial<Loose>) => {
      const own = parked();
      const who = own.player(300);
      own.unit.foe = who;
      const enraged = vi.spyOn(own.police, "enraged");
      own.unit.post = { ...on(9), dir: 0 };
      own.unit.chase(own.police.fileOf(who));
      Object.assign(own.police.fileOf(who), { heat: 1, seen: false });
      Object.assign(own.theirs, is);
      own.look(own.unit);
      const out = enraged.mock.calls.map(([by]) => by === who);
      if (out.length > 0) {
        expect([own.unit.car, own.unit.post, own.theirs.by]).toEqual([null, null, null]);
        expect(own.unit.onStreet).toHaveLength(2);
      }
      return out;
    };
    expect([wreck({ damage: 85 }), wreck({ damage: 84.9 })]).toEqual([[true], []]);
    // A quarter turn over its long side, and standing straight.
    const over = (q: readonly number[]) => wreck({ heft: { q } } as unknown as Partial<Loose>);
    expect([over([Math.SQRT1_2, Math.SQRT1_2, 0, 0]), over([1, 0, 0, 0])]).toEqual([[true], []]);
  });
  test("a car that is gone, or that somebody else drives, is not theirs any more, and nobody is angry about it", () => {
    for (const how of ["gone", "driven"] as const) {
      const own = parked();
      const who = own.player();
      own.unit.leaveCar(1);
      const enraged = vi.spyOn(own.police, "enraged");
      if (how === "gone") own.town.loose.splice(own.town.loose.indexOf(own.theirs), 1);
      else who.hero.car = own.theirs;
      own.unit.chase(own.police.fileOf(who));
      own.look(own.unit);
      expect([own.unit.car, own.unit.officers.length, enraged.mock.calls.length]).toEqual([
        null,
        1,
        0,
      ]);
    }
  });
  test("who is hurt or went away is not one of them any more", () => {
    const own = open();
    const [hurt, gone, fine] = [own.someone(1), own.someone(2), own.someone(3)];
    const unit = own.unit(hurt, gone, fine);
    unit.foot = true;
    hurt.hurt = true;
    own.flow.people.leave(gone);
    own.look(unit);
    expect([walkersOf(unit), hurt.duty, unit.gone]).toEqual([[fine], false, false]);
  });
  test("with nobody left their car is for whoever wants it, and who sat in the back is free", () => {
    const own = parked();
    const who = own.player(300);
    const second = own.player(303);
    own.unit.officers = [];
    own.unit.prisoners.push(who, second);
    const frees = vi.spyOn(own.police, "frees");
    own.look(own.unit);
    expect([own.unit.gone, own.theirs.by, own.theirs.aboard]).toEqual([true, null, []]);
    const all = frees.mock.calls.map(([w]) => [who, second].findIndex((one) => one === w));
    expect([all, own.unit.prisoners]).toEqual([[0, 1], []]);
  });
  test("without a car and with nobody to go after they walk off, out of the shop first", () => {
    const own = open();
    const out = on(-3);
    const walks = own.unit(own.someone(1), own.someone(2, 0, { state: "fight" }), own.someone(3));
    const [o, , inside] = walks.officers as [Officer, Officer, Officer];
    inside.floor = { door: () => ({ out }) } as unknown as Premises;
    (inside.w as Walker).indoors = inside.floor;
    own.look(walks);
    expect([walks.gone, walkersOf(walks).map((w) => [w?.duty, w?.state])]).toEqual([
      true,
      [
        [false, "back"],
        [false, "fight"],
        [false, "back"],
      ],
    ]);
    expect([inside.w?.x, inside.w?.indoors, inside.floor]).toEqual([out.x, null, null]);
    expect(o.w?.x).toBe(HERE.x + 1);
    const beat = own.unit(own.someone(5));
    beat.foot = true;
    own.look(beat);
    expect(beat.gone).toBe(false);
  });
  test("nobody sees them go: they, their car and everybody in it", () => {
    const own = parked();
    own.unit.leaveCar(1);
    own.unit.vanish();
    expect([own.unit.gone, own.town.loose, own.flow.people.walkers]).toEqual([true, [], []]);
    const walks = own.unit ? open() : null;
    const unit = walks?.unit(walks.someone(3), walks.someone(5)) as Patrol;
    unit.vanish();
    expect([unit.gone, walks?.flow.people.walkers]).toEqual([true, []]);
  });
});

describe("in and out of the car", () => {
  test("each on their own side: the driver left, the next one right, with their back to it", () => {
    const own = parked();
    const { theirs, unit } = own;
    Object.assign(theirs, { dir: 0.4, h: 0.3, locks: true });
    unit.leaveCar();
    const off = theirs.wide / 2 + 0.6;
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
    for (const [k, side] of [-1, 1].entries()) {
      const { w, ...o } = unit.officers[k] as Officer;
      expect(w).toMatchObject({
        x: expect.closeTo(theirs.x + c * 0.3 - s * off * side, 6),
        y: expect.closeTo(theirs.y + s * 0.3 + c * off * side, 6),
        dx: expect.closeTo(-s * side, 6),
        dy: expect.closeTo(c * side, 6),
        ...{ state: "work", duty: true, low: 0.3 },
      });
      expect(o).toMatchObject({
        puff: 3.2,
        tired: false,
        crumb: -1,
        aims: 0,
        to: null,
        floor: null,
      });
    }
    expect([theirs.aboard, theirs.locks]).toEqual([[], false]);
  });
  test("on the other side when there is a wall, but not past a bar, and not at all between two walls", () => {
    const beside = (...walls: readonly { y: number; bar?: boolean }[]) => {
      const own = parked();
      const all = walls.map((w) => ({ ...on(0, w.y), dir: 0, long: 9, wide: 1, bar: false, ...w }));
      vi.mocked(own.town.around).mockReturnValue({
        wallsAt: () => all.map((w) => ({ ...w, y: HERE.y + (w.y - 0) })),
      } as never);
      own.unit.leaveCar();
      return walkersOf(own.unit).map((w) => (w ? Math.sign(w.y - HERE.y) : 0));
    };
    expect(beside()).toEqual([-1, 1]);
    expect(beside({ y: -1.8 })).toEqual([1, 1]);
    expect(beside({ y: 1.8 })).toEqual([-1, -1]);
    expect(beside({ y: 1.8, bar: true })).toEqual([-1, 1]);
    expect(beside({ y: 1.8 }, { y: -1.8 })).toEqual([0, 0]);
  });
  test("only so many, and who is out already stays where they are", () => {
    const own = parked();
    own.unit.leaveCar(1);
    const [first] = walkersOf(own.unit);
    expect([walkersOf(own.unit)[1], own.theirs.aboard.length]).toEqual([null, 1]);
    own.unit.leaveCar();
    expect(walkersOf(own.unit)[0] === first).toBe(true);
    expect(walkersOf(own.unit)[1]).not.toBeNull();
    const without = open().unit();
    without.leaveCar();
    expect(without.officers).toEqual([]);
  });
  test("when the closest pavement is far away they look further, three times, and then stay in", () => {
    const own = parked();
    const joins = vi.spyOn(own.flow.people, "join").mockReturnValue(null);
    own.unit.leaveCar(1);
    expect(joins.mock.calls.map(([, , , , far]) => far)).toEqual([60, 250, 900]);
    expect(walkersOf(own.unit)).toEqual([null, null]);
  });
  test("whoever is shot in there is gone: of those who still sit in it", () => {
    const own = parked(0, "patrol-van");
    const more = own.patrol(40);
    own.unit.officers.push(...more.officers);
    const [a, b, c, d] = own.unit.officers as [Officer, Officer, Officer, Officer];
    own.unit.leaveCar(1);
    own.unit.shotAt(1);
    expect(own.unit.officers).toEqual([a, b, d]);
    expect(own.theirs.aboard).toEqual([b.look, d.look]);
    own.unit.shotAt(5);
    expect(own.unit.officers).toEqual([a, b, d]);
    expect(c.w).toBeNull();
  });
});

describe("a look", () => {
  test("nobody drives off without who is still on the way back, nor from a post, nor without a driver", () => {
    const own = parked();
    own.look(own.unit);
    expect(own.unit.wish.gas).toBe(0.22);
    const stands = (v: number) => {
      Object.assign(own.theirs, { vx: v, vy: 0 });
      own.look(own.unit);
      return [own.unit.wish.gas, own.unit.wish.brake];
    };
    own.unit.leaveCar(1);
    const [w] = walkersOf(own.unit) as [Walker];
    Object.assign(w, on(0, 30));
    own.look(own.unit);
    // They were all in it a look ago, and this one is on the way back at once.
    expect(w.v).toBeCloseTo(4.2, 6);
    expect([stands(0.71), stands(0.69)]).toEqual([
      [0, 1],
      [0, 0],
    ]);
    const post = parked();
    post.unit.post = { ...on(0), dir: 0 };
    post.look(post.unit);
    expect(post.unit.wish.gas).toBe(0);
    const empty = parked();
    empty.unit.leaveCar();
    for (const o of walkersOf(empty.unit)) Object.assign(o as Walker, { state: "lie" });
    empty.look(empty.unit);
    expect(empty.unit.wish.gas).toBe(0);
  });
  test("when nobody is wanted any more they have nothing to do, and no post", () => {
    const own = parked();
    const who = own.player(300);
    own.unit.chase(own.police.fileOf(who));
    own.unit.post = { ...on(0), dir: 0 };
    own.look(own.unit);
    expect([own.unit.file, own.unit.post, own.strolls.mock.calls.length]).toEqual([null, null, 1]);
  });
  test("what they are done with goes after five seconds, as soon as nobody is within eighty-five metres", () => {
    const goes = (
      ago: number,
      x: number,
      does: (own: ReturnType<typeof parked>) => void = () => {},
    ) => {
      const own = parked();
      own.player(x);
      own.unit.done();
      own.town.now += ago;
      does(own);
      own.look(own.unit);
      return own.unit.gone;
    };
    expect([goes(5, 85.1), goes(4.8, 85.1), goes(5, 84.9)]).toEqual([true, false, false]);
    expect(goes(9, 200, ({ unit }) => void Object.assign(unit, { place: on(0) }))).toBe(false);
    const chasing = ({ unit, police, town }: ReturnType<typeof parked>) => {
      const [who] = town.guests;
      if (!who) return;
      unit.file = Object.assign(police.fileOf(who), { heat: 1 });
    };
    expect(goes(9, 200, chasing)).toBe(false);
  });
  test("after a friend was freed they stand there for four seconds and do nothing", () => {
    const own = parked();
    own.unit.leaveCar();
    const both = walkersOf(own.unit) as [Walker, Walker];
    for (const [k, w] of both.entries()) {
      Object.assign(w, { ...on(k, 30), v: 3, state: "fight" });
    }
    Object.assign(own.unit, { dazed: own.town.now + 4 });
    Object.assign(own.theirs, { vx: 5, vy: 0 });
    const arms = vi.spyOn(own.police.army, "arms");
    own.look(own.unit, 39);
    for (const [k, w] of both.entries()) {
      expect([w.x, w.v, w.state]).toEqual([HERE.x + k, 0, "work"]);
    }
    expect([own.unit.wish.brake, arms.mock.calls.length]).toEqual([1, 0]);
    own.look(own.unit, 2);
    for (const w of both) expect(w.v).toBeGreaterThan(0);
    expect(arms.mock.calls.every(([u]) => u === own.unit)).toBe(true);
  });
  test("on their round each goes on along the pavement, and alone when the other one is gone", () => {
    const own = open();
    const [first, second] = [own.someone(0), own.someone(1)];
    const unit = own.unit(first, second);
    unit.foot = true;
    for (const w of [first, second]) Object.assign(w, { state: "work" });
    second.leader = first;
    for (const o of unit.officers) o.puff = 1;
    own.look(unit);
    expect([first.state, second.state, second.leader === first]).toEqual(["back", "back", true]);
    expect(unit.officers.map((o) => o.puff)).toEqual(
      [1.045, 1.045].map((n) => expect.closeTo(n, 9)),
    );
    Object.assign(first, { state: "fly" });
    own.look(unit);
    expect([second.leader, second.state]).toEqual([null, "back"]);
    Object.assign(second, { state: "walk" });
    own.look(unit);
    expect(second.state).toBe("walk");
  });
  test("on their round who still looks in a shop comes out of it first, and the other one goes on", () => {
    const own = open();
    const unit = own.unit(own.someone(0), own.someone(5));
    unit.foot = true;
    const [inside, outside] = unit.officers as [Officer, Officer];
    const floor = { id: 7 } as Premises;
    inside.floor = floor;
    const indoors = vi
      .spyOn(unit as unknown as { indoors(...given: unknown[]): void }, "indoors")
      .mockImplementation(() => {});
    own.look(unit);
    expect(indoors.mock.calls).toEqual([[inside, inside.w, floor]]);
    expect([inside.w?.state, outside.w?.state]).toEqual(["work", "back"]);
  });
});

describe("to the station", () => {
  const station = on(500);
  /** Somebody in the back of their car, and everybody else in it. */
  const rides = (
    x = 0,
    does: (own: Looks & { unit: Patrol; theirs: Loose }) => void = () => {},
  ) => {
    const own = parked(x);
    const who = own.player(0);
    Object.assign(own.theirs, { damage: 10 });
    Object.assign(own.unit, { way: {}, place: on(1), post: { ...on(1), dir: 0 } });
    vi.spyOn(own.police, "stationNear").mockReturnValue(station);
    const [jails, frees] = [vi.spyOn(own.police, "jails"), vi.spyOn(own.police, "frees")];
    own.unit.takes(who);
    does(own as never);
    const look = (times = 1) => own.look(own.unit, times);
    return { ...own, look, who, jails: jails.mock.calls, frees: frees.mock.calls };
  };
  test("whoever goes in the back ends everything else, and sits in that car", () => {
    const own = rides();
    expect(own.who.cuffed).toHaveBeenCalledWith(own.theirs);
    expect([own.unit.file, own.unit.place, own.unit.way, own.unit.post]).toEqual([
      ...[null, null, null, null],
    ]);
    expect(inOf(own.unit)).toMatchObject({ since: own.town.now, before: 10 });
    Object.assign(own.theirs, { damage: 30 });
    const second = own.player(3);
    own.unit.takes(second);
    expect([own.unit.prisoners.length, inOf(own.unit).before]).toEqual([2, 10]);
    // Who of the army takes a rocket launcher is asked before anything else, also now.
    const arms = vi.spyOn(own.police.army, "arms");
    own.look();
    expect(arms.mock.calls.map(([unit]) => unit === own.unit)).toEqual([true]);
    expect(own.follows.mock.calls).toEqual([[own.theirs, station, 17]]);
    expect(own.unit.wish.gas).toBe(0.11);
    const without = open().unit();
    const third = own.player(4);
    without.takes(third);
    expect([
      without.prisoners.length,
      vi.mocked(third.cuffed ?? vi.fn()).mock.calls.length,
    ]).toEqual([...[1, 0]]);
  });
  test("they are there within twenty-four metres, or after forty seconds", () => {
    const there = (x: number, ago: number) => {
      const own = rides(x);
      own.town.now += ago;
      own.look();
      if (own.jails.length > 0) expect([own.unit.prisoners, own.unit.idle]).toEqual([[], true]);
      return own.jails.map(([w]) => w === own.who);
    };
    expect([there(476.1, 0), there(475.9, 0)]).toEqual([[true], []]);
    expect([there(0, RIDE), there(0, RIDE - 0.2)]).toEqual([[true], []]);
    const own = rides();
    vi.mocked(own.police.stationNear).mockReturnValue(null);
    own.look();
    expect(own.jails).toHaveLength(1);
  });
  test("who does not want to wait is there at once, and who sits beside them rides on", () => {
    const own = rides();
    const second = own.player(3);
    own.unit.takes(second);
    Object.assign(own.who, { givesIn: true });
    own.look();
    expect([own.jails.map(([w]) => w === own.who), own.unit.prisoners]).toEqual([[true], [second]]);
    expect(own.follows).toHaveBeenCalledTimes(1);
  });
  test("they are free when the car takes too much on the way, or has nobody to drive it", () => {
    const free = (does: Parameters<typeof rides>[1]) => {
      const own = rides(0, does);
      own.look();
      if (own.frees.length > 0) {
        expect([own.unit.prisoners, own.unit.idle]).toEqual([[], true]);
        expect(inOf(own.unit).dazed).toBeCloseTo(own.town.now + 4, 9);
        expect(own.follows).not.toHaveBeenCalled();
      }
      return own.frees.map(([w]) => w === own.who);
    };
    const hurt = (much: number) =>
      free(({ theirs }) => void Object.assign(theirs, { damage: 10 + much }));
    expect([hurt(FREES), hurt(FREES - 0.1)]).toEqual([[true], []]);
    const down = (state: Walker["state"]) =>
      free(({ unit }) => {
        unit.leaveCar();
        for (const w of walkersOf(unit)) Object.assign(w as Walker, { state });
      });
    expect([down("lie"), down("work")]).toEqual([[true], []]);
  });
  test("two in the back are both brought in, both there at once, or both free, in the same look", () => {
    const both = (x: number, does: (own: Looks & { theirs: Loose }) => void = () => {}) => {
      const own = rides(x, (o) => {
        o.unit.takes(o.player(3));
        does(o);
      });
      own.look();
      expect(own.unit.prisoners).toEqual([]);
      const at = (calls: readonly unknown[][]) =>
        calls.map(([w]) => own.town.guests.findIndex((one) => one === w));
      return [at(own.jails), at(own.frees)];
    };
    expect(both(476.1)).toEqual([[0, 1], []]);
    const waits = ({ town }: Looks) => {
      for (const who of town.guests) Object.assign(who, { givesIn: true });
    };
    expect(both(0, waits)).toEqual([[0, 1], []]);
    const hurt = ({ theirs }: { theirs: Loose }) =>
      void Object.assign(theirs, { damage: 10 + FREES });
    expect(both(0, hurt)).toEqual([[], [0, 1]]);
  });
  test("everybody gets in first, for six seconds. Then nobody waits for who cannot get there", () => {
    const own = rides(0, ({ unit }) => unit.leaveCar());
    const all = walkersOf(own.unit) as Walker[];
    for (const w of all) Object.assign(w, on(0, 60));
    Object.assign(all[1] as Walker, { state: "lie" });
    own.look();
    expect([all[0]?.v, all[1]?.y, own.unit.wish.gas]).toEqual([
      ...[expect.closeTo(4.2, 6), HERE.y + 60, 0],
    ]);
    own.town.now += 5.7;
    own.look();
    expect(walkersOf(own.unit)).toEqual(all);
    own.look(2);
    expect(walkersOf(own.unit)).toEqual([null, null]);
    expect(own.follows).toHaveBeenCalled();
  });
  test("whoever is not in the back any more: with nobody left they are done, and else they ride on", () => {
    const own = rides();
    const second = own.player(3);
    own.unit.takes(second);
    Object.assign(own.unit, { way: {} });
    own.unit.loses(own.who);
    expect([own.unit.prisoners, own.unit.way]).toEqual([[second], {}]);
    own.unit.loses(own.who);
    expect([own.unit.prisoners, own.unit.way]).toEqual([[second], {}]);
    own.unit.loses(second);
    expect([own.unit.prisoners, own.unit.way]).toEqual([[], null]);
  });
});

test("who drives a patrol car is nobody who plays: nothing that happens to them counts", () => {
  expect(PATROL).toMatchObject({
    ...{ police: true, away: false, fair: false, shake: 0, threat: 0, shop: 0 },
    near: { doors: [] },
  });
  expect(PATROL.focus()).toEqual({ x: Number.POSITIVE_INFINITY, y: 0 });
  expect([PATROL.holds({} as Loose), PATROL.takes({} as never)]).toEqual([false, false]);
});
