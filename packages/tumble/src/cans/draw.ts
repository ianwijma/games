/**
 * Draws what stands in a stall in the light of `@games/stage`: tin with a paper label and with the dents that it got,
 * planks and shelves, and the balls. No picture files: labels are painted once, and the rest is worked out.
 */
import {
  boxShape,
  type Gl,
  HEAD,
  LIGHT,
  many,
  type Paint,
  type Program,
  painted,
  program,
  SHADE_FRAGMENT,
  seat,
  type Triangles,
  TURN,
} from "@games/stage";
import type { Quat, Three } from "../turn";
import { BALLS, type BallName, THINGS, type ThingName } from "./things";

type CanName = { [K in ThingName]: (typeof THINGS)[K]["can"] extends true ? K : never }[ThingName];
type WoodName = Exclude<ThingName, CanName>;

/** Where it was hit, as the can itself sees it, and how deep. */
export interface Dent {
  at: Three;
  deep: number;
}
/** More than this it does not show. */
export const DENTS = 3;

export interface ShownCan {
  what: CanName;
  at: Three;
  turn: Quat;
  /** Which label, by its place in `LABELS`. */
  label: number;
  /** How far the label is turned around it, from 0 to 1. */
  around: number;
  dents: readonly Dent[];
}
export interface ShownWood {
  what: WoodName;
  at: Three;
  turn: Quat;
}
export interface ShownBall {
  /** Also what goes in a gun, for where it lies ready. */
  what: BallName | "cork" | "shell";
  at: Three;
  turn: Quat;
  /** Default: as big as it is. */
  radius?: number;
}
export interface ShownStall {
  cans: readonly ShownCan[];
  woods: readonly ShownWood[];
  balls: readonly ShownBall[];
}

// ---------------------------------------------------------------- the labels

const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
interface Label {
  ground: string;
  ink: string;
  band: string;
  words: string;
}
/** What is in the cans. Our own kitchen: no brand that exists. The last one is the full one. */
export const LABELS: readonly Label[] = [
  { ground: "#b3352a", ink: "#fbf1da", band: "#e8b04a", words: "BEANS" },
  { ground: "#efe3c6", ink: "#9c2f27", band: "#1f6b4a", words: "SOUP" },
  { ground: "#235f86", ink: "#fbf1da", band: "#e8b04a", words: "PEAS" },
  { ground: "#e39a2d", ink: "#3a2411", band: "#fbf1da", words: "FIZZ" },
  { ground: "#2c7d55", ink: "#fbf1da", band: "#c9e07a", words: "LIME" },
  { ground: "#7b3f78", ink: "#fbf1da", band: "#efb8cf", words: "GRAPE" },
  { ground: "#23262b", ink: "#ffce54", band: "#ffce54", words: "FULL" },
];
/** The last label: for a can that is full. */
export const FULL_LABEL = LABELS.length - 1;
/** Dots of one label: as long as it is around a can. It has its word twice, so one is always in sight. */
const [LABEL_W, LABEL_H] = [768, 192];

const sheet: Paint = (ctx) => {
  ctx.translate(-LABEL_W / 2, (-LABEL_H * LABELS.length) / 2);
  for (const { ground, ink, band, words } of LABELS) {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, LABEL_W, LABEL_H);
    ctx.fillStyle = band;
    ctx.fillRect(0, 10, LABEL_W, 11);
    ctx.fillRect(0, LABEL_H - 21, LABEL_W, 11);
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 84px ${DISPLAY}`;
    for (const x of [LABEL_W / 4, (LABEL_W * 3) / 4]) {
      ctx.fillText(words, x, LABEL_H / 2 + 5, LABEL_W * 0.33);
      // A star between the words.
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5 - Math.PI / 2;
        const r = k % 2 === 0 ? 34 : 14;
        ctx.lineTo(x + LABEL_W / 4 + Math.cos(a) * r, LABEL_H / 2 + Math.sin(a) * r);
      }
      ctx.fill();
    }
    ctx.translate(0, LABEL_H);
  }
};

// ---------------------------------------------------------------- shapes

/** A tin: rims at both ends, ribs above and below the label, and lids that lie a bit deeper. */
function tin(wide: number, high: number): Triangles {
  const [r, h, AROUND] = [wide / 2, high / 2, 36];
  const line: [number, number][] = [
    ...([
      [0, -h + 0.45],
      [r - 0.75, -h + 0.45],
      [r - 0.6, -h + 0.1],
      [r - 0.35, -h],
    ] as [number, number][]),
    ...([
      [r - 0.05, -h + 0.08],
      [r, -h + 0.35],
      [r - 0.14, -h + 0.7],
    ] as [number, number][]),
  ];
  // Enough of them, or a dent has nothing to bend.
  const rows = 15;
  for (let k = 0; k <= rows; k++) {
    const y = -h + 0.95 + ((2 * h - 1.9) * k) / rows;
    const rib = Math.abs(y) > h * 0.66 && k % 2 === 1 ? 0.14 : 0;
    line.push([r - 0.16 - rib, y]);
  }
  for (const [x, y] of line.slice(0, 7).reverse()) line.push([x, -y]);

  const [vertices, indices]: [number[], number[]] = [[], []];
  for (const [k, [x, y]] of line.entries()) {
    // Which way it looks: square to the line, as the mean of the pieces before and after it.
    const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(line.length - 1, k + 1)]] as [
      [number, number],
      [number, number],
    ];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    for (let i = 0; i <= AROUND; i++) {
      const t = (i / AROUND) * Math.PI * 2;
      const [s, c] = [Math.sin(t), Math.cos(t)];
      vertices.push(x * s, y, x * c, (dy / l) * s, -dx / l, (dy / l) * c);
    }
  }
  const n = AROUND + 1;
  for (let k = 0; k < line.length - 1; k++) {
    for (let i = 0; i < AROUND; i++) {
      const p = k * n + i;
      indices.push(p, p + 1, p + n, p + 1, p + n + 1, p + n);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
/** Half a centimetre of nothing around it: a cube of 1 that every plank stretches. */
function cube(): Triangles {
  const vertices: number[] = [];
  const triangles = boxShape([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], 0, 0, (at, normal) =>
    vertices.push(...at, ...normal),
  );
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(triangles) };
}
/** A ball of 1, out of the sides of a cube. */
function globe(): Triangles {
  const [vertices, indices, N]: [number[], number[], number] = [[], [], 10];
  for (const axis of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      const first = vertices.length / 6;
      for (let i = 0; i <= N; i++) {
        for (let k = 0; k <= N; k++) {
          const v = [0, 0, 0];
          v[axis] = side;
          v[(axis + 1) % 3] = Math.tan(((i / N - 0.5) * Math.PI) / 2);
          v[(axis + 2) % 3] = Math.tan(((k / N - 0.5) * Math.PI) / 2);
          const l = Math.hypot(...v);
          const at = v.map((x) => x / l);
          vertices.push(...at, ...at);
          if (i === N || k === N) continue;
          const p = first + i * (N + 1) + k;
          const [a, b] = side > 0 ? [p + N + 1, p + 1] : [p + 1, p + N + 1];
          indices.push(p, a, b, b, a, p + N + 2);
        }
      }
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

// ---------------------------------------------------------------- shaders

const CAN_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace;   // x y z, and its label with how far that is turned
layout(location=3) in vec4 aTurn;
layout(location=4) in vec4 aDent0;   // where, and how deep
layout(location=5) in vec4 aDent1;
layout(location=6) in vec4 aDent2;
uniform mat4 uCamera;
uniform vec2 uSize;                  // half its width and half its height
out vec3 vAt, vLocal, vNormal, vOwn;
flat out float vLabel;
out float vDeep;
${TURN}
vec3 pushed(vec3 p, vec4 dent) {
  // Tin folds: flat sides, with a crease around them. It is longer than it is wide, as a fold in a can.
  vec3 to = (p - dent.xyz) / (uSize.x * vec3(0.72, 0.95, 0.72));
  float f = max(0.0, 1.0 - length(to));
  float r = length(p.xz);
  if (r > 0.3) p.xz *= 1.0 - min(dent.w * min(f, 0.82), r * 0.5) / r;
  return p;
}
vec3 dented(vec3 p) { return pushed(pushed(pushed(p, aDent0), aDent1), aDent2); }
void main() {
  vLocal = aAt;
  vOwn = aNormal;
  vec3 p = aAt, n = aNormal;
  vDeep = 0.0;
  if (aDent0.w > 0.0) {
    p = dented(aAt);
    vDeep = distance(p, aAt);
    // Which way it looks now, from two places close to it.
    vec3 u = normalize(cross(abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n));
    vec3 v = cross(n, u);
    n = normalize(cross(dented(aAt + u * 0.25) - p, dented(aAt + v * 0.25) - p));
  }
  vAt = aPlace.xyz + turned(aTurn, p);
  vNormal = turned(aTurn, n);
  vLabel = aPlace.w;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

/** What metal mirrors: brighter above than below, and the room behind the player. */
const METAL = `
vec3 metal(vec3 light_, vec3 dark, vec3 p, vec3 n) {
  vec3 r = reflect(normalize(p - uEye), n);
  float sky = smoothstep(-0.9, 0.9, r.y) * 0.62 + 0.4 * smoothstep(0.25, 0.95, r.z) + 0.16 * smoothstep(0.55, 0.75, abs(r.x));
  return mix(dark, light_, clamp(sky, 0.0, 1.15));
}`;

const CAN_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal, vOwn;
flat in float vLabel;
in float vDeep;
uniform vec2 uSize;
uniform sampler2D uLabels;
out vec4 colour;
${LIGHT}
${METAL}
void main() {
  vec3 n = normalize(vNormal);
  float up = vLocal.y / uSize.y;
  float edge = 0.64;
  bool paper = abs(vOwn.y) < 0.6 && abs(up) < edge && length(vLocal.xz) > uSize.x * 0.8;
  if (paper) {
    float a = atan(vLocal.x, vLocal.z) / 6.2831853 + fract(vLabel);
    // Where the way around begins again the picture would be read far too small: so there it is read from the other half.
    float b = fract(a + 0.5) - 0.5, c = fract(a);
    float u = fwidth(b) < fwidth(c) ? b : c;
    float v = (floor(vLabel) + 0.5 - up / edge * 0.47) / ${LABELS.length.toFixed(1)};
    vec3 base = texture(uLabels, vec2(u, v)).rgb;
    // Less light gets into a dent.
    base *= 1.0 - clamp(vDeep * 0.16, 0.0, 0.34);
    float ends = smoothstep(edge, edge - 0.03, abs(up));
    colour = vec4(screen(lit(base * mix(0.72, 1.0, ends), vAt, n, 0.07)), 1.0);
    return;
  }
  bool full = floor(vLabel) > ${(LABELS.length - 1.5).toFixed(1)};
  vec3 bright = full ? vec3(0.24, 0.25, 0.28) : vec3(0.72, 0.75, 0.79);
  vec3 dark = full ? vec3(0.03, 0.03, 0.035) : vec3(0.1, 0.11, 0.13);
  float lid = abs(vOwn.y) > 0.6 ? 0.86 : 1.0;
  colour = vec4(screen(lit(metal(bright, dark, vAt, n) * lid, vAt, n, 0.4)), 1.0);
}`;

const WOOD_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace;   // x y z, and which wood
layout(location=3) in vec4 aTurn;
layout(location=4) in vec3 aSize;
uniform mat4 uCamera;
out vec3 vAt, vLocal, vNormal, vOwn;
flat out vec3 vSize;
flat out float vKind;
${TURN}
void main() {
  vLocal = aAt * aSize;
  vSize = aSize;
  vOwn = aNormal;
  vAt = aPlace.xyz + turned(aTurn, vLocal);
  vNormal = turned(aTurn, aNormal);
  vKind = aPlace.w;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;
const WOOD_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal, vOwn;
flat in vec3 vSize;
flat in float vKind;
out vec4 colour;
${LIGHT}
float dice(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 p = vLocal + vKind * 17.0;
  // Long lines along the grain that wander a little.
  vec2 across = p.yz + vec2(noise(vec2(p.x * 0.16, 3.0)), noise(vec2(p.x * 0.13, 9.0))) * 0.9;
  float line = noise(vec2(p.x * 0.22, (across.x + across.y * 0.83) * 2.6));
  float fine = noise(vec2(p.x * 0.9, (across.x * 1.1 + across.y) * 13.0));
  vec3 bright = vKind < 0.5 ? vec3(0.52, 0.33, 0.16) : vec3(0.42, 0.27, 0.12);
  vec3 base = mix(bright * 0.34, bright, clamp(line * 0.85 + fine * 0.45 - 0.1, 0.0, 1.0));
  // The edges are worn, so a plank ends somewhere.
  vec3 far = vSize * 0.5 - abs(vLocal);
  vec3 a = abs(vOwn);
  float rim = min(a.x > 0.5 ? 9.0 : far.x, min(a.y > 0.5 ? 9.0 : far.y, a.z > 0.5 ? 9.0 : far.z));
  base *= mix(1.35, 1.0, smoothstep(0.0, 0.22, rim));
  // A crate is made of boards, with a frame around them.
  if (vKind > 0.5) {
    float board = abs(fract(vLocal.y / 3.4) - 0.5);
    base *= mix(0.45, 1.0, smoothstep(0.5, 0.45, board));
    base *= mix(1.0, 0.62, smoothstep(1.7, 1.5, rim) * smoothstep(1.35, 1.5, rim));
  }
  colour = vec4(screen(lit(base, vAt, n, 0.05)), 1.0);
}`;

const BALL_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace;   // x y z, and half its width
layout(location=3) in vec4 aTurn;
layout(location=4) in float aKind;
uniform mat4 uCamera;
out vec3 vAt, vLocal, vNormal;
flat out float vKind;
${TURN}
void main() {
  vLocal = aAt;
  vNormal = turned(aTurn, aNormal);
  vAt = aPlace.xyz + vNormal * aPlace.w;
  vKind = aKind;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;
const BALL_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal;
flat in float vKind;
out vec4 colour;
${LIGHT}
${METAL}
void main() {
  vec3 n = normalize(vNormal), p = normalize(vLocal);
  vec3 base;
  float shine = 0.12;
  if (vKind < 0.5) {
    // Leather in two colours, with a seam.
    float seam = p.y + 0.42 * sin(2.0 * atan(p.z, p.x)) * (1.0 - p.y * p.y);
    base = seam > 0.0 ? vec3(0.62, 0.07, 0.04) : vec3(0.85, 0.74, 0.5);
    base *= mix(0.4, 1.0, smoothstep(0.02, 0.05, abs(seam)));
  } else if (vKind < 1.5) {
    // White, with dimples.
    vec3 q = p * 6.5;
    vec3 d = fract(q) - 0.5;
    float dimple = smoothstep(0.42, 0.2, length(d));
    base = vec3(0.88) * mix(1.0, 0.72, dimple);
    shine = 0.3;
  } else if (vKind < 2.5) {
    float part = floor((atan(p.z, p.x) / 6.2831853 + 0.5) * 6.0);
    float k = mod(part, 6.0);
    base = mod(k, 2.0) < 0.5 ? vec3(0.9, 0.88, 0.82) : k < 2.0 ? vec3(0.72, 0.08, 0.06) : k < 4.0 ? vec3(0.9, 0.55, 0.04) : vec3(0.05, 0.28, 0.6);
    if (abs(p.y) > 0.93) base = vec3(0.9, 0.88, 0.82);
    shine = 0.35;
  } else if (vKind < 3.5) {
    base = metal(vec3(0.34, 0.36, 0.4), vec3(0.02, 0.02, 0.025), vAt, n);
    shine = 0.6;
  } else if (vKind < 4.5) {
    // Cork, with its small holes.
    base = vec3(0.56, 0.34, 0.16) * (0.8 + 0.2 * step(0.32, fract(sin(dot(floor(p * 7.0), vec3(12.9, 78.2, 37.7))) * 43758.5)));
    shine = 0.02;
  } else {
    // A shell: a brass foot, and red above it.
    base = p.y < -0.2 ? metal(vec3(0.78, 0.55, 0.2), vec3(0.2, 0.11, 0.02), vAt, n) : vec3(0.6, 0.05, 0.04);
  }
  colour = vec4(screen(lit(base, vAt, n, shine)), 1.0);
}`;

// ---------------------------------------------------------------- the drawer

const CAN_NAMES = Object.keys(THINGS).filter((k) => THINGS[k as ThingName].can) as CanName[];
/** In the order of the shader. */
const BALL_KIND = { leather: 0, golf: 1, beach: 2, iron: 3, cork: 4, shell: 5 } as const;
const WOOD_KIND = { short: 0, plank: 0, long: 0, crate: 1 } as const;
/** The most of each that one picture has. */
const MOST = { cans: 96, woods: 24, balls: 24 };
/** How deep a hit of this speed goes (cm/s and centimetres), and in what. */
export const dentOf = (speed: number, what: CanName) =>
  what === "full" ? 0 : Math.min(1, Math.max(0, (speed - 160) / 700)) * THINGS[what].wide * 0.27;

/**
 * Everything of a stall, for in the `things` of a stage: `set` it in `load`, and call the other two in `shade` and
 * `draw`. Make it again when a phone took the graphics card away.
 */
export function createCans(gl: Gl) {
  const [can, canShade] = [
    program(gl, CAN_VERTEX, CAN_FRAGMENT),
    program(gl, CAN_VERTEX, SHADE_FRAGMENT),
  ];
  const [wood, woodShade] = [
    program(gl, WOOD_VERTEX, WOOD_FRAGMENT),
    program(gl, WOOD_VERTEX, SHADE_FRAGMENT),
  ];
  const [ball, ballShade] = [
    program(gl, BALL_VERTEX, BALL_FRAGMENT),
    program(gl, BALL_VERTEX, SHADE_FRAGMENT),
  ];
  const tins = CAN_NAMES.map((what) => {
    const { wide, high } = THINGS[what];
    const place = { point: [3, 3], place: [4, 4, 4, 4, 4] };
    return { what, size: [wide / 2, high / 2] as const, all: many(gl, tin(wide, high), place) };
  });
  const planks = many(gl, cube(), { point: [3, 3], place: [4, 4, 3] });
  const globes = many(gl, globe(), { point: [3, 3], place: [4, 4, 1] });
  const labels = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, labels);
  const picture = painted(LABEL_W, LABEL_H * LABELS.length, 1, sheet);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  // Smaller than this and the labels run into each other.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
  gl.generateMipmap(gl.TEXTURE_2D);

  const data = new Float32Array(MOST.cans * 20);
  const draw = (lay: (p: Program) => void, shade: boolean) => {
    const own = shade ? canShade : can;
    lay(own);
    if (!shade) {
      seat(gl, 1, gl.TEXTURE_2D, labels);
      gl.uniform1i(own.at("uLabels"), 1);
    }
    for (const { size, all } of tins) {
      gl.uniform2f(own.at("uSize"), ...size);
      all.draw();
    }
    lay(shade ? woodShade : wood);
    planks.draw();
    lay(shade ? ballShade : ball);
    globes.draw();
  };
  return {
    set({ cans, woods, balls }: ShownStall) {
      for (const { what, all } of tins) {
        const own = cans.filter((c) => c.what === what).slice(0, MOST.cans);
        for (const [k, { at, turn, label, around, dents }] of own.entries()) {
          data.fill(0, k * 20 + 8, k * 20 + 20);
          // Never a whole one: that would be the next label.
          data.set([...at, label + Math.min(0.999, around), ...turn], k * 20);
          for (const [i, dent] of dents.slice(-DENTS).entries()) {
            data.set([...dent.at, dent.deep], k * 20 + 8 + i * 4);
          }
        }
        all.set(data, own.length);
      }
      const boards = woods.slice(0, MOST.woods);
      for (const [k, { what, at, turn }] of boards.entries()) {
        data.set([...at, WOOD_KIND[what], ...turn, ...THINGS[what].size], k * 11);
      }
      planks.set(data, boards.length);
      const round = balls.slice(-MOST.balls);
      for (const [k, { what, at, turn, radius }] of round.entries()) {
        const own = radius ?? (what === "cork" || what === "shell" ? 2 : BALLS[what].radius);
        data.set([...at, own, ...turn, BALL_KIND[what]], k * 9);
      }
      globes.set(data, round.length);
    },
    shade: (lay: (p: Program) => void) => draw(lay, true),
    draw: (lay: (p: Program) => void) => draw(lay, false),
  };
}
