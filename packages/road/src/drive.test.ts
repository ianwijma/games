import { describe, expect, it } from "vitest";
import { drives } from "./bot";
import { KINDS, laneX, STREAM, type Vehicle } from "./course";
import {
  type Drive,
  drag,
  HOT,
  hold,
  MINE,
  newDrive,
  RULES,
  type Rules,
  STEP,
  type Steer,
  step,
  type Told,
  tap,
  timesOf,
} from "./drive";

const rules = (more: Partial<Rules>): Rules => ({ ...RULES, ...more });
/** A road with only what you put on it. */
function empty(more: Partial<Rules> = {}): Drive {
  const drive = newDrive(1, rules(more));
  drive.traffic = [];
  drive.next = 1e9;
  return drive;
}
function put(drive: Drive, lane: number, ahead: number, more: Partial<Vehicle> = {}): Vehicle {
  const v: Vehicle = {
    ...{ id: drive.ids++, row: drive.rows++, kind: "car", look: 0, lane, to: lane, off: 0 },
    ...{ at: drive.u + ahead + (KINDS.car.long + MINE.long) / 2, x: laneX(lane), blinks: -1 },
    ...{ inWay: false, spare: 9, room: 9, passed: false, touched: false, ...more },
  };
  drive.traffic.push(v);
  return v;
}
/** So many seconds, and everything that was told in them. */
function run(drive: Drive, seconds: number, each: () => void = () => {}): Told[] {
  const all: Told[] = [];
  for (let k = 0; k < seconds / STEP && !drive.over; k++) {
    each();
    step(drive);
    all.push(...drive.told);
  }
  return all;
}
const closing = (drive: Drive) => drive.speed - STREAM;

describe("the way through", () => {
  for (const steer of ["lanes", "thumb", "hold"] satisfies Steer[]) {
    it(`is always there for ${steer}, for four minutes`, () => {
      for (let seed = 1; seed <= 12; seed++) {
        // Some lean over to the next lane more than others. One of them has to get there.
        const all = [1.1, 0.8].some((lean) => {
          const drive = newDrive(seed, rules({ steer, scrape: "end", pace: "normal" }));
          run(drive, 240, () => drives(drive, { lean }));
          return !drive.over;
        });
        expect([seed, all]).toEqual([seed, true]);
      }
    });
  }
  it("is there too for somebody who is always as fast as near misses can make them", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const drive = newDrive(seed, rules({ steer: "lanes", scrape: "end" }));
      run(drive, 150, () => {
        drive.rush = 22;
        drives(drive);
      });
      expect([seed, drive.over]).toEqual([seed, null]);
    }
  });
  it("is never standing still: without hands it ends soon", () => {
    const times = Array.from({ length: 60 }, (_, seed) => {
      const drive = newDrive(seed, rules({ scrape: "end" }));
      run(drive, 60);
      return drive.time;
    }).sort((a, b) => a - b);
    expect(times[30]).toBeLessThan(6);
    expect(times[0]).toBeGreaterThan(1.5);
  });
});

describe("a drive", () => {
  it("is the same again from the same seed and the same hands", () => {
    const [a, b] = [newDrive(7), newDrive(7)];
    run(a, 40, () => drives(a));
    run(b, 40, () => drives(b));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // Plain JSON: it goes on from a copy as well.
    const copy = JSON.parse(JSON.stringify(a)) as Drive;
    run(a, 5, () => drives(a));
    run(copy, 5, () => drives(copy));
    expect(copy.far).toBe(a.far);
  });
  it("has the same road for everybody with that seed, however they drive", () => {
    const [calm, wild] = [newDrive(5), newDrive(5)];
    const seen = [calm, wild].map((drive, k) => {
      const rows = new Map<number, string>();
      run(drive, 45, () => {
        if (k === 1) drive.rush = 15;
        drives(drive);
        for (const v of drive.traffic) rows.set(v.id, [v.at, v.lane, v.to, v.kind].join());
      });
      return rows;
    });
    expect(wild.far).toBeGreaterThan(calm.far + 300);
    for (const [id, car] of seen[0] ?? []) expect(seen[1]?.get(id)).toBe(car);
  });
  it("only goes faster", () => {
    const drive = empty();
    let was = drive.speed;
    run(drive, 120, () => {
      expect(drive.speed).toBeGreaterThanOrEqual(was);
      was = drive.speed;
    });
    expect(drive.speed * 3.6).toBeGreaterThan(280);
  });
  it("a metre is a point without near misses", () => {
    const drive = empty();
    run(drive, 10);
    expect(drive.points).toBeCloseTo(drive.far, 6);
  });
});

describe("steering", () => {
  it("a tap is one lane, in about a sixth of a second", () => {
    const drive = empty({ steer: "lanes" });
    tap(drive, 1);
    run(drive, 0.2);
    expect(drive.x).toBeGreaterThan(laneX(1) + 3.4 * 0.85);
    run(drive, 0.4);
    expect(drive.x).toBeCloseTo(laneX(2), 2);
  });
  it("two quick taps are two lanes, and the edge is the edge", () => {
    const drive = empty({ steer: "lanes" });
    for (let k = 0; k < 9; k++) tap(drive, 1);
    run(drive, 1);
    expect(drive.x).toBeCloseTo(laneX(3), 2);
  });
  it("the car comes after the thumb, and not past it", () => {
    const drive = empty({ steer: "thumb" });
    drag(drive, 2);
    let most = -9;
    run(drive, 0.6, () => {
      most = Math.max(most, drive.x);
    });
    expect(drive.x).toBeCloseTo(laneX(1) + 2, 2);
    expect(most).toBeLessThan(laneX(1) + 2.02);
  });
  it("holding goes on until you let go, and the rail holds it", () => {
    const drive = empty({ steer: "hold" });
    hold(drive, 1);
    const told = run(drive, 3);
    expect(told.filter((t) => t.what === "rail").length).toBeGreaterThan(0);
    expect(Math.abs(drive.x)).toBeLessThan(6.5);
    hold(drive, 0);
    run(drive, 0.3);
    expect(Math.abs(drive.vx)).toBeLessThan(0.3);
  });
});

describe("near misses", () => {
  it("getting out of the way late is one, and early is none", () => {
    for (const [seconds, grade] of [
      [1.2, undefined],
      [0.42, 1],
      [0.27, 2],
    ] as const) {
      const drive = empty({ steer: "lanes" });
      put(drive, 1, closing(drive) * 2);
      const told = run(drive, 3, () => {
        const v = drive.traffic[0];
        if (!v || drive.lane !== 1) return;
        const gap = v.at - drive.u - (KINDS.car.long + MINE.long) / 2;
        // The car needs a moment to be out of the way.
        if (gap / closing(drive) < seconds + 0.06) tap(drive, 1);
      });
      expect(drive.over).toBe(null);
      expect(told.find((t) => t.what === "near")?.grade).toBe(grade);
    }
  });
  it("close beside it is one", () => {
    const drive = empty({ steer: "thumb" });
    put(drive, 2, 40);
    // Its side is 1.7 - 0.925 = 0.775 from the middle, and mine is 0.9 wide: 0.2 m of room.
    drag(drive, 0.775 - 0.9 - 0.2 - laneX(1));
    const told = run(drive, 4);
    expect(told.find((t) => t.what === "near")).toMatchObject({ side: 1, grade: 2 });
    expect(told.filter((t) => t.what === "pass")).toHaveLength(1);
  });
  it("in a row they count more, until you wait too long", () => {
    const drive = empty({ gives: "both" });
    drive.chain = 2;
    drive.left = 1;
    expect(timesOf(drive)).toBe(3);
    run(drive, 1.1);
    expect(timesOf(drive)).toBe(1);
  });
  it("give speed, points or both", () => {
    const given = (gives: Rules["gives"]) => {
      const drive = empty({ gives, steer: "thumb" });
      put(drive, 2, 20);
      drag(drive, 0.775 - 0.9 - 0.2 - laneX(1));
      run(drive, 3);
      return [drive.rush > 1, timesOf(drive) > 1];
    };
    expect(given("speed")).toEqual([true, false]);
    expect(given("points")).toEqual([false, true]);
    expect(given("both")).toEqual([true, true]);
  });
});

describe("bumps", () => {
  it("into the back of something is always the end", () => {
    for (const scrape of ["end", "police"] as const) {
      const drive = empty({ scrape });
      const v = put(drive, 1, 30);
      const told = run(drive, 5);
      expect(drive.over).toBe("crash");
      expect(told.at(-1)).toEqual({ what: "over", id: v.id, why: "crash" });
    }
  });
  it("a tenth of a second too late is still in time, and it is the closest near miss", () => {
    const drive = empty({ steer: "lanes", scrape: "end" });
    put(drive, 1, closing(drive) * 2);
    const told = run(drive, 3, () => {
      const v = drive.traffic[0];
      if (!v || drive.lane !== 1) return;
      const gap = v.at - drive.u - (KINDS.car.long + MINE.long) / 2;
      if (gap / closing(drive) < 0.115) tap(drive, 1);
    });
    expect(drive.over).toBe(null);
    expect(told.find((t) => t.what === "near")?.grade).toBe(3);
  });
  it("a scrape costs speed and brings the police, and the second one is the end", () => {
    const drive = empty({ steer: "lanes", scrape: "police" });
    // Beside you, and you steer into it.
    put(drive, 2, -4);
    tap(drive, 1);
    const told = run(drive, 0.5);
    expect(told.filter((t) => t.what === "scrape")).toHaveLength(1);
    expect(drive.over).toBe(null);
    expect(drive.lane).toBe(1);
    expect(drive.hot).toBeGreaterThan(HOT - 1);
    run(drive, 1);
    put(drive, 2, -4);
    tap(drive, 1);
    run(drive, 0.5);
    expect(drive.over).toBe("caught");
  });
  it("the police gives up when you drive well for a while", () => {
    const drive = empty({ steer: "lanes", scrape: "police" });
    put(drive, 2, -4);
    tap(drive, 1);
    run(drive, HOT + 0.5);
    expect(drive.hot).toBe(0);
    put(drive, 2, -4);
    tap(drive, 1);
    run(drive, 0.5);
    expect(drive.over).toBe(null);
  });
  it("with the hard rule a scrape is the end too", () => {
    const drive = empty({ steer: "lanes", scrape: "end" });
    put(drive, 2, -4);
    tap(drive, 1);
    run(drive, 0.5);
    expect(drive.over).toBe("crash");
  });
});

describe("somebody who changes lanes", () => {
  it("blinks first, and is there before you are", () => {
    const drive = empty({ steer: "lanes" });
    const v = put(drive, 3, closing(drive) * 3, { to: 2 });
    let moved = -1;
    let blinked = -1;
    run(drive, 4, () => {
      const left = (v.at - drive.u - 4.35) / closing(drive);
      if (blinked < 0 && v.blinks >= 0) blinked = left;
      if (moved < 0 && Math.abs(v.x - laneX(3)) > 0.1) moved = left;
    });
    expect(blinked - moved).toBeGreaterThan(0.6);
    expect(moved).toBeGreaterThan(1);
    expect(v.x).toBeCloseTo(laneX(2), 3);
  });
});
