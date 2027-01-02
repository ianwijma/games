/** The program that draws the leaves of a forest, heap by heap: see `draw/leaves.ts`. And their shadows on the ground, with the same list. */

import { LEAF_COLUMNS, LEAF_ROWS } from "../leafsheet";
import { LEAF_STEPS } from "../leaves";
import { SKY } from "../skyshaders";
import { COMMON } from "./shared";

/** So many people on one screen have an opening in the leaves over them. */
export const MOST_OPEN = 8;
/** From so many metres above their feet leaves hang over somebody. What is lower is a bush, and from this high on it is in front of them. */
export const OVER = 2.6;
const LOW = 0.7;
/** Metres round whoever plays here that a bush is open, for their own eyes. */
const SELF = 1.3;

export const LEAF_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;  // -0.5 to 0.5
layout(location=1) in vec2 iAt;
layout(location=2) in vec4 iForm;    // size, height above the ground, how far it is turned, picture
layout(location=3) in vec4 iTint;    // colour, how much it moves in the wind
uniform float uTime;
out vec2 vUv;
flat out vec3 vTint;
flat out float vUp;                  // how high it hangs, seen from the ground in the middle of the screen
void main() {
  float a = iForm.z / 255.0 * 6.2831853;
  vec2 l = aCorner * iForm.x / ${LEAF_STEPS.toFixed(1)};
  vec2 p = iAt + vec2(l.x * cos(a) - l.y * sin(a), l.x * sin(a) + l.y * cos(a));
  p += vec2(sin(uTime * 1.1 + iAt.x * 0.21 + iAt.y * 0.13), cos(uTime * 0.9 + iAt.y * 0.19)) * iTint.a / 255.0 * 0.3;
  int cell = int(iForm.w + 0.5);
  vUv = (vec2(cell % ${LEAF_COLUMNS}, cell / ${LEAF_COLUMNS}) + aCorner * 0.996 + 0.5) / vec2(${LEAF_COLUMNS}.0, ${LEAF_ROWS}.0);
  vTint = iTint.rgb / 255.0;
  vUp = land(iAt).x - uGround + iForm.y / ${LEAF_STEPS.toFixed(1)};
  gl_Position = lift(p, vUp + 0.03);
}`;

export const LEAF_FRAGMENT = `${SKY}
uniform sampler2D uLeaves;
uniform vec3 uShadow;
uniform vec3 uTint;
uniform float uShades;   // 1: only the shadows of what is low
uniform int uOpens;
uniform vec4 uOpen[${MOST_OPEN}];  // somebody under the leaves: where, how high their head is, and how far it is open round them
in vec2 vUv;
flat in vec3 vTint;
flat in float vUp;
out vec4 colour;
// In which order the pixels of a small square go when something fades: see uThin in solid.ts.
float turnOf(ivec2 at) {
  int order = (((at.x ^ at.y) & 1) << 3) | ((at.y & 1) << 2) | ((((at.x ^ at.y) >> 1) & 1) << 1) | ((at.y >> 1) & 1);
  return (float(order) + 0.5) / 16.0;
}
void main() {
  vec4 t = texture(uLeaves, vUv);
  if (t.a < 0.5) discard;
  if (uShades > 0.5) { colour = vec4(uShadow, 1.0); return; }
  if (uOpens > 0) {
    // Where this pixel is on the ground below. What hangs high is drawn further out than it is, and the opening goes by what somebody sees.
    vec2 at = gl_FragCoord.xy / uScreen * 2.0 - 1.0;
    vec2 p = vec2(at.x, -at.y) / uZoom * uEye.z;
    for (int i = 0; i < ${MOST_OPEN}; i++) {
      if (i >= uOpens) break;
      vec4 o = uOpen[i];
      // The first one is whoever plays here. They see themselves in a bush too, and for all others that bush still hides them.
      float wide = vUp >= o.z ? o.w : i == 0 && vUp > o.z - ${(OVER - LOW).toFixed(1)} ? ${SELF.toFixed(1)} : 0.0;
      float d = length(p - (o.xy - uEye.xy) * uEye.z / (uEye.z - o.z));
      if (wide == 0.0 || d > wide + 1.0) continue;
      // Its edge goes along the leaves and is not a circle.
      float rim = d + (drift((p + uEye.xy) / 1.1, 81) - 0.5) * 0.2 * min(wide, 9.0);
      if (smoothstep(wide * 0.8, wide, rim) < turnOf(ivec2(gl_FragCoord.xy) & 3) + 0.001) discard;
    }
  }
  colour = vec4(finish(t.rgb * vTint * uTint * 1.3), 1.0);
}`;
