/** Puts the machine and everything that moves on the stage. */
import {
  type Camera,
  createStage,
  type Gl,
  HEAD,
  LIGHT,
  light,
  many,
  type Point,
  program,
  type Screen,
  SHADE_FRAGMENT,
  type Things,
  type Triangles,
  TURN,
  times,
} from "@games/stage";
import { type BonkLook, DEEP, formsOf, partsOf, STAIR, showOf, signsOf } from "./machine";
import type { Cloth, Piece } from "./pieces";
import { type Dress, type Extra, type Name, toys } from "./toys";
import type { Turned } from "./turns";

/** A colour as light: 1 is all of it, and what glows may have more. */
export type Tint = readonly [number, number, number];
export type Put = (
  what: Name | Extra,
  at: Point,
  turn: Turned,
  size: Point,
  /** The colour of a skin and of what glows. Default: white. */
  tint?: Tint,
  /** How much of a gauge is on, from 0 to 1: from the front to both sides. Default: all of it. */
  full?: number,
) => void;

export interface BonkScene {
  /** Puts everything that moves where it is now. */
  fill(put: Put): void;
  /** How much every bulb under the name is on, from 0 to 1. */
  lamps: readonly number[];
  /** The picture shakes: so many centimetres aside, up and down. */
  shake: readonly [number, number];
}

export interface Drawer {
  resize(screen: Screen, dots: number): void;
  draw(scene: BonkScene): void;
  onScreen(point: Point): { x: number; y: number };
  dispose(): void;
}

const CLOTHS: Record<Cloth, number> = { plush: 0, rubber: 1, gold: 2, skin: 3, ink: 4, glow: 5 };
/** Numbers a point: place, normal, colour, cloth. And for each that is drawn: place and turn, turn, size, tint and how full. */
const POINT = [3, 3, 3, 1] as const;
const PLACE = [4, 3, 3, 4] as const;
const WIDTH = 14;

const VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColour;
layout(location=3) in float aCloth;
layout(location=4) in vec4 aPlace;
layout(location=5) in vec3 aTurn;
layout(location=6) in vec3 aSize;
layout(location=7) in vec4 aTint;
uniform mat4 uCamera;
out vec3 vAt, vNormal, vLocal;
flat out vec3 vColour;
flat out vec2 vCloth;
${TURN}
void main() {
  vec4 q = vec4(aTurn, aPlace.w);
  vLocal = aAt;
  vAt = aPlace.xyz + turned(q, aAt * aSize);
  vNormal = turned(q, aNormal / aSize);
  vCloth = vec2(aCloth, aTint.w);
  bool own = abs(aCloth - 3.0) < 0.5 || aCloth > 4.5;
  vColour = own ? aColour * aTint.rgb : aColour;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

const FRAGMENT = `${HEAD}
in vec3 vAt, vNormal, vLocal;
flat in vec3 vColour;
flat in vec2 vCloth;
out vec4 colour;
${LIGHT}
float dice(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float fluff(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dice(i), dice(i + vec3(1, 0, 0)), f.x), mix(dice(i + vec3(0, 1, 0)), dice(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(dice(i + vec3(0, 0, 1)), dice(i + vec3(1, 0, 1)), f.x), mix(dice(i + vec3(0, 1, 1)), dice(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  if (vCloth.y < 0.999 && abs(atan(vLocal.x, vLocal.z)) > vCloth.y * 3.14159) discard;
  vec3 n = normalize(vNormal);
  vec3 see = normalize(uEye - vAt);
  float edge = 1.0 - max(dot(n, see), 0.0);
  float rim = edge * edge * edge;
  vec3 c = vColour;
  if (vCloth.x > 4.5) {
    // It gives light, so the light of the room says nothing. A little darker at its sides, or it would be flat.
    c *= 1.05 - 0.4 * edge;
  } else if (vCloth.x > 3.5) {
    c = lit(c, vAt, n, 0.5);
  } else if (vCloth.x > 1.5 && vCloth.x < 2.5) {
    vec3 r = reflect(-see, n);
    float sky = smoothstep(-0.8, 0.9, r.y) * 0.75 + 0.4 * smoothstep(0.2, 0.9, r.z);
    c = lit(mix(c * 0.4, c * 1.25, clamp(sky, 0.0, 1.0)), vAt, n, 0.6);
  } else if (vCloth.x > 0.5 && vCloth.x < 1.5) {
    c = lit(c, vAt, n, 0.4) + uSky * rim * 0.12;
  } else {
    // Felt over foam: a little uneven, and hairs that catch the light at the edge.
    float g = fluff(vLocal * 4.0) * 0.6 + fluff(vLocal * 9.0) * 0.4;
    c *= 0.88 + 0.2 * g;
    c = lit(c, vAt, n, 0.0) + c * (uSky * 0.8 + uSun * 0.1) * rim;
  }
  colour = vec4(screen(c), 1.0);
}`;

function trianglesOf(pieces: readonly Piece[]): Triangles {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const { shape, colour, cloth = "plush" } of pieces) {
    const first = vertices.length / 10;
    const stuff = [...light(colour), CLOTHS[cloth]];
    for (let i = 0; i < shape.points.length; i += 6)
      vertices.push(...shape.points.slice(i, i + 6), ...stuff);
    for (const t of shape.triangles) indices.push(first + t);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

/**
 * Fails when there is no WebGL 2. Another machine, hammer or hat is another drawer on another canvas, unless you give them along
 * as something `extra`.
 */
export function createDrawer(
  canvas: HTMLCanvasElement,
  look: BonkLook,
  dress: Dress,
  extra: Readonly<Partial<Record<Extra, readonly Piece[]>>> = {},
): Drawer {
  const all = { ...toys(look.paint, dress), ...extra };
  const made = Object.entries(all) as [Name | Extra, Piece[]][];
  const shapes = new Map(made.map(([name, pieces]) => [name, trianglesOf(pieces)]));
  const stage = createStage<BonkScene & { camera: Camera }>(
    canvas,
    look,
    {
      parts: partsOf(look),
      forms: formsOf(look),
      signs: signsOf(look),
      show: look.show ?? showOf(look.top),
      reach: {
        from: [-34, -10, -DEEP * 1.5 - (look.top ? 14 : 10)],
        to: [34, STAIR * 2 + 42, DEEP * 1.5 + 12],
      },
    },
    (gl) => things(gl, shapes),
  );
  return {
    resize: stage.resize,
    draw: (scene) => {
      const [x, y] = scene.shake;
      const { camera } = stage;
      const moves = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1]);
      stage.draw({
        ...scene,
        camera: x === 0 && y === 0 ? camera : { ...camera, matrix: times(camera.matrix, moves) },
      });
    },
    onScreen: (point) => stage.camera.onScreen(point),
    dispose: stage.dispose,
  };
}

function things(gl: Gl, shapes: ReadonlyMap<Name | Extra, Triangles>): Things<BonkScene> {
  const own = program(gl, VERTEX, FRAGMENT);
  const shade = program(gl, VERTEX, SHADE_FRAGMENT);
  const all = new Map(
    [...shapes].map(([name, shape]) => [
      name,
      {
        many: many(gl, shape, { point: POINT, place: PLACE }),
        data: new Float32Array(WIDTH * 12),
        count: 0,
        // What gives light has no shadow.
        shades: name !== "gauge" && !/^n\d/.test(name),
      },
    ]),
  );
  const put: Put = (what, at, [w, x, y, z], size, tint, full = 1) => {
    const own = all.get(what);
    if (!own) return;
    if ((own.count + 1) * WIDTH > own.data.length) {
      const more = new Float32Array(own.data.length * 2);
      more.set(own.data);
      own.data = more;
    }
    const { data } = own;
    const i = own.count++ * WIDTH;
    data.set(at, i);
    data[i + 3] = w;
    data[i + 4] = x;
    data[i + 5] = y;
    data[i + 6] = z;
    data.set(size, i + 7);
    if (tint) data.set(tint, i + 10);
    else data.fill(1, i + 10, i + 13);
    data[i + 13] = full;
  };
  return {
    load(scene) {
      for (const one of all.values()) one.count = 0;
      scene.fill(put);
      for (const { many, data, count } of all.values()) many.set(data, count);
    },
    shade(lay) {
      lay(shade);
      for (const { many, shades } of all.values()) if (shades) many.draw();
    },
    draw(lay) {
      lay(own);
      for (const { many } of all.values()) many.draw();
    },
  };
}
