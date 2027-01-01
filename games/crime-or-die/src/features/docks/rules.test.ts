/**
 * What the hook of a crane or the fork of a truck finds at a spot: a parked car, the top one of a pile of containers, or a car out of the
 * traffic. On a town of paper, where everything stands exactly where it just counts.
 */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import type { Kerb } from "../../play/kerb";
import type { Town } from "../../play/town";
import { Docks } from "./rules";

const AT = { x: 500, y: 300 };
const CAR = vehicleOf("tamsin");

function paper(vehicle = CAR) {
  const [kerbs, bodies]: [object[], object[]] = [[], []];
  const nearTo = vi.fn((_x: number, _y: number): object | null => ({ kerbs }));
  const town = {
    ...{ nearTo, flow: { bodies }, stands: { vehicleAt: () => vehicle } },
    unpark: (k: Kerb) => `${k.key} comes loose`,
    unstack: (k: Kerb) => `${k.key} off the pile`,
    outOfTraffic: (b: { name: string }) => `${b.name} out of the traffic`,
  } as unknown as Town;
  const docks = new Docks(town);
  /** What a hook finds so many metres from the spot, and so high up. */
  const finds = (h: number, dx = 0, dy = 0) => docks.liftable(AT.x + dx, AT.y + dy, h);
  /** It looks along the street that goes up on the map. */
  const stands = (key: string, more: object = {}) => {
    const k = { key, ...AT, dx: 0, dy: 1, h: 0, what: "car", ...more };
    kerbs.push(k);
    return k;
  };
  const drives = (name: string, more: object = {}) => {
    const b = {
      name,
      ...AT,
      h: 0,
      v: 0,
      s: 0,
      kind: "car",
      vehicle: CAR,
      long: 4,
      wide: 2,
      ...more,
    };
    const locate = (s: number, spot: { x: number; y: number }) =>
      Object.assign(spot, { x: b.x, y: b.y + s });
    bodies.push(Object.assign(b, { locate }));
    return b;
  };
  return { finds, stands, drives, nearTo };
}

describe("what stands there", () => {
  test("a parked car, from 0.3 metres beside it and not further", () => {
    const { finds, stands, nearTo } = paper();
    expect(finds(1)).toBeNull();
    stands("one");
    expect(finds(1)).toBe("one comes loose");
    expect(nearTo).toHaveBeenLastCalledWith(AT.x, AT.y);
    for (const way of [1, -1]) {
      expect(finds(1, 0, way * (CAR.long / 2 + 0.25))).toBe("one comes loose");
      expect(finds(1, 0, way * (CAR.long / 2 + 0.35))).toBeNull();
      expect(finds(1, way * (CAR.wide / 2 + 0.25))).toBe("one comes loose");
      expect(finds(1, way * (CAR.wide / 2 + 0.35))).toBeNull();
    }
  });

  test("when the hook is not more than 0.8 above its roof, wherever it stands", () => {
    for (const h of [0, 7]) {
      const { finds, stands } = paper();
      stands("one", { h });
      expect(finds(h + CAR.high + 0.75)).toBe("one comes loose");
      expect(finds(h + CAR.high + 0.85)).toBeNull();
    }
  });

  test("not by the end of something very long: its middle is at most 16 metres away, along both streets together", () => {
    const { finds, stands } = paper({ ...CAR, long: 60 });
    stands("one");
    expect(finds(1, 0.5, 15.4)).toBe("one comes loose");
    expect(finds(1, 0.5, 15.6)).toBeNull();
  });

  test("the top of a pile, as high as that is", () => {
    for (const box of [1, 2, 3]) {
      const { finds, stands } = paper();
      stands("pile", { box, what: "block" });
      const { high, long, wide } = vehicleOf(`steelbox${box}`);
      expect(finds(high + 0.75)).toBe("pile off the pile");
      expect(finds(high + 0.85)).toBeNull();
      expect(finds(high, 0, long / 2 + 0.25)).toBe("pile off the pile");
      expect(finds(high, 0, long / 2 + 0.35)).toBeNull();
      expect(finds(high, wide / 2 + 0.25)).toBe("pile off the pile");
      expect(finds(high, wide / 2 + 0.35)).toBeNull();
    }
  });

  test("nothing else, and of two cars the first", () => {
    const { finds, stands } = paper();
    stands("a tree", { what: "tree" });
    stands("a bin", { what: "loose" });
    expect(finds(1)).toBeNull();
    stands("far", { x: AT.x + 40 });
    stands("one");
    stands("two");
    expect(finds(1)).toBe("one comes loose");
  });
});

describe("what drives there", () => {
  test("a car out of the traffic, when nothing stands there and also when nobody is close", () => {
    const { finds, stands, drives, nearTo } = paper();
    drives("a car");
    expect(finds(1)).toBe("a car out of the traffic");
    expect(finds(1, 0, 2.25)).toBe("a car out of the traffic");
    expect(finds(1, 0, 2.35)).toBeNull();
    expect(finds(1, 1.25)).toBe("a car out of the traffic");
    expect(finds(1, 1.35)).toBeNull();
    stands("one");
    expect(finds(1)).toBe("one comes loose");
    nearTo.mockReturnValue(null);
    expect(finds(1)).toBe("a car out of the traffic");
  });

  test("not with a hook that is more than 4 metres up, and not from a bridge", () => {
    const { finds, drives } = paper();
    const car = drives("a car");
    expect(finds(4)).toBe("a car out of the traffic");
    expect(finds(4.1)).toBeNull();
    car.h = 1;
    expect(finds(1)).toBe("a car out of the traffic");
    car.h = 1.1;
    expect(finds(1)).toBeNull();
  });

  test("no tram and nobody on foot, and not the trailer of somebody far away", () => {
    const { finds, drives } = paper();
    drives("a tram", { kind: "tram" });
    drives("a bicycle", { vehicle: undefined });
    expect(finds(1)).toBeNull();
    // So long that it would reach the hook: only what is close by the middle counts.
    drives("a train", { x: AT.x, y: AT.y + 17, long: 60 });
    expect(finds(1)).toBeNull();
    drives("a lorry", { x: AT.x, y: AT.y - 15, long: 60 });
    expect(finds(1)).toBe("a lorry out of the traffic");
  });
});
