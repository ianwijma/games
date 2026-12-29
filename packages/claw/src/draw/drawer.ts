import {
  aside,
  createStage,
  type Gl,
  HEAD,
  LIGHT,
  light,
  type Moment,
  many,
  type Point,
  program,
  type Screen,
  SHADE_FRAGMENT,
  type Things,
  type Triangles,
  TURN,
} from "@games/stage";
import type { Facts } from "../engine";
import { PLACE, type Places } from "../motion";
import { type Cloth, type Look, MOVERS, type Piece, type ToyLook } from "./look";
import { flowing, rod, slab } from "./surface";

/** Everything that is different in every picture. `Motion.between` gives the places. */
export interface Scene extends Places {
  /** How much every lamp is on, from 0 to 1. The place in the list is its number. */
  lamps?: readonly number[];
  /** How far you look from the side, in radians. More than 0 is from the right. */
  lean?: number;
}

export interface Drawer {
  /** The canvas has another size. `dots`: device pixels per CSS pixel to draw with. */
  resize(screen: Screen, dots: number): void;
  draw(scene: Scene): void;
  /** Paints a sign again, because what it says has changed. */
  repaint(sign: string): void;
  /** Where a point of the machine is on the canvas, in CSS pixels, seen straight from the front. */
  onScreen(point: Point): { x: number; y: number };
  dispose(): void;
}

const CLOTHS: Record<Cloth, number> = { plush: 0, rubber: 1, gold: 2, matt: 3 };
/** Numbers a point: place, normal, colour, the colour of the panels, cloth and how many panels. */
const POINT = [3, 3, 3, 3, 2] as const;
const EACH = 14;
/** Numbers for each that is drawn: `PLACE`, and how much it is stretched. */
const WHERE = [4, 3, 3] as const;

const VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColour;
layout(location=3) in vec3 aPanel;
layout(location=4) in vec2 aCloth;
layout(location=5) in vec4 aPlace;   // x y z, and the turn from here
layout(location=6) in vec3 aTurn;
layout(location=7) in vec3 aSize;
uniform mat4 uCamera;
out vec3 vAt, vNormal, vLocal;
flat out vec3 vColour, vPanel;
flat out vec2 vCloth;
${TURN}
void main() {
  vec4 q = vec4(aPlace.w, aTurn);
  vLocal = aAt;
  vAt = aPlace.xyz + turned(q, aAt * aSize);
  vNormal = turned(q, aNormal / aSize);
  vColour = aColour;
  vPanel = aPanel;
  vCloth = aCloth;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

const FRAGMENT = `${HEAD}
in vec3 vAt, vNormal, vLocal;
flat in vec3 vColour, vPanel;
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
  vec3 n = normalize(vNormal);
  vec3 see = normalize(uEye - vAt);
  vec3 base = vColour;
  if (vCloth.y > 0.5) {
    float turn = atan(vLocal.z, vLocal.x) / 6.2831853 * vCloth.y;
    // As sharp as a pixel is wide, not sharper.
    // Where the turn starts again it jumps: there the other half of it says how wide.
    float wide = max(min(fwidth(turn), fwidth(fract(turn + 0.5))), 0.001);
    float far = abs(fract(turn) - 0.5) - 0.25;
    base = mix(vColour, vPanel, smoothstep(-wide, wide, far));
  }
  float edge = 1.0 - max(dot(n, see), 0.0);
  if (vCloth.x < 0.5) {
    // Plush: a little uneven, a seam over the middle, and hairs that catch the light at the edge.
    float g = fluff(vLocal * 5.0) * 0.6 + fluff(vLocal * 11.0) * 0.4;
    base *= 0.86 + 0.24 * g;
    float seam = smoothstep(0.12, 0.05, abs(vLocal.x));
    base *= 1.0 - 0.28 * seam;
    vec3 c = lit(base, vAt, n, 0.0);
    float hair = edge * edge * edge;
    colour = vec4(screen(c + base * (uSky * 0.9 + uSun * 0.12) * hair), 1.0);
  } else if (vCloth.x < 1.5) {
    colour = vec4(screen(lit(base, vAt, n, 0.45) + uSky * edge * edge * edge * 0.12), 1.0);
  } else if (vCloth.x > 2.5) {
    // Paper or card: a bit uneven, and it does not shine.
    base *= 0.93 + 0.12 * fluff(vLocal * 1.7);
    colour = vec4(screen(lit(base, vAt, n, 0.02)), 1.0);
  } else {
    // Metal: what it mirrors is brighter above than below.
    vec3 r = reflect(-see, n);
    float sky = smoothstep(-0.8, 0.9, r.y) * 0.75 + 0.4 * smoothstep(0.2, 0.9, r.z);
    base = mix(base * 0.34, base * 1.25, clamp(sky, 0.0, 1.0));
    colour = vec4(screen(lit(base, vAt, n, 0.6)), 1.0);
  }
}`;

/** All pieces of a toy as triangles. */
export function toyShape(pieces: readonly Piece[]): Triangles {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const { limbs = [], blocks = [], colour, cloth = "plush", panels } of pieces) {
    const stuff = [
      ...light(colour),
      ...light(panels?.colour ?? colour),
      CLOTHS[cloth],
      panels?.count ?? 0,
    ];
    for (const { points, triangles } of [
      ...(limbs.length > 0 ? [flowing(limbs)] : []),
      ...blocks.map(slab),
    ]) {
      const first = vertices.length / EACH;
      for (let i = 0; i < points.length; i += 6) vertices.push(...points.slice(i, i + 6), ...stuff);
      for (const i of triangles) indices.push(first + i);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

/** Draws a claw machine, in the look of a game. It fails when there is no WebGL 2. */
export function createDrawer(canvas: HTMLCanvasElement, look: Look, facts: Facts): Drawer {
  const { halfWidth, halfDepth, rail, hole } = facts;
  // Worked out once: a phone that takes the graphics card away gets them again.
  const shapes = look.toys.map(({ pieces }) => toyShape(pieces));
  const stage = createStage<Scene & { moves: Point[] }, (typeof MOVERS)[number]>(
    canvas,
    look,
    {
      parts: look.parts(facts),
      signs: look.signs?.(facts),
      movers: MOVERS,
      show: look.view.show(facts),
      reach: {
        from: [-halfWidth - 8, hole.bottom, -halfDepth - 6],
        to: [halfWidth + 8, rail + 22, halfDepth + 8],
      },
    },
    (gl) => createThings(gl, look, facts, shapes),
  );
  return {
    resize: stage.resize,
    draw: ({ lean = 0, ...scene }) =>
      stage.draw({
        ...scene,
        moves: [
          [0, 0, scene.rail[2]],
          [scene.rail[0], 0, scene.rail[2]],
        ],
        ...(lean !== 0 && { camera: aside(stage.camera, lean, [0, 0, 0]) }),
      }),
    repaint: stage.repaint,
    onScreen: (point) => stage.camera.onScreen(point),
    dispose: stage.dispose,
  };
}

/** How many tubes slide out of each other. */
const TUBES = 3;

function createThings(
  gl: Gl,
  look: Look,
  facts: Facts,
  shapes: readonly Triangles[],
): Things<Scene> {
  const own = program(gl, VERTEX, FRAGMENT);
  const shade = program(gl, VERTEX, SHADE_FRAGMENT);
  const layout = { point: POINT, place: WHERE };
  const width = PLACE + 3;
  const toys = shapes.map((shape) => many(gl, shape, layout));
  let data = new Float32Array(16 * width);
  /** Puts them where they are, in their own size. */
  const set = (what: ReturnType<typeof many>, from: Float32Array, count: number) => {
    if (data.length < count * width) data = new Float32Array(count * width * 2);
    for (let i = 0; i < count; i++) {
      data.set(from.subarray(i * PLACE, (i + 1) * PLACE), i * width);
      data.set([1, 1, 1], i * width + PLACE);
    }
    what.set(data, count);
  };

  // ---- the claw: exactly what the physics have, with a few round things on it that are only drawn
  const { hub, fingers, tube } = look.claw;
  const hand = facts.claw.map((limbs, k) => {
    const pieces: Piece[] =
      k === 0
        ? [
            { limbs: limbs.slice(0, 1), colour: hub, cloth: "gold" },
            { limbs: limbs.slice(1), colour: hub, cloth: "gold" },
            // A collar, and the ears that the fingers hang in.
            { limbs: [{ a: [0, 2.6, 0], b: [0, 3.1, 0], r: 1.7 }], colour: fingers, cloth: "gold" },
            ...facts.claw.slice(1).map((_, i): Piece => {
              const a = (Math.PI * 2 * i) / (facts.claw.length - 1) - Math.PI / 2;
              const at = (r: number): Point => [Math.cos(a) * r, 0, Math.sin(a) * r];
              return { limbs: [{ a: at(1.4), b: at(2.8), r: 0.62 }], colour: hub, cloth: "gold" };
            }),
          ]
        : [
            ...limbs.map((limb): Piece => ({ limbs: [limb], colour: fingers, cloth: "gold" })),
            { limbs: [{ a: [0, 0, 0], r: 0.72 }], colour: fingers, cloth: "gold" },
          ];
    return many(gl, toyShape(pieces), layout);
  });

  // ---- the tubes above it, one in the other
  const bar = rod({ a: [0, 0, 0], b: [0, 1, 0], r: 1 });
  const vertices: number[] = [];
  const stuff = [...light(tube), ...light(tube), CLOTHS.gold, 0];
  // Straight ends: a round one would be stretched.
  for (let i = 0; i < bar.points.length; i += 6) {
    const [x, y, z, ...n] = bar.points.slice(i, i + 6) as [number, number, number, number];
    vertices.push(x, Math.max(0, Math.min(1, y)), z, ...n, ...stuff);
  }
  const pipe = many(
    gl,
    { vertices: new Float32Array(vertices), indices: new Uint16Array(bar.triangles) },
    layout,
  );
  const pipes = new Float32Array(TUBES * width);

  return {
    load({ toys: some, claw, rail, tied }) {
      for (const [k, toy] of toys.entries()) set(toy, some[k]?.data ?? data, some[k]?.count ?? 0);
      for (const [k, part] of hand.entries()) set(part, claw.subarray(k * PLACE), 1);
      const way = [rail[0] - tied[0], rail[1] - tied[1], rail[2] - tied[2]] as const;
      const long = Math.hypot(...way) || 1;
      const [x, y, z] = [way[0] / long, way[1] / long, way[2] / long];
      // The turn from straight up to there.
      const w = Math.sqrt((1 + y) / 2);
      for (let k = 0; k < TUBES; k++) {
        const from = (long * k) / TUBES;
        const thick = 0.42 + k * 0.2;
        pipes.set([tied[0] + x * from, tied[1] + y * from, tied[2] + z * from], k * width);
        pipes.set([z / (2 * w), 0, -x / (2 * w), w], k * width + 3);
        pipes.set([thick, long / TUBES + 0.3, thick], k * width + PLACE);
      }
      pipe.set(pipes, TUBES);
    },
    shade(lay) {
      lay(shade);
      for (const what of [...toys, ...hand, pipe]) what.draw();
    },
    draw(lay) {
      lay(own);
      for (const what of [...toys, ...hand, pipe]) what.draw();
    },
  };
}

/**
 * A picture of every toy, for a shelf: each stands on a floor in front of a wall of that colour, in its own
 * light. As the text for `src` of an image. `size`: how many pixels wide and high.
 */
export function portraits(
  looks: readonly ToyLook[],
  { size, ground, light: lamp }: { size: number; ground: `#${string}`; light: Look["light"] },
): string[] {
  const canvas = document.createElement("canvas");
  const none = { data: new Float32Array(0), count: 0 };
  const shapes = looks.map(({ pieces }) => toyShape(pieces));
  /** The lowest point of a toy: there it stands on the floor. */
  const feet = shapes.map(({ vertices }) => {
    let low = 0;
    for (let i = 1; i < vertices.length; i += EACH) low = Math.min(low, vertices[i] as number);
    return low;
  });
  const material = { kind: "felt", colour: ground } as const;
  const stage = createStage<Moment & Pick<Scene, "toys">>(
    canvas,
    { room: ground, light: lamp, view: { tilt: 12, wide: 0.2 } },
    {
      parts: [
        { from: [-40, -2, -30], to: [40, 0, 30], round: 0, material },
        { from: [-40, -2, -12], to: [40, 60, -9], round: 0, material },
      ],
      show: [
        [-9.4, 0, 0],
        [9.4, 0, 0],
        [0, 21, 0],
        [0, -1, 6],
      ],
      reach: { from: [-20, -1, -12], to: [20, 24, 16] },
    },
    (gl) => {
      const own = program(gl, VERTEX, FRAGMENT);
      const shade = program(gl, VERTEX, SHADE_FRAGMENT);
      const toys = shapes.map((shape) => many(gl, shape, { point: POINT, place: WHERE }));
      return {
        load({ toys: some }) {
          for (const [k, toy] of toys.entries()) {
            const { data, count } = some[k] ?? none;
            toy.set(data, count);
          }
        },
        shade(lay) {
          lay(shade);
          for (const toy of toys) toy.draw();
        },
        draw(lay) {
          lay(own);
          for (const toy of toys) toy.draw();
        },
      };
    },
  );
  stage.resize({ width: size, height: size }, 1);
  const out = looks.map((_, k) => {
    const half = 0.14;
    const place = [0, -(feet[k] as number), 0, 0, Math.sin(half), 0, Math.cos(half), 1, 1, 1];
    const data = new Float32Array(place);
    stage.draw({ toys: looks.map((_, i) => (i === k ? { data, count: 1 } : none)) });
    return canvas.toDataURL("image/webp", 0.9);
  });
  stage.dispose();
  return out;
}
