/**
 * The shaders of the road (WebGL 2). Metres: x to the right, y up, and ahead is -z. Your car stands still
 * at 0, and everything else comes to it. No shadow map: a soft dark spot under each car does it.
 */
import { HEAD } from "@games/stage";

/** Metres after which everything along the road repeats: the dashes, the posts and the lamps. */
export const REPEAT = 240;
export const DASH = 12;
export const LAMP = 40;

/** The light of the day, the lamps along the road, the headlights, and the fog. */
const LIGHT = `
uniform vec3 uSunWay, uSun, uAbove, uBelow, uFog, uLamp, uEye;
uniform float uFar, uNight, uAlong;
/** The pool of light under a lamp. They stand every ${LAMP} metres. */
float pool(vec3 p) {
  float z = mod(uAlong - p.z, ${LAMP}.0) - ${LAMP / 2}.0;
  return exp(-z * z / 46.0) * exp(-max(p.y - 1.0, 0.0) * 0.12);
}
/** Your own headlights, on what is in front of the car. \`x\` of the car is 0 here. */
float beam(vec3 p, float mine) {
  float ahead = -p.z - 2.0;
  if (ahead < 0.0) return 0.0;
  float wide = 1.1 + ahead * 0.13;
  float aside = (p.x - mine) / wide;
  return exp(-aside * aside) * smoothstep(0.0, 5.0, ahead) * exp(-ahead / 38.0) * exp(-max(p.y - 0.6, 0.0) * 0.8);
}
vec3 lit(vec3 base, vec3 p, vec3 n, float mine) {
  float towards = max(dot(n, uSunWay), 0.0);
  vec3 all = uSun * towards + mix(uBelow, uAbove, n.y * 0.5 + 0.5);
  // What looks at you gets some light too, or the back of every car is dark.
  all += uAbove * max(n.z, 0.0) * 0.28;
  all += uLamp * uNight * (pool(p) * 0.85 * (0.45 + 0.55 * max(n.y, 0.0)) + beam(p, mine) * 0.9 * (0.4 + 0.6 * max(n.z, 0.0) + 0.3 * n.y));
  return base * all;
}
vec3 fogged(vec3 c, float far) {
  float f = clamp(far / uFar, 0.0, 1.0);
  return mix(c, uFog, f * f * (3.0 - 2.0 * f));
}
vec3 screen(vec3 c) {
  vec3 over = max(c - 0.8, 0.0);
  c = min(c, 0.8) + over / (1.0 + over * 3.2);
  return pow(c, vec3(1.0 / 2.2));
}
float dice(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
`;

/** A box with round edges: as round as each one wants, and it may be narrower at the top. */
export const BOX_VERTEX = `${HEAD}
layout(location=0) in vec3 aCorner;  // which corner of the box
layout(location=1) in vec3 aOut;     // which way it is round there
layout(location=2) in vec3 iAt;      // the middle of its underside
layout(location=3) in vec3 iSize;
layout(location=4) in vec3 iTurn;    // around y, x and z
layout(location=5) in vec3 iColour;
layout(location=6) in vec4 iMore;    // glow (below 0: a wall with windows), narrower in x and z, how round
uniform mat4 uCamera;
out vec3 vAt, vNormal, vLocal;
flat out vec3 vColour, vSize;
flat out float vGlow, vSeed;
void main() {
  float r = min(iMore.w, min(iSize.x, min(iSize.y, iSize.z)) * 0.49);
  vec3 p = aCorner * (iSize * 0.5 - r) + aOut * r;
  float up = p.y / iSize.y + 0.5;
  vec2 narrow = mix(vec2(1.0), iMore.yz, up);
  vec3 n = aOut;
  n.y += (abs(aOut.x) * (1.0 - iMore.y) * iSize.x + abs(aOut.z) * (1.0 - iMore.z) * iSize.z) * 0.5 / iSize.y;
  p.xz *= narrow;
  vLocal = p + vec3(0.0, iSize.y * 0.5, 0.0);
  float sy = sin(iTurn.x), cy = cos(iTurn.x), sx = sin(iTurn.y), cx = cos(iTurn.y), sz = sin(iTurn.z), cz = cos(iTurn.z);
  mat3 turn = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx) * mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0);
  vAt = iAt + turn * vLocal;
  vNormal = turn * normalize(n);
  vColour = iColour;
  vSize = iSize;
  vGlow = iMore.x;
  vSeed = iSize.y * 7.13 + iSize.z * 3.7;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const BOX_FRAGMENT = `${HEAD}
in vec3 vAt, vNormal, vLocal;
flat in vec3 vColour, vSize;
flat in float vGlow, vSeed;
uniform float uMine;
out vec4 colour;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  vec3 c;
  if (vGlow < 0.0) {
    // A wall: rows of windows, some with somebody at home.
    vec2 at = abs(n.x) > 0.5 ? vec2(vLocal.z, vLocal.y) : vec2(vLocal.x, vLocal.y);
    vec2 cell = floor(at / vec2(2.6, 3.4)), in_ = fract(at / vec2(2.6, 3.4));
    float window = step(0.28, in_.x) * step(in_.x, 0.74) * step(0.3, in_.y) * step(in_.y, 0.78) * step(abs(n.y), 0.5) * step(1.0, cell.y);
    float home = step(dice(cell + vSeed), -vGlow);
    c = lit(vColour, vAt, n, uMine);
    c = mix(c, mix(vColour * 0.08, uLamp * 1.15, home), window);
  } else {
    c = lit(vColour, vAt, n, uMine) + vColour * vGlow;
  }
  colour = vec4(screen(fogged(c, length(vAt - uEye))), 1.0);
}`;

/** The road and the ground beside it: one flat thing, and all lines are worked out. */
export const ROAD_VERTEX = `${HEAD}
uniform mat4 uCamera;
uniform float uFar;
out vec3 vAt;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = vec3((k.x - 0.5) * 700.0, 0.0, mix(40.0, -uFar * 1.05, k.y));
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const ROAD_FRAGMENT = `${HEAD}
in vec3 vAt;
uniform vec3 uAsphalt, uLine, uEdge, uGround, uStripe;
uniform float uMine, uHalf, uLane;
out vec4 colour;
${LIGHT}
/** 1 where \`d\` is less than \`half_\`, and soft over one pixel. */
float inside(float d, float half_, float px) { return clamp((half_ - abs(d)) / px + 0.5, 0.0, 1.0); }
void main() {
  float z = uAlong - vAt.z;
  float x = vAt.x;
  float px = max(fwidth(x), 0.0001), pz = max(fwidth(vAt.z), 0.0001);
  float fades = clamp(1.4 - pz / 4.0, 0.0, 1.0);
  // Beside the road: stripes, so you see how fast it goes at the edge of your eye.
  vec3 c = mix(uGround, uStripe, step(0.5, fract(z / 12.0)) * fades);
  float on = inside(x, uHalf + 0.9, px);
  // Long marks of tyres, and grains that fly by.
  float worn = (dice(vec2(floor(x * 5.0), 3.0)) - 0.5) * 0.09;
  float grain = (dice(vec2(floor(x * 6.0), floor(mod(z, ${REPEAT}.0) * 1.5))) - 0.5) * 0.16 * clamp(1.0 - pz, 0.0, 1.0);
  c = mix(c, uAsphalt * (1.0 + worn + grain), on);
  float lane = mod(x + uHalf, uLane);
  lane = min(lane, uLane - lane);
  float dash = inside(mod(z, ${DASH}.0) - 2.2, 2.2, pz) * fades + 0.36 * (1.0 - fades);
  float line = inside(lane, 0.085, px) * dash * step(abs(x), uHalf - uLane * 0.5);
  c = mix(c, uLine, line);
  c = mix(c, uEdge, inside(abs(x) - uHalf - 0.1, 0.11, px));
  c = lit(c, vAt, vec3(0.0, 1.0, 0.0), uMine);
  colour = vec4(screen(fogged(c, length(vAt - uEye))), 1.0);
}`;

/** Soft spots: shadows on the road, light around a lamp, sparks and stripes of speed. */
export const SPOT_VERTEX = `${HEAD}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 iAt;
layout(location=2) in vec3 iSize;   // over x, over the other way, and how it lies: 0 flat, 1 to the eye, 2 along the road
layout(location=3) in vec4 iColour; // with 0 at the end it is light, with 1 it covers
uniform mat4 uCamera;
uniform vec3 uRight, uUp;
out vec2 vUv;
flat out vec4 vColour;
flat out float vLies;
void main() {
  vUv = aCorner;
  vColour = iColour;
  vLies = iSize.z;
  vec3 p = iAt;
  if (iSize.z < 0.5) p += vec3(aCorner.x * iSize.x, 0.0, aCorner.y * iSize.y);
  else if (iSize.z < 1.5) p += uRight * aCorner.x * iSize.x + uUp * aCorner.y * iSize.y;
  else p += uRight * aCorner.x * iSize.x + vec3(0.0, 0.0, aCorner.y * iSize.y);
  gl_Position = uCamera * vec4(p, 1.0);
}`;

export const SPOT_FRAGMENT = `${HEAD}
in vec2 vUv;
flat in vec4 vColour;
flat in float vLies;
out vec4 colour;
void main() {
  float much;
  if (vLies < 0.5) {
    // A shadow is a box with soft edges.
    vec2 d = smoothstep(vec2(1.0), vec2(0.62, 0.8), abs(vUv));
    much = d.x * d.y;
  } else if (vLies < 1.5) {
    float d = max(1.0 - length(vUv), 0.0);
    much = d * d;
  } else {
    much = (1.0 - abs(vUv.x)) * (1.0 - vUv.y * vUv.y);
  }
  colour = vColour * much;
}`;

export const SKY_VERTEX = `${HEAD}
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(vAt, 0.9999, 1.0);
}`;

export const SKY_FRAGMENT = `${HEAD}
in vec2 vAt;
uniform vec3 uHigh, uLow, uDisc, uFog;
uniform vec4 uSee;    // half of the width and height that it sees, the sine and cosine of looking down
uniform vec4 uSky;    // size of the sun, bands, stars
out vec4 colour;
float dice(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
void main() {
  vec3 way = normalize(vec3(vAt.x * uSee.x, vAt.y * uSee.y * uSee.w - uSee.z, -(vAt.y * uSee.y * uSee.z + uSee.w)));
  float up = clamp(way.y * 1.7, 0.0, 1.0);
  if (uSky.y > 0.0) up = floor(up * uSky.y + 0.5) / uSky.y;
  vec3 c = mix(uLow, uHigh, pow(up, 0.62));
  c = mix(uFog, c, smoothstep(0.0, 0.05, way.y));
  if (uSky.x > 0.0) {
    vec2 d = vec2(way.x, way.y - uSky.x * 0.55);
    float far = uSky.y > 0.0 ? max(abs(d.x), abs(d.y) * 1.05) : length(d);
    c = mix(c, uDisc, smoothstep(uSky.x, uSky.x * 0.96, far));
    c += uDisc * 0.35 * exp(-far * 7.0);
  }
  if (uSky.z > 0.0) {
    vec2 at = way.xy / -way.z * 90.0, cell = floor(at);
    float dot_ = smoothstep(0.16, 0.05, length(fract(at) - 0.5));
    c += step(0.975, dice(cell + 40.0)) * dice(cell) * dot_ * step(0.03, way.y);
  }
  vec3 over = max(c - 0.8, 0.0);
  c = min(c, 0.8) + over / (1.0 + over * 3.2);
  colour = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

/** The small picture blown up: few steps in a colour, and dark lines where the depth jumps. */
export const PIXEL_FRAGMENT = `${HEAD}
uniform sampler2D uImage;
uniform highp sampler2D uDepth;
uniform float uSize, uSteps;
uniform vec4 uInk;
uniform vec2 uRange;
out vec4 colour;
float far(ivec2 p) {
  float z = texelFetch(uDepth, clamp(p, ivec2(0), textureSize(uDepth, 0) - 1), 0).r * 2.0 - 1.0;
  return 2.0 * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy / uSize);
  vec3 c = texelFetch(uImage, min(p, textureSize(uImage, 0) - 1), 0).rgb;
  const int checker[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  float d = (float(checker[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0 - 0.5;
  c = floor(c * uSteps + 0.5 + d * 0.7) / uSteps;
  if (uInk.a > 0.0) {
    float here = far(p);
    float jump = max(2.0 * here - far(p + ivec2(1, 0)) - far(p - ivec2(1, 0)), 2.0 * here - far(p + ivec2(0, 1)) - far(p - ivec2(0, 1)));
    // Far away a pixel is metres, and everything would be a line.
    c = mix(c, uInk.rgb, uInk.a * smoothstep(0.03, 0.06, jump / here) * smoothstep(70.0, 30.0, here));
  }
  colour = vec4(c, 1.0);
}`;
