/**
 * What the owner's device does when a page says that somebody pulled the chain of a big door, or put something on a truck: what it looks up
 * itself, and for whom it is. That it asks the rules, and when it does not: `room/hear.test.ts` has every situation of every report.
 */
import { expect, test } from "vitest";
import type { Host } from "../../room/part";
import type { Visitor } from "../../room/visitor";
import { WAREHOUSES } from "./host";
import { CITY, HALL, thing, truck } from "./testwarehouse";

function begin() {
  const said: unknown[][] = [];
  const says =
    (name: string, gives?: unknown) =>
    (...all: unknown[]) => {
      said.push([name, ...all]);
      return gives;
    };
  const car = truck("flatbed", 1, 1);
  const host = {
    town: {
      flow: { city: CITY },
      stands: { unitOf: says("unitOf", HALL) },
      systems: { warehouses: { liftGate: says("liftGate"), loadsUp: says("loadsUp", true) } },
    },
    find: says("find", car),
  } as unknown as Host;
  const kerbs = [thing("spot:1:0", 7, 8), thing("spot:0:0", 7, 8), thing("spot:0:3", 7, 8)];
  const somebody = (more: object = {}) =>
    ({
      hero: { x: 30, y: 40, car: null, rides: null, ...more },
      near: { kerbs },
    }) as never as Visitor;
  return { host, said, car, kerbs, somebody };
}

test("the hall is looked for where they stand, and it is them who opens it", () => {
  const { host, said, somebody } = begin();
  const ann = somebody();
  WAREHOUSES.gate(host, ann, ["gate", 4711]);
  expect(said).toEqual([
    ["unitOf", 4711, 30, 40],
    ["liftGate", ann, HALL],
  ]);
  expect(said[1]?.[1]).toBe(ann);
});

test("the thing is the one with that name close to them, and not that of another island", () => {
  const { host, said, car, kerbs, somebody } = begin();
  const ann = somebody();
  for (const key of ["spot:0:0", "spot:1:0", "spot:2:0"]) {
    WAREHOUSES.stock(host, ann, ["stock", key, "c:4"]);
  }
  const loads = said.filter(([name]) => name === "loadsUp");
  expect(loads.map(([, , k]) => kerbs.indexOf(k as never))).toEqual([1, 0]);
  for (const [, who, , on] of loads) expect([who === ann, on === car]).toEqual([true, true]);
  expect(said[0]).toEqual(["find", ann, "c:4"]);
});

test("whoever drives by then puts nothing on it. Of who rides along the owner's device believes it", () => {
  const { host, said, car, somebody } = begin();
  const loads = (more: object) => {
    said.length = 0;
    WAREHOUSES.stock(host, somebody(more), ["stock", "spot:0:0", "c:4"]);
    return said.some(([name]) => name === "loadsUp");
  };
  expect([loads({}), loads({ car }), loads({ rides: car })]).toEqual([true, false, true]);
});
