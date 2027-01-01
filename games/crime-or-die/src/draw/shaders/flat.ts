/** The programs that draw what lies flat: pictures, signs and light. */
import { SIGN_FRAGMENT, SIGN_VERTEX } from "../signs";
import { SKY } from "../skyshaders";
import { COMMON, LIGHT, SHEER } from "./shared";

export const SPRITE_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;  // -0.5 to 0.5
layout(location=1) in vec4 iPos;     // x, y, direction
layout(location=2) in vec4 iSize;    // width, depth, height above the floor, height of that floor
layout(location=3) in vec4 iLook;    // picture + 64 * flag, colour
uniform float uGrow;
out vec2 vUv;
flat out vec3 vTint;
flat out int vFlag;                  // 1 takes the colour everywhere, 2 gives light, 3 is a shadow
void main() {
  vec2 l = aCorner * iSize.xy * uGrow;
  vec2 p = iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z);
  int code = int(iLook.x + 0.5);
  int cell = code & 63;
  vUv = (vec2(cell % 8, cell / 8) + aCorner * 0.998 + 0.5) / 8.0;
  vTint = iLook.yzw / 255.0;
  vFlag = code >> 6;
  if (hidden(iPos.xy, iSize.w)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float base = land(iPos.xy).x + iSize.z + iSize.w * uTall;
  gl_Position = lift(p, base - uGround);
  if (elsewhere(vFlag == 3 ? 0.0 : overhead(iPos.xy, iPos.zw, iSize.xy * 0.4, base))) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const SPRITE_FRAGMENT = `${SKY}${SHEER}
uniform sampler2D uSheet;
uniform vec3 uShadow;
uniform vec3 uTint;
uniform float uDark;
in vec2 vUv;
flat in vec3 vTint;
flat in int vFlag;
out vec4 colour;
void main() {
  vec4 t = texture(uSheet, vUv);
  if (t.a < 0.5) discard;
  if (vFlag == 3) { colour = vec4(uShadow, 1.0); return; }
  vec3 c = t.rgb * mix(vec3(1.0), vTint, vFlag == 1 || t.r + t.g + t.b > 2.4 ? 1.0 : 0.0);
  // A lamp head gives light, it does not catch it.
  if (vFlag == 2 && t.r > 0.7) {
    colour = vec4(mix(mix(c * 0.8, c * 1.1, uDark), uFogColour, fogAt() * 0.6), sheer());
    return;
  }
  // Snow lies on trees and bushes, thickest where the light falls.
  if (vFlag == 1) c = whiten(c, spotAt(), 0.1, 0.35 + 0.5 * t.g);
  colour = vec4(finish(c * uTint * 0.8), sheer());
}`;

/**
 * Light that falls on the street. It fades out softly: bright and pale at the lamp, warmer and deeper
 * further off. With a depth below zero it is the beam of a headlight, that gets wider.
 */
export const GLOW_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;
layout(location=2) in vec3 iSize;    // width, depth, floor it lies on
layout(location=3) in vec4 iLook;    // colour, strength
uniform float uLamps;                // how dark it is: every lamp comes on at a moment of its own
out vec2 vAt;
flat out vec4 vLook;
flat out float vBeam;
void main() {
  vec2 l = aCorner * abs(iSize.xy);
  vAt = aCorner * 2.0;
  vBeam = iSize.y < 0.0 ? 1.0 : 0.0;
  vLook = iLook / 255.0;
  float on = 0.35 + 0.28 * fract(iPos.x * 0.137 + iPos.y * 0.291);
  vLook.a *= smoothstep(on, on + 0.03, uLamps);
  if (hidden(iPos.xy, iSize.z)) vLook.a = 0.0;
  gl_Position = place(iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z), 0.3 + iSize.z * uTall);
}`;

export const SIGNS_VERTEX = SIGN_VERTEX(COMMON);
export const SIGNS_FRAGMENT = SIGN_FRAGMENT(LIGHT);

export const GLOW_FRAGMENT = `
uniform float uGlow;
uniform float uLift;  // 1: it lights up what lies there. 0: the haze round the lamp itself
in vec2 vAt;
flat in vec4 vLook;
flat in float vBeam;
out vec4 colour;
void main() {
  float d;
  if (vBeam > 0.5) {
    float t = vAt.x * 0.5 + 0.5;
    float across = abs(vAt.y) / mix(0.22, 1.0, t);
    if (across >= 1.0) discard;
    float side = 1.0 - across * across;
    d = side * side * (1.0 - t) * smoothstep(0.0, 0.05, t) * 0.85;
  } else {
    float r = dot(vAt, vAt);
    if (r >= 1.0) discard;
    // Like a real lamp some way up: flat right below it, and gone at the rim without an edge.
    float edge = 1.0 - r;
    d = edge * edge / (1.0 + 5.0 * r);
  }
  // A grain too fine to see, so the dark does not fall apart in rings.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 warm = vLook.rgb * mix(vec3(1.0, 0.8, 0.66), vec3(1.0), sqrt(d));
  float much = d * vLook.a * uGlow * mix(0.45, 2.2, uLift);
  colour = vec4(max(warm * much + grain / 255.0, 0.0), 0.0);
}`;
