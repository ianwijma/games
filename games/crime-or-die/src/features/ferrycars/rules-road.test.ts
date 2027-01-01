// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
/** The cars that take the ferry, off the road into the lanes and off the ship into the traffic. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { Body } from "../../traffic/body";
import { ticks, gate } from "./testferryturn";


describe("off the road, into the lanes", () => {
  const kindly = (more: object) =>
    Object.assign(new Body(7, "car", 4.5, 1.8, 0.5), { vehicle: vehicleOf("merrow"), ...more });

  test("only an ordinary car of the traffic that is not too long and has nothing else to do", () => {
    const { place, flow, side } = gate();
    const turnOff = vi.spyOn(flow, "turnOff").mockReturnValue(null);
    vi.spyOn(flow, "unseen").mockReturnValue(false);
    const fits = (kind: "car" | "heavy", long: number, more = {}, id = 7) => {
      turnOff.mockClear();
      flow.bodies = [
        Object.assign(new Body(id, kind, long, 1.8, 0.5), {
          ...{ vehicle: vehicleOf("merrow") },
          ...more,
        }),
      ];
      ticks(place);
      return turnOff.mock.calls.length === 1;
    };
    expect([fits("car", 4), fits("car", 5.6), fits("car", 4, {}, 0)]).toEqual([true, true, true]);
    expect([fits("heavy", 4), fits("car", 5.61), fits("car", 4, {}, -1)]).toEqual([
      ...[false, false, false],
    ]);
    const busy = [{ vehicle: undefined }, { trailer: "box" }, { stop: 0 }, { halt: 0 }];
    expect(busy.map((more) => fits("car", 4, more))).toEqual([false, false, false, false]);
    expect(side.queue).toEqual([]);
  });

  test("the first one that can still turn in gets the first free place, and then nobody for 2.5 seconds", () => {
    const { place, flow, side, gateway } = gate();
    const [late, first, second] = [kindly({}), kindly({ top: 13 }), kindly({})];
    flow.bodies = [late, first, second];
    const turnOff = vi.spyOn(flow, "turnOff").mockImplementation((b) => (b === late ? null : 50));
    ticks(place);
    const own = gateway.on.find(({ slot }) => slot.lane === 0 && slot.row === 0);
    expect(turnOff.mock.calls.map(([b]) => b)).toEqual([late, first]);
    expect(turnOff).toHaveBeenLastCalledWith(first, gateway.lane, gateway.out, own?.line);
    expect(side.queue).toEqual([
      {
        ...{ b: first, slot: { lane: 0, row: 0 }, start: 50, top: 13, goes: false },
        ...{ waits: 50 + (own?.waits ?? 0), foot: 50 + (own?.foot ?? 0) },
        parks: 50 + (own?.parks ?? 0),
      },
    ]);
    const { now } = flow;
    expect(side.next).toBe(now + 2.5);
    ticks(place, now + 2.49);
    expect(side.queue).toHaveLength(1);
    ticks(place, now + 2.51);
    expect(side.queue.map((w) => [w.slot.lane, w.slot.row])).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  test("when nobody comes by for four seconds one is sent, from the closest spot that nobody sees", () => {
    const { place, flow, side, gateway } = gate();
    const at = gateway.out - 40;
    const unseen = vi.spyOn(flow, "unseen").mockImplementation((_, s) => s < at - 30);
    const turnOff = vi.spyOn(flow, "turnOff").mockReturnValue(33);
    side.next = flow.now - 3.9;
    ticks(place);
    expect([unseen.mock.calls.length, side.queue.length]).toEqual([0, 0]);
    side.next = flow.now - 4.1;
    ticks(place);
    const spots = [at, at - 12, at - 24, at - 36];
    expect(unseen.mock.calls).toEqual(spots.map((s) => [gateway.lane, s, 5]));
    const [b] = flow.bodies;
    expect(b).toMatchObject({ s: at - 36, v: 6 });
    expect(side.queue).toMatchObject([{ b, start: 33 }]);
    // It drives there, but it cannot turn in any more.
    side.queue = [];
    side.next = flow.now - 4.1;
    flow.bodies = [];
    turnOff.mockReturnValue(null);
    ticks(place);
    expect([flow.bodies.length, side.queue.length]).toEqual([1, 0]);
  });

  test("and nobody is sent from the first metres of the road", () => {
    const { place, flow, side, gateway } = gate();
    const unseen = vi.spyOn(flow, "unseen").mockReturnValue(false);
    side.next = flow.now - 5;
    ticks(place);
    const spots = unseen.mock.calls.map(([, s]) => s);
    expect(Math.min(...spots)).toBeGreaterThan(8);
    expect(Math.min(...spots)).toBeLessThanOrEqual(20);
    expect(spots[0]).toBe(gateway.out - 40);
    expect(flow.bodies).toEqual([]);
  });

  test("out of the picture they stand there at once, one in every tick, unless somebody is in the way", () => {
    const { place, flow, side, gateway } = gate();
    const own = gateway.on[0];
    if (!own) throw new Error("no lane");
    const { x, y } = own.line.locate(own.waits, { x: 0, y: 0 });
    /** The picture ends so many metres before the place where the first one waits. */
    const sees = (far: number) => {
      flow.view = [{ x0: x + far, x1: x + far + 50, y0: y - 50, y1: y + 50 }];
      side.next = Infinity;
      ticks(place);
      return side.queue.length;
    };
    expect(sees(39.9)).toBe(0);
    expect(sees(40.1)).toBe(1);
    expect(side.queue).toMatchObject([{ start: 0, waits: own.waits, b: { s: own.waits } }]);
    expect(side.queue[0]?.b.pieces[0]?.line).toBe(own.line);
    // Somebody stands there: a spot in the crowd, so many metres before or behind it.
    const isFree = vi.spyOn(flow, "isFree").mockReturnValue(false);
    side.queue = [];
    expect(sees(60)).toBe(0);
    expect(isFree.mock.calls).toEqual([[null, own.line, own.waits - 3, own.waits + 3]]);
  });

  test("when somebody comes along two stand there at once, and then one more in every tick, as many as want to go", () => {
    const { place, side, own, empty, flow } = gate();
    for (const many of [0, 1, 4, 6]) {
      empty();
      side.near = false;
      flow.view = [];
      vi.spyOn(own, "wants").mockReturnValue(many);
      for (const now of [2, 3, 4, 5, 6, 6]) {
        ticks(place);
        const all = side.queue.map((w) => `${w.slot.lane}${w.slot.row}`);
        expect(all).toEqual(["00", "10", "01", "11", "02", "12"].slice(0, Math.min(many, now)));
      }
    }
  });
  test("in the picture only the first one is there when somebody comes along", () => {
    const { place, side } = gate();
    side.near = false;
    ticks(place);
    expect(side.queue).toHaveLength(1);
    side.next = Infinity;
    ticks(place);
    expect(side.queue).toHaveLength(1);
  });

  test("who comes later stands behind the others, never in a hole before them", () => {
    const { place, side, flow } = gate();
    const { view } = flow;
    flow.view = [];
    for (let k = 0; k < 6; k++) ticks(place);
    expect(side.queue).toHaveLength(6);
    flow.view = view;
    vi.spyOn(flow, "turnOff").mockReturnValue(50);
    const without = (...gone: string[]) => {
      const was = side.queue;
      const stay = was.filter((w) => !gone.includes(`${w.slot.lane}${w.slot.row}`));
      side.queue = stay;
      side.next = 0;
      flow.bodies = [...stay.map((w) => w.b), kindly({ id: 3 })];
      ticks(place);
      const { slot } = side.queue.at(-1) ?? {};
      const isNew = side.queue.length > stay.length;
      side.queue = was;
      return isNew ? `${slot?.lane}${slot?.row}` : "none";
    };
    expect(without("12")).toBe("12");
    expect(without("02")).toBe("02");
    expect(without("02", "12")).toBe("02");
    expect(without("01", "02", "12")).toBe("01");
    // The first of a lane is gone, and the two behind it are still there.
    expect(without("00")).toBe("none");
    expect(without("00", "12")).toBe("12");
    expect(without("00", "02")).toBe("none");
    // Who drives on does not count: behind them is room again.
    const first = side.queue[0];
    if (first) first.goes = true;
    expect(without("01", "02")).toBe("00");
  });

  test("who is not in the traffic any more does not wait and does not leave either", () => {
    const { place, side, flow } = gate();
    const { view } = flow;
    flow.view = [];
    for (let k = 0; k < 3; k++) ticks(place);
    flow.view = view;
    const [gone, ...others] = side.queue;
    expect(others).toHaveLength(2);
    flow.bodies = flow.bodies.filter((b) => b !== gone?.b);
    const leaves = (b: Body) => ({ b, looks: 90, clear: 9, long: 99, top: 9, goes: false });
    const [a, b] = [kindly({}), kindly({})];
    flow.bodies.push(a);
    side.leaves = [leaves(a), leaves(b)];
    vi.spyOn(flow, "turnOff").mockReturnValue(null);
    side.next = Infinity;
    ticks(place);
    expect(side.queue).toEqual(others);
    expect(side.leaves.map((v) => v.b)).toEqual([a]);
  });

  test("slowly in the drive, and from the road on just so fast that they can brake for it", () => {
    const { place, side, flow } = gate();
    const b = kindly({ s: 10, long: 4 });
    flow.bodies = [b];
    const slot = { lane: 0, row: 0 } as const;
    const w = { b, slot, start: 40, waits: 70, foot: 80, parks: 120, top: 14, goes: false };
    side.queue = [w];
    side.next = Infinity;
    const at = (s: number) => {
      b.s = s;
      ticks(place);
      return b.top;
    };
    // The nose is there half a car sooner.
    expect(at(28)).toBeCloseTo(Math.sqrt(7.4 ** 2 + 2 * 1.8 * 10), 9);
    expect([at(38), at(39), at(60)]).toEqual([7.4, 7.4, 7.4]);
    expect(at(-60)).toBe(14);
    expect(b.halt).toBe(70);
    w.goes = true;
    ticks(place);
    expect(b.halt).toBe(120);
  });
});

describe("off the ship, into the traffic", () => {
  test("they stop where they can look, wait for a gap, and then they are gone", () => {
    const { place, side, flow, gateway } = gate();
    const b = new Body(-5, "car", 4, 1.8, 0.5);
    flow.bodies = [b];
    b.top = 12;
    const v = { b, looks: 60, clear: 20, long: 80, top: 12, goes: false };
    side.leaves = [v];
    side.next = Infinity;
    const isFree = vi.spyOn(flow, "isFree").mockReturnValue(false);
    const at = (s: number) => {
      b.s = s;
      ticks(place);
      return [b.top, b.halt, v.goes, side.leaves.length];
    };
    expect(at(56.4)).toEqual([7.4, 58, false, 1]);
    expect(isFree).not.toHaveBeenCalled();
    expect(at(56.6)).toEqual([7.4, 58, false, 1]);
    const { lane, back } = gateway;
    expect(isFree.mock.calls).toEqual([[b, lane.line, back - 30, back + 8]]);
    isFree.mockReturnValue(true);
    expect(at(56.4)).toEqual([7.4, 58, false, 1]);
    expect(at(56.6)).toEqual([7.4, null, true, 1]);
    isFree.mockClear();
    expect(at(83.9)).toEqual([7.4, null, true, 1]);
    expect(isFree).not.toHaveBeenCalled();
    expect(at(84.1)).toEqual([12, null, true, 0]);
  });
  test("a slow one does not go faster there", () => {
    const { place, side, flow } = gate();
    const b = new Body(-5, "car", 4, 1.8, 0.5);
    flow.bodies = [b];
    side.leaves = [{ b, looks: 60, clear: 20, long: 80, top: 5, goes: false }];
    side.next = Infinity;
    ticks(place);
    expect(b.top).toBe(5);
  });
});
