/** Draws dice in the light of `@games/stage`: a cube with spots, of bone or of the red glass of a casino. */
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
import type { Lies } from "./show";

export interface DiceLook {
  colour: Colour;
  spots: Colour;
  /** How much light comes through, from 0 to 1: bone lets nothing through, and casino dice are like glass. */
  clear?: number;
  /** How round the edges look, in centimetres. Dice of a casino are nearly sharp. */
  round?: number;
  /** How much of the lamp you see in them. Right below it that makes them pale. Default 0.4. */
  shine?: number;
}

const VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aPlace;   // x y z, and how much it glows
layout(location=3) in vec4 aTurn;
uniform mat4 uCamera;
uniform float uHalf;
out vec3 vAt, vLocal, vNormal;
flat out float vGlow;
${TURN}
void main() {
  vLocal = aAt / uHalf;
  vAt = aPlace.xyz + turned(aTurn, aAt);
  vNormal = turned(aTurn, aNormal);
  vGlow = aPlace.w;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;
const FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal;
flat in float vGlow;
uniform vec3 uBody, uSpots;
uniform float uClear, uShine;
out vec4 colour;
${LIGHT}
float soft;
float spot(vec2 p, vec2 at) { return 1.0 - smoothstep(0.185 - soft, 0.185 + soft, length(p - at)); }
void main() {
  vec3 a = abs(vLocal);
  // How fine a pixel is comes from the whole die: a side ends at an edge, and there it would jump.
  soft = length(fwidth(vLocal)) * 0.6 + 0.01;
  // The same sides as EYES in die.ts: +x 1, +y 2, +z 3, and what is across makes seven.
  int side = a.x > a.y && a.x > a.z ? (vLocal.x > 0.0 ? 1 : 6)
    : a.y > a.z ? (vLocal.y > 0.0 ? 2 : 5) : (vLocal.z > 0.0 ? 3 : 4);
  vec2 p = side == 1 || side == 6 ? vLocal.yz : side == 2 || side == 5 ? vLocal.zx : vLocal.xy;
  float o = 0.5, eye = 0.0;
  if ((side & 1) == 1) eye = max(eye, spot(p, vec2(0.0)));
  if (side >= 2) eye = max(eye, max(spot(p, vec2(o)), spot(p, vec2(-o))));
  if (side >= 4) eye = max(eye, max(spot(p, vec2(o, -o)), spot(p, vec2(-o, o))));
  if (side == 6) eye = max(eye, max(spot(p, vec2(o, 0.0)), spot(p, vec2(-o, 0.0))));
  vec3 n = normalize(vNormal), see = normalize(uEye - vAt);
  vec3 c = lit(mix(uBody, uSpots, eye), vAt, n, mix(uShine, 0.08, eye));
  // Glass: light that went in on the other side comes out near the edges.
  float edge = max(a.x * a.y, max(a.y * a.z, a.x * a.z));
  float through = 0.22 + 0.9 * edge * edge + 0.5 * pow(1.0 - max(dot(n, see), 0.0), 2.0);
  c += uBody * (uClear * through + vGlow * 0.5) * (1.0 - eye);
  colour = vec4(screen(c), 1.0);
}`;

/** The most that one drawer has. */
const MOST = 8;

/**
 * Dice for in the `things` of a stage: `set` them in `load`, and call the other two in `shade` and `draw`. Make it again
 * when a phone took the graphics card away, as everything that lives there.
 */
export function createDice(gl: Gl, size: number, look: DiceLook) {
  const own = program(gl, VERTEX, FRAGMENT);
  const shade = program(gl, VERTEX, SHADE_FRAGMENT);
  const half = size / 2;
  const vertices: number[] = [];
  const triangles = boxShape(
    [-half, -half, -half],
    [half, half, half],
    look.round ?? 0.1,
    0,
    (at, normal) => vertices.push(...at, ...normal),
  );
  const all = many(
    gl,
    { vertices: new Float32Array(vertices), indices: new Uint16Array(triangles) },
    { point: [3, 3], place: [4, 4] },
  );
  const data = new Float32Array(MOST * 8);
  const [body, spots] = [light(look.colour), light(look.spots)];
  const lays = (lay: (p: Program) => void, p: Program) => {
    lay(p);
    gl.uniform1f(p.at("uHalf"), half);
  };
  return {
    /** `glow`: how much they light up, from 0 to 1. */
    set(dice: readonly Lies[], glow = 0) {
      const shown = dice.slice(0, MOST);
      for (const [k, { at, turn }] of shown.entries()) data.set([...at, glow, ...turn], k * 8);
      all.set(data, shown.length);
    },
    shade(lay: (p: Program) => void) {
      lays(lay, shade);
      all.draw();
    },
    draw(lay: (p: Program) => void) {
      lays(lay, own);
      gl.uniform3fv(own.at("uBody"), body);
      gl.uniform3fv(own.at("uSpots"), spots);
      gl.uniform1f(own.at("uClear"), look.clear ?? 0);
      gl.uniform1f(own.at("uShine"), look.shine ?? 0.4);
      all.draw();
    },
  };
}
