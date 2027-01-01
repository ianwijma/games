/** How every boat feels: that they answer at once, that they are not all the same, and what waves do to them. */
import { describe, expect, test } from "vitest";
import { afloat, bobs, type Float, sails, type Water } from "./boat";
import { type Car, HANDS_OFF, parked, STEP, type Steering, speedOf } from "./car";
import { vehicleOf } from "./vehicles";
import { DRIVES } from "./vehicles/drives";

const SMALL = ["bobber", "splashback", "aquaholic", "patrol-boat"] as const;
const BIG = ["knot-guilty", "pushover", "reel-deal", "ferrywell", "dead-weight"] as const;
const RACING = ["tunnel-vision", "sea-ya", "shallow-grave", "jet-lag"] as const;
const topOf = (name: string) => DRIVES[vehicleOf(name).drive].top;

function launch(name: string, v = 0) {
  const b: Car = parked(vehicleOf(name), 0, 0, 0);
  const f: Float = afloat();
  b.vx = v;
  /** Sails for so long, or until `done`. Gives back how many seconds that took. */
  const run = (
    seconds: number,
    wish: Partial<Steering>,
    done: () => boolean = () => false,
    water?: Water,
  ) => {
    let t = 0;
    for (; t < seconds && !done(); t += STEP) sails(b, f, { ...HANDS_OFF, ...wish }, STEP, water);
    return t;
  };
  return { b, f, run };
}
/** Seconds to go from standing still to nearly full speed, to turn right round at that speed, and metres it glides then. */
function feelOf(name: string) {
  const top = topOf(name);
  const { b, run } = launch(name);
  const speeds = run(60, { push: 1, toward: 0 }, () => speedOf(b) > top * 0.9);
  run(20, { push: 1, toward: 0 });
  const most = speedOf(b);
  const { x } = b;
  run(60, {}, () => speedOf(b) < 0.5);
  const glides = b.x - x;
  const other = launch(name, top);
  let turned = 0;
  let was = 0;
  const turns = other.run(90, { gas: 1, turn: 1 }, () => {
    turned += Math.abs(other.b.dir - was);
    was = other.b.dir;
    return turned > Math.PI;
  });
  return { speeds, most, glides, turns };
}

describe("every boat", () => {
  test("reaches the speed it is made for", () => {
    for (const name of [...SMALL, ...BIG]) {
      const { most } = feelOf(name);
      expect(most / topOf(name), name).toBeGreaterThan(0.93);
      expect(most / topOf(name), name).toBeLessThan(1.05);
    }
  });

  test("the fast ones answer at once, as in an arcade (row 467)", () => {
    const { speeds, glides, turns } = feelOf("splashback");
    expect(speeds).toBeLessThan(5);
    expect(glides).toBeGreaterThan(20);
    expect(glides).toBeLessThan(55);
    expect(turns).toBeLessThan(4.2);
  });

  test("they do not all feel the same: the bigger, the slower it turns and the longer it needs", () => {
    const feels = (names: readonly string[]) => names.map((n) => feelOf(n));
    const [bobber, splashback, aquaholic] = feels(["bobber", "splashback", "aquaholic"]);
    if (!bobber || !splashback || !aquaholic) throw new Error("no boats");
    expect(bobber.turns).toBeLessThan(splashback.turns * 0.75);
    expect(aquaholic.turns).toBeGreaterThan(splashback.turns * 1.15);
    expect(splashback.most).toBeGreaterThan(aquaholic.most * 1.25);
    expect(aquaholic.most).toBeGreaterThan(bobber.most * 1.2);
    const [, tug, trawler, ferry, barge] = feels(BIG);
    if (!tug || !trawler || !ferry || !barge) throw new Error("no boats");
    expect(tug.turns).toBeGreaterThan(splashback.turns);
    expect(trawler.turns).toBeGreaterThan(tug.turns * 1.2);
    expect(ferry.turns).toBeGreaterThan(trawler.turns * 1.4);
    expect(barge.turns).toBeGreaterThan(ferry.turns);
    expect(barge.speeds).toBeGreaterThan(ferry.speeds);
    expect(ferry.glides).toBeGreaterThan(splashback.glides * 2);
  });

  test("goes where a thumb points and stays there, without going to and fro", () => {
    for (const name of [...SMALL, ...BIG]) {
      const { b, run } = launch(name, topOf(name) * 0.8);
      run(40, { push: 1, toward: 1 }, () => b.dir > 0.97);
      let most = 0;
      run(8, { push: 1, toward: 1 }, () => {
        most = Math.max(most, Math.abs(b.dir - 1));
        return false;
      });
      expect(most, name).toBeLessThan(0.2);
      expect(Math.abs(b.dir - 1), name).toBeLessThan(0.04);
    }
  });

  test("stops with the button of the brake, and goes backwards when a thumb points behind it", () => {
    for (const name of SMALL) {
      const { b, run } = launch(name, topOf(name));
      const stops = run(8, { hand: true }, () => speedOf(b) < 1);
      expect(stops, name).toBeLessThan(4);
      Object.assign(b, { vx: 0, vy: 0, spin: 0, dir: 0 });
      const { x } = b;
      run(3, { push: 1, toward: Math.PI });
      expect(b.x, name).toBeLessThan(x - 2);
    }
  });
});

/** Tops 12 metres apart that come straight at it, so high. */
const waves =
  (high: number): Water =>
  (x) =>
    (high / 2) * Math.sin((x / 12) * Math.PI * 2);

describe("boats that race (row 470)", () => {
  test("all of them are faster than anything else on the water, also than the police", () => {
    const police = topOf("patrol-boat");
    for (const name of RACING) {
      expect(topOf(name), name).toBeGreaterThan(police);
      const { most } = feelOf(name);
      expect(most / topOf(name), name).toBeGreaterThan(0.95);
      expect(most / topOf(name), name).toBeLessThan(1.05);
    }
  });

  test("each has something of its own: the fastest, the widest turns, the quickest away, and the smallest", () => {
    const [tunnel, fast, sprint, ski] = RACING.map((name) => feelOf(name));
    if (!tunnel || !fast || !sprint || !ski) throw new Error("no boats");
    expect(tunnel.most).toBeGreaterThan(fast.most * 1.15);
    expect(fast.turns).toBeGreaterThan(tunnel.turns * 1.8);
    expect(sprint.speeds).toBeLessThan(ski.speeds);
    expect(sprint.speeds).toBeLessThan(tunnel.speeds * 0.8);
    expect(sprint.turns).toBeLessThan(tunnel.turns);
  });

  /** One big wave, and flat water behind it. */
  const ramp: Water = (x) => (x > 20 && x < 44 ? 1.3 * Math.sin(((x - 20) / 24) * Math.PI) : 0);

  test("a tunnel boat that flies too long at full speed goes over once, all the way round, and sails on", () => {
    const { b, f, run } = launch("tunnel-vision", topOf("tunnel-vision"));
    let turned = 0;
    const wish = { push: 1, toward: 0 };
    run(
      2.6,
      wish,
      () => {
        turned = Math.max(turned, f.pitch);
        return false;
      },
      ramp,
    );
    expect(f.loops).toBe(1);
    expect(turned).toBeGreaterThan(5.5);
    expect(speedOf(b)).toBeLessThan(topOf("tunnel-vision") * 0.75);
    run(6, wish);
    expect(f.over).toBe(0);
    expect(Math.abs(f.pitch)).toBeLessThan(0.3);
    expect(speedOf(b)).toBeGreaterThan(topOf("tunnel-vision") * 0.9);
    expect(f.loops).toBe(1);
  });

  test("with less gas it stays the right way up, and no other boat ever goes over", () => {
    const loops = (name: string, push: number) => {
      const { f, run } = launch(name, topOf(name) * push);
      run(8, { push, toward: 0 }, undefined, ramp);
      return f.loops;
    };
    expect(loops("tunnel-vision", 1)).toBeGreaterThan(0);
    expect(loops("tunnel-vision", 0.6)).toBe(0);
    for (const name of [...RACING.slice(1), ...SMALL]) expect(loops(name, 1), name).toBe(0);
  });

  test("a go-fast cuts through waves that throw the others about", () => {
    const part = (name: string) => {
      const { b, run } = launch(name);
      run(30, { push: 1, toward: 0 }, undefined, waves(0.6));
      return b.x / 30 / topOf(name);
    };
    const own = part("sea-ya");
    for (const name of ["tunnel-vision", "shallow-grave", "jet-lag"]) {
      expect(own, name).toBeGreaterThan(part(name) * 1.05);
    }
  });

  test("one with a pump hardly steers without gas, and a boat with an engine behind it still does", () => {
    const turned = (name: string) => {
      const { b, run } = launch(name, 15);
      run(0.8, { gas: 0, turn: 1 });
      return Math.abs(b.dir);
    };
    expect(turned("jet-lag")).toBeLessThan(turned("bobber") * 0.5);
    expect(turned("shallow-grave")).toBeLessThan(turned("splashback") * 0.6);
  });
});

describe("waves", () => {
  test("a fast one flies off them and comes down, a slow one goes over them, a big one hardly moves", () => {
    const jump = (name: string, part = 1) => {
      const { f, run } = launch(name, topOf(name) * part);
      let [high, hits] = [0, 0];
      const wish = { push: part, toward: 0 };
      run(
        10,
        wish,
        () => {
          high = Math.max(high, f.z);
          return false;
        },
        waves(0.6),
      );
      hits = f.hits;
      return { high, hits };
    };
    const fast = jump("splashback");
    expect(fast.hits).toBeGreaterThan(3);
    expect(fast.high).toBeGreaterThan(0.5);
    expect(fast.high).toBeLessThan(3.5);
    expect(jump("splashback", 0.15).hits).toBe(0);
    const big = jump("ferrywell");
    expect(big.hits).toBe(0);
    expect(big.high).toBeLessThan(0.3);
  });

  test("it still gets through a storm, and keeps most of its speed", () => {
    for (const name of [...SMALL, ...BIG]) {
      const { b, run } = launch(name);
      run(30, { push: 1, toward: 0 }, undefined, waves(0.5));
      expect(b.x / 30 / topOf(name), name).toBeGreaterThan(0.45);
      expect(Math.abs(b.y), name).toBeLessThan(1);
    }
  });

  test("with nobody at the wheel no wave takes it away, and it still goes up and down", () => {
    const b = parked(vehicleOf("bobber"), 3, 0, 0);
    const f = afloat();
    let [low, high] = [0, 0];
    let t = 0;
    const water: Water = (x) => 0.3 * Math.sin(x * 0.5 - t * 2);
    for (; t < 20; t += STEP) {
      sails(b, f, HANDS_OFF, STEP, water, [6, 3], false);
      [low, high] = [Math.min(low, f.z), Math.max(high, f.z)];
    }
    expect(Math.hypot(b.x - 3, b.y)).toBeLessThan(0.5);
    expect(high - low).toBeGreaterThan(0.3);
    // On the page of somebody else it does that too, without moving at all.
    const other = parked(vehicleOf("bobber"), 3, 0, 0);
    const g = afloat();
    for (t = 0; t < 5; t += STEP) bobs(other, g, STEP, water);
    expect([other.x, other.y]).toEqual([3, 0]);
    expect(Math.abs(g.z)).toBeGreaterThan(0.01);
  });
});
