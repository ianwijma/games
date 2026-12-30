/** The strip of leather that hangs between the pegs: how it bends, and how it is drawn. */
import { type Colour, fields, type Gl, light, type Program } from "@games/stage";
import { ROUND_PLACE } from "../draw/shaders";
import { SHAPE_POINT } from "../draw/shape";
import { pegAt } from "./turn";

/** Centimetres. x to the right, y up from the middle of the wheel, z to the player. */
export const PEGS = { ring: 48, thick: 0.6, from: 2.2, to: 7.4 } as const;
export const LEATHER = {
  /** Where it is held, and how long it is from there. */
  top: 59.7,
  long: 13,
  /** Thicker than a real one, or you would not see it on a phone. */
  thick: 0.9,
  from: 3.1,
  to: 6.7,
} as const;

const { PI, cos, sin } = Math;
/** Where a peg is, when this place of the rim is under the leather. */
export const pegPlace = (peg: number, at: number): readonly [number, number] => {
  const a = (peg - at) * PI * 2;
  return [sin(a) * PEGS.ring, cos(a) * PEGS.ring];
};

/**
 * How far the leather is aside where the pegs come by, in centimetres to the right. The pegs on both sides of its tip push it
 * away. `swings`: how far it would be if there were no pegs, just after one let it go.
 */
export function asideAt(
  pegs: readonly number[],
  { at, peg }: { at: number; peg: number },
  swings = 0,
): number {
  const room = PEGS.thick + LEATHER.thick / 2;
  const left = pegPlace(pegAt(pegs, peg), at)[0] + room;
  const right = pegPlace(pegAt(pegs, peg + 1), at)[0] - room;
  return right < left ? (left + right) / 2 : Math.max(left, Math.min(right, swings));
}

/** So many seconds after a peg let go: it swings back and trembles, from `side` (-1 or 1). */
export const tremble = (side: number, seconds: number): number =>
  seconds > 0.4 ? 0 : side * 5.2 * Math.exp(-seconds / 0.05) * cos(seconds * PI * 2 * 11);

const PIECES = 14;
/** The points down its middle, and which way it goes there. It is bent the most where it is held. */
export function curveOf(aside: number): { x: number; y: number; lean: number }[] {
  const step = LEATHER.long / PIECES;
  // It touches the peg a bit above its tip.
  const [touches, all] = [PIECES - 1, PIECES + 1];
  let lean = (aside * 1.6) / LEATHER.long;
  let points: { x: number; y: number; lean: number }[] = [];
  for (let tries = 0; tries < 4; tries++) {
    let [x, y] = [0, LEATHER.top as number];
    points = Array.from({ length: all }, (_, k) => {
      const s = k / PIECES;
      const own = lean * (2 * s - s * s);
      if (k > 0) {
        const middle = lean * (2 * (s - 0.5 / PIECES) - (s - 0.5 / PIECES) ** 2);
        x += sin(middle) * step;
        y -= cos(middle) * step;
      }
      return { x, y, lean: own };
    });
    const got = (points[touches] as { x: number }).x;
    if (Math.abs(got) < 0.01) break;
    lean *= aside / got;
  }
  return points;
}

/** Draws it with the shaders for round things. */
export function createLeather(gl: Gl, colour: Colour, edge: Colour) {
  const EACH = SHAPE_POINT.reduce((a, b) => a + b, 0);
  /** Two faces, two edges and the tip, each with points of its own. */
  const data = new Float32Array((4 * (PIECES + 1) * 2 + 4) * EACH);
  const indices: number[] = [];
  for (let face = 0; face < 4; face++) {
    for (let k = 0; k < PIECES; k++) {
      const p = (face * (PIECES + 1) + k) * 2;
      indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
  }
  const tip = 4 * (PIECES + 1) * 2;
  indices.push(tip, tip + 2, tip + 1, tip + 1, tip + 2, tip + 3);
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  const points = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, points);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  fields(gl, SHAPE_POINT);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const [skin, side] = [light(colour), light(edge)];
  let n = 0;
  const point = (at: number[], normal: number[], own: readonly number[]) => {
    data.set([...at, ...normal, 0, 0, 0, ...own, ...own], n * EACH);
    n++;
  };
  const draw = () => {
    // It is one thing that stands where its points say.
    const first = SHAPE_POINT.length;
    gl.vertexAttrib4f(first, 0, 0, 0, 1);
    gl.vertexAttrib4f(first + 1, 0, 0, 0, 1);
    gl.vertexAttrib4f(first + ROUND_PLACE.length - 1, 1, 1, 1, 1);
    gl.bindVertexArray(array);
    gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
  };
  return {
    bend(aside: number) {
      const curve = curveOf(aside);
      const half = LEATHER.thick / 2;
      const { from, to } = LEATHER;
      n = 0;
      // To the left, to the player, to the right, and to the back.
      for (const face of [0, 1, 2, 3]) {
        for (const { x, y, lean } of curve) {
          const [nx, ny] = [cos(lean) * half, sin(lean) * half];
          const [l, r] = [
            [x - nx, y - ny],
            [x + nx, y + ny],
          ] as [number[], number[]];
          if (face === 0 || face === 2) {
            const [p, way] = face === 0 ? [l, -1] : [r, 1];
            const normal = [cos(lean) * way, sin(lean) * way, 0];
            point([...p, from], normal, skin);
            point([...p, to], normal, skin);
          } else {
            const [z, way] = face === 1 ? [to, 1] : [from, -1];
            point([...l, z], [0, 0, way], face === 1 ? side : skin);
            point([...r, z], [0, 0, way], face === 1 ? side : skin);
          }
        }
      }
      const { x, y, lean } = curve[curve.length - 1] as { x: number; y: number; lean: number };
      const [nx, ny] = [cos(lean) * half, sin(lean) * half];
      for (const way of [-1, 1]) {
        for (const z of [from, to]) {
          point([x + nx * way, y + ny * way, z], [sin(lean), -cos(lean), 0], side);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    },
    shade(lay: (p: Program) => void, programs: { shade: Program }) {
      lay(programs.shade);
      draw();
    },
    draw(lay: (p: Program) => void, programs: { draw: Program }) {
      lay(programs.draw);
      gl.uniform1f(programs.draw.at("uGloss"), 0.08);
      draw();
    },
  };
}
