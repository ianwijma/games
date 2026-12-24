/** What fences and hedges look like: posts with a rhythm, and between them what makes each kind. */
import { type Fence, panelKey } from "../traffic/fences";
import { type Colour, PATTERN, type Solids } from "./solids";

const WHITE: Colour = [226, 220, 208];
const WOOD: Colour = [134, 98, 66];
const STEEL: Colour = [150, 154, 166];
const DARK: Colour = [66, 66, 80];
const LEAF: Colour[] = [
  [64, 112, 60],
  [74, 124, 64],
  [58, 102, 62],
];

/** Draws one, without the panels that are gone. `open`: those before an entrance never stood there. */
export function drawFence(
  s: Solids,
  f: Fence,
  open: ReadonlySet<number>,
  gone: ReadonlySet<string> | undefined,
) {
  s.at(f.x, f.y, f.dx, f.dy);
  const step = f.long / f.count;
  let from = 0;
  for (let k = 0; k <= f.count; k++) {
    const hole = k < f.count && (open.has(k) || gone?.has(panelKey(f, k)));
    if (k < f.count && !hole) continue;
    if (k > from) run(s, f, from * step, k * step, k - from);
    from = k + 1;
  }
}

function run(s: Solids, f: Fence, a: number, b: number, panels: number) {
  const { high, half, name } = f.kind;
  const step = (b - a) / panels;
  const posts = (wide: number, top: number, c: Colour) => {
    for (let k = 0; k <= panels; k++) {
      const at = Math.min(b - wide / 2, Math.max(a + wide / 2, a + k * step));
      s.box([at - wide / 2, at + wide / 2], [-wide / 2, wide / 2], [0, top], c);
    }
  };
  switch (name) {
    case "picket":
      s.box([a, b], [-0.05, 0.05], [0.12, high - 0.12], WHITE, PATTERN.ribs);
      posts(0.16, high, WHITE);
      break;
    case "boards":
      s.box([a, b], [-half, half], [0, high], WOOD, PATTERN.ribs);
      s.box([a, b], [-half - 0.05, half + 0.05], [high, high + 0.06], [108, 78, 54]);
      break;
    case "railing":
      s.box([a, b], [-0.05, 0.05], [high - 0.1, high], STEEL);
      s.box([a, b], [-0.03, 0.03], [0.45, 0.53], STEEL);
      posts(0.12, high, DARK);
      break;
    case "wire":
    case "barbed":
      s.box([a, b], [-0.03, 0.03], [0.05, high], STEEL, PATTERN.lattice);
      s.box([a, b], [-0.05, 0.05], [high - 0.05, high + 0.03], STEEL);
      posts(0.14, high + 0.1, DARK);
      // Seen from above, the wire on top is what says: do not climb this.
      if (name === "barbed") {
        for (let k = 0; k < panels * 2; k++) {
          const at = a + (k * step) / 2;
          const side = k % 2 ? 0.24 : -0.24;
          s.beam([at, side, high + 0.2], [at + step / 2, -side, high + 0.2], 0.05, WHITE);
        }
      }
      break;
    default: {
      // Leaves: every piece a bit different, so it is no wall of plastic.
      const pieces = Math.max(1, Math.round((b - a) / 2.4));
      for (let k = 0; k < pieces; k++) {
        const [p, q] = [a + ((b - a) * k) / pieces, a + ((b - a) * (k + 1)) / pieces];
        const c = LEAF[(k * 7 + Math.floor(Math.abs(f.x))) % 3] as Colour;
        const more = ((k * 5) % 3) * 0.06;
        s.box([p, q], [-half - more, half + more], [0, high - more], c);
        s.box(
          [p + 0.3, q - 0.4],
          [-half * 0.5, half * 0.6],
          [high - more, high + 0.08],
          [c[0] * 1.16, c[1] * 1.16, c[2] * 1.1],
        );
      }
    }
  }
}
