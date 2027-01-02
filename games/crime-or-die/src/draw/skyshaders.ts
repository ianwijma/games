/**
 * Weather in the shaders. `SKY` goes into every shader that colours something: wet and white ground, fog
 * and the strength of the colours. The ideas are in docs/crime-or-die/research/33-weather.md.
 *
 * All places in a shader count from the middle of what it draws: see `map/middle.ts`.
 */
import { GRAIN } from "../map/middle";

/**
 * A pattern has dice for every cell, and so has the same pattern that counts from another middle, but for other cells. This is how many
 * cells of `x` by `y` metres there are from `HOME` to the middle, for in a shader: with that added, both throw the same. Only for what
 * runs on from one land to the next, such as the sea and the fog.
 */
export function steps(x: number, y = x): string {
  const whole = [x, y].map((size) => {
    const many = GRAIN / size;
    // Or there would be a seam in the sea.
    if (Math.abs(many - Math.round(many)) > 1e-9)
      throw new Error(`${size} m does not fit in GRAIN`);
    return Math.round(many);
  });
  return `ivec2(uFrom) * ivec2(${whole.join(", ")})`;
}

export const SKY = `
uniform highp vec2 uFrom;  // from where all places count, in steps of ${GRAIN} metres from the middle of the city
uniform highp vec3 uEye;
uniform highp vec2 uZoom;
uniform vec2 uScreen;   // pixels of the canvas
uniform float uSat;     // strength of the colours, 1 is as painted
uniform vec4 uWet;      // from 0 to 1: how wet the ground is, puddles, rain that falls, snow that lies
uniform float uCover;   // 0 for what moves too much to turn white
uniform float uTime;
uniform vec4 uFog;      // how much you lose close by and far away, and from how many metres to how many
uniform vec4 uFogMore;  // how high it reaches, x and y of the clear spot, how far it drifted
uniform vec3 uFogColour;
uniform vec4 uBeam;     // headlights in the fog: which way, how far, on or off
uniform float uDim;     // 1, or less for the street while you are in a shop
float dice3(ivec2 c, int k) {
  uint h = uint(c.x) * 0x8da6b343u ^ uint(c.y) * 0xd8163841u ^ uint(k) * 0xcb1ab31fu;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; h *= 0x27d4eb2du; h ^= h >> 14;
  return float(h >> 8) / 16777216.0;
}
// Soft spots, about as big as 1. With so many cells from home to where p counts from.
float driftOn(vec2 p, ivec2 cells, int k) {
  ivec2 i = ivec2(floor(p)) + cells;
  vec2 f = p - floor(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice3(i, k), dice3(i + ivec2(1, 0), k), f.x),
             mix(dice3(i + ivec2(0, 1), k), dice3(i + ivec2(1, 1), k), f.x), f.y);
}
float drift(vec2 p, int k) { return driftOn(p, ivec2(0), k); }
float detail(float metres) {
  float mpp = 2.0 * uEye.z / (uZoom.y * uScreen.y);
  return clamp((metres / mpp - 0.6) / 1.4, 0.0, 1.0);
}
// How high this pixel is, seen from the ground in the middle of the screen, and its spot on the map.
float highAt() {
  float h = uEye.z - 1.0 / gl_FragCoord.w, cap = uEye.z * 0.82;
  return h > 0.0 ? cap * h / max(cap - h, 0.1) : h;
}
vec2 spotAt() {
  vec2 at = gl_FragCoord.xy / uScreen * 2.0 - 1.0;
  return uEye.xy + vec2(at.x, -at.y) / uZoom / gl_FragCoord.w;
}
// Rain rings, on a grid of 1.6 metres.
float ring(vec2 p) {
  if (uWet.z < 0.02) return 0.0;
  vec2 g = p / 1.6;
  ivec2 cell = ivec2(floor(g)) + ${steps(1.6)};
  float age = uTime * 2.2 + dice3(cell, 61) * 9.0;
  if (dice3(cell + ivec2(int(floor(age)) * 7, 0), 62) > 0.55 * uWet.z) return 0.0;
  float d = abs(length(fract(g) - 0.5) - floor(fract(age) * 3.0) * 0.17);
  return step(d, 0.075) * (1.0 - fract(age)) * detail(0.4);
}
// Snow on something: from is when it begins to turn white, most the whitest it gets.
vec3 whiten(vec3 c, vec2 p, float from, float most) {
  if (uWet.w < 0.01) return c;
  float grain = drift(p / 6.0, 64) * 0.6 + dice3(ivec2(floor(p * 2.0)), 63) * 0.4 * detail(0.5);
  float a = most * smoothstep(0.0, 0.25, (uWet.w - from) * 1.6 - grain * 0.5);
  // Trodden and blown thin in places, so what lies under it still shows.
  float bare = drift(p / 2.7 + 9.0, 67) * 0.7 + drift(p / 17.0, 68) * 0.3;
  a *= 1.0 - 0.24 * smoothstep(0.5, 0.75, bare + (grain - 0.5) * 0.3);
  return mix(c, vec3(0.53, 0.57, 0.66) * (0.90 + 0.18 * grain), a);
}
// What the weather does to the ground. Kind: 0 water, 1 road, 2 paved, 3 earth and grass.
vec3 outside(vec3 c, vec2 p, int kind) {
  if (kind == 0) return c + vec3(0.12, 0.15, 0.19) * ring(p);
  if (uWet.x > 0.01) {
    c *= mix(1.0, kind == 3 ? 0.84 : 0.70, uWet.x);
    if (kind == 1 || kind == 2) {
      // Puddles in the low spots, with the sky in them.
      float low = drift(p / 7.0, 60) * 0.7 + drift(p / 2.3, 65) * 0.3;
      float full = kind == 1 ? 0.30 : 0.22;
      float pool = step(1.0 - full * uWet.y - (uWet.y > 0.05 ? 0.12 : 0.0), low) * detail(1.0);
      c = mix(c, vec3(0.25, 0.31, 0.44), pool * 0.6);
      c += vec3(0.16, 0.19, 0.24) * ring(p) * (0.45 + 0.55 * pool);
    }
  }
  return whiten(c, p, kind == 1 ? 0.35 : kind == 2 ? 0.15 : 0.0, kind == 1 ? 0.3 : kind == 2 ? 0.72 : 0.94);
}
float fogAt() {
  if (uFog.y < 0.01) return 0.0;
  vec2 p = spotAt();
  vec2 r = p - uFogMore.yz;
  float d = length(r);
  float beam = uBeam.w * smoothstep(0.80, 0.95, dot(r / max(d, 0.1), uBeam.xy)) * (1.0 - smoothstep(uBeam.z * 0.6, uBeam.z, d));
  float a = mix(uFog.x, uFog.y, smoothstep(uFog.z, uFog.w, d)) * (1.0 - 0.6 * beam);
  a *= 0.82 + 0.36 * driftOn(p / 40.0 - uFogMore.w * vec2(1.0, 0.4), ${steps(40)}, 66);
  return clamp(a * (1.0 - smoothstep(0.3, 1.0, highAt() / uFogMore.x)), 0.0, 0.92);
}
// Light of explosions: from the middle of the screen, how high it hangs, and how far it reaches.
uniform int uFlares;
uniform vec4 uFlareAt[4];
uniform vec3 uFlareHue[4];
// How much of it falls here. A wall that looks at it gets the most, one that looks away hardly any. Smoke is
// lit all round.
vec3 flares(bool smoke) {
  if (uFlares == 0) return vec3(0.0);
  vec2 at = gl_FragCoord.xy / uScreen * 2.0 - 1.0;
  vec3 p = vec3(vec2(at.x, -at.y) / uZoom / gl_FragCoord.w, highAt());
  vec3 way = normalize(cross(dFdx(p), dFdy(p)) + vec3(0.0, 0.0, 1e-9));
  if (dot(way, vec3(-p.xy, uEye.z - p.z)) < 0.0) way = -way;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    if (i >= uFlares) break;
    vec3 to = uFlareAt[i].xyz - p;
    float d = length(to), fall = max(0.0, 1.0 - d / uFlareAt[i].w);
    sum += uFlareHue[i] * fall * fall * (smoke ? 0.7 : 0.18 + 0.82 * max(0.0, dot(way, to) / max(d, 0.1)));
  }
  return sum;
}
// The last step of every pixel: the light that falls on it now, the strength of the colours, and the fog.
vec3 finish(vec3 c) {
  if (uFlares > 0) {
    vec3 more = flares(false);
    // A bit for black too, or a road at night would stay dark.
    c = c * (1.0 + more) + more * 0.022;
  }
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat), 0.0);
  return mix(c, uFogColour, fogAt()) * uDim;
}
`;

/**
 * Rain and snow. It falls straight at the street, so seen from above every streak points to one spot. No
 * data on the graphics card: each drop works out its own place from its number.
 */
export const FALL_VERTEX = `
layout(location=0) in vec2 aCorner;
uniform vec3 uEye;
uniform vec2 uZoom;
uniform vec2 uBox;     // metres of street on the screen, a bit more than fits
uniform vec2 uScroll;  // how far the air moved over the screen, from 0 to 1
uniform vec2 uSlip;    // metres to the side for every metre down
uniform vec2 uPixel;   // one pixel of the canvas
uniform vec4 uFall;    // how often each fell, how long a streak is, how wide in pixels, 1 for snow
uniform vec4 uRoom;    // the shop you are in: the left end of its front, and the way that runs
uniform vec2 uRoomSize; // how wide and deep it is. 0 when you are outside
out float vFade;
float roll(int a, int b, int k) {
  uint h = uint(a) * 0x8da6b343u ^ uint(b) * 0xd8163841u ^ uint(k) * 0xcb1ab31fu;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; h *= 0x27d4eb2du; h ^= h >> 14;
  return float(h >> 8) / 16777216.0;
}
void main() {
  int me = gl_InstanceID;
  float top = uEye.z * 0.78;
  float n = roll(me, 1, 1) + uFall.x;
  int turn = int(floor(n)) & 63;
  vec2 p = (fract(vec2(roll(me, turn, 2), roll(me, turn, 3)) + uScroll) - 0.5) * uBox;
  float h = top * (1.0 - fract(n));
  if (uFall.w > 0.5) p += vec2(sin(h * 1.3 + float(me)), cos(h * 0.9 + float(me) * 1.7)) * 0.5;
  float tail = min(h + uFall.y, uEye.z * 0.9);
  vec2 a = p * uZoom / (uEye.z - h);
  vec2 b = (p - uSlip * (tail - h)) * uZoom / (uEye.z - tail);
  vec2 along = normalize((b - a) / uPixel + vec2(1e-4, 0.0));
  vec2 side = vec2(-along.y, along.x);
  vec2 at = uFall.w > 0.5
    ? a + aCorner * uPixel * uFall.z * (roll(me, 5, 5) > 0.6 ? 1.6 : 1.0)
    : mix(a, b, aCorner.y + 0.5) + side * uPixel * aCorner.x * uFall.z;
  // Nothing right in front of the lens, and little where you look most.
  vFade = (1.0 - smoothstep(0.62, 0.78, h / uEye.z)) * smoothstep(0.02, 0.35, length(a)) ;
  if (uFall.w > 0.5) vFade = 0.35 + 0.65 * vFade;
  // It never rains inside.
  vec2 q = uEye.xy + p - uRoom.xy;
  vec2 inside = vec2(dot(q, uRoom.zw), q.y * uRoom.z - q.x * uRoom.w);
  if (inside.x > 0.0 && inside.x < uRoomSize.x && inside.y > 0.0 && inside.y < uRoomSize.y) vFade = 0.0;
  float w = uEye.z - h, near = uEye.z * 0.08, far = uEye.z * 1.05 + 700.0;
  gl_Position = vec4(at.x * w, -at.y * w, (far + near) / (far - near) * w - 2.0 * far * near / (far - near), w);
}`;

export const FALL_FRAGMENT = `
uniform vec4 uDrop;
in float vFade;
out vec4 colour;
void main() { colour = vec4(uDrop.rgb, uDrop.a * vFade); }`;
