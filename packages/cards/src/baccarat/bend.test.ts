/** Nothing of a card shows before it may: that is the whole game, so it is looked at from every side. */
import { describe, expect, test } from "vitest";
import {
  afterEdges,
  bentAt,
  type Dot,
  type Edges,
  EYE,
  edgeOf,
  farthest,
  follow,
  grab,
  LONG,
  LONGSIDE,
  lifted,
  PIP,
  PIPS,
  ROLL,
  SECRET,
  SHORT,
  spanOf,
  surePips,
  type Way,
  WIDE,
} from "./bend";
import { ANY, KINDS } from "./count";

/** Every way to hold it, and to pull it. */
const WAYS: Way[] = [];
for (let i = 0; i < 48; i++) {
  const around = (i / 48) * 2 * Math.PI;
  const hold = grab([Math.cos(around) * WIDE * 0.6, Math.sin(around) * LONG * 0.6]);
  for (let j = 0; j < 24; j++) {
    const to = (j / 24) * 2 * Math.PI;
    const { way, wants } = follow(hold, [hold[0] + Math.cos(to) * 5, hold[1] + Math.sin(to) * 5]);
    if (wants > 0) WAYS.push(way);
  }
}
/** Is any bit of a pip there turned to your eye? */
const shows = (way: Way, fold: number, [x, y]: Dot): boolean =>
  Array.from({ length: 16 }, (_, k) => (k / 16) * 2 * Math.PI).some((a) => {
    const { at, face } = bentAt(way, fold, [x + PIP * Math.cos(a), y + PIP * Math.sin(a)]);
    return face.reduce((sum, f, k) => sum + f * ((EYE[k] ?? 0) - (at[k] ?? 0)), 0) > 0;
  });

describe("what can be seen", () => {
  test("the middle never shows, from any side, whatever is known", () => {
    expect(WAYS.length).toBeGreaterThan(500);
    for (const kind of KINDS) {
      for (const edges of [0, 1, 2, 3] as const) {
        const may = afterEdges(kind, edges);
        const seen = WAYS.filter((way) =>
          SECRET.some((dot) => shows(way, farthest(way, may), dot)),
        );
        expect(seen).toEqual([]);
      }
    }
  });
  test("a pip that is not sure yet never shows either", () => {
    const all = [...new Map(PIPS.flat().map((d) => [String(d), d])).values()];
    for (const kind of KINDS) {
      for (const edges of [0, 1, 2] as const) {
        const may = afterEdges(kind, edges);
        const sure = (dot: Dot) =>
          new Set(may.map((k) => (PIPS[k] ?? []).some((p) => String(p) === String(dot)))).size ===
          1;
        const open = all.filter((dot) => !sure(dot));
        const seen = WAYS.filter((way) => open.some((dot) => shows(way, farthest(way, may), dot)));
        expect(seen).toEqual([]);
      }
    }
  });
  test("but once an edge is known, its pips can be read", () => {
    const reads = (way: Way, may: readonly number[], dot: Dot) => {
      const { at, face } = bentAt(way, farthest(way, may), dot);
      return face.reduce((sum, f, k) => sum + f * ((EYE[k] ?? 0) - (at[k] ?? 0)), 0) > 0;
    };
    expect(reads([0, -1], afterEdges(7, SHORT), [1.5, 2.9])).toBe(true);
    expect(reads([0, -1], afterEdges(2, SHORT), [0, 2.9])).toBe(true);
    for (const y of [-2.9, 0, 2.9]) {
      expect(reads([-1, 0], afterEdges(7, LONGSIDE), [-1.5, y])).toBe(true);
    }
    expect(reads([-1, 0], afterEdges(9, LONGSIDE), [-1.5, 0.97])).toBe(true);
  });
});

describe("what an edge tells", () => {
  const kinds = (kind: number, edges: Edges) => afterEdges(kind, edges).join(" ");
  test("the words of the table: no sides, two, three, four, and a picture", () => {
    expect(kinds(2, LONGSIDE)).toBe("1 2 3");
    expect(kinds(5, LONGSIDE)).toBe("4 5");
    expect(kinds(7, LONGSIDE)).toBe("6 7 8");
    expect(kinds(10, LONGSIDE)).toBe("9 10");
    expect(kinds(0, LONGSIDE)).toBe("0");
    expect(kinds(1, SHORT)).toBe("1");
    expect(kinds(2, SHORT)).toBe("2 3");
    expect(kinds(4, SHORT)).toBe("4 5 6 7 8 9 10");
    expect(kinds(3, 3)).toBe("2 3");
    expect(kinds(6, 0)).toBe(ANY.join(" "));
  });
  test("a card with the same edges gives the same answer, so nobody has to send which one it is", () => {
    for (const edges of [0, 1, 2, 3] as const) {
      for (const kind of KINDS) {
        const may = afterEdges(kind, edges);
        for (const other of may) expect(afterEdges(other, edges)).toEqual(may);
      }
    }
  });
  test("only what is sure is drawn", () => {
    expect(surePips(ANY)).toEqual([]);
    expect(surePips(afterEdges(8, LONGSIDE))).toHaveLength(6);
    expect(surePips(afterEdges(9, LONGSIDE))).toHaveLength(8);
    expect(surePips([8])).toHaveLength(8);
    expect(surePips(afterEdges(3, SHORT))).toHaveLength(2);
  });
});

describe("how it follows a finger", () => {
  test("the edge stays under the finger", () => {
    for (const far of [0.3, 1, 2, 3.5]) {
      const { way, wants } = follow([0, LONG / 2], [0, LONG / 2 - far]);
      expect(way[1]).toBeCloseTo(-1);
      expect(LONG / 2 - bentAt(way, wants, [0, LONG / 2]).at[2]).toBeCloseTo(far, 3);
    }
    expect(lifted(0)).toBe(0);
  });
  test("a finger that goes off the card bends nothing", () => {
    expect(follow([0, LONG / 2], [0, LONG / 2 + 3]).wants).toBe(0);
    expect(follow([WIDE / 2, 0], [WIDE / 2 + 2, 0.2]).wants).toBe(0);
  });
  test("a corner looks at the short edge, and a side at the long one", () => {
    const corner = grab([WIDE / 2, LONG / 2 - 0.4]);
    expect(corner).toEqual([WIDE / 2, LONG / 2]);
    expect(edgeOf(follow(corner, [0, 0]).way)).toBe(SHORT);
    expect(edgeOf(follow([WIDE / 2, 0], [-1, 0.4]).way)).toBe(LONGSIDE);
  });
  test("it never stretches", () => {
    for (const way of WAYS.filter((_, k) => k % 7 === 0)) {
      const fold = spanOf(way) * 0.6;
      for (let k = 0; k < 40; k++) {
        const [a, b]: [Dot, Dot] = [
          [-WIDE / 2 + (WIDE * k) / 40, -LONG / 2 + (LONG * k) / 40],
          [-WIDE / 2 + (WIDE * (k + 1)) / 40, -LONG / 2 + (LONG * (k + 1)) / 40],
        ];
        const [p, q] = [bentAt(way, fold, a).at, bentAt(way, fold, b).at];
        const far = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        const flat = Math.hypot(WIDE, LONG) / 40;
        expect(far).toBeLessThan(flat + 1e-6);
        expect(far).toBeGreaterThan(flat * (1 - (flat / ROLL) ** 2 / 8));
      }
    }
  });
});
