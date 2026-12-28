/**
 * Weather in the shaders. `SKY` goes into every shader that colours something: wet and white ground, fog
 * and the strength of the colours. The ideas are in docs/crime-or-die/research/33-weather.md.
 */

export const SKY = `
uniform highp vec3 uEye;
uniform highp vec2 uZoom;
uniform highp float uFirst; // 0: from above. Else through somebody's eyes, and how many metres far: see eyes.ts
uniform highp mat3 uGaze;   // then: what is right, up and ahead for them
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
// Soft spots, about as big as 1.
float drift(vec2 p, int k) {
  ivec2 i = ivec2(floor(p));
  vec2 f = p - floor(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice3(i, k), dice3(i + ivec2(1, 0), k), f.x),
             mix(dice3(i + ivec2(0, 1), k), dice3(i + ivec2(1, 1), k), f.x), f.y);
}
// Which way this pixel lies through somebody's eyes, for every metre ahead of them.
vec3 rayAt() { return uGaze * vec3((gl_FragCoord.xy / uScreen * 2.0 - 1.0) / uZoom, 1.0); }
float detail(float metres) {
  float mpp = 2.0 * (uFirst > 0.0 ? 1.0 / gl_FragCoord.w : uEye.z) / (uZoom.y * uScreen.y);
  return clamp((metres / mpp - 0.6) / 1.4, 0.0, 1.0);
}
// How high this pixel is, seen from the ground in the middle of the screen, and its spot on the map.
float highAt() {
  if (uFirst > 0.0) return uEye.z + rayAt().z / gl_FragCoord.w;
  float h = uEye.z - 1.0 / gl_FragCoord.w, cap = uEye.z * 0.82;
  return h > 0.0 ? cap * h / max(cap - h, 0.1) : h;
}
vec2 spotAt() {
  if (uFirst > 0.0) return uEye.xy + rayAt().xy / gl_FragCoord.w;
  vec2 at = gl_FragCoord.xy / uScreen * 2.0 - 1.0;
  return uEye.xy + vec2(at.x, -at.y) / uZoom / gl_FragCoord.w;
}
// Rain rings, on a grid of 1.6 metres.
float ring(vec2 p) {
  if (uWet.z < 0.02) return 0.0;
  vec2 g = p / 1.6;
  ivec2 cell = ivec2(floor(g));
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
float weatherFog();
float fogAt() {
  if (uFirst <= 0.0) return weatherFog();
  // At the height of the street everything ends in haze, or you would see where the city stops being drawn.
  return max(weatherFog(), smoothstep(uFirst * 0.3, uFirst, 1.0 / gl_FragCoord.w));
}
float weatherFog() {
  if (uFog.y < 0.01) return 0.0;
  vec2 p = spotAt();
  vec2 r = p - uFogMore.yz;
  float d = length(r);
  float beam = uBeam.w * smoothstep(0.80, 0.95, dot(r / max(d, 0.1), uBeam.xy)) * (1.0 - smoothstep(uBeam.z * 0.6, uBeam.z, d));
  float a = mix(uFog.x, uFog.y, smoothstep(uFog.z, uFog.w, d)) * (1.0 - 0.6 * beam);
  a *= 0.82 + 0.36 * drift(p / 40.0 - uFogMore.w * vec2(1.0, 0.4), 66);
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
  vec3 p = vec3(uFirst > 0.0 ? rayAt().xy / gl_FragCoord.w : vec2(at.x, -at.y) / uZoom / gl_FragCoord.w, highAt());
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

/** The sky over the street, for who looks through somebody's eyes. From above nobody sees it. */
export const DOME_VERTEX = `
layout(location=0) in vec2 aCorner;
void main() { gl_Position = vec4(aCorner * 2.0, 0.0, 1.0); }`;
export const DOME_FRAGMENT = `
uniform vec2 uScreen;
uniform vec2 uZoom;
uniform mat3 uGaze;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec4 uSunAt;    // which way the sun or the moon stands, and 1 for the sun
uniform vec3 uSunHue;
uniform vec3 uAir;      // clouds, how much the lamps have to do, how far the clouds drifted
uniform float uDim;
out vec4 colour;
float dice(ivec2 c, int k) {
  uint h = uint(c.x) * 0x8da6b343u ^ uint(c.y) * 0xd8163841u ^ uint(k) * 0xcb1ab31fu;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; h *= 0x27d4eb2du; h ^= h >> 14;
  return float(h >> 8) / 16777216.0;
}
float soft(vec2 p, int k) {
  ivec2 i = ivec2(floor(p));
  vec2 f = p - floor(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i, k), dice(i + ivec2(1, 0), k), f.x), mix(dice(i + ivec2(0, 1), k), dice(i + ivec2(1, 1), k), f.x), f.y);
}
void main() {
  vec3 ray = normalize(uGaze * vec3((gl_FragCoord.xy / uScreen * 2.0 - 1.0) / uZoom, 1.0));
  float up = max(ray.z, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(up, 0.55));
  float to = dot(ray, uSunAt.xyz);
  // Warm air round the sun, and its disc in hard steps like the rest of the picture.
  c += uSunHue * (pow(max(to, 0.0), 6.0) * 0.22 + step(0.9988, to) * 0.9) * (1.0 - 0.85 * uAir.x);
  if (up > 0.01) {
    vec2 p = ray.xy / (up + 0.12) * 1.6 + uAir.z;
    float cloud = soft(p, 91) * 0.55 + soft(p * 2.3, 92) * 0.3 + soft(p * 5.1, 93) * 0.15;
    float much = smoothstep(0.62 - 0.4 * uAir.x, 0.86 - 0.36 * uAir.x, cloud) * smoothstep(0.02, 0.2, up);
    if (uAir.y > 0.6) {
      vec2 grid = vec2(atan(ray.y, ray.x) * 190.0, asin(min(up, 1.0)) * 240.0);
      if (dice(ivec2(floor(grid)), 95) > 0.9975) c += vec3(0.5, 0.52, 0.6) * (uAir.y - 0.6) * (1.0 - much);
    }
    c = mix(c, uHorizon * 1.12 + 0.02, floor(much * 5.0 + 0.5) / 5.0 * 0.6);
  }
  colour = vec4(c * uDim, 1.0);
}`;

/**
 * Rain and snow. It falls straight at the street, so seen from above every streak points to one spot. No
 * data on the graphics card: each drop works out its own place from its number.
 */
export const FALL_VERTEX = `
layout(location=0) in vec2 aCorner;
uniform vec3 uEye;
uniform vec2 uZoom;
uniform float uFirst;  // see SKY
uniform mat3 uGaze;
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
vec4 seenFrom(vec3 r) {
  vec3 q = r * uGaze;
  // The same as \`lift\` in shaders.ts.
  return vec4(q.xy * uZoom, q.z * 1.00004 - 0.16, q.z);
}
// Through somebody's eyes: a box of air round their head, that stays where it is when they walk.
void around(int me, float n, int turn) {
  vec3 room = vec3(26.0, 26.0, 9.0);
  vec2 p = (fract(vec2(roll(me, turn, 2), roll(me, turn, 3)) - uEye.xy / room.xy) - 0.5) * room.xy;
  vec3 a = vec3(p, room.z * (0.6 - fract(n)));
  bool snow = uFall.w > 0.5;
  if (snow) a.xy += vec2(sin(a.z * 1.3 + float(me)), cos(a.z * 0.9 + float(me) * 1.7)) * 0.4;
  vec4 low = seenFrom(a), high = seenFrom(a + vec3(-uSlip, 1.0) * (snow ? 0.04 : 0.55));
  vFade = 0.8;
  vec2 q = uEye.xy + p - uRoom.xy;
  vec2 inside = vec2(dot(q, uRoom.zw), q.y * uRoom.z - q.x * uRoom.w);
  bool dry = inside.x > 0.0 && inside.x < uRoomSize.x && inside.y > 0.0 && inside.y < uRoomSize.y;
  if (dry || low.w < 0.6 || high.w < 0.6) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 at = mix(low, high, aCorner.y + 0.5);
  float wide = snow ? max(uFall.z, 24.0 / low.w) : uFall.z;
  gl_Position = at + vec4(aCorner.x, snow ? aCorner.y : 0.0, 0.0, 0.0) * vec4(uPixel * wide, 0.0, 0.0) * at.w;
}
void main() {
  int me = gl_InstanceID;
  float top = uEye.z * 0.78;
  float n = roll(me, 1, 1) + uFall.x;
  int turn = int(floor(n)) & 63;
  if (uFirst > 0.0) { around(me, n, turn); return; }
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
