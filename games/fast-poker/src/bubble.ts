/** Where a bubble with words goes, and how its arrow gets to what the words are about. Pure, in CSS pixels. */

export type Dot = readonly [x: number, y: number];
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const boxOf = (dots: readonly Dot[]): Box => ({
  left: Math.min(...dots.map((d) => d[0])),
  top: Math.min(...dots.map((d) => d[1])),
  right: Math.max(...dots.map((d) => d[0])),
  bottom: Math.max(...dots.map((d) => d[1])),
});
/** How much of these two is the same place, in square pixels. */
export const shared = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

const middle = (b: Box): Dot => [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** How far it is from one to the other, up and down and sideways. */
const apart = (a: Box, b: Box): Dot => [
  Math.max(0, b.left - a.right, a.left - b.right),
  Math.max(0, b.top - a.bottom, a.top - b.bottom),
];

/** An arrow shorter than this does not look like one. */
const SHORT = 34;
/** What is bad about a place, each beside one square pixel of something else that it covers. */
const [COVERS, NEARER, TIGHT] = [8, 55, 1000] as const;
const STEP = 6;

export interface Placed {
  left: number;
  top: number;
  /** Which one of the targets its arrow goes to. */
  to: number;
}

/**
 * The best place in the room for a bubble of this size: close to what it points at, never over that or
 * over what is `lit` as well, and over as little as possible of the rest. Without a target it goes to the
 * middle.
 */
export function placeBubble(
  { width, height }: { width: number; height: number },
  room: Box,
  targets: readonly Box[],
  lit: readonly Box[],
  rest: readonly Box[],
): Placed {
  const lowest = Math.max(room.top, room.bottom - height);
  const last = Math.max(room.left, room.right - width);
  const centre = (at: number) => within(at - width / 2, room.left, last);
  if (targets.length === 0) {
    const [x, y] = middle(room);
    return { left: centre(x), top: within(y - height / 2, room.top, lowest), to: -1 };
  }
  let best: Placed = { left: room.left, top: room.top, to: 0 };
  let least = Number.POSITIVE_INFINITY;
  const lefts = new Set([room.left, last, ...targets.map((t) => centre(middle(t)[0]))]);
  for (let top = room.top; top <= lowest; top += STEP) {
    for (const left of lefts) {
      const own = { left, top, right: left + width, bottom: top + height };
      let cost = 0;
      for (const box of [...targets, ...lit]) cost += COVERS * shared(own, box);
      for (const box of rest) cost += shared(own, box);
      if (cost >= least) continue;
      const far = targets.map((t) => Math.hypot(...apart(own, t)));
      const near = Math.min(...far);
      cost += near < SHORT ? (SHORT - near) * TIGHT : (near - SHORT) * NEARER;
      if (cost >= least) continue;
      least = cost;
      // On a small screen it may have to lie over one of them. Then it points at the next one.
      const free = far.filter((f) => f >= SHORT / 2);
      best = { left, top, to: far.indexOf(free.length > 0 ? Math.min(...free) : near) };
    }
  }
  return best;
}

export interface Arrow {
  /** The line, and its head at the end. */
  line: string;
  head: string;
}
const n = (v: number) => v.toFixed(1);

/**
 * From the edge of the bubble to just before the target, a bit round, as if somebody drew it. Nothing when
 * there is no room between them.
 */
export function arrowTo(bubble: Box, target: Box): Arrow {
  const [beside, over] = apart(bubble, target);
  if (Math.max(beside, over) < 12) return { line: "", head: "" };
  const [tx, ty] = middle(target);
  const [bx, by] = middle(bubble);
  let [from, to]: [Dot, Dot] = [
    [bx, by],
    [tx, ty],
  ];
  if (over >= beside) {
    const down = ty > by;
    // Out of the side that looks at it, and not out of a corner.
    const x = within(tx, bubble.left + 30, bubble.right - 30);
    from = [x, down ? bubble.bottom : bubble.top];
    to = [
      within(x, target.left + 12, target.right - 12),
      down ? target.top - 7 : target.bottom + 7,
    ];
  } else {
    const right = tx > bx;
    const y = within(ty, bubble.top + 24, bubble.bottom - 24);
    from = [right ? bubble.right : bubble.left, y];
    to = [
      right ? target.left - 7 : target.right + 7,
      within(y, target.top + 12, target.bottom - 12),
    ];
  }
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  // It bends to one side, for a quarter of how long it is.
  const [cx, cy] = [from[0] + dx / 2 - dy * 0.24, from[1] + dy / 2 + dx * 0.24];
  const angle = Math.atan2(to[1] - cy, to[0] - cx);
  const wing = (turn: number) =>
    `${n(to[0] - 13 * Math.cos(angle + turn))} ${n(to[1] - 13 * Math.sin(angle + turn))}`;
  return {
    line: `M${n(from[0])} ${n(from[1])}Q${n(cx)} ${n(cy)} ${n(to[0])} ${n(to[1])}`,
    head: `M${wing(0.6)}L${n(to[0])} ${n(to[1])}L${wing(-0.6)}`,
  };
}

/** The outline of some things with corners. */
export const outline = (shapes: readonly (readonly Dot[])[]): string =>
  shapes.map((dots) => `M${dots.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`).join("");
/** The outline of a box, `more` bigger on every side, with its corners cut off. */
export function cornersOf({ left, top, right, bottom }: Box, more: number, cut: number): Dot[] {
  const [l, t, r, b] = [left - more, top - more, right + more, bottom + more];
  return [
    ...([[l + cut, t] as const, [r - cut, t] as const] as const),
    ...([[r, t + cut] as const, [r, b - cut] as const] as const),
    ...([[r - cut, b] as const, [l + cut, b] as const] as const),
    ...([[l, b - cut] as const, [l, t + cut] as const] as const),
  ];
}
