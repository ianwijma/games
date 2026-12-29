/** The shaders for things that are turned round an axis, in the light of `@games/stage`. */
import { HEAD, LIGHT, TURN } from "@games/stage";

/** At most so many fields around one thing can light up. */
export const FIELDS = 64;

/** What `many` wants to know of every one that is drawn: its place with its size, its turn, and its colour. */
export const ROUND_PLACE = [4, 4, 3] as const;

export const ROUND_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aStuff;    // what it is made of, and where on the picture
layout(location=3) in vec3 aColour;
layout(location=4) in vec3 aDark;
layout(location=5) in vec4 aPlace;    // x y z, and its size
layout(location=6) in vec4 aTurn;     // as a quaternion
layout(location=7) in vec3 aDye;
uniform mat4 uCamera;
out vec3 vAt, vLocal, vNormal;
out vec2 vUv;
flat out float vKind;
flat out vec3 vColour, vDark;
${TURN}
void main() {
  vLocal = aAt;
  vAt = aPlace.xyz + turned(aTurn, aAt * aPlace.w);
  vNormal = turned(aTurn, aNormal);
  vUv = aStuff.yz;
  vKind = aStuff.x;
  vColour = aStuff.x < -0.5 ? aColour * aDye : aColour;
  vDark = aDark;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const ROUND_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal;
in vec2 vUv;
flat in float vKind;
flat in vec3 vColour, vDark;
uniform sampler2D uPicture;
uniform float uGloss;             // how much a plain thing shines
uniform float uFields;            // so many fields go around, and how much each of them is lit
uniform float uLit[${FIELDS}];
uniform vec3 uGlow;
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
  vec3 base = vColour;
  float shine = uGloss;
  vec3 glow = vec3(0.0);
  if (vKind > 2.5) {
    base = texture(uPicture, vUv).rgb;
    float on = uLit[int(min(vUv.x, 0.99999) * uFields)];
    // Its own light: the picture gets brighter, and a bit of the colour of the lamp comes over it.
    glow = (base * 0.9 + 0.1) * uGlow * on * on;
    shine = 0.06;
    // And a lamp at the top edge of the picture, that you also see from far away.
    float lamp = (1.0 - smoothstep(0.075, 0.095, vUv.y)) * min(1.0, on * 2.5);
    base = mix(base, vec3(0.0), lamp);
    glow = mix(glow, uGlow * 1.15, lamp);
  } else if (vKind > 1.5) {
    // Metal: what it mirrors is brighter above than below. It is brushed around the axis.
    vec3 r = reflect(normalize(vAt - uEye), n);
    float sky = smoothstep(-0.9, 0.9, r.y) * 0.7 + 0.35 * smoothstep(0.3, 0.9, r.z);
    float brushed = noise(vec2(length(vLocal.xz) * 22.0, vLocal.y * 9.0)) * 0.12;
    base = mix(vDark, vColour, clamp(sky + brushed, 0.0, 1.15));
    shine = 0.4;
  } else if (vKind > 0.5) {
    // Wood, in pieces that go around: long lines along the round, and a joint between two pieces.
    float part = vUv.x * 12.0;
    float piece = floor(part);
    float along = fract(part) * 9.0;
    float across = length(vLocal.xz) + vLocal.y * 0.7;
    across += noise(vec2(along * 0.4, piece * 7.0)) * 1.2;
    float line = noise(vec2(along * 0.35 + piece * 31.0, across * 1.5));
    float fine = noise(vec2(along * 1.4 + piece * 17.0, across * 8.0));
    base = mix(vDark, vColour, clamp(line * 0.8 + fine * 0.4 - 0.05 + dice(vec2(piece, 5.0)) * 0.16, 0.0, 1.0));
    shine = 0.12;
  }
  colour = vec4(screen(lit(base, vAt, n, shine) + glow), 1.0);
}`;
