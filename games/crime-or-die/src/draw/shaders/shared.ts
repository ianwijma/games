/**
 * What the programs of the graphics card share, as text. The programs themselves are beside this, one file for each thing that is drawn.
 * **A program is put together while its file loads,** so none of these may be in a circle of imports: "undefined" would stand in the text.
 *
 * The camera hangs straight above the map at `uEye.z` metres. A point at height z is drawn as if
 * seen from there, so tall buildings lean away from the middle of the screen by themselves.
 *
 * **No place in here is a place in the world.** All of them count from the middle of what is drawn, or they shake far from home: see
 * `map/middle.ts`. Whoever tells a shader a place does that with `spot` of the `Frame`.
 */
import { SKY } from "../skyshaders";
import { SURFACE, ZONE_COLOURS } from "../surfaces";

export const COMMON = `
uniform vec3 uEye;     // x, y of the middle of the screen, and how high the camera hangs
uniform vec2 uZoom;     // from metres to screen, at ground level
uniform float uTall;    // stretches buildings
uniform highp sampler2D uLand; // the hills: how high, and how much light the slope catches
uniform vec4 uLandBox;  // x, y of the first point, metres between two points, 1 when there are hills
uniform float uGround;  // how high the ground is in the middle of the screen
uniform vec2 uWall;     // where the light comes from: a wall that looks there is lighter
// How high the ground is at a spot, and its light: 0 is flat, more than 0 looks at the sun.
vec2 land(vec2 p) {
  if (uLandBox.w < 0.5) return vec2(0.0);
  vec2 g = (p - uLandBox.xy) / uLandBox.z;
  ivec2 size = textureSize(uLand, 0);
  if (g.x < 0.0 || g.y < 0.0 || g.x >= float(size.x - 1) || g.y >= float(size.y - 1)) return vec2(0.0);
  ivec2 i = ivec2(g);
  vec2 f = g - vec2(i);
  vec2 top = mix(texelFetch(uLand, i, 0).rg, texelFetch(uLand, i + ivec2(1, 0), 0).rg, f.x);
  vec2 low = mix(texelFetch(uLand, i + ivec2(0, 1), 0).rg, texelFetch(uLand, i + ivec2(1, 1), 0).rg, f.x);
  return mix(top, low, f.y);
}
// A point z metres above the ground in the middle of the screen.
vec4 lift(vec2 p, float z) {
  vec2 r = p - uEye.xy;
  // Tops never rise above the camera: the higher, the more they are squeezed.
  float cap = uEye.z * 0.82;
  float h = z > 0.0 ? cap * z / (cap + z) : z;
  float w = uEye.z - h;
  // The far end lies well below, for when you look down from a hill.
  float n = uEye.z * 0.08, f = uEye.z * 1.05 + 700.0;
  return vec4(r.x * uZoom.x, -r.y * uZoom.y, (f + n) / (f - n) * w - 2.0 * f * n / (f - n), w);
}
uniform vec4 uHole;     // the building you are in: its middle, and the way its front runs
uniform vec3 uHoleSize; // half its width and depth, and how far it is gone, from 0 to 1
bool inHole(vec2 p) {
  if (uHoleSize.z <= 0.0) return false;
  vec2 q = p - uHole.xy;
  // A bit more at the front, for what hangs over the pavement.
  return abs(dot(q, uHole.zw)) < uHoleSize.x + 0.5 && abs(q.y * uHole.z - q.x * uHole.w) < uHoleSize.y + 3.0;
}
// What stands on that building, or hangs on it.
bool hidden(vec2 p, float foot) { return uHoleSize.z > 0.4 && foot > 2.5 && inHole(p); }
// A point z metres above the ground right there.
vec4 place(vec2 p, float z) { return lift(p, land(p).x - uGround + z); }
uniform vec4 uSeer;     // who plays: where, how high, and from how many metres a roof fades. 0: nobody
uniform float uVeiled;  // 0 draws what is solid, 1 what they look through
flat out float vVeil;   // how see-through it is, from 0 to 1
// How much something that hangs over their head is in the way: its middle, the way it runs, half its size.
float overhead(vec2 middle, vec2 way, vec2 half_, float foot) {
  float up = foot - uSeer.z;
  if (uSeer.w <= 0.0 || up < 2.0 || up > 11.0) return 0.0;
  vec2 q = uSeer.xy - middle;
  vec2 off = max(abs(vec2(dot(q, way), q.y * way.x - q.x * way.y)) - half_, 0.0);
  return 1.0 - smoothstep(uSeer.w * 0.3, uSeer.w, length(off));
}
// It is drawn in the one round or in the other.
bool elsewhere(float veil) { vVeil = veil; return (veil > 0.02) != (uVeiled > 0.5); }
`;
/** What is left of something you look through. */
export const SHEER = "flat in float vVeil;\nfloat sheer() { return 1.0 - 0.8 * vVeil; }\n";

export const LIGHT = `
uniform vec3 uTint;
uniform float uDark;
uniform float uMpp;     // metres per pixel at ground level
uniform float uZones;
float hash(ivec2 c, int k) {
  uint h = uint(c.x) * 0x8da6b343u ^ uint(c.y) * 0xd8163841u ^ uint(k) * 0xcb1ab31fu;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; h *= 0x27d4eb2du; h ^= h >> 14;
  return float(h >> 8) / 16777216.0;
}
// How visible a detail of this many metres is: gone before it would flicker.
float seen(float metres) { return clamp((metres / uMpp - 0.6) / 1.4, 0.0, 1.0); }
vec3 zone(int z) {
  vec3 c[${ZONE_COLOURS.length}] = vec3[](${ZONE_COLOURS.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(",")})`).join(",")});
  return c[clamp(z, 0, ${ZONE_COLOURS.length - 1})];
}
${SKY}`;

export const S = Object.fromEntries(Object.entries(SURFACE)) as Record<
  keyof typeof SURFACE,
  number
>;

export const BOX_INPUT = `
layout(location=0) in vec3 aCorner;  // left/right and front/back from -0.5 to 0.5; 0 floor, 1 top, 2 ridge
layout(location=1) in vec3 aFace;    // which way it looks (x, y); 0 wall, 1 roof
`;
