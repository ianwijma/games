/**
 * What is no furniture in a building where people work, from above: bars, a mirror, doors that stand open with a strip in
 * the colour of who may go through, the counter with its glass, and lines on the floor.
 */
import type { CivicParts } from "../shops/roomparts";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { type Colour, PATTERN } from "./solids";

type Box = (r: Rect, z: [number, number], c: Colour, pattern?: number) => void;
const STEEL: Colour = [176, 182, 196];
const GLASS: Colour = [150, 206, 224];
const less = (r: Rect, k: number): Rect => ({
  a0: r.a0 + k,
  a1: r.a1 - k,
  b0: r.b0 + k,
  b1: r.b1 - k,
});
const isFlat = (r: Rect) => r.a1 - r.a0 >= r.b1 - r.b0;
/** A strip so wide in the middle of a rectangle, along it. */
function middle(r: Rect, thick: number, flat = isFlat(r)): Rect {
  const [a, b] = [(r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2];
  return flat
    ? { ...r, b0: b - thick / 2, b1: b + thick / 2 }
    : { ...r, a0: a - thick / 2, a1: a + thick / 2 };
}

/** The strip on the floor of a door: everybody, who works there, and one that will be locked one day. */
const STRIPS: Record<CivicParts["doors"][number]["what"], Colour> = {
  public: [150, 214, 168],
  staff: [70, 130, 236],
  lock: [240, 190, 50],
};
const LEAVES: Record<CivicParts["doors"][number]["what"], Colour> = {
  public: [206, 214, 224],
  staff: [58, 92, 168],
  lock: [150, 154, 168],
};

export function civicSolids(box: Box, unit: Unit, civic: CivicParts, high: number) {
  const board: Colour = [...unit.kind.colours[0]];
  for (const w of civic.windows) {
    box(less(middle(w, 0.24), 0.04), [high, high + 0.06], [170, 222, 240], PATTERN.light);
  }

  for (const v of civic.bars) {
    const flat = isFlat(v);
    const long = flat ? v.a1 - v.a0 : v.b1 - v.b0;
    const [a, b] = [(v.a0 + v.a1) / 2, (v.b0 + v.b1) / 2];
    const count = Math.max(3, Math.round(long / 0.24));
    for (let k = 0; k <= count; k++) {
      const at = (k * long) / count;
      const [p, q] = flat ? [v.a0 + at, b] : [a, v.b0 + at];
      box({ a0: p - 0.035, a1: p + 0.035, b0: q - 0.035, b1: q + 0.035 }, [0, 2.3], STEEL);
    }
    for (const z of [0.9, 2.3]) box(middle(v, 0.12), [z, z + 0.08], [208, 214, 226]);
  }

  // Bright for who sits before it, and dark for who stands behind it.
  for (const m of civic.mirrors) {
    box(m, [0, 0.95], [58, 60, 74]);
    box(middle(m, 0.1), [0.95, 2.2], [120, 150, 170], PATTERN.lattice);
    /** The side of it that looks that way, so many metres deep. */
    const side = (da: number, db: number, deep: number): Rect => ({
      a0: da > 0 ? m.a1 - deep : m.a0,
      a1: da < 0 ? m.a0 + deep : m.a1,
      b0: db > 0 ? m.b1 - deep : m.b0,
      b1: db < 0 ? m.b0 + deep : m.b1,
    });
    box(side(m.da, m.db, 0.1), [2.2, 2.26], [214, 240, 250], PATTERN.light);
    box(side(-m.da, -m.db, 0.16), [2.2, 2.26], [30, 32, 44]);
  }

  for (const d of civic.doors) {
    box(middle(d, 0.34, d.flat), [0.05, 0.07], STRIPS[d.what], PATTERN.light);
    leaves(box, d);
  }

  for (const g of civic.gates) {
    // Rolled up under the ceiling, with yellow and black below it.
    const own = middle(g, 0.5);
    box(own, [2.34, 2.6], [150, 156, 172], PATTERN.ribs);
    const long = isFlat(g) ? g.a1 - g.a0 : g.b1 - g.b0;
    const count = Math.round(long / 0.5);
    for (let k = 0; k < count; k++) {
      const [from, to] = [(k * long) / count, ((k + 1) * long) / count];
      const piece = isFlat(g)
        ? { ...middle(g, 0.3), a0: g.a0 + from, a1: g.a0 + to }
        : { ...middle(g, 0.3), b0: g.b0 + from, b1: g.b0 + to };
      box(piece, [0.05, 0.07], k % 2 ? [40, 40, 48] : [250, 206, 60]);
    }
  }

  for (const c of civic.counters) {
    box(c, [0, 1.02], board);
    box(less(c, 0.06), [1.02, 1.08], [206, 212, 224]);
    const pane = middle(c, 0.14);
    box(pane, [1.08, 1.96], GLASS, PATTERN.lattice);
    box(pane, [1.96, 2.04], [206, 240, 250], PATTERN.light);
  }
  // Green where somebody helps you, red for "Back in 5".
  for (const [list, colour] of [
    [civic.open, [90, 255, 150]],
    [civic.shut, [255, 84, 70]],
  ] as const) {
    for (const { a, b } of list) {
      box({ a0: a - 0.26, a1: a + 0.26, b0: b - 0.22, b1: b + 0.22 }, [2.06, 2.2], [48, 48, 58]);
      const lamp = { a0: a - 0.17, a1: a + 0.17, b0: b - 0.13, b1: b + 0.13 };
      box(lamp, [2.2, 2.25], [...colour], PATTERN.light);
    }
  }
  // Where two lines cross, the last one lies on top.
  for (const [k, p] of civic.paint.entries()) box(p, [0.05, 0.06 + k * 0.0008], p.colour as Colour);
}

/** Open, square to its wall. A door of a metre has one leaf, a wider one two. */
function leaves(box: Box, d: CivicParts["doors"][number]) {
  const c = LEAVES[d.what];
  const top: Colour = [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2].map((v) =>
    Math.min(255, v),
  ) as unknown as Colour;
  const long = d.flat ? d.a1 - d.a0 : d.b1 - d.b0;
  const two = long > 1.4;
  const half = two ? Math.min(1.05, long / 2) : long * 0.9;
  for (const far of two ? [false, true] : [false]) {
    const from = (d.flat ? (far ? d.a1 : d.a0) : far ? d.b1 : d.b0) - (far ? 0.08 : 0);
    // From the side of its wall, which is half as thick as the door is deep.
    const [a, b] = [d.a0 + (d.a1 - d.a0) * 0.7, d.b0 + (d.b1 - d.b0) * 0.7];
    const r = d.flat
      ? { a0: from, a1: from + 0.08, b0: b, b1: b + half }
      : { a0: a, a1: a + half, b0: from, b1: from + 0.08 };
    box(r, [0, 2.1], c);
    box(less(r, 0.015), [2.1, 2.14], top);
  }
}
