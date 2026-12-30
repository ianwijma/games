/**
 * The camera hangs straight above the map at `uEye.z` metres. A point at height z is drawn as if
 * seen from there, so tall buildings lean away from the middle of the screen by themselves.
 */
import { RAIL_GAP, STACK } from "../map/index";
import { GRID, MOST_SWELLS } from "../play/sea";
import { SURFACE, SURFACE_COLOURS, ZONE_COLOURS } from "./art";
import { FRINGE, PATCHES } from "./fringes";
import { ROW_WAYS } from "./ground";
import { BOXES } from "./palette";
import { SIGN_FRAGMENT, SIGN_VERTEX } from "./signs";
import { SKY } from "./skyshaders";
import { DROWNS, PATTERN, PUFF_ROOM } from "./solids";

/** Metres below the water at which you see nothing any more of what goes down. */
const DEEP = 2.6;
/** The same as `CLOTH` in `meshes.ts`. */
const AWNING_SKIN = 3;
const COMMON = `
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

const LIGHT = `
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

const S = Object.fromEntries(Object.entries(SURFACE)) as Record<keyof typeof SURFACE, number>;

export const GROUND_VERTEX = `${COMMON}
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aInfo;  // surface, zone (255 = none), see-through, quarter metres below the city
out vec2 vPos;
flat out ivec2 vInfo;
out float vAlpha;
out float vDeep;
out vec2 vLand;
void main() {
  vPos = aPos;
  vInfo = ivec2(aInfo.xy + 0.5);
  vAlpha = aInfo.z / 255.0;
  vDeep = aInfo.w / 4.0;
  vLand = land(aPos);
  gl_Position = lift(aPos, vLand.x - uGround);
  // Below the city: the foot of a cliff or a quay lies further from the camera.
  if (vDeep > 0.0) {
    gl_Position.xy *= gl_Position.w / (gl_Position.w + vDeep * 0.7);
  }
}`;

export const GROUND_FRAGMENT = `${LIGHT}
in vec2 vPos;
flat in ivec2 vInfo;
in float vAlpha;
in float vDeep;
in vec2 vLand;
out vec4 colour;
uniform float uWaves;           // 0: the water lies flat
uniform vec4 uSwell[${MOST_SWELLS}];  // radians per metre along x and y, where it is now, and how high
uniform sampler2D uShelter;     // where land keeps the waves away
// How high the dunes are there, from 0 to 1.
float mound(vec2 p) { return drift(p / 15.0, 61) * 0.72 + drift(p / 6.0, 62) * 0.28; }
void main() {
  float alpha = vAlpha;
  vec3 base[${SURFACE_COLOURS.length}] = vec3[](${SURFACE_COLOURS.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(",")})`).join(",")});
  int s = vInfo.x;
  vec3 c = base[s];
  ivec2 fine = ivec2(floor(vPos * 4.0));
  ivec2 mid = ivec2(floor(vPos / 1.5));
  ivec2 wide = ivec2(floor(vPos / 11.0));
  float n = (hash(fine, 1) - 0.5) * seen(0.25) * 0.10
          + (hash(mid, 2) - 0.5) * seen(1.5) * 0.12
          + (hash(wide, 3) - 0.5) * seen(11.0) * 0.12;
  if (s == ${S.sea} || s == ${S.shallow} || s == ${S.basin} || s == ${S.river}) {
    ivec2 wave = ivec2(floor(vPos / vec2(7.0, 2.0)));
    n = (hash(wave, 4) > 0.93 ? 0.35 : 0.0) * seen(2.0) + (hash(ivec2(floor(vPos / 60.0)), 5) - 0.5) * 0.10;
    if (uWaves > 0.0) {
      // The same waves as the boats sail on. One side of each catches the light, in steps, as everything here.
      vec2 slope = vec2(0.0);
      float high = 0.0;
      for (int k = 0; k < ${MOST_SWELLS}; k++) {
        vec4 w = uSwell[k];
        if (w.w <= 0.0) break;
        float at = dot(w.xy, vPos) + w.z;
        high += w.w * sin(at);
        slope += w.w * w.xy * cos(at);
      }
      float open = texture(uShelter, (vPos / ${GRID.toFixed(1)} + 0.5) / 64.0).r * uWaves;
      high *= open;
      slope *= open;
      float lit = clamp(dot(slope, vec2(0.62, 0.78)) * 2.1 + high * 0.45, -0.42, 0.6);
      n += floor(lit * 12.0 + 0.5) / 12.0;
      // White tops where one gets steep.
      float steep = length(slope) - 0.12;
      if (steep > 0.0 && high > 0.06 && hash(ivec2(floor(vPos * vec2(1.0, 2.0))), 68) < steep * 7.0) c = mix(c, vec3(0.55, 0.66, 0.8), 0.75);
    }
  } else if (s == ${S.wash}) {
    // White water that falls apart in flecks.
    float fleck = hash(ivec2(floor(vPos / 0.5)), 69) * 0.6 + hash(ivec2(floor(vPos / vec2(1.5, 1.0))), 70) * 0.4;
    alpha = mix(vAlpha * 0.6, fleck < vAlpha * 1.05 ? 0.4 + 0.5 * vAlpha : 0.0, seen(0.5));
  } else if (s == ${S.crest} || s == ${S.trough}) {
    n = 0.0;
  } else if (s == ${S.park} || s == ${S.field} || s == ${S.lawn} || s == ${S.grass}) {
    // Tufts up close, and darker clumps so a park reads as trees from far away.
    n = n * 1.8 + (hash(ivec2(floor(vPos / 26.0)), 6) - 0.5) * (s == ${S.lawn} || s == ${S.grass} ? 0.10 : 0.34);
    if (s == ${S.field}) n += (mod(floor((vPos.x + vPos.y * 0.3) / 3.0), 2.0) - 0.5) * 0.14 * seen(3.0);
  } else if (s == ${S.wood}) {
    // Leaves and moss under the trees.
    n = n * 2.6 + (hash(ivec2(floor(vPos / 9.0)), 6) - 0.5) * 0.4;
  } else if (s == ${S.prairie} || s == ${S.savanna} || s == ${S.scrub} || s == ${S.marsh}) {
    // Wild ground runs from one colour into another in loose patches.
    float lies = drift(vPos / 34.0, 54);
    vec3 other = s == ${S.prairie} ? vec3(0.37, 0.41, 0.20) : s == ${S.savanna} ? vec3(0.47, 0.42, 0.21) : s == ${S.scrub} ? vec3(0.47, 0.33, 0.20) : vec3(0.15, 0.21, 0.15);
    c = mix(c, other, smoothstep(0.05, 0.45, lies));
    n = n * 2.0 + (hash(ivec2(floor(vPos / 7.0)), 55) > 0.8 ? -0.2 : 0.0) * seen(5.0);
  } else if (s == ${S.dunes} || s == ${S.redsand}) {
    // Dunes: long bent ridges with a light and a dark side, and ripples from close by.
    bool gold = s == ${S.dunes};
    float bent = drift(vPos / 420.0, 56) * 1.1 + drift(vPos / 110.0, 57) * 0.22;
    float ridge = fract((vPos.x * 0.35 + vPos.y) / (gold ? 105.0 : 190.0) + bent);
    n += (ridge < 0.62 ? ridge * 0.34 : -0.24) * (gold ? 0.9 : 0.45) * (0.25 + 0.75 * seen(9.0));
    n += (mod(floor(vPos.y + 2.0 * sin(vPos.x * 0.15)), 3.0) < 1.0 ? -0.06 : 0.02) * seen(1.0);
    if (!gold) c = mix(c, vec3(0.50, 0.29, 0.16), smoothstep(0.1, 0.5, drift(vPos / 120.0, 58)));
  } else if (s == ${S.marram}) {
    // Dunes behind a beach: soft hills with a light and a dark side, and grass on their tops. See-through says how
    // much of a dune it is already, and where that is little it falls apart in patches.
    vec2 q = floor(vPos * 2.0) / 2.0;
    float grown = smoothstep(0.1, 0.8, vAlpha);
    float high = mound(q), lit = mound(q + vec2(0.9, 1.05)) - mound(q - vec2(0.9, 1.05));
    n += floor(clamp(lit * 2.1, -0.34, 0.2) * 14.0 + 0.5) / 14.0 * grown;
    n += (mod(floor((vPos.y + 1.5 * sin(vPos.x * 0.21)) / 0.75), 3.0) < 1.0 ? -0.05 : 0.02) * seen(0.75);
    float blade = hash(ivec2(floor(vPos / vec2(0.25, 0.75))), 63);
    float green = high + (hash(mid, 64) - 0.5) * 0.16 - mix(0.75, 0.47, grown);
    if (green + (blade - 0.5) * 0.12 * seen(0.25) > 0.0) {
      vec3 grass = mix(vec3(0.33, 0.36, 0.20), vec3(0.47, 0.44, 0.25), blade);
      c = mix(c, grass, clamp(0.55 + green * 3.0, 0.0, 0.92));
    }
    alpha = drift(vPos / 3.5, 65) * 0.42 + hash(ivec2(floor(vPos * 2.0)), 67) * 0.16 < vAlpha * 1.6 ? 1.0 : 0.0;
  } else if (s == ${S.rough}) {
    // Long grass in loose patches. Its edge falls apart over the sand.
    c = mix(c, vec3(0.37, 0.37, 0.21), smoothstep(0.42, 0.8, drift(vPos / 8.0, 66)));
    n = n * 2.0 + (hash(ivec2(floor(vPos / vec2(0.25, 0.75))), 63) - 0.5) * 0.16 * seen(0.25);
    alpha = drift(vPos / 4.0, 65) * 0.62 + hash(ivec2(floor(vPos * 2.0)), 67) * 0.36 < vAlpha ? 1.0 : 0.0;
  } else if (s == ${S.meadow} || s == ${S.dirt} || (s >= ${S.trail} && s <= ${S.redrut})) {
    n *= 1.7;
  } else if (s == ${S.flowers}) {
    float bloom = hash(ivec2(floor(vPos / 0.75)), 8);
    vec3 petal = bloom > 0.86 ? vec3(0.80, 0.30, 0.42) : bloom > 0.72 ? vec3(0.86, 0.66, 0.30) : bloom > 0.6 ? vec3(0.62, 0.48, 0.80) : c;
    c = mix(mix(c, vec3(0.5, 0.36, 0.34), 0.5), petal, seen(0.75));
  } else if (s == ${S.pavement} || s == ${S.plaza} || s == ${S.quay} || s == ${S.path} || s == ${S.alley}) {
    float tile = s == ${S.alley} ? 1.0 : s == ${S.pavement} || s == ${S.path} ? 1.5 : 3.0;
    vec2 g = fract(vPos / tile);
    if (g.x < 0.25 / tile || g.y < 0.25 / tile) n -= 0.16 * seen(0.25);
  } else if (s == ${S.asphalt} || s == ${S.yard} || s == ${S.lot} || s == ${S.taxi} || s == ${S.shoulder}) {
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
  } else if (s == ${S.wheat} || s == ${S.crops} || s == ${S.soil} || s == ${S.hay} || s == ${S.rapeseed} || s == ${S.maize} || s == ${S.vines} || s == ${S.orchard} || s == ${S.tulips}) {
    // Rows, along the field. Between the plants you see the earth.
    float a = float(vInfo.y - 200) * ${(Math.PI / ROW_WAYS).toFixed(6)};
    vec2 q = vec2(vPos.x * cos(a) + vPos.y * sin(a), vPos.y * cos(a) - vPos.x * sin(a));
    vec3 earth = vec3(0.27, 0.20, 0.15);
    n = n * 1.5 + (hash(ivec2(floor(q / vec2(40.0, 9.0))), 6) - 0.5) * 0.12;
    if (s == ${S.vines}) {
      // Green walls with bare earth in between.
      float row = abs(fract(q.y / 3.4) - 0.5) * 3.4;
      float leaf = hash(ivec2(floor(q / 0.5)), 6);
      vec3 green = vec3(0.19, 0.31, 0.15) * (0.8 + leaf * 0.5);
      c = mix(mix(c, green, 0.62), row < 0.62 + leaf * 0.3 ? green : c, seen(1.6));
    } else if (s == ${S.tulips}) {
      // A few rows of one colour, then a few of the next.
      float kind = hash(ivec2(int(floor(q.y / 7.5)), 3), 25);
      vec3 petal = kind < 0.24 ? vec3(0.74, 0.24, 0.42) : kind < 0.44 ? vec3(0.84, 0.62, 0.24) : kind < 0.62 ? vec3(0.50, 0.32, 0.68) : kind < 0.8 ? vec3(0.74, 0.68, 0.72) : vec3(0.70, 0.22, 0.20);
      vec3 leaf = vec3(0.20, 0.32, 0.18);
      c = mix(mix(c, petal, 0.8), hash(ivec2(floor(q / 0.5)), 8) > 0.42 ? petal : leaf, seen(0.5));
      if (fract(q.y / 1.25) < 0.3) c = mix(c, earth, 0.7 * seen(0.6));
      if (fract(q.y / 7.5) < 0.12) c = mix(c, earth, 0.8 * seen(1.0));
    } else if (s == ${S.orchard}) {
      // From far away the trees are not drawn, so dots stand in for them.
      vec2 g = fract(q / vec2(8.0, 9.0)) - 0.5;
      if (dot(g, g) < 0.075) c = mix(c, vec3(0.13, 0.23, 0.12), seen(4.5) * (1.0 - seen(1.1)) * 0.9);
      if (abs(g.y) > 0.36) n += 0.09 * seen(2.0);
    } else if (s == ${S.hay}) {
      n += (mod(floor(q.y / 6.0), 2.0) - 0.5) * 0.13 * seen(4.0);
    } else {
      float wide = s == ${S.maize} ? 2.2 : 1.6;
      if (fract(q.y / wide) < 0.34) c = mix(c, earth, (s == ${S.crops} ? 0.7 : s == ${S.maize} ? 0.55 : 0.32) * seen(0.6));
      // Tracks of the tractor, two by two.
      float lane = abs(mod(q.y, 24.0) - 12.0);
      if (s != ${S.soil} && abs(lane - 0.9) < 0.3) c = mix(c, earth, 0.6 * seen(0.6));
    }
  } else if (s == ${S.foam}) {
    // White water in loose flecks, thicker against the shore.
    float fleck = hash(ivec2(floor(vPos / 0.5)), 11) * 0.45 + hash(ivec2(floor(vPos / vec2(2.5, 1.5))), 12) * 0.55;
    alpha = fleck < vAlpha * 0.95 ? 0.35 + 0.5 * vAlpha : 0.0;
    alpha = mix(vAlpha * 0.4, alpha, seen(0.8));
  } else if (s == ${S.pit}) {
    // Gravel, darker the deeper it lies.
    n = n * 2.0 + (hash(ivec2(floor(vPos / 5.0)), 6) - 0.5) * 0.16 * seen(5.0);
    n -= vDeep / 15.0 * 0.22;
  } else if (s == ${S.rock} || s == ${S.cliff} || s == ${S.pitwall}) {
    // Boulders: light on top, dark in the cracks. A cliff has layers as well.
    float big = hash(ivec2(floor(vPos / 2.4)), 13), small = hash(ivec2(floor(vPos / 0.9)), 14);
    n += (big - 0.5) * 0.5 * seen(1.6) + (small - 0.5) * 0.42 * seen(0.7);
    if (small < 0.13) n -= 0.3 * seen(0.7);
    if (s == ${S.cliff}) n += (mod(floor(vDeep / 1.7), 2.0) - 0.5) * 0.2 * seen(1.2);
    n -= clamp(vDeep / 26.0, 0.0, 1.0) * 0.34;
  } else if (s == ${S.concrete} || s == ${S.slope} || s == ${S.ramp}) {
    // Slabs with dark joints, stains, and here and there paint on the sloping sides.
    vec2 slab = fract(vPos / 6.0);
    if (slab.x < 0.04 || slab.y < 0.04) n -= 0.22 * seen(0.35);
    float stain = hash(ivec2(floor(vPos / vec2(2.0, 5.0))), 19);
    if (stain > 0.9) n -= 0.12 * seen(2.0);
    if (s == ${S.slope}) {
      ivec2 tag = ivec2(floor(vPos / vec2(7.0, 5.0)));
      if (hash(tag, 20) > 0.86 && hash(ivec2(floor(vPos / 0.5)), 21) > 0.45) {
        float tone = hash(tag, 22);
        c = mix(c, tone > 0.66 ? vec3(0.78, 0.34, 0.52) : tone > 0.33 ? vec3(0.32, 0.62, 0.68) : vec3(0.84, 0.66, 0.30), 0.6 * seen(0.6));
      }
    } else if (s == ${S.ramp} && mod(floor(vPos.x + vPos.y), 3.0) < 1.0) n += 0.12 * seen(0.6);
    n -= clamp(vDeep / 5.0, 0.0, 1.0) * 0.12;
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
    // Where the marsh ends it falls apart in clumps, big ones and small ones.
    if (vAlpha < 0.995) {
      float clump = hash(ivec2(floor(vPos / vec2(17.0, 13.0))), 26) * 0.45 + hash(ivec2(floor(vPos / vec2(6.0, 5.0))), 27) * 0.35 + hash(ivec2(floor(vPos / 1.5)), 28) * 0.2;
      alpha = clump < vAlpha * 0.9 + 0.05 ? 1.0 : 0.0;
    }
  }
  if (vInfo.y >= ${FRINGE} && vInfo.y < ${FRINGE + PATCHES.length * 2}) {
    // The end of one kind of ground over another: patches, smaller ones in their edges, and loose pixels.
    int kind = vInfo.y - ${FRINGE};
    float big = float[](${PATCHES.map((m) => m.toFixed(1)).join(", ")})[kind / 2];
    vec2 q = (floor(vPos * 4.0) + 0.5) / 4.0;
    // Turned and bent, or the squares that the patches are made of would show as straight edges from north to south.
    vec2 t = vec2(q.x * 0.83 + q.y * 0.56, q.y * 0.83 - q.x * 0.56) / big;
    t += (vec2(drift(t * 1.7, 74), drift(t * 1.7, 75)) - 0.5) * 0.9;
    float lies = drift(t, 71) * 0.56 + mix(0.5, drift(t * 3.4, 72), seen(big * 0.3)) * 0.28
               + mix(0.5, hash(ivec2(floor(vPos * 4.0)), 73), seen(0.25)) * 0.16;
    lies = (lies - 0.5) * 1.7 + 0.5;
    if (kind % 2 == 1) lies = 1.0 - lies;
    // How much of it there is in the middle of this pixel of the ground, or the pixel would be cut through.
    vec2 off = q - vPos;
    float much = vAlpha + off.x * dFdx(vAlpha) / dFdx(vPos.x) + off.y * dFdy(vAlpha) / dFdy(vPos.y);
    alpha = mix(vAlpha, lies < much ? 1.0 : 0.0, seen(big * 0.5));
  }
  if (vLand.x > 0.05) {
    // A hill: one side catches the light. On grass a fine line at every step of 8 metres.
    n += vLand.y;
    if (s == ${S.park} || s == ${S.field} || s == ${S.lawn} || s == ${S.grass} || s == ${S.wood} || s == ${S.meadow}) {
      float level = vLand.x / 8.0;
      float thin = fwidth(level);
      n += floor(level) * 0.018;
      if (thin < 0.25 && abs(fract(level + 0.5) - 0.5) < thin * 0.8) n -= 0.2;
    }
  }
  c *= 1.0 + n;
  if (uWet.x + uWet.w > 0.01) {
    bool water = s == ${S.sea} || s == ${S.shallow} || s == ${S.basin} || s == ${S.river} || s == ${S.foam} || s == ${S.puddle} || s >= ${S.wash};
    bool road = s == ${S.asphalt} || s == ${S.lot} || s == ${S.taxi} || s == ${S.shoulder} || s == ${S.alley};
    bool paved = s == ${S.pavement} || s == ${S.plaza} || s == ${S.quay} || s == ${S.path} || s == ${S.concrete} || s == ${S.slope} || s == ${S.ramp} || s == ${S.yard} || s == ${S.court} || s == ${S.planks} || s == ${S.marking};
    c = outside(c, vPos, water ? 0 : road ? 1 : paved ? 2 : 3);
  }
  if (vInfo.y < ${FRINGE}) c = mix(c, zone(vInfo.y), uZones);
  colour = vec4(finish(c * uTint), alpha);
}`;

/** A sports field, lying flat, with its own lines. */
export const FIELD_VERTEX = `${COMMON}
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPos;     // x, y, direction
layout(location=2) in vec3 iSize;    // width, depth, sport
out vec2 vAt;                        // metres from the middle
flat out vec3 vSize;
flat out float vDice;
out float vSlope;
void main() {
  vec2 l = aCorner * iSize.xy;
  vAt = l;
  vSize = iSize;
  vDice = fract(iPos.x * 0.137 + iPos.y * 0.291);
  vec2 p = iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z);
  vSlope = land(p).y;
  gl_Position = place(p, 0.0);
}`;

export const FIELD_FRAGMENT = `${LIGHT}
uniform float uFar;                  // 1 when small things are not drawn
in vec2 vAt;
flat in vec3 vSize;
flat in float vDice;
in float vSlope;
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
  } else if (vSize.z > 13.5) {
    // A place for a bus: a line along both sides and across the front.
    c = vec3(0.86, 0.70, 0.34);
    if (abs(vAt.y) < h.y - 0.2 && vAt.x < h.x - 0.25) discard;
  } else if (vSize.z > 12.5) {
    // A round field, watered by an arm on wheels: rings, and a part that was cut before the rest.
    float r = length(vAt);
    if (r > h.x) discard;
    float turn = fract(atan(vAt.y, vAt.x) / 6.28318 + vDice);
    float arm = fract(vDice * 7.0);
    vec3 green = vec3(0.24, 0.37, 0.16), gold = vec3(0.50, 0.41, 0.20), earth = vec3(0.31, 0.22, 0.17);
    c = vDice < 0.45 ? green : vDice < 0.75 ? gold : vec3(0.31, 0.38, 0.17);
    if (turn < 0.12 + fract(vDice * 3.0) * 0.4) c = vDice < 0.45 ? vec3(0.34, 0.41, 0.19) : vDice < 0.7 ? earth : green;
    n += (hash(ivec2(int(floor(r / 9.0)), int(vDice * 97.0)), 24) - 0.5) * 0.16;
    if (fract(r / 1.6) < 0.34) c = mix(c, earth, 0.35 * seen(0.6));
    // The wheels leave rings, and it is still wet behind the arm.
    if (abs(mod(r, 38.0) - 19.0) < 0.5) c = mix(c, earth, 0.7 * seen(0.8));
    float behind = fract(turn - arm);
    if (behind < 0.09) n -= 0.2 * (1.0 - behind / 0.09);
    vec2 way = vec2(cos((arm - vDice) * 6.28318), sin((arm - vDice) * 6.28318));
    if (dot(vAt, way) > 0.0 && abs(vAt.x * way.y - vAt.y * way.x) < max(0.5, uMpp * 0.5)) c = vec3(0.72, 0.70, 0.74);
    if (r < 2.2) c = vec3(0.5, 0.48, 0.52);
  } else if (vSize.z > 11.5) {
    // Where a plane parks: a yellow line for the nose wheel, and where to stop.
    bool line = (abs(vAt.y) < 0.28 && vAt.x < h.x * 0.62) || (abs(vAt.x - h.x * 0.62) < 0.3 && abs(vAt.y) < 2.6);
    bool edge = abs(abs(vAt.y) - (h.y - 0.6)) < 0.22 && mod(vAt.x, 4.0) < 2.4;
    if (!line && !edge) discard;
    c = line ? vec3(0.88, 0.66, 0.24) : vec3(0.66, 0.28, 0.26);
  } else if (vSize.z > 10.5) {
    // Past the end of a runway: yellow arrows that point at it.
    c = vec3(0.19, 0.17, 0.22);
    n += (hash(ivec2(floor(vAt / 3.0)), 22) - 0.5) * 0.12 * seen(3.0);
    if (mod(vAt.x + abs(vAt.y), 15.0) < 1.8) c = mix(c, vec3(0.80, 0.60, 0.24), 0.85 * seen(1.2));
  } else if (vSize.z > 9.5) {
    // A runway: edges, a dashed middle, piano keys at both ends, numbers and black rubber.
    c = vec3(0.145, 0.13, 0.18);
    n += (hash(ivec2(floor(vAt / 4.0)), 22) - 0.5) * 0.14 * seen(4.0);
    float e = h.x - p.x, y = abs(vAt.y);
    if (y < 7.0 && e > 90.0 && e < 330.0) n -= 0.4 * (1.0 - y / 7.0) * hash(ivec2(int(floor(vAt.x / 14.0)), int(floor(vAt.y * 2.0))), 23);
    draw(y - (h.y - 1.4));
    if (y < 0.5 && e > 100.0 && mod(vAt.x, 50.0) < 30.0) ink = max(ink, seen(0.7));
    if (e > 8.0 && e < 36.0 && y < h.y - 3.0 && mod(y + 0.9, 3.6) < 1.8) ink = max(ink, seen(1.4));
    if (e > 112.0 && e < 150.0 && y > 4.0 && y < 9.0) ink = max(ink, seen(2.0));
    // Two digits of 6 by 10 metres that you read when you land.
    vec2 q = vec2(vAt.y * sign(vAt.x), e - 48.0);
    if (q.y > 0.0 && q.y < 15.0 && abs(q.x) < 8.0) {
      int digits[10] = int[](31599, 11415, 29671, 29647, 23497, 31183, 31215, 29257, 31727, 31695);
      int number = 1 + int(vDice * 17.0) + (vAt.x > 0.0 ? 18 : 0);
      int digit = q.x < 0.0 ? number / 10 : number % 10;
      vec2 g = vec2(q.x < 0.0 ? q.x + 7.5 : q.x - 0.5, q.y);
      ivec2 cell = ivec2(floor(g / vec2(2.3, 3.0)));
      if (cell.x >= 0 && cell.x < 3 && ((digits[digit] >> (cell.y * 3 + 2 - cell.x)) & 1) == 1) ink = max(ink, seen(1.4));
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
  c = mix(c * (1.0 + n), vec3(0.82, 0.80, 0.84), ink * 0.85) * (1.0 + vSlope);
  if (uWet.x + uWet.w > 0.01) {
    bool hard = vSize.z > 4.5 && vSize.z < 5.5 || vSize.z > 6.5 && vSize.z < 7.5 || vSize.z > 9.5 && vSize.z < 12.5 || vSize.z > 13.5;
    c = outside(c, spotAt(), hard ? 1 : vSize.z > 1.5 && vSize.z < 4.5 ? 2 : 3);
  }
  colour = vec4(finish(c * uTint), 1.0);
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
  // A corner is 1, and more when the zebra moves away from it to meet the half across the road.
  float fromCorner = min(vInfo.y > 0 ? along - float(vInfo.y - 1) / 8.0 : 1e6,
    vInfo.z > 0 ? len - along - float(vInfo.z - 1) / 8.0 : 1e6);
  bool open_ = fromCorner > 6.0;
  float dash = step(mod(vRun, 9.0), 4.0);
  if (vInfo.x == 5) {
    // Tram tracks. Across runs from the middle here. First the strip they lie in, then the rails.
    float y = abs(across);
    if (vInfo.w == 1) {
      a = abs(abs(y - 1.68) - 0.72) < max(0.1, uMpp * 0.5) ? 0.9 * seen(0.25) : 0.0;
      c = vec3(0.70, 0.66, 0.72);
    } else {
      float n = hash(ivec2(floor(vec2(along, across) * 2.0)), 41) - 0.5;
      c = vInfo.y == 1 ? vec3(0.19, 0.31, 0.18) * (1.0 + n * 0.5 * seen(0.5)) : vec3(0.29, 0.25, 0.31) * (1.0 + n * 0.16 * seen(0.5));
      if (vInfo.y == 0 && fract(along / 1.5) < 0.14) c *= mix(1.0, 0.84, seen(0.3));
      a = seen(2.6);
      // A kerb of stone along it. It also covers the lane lines of the road, which run right there.
      if (y > 2.95) c = vec3(0.40, 0.36, 0.42) * (fract(along / 1.2) < 0.12 ? mix(1.0, 0.86, seen(0.3)) : 1.0);
    }
  } else if (vInfo.x == 6) {
    // Where a bus stops: a yellow frame with a zigzag along the kerb.
    c = vec3(0.92, 0.70, 0.28);
    float e = min(along, 26.0 - along);
    if (e < 0.2 || abs(across) > 1.27) a = 0.8 * seen(0.3);
    else if (abs(abs(mod(along, 4.0) - 2.0) * 1.2 - 1.2 - across) < 0.13) a = 0.6 * seen(0.3);
  } else if (vInfo.x == 1) {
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
  // Snow hides the lines, but not where the road runs.
  a *= 1.0 - 0.6 * uWet.w;
  if (a < 0.02) discard;
  colour = vec4(finish(c * uTint * (0.9 + 0.1 * uDark)), a);
}`;

const BOX_INPUT = `
layout(location=0) in vec3 aCorner;  // left/right and front/back from -0.5 to 0.5; 0 floor, 1 top, 2 ridge
layout(location=1) in vec3 aFace;    // which way it looks (x, y); 0 wall, 1 roof
`;

const BUILDING_INPUT = `${BOX_INPUT}
layout(location=2) in vec4 iPos;     // x, y, direction of the front
layout(location=3) in vec4 iSize;    // width, depth, from height, to height
layout(location=4) in vec4 iMore;    // ridge, dice, design + 256 * skin, shop + 8 if turned + 16 * zone
uniform float uGrow;
float heightOf() {
  float z = aCorner.z < 0.5 ? iSize.z : iSize.w + (aCorner.z > 1.5 ? iMore.x : 0.0);
  return z * uGrow * uTall;
}
vec2 spot() {
  vec2 l = aCorner.xy * iSize.xy;
  return iPos.xy + vec2(l.x * iPos.z - l.y * iPos.w, l.x * iPos.w + l.y * iPos.z);
}
// They stand right below it.
bool nearUnder() {
  vec2 q = uSeer.xy - iPos.xy;
  vec2 at = abs(vec2(dot(q, iPos.zw), q.y * iPos.z - q.x * iPos.w));
  return at.x < iSize.x * 0.5 - 0.1 && at.y < iSize.y * 0.5 - 0.1;
}
`;

/** Holes that somebody drove into the front of a building: see `play/bites.ts`. */
export const MOST_BITES = 16;
const BITES = `
uniform highp int uBiteCount;
uniform highp vec4 uBites[${MOST_BITES}];     // its middle, and the way in
uniform highp vec3 uBiteSize[${MOST_BITES}];  // half of how deep and how wide it is, and how high
`;

export const BUILDING_VERTEX = `${COMMON}${BUILDING_INPUT}${BITES}
out vec3 vWhere;     // on the map, and metres above the ground
flat out int vBitten;
out vec3 vAt;        // walls: metres along, metres up. Roofs: metres from the middle
flat out vec3 vFace;
flat out vec4 vSize; // width of this side, depth, height, how dark this side is
flat out vec4 vMore;
flat out float vGone;
void main() {
  vGone = inHole(iPos.xy) ? uHoleSize.z : 0.0;
  vec2 l = aCorner.xy * iSize.xy;
  float z = heightOf();
  vWhere = vec3(spot(), z);
  vBitten = 0;
  for (int i = 0; i < uBiteCount; i++) {
    if (distance(uBites[i].xy, iPos.xy) < length(iSize.xy) * 0.5 + 4.0) vBitten = 1;
  }
  bool side = abs(aFace.x) > 0.5;
  vFace = aFace;
  vMore = iMore;
  float across = side ? iSize.y : iSize.x;
  if (aFace.z < 0.5) vAt = vec3((side ? l.y : l.x) + across * 0.5, z / max(uTall, 0.01), 0.0);
  else vAt = vec3(l, aCorner.z);
  vec2 look = vec2(aFace.x * iPos.z - aFace.y * iPos.w, aFace.x * iPos.w + aFace.y * iPos.z);
  float light = 0.80 + dot(look, uWall);
  vSize = vec4(aFace.z < 0.5 ? across : iSize.x, iSize.y, iSize.w, light);
  // It stands upright on a slope: the walls reach down to the ground at every corner.
  bool foot = aCorner.z < 0.5 && iSize.z < 0.01;
  gl_Position = lift(spot(), (foot ? land(spot()).x : land(iPos.xy).x + z) - uGround);
  // An awning fades when they come near, a floor that sticks out only when they stand under it.
  float under = iSize.z > 2.0 ? overhead(iPos.xy, iPos.zw, iSize.xy * 0.5, land(iPos.xy).x + iSize.z) : 0.0;
  if (int(iMore.z + 0.5) >> 8 != ${AWNING_SKIN}) under = under > 0.99 && nearUnder() ? 1.0 : 0.0;
  if (elsewhere(under)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const BUILDING_FRAGMENT = `${LIGHT}${SHEER}${BITES}
uniform float uLit;
uniform sampler2D uLooks;  // a row per design: see looksTexture
in vec3 vWhere;
flat in int vBitten;
in vec3 vAt;
flat in vec3 vFace;
flat in vec4 vSize;
flat in vec4 vMore;
flat in float vGone;
out vec4 colour;
void main() {
  if (vGone > 0.0) {
    // It goes pixel by pixel, in a pattern of four by four.
    ivec2 q = ivec2(gl_FragCoord.xy) & 3;
    int m = q.x ^ q.y;
    int order = ((m & 1) << 3) | ((q.y & 1) << 2) | (m & 2) | ((q.y & 2) >> 1);
    if (vGone * 16.5 > float(order) + 0.5) discard;
  }
  for (int i = 0; vBitten == 1 && i < uBiteCount; i++) {
    vec2 q = vWhere.xy - uBites[i].xy;
    vec2 way = uBites[i].zw;
    vec2 d = abs(vec2(dot(q, way), q.y * way.x - q.x * way.y));
    // With a ragged edge, in blocks of a third of a metre.
    float rag = (hash(ivec2(floor(vWhere.xy * 3.0)), i) - 0.7) * 0.5;
    if (d.x < uBiteSize[i].x + 0.03 + min(0.0, rag) && d.y < uBiteSize[i].y + rag && vWhere.z < uBiteSize[i].z) discard;
  }
  int code = int(vMore.z + 0.5);
  int look = code & 255;
  int skin = code >> 8;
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
  if (vFace.z > 0.5 && uWet.x + uWet.w > 0.01) {
    c *= mix(1.0, 0.78, uWet.x);
    c = whiten(c, spotAt(), 0.05, skin == 4 ? 0.45 : vMore.x > 0.0 ? 0.78 : 0.84);
  }
  c = mix(c, zone(more >> 4), uZones * 0.75);
  colour = vec4(finish(c * uTint + glow), sheer());
}`;

/** The same buildings, pressed flat along the light. Each pixel is darkened once. */
export const SHADOW_VERTEX = `${COMMON}${BUILDING_INPUT}
uniform vec2 uSun;
uniform float uCap;  // no shadow gets longer than this
void main() {
  if (iSize.z > 2.5 && inHole(iPos.xy)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float z = heightOf();
  z = uCap * z / (uCap + z);
  gl_Position = lift(spot() + uSun * z, land(iPos.xy).x - uGround + 0.02);
}`;

/** A shadow multiplies what is there, so it keeps the colour of the street and gets that of the sky. */
export const SHADOW_FRAGMENT = `
uniform vec3 uShadow;  // half of what is left of the light
out vec4 colour;
void main() { colour = vec4(uShadow, 1.0); }`;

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
