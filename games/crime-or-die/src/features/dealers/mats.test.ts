/**
 * Where a mat of who buys stolen things can lie in a harbour: how far from its crane or its shed, with room before it, off the rails, and
 * far from the next one of its kind. The harbour is on paper, with everything right before or right behind where it begins to count:
 * `testdealers.ts`. With chop shops in the same city: `chopmats.test.ts`. In real cities: `dealers.test.ts` and `docks.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Pad } from "../../play/pads";
import { crane, DX, DY, dealersOn, island, quayAt } from "./testdealers";

const near = (n: number) => expect.closeTo(n, 3);
const brief = (all: readonly Pad[]) => all.map(({ what, x, y }) => [what, x, y]);
/** What lies `far` metres before a crane or a shed: on the side where its arm does not look. */
const behind = (x: number, y: number, far: number, [dx, dy] = [DX, DY]) => [
  ...[near(x - dx * far), near(y - dy * far)],
];

describe("at a crane", () => {
  test("the mat lies under its arm on the land side, and the crane belongs to it", () => {
    const one = crane("a", 1000, 2000);
    const [pad, ...more] = dealersOn({ machines: [one] }).dealers.all;
    expect(more).toEqual([]);
    expect(pad).toMatchObject({ what: "export", name: "Overseas & Out of Sight", dx: DX, dy: DY });
    expect([pad?.x, pad?.y]).toEqual(behind(1000, 2000, 19.5));
    expect(pad?.slogan).toBe("One way. No questions. Sea view.");
    expect(pad?.crane).toBe(one);
  });

  test("first those that work alone, and never one with a grab or another machine", () => {
    const machines = [
      crane("busy", 0, 0, { job: "import" }),
      crane("grab", 1000, 0, { grab: true }),
      crane("digger", 2000, 0, { what: "digger" }),
      crane("alone", 3000, 0),
      crane("too", 4000, 0, { job: "export" }),
    ];
    const { all } = dealersOn({ machines }).dealers;
    expect(all.map((p) => p.crane?.key)).toEqual(["alone", "busy", "too"]);
    // The list of the harbour keeps its own order.
    expect(machines.map((m) => m.key)).toEqual(["busy", "grab", "digger", "alone", "too"]);
  });

  test("more than 420 metres apart, and six at the most", () => {
    const at = (...xs: number[]) => {
      const machines = xs.map((x) => crane(`${x}`, x, 0));
      return dealersOn({ machines }).dealers.all.map((p) => p.crane?.key);
    };
    expect(at(0, 419, 421, 500)).toEqual(["0", "421"]);
    expect(at(0, 500, 1000, 1500, 2000, 2500, 3000)).toEqual([
      ...["0", "500", "1000", "1500", "2000", "2500"],
    ]);
  });

  test("with room on the mat, and for who drives on to it. The crane itself is not in the way", () => {
    const one = crane("a", 1000, 2000);
    const asked: [number, number, number][] = [];
    dealersOn({
      machines: [one],
      clear: (x, y, r, but) => {
        expect(but).toBe(one);
        // Metres from the crane, and metres beside the way.
        const [ex, ey] = [x - 1000, y - 2000];
        asked.push([ex * DX + ey * DY, ey * DX - ex * DY, r]);
        return true;
      },
    }).dealers.all.slice();
    expect(asked).toEqual([
      [near(-19.5), near(0), 3.6],
      [near(-25.5), near(0), 1.5],
      [near(-31.5), near(0), 1.5],
    ]);
    // Each of the three counts.
    for (const k of [0, 1, 2]) {
      let n = 0;
      const { all } = dealersOn({ machines: [one], clear: () => n++ !== k }).dealers;
      expect(all, `spot ${k}`).toEqual([]);
    }
  });

  test("not on the rails, as wide as the mat is, and on every island", () => {
    // Without a slant, so the rails lie along the way.
    const one = crane("a", 1000, 2000, { dx: 1, dy: 0 });
    const on = (...rails: (readonly [number, number, number, number])[]) => {
      const islands = [island([]), island([], rails)];
      return dealersOn({ machines: [one], islands }).dealers.all.length;
    };
    expect(on()).toBe(1);
    // The mat, and six and twelve metres before it: in the middle and three metres to both sides.
    for (const x of [980.5, 974.5, 968.5]) {
      for (const side of [-3, 0, 3]) {
        const y = 2000 + side;
        expect(on([0, 0, 1, 1], [x - 0.1, y - 0.1, x + 0.1, y + 0.1]), `${x}, ${side}`).toBe(0);
      }
      expect(on([x - 0.1, 2003.2, x + 0.1, 2009]), `beside ${x}`).toBe(1);
    }
    expect(on([981, 1990, 999, 2010], [950, 1990, 968, 2010])).toBe(1);
  });

  test("at a slant the rails are looked for to the sides of the way, and not of the map", () => {
    const [x, y] = [1000 - DX * 19.5, 2000 - DY * 19.5];
    const on = (px: number, py: number) => {
      const islands = [island([], [[px - 0.1, py - 0.1, px + 0.1, py + 0.1]])];
      return dealersOn({ machines: [crane("a", 1000, 2000)], islands }).dealers.all.length;
    };
    expect([on(x - DY * 3, y + DX * 3), on(x + DY * 3, y - DX * 3)]).toEqual([0, 0]);
    expect([on(x + DY * 3, y + DX * 3), on(x - DY * 3, y - DX * 3)]).toEqual([1, 1]);
  });
});

describe("at a shed", () => {
  const hall = (x: number, y = 0) => ["hall", x, y, DX, DY] as const;
  /** Which way a mat looks at the long side of a shed. */
  const [SIDE, OTHER] = [
    [DY, -DX],
    [-DY, DX],
  ] as const;

  test("one for lorries and one with a press in turns, 21 metres from its middle", () => {
    // What else lies there buys nothing.
    const islands = [island([hall(0), ["pallet", 6000, 0, 1, 0], hall(1000), hall(2000)])];
    const { all } = dealersOn({ islands }).dealers;
    expect(brief(all)).toEqual([
      ["loads", ...behind(0, 0, 21, [...SIDE])],
      ["press", ...behind(1000, 0, 21, [...SIDE])],
      ["loads", ...behind(2000, 0, 21, [...SIDE])],
    ]);
    for (const p of all) {
      expect([p.dx, p.dy, p.crane]).toEqual([near(SIDE[0]), near(SIDE[1]), null]);
    }
    expect(all.map((p) => p.name)).toEqual([
      ...["Fell Off a Lorry Ltd", "Cube Your Enthusiasm", "Fell Off a Lorry Ltd"],
    ]);
  });

  test("on the other side when there is no room on the first, and nowhere without any", () => {
    const islands = [island([hall(0), hall(1000)])];
    const [x, y] = [-SIDE[0] * 21, -SIDE[1] * 21];
    const blocked = (px: number, py: number) => Math.hypot(px - x, py - y) > 1;
    const { all } = dealersOn({ islands, clear: blocked }).dealers;
    expect(brief(all)).toEqual([
      ["loads", ...behind(0, 0, 21, [...OTHER])],
      ["press", ...behind(1000, 0, 21, [...SIDE])],
    ]);
    expect(dealersOn({ islands, clear: () => false }).dealers.all).toEqual([]);
  });

  test("more than 420 metres from the next of its kind, and half of that from the other kind", () => {
    const on = (...xs: number[]) => {
      const { all } = dealersOn({ islands: [island(xs.map((x) => hall(x)))] }).dealers;
      return all.map((p) => [p.what, Math.round(p.x + SIDE[0] * 21)]);
    };
    // The press of the second shed may be that close, and the third is another one for lorries.
    expect(on(0, 212, 424)).toEqual([
      ["loads", 0],
      ["press", 212],
      ["loads", 424],
    ]);
    const far = (...xs: number[]) => on(...xs).map(([, x]) => x);
    // Too close on both of its sides.
    expect(far(0, 150)).toEqual([0]);
    expect(far(0, 250, 300)).toEqual([0, 250]);
  });

  test("how far the other kind is counts along both ways of the map, and wherever in the city that is", () => {
    const on = (...all: [x: number, y: number][]) => {
      const things = all.map(([x, y]) => hall(x, y));
      const pads = dealersOn({ islands: [island(things)] }).dealers.all;
      return pads.map((p) => [p.x + SIDE[0] * 21, p.y + SIDE[1] * 21].map(Math.round));
    };
    const first = [3000, 4000] as [number, number];
    expect(on(first, [3190, 4000])).toEqual([first]);
    expect(on(first, [3000, 4190])).toEqual([first]);
    expect(on(first, [3215, 4000])).toEqual([first, [3215, 4000]]);
    expect(on(first, [3000, 4215])).toEqual([first, [3000, 4215]]);
  });

  test("six on every island, and each island begins with one for lorries", () => {
    const many = Array.from({ length: 8 }, (_, k) => hall(k * 1000));
    const { all } = dealersOn({ islands: [island(many), island([hall(0, 5000)])] }).dealers;
    expect(all.map((p) => p.what)).toEqual([
      ...["loads", "press", "loads", "press", "loads", "press"],
      "loads",
    ]);
    // Of another island nobody looks how far away it is.
    const both = dealersOn({ islands: [island([hall(0)]), island([hall(1)])] }).dealers.all;
    expect(both).toHaveLength(2);
  });

  test("without a press the last shed has one: every city needs it", () => {
    const islands = [island([hall(0)]), island([hall(3000)])];
    const { all } = dealersOn({ islands, machines: [crane("a", 9000, 0)] }).dealers;
    expect(all.map((p) => [p.what, p.name])).toEqual([
      ["export", "Overseas & Out of Sight"],
      ["loads", "Fell Off a Lorry Ltd"],
      ["press", "Cube Your Enthusiasm"],
    ]);
    expect(all[2]?.slogan).toBe("Bring a car. Leave with a paperweight.");
    // And without a shed there is none.
    expect(dealersOn({ machines: [crane("a", 0, 0)] }).dealers.all).toHaveLength(1);
  });
});

test("who buys boats is where the sea says, and they stand on the pier", () => {
  const machines = [crane("a", 0, 0)];
  const [, dock, ...more] = dealersOn({ machines, sea: quayAt(5000) }).dealers.all;
  expect(more).toEqual([]);
  // Beside the boat that lies there, and three metres further than where the land begins for who steps off a boat.
  expect(dock).toEqual({
    ...{ what: "dock", name: "Finders Keelers", x: 4992, y: -2, dx: 0, dy: 1 },
    ...{ slogan: "Whatever floats your loot.", crane: null },
    foot: { x: near(4992), y: near(3.25) },
  });
});

test("all of it is worked out when somebody asks for the first time, and only then", () => {
  const { dealers, said } = dealersOn({ machines: [crane("a", 0, 0)] });
  expect(said).toEqual([]);
  const { all } = dealers;
  expect(said).toEqual(["clear", "clear", "clear", "docks"]);
  expect(dealers.all).toBe(all);
  expect(said).toHaveLength(4);
});
