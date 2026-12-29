/** The brass cup of the poker table: turned out of one piece, with a rim, a line around it and a knob. */
import { HEAD, LIGHT, type Triangles } from "@games/stage";
import { CUP } from "../poker/cup";

/** Of every point: its place and its normal. */
export const CUP_POINT = [3, 3] as const;
/** Where one is: x y z and its size, then its turn, how far it leans and to which side. */
export const CUP_PLACE = [4, 3] as const;

const { radius: R, high: H } = CUP;
/** From the knob down to the rim: how wide, and how high. A small step makes an edge that you see. */
const SIDE: readonly (readonly [wide: number, y: number])[] = [
  ...[
    [0.001, 1.26],
    [0.08, 1.255],
    [0.15, 1.225],
    [0.19, 1.17],
    [0.18, 1.11],
    [0.13, 1.06],
    [0.11, 1.0],
    [0.13, 0.965],
    [0.24, 0.95],
    [0.42, 0.925],
    [0.58, 0.875],
    [0.7, 0.8],
    [0.78, 0.7],
    [0.83, 0.58],
    [0.862, 0.46],
  ].map(([w, y]) => [w as number, y as number] as const),
  // The line around it.
  ...[
    [0.868, 0.43],
    [0.846, 0.42],
    [0.85, 0.39],
    [0.88, 0.38],
  ].map(([w, y]) => [w as number, y as number] as const),
  ...[
    [0.905, 0.26],
    [0.925, 0.13],
    [0.945, 0.105],
    [0.99, 0.09],
    [1, 0.065],
    [1, 0.02],
    [0.985, 0],
  ].map(([w, y]) => [w as number, y as number] as const),
];

export function cupShape(sides = 48): Triangles {
  const vertices: number[] = [];
  const indices: number[] = [];
  const points = SIDE.map(([w, y]) => [w * R, y * H] as const);
  for (const [i, [r, y]] of points.entries()) {
    // At right angles to the line between its neighbours, away from the middle.
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const [dr, dy] = [(b?.[0] ?? r) - (a?.[0] ?? r), (b?.[1] ?? y) - (a?.[1] ?? y)];
    const l = Math.hypot(dr, dy) || 1;
    const [out, up] = [-dy / l, dr / l];
    for (let k = 0; k < sides; k++) {
      const turn = (k / sides) * 2 * Math.PI;
      const [x, z] = [Math.cos(turn), Math.sin(turn)];
      vertices.push(x * r, y, z * r, x * out, up, z * out);
    }
  }
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const [p, q] = [i * sides + k, i * sides + ((k + 1) % sides)];
      indices.push(p, q, p + sides, p + sides, q, q + sides);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export const CUP_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace;   // x y z, and its size
layout(location=3) in vec3 aTurns;   // turn, how far it leans, and to which side
uniform mat4 uCamera;
out vec3 vAt, vNormal, vLocal;
vec3 leaned(vec3 p) {
  float s = sin(aTurns.x), c = cos(aTurns.x);
  p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
  vec2 way = vec2(cos(aTurns.z), sin(aTurns.z));
  float along = dot(p.xz, way), ts = sin(aTurns.y), tc = cos(aTurns.y);
  return vec3(p.xz + way * (along * tc + p.y * ts - along), p.y * tc - along * ts).xzy;
}
void main() {
  vAt = aPlace.xyz + leaned(aAt) * aPlace.w;
  vNormal = leaned(aNormal);
  vLocal = aAt;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

/** As the brass of the stage: what it mirrors is brighter above than below. Turned, so lines go round. */
export const CUP_FRAGMENT = `${HEAD}
in vec3 vAt, vNormal, vLocal;
uniform vec3 uBright, uDark;
out vec4 colour;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  vec3 r = reflect(normalize(vAt - uEye), n);
  float sky = smoothstep(-0.9, 0.9, r.y) * 0.62 + 0.3 * smoothstep(0.25, 0.9, r.z);
  // A window on its left, as every brass thing in a room has one.
  float window = smoothstep(0.62, 0.8, dot(r, normalize(vec3(-0.62, 0.62, 0.48)))) * 0.45;
  float turned = 0.5 + 0.5 * sin(vLocal.y * 60.0);
  vec3 base = mix(uDark, uBright, clamp(sky + window + turned * 0.04, 0.0, 1.3));
  colour = vec4(screen(lit(base, vAt, n, 0.4)), 1.0);
}`;
