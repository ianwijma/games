/**
 * The camera hangs straight above the map at `uEye.z` metres. A point at height z is drawn as if
 * seen from there, so tall buildings lean away from the middle of the screen by themselves.
 */
import { LOCAL_SKY, RAIL_GAP, SKIES, STACK } from "../map/index";
import { NATURE_SURFACE, SURFACE, SURFACE_COLOURS, ZONE_COLOURS } from "./art";
import { BOXES } from "./palette";
import { PATTERN } from "./solids";

/** The terrain: a texture with the height and the kind of nature for every point of its grid. */
const LAND = `
uniform highp sampler2D uLand;
uniform vec4 uLandAt;   // top left corner, metres between two points, 1 for terrain and 2 for red rock
float landHeight(vec2 p) {
  if (uLandAt.w < 0.5) return 0.0;
  ivec2 last = textureSize(uLand, 0) - 1;
  vec2 g = clamp((p - uLandAt.xy) / uLandAt.z, vec2(0.0), vec2(last) - 0.001);
  ivec2 i = ivec2(g);
  vec2 f = fract(g);
  float top = mix(texelFetch(uLand, i, 0).r, texelFetch(uLand, i + ivec2(1, 0), 0).r, f.x);
  float low = mix(texelFetch(uLand, i + ivec2(0, 1), 0).r, texelFetch(uLand, i + ivec2(1, 1), 0).r, f.x);
  return mix(top, low, f.y);
}
`;

const COMMON = `${LAND}
uniform vec3 uEye;      // x, y of the middle of the screen, and how high the camera hangs above it
uniform vec2 uZoom;     // from metres to screen, at the height of the middle
uniform float uTall;    // stretches buildings
uniform float uBase;    // how high the land lies in the middle of the screen
/** A spot at z metres above land that is this high. */
vec4 placeOn(vec2 p, float ground, float z) {
  vec2 r = p - uEye.xy;
  // A mountain beside you never reaches the camera, however close by you look.
  float g = ground - uBase, room = uEye.z * 0.55;
  g = room * g / (room + abs(g));
  float high = uEye.z - g;
  // Tops never rise above the camera: the higher, the more they are squeezed.
  float cap = high * 0.82;
  float h = cap * z / (cap + z);
  float w = high - h;
  float n = uEye.z * 0.06, f = uEye.z * 1.65;
  return vec4(r.x * uZoom.x, -r.y * uZoom.y, (f + n) / (f - n) * w - 2.0 * f * n / (f - n), w);
}
vec4 place(vec2 p, float z) { return placeOn(p, landHeight(p), z); }
`;

export const LIGHT = `${LAND}
/** Which way the land goes up, and how fast. */
vec2 slopeOf(vec2 p) {
  float d = uLandAt.z * 0.75;
  return vec2(landHeight(p + vec2(d, 0.0)) - landHeight(p - vec2(d, 0.0)), landHeight(p + vec2(0.0, d)) - landHeight(p - vec2(0.0, d))) / (2.0 * d);
}
/** Light and shade on a slope. The light comes from the top left, like the shadows say. */
float slopeLight(vec2 p, out float steep) {
  steep = 0.0;
  if (uLandAt.w < 0.5) return 1.0;
  vec2 s = slopeOf(p);
  steep = length(s);
  float l = dot(s, vec2(0.65, 0.76));
  return clamp(1.0 + (l > 0.0 ? 0.9 : 1.5) * l / (1.0 + abs(l) * 1.3), 0.4, 1.4);
}
uniform vec3 uTint;
uniform float uDark;
uniform float uMpp;     // metres per pixel at ground level
uniform float uZones;
float hash(ivec2 c, int k) {
  uint h = uint(c.x) * 0x8da6b343u ^ uint(c.y) * 0xd8163841u ^ uint(k) * 0xcb1ab31fu;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; h *= 0x27d4eb2du; h ^= h >> 14;
  return float(h >> 8) / 16777216.0;
}
// Smooth hills and dips between -1 and 1, one about every whole number.
float drift(vec2 p, int k) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i, k), hash(i + ivec2(1, 0), k), f.x), mix(hash(i + ivec2(0, 1), k), hash(i + ivec2(1, 1), k), f.x), f.y) * 2.0 - 1.0;
}
// How visible a detail of this many metres is: gone before it would flicker.
float seen(float metres) { return clamp((metres / uMpp - 0.6) / 1.4, 0.0, 1.0); }
vec3 zone(int z) {
  vec3 c[${ZONE_COLOURS.length}] = vec3[](${ZONE_COLOURS.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(",")})`).join(",")});
  return c[clamp(z, 0, ${ZONE_COLOURS.length - 1})];
}
uniform float uTime;    // seconds; 0 when nothing moves
uniform int uSky;       // the weather, a place in SKIES; -1 is what belongs to the nature there
uniform float uMuch;    // how much of it, 0 to 1
int skyAt(vec2 p) {
  if (uSky >= 0 || uLandAt.w < 0.5) return max(uSky, 0);
  int local[${LOCAL_SKY.length}] = int[](${LOCAL_SKY.join(",")});
  // The border between two climates is a ragged one, some hundreds of metres wide.
  vec2 off = vec2(drift(p / 310.0, 47), drift(p / 310.0, 48)) * 130.0 + vec2(drift(p / 45.0, 49), drift(p / 45.0, 50)) * 30.0;
  ivec2 last = textureSize(uLand, 0) - 1;
  int kind = int(texelFetch(uLand, clamp(ivec2((p + off - uLandAt.xy) / uLandAt.z + 0.5), ivec2(0), last), 0).g + 0.5);
  return kind < ${LOCAL_SKY.length} ? local[max(kind, 0)] : 0;
}
/** What the weather does to a thing. lie: how well snow stays on it. road: rain leaves puddles. */
vec3 weathered(vec3 c, vec2 p, float lie, bool road) {
  if (uSky == 0 || uMuch < 0.01) return c;
  int sky = skyAt(p);
  if (sky == ${SKIES.indexOf("snow")}) {
    float cover = lie * (0.82 + 0.3 * drift(p / 6.0, 73) + 0.16 * drift(p / 1.7, 74));
    return mix(c, vec3(0.60, 0.65, 0.74), clamp(cover, 0.0, 0.95) * uMuch);
  }
  if (sky == ${SKIES.indexOf("rain")} || sky == ${SKIES.indexOf("storm")}) {
    c *= 1.0 - 0.24 * uMuch * step(0.05, lie);
    float pool = drift(p / 7.0, 75) + 0.35 * drift(p / 2.1, 76);
    if (road && pool > 0.42) c = mix(c, vec3(0.25, 0.31, 0.44), 0.55 * uMuch * seen(1.5));
    return c;
  }
  if (sky == ${SKIES.indexOf("sandstorm")}) return mix(c, uLandAt.w > 1.5 ? vec3(0.44, 0.21, 0.12) : vec3(0.52, 0.41, 0.28), 0.34 * lie * uMuch * (0.8 + 0.5 * drift(p / 9.0, 77)));
  if (sky == ${SKIES.indexOf("ash")}) return mix(c, vec3(0.22, 0.20, 0.21), 0.6 * lie * uMuch * (0.8 + 0.4 * drift(p / 5.0, 78)));
  return c;
}
`;

const S = Object.fromEntries(Object.entries(SURFACE)) as Record<keyof typeof SURFACE, number>;

export const GROUND_VERTEX = `${COMMON}
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aInfo;  // surface, zone (255 = none), see-through, quarter metres below the city
out vec2 vPos;
flat out ivec2 vInfo;
out float vAlpha;
out float vDeep;
void main() {
  vPos = aPos;
  vInfo = ivec2(aInfo.xy + 0.5);
  vAlpha = aInfo.z / 255.0;
  vDeep = aInfo.w / 4.0;
  gl_Position = place(aPos, 0.0);
  // Below the city: the foot of a cliff or a quay lies further from the camera.
  if (vDeep > 0.0) {
    gl_Position.xy *= gl_Position.w / (gl_Position.w + vDeep * 0.7);
  }
}`;

export const GROUND_FRAGMENT = `${LIGHT}
const vec3 RED_ROCK = vec3(0.46, 0.21, 0.13);
in vec2 vPos;
flat in ivec2 vInfo;
in float vAlpha;
in float vDeep;
out vec4 colour;
void main() {
  float alpha = vAlpha;
  vec3 base[${SURFACE_COLOURS.length}] = vec3[](${SURFACE_COLOURS.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(",")})`).join(",")});
  int s = vInfo.x;
  int kind = vInfo.y;
  float steep;
  float shine = slopeLight(vPos, steep);
  float high = landHeight(vPos);
  vec3 glow = vec3(0.0);
  if (s == ${S.nature}) {
    // One kind of nature runs over into the next in loose patches, not along the squares of the grid.
    vec2 off = vec2(drift(vPos / 90.0, 41), drift(vPos / 90.0, 42)) * 1.5 + vec2(drift(vPos / 17.0, 43), drift(vPos / 17.0, 44)) * 0.5;
    ivec2 last = textureSize(uLand, 0) - 1;
    kind = int(texelFetch(uLand, clamp(ivec2(floor((vPos - uLandAt.xy) / uLandAt.z + 0.5 + off)), ivec2(0), last), 0).g + 0.5);
    int grows[${NATURE_SURFACE.length}] = int[](${NATURE_SURFACE.join(",")});
    s = grows[clamp(kind, 0, ${NATURE_SURFACE.length - 1})];
  }
  vec3 c = base[s];
  bool steepRock = false;
  if (vInfo.x == ${S.nature} && s != ${S.paddy}) {
    // Nothing holds on to a steep slope: there the bare rock shows, in the colour of the place.
    float bare = steep + drift(vPos / 23.0, 45) * 0.3;
    if (bare > (s == ${S.jungle} ? 1.5 : 0.95) && s != ${S.lava}) {
      steepRock = true;
      c = s == ${S.redsand} ? RED_ROCK : s == ${S.dunes} ? vec3(0.42, 0.31, 0.22) : base[${S.rock}];
    }
  }
  if (uLandAt.w > 1.5 && (s == ${S.rock} || steepRock)) c = RED_ROCK;
  ivec2 fine = ivec2(floor(vPos * 4.0));
  ivec2 mid = ivec2(floor(vPos / 1.5));
  ivec2 wide = ivec2(floor(vPos / 11.0));
  float n = (hash(fine, 1) - 0.5) * seen(0.25) * 0.10
          + (hash(mid, 2) - 0.5) * seen(1.5) * 0.12
          + (hash(wide, 3) - 0.5) * seen(11.0) * 0.12;
  if (steepRock) {
    // Layers that follow the height, with loose stones.
    n = n * 2.0 + (mod(floor(high / 5.0 + drift(vPos / 31.0, 46) * 2.0), 2.0) - 0.5) * 0.16 * seen(4.0)
      + (hash(ivec2(floor(vPos / 2.4)), 13) - 0.5) * 0.4 * seen(1.6);
  } else if (s == ${S.jungle} || s == ${S.needles}) {
    // Crowns against each other, also from far away.
    float big = hash(ivec2(floor(vPos / 11.0)), 51), small = hash(ivec2(floor(vPos / 5.0)), 52);
    n = n * 2.0 + (big - 0.5) * 0.5 * max(seen(8.0), 0.3) + (small - 0.5) * 0.4 * seen(4.0) + drift(vPos / 130.0, 53) * 0.3;
  } else if (s == ${S.savanna} || s == ${S.scrub} || s == ${S.tundra}) {
    float patch_ = drift(vPos / 34.0, 54);
    vec3 other = s == ${S.savanna} ? vec3(0.38, 0.37, 0.18) : s == ${S.scrub} ? vec3(0.46, 0.33, 0.21) : vec3(0.40, 0.38, 0.36);
    c = mix(c, other, smoothstep(0.05, 0.45, patch_));
    n = n * 2.0 + (hash(ivec2(floor(vPos / 7.0)), 55) > 0.8 ? -0.22 : 0.0) * seen(5.0);
  } else if (s == ${S.dunes} || s == ${S.redsand}) {
    // Dunes: long bent ridges with a light and a dark side, and ripples up close.
    bool sand_ = s == ${S.dunes};
    float bend_ = drift(vPos / 420.0, 56) * 1.1 + drift(vPos / 110.0, 57) * 0.22;
    float ridge = fract((vPos.x * 0.35 + vPos.y) / (sand_ ? 120.0 : 210.0) + bend_);
    n += (ridge < 0.62 ? ridge * 0.34 : -0.24) * (sand_ ? 0.9 : 0.4) * (0.25 + 0.75 * seen(9.0));
    n += (mod(floor((vPos.y + 2.0 * sin(vPos.x * 0.15)) / 1.0), 3.0) < 1.0 ? -0.06 : 0.02) * seen(1.0);
    if (s == ${S.redsand}) c = mix(c, vec3(0.46, 0.26, 0.15), smoothstep(0.1, 0.5, drift(vPos / 120.0, 58)));
  } else if (s == ${S.salt}) {
    // Cracked plates with raised edges.
    vec2 q = vPos / 9.0 + vec2(drift(vPos / 12.0, 59), drift(vPos / 12.0, 60)) * 0.7;
    vec2 f = abs(fract(q) - 0.5);
    n = n * 0.6 + (max(f.x, f.y) > 0.46 ? 0.16 : (hash(ivec2(floor(q)), 61) - 0.5) * 0.08) * seen(1.2);
  } else if (s == ${S.snow}) {
    n = n * 0.7 + drift(vPos / 60.0, 62) * 0.1;
    if (steep > 0.7) c = mix(c, vec3(0.42, 0.48, 0.60), 0.5);
  } else if (s == ${S.lava}) {
    // Ropes of cold lava. High up, some of it still glows in the cracks.
    float flow = drift(vPos / vec2(46.0, 30.0), 63) + drift(vPos / 13.0, 64) * 0.45;
    n = n * 2.0 + (mod(floor(flow * 9.0), 2.0) - 0.5) * 0.3 * seen(3.0);
    c = mix(c, vec3(0.24, 0.17, 0.15), smoothstep(0.1, 0.6, drift(vPos / 210.0, 65)));
    float hot = smoothstep(0.42, 0.6, drift(vPos / 170.0, 66));
    if (abs(flow) < 0.035 + 0.02 * hot && hot > 0.02) { c = vec3(0.95, 0.36, 0.10); glow = c * hot * (0.35 + 0.65 * uDark); n = 0.0; }
  } else if (s == ${S.paddy}) {
    // Terraces: every field lies level, with a dike round it and the sky in its water.
    float level = uLandAt.w > 0.5 ? high / 3.0 : 0.0;
    vec2 q = vPos / vec2(38.0, 26.0) + vec2(drift(vPos / 90.0, 67), drift(vPos / 90.0, 68)) * 0.8;
    vec2 f = abs(fract(q) - 0.5);
    ivec2 field_ = ivec2(floor(q)) + ivec2(int(floor(level)) * 7, 0);
    float edge = max(fract(level) < 0.12 && steep > 0.03 ? 1.0 : 0.0, max(f.x, f.y) > 0.47 ? 1.0 : 0.0);
    float wet = hash(field_, 69);
    c = wet > 0.62 ? vec3(0.24, 0.37, 0.44) : wet > 0.3 ? c : vec3(0.44, 0.48, 0.19);
    c = mix(c, vec3(0.25, 0.20, 0.13), edge * seen(1.6));
    n = n * 1.3 + (wet > 0.62 ? 0.0 : (fract(vPos.x / 1.4) < 0.4 ? -0.12 : 0.03) * seen(0.7));
  } else if (s == ${S.rows}) {
    // Rows of the same plant, with red earth between them.
    if (fract((vPos.x * 0.9 + vPos.y * 0.42) / 8.0) < 0.3) c = mix(c, vec3(0.34, 0.20, 0.13), 0.8 * seen(4.0));
    n = n * 1.8 + (hash(ivec2(floor(vPos / 4.0)), 70) - 0.5) * 0.3 * seen(3.0);
  } else if (s == ${S.sea} || s == ${S.shallow} || s == ${S.basin} || s == ${S.rapids}) {
    ivec2 wave = ivec2(floor(vPos / vec2(7.0, 2.0)));
    n = (hash(wave, 4) > 0.93 ? 0.35 : 0.0) * seen(2.0) + (hash(ivec2(floor(vPos / 60.0)), 5) - 0.5) * 0.10;
  } else if (s == ${S.river}) {
    n = drift(vPos / 9.0, 23) * 0.12;
  } else if (s == ${S.park} || s == ${S.field} || s == ${S.lawn} || s == ${S.grass}) {
    // Tufts up close, and darker clumps so a park reads as trees from far away.
    n = n * 1.8 + (hash(ivec2(floor(vPos / 26.0)), 6) - 0.5) * (s == ${S.lawn} || s == ${S.grass} ? 0.10 : 0.34);
    if (s == ${S.field}) n += (mod(floor((vPos.x + vPos.y * 0.3) / 3.0), 2.0) - 0.5) * 0.14 * seen(3.0);
  } else if (s == ${S.wood}) {
    // Leaves and moss under the trees.
    n = n * 2.6 + (hash(ivec2(floor(vPos / 9.0)), 6) - 0.5) * 0.4;
  } else if (s == ${S.meadow} || s == ${S.dirt}) {
    n *= 1.7;
  } else if (s == ${S.flowers}) {
    float bloom = hash(ivec2(floor(vPos / 0.75)), 8);
    vec3 petal = bloom > 0.86 ? vec3(0.80, 0.30, 0.42) : bloom > 0.72 ? vec3(0.86, 0.66, 0.30) : bloom > 0.6 ? vec3(0.62, 0.48, 0.80) : c;
    c = mix(mix(c, vec3(0.5, 0.36, 0.34), 0.5), petal, seen(0.75));
  } else if (s == ${S.pavement} || s == ${S.plaza} || s == ${S.quay} || s == ${S.path} || s == ${S.alley}) {
    float tile = s == ${S.alley} ? 1.0 : s == ${S.pavement} || s == ${S.path} ? 1.5 : 3.0;
    vec2 g = fract(vPos / tile);
    if (g.x < 0.25 / tile || g.y < 0.25 / tile) n -= 0.16 * seen(0.25);
  } else if (s == ${S.asphalt} || s == ${S.yard} || s == ${S.lot}) {
    if (hash(ivec2(floor(vPos / vec2(0.5, 3.0))), 7) > 0.985) n -= 0.22 * seen(0.5);
  } else if (s == ${S.sand}) {
    // Ripples, and here and there a shell.
    n += (mod(floor((vPos.y + 1.5 * sin(vPos.x * 0.21)) / 0.75), 3.0) < 1.0 ? -0.07 : 0.02) * seen(0.75);
    if (hash(fine, 9) > 0.997) n += 0.35 * seen(0.25);
  } else if (s == ${S.planks}) {
    if (fract(vPos.x / 0.75) < 0.2) n -= 0.28 * seen(0.4);
    n += (hash(ivec2(floor(vPos.x / 0.75), floor(vPos.y / 4.0)), 7) - 0.5) * 0.24 * seen(0.75);
  } else if (s == ${S.hedge}) {
    n = n * 3.4 + (hash(ivec2(floor(vPos / 0.5)), 6) - 0.4) * 0.5 * seen(0.5);
  } else if (s == ${S.wheat} || s == ${S.crops} || s == ${S.soil}) {
    // Rows. Between the plants you see the earth.
    float row = fract((vPos.x + vPos.y * 0.3) / 1.6);
    if (row < 0.36) c = mix(c, vec3(0.27, 0.20, 0.15), (s == ${S.crops} ? 0.75 : 0.35) * seen(0.6));
    n = n * 1.5 + (hash(ivec2(floor(vPos / 14.0)), 6) - 0.5) * 0.12;
  } else if (s == ${S.foam}) {
    // White water in loose flecks, thicker against the shore.
    float fleck = hash(ivec2(floor(vPos / 0.5)) + int(uTime * 7.0) * 31, 11) * 0.45 + hash(ivec2(floor(vPos / vec2(2.5, 1.5))), 12) * 0.55;
    alpha = fleck < vAlpha * 0.95 ? 0.35 + 0.5 * vAlpha : 0.0;
    alpha = mix(vAlpha * 0.4, alpha, seen(0.8));
  } else if (s == ${S.rock} || s == ${S.cliff}) {
    // Boulders: light on top, dark in the cracks. A cliff has layers as well.
    float big = hash(ivec2(floor(vPos / 2.4)), 13), small = hash(ivec2(floor(vPos / 0.9)), 14);
    n += (big - 0.5) * 0.5 * seen(1.6) + (small - 0.5) * 0.42 * seen(0.7);
    if (small < 0.13) n -= 0.3 * seen(0.7);
    if (s == ${S.cliff}) n += (mod(floor(vDeep / 1.7), 2.0) - 0.5) * 0.2 * seen(1.2);
    n -= clamp(vDeep / 26.0, 0.0, 1.0) * 0.34;
  } else if (s == ${S.wall}) {
    n += (mod(floor(vPos.x + vPos.y), 6.0) < 1.0 ? -0.25 : 0.0) * seen(0.8);
  } else if (s == ${S.mud}) {
    // Wet mud with little streams in it.
    float vein = hash(ivec2(floor(vPos / vec2(3.0, 1.0))), 15);
    if (vein > 0.86) c = mix(c, base[${S.shallow}], 0.55 * seen(1.0));
    n *= 1.6;
  } else if (s == ${S.reeds}) {
    n = n * 2.2 + (hash(ivec2(floor(vPos / vec2(0.5, 1.5))), 16) - 0.5) * 0.4 * seen(0.5);
    // Tufts in rings, and pools that hang together because two sizes of pool overlap.
    float pool = hash(ivec2(floor(vPos / vec2(13.0, 8.0))), 17) * 0.5 + hash(ivec2(floor(vPos / vec2(3.0, 1.5))), 18) * 0.5;
    if (pool > 0.76) c = mix(c, base[${S.shallow}], 0.75);
    else if (pool < 0.22) c = mix(c, vec3(0.20, 0.29, 0.17), 0.7);
  }
  c *= 1.0 + n;
  // Water lies level, whatever the land under it does.
  bool water = s == ${S.sea} || s == ${S.shallow} || s == ${S.basin} || s == ${S.shade} || s == ${S.river} || s == ${S.foam} || s == ${S.rapids};
  if (uLandAt.w > 0.5 && (s == ${S.river} || (s == ${S.rapids} && steep > 0.45))) {
    // It runs down the slope: flecks where it is gentle, white streaks where it falls.
    vec2 cell = floor(vPos / 16.0) * 16.0 + 8.0;
    vec2 g = slopeOf(cell);
    float down = length(g);
    vec2 way = down > 0.004 ? -g / down : vec2(0.8, 0.6);
    vec2 q = vPos - cell;
    // The heights of the real world wobble, so a pond only counts as a fall when it is really steep.
    float white = s == ${S.river} ? smoothstep(0.2, 0.85, steep) : smoothstep(0.45, 1.0, steep);
    float along = dot(q, way) - uTime * (1.6 + 15.0 * white), across = dot(q, vec2(-way.y, way.x));
    ivec2 here = ivec2(cell) * 7;
    float fleck = hash(ivec2(floor(across / 0.75), floor(along / mix(2.0, 6.0, white))) + here, 24);
    float line = hash(ivec2(int(floor(across / 1.6)), here.x + here.y), 25);
    c = mix(c, vec3(0.66, 0.76, 0.84) * (0.8 + 0.3 * line), fleck < mix(0.05, 0.92, white) ? mix(0.35 * seen(0.75), 0.92, white) : white * 0.35);
  }
  bool asphalt = s == ${S.asphalt} || s == ${S.lot} || s == ${S.yard} || s == ${S.alley};
  if (!water) c = weathered(c, vPos, steepRock || s == ${S.cliff} ? 0.3 : asphalt ? 0.5 : 1.0, asphalt || s == ${S.pavement} || s == ${S.plaza});
  if (kind < 200) c = mix(c, zone(kind), uZones);
  colour = vec4(c * uTint * (water ? 1.0 : shine) + glow, alpha);
}`;

/** A sports field, lying flat, with its own lines. */
export const FIELD_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;     // x, y, direction
layout(location=2) in vec3 iSize;    // width, depth, sport
out vec2 vAt;                        // metres from the middle
flat out vec3 vSize;
flat out float vDice;
void main() {
  vec2 l = aCorner * iSize.xy;
  vAt = l;
  vSize = iSize;
  vDice = fract(iPos.x * 0.137 + iPos.y * 0.291);
  gl_Position = place(iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z), 0.0);
}`;

export const FIELD_FRAGMENT = `${LIGHT}
uniform float uFar;                  // 1 when small things are not drawn
in vec2 vAt;
flat in vec3 vSize;
flat in float vDice;
out vec4 colour;
float ink = 0.0;
// A line where d is 0. It never gets thinner than a pixel, but fades from far away.
void draw(float d) { if (abs(d) < max(0.14, uMpp * 0.5)) ink = max(ink, seen(0.35)); }
// The edge of a box with its middle at m and half sizes h.
void box(vec2 m, vec2 h) {
  vec2 q = abs(vAt - m);
  if (q.x < h.x + 0.2 && q.y < h.y + 0.2) { draw(q.x - h.x); draw(q.y - h.y); }
}
void main() {
  vec2 h = vSize.xy * 0.5;
  float n = (hash(ivec2(floor(vAt * 4.0)), 21) - 0.5) * 0.12 * seen(0.25);
  vec3 c;
  vec2 p = vec2(abs(vAt.x), vAt.y);
  if (vSize.z < 0.5) {
    // Football: mowing stripes, halves, circle and penalty boxes.
    float s = vSize.x / 104.0;
    c = vec3(0.22, 0.40, 0.22) * (mod(floor((vAt.x + h.x) / (vSize.x / 14.0)), 2.0) < 1.0 ? 1.1 : 0.92);
    box(vec2(0.0), h - 0.2);
    draw(vAt.x);
    draw(length(vAt) - 9.15 * s);
    if (length(vAt) < 0.4) ink = seen(0.5);
    float side = sign(vAt.x);
    box(vec2(side * (h.x - 8.35 * s), 0.0), vec2(8.25 * s, 20.0 * s));
    box(vec2(side * (h.x - 2.85 * s), 0.0), vec2(2.75 * s, 9.2 * s));
    if (p.x > h.x - 0.5 && abs(vAt.y) < 3.7) ink = 1.0;
  } else if (vSize.z < 1.5) {
    // Baseball: home plate in a corner, a sandy infield and the bases.
    float s = vSize.x / 98.0;
    vec2 q = (vAt + h) / s - 7.0;
    float r = length(q);
    c = vec3(0.21, 0.38, 0.21) * (mod(floor(r / 7.0), 2.0) < 1.0 ? 1.08 : 0.94);
    vec3 sand = vec3(0.52, 0.36, 0.24);
    if (min(q.x, q.y) < -3.0 || r > 88.0) c = vec3(0.24, 0.36, 0.20);
    else {
      if (r > 83.0) c = sand;
      if (length(q - 13.0) < 29.0 && !(q.x > 3.0 && q.y > 3.0 && q.x < 24.4 && q.y < 24.4)) c = sand;
      if (length(q - 13.0) < 2.7) c = sand;
      if (r < 84.0 && (q.x > 0.0 || q.y > 0.0)) { draw(q.x * s); draw(q.y * s); }
    }
    for (int i = 0; i < 4; i++) {
      vec2 b = vec2(i == 1 || i == 2 ? 27.4 : 0.0, i > 1 ? 27.4 : 0.0);
      if (max(abs(q.x - b.x), abs(q.y - b.y)) < 0.7) ink = 1.0;
    }
  } else if (vSize.z > 8.5) {
    // Containers from far away: a colour per place, and here and there none.
    if (uFar < 0.5) discard;
    vec2 q = (vAt + h) / vec2(${STACK.long}, ${STACK.wide});
    ivec2 cell = ivec2(floor(q)) + ivec2(floor(vSize.x * 7.0 + vDice * 991.0), 0);
    if (int(floor(q.x)) % 7 == 6 || hash(cell, 31) > 0.5 + vDice * 0.45) discard;
    vec3 boxes[${BOXES.length}] = vec3[](${BOXES.map((b) => `vec3(${b.map((v) => (v / 255).toFixed(3)).join(",")})`).join(",")});
    c = boxes[int(hash(cell, 32) * ${BOXES.length - 0.01})];
    if (fract(q.x) > 0.95) c *= 0.4;
    c = mix(vec3(0.40, 0.36, 0.38), c, 0.35 + 0.65 * seen(${STACK.wide}));
    n = 0.0;
  } else if (vSize.z > 7.5) {
    // A running track: six lanes round a field, with straights and two half circles.
    float r = h.y;
    vec2 q = vec2(max(p.x - (h.x - r), 0.0), vAt.y);
    float d = r - length(q);
    if (d < 0.0 || d > 7.4) discard;
    c = vec3(0.50, 0.24, 0.20);
    draw(abs(mod(d + 0.6, 1.2) - 0.6) + (d < 0.3 || d > 7.0 ? 9.0 : 0.0));
    if (abs(vAt.x) < 0.3 && vAt.y > 0.0) ink = 1.0;
  } else if (vSize.z > 6.5) {
    // The strip where the cranes ride: two rails, lanes, and hatching at the water.
    c = vec3(${(SURFACE_COLOURS[S.quay] ?? []).map((v) => (v * 0.92).toFixed(3)).join(",")});
    float in_ = vAt.y + h.y;
    if (abs(in_ - 3.0) < 0.35 || abs(in_ - 19.0) < 0.35) c = vec3(0.13, 0.12, 0.16);
    if (in_ < 1.6 && mod(vAt.x + in_, 2.4) < 1.2) c = mix(c, vec3(0.86, 0.64, 0.24), 0.8 * seen(0.8));
    if (abs(in_ - 24.5) < 0.16 || abs(in_ - 29.0) < 0.16) c = mix(c, vec3(0.86, 0.64, 0.24), seen(0.3));
    if (abs(in_ - 11.0) < 0.16 && mod(vAt.x, 6.0) < 3.0) c = mix(c, vec3(0.8), 0.7 * seen(0.3));
  } else if (vSize.z > 5.5) {
    // Railway tracks: sleepers and two rails each, ${RAIL_GAP} metres apart.
    c = vec3(${(SURFACE_COLOURS[S.ballast] ?? []).map((v) => v.toFixed(3)).join(",")});
    float t = abs(mod(vAt.y + h.y, ${RAIL_GAP}.0) - ${RAIL_GAP / 2});
    if (t < 1.35 && mod(vAt.x, 0.9) < 0.38) c = mix(c, vec3(0.24, 0.18, 0.16), 0.85 * seen(0.4));
    if (abs(t - 0.78) < max(0.11, uMpp * 0.4)) c = mix(c, vec3(0.62, 0.58, 0.62), 0.9 * seen(0.16) + 0.1);
  } else if (vSize.z > 4.5) {
    // A car park: rows of places on both sides of a lane, as deep as in PARKING.
    c = vec3(${(SURFACE_COLOURS[S.lot] ?? []).map((v) => v.toFixed(3)).join(",")});
    vec2 q = vAt + h;
    float row = mod(q.y, 16.0);
    if (row < 5.0 || row > 11.0) draw(mod(q.x + 1.35, 2.7) - 1.35);
  } else if (vSize.z > 3.5) {
    // Tennis: a green edge, a blue court.
    c = vec3(0.20, 0.36, 0.27);
    if (p.x < 11.9 && abs(vAt.y) < 5.5) c = vec3(0.22, 0.33, 0.52);
    box(vec2(0.0), vec2(11.9, 5.5));
    box(vec2(0.0), vec2(11.9, 4.1));
    if (p.x < 6.4 && abs(vAt.y) < 4.1) { draw(p.x - 6.3); draw(vAt.y); }
    if (abs(vAt.y) < 6.4) draw(vAt.x);
  } else if (vSize.z > 2.5) {
    // Volleyball: ropes in the sand and a net.
    c = vec3(${(SURFACE_COLOURS[S.sand] ?? []).map((v) => (v * 1.08).toFixed(3)).join(",")});
    box(vec2(0.0), h - 0.3);
    if (abs(vAt.x) < 0.3) { c = vec3(0.86, 0.84, 0.88) * (mod(floor(vAt.y * 2.0), 2.0) < 1.0 ? 1.0 : 0.7); ink = 0.0; }
  } else {
    // Basketball: a coloured court with keys and three-point lines.
    c = vec3(0.50, 0.27, 0.24);
    float side = sign(vAt.x);
    vec2 hoop = vec2(side * (h.x - 1.6), 0.0);
    if (p.x > h.x - 5.8 && abs(vAt.y) < 2.45) c = vec3(0.24, 0.27, 0.46);
    box(vec2(0.0), h - 0.15);
    draw(vAt.x);
    draw(length(vAt) - 1.8);
    draw(length(vAt - hoop) - 6.7);
    box(vec2(side * (h.x - 2.9), 0.0), vec2(2.9, 2.45));
    if (length(vAt - hoop) < 0.55) { c = vec3(0.95, 0.50, 0.20); ink = 0.0; }
  }
  c = mix(c * (1.0 + n), vec3(0.82, 0.80, 0.84), ink * 0.85);
  colour = vec4(c * uTint, 1.0);
}`;

/** Half a road: from the kerb of one block to the middle line. The block opposite draws the rest. */
export const ROAD_VERTEX = `${COMMON}
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aAt;    // along, across from the kerb, length of the edge, half the width
layout(location=2) in float aRun;  // metres along the whole road, for the dashes
layout(location=3) in vec4 aInfo;  // road class, corner at the start, corner at the end, draws the middle line
out vec4 vAt;
out float vRun;
flat out ivec4 vInfo;
void main() {
  vAt = aAt;
  vRun = aRun;
  vInfo = ivec4(aInfo + 0.5);
  gl_Position = place(aPos, 0.0);
}`;

export const ROAD_FRAGMENT = `${LIGHT}
in vec4 vAt;
in float vRun;
flat in ivec4 vInfo;
out vec4 colour;
void main() {
  float along = vAt.x, across = vAt.y, len = vAt.z, half_ = vAt.w;
  // The block across the road leaves the middle to this one, or the other way round.
  float mid = vInfo.w == 1 ? abs(half_ - across) : max(half_ - across, 1.0);
  float a = 0.0;
  vec3 c = vec3(0.62, 0.55, 0.60);
  float fromCorner = min(vInfo.y == 1 ? along : 1e6, vInfo.z == 1 ? len - along : 1e6);
  bool open_ = fromCorner > 6.0;
  float dash = step(mod(vRun, 9.0), 4.0);
  if (vInfo.x == 1) {
    // Highway: solid edge, yellow middle, dashed lanes.
    c = vec3(0.95, 0.70, 0.30);
    if (mid < 0.45) a = 1.0 * seen(0.6);
    else if (across > 0.6 && across < 0.9) { a = 0.8 * seen(0.3); c = vec3(0.75); }
    else if (half_ > 7.0 && abs(mod(mid - 0.5, 3.6)) < 0.2 && across > 2.0) { a = dash * 0.6 * seen(0.25); c = vec3(0.75); }
  } else {
    if (open_ && mid < 0.22) { a = (vInfo.x == 4 ? dash : 1.0) * 0.75 * seen(0.25); c = vInfo.x == 4 ? c : vec3(0.88, 0.62, 0.30); }
    else if (open_ && half_ > 7.0 && abs(mid - 3.6) < 0.14) a = dash * 0.6 * seen(0.25);
    // Zebra crossing at a corner.
    else if (fromCorner > 1.2 && fromCorner < 4.4 && across > 0.4 && mod(across, 1.3) < 0.7 && len > 30.0) a = 0.75 * seen(0.6);
    if (across < 0.25) { a = 0.55 * seen(0.25); c = vec3(0.08, 0.06, 0.12); }
  }
  // From far away a road is a lighter line, so the main roads stand out.
  if (vInfo.x < 4) {
    float far = 1.0 - seen(3.0);
    vec3 line = vInfo.x == 1 ? vec3(0.95, 0.68, 0.28) : vInfo.x == 2 ? vec3(0.62, 0.50, 0.52) : vec3(0.40, 0.33, 0.46);
    if (far > a) { a = far * (vInfo.x == 3 ? 0.7 : 0.95); c = line; }
  }
  if (a < 0.02) discard;
  colour = vec4(c * uTint * (0.9 + 0.1 * uDark), a);
}`;

const BOX_INPUT = `
layout(location=0) in vec3 aCorner;  // left/right and front/back from -0.5 to 0.5; 0 floor, 1 top, 2 ridge
layout(location=1) in vec3 aFace;    // which way it looks (x, y); 0 wall, 1 roof
`;

const BUILDING_INPUT = `${BOX_INPUT}
layout(location=2) in vec4 iPos;     // x, y, direction of the front
layout(location=3) in vec4 iSize;    // width, depth, from height, to height
layout(location=4) in vec4 iMore;    // ridge, dice, design + 64 * skin, shop + 8 if turned + 16 * zone
uniform float uGrow;
float heightOf() {
  float z = aCorner.z < 0.5 ? iSize.z : iSize.w + (aCorner.z > 1.5 ? iMore.x : 0.0);
  return z * uGrow * uTall;
}
vec2 spot() {
  vec2 l = aCorner.xy * iSize.xy;
  return iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z);
}
`;

export const BUILDING_VERTEX = `${COMMON}${BUILDING_INPUT}
out vec3 vAt;        // walls: metres along, metres up. Roofs: metres from the middle
flat out vec3 vFace;
flat out vec4 vSize; // width of this side, depth, height, how dark this side is
flat out vec4 vMore;
out vec2 vSpot;
void main() {
  vec2 l = aCorner.xy * iSize.xy;
  vSpot = spot();
  float z = heightOf();
  bool side = abs(aFace.x) > 0.5;
  vFace = aFace;
  vMore = iMore;
  float across = side ? iSize.y : iSize.x;
  if (aFace.z < 0.5) vAt = vec3((side ? l.y : l.x) + across * 0.5, z / max(uTall, 0.01), 0.0);
  else vAt = vec3(l, aCorner.z);
  vec2 look = vec2(aFace.x * iPos.z - aFace.y * iPos.w, aFace.x * iPos.w + aFace.y * iPos.z);
  float light = 0.80 - 0.22 * look.x - 0.14 * look.y;
  vSize = vec4(aFace.z < 0.5 ? across : iSize.x, iSize.y, iSize.w, light);
  // A roof is level, but the walls go down to the slope it stands on.
  bool foot = aCorner.z < 0.5 && iSize.z < 0.1;
  gl_Position = placeOn(spot(), landHeight(foot ? spot() : iPos.xy), z);
}`;

export const BUILDING_FRAGMENT = `${LIGHT}
uniform float uLit;
uniform sampler2D uLooks;  // a row per design: see looksTexture
in vec3 vAt;
flat in vec3 vFace;
flat in vec4 vSize;
flat in vec4 vMore;
in vec2 vSpot;
out vec4 colour;
void main() {
  int code = int(vMore.z + 0.5);
  int look = code & 63;
  int skin = code >> 6;
  int more = int(vMore.w + 0.5);
  bool front = (more & 8) == 8 ? vFace.x < -0.5 : vFace.y < -0.5;
  vec4 WALL = texelFetch(uLooks, ivec2(0, look), 0);
  vec3 TRIM = texelFetch(uLooks, ivec2(1, look), 0).rgb;
  float dice = vMore.y;
  int id = int(dice * 65535.0);
  vec3 c;
  vec3 glow = vec3(0.0);
  if (skin == 4) {
    // Glass in a frame, with light behind it.
    vec2 pane = vFace.z < 0.5 ? vAt.xy / vec2(1.6, 1.4) : vAt.xy / vec2(1.6, 1.2);
    vec2 f = fract(pane);
    float warm = hash(ivec2(floor(pane)), id);
    c = mix(vec3(0.20, 0.31, 0.35), vec3(0.28, 0.40, 0.41), warm);
    if (vFace.z > 0.5) c *= vAt.y < 0.0 ? 1.15 : 0.85; else c *= vSize.w * 0.95;
    glow = vec3(0.30, 0.25, 0.10) * (0.4 + 0.6 * warm) * uDark * min(1.0, uLit * 1.8);
    if (f.x < 0.14 || f.y < 0.12) { float s = seen(0.3); c = mix(c, TRIM * 0.8, s); glow *= 1.0 - s; }
  } else if (skin == 3) {
    // An awning: stripes in the colour of the shop, lit from below when it is open.
    float unit = floor(vAt.x / 9.0);
    vec3 cloth = hash(ivec2(unit, 3), id) > 0.6 ? vec3(0.95, 0.30, 0.62) : hash(ivec2(unit, 4), id) > 0.5 ? vec3(0.30, 0.74, 0.84) : vec3(0.95, 0.62, 0.24);
    bool open_ = hash(ivec2(unit, 5), id) < 0.8;
    if (fract(vAt.x / 9.0) < 0.05) discard;
    float stripe = mod(floor(vAt.x), 2.0) < 1.0 ? 1.0 : mix(1.0, 0.72, seen(1.0));
    c = cloth * stripe * (open_ ? 0.72 : 0.36);
    glow = open_ ? c * 0.6 * uDark : vec3(0.0);
  } else if (vFace.z < 0.5) {
    vec4 rule = texelFetch(uLooks, ivec2(5, look), 0);
    c = skin == 0 ? WALL.rgb * (0.86 + 0.3 * fract(dice * 7.0)) : skin == 1 ? vec3(0.42, 0.38, 0.44) : vec3(0.17, 0.15, 0.2);
    vec2 p = floor(vAt.xy * 4.0) / 4.0;
    c *= 0.94 + 0.12 * mix(0.5, hash(ivec2(p * 4.0), id), seen(0.25));
    float up = vAt.y;
    // Shop windows only on a street: the front, and the side of a building on a corner.
    int streets = (more & 7) - 1;
    bool onStreet = front || (vFace.x < -0.5 && (streets & 1) == 1) || (vFace.x > 0.5 && (streets & 2) == 2);
    bool shop = streets >= 0 && onStreet && up < 5.0;
    if (skin == 0 && shop) {
      // A bright shop front with a coloured awning, and a door in the middle of the front.
      float unit = floor(vAt.x / 9.0);
      vec3 awning = hash(ivec2(unit, 3), id) > 0.6 ? vec3(0.95, 0.30, 0.62) : hash(ivec2(unit, 4), id) > 0.5 ? vec3(0.30, 0.78, 0.86) : vec3(0.95, 0.62, 0.24);
      bool open_ = hash(ivec2(unit, 5), id) < 0.8;
      bool gap = fract(vAt.x / 9.0) < 0.06;
      if (up > 3.4) { c = awning * (mod(floor(vAt.x), 2.0) < 1.0 ? 0.62 : 0.46); glow = open_ ? c * 0.6 * uDark : vec3(0.0); }
      else if (!gap && up > 0.4) { c = vec3(0.25, 0.2, 0.26); if (open_) { c = vec3(0.98, 0.72, 0.36); glow = c * 0.75 * uDark; } }
    } else if (skin == 0 && rule.x > 0.0) {
      vec2 bay = vec2(vAt.x / rule.x, up / rule.z);
      ivec2 cell = ivec2(floor(bay));
      vec2 f = fract(bay);
      float rows = floor(vSize.z / rule.z + 0.01);
      float edge = (1.0 - rule.y) * 0.5;
      bool inside = f.x > edge && f.x < 1.0 - edge && f.y > 0.26 && f.y < 0.78 && float(cell.y) < rows && bay.x < floor(vSize.x / rule.x + 0.001) ;
      float side = vFace.x * 3.0 + vFace.y;
      bool lit = hash(cell + ivec2(side * 41.0, 0), id) < uLit * rule.w;
      vec3 warm = mix(vec3(0.96, 0.66, 0.30), vec3(0.98, 0.84, 0.56), hash(cell, id + 9));
      float s = seen(rule.x * 0.35);
      if (inside) {
        vec3 w = lit ? warm : c * 0.42 + vec3(0.02, 0.03, 0.08);
        c = mix(mix(c, warm, uLit * 0.18), w, s);
        glow = lit ? warm * 0.55 * uDark * s : vec3(0.0);
      }
      // A door at street level, so it can open later.
      if (front && up < 2.6 && abs(vAt.x - vSize.x * 0.5) < 1.1) { c = TRIM * 0.5; glow = vec3(0.0); }
    }
    c *= vSize.w * (0.72 + 0.28 * clamp(up / 9.0, 0.0, 1.0));
  } else {
    int pick = int(fract(dice * 13.0) * 3.0);
    c = skin == 0 ? texelFetch(uLooks, ivec2(2 + pick, look), 0).rgb * (0.88 + 0.26 * fract(dice * 29.0)) : skin == 1 ? vec3(0.46, 0.42, 0.48) : vec3(0.24, 0.2, 0.26);
    vec2 half_ = vec2(vSize.x, vSize.y) * 0.5;
    vec2 rim = half_ - abs(vAt.xy);
    vec2 px = floor(vAt.xy * 4.0) / 4.0;
    c *= 1.0 + (hash(ivec2(px * 4.0), id) - 0.5) * 0.14 * seen(0.25) + (hash(ivec2(floor(vAt.xy / 2.0)), id) - 0.5) * 0.12 * seen(2.0);
    float kind = WALL.a;
    if (vMore.x > 0.0) {
      // Pitched roof: one half catches the light, and rows of tiles run along it.
      c *= vAt.y < 0.0 ? 1.12 : 0.80;
      if (kind > 1.5 && kind < 3.5) c *= mod(floor(vAt.x / 0.75), 3.0) < 1.0 ? mix(1.0, 0.82, seen(0.75)) : 1.0;
      else c *= mod(floor(vAt.y * 2.0), 2.0) < 1.0 ? mix(1.0, 0.86, seen(0.5)) : 1.0;
      if (abs(vAt.y) < 0.3) c *= mix(1.0, 1.35, seen(0.6));
    } else {
      float r = min(rim.x, rim.y);
      if (r < 0.8) c = mix(c, TRIM * 0.85, seen(0.8));
      else if (r < 1.3) c *= mix(1.0, 0.6, seen(0.5));
      else if (skin == 0 && kind > 4.5 && r > 2.0) {
        // A roof garden: lawns with a path in between, and flower beds.
        vec2 g = fract(vAt.xy / vec2(9.0, 8.0));
        if (g.x > 0.18 && g.y > 0.18) {
          float leaf = hash(ivec2(floor(vAt.xy * 2.0)), id);
          c = mix(c, vec3(0.20, 0.33, 0.20) * (0.8 + 0.4 * leaf), 0.9);
          if (hash(ivec2(floor(vAt.xy / vec2(9.0, 8.0))), id + 4) > 0.6 && leaf > 0.7) c = mix(c, vec3(0.78, 0.44, 0.46), seen(0.5));
        }
      } else if (skin == 0 && kind > 3.5 && r > 1.6) {
        // Parking places on the roof, some of them taken.
        vec2 q = vAt.xy + half_;
        float row = mod(q.y - 2.0, 16.0);
        bool place_ = row < 5.0 || row > 11.0;
        vec2 cell = vec2(floor((q.x - 1.5) / 2.7), floor((q.y - 2.0) / 8.0));
        vec2 f = vec2(fract((q.x - 1.5) / 2.7) * 2.7 - 1.35, (row < 5.0 ? row - 2.5 : row - 13.5));
        if (place_ && r > 2.4) {
          if (abs(abs(f.x) - 1.35) < 0.14) c = mix(c, vec3(0.72, 0.70, 0.76), seen(0.3) * 0.8);
          else if (hash(ivec2(cell), id + 6) > 0.45 && abs(f.x) < 0.95 && abs(f.y) < 2.1) {
            float tone = hash(ivec2(cell), id + 7);
            vec3 paint = tone > 0.75 ? vec3(0.62, 0.22, 0.24) : tone > 0.5 ? vec3(0.26, 0.38, 0.56) : tone > 0.25 ? vec3(0.62, 0.60, 0.62) : vec3(0.30, 0.42, 0.36);
            c = mix(c, abs(f.y) > 0.7 && abs(f.y) < 1.3 ? vec3(0.09, 0.11, 0.17) : paint, seen(1.2));
          }
        }
      } else if (skin == 0 && r > 2.5) {
        // Vents and hatches, one here and there.
        vec2 g = vAt.xy / 7.0;
        ivec2 cell = ivec2(floor(g));
        vec2 f = fract(g) * 7.0 - 1.5 - 2.0 * vec2(hash(cell, id + 2), hash(cell, id + 3));
        if (hash(cell, id + 1) > 0.66 && f.x > 0.0 && f.y > 0.0 && f.x < 2.25 && f.y < 1.75) {
          c = mix(c, f.x < 0.3 || f.y < 0.3 ? vec3(0.42, 0.38, 0.46) : vec3(0.13, 0.11, 0.17), seen(1.5));
        } else if (kind > 2.5 && (fract(vAt.x / 6.0) < 0.05 || fract(vAt.y / 6.0) < 0.05)) c *= mix(1.0, 0.8, seen(0.3));
      }
    }
  }
  c = weathered(c, vSpot, vFace.z > 0.5 ? 0.95 : 0.0, false);
  c = mix(c, zone(more >> 4), uZones * 0.75);
  colour = vec4(c * uTint + glow, 1.0);
}`;

/** The same buildings, pressed flat along the light. Each pixel is darkened once. */
export const SHADOW_VERTEX = `${COMMON}${BUILDING_INPUT}
uniform vec2 uSun;
void main() {
  float z = heightOf();
  z = 70.0 * z / (70.0 + z);
  gl_Position = place(spot() + uSun * z, 0.02);
}`;

export const SHADOW_FRAGMENT = `
uniform float uShade;
out vec4 colour;
void main() { colour = vec4(0.03, 0.02, 0.08, uShade); }`;

const SOLID_INPUT = `${BOX_INPUT}
layout(location=2) in vec4 iEnds;    // x, y of one end and of the other
layout(location=3) in vec4 iHigh;    // bottom and top at the first end, and at the other
layout(location=4) in float iWidth;
layout(location=5) in vec4 iLook;    // colour, pattern
vec2 way() {
  vec2 d = iEnds.zw - iEnds.xy;
  float l = length(d);
  return l > 0.001 ? d / l : vec2(1.0, 0.0);
}
vec3 solid() {
  vec2 d = way();
  float t = aCorner.x + 0.5;
  vec2 p = mix(iEnds.xy, iEnds.zw, t) + vec2(-d.y, d.x) * aCorner.y * iWidth;
  return vec3(p, (aCorner.z < 0.5 ? mix(iHigh.x, iHigh.z, t) : mix(iHigh.y, iHigh.w, t)) * (iLook.a > 127.5 ? 1.0 : uTall));
}
`;

/** Boxes and beams: see solids.ts. */
export const SOLID_VERTEX = `${COMMON}${SOLID_INPUT}
out vec3 vAt;         // metres along this side, metres up (or across a roof), and how high it is
flat out vec4 vLook;
flat out vec2 vLight; // how much light this side catches, 1 on top
out vec2 vSpot;
void main() {
  vec3 p = solid();
  vec2 d = way();
  float long_ = length(iEnds.zw - iEnds.xy);
  bool top = aFace.z > 0.5;
  bool end = abs(aFace.x) > 0.5;
  float t = aCorner.x + 0.5;
  float high = mix(iHigh.y - iHigh.x, iHigh.w - iHigh.z, t);
  if (top) vAt = vec3(long_ * t, (aCorner.y + 0.5) * iWidth, iWidth);
  else vAt = vec3(end ? (aCorner.y + 0.5) * iWidth : long_ * t, aCorner.z < 0.5 ? 0.0 : high, high);
  vec2 look = vec2(aFace.x * d.x - aFace.y * d.y, aFace.x * d.y + aFace.y * d.x);
  vLight = vec2(top ? 1.12 : 0.80 - 0.22 * look.x - 0.14 * look.y, top ? 1.0 : 0.0);
  bool level = iLook.a > 127.5;
  vLook = vec4(iLook.rgb / 255.0, level ? iLook.a - 128.0 : iLook.a);
  vSpot = p.xy;
  gl_Position = level ? placeOn(p.xy, p.z, 0.0) : place(p.xy, p.z);
}`;

export const SOLID_FRAGMENT = `${LIGHT}
in vec3 vAt;
flat in vec4 vLook;
flat in vec2 vLight;
in vec2 vSpot;
out vec4 colour;
void main() {
  int pattern = int(vLook.a + 0.5);
  vec3 c = vLook.rgb;
  if (pattern == ${PATTERN.light}) {
    colour = vec4(mix(c * uTint * 0.8, c * 1.1, uDark), 1.0);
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
  c = weathered(c, vSpot, vLight.y * 0.8, false);
  colour = vec4(c * uTint + glow, 1.0);
}`;

export const SOLID_SHADOW_VERTEX = `${COMMON}${SOLID_INPUT}
uniform vec2 uSun;
void main() {
  vec3 p = solid();
  if (iLook.a > 127.5) p.z = max(0.0, p.z - landHeight(p.xy));
  float z = 70.0 * p.z / (70.0 + p.z);
  gl_Position = place(p.xy + uSun * z, 0.02);
}`;

export const SPRITE_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;  // -0.5 to 0.5
layout(location=1) in vec4 iPos;     // x, y, direction
layout(location=2) in vec4 iSize;    // width, depth, height above the floor, height of that floor
layout(location=3) in vec4 iLook;    // picture + 64 * flag, colour
uniform float uGrow;
out vec2 vUv;
flat out vec3 vTint;
flat out int vFlag;                  // 1 takes the colour everywhere, 2 gives light, 3 is a shadow
out vec2 vSpot;
void main() {
  vec2 l = aCorner * iSize.xy * uGrow;
  vec2 p = iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z);
  vSpot = p;
  int code = int(iLook.x + 0.5);
  int cell = code & 63;
  vUv = (vec2(cell % 8, cell / 8) + aCorner * 0.998 + 0.5) / 8.0;
  vTint = iLook.yzw / 255.0;
  vFlag = code >> 6;
  gl_Position = place(p, iSize.z + iSize.w * uTall);
}`;

export const SPRITE_FRAGMENT = `${LIGHT}
uniform sampler2D uSheet;
in vec2 vSpot;
in vec2 vUv;
flat in vec3 vTint;
flat in int vFlag;
out vec4 colour;
void main() {
  vec4 t = texture(uSheet, vUv);
  if (t.a < 0.5) discard;
  if (vFlag == 3) { colour = vec4(0.03, 0.02, 0.08, 0.42); return; }
  vec3 c = t.rgb * mix(vec3(1.0), vTint, vFlag == 1 || t.r + t.g + t.b > 2.4 ? 1.0 : 0.0);
  if (vFlag == 0) c = weathered(c, vSpot, 0.6, false);
  // A lamp head gives light, it does not catch it.
  bool lamp = vFlag == 2 && t.r > 0.7;
  colour = vec4(lamp ? mix(c * 0.8, c * 1.1, uDark) : c * uTint * 0.8, 1.0);
}`;

/** Pools of light on the street, in a few flat steps like the rest of the pixel art. */
export const GLOW_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;
layout(location=2) in vec3 iSize;    // width, depth, floor it lies on
layout(location=3) in vec4 iLook;    // colour, strength
out vec2 vAt;
flat out vec4 vLook;
void main() {
  vec2 l = aCorner * iSize.xy;
  vAt = aCorner * 2.0;
  vLook = iLook / 255.0;
  gl_Position = place(iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z), 0.3 + iSize.z * uTall);
}`;

export const GLOW_FRAGMENT = `
uniform float uGlow;
in vec2 vAt;
flat in vec4 vLook;
out vec4 colour;
void main() {
  float d = 1.0 - length(vAt);
  if (d <= 0.0) discard;
  d = floor(d * d * 7.0 + 0.5) / 7.0;
  colour = vec4(vLook.rgb * d * vLook.a * uGlow, 0.0);
}`;
