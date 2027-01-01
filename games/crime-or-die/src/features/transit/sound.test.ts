/** What somebody hears of the train that they are in: the gong when they get on, and the rails under it. What drives by: `sound/trains.test.ts`. */
import { expect, test, vi } from "vitest";
import { door } from "../../sound/ears/body";
import { train } from "../../sound/hums/trains";
import type { Hearing, Humming } from "../../sound/part";
import { EARS, HUMS } from "../../sound/parts";
import { rails, ride } from "./sound";

/** Two who listen, each with ears of their own. Only what these two parts ask of a world is in there. */
function listener() {
  const world = { hero: { x: 0, y: 0 }, travels: { now: null as object | null } };
  const play = vi.fn();
  const gong = ride();
  const hum = rails();
  let first = true;
  const looks = (seconds = 0.016) => {
    gong.listen({ world, out: { play }, first, dt: seconds } as unknown as Hearing);
    first = false;
  };
  const hears = (dt: number) => {
    const all = new Map<string, object>();
    hum.listen({ world, dt, all } as unknown as Humming);
    return all;
  };
  const rides = (title: string | null) => {
    world.travels.now = title === null ? null : { kind: "ride", title };
  };
  return { world, play, looks, hears, rides };
}

test("both are asked at their own place, the gong right behind the door", () => {
  expect([EARS.indexOf(ride), EARS.indexOf(door)]).toEqual([11, 10]);
  expect([HUMS.indexOf(rails), HUMS.indexOf(train)]).toEqual([HUMS.length - 2, HUMS.length - 1]);
});

test("the gong, once for who gets on, and not for who stays or gets off", () => {
  const [ann, bob] = [listener(), listener()];
  for (const who of [ann, bob]) who.looks();
  ann.rides("M1");
  ann.looks();
  ann.looks();
  bob.looks();
  expect([ann.play.mock.calls, bob.play.mock.calls]).toEqual([[["gong"]], []]);
  ann.rides(null);
  ann.looks();
  expect(ann.play).toHaveBeenCalledTimes(1);
  // In a station nothing of it is heard, and from one line into the other it is heard again.
  ann.world.travels.now = { kind: "station" };
  ann.looks();
  expect(ann.play).toHaveBeenCalledTimes(1);
  ann.rides("M1");
  ann.looks();
  ann.rides("M2");
  ann.looks();
  expect(ann.play).toHaveBeenCalledTimes(3);
});

test("who is on board already when they begin to listen hears no gong, nor who has nothing to travel with", () => {
  const ann = listener();
  ann.rides("M1");
  ann.looks();
  ann.looks();
  expect(ann.play).not.toHaveBeenCalled();
  Object.assign(ann.world, { travels: null });
  ann.looks();
  expect(ann.play).not.toHaveBeenCalled();
  expect(ann.hears(0.05).size).toBe(0);
});

test("the rails get louder, higher and clearer with the speed, and never jump", () => {
  const ann = listener();
  ann.rides("M1");
  const drives = (v: number, dt = 0.1) => {
    ann.world.hero.x += v * 0.6 * dt;
    ann.world.hero.y -= v * 0.8 * dt;
    return ann.hears(dt).get("train");
  };
  const at = (v: number) => {
    const part = Math.min(1, v / 22);
    return {
      name: "rails",
      loud: expect.closeTo(0.25 + part * 0.75, 6),
      rate: expect.closeTo(0.45 + part * 0.8, 6),
      dull: expect.closeTo(1200 + part * 2500, 4),
    };
  };
  expect(drives(0)).toEqual(at(0));
  // Three tenths of the way there in a tenth of a second.
  expect(drives(10)).toEqual(at(3));
  expect(drives(10)).toEqual(at(3 + 7 * 0.3));
  // However long it took, never past it.
  expect(drives(10, 0.5)).toEqual(at(10));
  // A jump on the map is no speed: 40 at most.
  expect(drives(900, 1)).toEqual(at(40));
  ann.rides(null);
  ann.hears(0.1);
  ann.rides("M1");
  // And it begins at nothing again.
  expect(drives(900)).toEqual(at(40 * 0.3));
});

test("each hears their own train, and who stands in the street none", () => {
  const [ann, bob] = [listener(), listener()];
  ann.rides("M1");
  for (let k = 0; k < 60; k++) {
    ann.world.hero.x += 1.1;
    bob.world.hero.x += 1.1;
    const all = [ann.hears(0.05), bob.hears(0.05)];
    expect(all.map((a) => [...a.keys()])).toEqual([["train"], []]);
  }
  bob.rides("T1");
  const [loud, soft] = [ann, bob].map((who) => who.hears(0.05).get("train") as { loud: number });
  expect(loud?.loud).toBeGreaterThan(0.8);
  expect(soft?.loud).toBeCloseTo(0.25, 6);
});
