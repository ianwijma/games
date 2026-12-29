/** The shaders of cards and chips. They do with every point what `onCard` and `onChip` do with one. */
import { HEAD, LIGHT } from "@games/stage";
import { CARD } from "../motion/card";
import { CHIP } from "../motion/chip";
import { ROLL } from "../motion/shape";

/** A number that a shader takes for one with a point in it. */
const f = (v: number) => v.toFixed(5);

/** Where something is: x y z and its size, then its turns, and which picture it has. */
export const CARD_PLACE = [4, 4, 1] as const;
export const CHIP_PLACE = [4, 3, 1] as const;

export const CARD_VERTEX = `${HEAD}
layout(location=0) in vec3 aCard;    // over its width, over its length, and which side
layout(location=1) in vec2 aOut;     // on its edge: which way is out
layout(location=2) in vec4 aPlace;   // x y z, and its size
layout(location=3) in vec4 aTurns;   // turn, roll, bend, peel
layout(location=4) in float aFace;
uniform mat4 uCamera;
out vec3 vAt, vNormal;
out vec2 vUv;
flat out float vLayer;
out float vEdge;
const float PI = 3.14159265;
const float WIDTH = ${f(CARD.width)}, LONG = ${f(CARD.long)}, THICK = ${f(CARD.thick)};

vec3 peeled(float part, vec3 p) {
  float r = ${f(ROLL)} * (1.0 - pow(part, 6.0));
  float whole = LONG + PI * r;
  float fold = part * whole, own = LONG / 2.0 - p.z, nearest = LONG / 2.0 + part * whole;
  float outside = -p.y;
  if (own >= fold) return vec3(-p.x, outside, nearest - own);
  float rolled = fold - own, wide = r - outside, a = rolled / max(r, 1e-5);
  if (a < PI) return vec3(-p.x, r - wide * cos(a), nearest - fold + wide * sin(a));
  return vec3(-p.x, 2.0 * r - outside, nearest - fold - (rolled - PI * r));
}
vec3 onCard(vec2 uv, float up) {
  vec3 p = vec3(uv.x * WIDTH, THICK * 0.5 * up, uv.y * LONG);
  if (aTurns.w > 0.0) {
    p = peeled(aTurns.w, vec3(p.x, p.y, -p.z));
    p.z = -p.z;
  } else {
    if (abs(aTurns.z) > 1e-4) {
      float r = WIDTH / aTurns.z, a = p.x / r;
      p.xy = vec2((r - p.y) * sin(a), r - (r - p.y) * cos(a));
    }
    float s = sin(aTurns.y), c = cos(aTurns.y);
    p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  }
  float s = sin(aTurns.x), c = cos(aTurns.x);
  return aPlace.xyz + vec3(p.x * c + p.z * s, p.y + THICK * 0.5, p.z * c - p.x * s) * aPlace.w;
}
void main() {
  float up = aCard.z;
  vAt = onCard(aCard.xy, up);
  // Which way the paper goes here, over its width and over its length.
  vec3 across = normalize(onCard(aCard.xy + vec2(0.01, 0.0), up) - onCard(aCard.xy - vec2(0.01, 0.0), up));
  vec3 along = normalize(onCard(aCard.xy + vec2(0.0, 0.01), up) - onCard(aCard.xy - vec2(0.0, 0.01), up));
  bool edge = abs(up) < 0.9995;
  vNormal = edge ? normalize(across * aOut.x + along * aOut.y) : cross(along, across) * sign(up);
  vEdge = edge ? 1.0 : 0.0;
  vUv = vec2(0.5 + aCard.x * (up > 0.0 ? 1.0 : -1.0), 0.5 + aCard.y);
  // Picture 0 is the back.
  vLayer = up > 0.0 ? aFace : 0.0;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const CHIP_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aPicture;
layout(location=3) in vec4 aPlace;   // x y z, and its size
layout(location=4) in vec3 aTurns;   // turn, how far it leans, and to which side
layout(location=5) in float aFace;
uniform mat4 uCamera;
out vec3 vAt, vNormal;
out vec2 vUv;
flat out float vLayer;
out float vEdge;
vec3 leaned(vec3 p) {
  float s = sin(aTurns.x), c = cos(aTurns.x);
  p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
  vec2 way = vec2(cos(aTurns.z), sin(aTurns.z));
  float along = dot(p.xz, way), ts = sin(aTurns.y), tc = cos(aTurns.y);
  return vec3(p.xz + way * (along * tc + p.y * ts - along), p.y * tc - along * ts).xzy;
}
void main() {
  vAt = aPlace.xyz + (leaned(aAt) + vec3(0.0, ${f(CHIP.thick / 2)}, 0.0)) * aPlace.w;
  vNormal = leaned(aNormal);
  vUv = aPicture.xy;
  vEdge = 0.0;
  vLayer = aFace;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const PIECE_FRAGMENT = `${HEAD}
precision highp sampler2DArray;
in vec3 vAt, vNormal;
in vec2 vUv;
flat in float vLayer;
in float vEdge;
uniform sampler2DArray uPictures;
uniform vec3 uPaper;
uniform float uShine;
out vec4 colour;
${LIGHT}
void main() {
  vec3 base = texture(uPictures, vec3(vUv, vLayer)).rgb;
  if (vEdge > 0.5) base = uPaper * 0.86;
  colour = vec4(screen(lit(base, vAt, normalize(vNormal), uShine)), 1.0);
}`;
