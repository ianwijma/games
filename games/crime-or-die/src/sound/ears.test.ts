/** What somebody hears of what happens round them, with two players on the real wire. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import { testSpot } from "../play/testspot";
import { type Page, TestRoom } from "../room/testroom";
import { soundsOf } from "../room/wire";
import { weatherAt } from "../sky/weather";
import type { SkyNow } from "./around";
import { Dial } from "./dial";
import { Ears } from "./ears";
import { abandons, Hums } from "./hums";
import type { Hear, Keeps, Speaker } from "./mixer";
import { STATIONS } from "./songs";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const NOON: SkyNow = { hour: 14, weather: weatherAt("clear", 0, 0), flash: 0 };

/** A loudspeaker that writes down what it has to play. */
class Tin implements Speaker {
  readonly played: (Hear & { name: string })[] = [];
  now = new Map<string, Keeps>();
  play(name: string, how: Hear = {}) {
    this.played.push({ name, ...how });
  }
  keep(all: ReadonlyMap<string, Keeps>) {
    this.now = new Map(all);
  }
  names() {
    return this.played.map((p) => p.name);
  }
  /** How often one of these was played. */
  count(...names: string[]): number {
    return this.played.filter((p) => names.includes(p.name)).length;
  }
  loud(name: string): number {
    const same = [...this.now.values()].filter((k) => k.name === name);
    return Math.max(0, ...same.map((k) => k.loud ?? 1));
  }
}
type Mates = Parameters<Hums["listen"]>[3] & Parameters<Dial["now"]>[1];
/** The others, as `room/page.ts` gives them to who listens. */
const matesOf = (page: Page): Mates =>
  page.me.friends.map((m) => ({
    ...m,
    ...soundsOf((m as unknown as { sound: number }).sound ?? 0),
  })) as unknown as Mates;
interface Player {
  page: Page;
  tin: Tin;
  ears: Ears;
  hums: Hums;
  dial: Dial;
}
let room: TestRoom;
let all: Player[];
let sky: SkyNow;
const at = (n: number) => (all[n] as Player).page.me;
const tin = (n: number) => (all[n] as Player).tin;

function open(players: number) {
  room = new TestRoom(city, settings, players);
  sky = NOON;
  room.run(0.5);
  all = room.pages.map((page) => {
    const speaker = new Tin();
    // Always the same throw, so nobody waits for their luck.
    const [ears, hums] = [new Ears(speaker, () => 0.4), new Hums(speaker, () => 0.4)];
    return { page: page as Page, tin: speaker, ears, hums, dial: new Dial() };
  });
}
/** Lets it run, and everybody listens. */
function run(seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    room.run(0.05);
    for (const { page, ears, hums, dial } of all) {
      ears.listen(page.me, sky, 0.05);
      hums.listen(page.me, sky, 0.05, matesOf(page));
      dial.now(page.me, matesOf(page));
    }
  }
}
function put(n: number, x: number, y = 0) {
  const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, y: HERE.y + y, ...still });
}
function carAt(x: number, y = 0, name = "merrow") {
  const it = room.live.town.free(vehicleOf(name), [200, 60, 60], 0.4, HERE.x + x, HERE.y + y, 0);
  it.driven = false;
  return it;
}
/** Player `n` gets into the closest car, the first one at the wheel. */
function getIn(n: number) {
  at(n).use();
  run(0.6);
}

describe("what happens once", () => {
  beforeEach(() => open(2));

  test("nothing at all when nothing happens", () => {
    put(0, 0);
    put(1, 10);
    run(1);
    expect(tin(0).names()).toEqual([]);
  });

  test("a shot: whoever shoots hears it at once, and a friend from that side, softer", () => {
    put(0, 0);
    put(1, 30);
    run(0.5);
    at(0).fight.give("pistol");
    at(0).fight.take(numberOfArm("pistol"));
    run(0.4);
    for (const { tin: t } of all) t.played.length = 0;
    const [one] = all;
    (one as Player).page.wish = { fire: true, tap: true, aim: Math.PI / 2 };
    run(0.05);
    (one as Player).page.wish = {};
    // As `room/page.ts` does, when it hears of another blow.
    const from = { x: HERE.x, y: HERE.y, h: 0, dir: Math.PI / 2 };
    at(1).fight.seen(from, numberOfArm("pistol"));
    run(0.6);
    const [mine] = tin(0).played.filter((p) => p.name === "pistol");
    const [theirs] = tin(1).played.filter((p) => p.name === "pistol");
    expect(mine?.loud).toBeCloseTo(1, 1);
    expect(theirs?.loud).toBeLessThan((mine?.loud ?? 0) * 0.9);
    // From the left: the other one stands to the west of them.
    expect(theirs?.side).toBeLessThan(-0.3);
    expect(theirs?.dull).toBeLessThan(mine?.dull ?? 0);
  });

  test("a click when it is empty, and another weapon in their hands", () => {
    put(0, 0);
    run(0.3);
    const { fight } = at(0);
    fight.give("pistol");
    fight.take(numberOfArm("pistol"));
    run(0.4);
    expect(tin(0).names()).toContain("arms");
    fight.wear(fight.gear.map((left, n) => (n === numberOfArm("pistol") ? 0 : left)));
    (all[0] as Player).page.wish = { fire: true, tap: true, aim: 0 };
    run(0.3);
    expect(tin(0).names()).toContain("empty");
  });

  test("steps, and faster ones for who runs", () => {
    put(0, 0);
    run(0.2);
    const steps = () => tin(0).count("stepA", "stepB");
    (all[0] as Player).page.wish = { toward: 0, push: 0.9 };
    run(2);
    const walked = steps();
    expect(walked).toBeGreaterThan(5);
    tin(0).played.length = 0;
    (all[0] as Player).page.wish = { toward: 0, push: 1, run: true };
    run(2);
    expect(steps()).toBeGreaterThan(walked);
  });

  test("a friend who walks up to you: you hear their steps come closer, and nobody else's far away", () => {
    put(0, 0);
    put(1, 24);
    run(0.6);
    const steps = () => tin(0).played.filter((p) => p.name === "stepA" || p.name === "stepB");
    for (const { tin: t } of all) t.played.length = 0;
    (all[1] as Player).page.wish = { toward: Math.PI, push: 0.9 };
    run(1);
    const far = steps().length;
    run(4);
    const [first, last] = [steps()[0], steps()[steps().length - 1]];
    expect(steps().length).toBeGreaterThan(far + 4);
    expect(last?.loud ?? 0).toBeGreaterThan((first?.loud ?? 0) * 1.5);
    // From the east.
    expect(first?.side).toBeGreaterThan(0.2);
    // They stand still again.
    (all[1] as Player).page.wish = {};
    run(0.6);
    tin(0).played.length = 0;
    run(1);
    expect(steps()).toEqual([]);
  });

  test("a blast: close by it is a blast, and far away it only rolls through the streets", () => {
    put(0, 0);
    put(1, 130);
    run(0.6);
    const car = carAt(18);
    run(0.4);
    Object.assign(car, { damage: 100, fuse: 0.1 });
    run(0.8);
    expect(tin(0).count("blast", "boom")).toBeGreaterThan(0);
    expect(tin(1).names()).not.toContain("blast");
  });

  test("it hurts, and what is almost over for them beats in their ears", () => {
    put(0, 0);
    put(1, 10);
    run(0.3);
    at(0).hurt(30);
    run(0.2);
    expect(tin(0).count("ow", "uh")).toBe(1);
    expect(tin(0).names()).not.toContain("heart");
    run(0.8);
    at(0).hurt(55);
    run(1.5);
    expect(tin(0).names()).toContain("heart");
    at(0).hurt(100);
    run(0.2);
    expect(tin(0).names()).toContain("down");
  });

  test("money: a few coins, or the drawer of a till", () => {
    put(0, 0);
    run(0.3);
    const purse = room.live.guests.get("p0");
    if (!purse) throw new Error("p0 is not here");
    purse.money += 40;
    run(0.4);
    expect(tin(0).names()).toEqual(["coin"]);
    purse.money += 900;
    run(0.4);
    expect(tin(0).names()).toEqual(["coin", "cash"]);
  });

  test("thunder comes after the light, also for who does not want to see that", () => {
    put(0, 0);
    run(0.2);
    sky = { ...NOON, weather: weatherAt("storm", 0, 0), flash: 0.8 };
    run(0.05);
    expect(tin(0).names()).not.toContain("thunder");
    sky = { ...sky, flash: 0 };
    run(3.5);
    expect(tin(0).count("thunder")).toBe(1);
  });

  test("the quota is in, and the bell when the day is almost over", () => {
    const { ears, page, tin: t } = all[0] as Player;
    const day = (left: number, banked: number) => ({ day: 1, left, banked, quota: 5000 });
    ears.listen(page.me, NOON, 0.05, day(200, 0));
    ears.listen(page.me, NOON, 0.05, day(121, 4999));
    expect(t.names()).toEqual([]);
    ears.listen(page.me, NOON, 0.05, day(119, 5000));
    expect(t.names()).toEqual(["quota", "bong"]);
    ears.listen(page.me, NOON, 0.05, day(118, 6000));
    expect(t.names()).toHaveLength(2);
  });
});

describe("what goes on", () => {
  beforeEach(() => {
    open(2);
    carAt(0, 1.6);
    put(0, 0);
    put(1, 1.2);
    run(0.6);
  });

  test("the door, the starter, and an engine that revs higher with more gas", () => {
    expect(tin(0).loud("carLow")).toBe(0);
    getIn(0);
    expect(at(0).hero.car).not.toBeNull();
    expect(tin(0).names()).toEqual(expect.arrayContaining(["door", "start"]));
    const rests = [...tin(0).now.values()].find((k) => k.name === "carLow");
    expect(rests?.loud).toBeGreaterThan(0);
    (all[0] as Player).page.wish = { gas: 1 };
    run(1.2);
    const goes = [...tin(0).now.values()].filter((k) => k.name.startsWith("car"));
    expect(Math.max(...goes.map((k) => k.loud ?? 0))).toBeGreaterThan((rests?.loud ?? 0) * 1.3);
    expect(tin(0).loud("rolls")).toBeGreaterThan(0.02);
    // Whoever stands there hears it drive off.
    expect([...tin(1).now.keys()].some((id) => id.endsWith(":motor"))).toBe(true);
  });

  test("the horn: they both hear it, as long as somebody leans on it", () => {
    getIn(0);
    (all[0] as Player).page.wish = { horn: true };
    run(0.5);
    expect(tin(0).loud("horn")).toBe(1);
    expect(tin(1).loud("horn")).toBeGreaterThan(0.5);
    (all[0] as Player).page.wish = {};
    run(0.5);
    expect(tin(0).loud("horn")).toBe(0);
    expect(tin(1).loud("horn")).toBe(0);
  });

  test("the radio: who drives picks, and who rides along hears the same", () => {
    getIn(0);
    getIn(1);
    expect(at(1).hero.rides).not.toBeNull();
    const [a, b] = all as [Player, Player];
    const heard = (n: number) => matesOf((all[n] as Player).page);
    a.dial.pick(at(0), heard(0), 2);
    run(0.5);
    expect(at(0).radio).toBe(2);
    expect(a.dial.now(at(0), heard(0))).toMatchObject({ station: 2, from: "car", own: true });
    expect(b.dial.now(at(1), heard(1))).toMatchObject({ station: 2, from: "car", own: false });
    expect(b.dial.turn(at(1), heard(1))).toBe(false);
    // All the way round, past off.
    for (let k = 0; k < STATIONS.length + 1; k++) expect(a.dial.turn(at(0), heard(0))).toBe(true);
    expect(a.dial.now(at(0), heard(0)).station).toBe(2);
    // Out of the car it comes through the windows.
    at(1).use();
    run(0.6);
    expect(at(1).hero.rides).toBeNull();
    const outside = b.dial.now(at(1), heard(1));
    expect(outside).toMatchObject({ station: 2, from: null });
    expect(outside.loud).toBeLessThan(0.6);
    expect(outside.dull).toBeLessThan(1000);
    a.dial.pick(at(0), heard(0), 0);
    run(0.4);
    expect(b.dial.now(at(1), heard(1)).station).toBe(0);
  });

  test("the radio on a phone plays anywhere, nobody else hears it, and it goes on in a car", () => {
    const [a, b] = all as [Player, Player];
    const plays = (p: Player) => p.dial.now(p.page.me, matesOf(p.page));
    const pick = (p: Player, n: number) => p.dial.pick(p.page.me, matesOf(p.page), n);
    expect(plays(a)).toMatchObject({ station: 0, from: "phone", own: true });
    expect(pick(a, 3)).toBe(true);
    run(0.4);
    expect(plays(a)).toMatchObject({ station: 3, from: "phone", own: true });
    // On their own ears.
    expect(at(0).radio).toBe(0);
    expect(plays(b).station).toBe(0);
    getIn(0);
    expect(plays(a)).toMatchObject({ station: 3, from: "car", own: true });
    expect(at(0).radio).toBe(3);
    // Another station in the car is the one they still hear when they get out.
    expect(pick(a, 5)).toBe(true);
    at(0).use();
    run(0.6);
    expect(at(0).hero.car).toBeNull();
    expect(plays(a)).toMatchObject({ station: 5, from: "phone" });
    // And one key goes on to the next, past the last one to off.
    for (let k = 5; k <= STATIONS.length; k++) a.dial.turn(at(0), matesOf(a.page));
    expect(plays(a)).toMatchObject({ station: 0, from: "phone" });
  });

  test("shots in a crowd: they scream, and go on as long as they run", () => {
    const { people } = room.live.flow;
    const [kind] = FOLK.filter((k) => k.name === "walker");
    for (let k = 0; k < 12; k++) {
      const [turn, far] = [k * 2.4, 6 + (k % 4) * 3];
      const [x, y] = [HERE.x + Math.cos(turn) * far, HERE.y + Math.sin(turn) * far];
      people.join(x, y, lookOf(kind as Kind, k * 7919));
    }
    run(0.6);
    for (const { tin: t } of all) t.played.length = 0;
    expect(tin(0).loud("uproar")).toBeLessThan(0.05);
    room.live.town.bang(HERE.x, HERE.y, null);
    run(3);
    const screams = () => tin(0).count("scream", "screamLow", "shriek", "yell", "help", "helpLow");
    const many = screams();
    expect(many).toBeGreaterThan(8);
    expect(tin(0).loud("uproar")).toBeGreaterThan(0.3);
    // Not all of them with the same voice.
    const voices = tin(0).names();
    expect(new Set(voices).size).toBeGreaterThan(3);
    run(9);
    const last = screams();
    expect(last).toBeGreaterThan(many);
    run(3);
    expect(screams()).toBe(last);
    expect(tin(0).loud("uproar")).toBeLessThan(0.05);
  });

  test("a street has the hum of the city, and rain and night change it", () => {
    run(3);
    const day = tin(0).loud("city");
    expect(day).toBeGreaterThan(0.1);
    expect(tin(0).loud("rain")).toBe(0);
    sky = { ...NOON, hour: 2, weather: weatherAt("rain", 0, 0) };
    run(4);
    expect(tin(0).loud("city")).toBeLessThan(day);
    expect(tin(0).loud("rain")).toBeGreaterThan(0.3);
    expect(tin(0).loud("birds")).toBeLessThan(0.05);
    // In a car it falls on the roof.
    expect(tin(0).loud("roof")).toBe(0);
    getIn(0);
    expect(tin(0).loud("rain")).toBe(0);
    expect(tin(0).loud("roof")).toBeGreaterThan(0.2);
  });

  test("fire crackles, and stops when it is out", () => {
    at(0).mess.ignite(at(0).hero, 1);
    run(0.2);
    expect(tin(0).loud("burning")).toBeGreaterThan(0.3);
    at(0).mess.fires.clear();
    run(0.2);
    expect(tin(0).loud("burning")).toBe(0);
  });

  test("oil that burns on the sea crackles too, from its edge", () => {
    const { x, y } = at(0).hero;
    const patch = { id: 1, stamp: 0, x: x + 14, y, wide: 9, old: 60, lit: 5, burns: 60, by: null };
    // Of the town that runs it, so their page hears of it as well.
    room.live.town.systems.oil.all.push(patch);
    run(0.6);
    expect(tin(0).loud("burning")).toBeGreaterThan(0.3);
    patch.lit = 60;
    run(12);
    expect(tin(0).loud("burning")).toBe(0);
  });

  test("a ship that burns sounds the alarm of ships: seven short ones and a long one", () => {
    const blasts: number[] = [];
    let on = 0;
    for (let t = 0; t < 9.9; t += 0.01) {
      if (abandons(t)) on += 0.01;
      else if (on > 0) {
        blasts.push(on);
        on = 0;
      }
    }
    expect(blasts.map((b) => (b < 1 ? "short" : "long"))).toEqual([
      ...Array.from({ length: 7 }, () => "short"),
      "long",
    ]);
    expect(abandons(-1)).toBe(false);
  });
});
