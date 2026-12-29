import type { Point } from "./look";

/** Sixteen numbers, column by column, as WebGL wants them. */
export type Matrix = Float32Array;

export function times(a: Matrix, b: Matrix): Matrix {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[k * 4 + r] as number) * (b[c * 4 + k] as number);
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

export interface Screen {
  /** CSS pixels. */
  width: number;
  height: number;
  /** What lies over the picture, at the top and at the bottom: nothing that matters goes there. */
  top?: number;
  bottom?: number;
}

export interface Camera {
  /** From the machine to the screen. */
  matrix: Matrix;
  eye: Point;
  /** Nothing closer or further away than this is seen. */
  near: number;
  far: number;
  /** Where a point of the machine is on the screen, in CSS pixels. */
  onScreen(p: Point): { x: number; y: number };
  /** Which x of the machine is under this pixel, on the upright plane at `z`? */
  across(x: number, y: number, z: number): number;
}

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface View {
  /** How far it looks down, in degrees. Two of them: steeper as far as there is empty space. */
  tilt: number | readonly [number, number];
  wide: number;
  show: readonly Point[];
}

/**
 * A camera that comes as close as it can with everything in `show` still in the picture, on every
 * shape of screen.
 */
export function fitCamera(view: View, screen: Screen): Camera {
  const [least, most] = typeof view.tilt === "number" ? [view.tilt, view.tilt] : view.tilt;
  let tilt = least;
  // On a tall screen the width decides how close it comes, and there is empty space above and below.
  // Looking down more makes the table longer, until that space is used.
  while (tilt < most && stand(view, tilt + 1, screen).spare > 0) tilt++;
  return cameraAt(view, tilt, screen);
}

/** Where does it stand to see everything, and how much could it still go up or down? */
function stand(view: View, tilt: number, screen: Screen) {
  const { width, height, top = 0, bottom = 0 } = screen;
  const a = (tilt * Math.PI) / 180;
  const forward: Point = [0, -Math.sin(a), -Math.cos(a)];
  const up: Point = [0, Math.cos(a), -Math.sin(a)];
  // The short side of the screen sees `wide`, the long one more.
  const short = Math.min(width, height);
  const [tx, ty] = [(view.wide * width) / short, (view.wide * height) / short];
  const [above, below] = [ty * (1 - (2 * top) / height), ty * (1 - (2 * bottom) / height)];
  const seen = view.show.map((p) => ({ x: p[0], y: dot(p, up), z: dot(p, forward) }));

  /** With the camera at this depth: between which heights must it be? Null when it is too close. */
  const heights = (depth: number): [number, number] | null => {
    let [lo, hi] = [-Infinity, Infinity];
    for (const p of seen) {
      const far = p.z - depth;
      if (far <= 1 || Math.abs(p.x) > tx * far) return null;
      lo = Math.max(lo, p.y - above * far);
      hi = Math.min(hi, p.y + below * far);
    }
    return lo <= hi ? [lo, hi] : null;
  };
  let near = Math.min(...seen.map((p) => p.z));
  let far = near - 2000;
  for (let i = 0; i < 50; i++) {
    const middle = (near + far) / 2;
    if (heights(middle)) far = middle;
    else near = middle;
  }
  const [lo, hi] = heights(far) ?? [0, 0];
  const y = (lo + hi) / 2;
  const eye: Point = [0, up[1] * y + forward[1] * far, up[2] * y + forward[2] * far];
  // Under a tenth of a millimetre is rounding.
  return { eye, forward, up, tx, ty, depths: seen.map((p) => p.z - far), spare: hi - lo - 0.01 };
}

function cameraAt(view: View, tilt: number, screen: Screen): Camera {
  const { width, height } = screen;
  const { eye, forward, up, tx, ty, depths } = stand(view, tilt, screen);
  // The eye looks along -z: to the right, up, and back at us are its axes.
  const back: Point = [-forward[0], -forward[1], -forward[2]];
  const see = new Float32Array([
    ...[1, up[0], back[0], 0],
    ...[0, up[1], back[1], 0],
    ...[0, up[2], back[2], 0],
    ...[-eye[0], -dot(up, eye), -dot(back, eye), 1],
  ]);
  const n = Math.max(1, Math.min(...depths) * 0.5);
  const f = Math.max(...depths) * 1.6 + 20;
  const project = new Float32Array([
    ...[1 / tx, 0, 0, 0],
    ...[0, 1 / ty, 0, 0],
    ...[0, 0, (f + n) / (n - f), -1],
    ...[0, 0, (2 * f * n) / (n - f), 0],
  ]);
  const matrix = times(project, see);
  const at = (i: number) => matrix[i] as number;

  return {
    matrix,
    eye,
    near: n,
    far: f,
    onScreen([px, py, pz]) {
      const row = (r: number) => at(r) * px + at(4 + r) * py + at(8 + r) * pz + at(12 + r);
      const w = row(3);
      return { x: ((row(0) / w + 1) / 2) * width, y: ((1 - row(1) / w) / 2) * height };
    },
    across(x, y, z) {
      const [sx, sy] = [((2 * x) / width - 1) * tx, (1 - (2 * y) / height) * ty];
      // The way of the look through this pixel.
      const way = (k: 0 | 1 | 2) => forward[k] + (k === 0 ? sx : 0) + up[k] * sy;
      const reach = (z - eye[2]) / way(2);
      return eye[0] + way(0) * reach;
    },
  };
}

/**
 * The same camera, gone to the side around an upright line through a point, as somebody who leans over to
 * look past a thing. `angle` in radians: more than 0 is to the right. `across` stays that of the old one.
 */
export function aside(camera: Camera, angle: number, around: Point): Camera {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const go = ([x, y, z]: Point, s: number): Point => {
    const [dx, dz] = [x - around[0], z - around[2]];
    return [around[0] + dx * c + dz * s, y, around[2] + dz * c - dx * s];
  };
  // The camera goes to the right, or everything else to the left: that is the same picture.
  const origin = go([0, 0, 0], -s);
  const turn = new Float32Array([
    ...[c, 0, s, 0],
    ...[0, 1, 0, 0],
    ...[-s, 0, c, 0],
    ...[origin[0], 0, origin[2], 1],
  ]);
  return {
    ...camera,
    matrix: times(camera.matrix, turn),
    eye: go(camera.eye, s),
    onScreen: (p) => camera.onScreen(go(p, -s)),
  };
}

/** The light as a camera: everything between `from` and `to` fits, seen along the light. */
export function sunMatrix(way: Point, from: Point, to: Point): Matrix {
  const l = Math.hypot(...way);
  const back: Point = [way[0] / l, way[1] / l, way[2] / l];
  // Any two directions at right angles to it.
  const flat = Math.hypot(back[1], back[2]) || 1;
  const right: Point = [flat, (-back[0] * back[1]) / flat, (-back[0] * back[2]) / flat];
  const up: Point = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  const corners: Point[] = [];
  for (const x of [from[0], to[0]])
    for (const y of [from[1], to[1]]) for (const z of [from[2], to[2]]) corners.push([x, y, z]);
  const rows = [right, up, back].map((axis) => {
    const all = corners.map((c) => dot(axis, c));
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    return { axis, scale: 2 / (hi - lo), shift: -(hi + lo) / (hi - lo) };
  }) as [Row, Row, Row];
  const [r, u, b] = rows;
  // Depth runs away from the light.
  return new Float32Array([
    ...[r.axis[0] * r.scale, u.axis[0] * u.scale, -b.axis[0] * b.scale, 0],
    ...[r.axis[1] * r.scale, u.axis[1] * u.scale, -b.axis[1] * b.scale, 0],
    ...[r.axis[2] * r.scale, u.axis[2] * u.scale, -b.axis[2] * b.scale, 0],
    ...[r.shift, u.shift, -b.shift, 1],
  ]);
}
interface Row {
  axis: Point;
  scale: number;
  shift: number;
}
