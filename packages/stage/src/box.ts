type Three = [number, number, number];

/** A box with round edges: calls `add` for every point with its normal, and gives the triangles. */
export function boxShape(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  round: number,
  first: number,
  /** `axis` and `side`: which of its six sides this point belongs to. */
  add: (at: Three, normal: Three, axis: 0 | 1 | 2, side: number) => void,
): number[] {
  const middle = from.map((v, i) => (v + (to[i] as number)) / 2) as Three;
  const half = from.map((v, i) => Math.abs((to[i] as number) - v) / 2) as Three;
  const r = Math.min(round, ...half);
  // Small ones need fewer points: a board can have forty pins.
  const soft = r > 0.45 ? 4 : r > 0.25 ? 3 : r > 0.03 ? 2 : 0;
  // Points across one side: up to 45 degrees around each edge, and the flat part in between.
  const line = [-1, 1].flatMap((side) => {
    const bent = Array.from({ length: soft + 1 }, (_, k) => ({
      flat: side,
      bend: soft === 0 ? 0 : side * Math.tan(((k / soft) * Math.PI) / 4),
    }));
    return side < 0 ? bent.reverse() : bent;
  });
  const indices: number[] = [];
  let count = first;
  for (const axis of [0, 1, 2] as const) {
    const [u, v] = [((axis + 1) % 3) as 0 | 1 | 2, ((axis + 2) % 3) as 0 | 1 | 2];
    for (const side of [-1, 1]) {
      for (const a of line) {
        for (const b of line) {
          const normal: Three = [0, 0, 0];
          normal[axis] = side;
          normal[u] = a.bend;
          normal[v] = b.bend;
          const l = Math.hypot(...normal);
          for (const k of [0, 1, 2] as const) normal[k] /= l;
          const at: Three = [0, 0, 0];
          at[axis] = side * (half[axis] - r);
          at[u] = a.flat * (half[u] - r);
          at[v] = b.flat * (half[v] - r);
          for (const k of [0, 1, 2] as const) at[k] += middle[k] + normal[k] * r;
          add(at, normal, axis, side);
        }
      }
      const n = line.length;
      for (let i = 0; i < n - 1; i++) {
        for (let k = 0; k < n - 1; k++) {
          const p = count + i * n + k;
          if (side > 0) indices.push(p, p + n, p + 1, p + 1, p + n, p + n + 1);
          else indices.push(p, p + 1, p + n, p + 1, p + n + 1, p + n);
        }
      }
      count += n * n;
    }
  }
  return indices;
}
