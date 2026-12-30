/**
 * The bars of the guard posts on the rich island (row 506): one over the road on both sides of the booth, and they go up for everybody who
 * comes near. They are only a picture, so every page moves them by itself, and nobody ever has to wait. The booth is in `props.ts`.
 */
import { type City, SPOT, SPOT_STRIDE } from "../map/index";
import type { Bounds } from "./gl";
import { PAPER, RED } from "./palette";
import type { Solids } from "./solids";

interface Post {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Metres from the middle of the booth to the end of a bar. */
  reach: number;
  /** 0: the bars are down, 1: they stand up. */
  open: number;
}
/** Metres from which a bar goes up, seconds that it takes, and above this height of the camera nobody sees them. */
const [NEAR, TAKES, SMALL] = [13, 0.7, 260] as const;
/** Where a bar begins, in metres from the middle of the booth, how far before it, and how high it hangs. */
const [FROM, BEFORE, HIGH] = [0.95, 2.9, 1.05] as const;
/** Metres of every red or white piece. */
const PIECE = 0.95;

const known = new WeakMap<City, { posts: Post[]; at: number }>();
function postsOf(city: City) {
  let own = known.get(city);
  if (own) return own;
  const posts: Post[] = [];
  for (const { spots, spotKind } of city.islands) {
    for (let s = 0; s < spotKind.length; s++) {
      const kind = spotKind[s];
      if (kind !== SPOT.guardpost && kind !== SPOT.widepost) continue;
      const at = (k: number) => spots[s * SPOT_STRIDE + k] as number;
      const reach = kind === SPOT.widepost ? 11.6 : 5.6;
      posts.push({ x: at(0), y: at(1), dx: at(2), dy: at(3), reach, open: 0 });
    }
  }
  own = { posts, at: 0 };
  known.set(city, own);
  return own;
}

type Spot = Readonly<{ x: number; y: number }>;
/** `who`: everybody and every car that the page knows of. `now`: in seconds. */
export function drawBars(
  s: Solids,
  city: City,
  view: Bounds,
  height: number,
  now: number,
  who: readonly Spot[],
) {
  if (height > SMALL) return;
  const all = postsOf(city);
  const dt = Math.min(0.1, Math.max(0, now - all.at));
  all.at = now;
  for (const p of all.posts) {
    const { x, y, reach } = p;
    if (x < view.x0 - 14 || x > view.x1 + 14 || y < view.y0 - 14 || y > view.y1 + 14) continue;
    const isWanted = who.some((o) => Math.hypot(o.x - x, o.y - y) < NEAR + reach);
    p.open = Math.min(1, Math.max(0, p.open + (isWanted ? dt : -dt) / TAKES));
    // Slow at both ends, as something heavy.
    const angle = p.open * p.open * (3 - 2 * p.open) * 1.36;
    const [c, z] = [Math.cos(angle), Math.sin(angle)];
    const o = s.at(x, y, p.dx, p.dy);
    for (const side of [-1, 1]) {
      const a = side * BEFORE;
      const spot = (d: number) => [a, side * (FROM + d * c), HIGH + d * z] as const;
      o.box([a - 0.22, a + 0.22], [side * FROM - 0.22, side * FROM + 0.22], [0, HIGH + 0.2], PAPER);
      const long = reach - FROM;
      for (let d = 0, k = 0; d < long; d += PIECE, k++) {
        o.beam(spot(d), spot(Math.min(long, d + PIECE)), 0.2, k % 2 === 0 ? RED : PAPER);
      }
    }
  }
}
