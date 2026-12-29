import { describe, expect, it } from "vitest";
import { drives } from "./bot";
import { KINDS, laneX, STREAM, type Vehicle } from "./course";
import { type Drive, HOT, MINE, newDrive, STEP, step, type Told, tap, timesOf } from "./drive";

/** A road with only what you put on it. */
function empty(): Drive {
  const drive = newDrive(1);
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
/** Somebody who goes out of the way of one car when so many seconds are left. */
function dodge(seconds: number) {
  const drive = empty();
  put(drive, 1, closing(drive) * 2);
  const told = run(drive, 3, () => {
    const v = drive.traffic[0];
    if (!v || drive.lane !== 1) return;
    const gap = v.at - drive.u - (KINDS.car.long + MINE.long) / 2;
    if (gap / closing(drive) < seconds) tap(drive, 1);
  });
  return { drive, told };
}

describe("a drive", () => {
  it("is the same again from the same seed and the same hands", () => {
    const [a, b] = [newDrive(7), newDrive(7)];
    run(a, 30, () => drives(a));
    run(b, 30, () => drives(b));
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
      run(drive, 40, () => {
        if (k === 1) drive.rush = 15;
        drives(drive);
        for (const v of drive.traffic) rows.set(v.id, [v.at, v.lane, v.to, v.kind].join());
      });
      return rows;
    });
    expect(wild.far).toBeGreaterThan(calm.far + 300);
    for (const [id, car] of seen[0] ?? []) expect(seen[1]?.get(id)).toBe(car);
  });
  it("is quick from the start, and only goes faster", () => {
    const drive = empty();
    expect(drive.speed * 3.6).toBeGreaterThan(180);
    let was = drive.speed;
    run(drive, 90, () => {
      expect(drive.speed).toBeGreaterThanOrEqual(was);
      was = drive.speed;
    });
    expect(drive.speed * 3.6).toBeGreaterThan(300);
  });
  it("a metre is a point without near misses", () => {
    const drive = empty();
    run(drive, 10);
    expect(drive.points).toBeCloseTo(drive.far, 6);
  });
});

describe("steering", () => {
  it("a tap is one lane, in about a sixth of a second", () => {
    const drive = empty();
    tap(drive, 1);
    run(drive, 0.2);
    expect(drive.x).toBeGreaterThan(laneX(1) + 3.4 * 0.85);
    run(drive, 0.4);
    expect(drive.x).toBeCloseTo(laneX(2), 2);
  });
  it("many quick taps are many lanes, and the edge is the edge", () => {
    const drive = empty();
    for (let k = 0; k < 9; k++) tap(drive, 1);
    run(drive, 1);
    expect(drive.x).toBeCloseTo(laneX(3), 2);
  });
});

describe("near misses", () => {
  it.each([
    [1.2, undefined],
    [0.48, 1],
    [0.33, 2],
  ])("out of the way with %f seconds left is grade %s", (seconds, grade) => {
    const { drive, told } = dodge(seconds);
    expect(drive.over).toBe(null);
    expect(told.find((t) => t.what === "near")?.grade).toBe(grade);
    expect(told.filter((t) => t.what === "pass")).toHaveLength(1);
  });
  it("a tenth of a second too late is still in time, and it is the closest one", () => {
    const { drive, told } = dodge(0.115);
    expect(drive.over).toBe(null);
    expect(told.find((t) => t.what === "near")?.grade).toBe(3);
  });
  it("make you faster, and every metre counts more until you wait too long", () => {
    const { drive } = dodge(0.33);
    expect(drive.rush).toBeGreaterThan(1);
    expect(timesOf(drive)).toBe(2);
    run(drive, 3.3);
    expect(timesOf(drive)).toBe(1);
  });
  it("count five times at most", () => {
    const drive = empty();
    drive.chain = 40;
    expect(timesOf(drive)).toBe(5);
  });
});

describe("bumps", () => {
  it("into the back of something is the end", () => {
    const drive = empty();
    const v = put(drive, 1, 30);
    const told = run(drive, 5);
    expect(drive.over).toBe("crash");
    expect(told.at(-1)).toEqual({ what: "over", id: v.id, why: "crash" });
  });
  it("a scrape costs speed and brings the police, and the second one is the end", () => {
    const drive = empty();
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
  it("the police gives up when you drive well for a while, and says so once", () => {
    const drive = empty();
    put(drive, 2, -4);
    tap(drive, 1);
    const told = run(drive, HOT + 0.5);
    expect(drive.hot).toBe(0);
    expect(told.filter((t) => t.what === "free")).toHaveLength(1);
    put(drive, 2, -4);
    tap(drive, 1);
    run(drive, 0.5);
    expect(drive.over).toBe(null);
  });
});

describe("somebody who changes lanes", () => {
  it("blinks first, and is there before you are", () => {
    const drive = empty();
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
