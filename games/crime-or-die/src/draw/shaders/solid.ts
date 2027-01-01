/** The programs that draw boxes and beams, and their shadows: see `solids.ts`. */
import { DROWNS, PATTERN, PUFF_ROOM } from "../solids";
import { SURFACE, SURFACE_COLOURS } from "../surfaces";
import { BOX_INPUT, COMMON, LIGHT, SHEER } from "./shared";

/** Metres below the water at which you see nothing any more of what goes down. */
const DEEP = 2.6;

const SOLID_INPUT = `${BOX_INPUT}
layout(location=2) in vec4 iEnds;    // x, y of one end and of the other
layout(location=3) in vec4 iHigh;    // bottom and top at the first end, and at the other
layout(location=4) in float iWidth;
layout(location=5) in vec4 iLook;    // colour, pattern
layout(location=6) in float iBase;   // how high the ground is under the whole thing
// Only for what is turned in space, such as a car on its roof. For all others these are zero.
layout(location=7) in vec3 iSide;    // from one side to the other
layout(location=8) in vec3 iTop;     // from bottom to top
bool tilted() { return dot(iTop, iTop) > 0.0; }
// It goes down in the sea, so it can be below zero: see DROWNS in solids.ts.
bool drowns() { return iLook.a > ${(DROWNS - 0.5).toFixed(1)}; }
vec2 way() {
  vec2 d = iEnds.zw - iEnds.xy;
  float l = length(d);
  return l > 0.001 ? d / l : vec2(1.0, 0.0);
}
vec3 solid() {
  vec2 d = way();
  float t = aCorner.x + 0.5;
  if (tilted()) {
    vec3 q = vec3(mix(iEnds.xy, iEnds.zw, t), mix(iHigh.x, iHigh.z, t));
    q += iSide * aCorner.y + iTop * (min(aCorner.z, 1.0) - 0.5);
    return vec3(q.xy, (drowns() ? q.z : max(q.z, 0.01)) * uTall);
  }
  vec2 p = mix(iEnds.xy, iEnds.zw, t) + vec2(-d.y, d.x) * aCorner.y * iWidth;
  return vec3(p, (aCorner.z < 0.5 ? mix(iHigh.x, iHigh.z, t) : mix(iHigh.y, iHigh.w, t)) * uTall);
}
`;

/** Boxes and beams: see solids.ts. */
export const SOLID_VERTEX = `${COMMON}${SOLID_INPUT}
out vec3 vAt;         // metres along this side, metres up (or across a roof), and how high it is
flat out vec4 vLook;
flat out vec2 vLight; // how much light this side catches, 1 on top
out float vDry;       // metres above the water, for what goes down in it
void main() {
  vec3 p = solid();
  vDry = drowns() ? p.z / max(uTall, 0.01) : 1.0;
  vec2 d = way();
  float long_ = length(iEnds.zw - iEnds.xy);
  bool top = aFace.z > 0.5;
  bool end = abs(aFace.x) > 0.5;
  float t = aCorner.x + 0.5;
  float high = mix(iHigh.y - iHigh.x, iHigh.w - iHigh.z, t);
  if (top) vAt = vec3(long_ * t, (aCorner.y + 0.5) * iWidth, iWidth);
  else vAt = vec3(end ? (aCorner.y + 0.5) * iWidth : long_ * t, aCorner.z < 0.5 ? 0.0 : high, high);
  vec2 look = vec2(aFace.x * d.x - aFace.y * d.y, aFace.x * d.y + aFace.y * d.x);
  vLight = vec2(top ? 1.12 : 0.80 + dot(look, uWall), top ? 1.0 : 0.0);
  if (tilted()) {
    // Which way this side really looks now decides how much light it gets.
    vec3 ahead = vec3(iEnds.zw - iEnds.xy, iHigh.z - iHigh.x);
    vec3 n = normalize(ahead / max(length(ahead), 0.001) * aFace.x + iSide / max(length(iSide), 0.001) * aFace.y + iTop / max(length(iTop), 0.001) * aFace.z);
    float upwards = max(n.z, 0.0);
    vLight = vec2(mix(0.80 + dot(n.xy, uWall), 1.12, upwards) * (n.z < 0.0 ? 1.0 + 0.45 * n.z : 1.0), upwards > 0.7 ? 1.0 : 0.0);
    vAt.z = max(vAt.z, 0.1);
  }
  vLook = vec4(iLook.rgb / 255.0, drowns() ? iLook.a - ${DROWNS.toFixed(1)} : iLook.a);
  // The underside: pipes and dirt, whatever colour the rest is.
  if (aFace.z < -0.5) vLook = vec4(vLook.rgb * 0.18 + vec3(0.09, 0.08, 0.10), 0.0);
  if (hidden((iEnds.xy + iEnds.zw) * 0.5, iHigh.x)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = lift(p.xy, iBase - uGround + p.z);
  float veil = overhead((iEnds.xy + iEnds.zw) * 0.5, d, vec2(long_, iWidth) * 0.5, iBase + min(iHigh.x, iHigh.z));
  if (elsewhere(veil)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const SOLID_FRAGMENT = `${LIGHT}${SHEER}
in vec3 vAt;
flat in vec4 vLook;
flat in vec2 vLight;
in float vDry;
uniform vec2 uWall;
uniform float uThin;  // 0: all of it is there, 1: nothing. In between it goes pixel by pixel.
out vec4 colour;
void main() {
  // This deep nobody sees it any more, and light goes out at once.
  if (vDry < ${(-DEEP).toFixed(1)} || (vDry < 0.0 && int(vLook.a + 0.5) == ${PATTERN.light})) discard;
  if (uThin > 0.0) {
    ivec2 at = ivec2(gl_FragCoord.xy) & 3;
    int order = (((at.x ^ at.y) & 1) << 3) | ((at.y & 1) << 2) | ((((at.x ^ at.y) >> 1) & 1) << 1) | ((at.y >> 1) & 1);
    if ((float(order) + 0.5) / 16.0 < uThin) discard;
  }
  int pattern = int(vLook.a + 0.5);
  vec3 c = vLook.rgb;
  if (pattern == ${PATTERN.light}) {
    colour = vec4(mix(mix(c * uTint * 0.8, c * 1.1, uDark), uFogColour, fogAt() * 0.6), sheer());
    return;
  }
  if (pattern == ${PATTERN.blaze}) {
    // Red says how hot it is, green how much of it is left, blue how light its smoke is.
    if (vLight.y < 0.5) discard;
    // Its rough edge needs some room, or the box would cut it off straight.
    vec2 q = (vAt.xy / vAt.z * 2.0 - 1.0) * ${PUFF_ROOM.toFixed(2)};
    float own = vLook.b * 211.0;
    float n = drift(vAt.xy / (vAt.z * 0.21) + own + uTime * 0.5, 71) * 0.62 + drift(vAt.xy / (vAt.z * 0.085) + own, 72) * 0.38;
    float d = length(q) + (n - 0.5) * 0.75;
    // It does not fade: it falls apart in wisps.
    if (d > 0.9 || n > 0.14 + vLook.g * 0.84) discard;
    float heat = vLook.r * 1.3;
    heat += (n - 0.5) * 0.85 * min(1.0, heat * 3.0) - max(d, 0.0) * 0.22;
    if (heat > 0.2) {
      // White inside, then yellow, orange and red, in steps like the rest of the picture.
      c = heat > 1.0 ? vec3(1.0, 0.97, 0.80) : heat > 0.78 ? vec3(1.0, 0.84, 0.38) : heat > 0.56 ? vec3(1.0, 0.58, 0.18) : heat > 0.38 ? vec3(0.88, 0.32, 0.11) : vec3(0.50, 0.14, 0.09);
      colour = vec4(mix(c, uFogColour, fogAt() * 0.5) * uDim, sheer());
      return;
    }
    // Smoke: round, lighter to the side of the sun, with a dark rim.
    float round_ = 1.0 + dot(q, uWall) * 1.9 + (n - 0.5) * 0.9 - (d > 0.68 ? 0.22 : 0.0);
    round_ = floor(round_ * 5.0 + 0.5) / 5.0;
    c = vec3(vLook.b * 0.98, vLook.b * 0.94, vLook.b * 1.06) * max(round_, 0.2);
    // What burns below it shines through.
    colour = vec4(mix(c * (uTint + flares(true) * 0.55), uFogColour, fogAt()) * uDim, sheer());
    return;
  }
  if (pattern == ${PATTERN.oil}) {
    if (vLight.y < 0.5) discard;
    vec2 q = (vAt.xy / vAt.z * 2.0 - 1.0) * ${PUFF_ROOM.toFixed(2)};
    float own = vLook.b * 211.0;
    float n = drift(vAt.xy / 1.9 + own + uTime * 0.06, 73) * 0.6 + drift(vAt.xy / 0.8 + own, 74) * 0.4;
    float d = length(q) + (n - 0.5) * 0.5;
    if (d > 0.94) discard;
    // Nearly black, and here and there the colours of a thin film, in steps like the rest of the picture.
    float film = fract(n * 2.6 + d * 1.7 + uTime * 0.02);
    c = vec3(0.045, 0.040, 0.065);
    if (d > 0.35 && film < 0.24) c += film < 0.08 ? vec3(0.10, 0.03, 0.13) : film < 0.16 ? vec3(0.02, 0.10, 0.13) : vec3(0.12, 0.09, 0.03);
    colour = vec4(finish(c * (uTint + flares(true) * 0.4)), sheer());
    return;
  }
  float grain = hash(ivec2(floor(vAt.xy * 4.0)), 31);
  c *= vLight.x * 0.86 * (0.95 + 0.1 * mix(0.5, grain, seen(0.25)));
  vec3 glow = vec3(0.0);
  if (pattern == ${PATTERN.ribs}) {
    if (fract(vAt.x / 0.9) < 0.4) c *= mix(1.0, 0.76, seen(0.5));
  } else if (pattern == ${PATTERN.stripes}) {
    if (fract(vAt.x / 1.6) < 0.5) c = mix(c, vec3(0.84, 0.80, 0.78) * vLight.x * 0.86, seen(0.8));
  } else if (pattern == ${PATTERN.planks}) {
    if (fract(vAt.y / 0.6) < 0.25) c *= mix(1.0, 0.8, seen(0.4));
  } else if (pattern == ${PATTERN.ties}) {
    if (fract(vAt.x / 0.8) > 0.5) { if (uMpp < 0.35) discard; c *= 0.6; }
  } else if (pattern >= ${PATTERN.tiles} && vLight.y > 0.5) {
    // Floors, seen from above.
    vec2 p = vAt.xy;
    if (pattern == ${PATTERN.tiles}) {
      vec2 f = fract(p / 1.5);
      if (f.x < 0.12 || f.y < 0.12) c *= mix(1.0, 0.84, seen(0.35));
    } else if (pattern == ${PATTERN.check}) {
      if (mod(floor(p.x / 2.2) + floor(p.y / 2.2), 2.0) < 1.0) c *= mix(1.0, 0.8, seen(1.4));
    } else if (pattern == ${PATTERN.waves}) {
      float w = sin(p.y * 1.5 + sin(p.x * 0.5) * 1.6);
      c = mix(c, w > 0.4 ? vec3(0.98, 0.66, 0.38) : w < -0.5 ? vec3(0.66, 0.42, 0.72) : c, seen(1.2));
    } else if (pattern == ${PATTERN.border}) {
      float e = min(p.y, vAt.z - p.y);
      if (e > 0.9 && e < 1.35) c *= mix(1.0, 0.62, seen(0.7));
      else if (fract(p.x / 3.0) < 0.05) c *= mix(1.0, 0.86, seen(0.3));
    } else {
      vec2 f = abs(fract(p / 2.5) - 0.5) * 2.5;
      if (f.x + f.y < 0.42 || (min(f.x, f.y) < 0.1 && max(f.x, f.y) < 0.7)) c = mix(c, vec3(0.98, 0.90, 0.62), seen(0.6));
    }
  } else if (pattern == ${PATTERN.windows}) {
    vec2 g = vec2(vAt.x / 1.8, vAt.y / 2.8);
    vec2 f = fract(g);
    if (vLight.y < 0.5 && f.x > 0.25 && f.x < 0.8 && f.y > 0.35 && f.y < 0.8) {
      float s = seen(0.8);
      bool lit = hash(ivec2(floor(g)), 33) < 0.55;
      c = mix(c, lit ? vec3(0.96, 0.74, 0.40) : vec3(0.12, 0.14, 0.22), s);
      if (lit) glow = vec3(0.50, 0.36, 0.18) * uDark * s;
    }
  } else if (pattern == ${PATTERN.lattice}) {
    // Crossed bars between two rails. The holes are really open.
    float h = max(vAt.z, 0.6);
    float along = fract(vAt.x / h), up = vAt.y / h;
    bool bar = up < 0.12 || up > 0.88 || abs(along - up) < 0.09 || abs(1.0 - along - up) < 0.09 || along < 0.05 || along > 0.95;
    if (!bar) { if (h * 0.3 > uMpp) discard; c *= 0.55; }
  }
  if (vDry < 0.0) {
    c = mix(c, vec3(${SURFACE_COLOURS[SURFACE.sea]?.map((v) => v.toFixed(3)).join(", ")}), 0.4 - vDry * ${(0.6 / DEEP).toFixed(3)});
    glow = vec3(0.0);
  } else if (vLight.y > 0.5 && uCover > 0.5) {
    c *= mix(1.0, 0.84, uWet.x);
    c = whiten(c, spotAt(), 0.05, 0.62);
  }
  colour = vec4(finish(c * uTint + glow), sheer());
}`;

export const SOLID_SHADOW_VERTEX = `${COMMON}${SOLID_INPUT}
uniform vec2 uSun;
uniform float uCap;
void main() {
  vec3 p = solid();
  float z = uCap * p.z / (uCap + p.z);
  gl_Position = lift(p.xy + uSun * z, iBase - uGround + 0.02);
  // Fire and smoke have no shadow: it would be a square one.
  if (drowns() || int(iLook.a + 0.5) >= ${PATTERN.blaze}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
