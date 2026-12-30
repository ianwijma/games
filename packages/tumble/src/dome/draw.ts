/** Draws a dish with its dome, of dull glass or of metal, and dice that may have no eyes yet, in the light of `@games/stage`. */
import {
  boxShape,
  type Colour,
  type Gl,
  HEAD,
  LIGHT,
  light,
  many,
  type Program,
  program,
  SHADE_FRAGMENT,
  TURN,
} from "@games/stage";
import { createRound, createShape, roundPrograms, type Skin } from "@games/wheels";
import { DIE } from "../dice/die";
import { RIM } from "./reveal";
import type { DomeDie, DomeShow } from "./show";
import type { Dome } from "./sound";

/** What everything is made of. */
export interface DomeLook {
  /** The cloth in the dish, and its edge. */
  floor: Colour;
  dish: Skin;
  /** The metal of the lid, on the outside and on the inside. The glass has a foot and a knob of the first one. */
  metal: Skin;
  under: Skin;
  glass: Colour;
  /** What glass makes of a die behind it. */
  mist: Colour;
  dice: Colour;
  spots: Colour;
}

const DICE_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace;   // x y z, and how much it glows
layout(location=3) in vec4 aTurn;
layout(location=4) in vec2 aInfo;    // does it have eyes, and how much mist is before it
uniform mat4 uCamera;
uniform float uHalf;
out vec3 vAt, vLocal, vNormal;
flat out vec3 vInfo;
${TURN}
void main() {
  vLocal = aAt / uHalf;
  vAt = aPlace.xyz + turned(aTurn, aAt);
  vNormal = turned(aTurn, aNormal);
  vInfo = vec3(aPlace.w, aInfo);
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;
const DICE_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal;
flat in vec3 vInfo;
uniform vec3 uBody, uSpots, uMist;
out vec4 colour;
${LIGHT}
float soft;
float spot(vec2 p, vec2 at) { return 1.0 - smoothstep(0.185 - soft, 0.185 + soft, length(p - at)); }
void main() {
  vec3 a = abs(vLocal);
  soft = length(fwidth(vLocal)) * 0.6 + 0.01;
  // The same sides as EYES in dice/die.ts.
  int side = a.x > a.y && a.x > a.z ? (vLocal.x > 0.0 ? 1 : 6)
    : a.y > a.z ? (vLocal.y > 0.0 ? 2 : 5) : (vLocal.z > 0.0 ? 3 : 4);
  vec2 p = side == 1 || side == 6 ? vLocal.yz : side == 2 || side == 5 ? vLocal.zx : vLocal.xy;
  float o = 0.5, eye = 0.0;
  if ((side & 1) == 1) eye = max(eye, spot(p, vec2(0.0)));
  if (side >= 2) eye = max(eye, max(spot(p, vec2(o)), spot(p, vec2(-o))));
  if (side >= 4) eye = max(eye, max(spot(p, vec2(o, -o)), spot(p, vec2(-o, o))));
  if (side == 6) eye = max(eye, max(spot(p, vec2(o, 0.0)), spot(p, vec2(-o, 0.0))));
  eye *= vInfo.y;
  // What nobody knows yet is only a dark shape. It gets its colour with its eyes, when the light falls in.
  vec3 body = mix(uBody * vec3(0.13, 0.15, 0.18), uBody, vInfo.y);
  float shine = mix(0.35, 0.05, eye) * (1.0 - vInfo.z) * vInfo.y;
  vec3 c = lit(mix(body, uSpots, eye), vAt, normalize(vNormal), shine);
  c += uBody * vInfo.x * (1.0 - eye) * 0.3;
  colour = vec4(screen(mix(c, uMist, vInfo.z)), 1.0);
}`;

const GLASS_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aStuff;
layout(location=3) in vec3 aColour;
layout(location=4) in vec3 aDark;
layout(location=5) in vec4 aPlace;
layout(location=6) in vec4 aTurn;
uniform mat4 uCamera;
out vec3 vAt, vNormal;
flat out vec3 vColour;
${TURN}
void main() {
  vAt = aPlace.xyz + turned(aTurn, aAt);
  vNormal = turned(aTurn, aNormal);
  vColour = aColour;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;
/** Glass that is blown dull: you see that something moves in it, and nothing of what it is. */
const GLASS_FRAGMENT = `${HEAD}
in vec3 vAt, vNormal;
flat in vec3 vColour;
out vec4 colour;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal), see = normalize(uEye - vAt);
  float edge = 1.0 - abs(dot(n, see));
  float much = mix(0.44, 0.95, edge * edge);
  colour = vec4(screen(lit(vColour, vAt, n, 0.9)) * much, much);
}`;

type Line = readonly (readonly [number, number])[];
const ROUND = { parts: 72 } as const;
/** From the top to the foot. `within`: so much closer to the middle, for the inside. */
function profile(within: number): Line {
  const [wide, high, bend] = [5.72 - within, 7.55 - within, 3.5];
  const bow = Array.from({ length: 13 }, (_, k) => {
    const a = (k / 12) * (Math.PI / 2);
    return [Math.max(0.001, Math.sin(a) * wide), bend + Math.cos(a) * (high - bend)] as const;
  });
  return [...bow, [wide, 0.5], [wide, 0]];
}
type Shape = ReturnType<typeof createShape>;
/** The edge at the bottom, and the knob. */
const foot = (shape: Shape, skin: Skin): Shape =>
  shape
    .ring(
      [
        [5.7, 0.62],
        [RIM, 0.55],
        [RIM, 0.02],
      ],
      skin,
      ROUND,
    )
    .ring(
      [
        [RIM, 0.02],
        [5.5, 0.02],
      ],
      skin,
      ROUND,
    )
    .ring(
      [
        [5.5, 0.02],
        [5.5, 0.6],
      ],
      skin,
      ROUND,
    )
    .ball([0, 8.05, 0], 0.62, skin, 14);
const dishShape = ({ floor, dish, metal }: DomeLook) =>
  createShape()
    .ring(
      [
        [0.001, 0],
        [5.66, 0],
      ],
      { kind: "plain", colour: floor },
      { parts: 48 },
    )
    .ring(
      [
        [5.66, 0],
        [5.7, 0.12],
        [6.3, 0.12],
        [6.95, -0.2],
        [7.05, -0.7],
        [6.6, -1.2],
      ],
      dish,
      ROUND,
    )
    // A pin of brass, so you see that the dish turns.
    .ball([0, 0.1, 6.6], 0.22, metal, 8)
    .done();
const lidShape = ({ metal, under }: DomeLook) =>
  foot(
    createShape()
      .ring(profile(0), metal, { ...ROUND, smooth: true })
      .ring([...profile(0.2)].reverse(), under, { ...ROUND, smooth: true }),
    metal,
  ).done();
const bellShape = ({ glass }: DomeLook) =>
  createShape()
    .ring(profile(0), { kind: "plain", colour: glass }, { ...ROUND, smooth: true })
    .done();

export interface DomeScene {
  dice: readonly DomeDie[];
  dish: DomeShow["dish"];
  dome: DomeShow["dome"];
  kind: Dome;
  /** How much the dice light up, from 0 to 1. */
  glow?: number;
}
/**
 * A dome for in the `things` of a stage: `set` it in `load`, and call the other two in `shade` and `draw`. Make it again
 * when a phone took the graphics card away, as everything that lives there.
 */
export function createDome(gl: Gl, look: DomeLook) {
  const [own, shade] = [
    program(gl, DICE_VERTEX, DICE_FRAGMENT),
    program(gl, DICE_VERTEX, SHADE_FRAGMENT),
  ];
  const vertices: number[] = [];
  const half = DIE.size / 2;
  const triangles = boxShape([-half, -half, -half], [half, half, half], 0.17, 0, (at, normal) =>
    vertices.push(...at, ...normal),
  );
  const dice = many(
    gl,
    { vertices: new Float32Array(vertices), indices: new Uint16Array(triangles) },
    { point: [3, 3], place: [4, 4, 2] },
  );
  const programs = roundPrograms(gl);
  const [dish, lid, edge] = [
    createRound(gl, programs, dishShape(look)),
    createRound(gl, programs, lidShape(look)),
    createRound(gl, programs, foot(createShape(), look.metal).done()),
  ];
  const mist = program(gl, GLASS_VERTEX, GLASS_FRAGMENT);
  const bell = many(gl, bellShape(look), { point: [3, 3, 3, 3, 3], place: [4, 4] });
  const [body, spots, fog] = [light(look.dice), light(look.spots), light(look.mist)];
  let glass = true;
  return {
    set({ dice: all, dish: place, dome, kind, glow = 0 }: DomeScene) {
      glass = kind === "glass";
      const data = new Float32Array(all.length * 10);
      for (const [k, { at, turn, known, mist: m }] of all.entries()) {
        data.set([...at, known > 0.99 ? glow : 0, ...turn, known, glass ? m : 0], k * 10);
      }
      dice.set(data, all.length);
      dish.set([{ at: place.at, angle: -place.turn }]);
      const stand = { at: dome.at, lean: dome.lean, leans: (-dome.side * Math.PI) / 2 };
      lid.set(glass ? [] : [stand]);
      edge.set(glass ? [stand] : []);
      const s = Math.sin(dome.lean / 2) * -dome.side;
      bell.set(new Float32Array([...dome.at, 1, s, 0, 0, Math.cos(dome.lean / 2)]), glass ? 1 : 0);
    },
    shade(lay: (p: Program) => void) {
      dish.shade(lay);
      lid.shade(lay);
      edge.shade(lay);
      lay(shade);
      gl.uniform1f(shade.at("uHalf"), half);
      dice.draw();
    },
    draw(lay: (p: Program) => void) {
      dish.draw(lay);
      lid.draw(lay);
      edge.draw(lay);
      lay(own);
      gl.uniform1f(own.at("uHalf"), half);
      gl.uniform3fv(own.at("uBody"), body);
      gl.uniform3fv(own.at("uSpots"), spots);
      gl.uniform3fv(own.at("uMist"), fog);
      dice.draw();
      if (!glass) return;
      lay(mist);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      bell.draw();
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
