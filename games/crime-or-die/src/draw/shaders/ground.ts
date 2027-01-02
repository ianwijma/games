/** The program that draws the ground and the water. */
import { GRID, MOST_SWELLS } from "../../play/sea";
import { FRINGE, PATCHES } from "../fringes";
import { ROW_WAYS } from "../ground";
import { steps } from "../skyshaders";
import { SURFACE_COLOURS } from "../surfaces";
import { COMMON, LIGHT, S } from "./shared";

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
    // The sea runs on from one land to the next, so its dice count on from home.
    ivec2 wave = ivec2(floor(vPos / vec2(7.0, 2.0))) + ${steps(7, 2)};
    n = (hash(wave, 4) > 0.93 ? 0.35 : 0.0) * seen(2.0) + (hash(ivec2(floor(vPos / 60.0)) + ${steps(60)}, 5) - 0.5) * 0.10;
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
      // That picture repeats every 64 cells, and its first cell is that of the city.
      vec2 on = vec2(${steps(GRID)} & 63) / 64.0;
      float open = texture(uShelter, (vPos / ${GRID.toFixed(1)} + 0.5) / 64.0 + on).r * uWaves;
      high *= open;
      slope *= open;
      float lit = clamp(dot(slope, vec2(0.62, 0.78)) * 2.1 + high * 0.45, -0.42, 0.6);
      n += floor(lit * 12.0 + 0.5) / 12.0;
      // White tops where one gets steep.
      float steep = length(slope) - 0.12;
      if (steep > 0.0 && high > 0.06 && hash(ivec2(floor(vPos * vec2(1.0, 2.0))) + ${steps(1, 0.5)}, 68) < steep * 7.0) c = mix(c, vec3(0.55, 0.66, 0.8), 0.75);
    }
  } else if (s == ${S.wash}) {
    // White water that falls apart in flecks.
    float fleck = hash(ivec2(floor(vPos / 0.5)) + ${steps(0.5)}, 69) * 0.6 + hash(ivec2(floor(vPos / vec2(1.5, 1.0))) + ${steps(1.5, 1)}, 70) * 0.4;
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
  } else if (s == ${S.litter}) {
    // Old leaves, moss in soft patches, and spots of sun that fall through the crowns.
    float moss = drift(vPos / 9.0, 82) * 0.65 + drift(vPos / 2.6, 83) * 0.35;
    c = mix(c, vec3(0.10, 0.19, 0.11), smoothstep(0.42, 0.62, moss));
    float leaf = hash(fine, 84);
    if (leaf > 0.9) c = mix(c, leaf > 0.97 ? vec3(0.26, 0.20, 0.12) : vec3(0.19, 0.17, 0.10), 0.6 * seen(0.25));
    vec2 q = floor(vPos * 4.0) / 4.0;
    float sun = drift(q / 1.3, 85) * 0.55 + drift(q / 7.0, 86) * 0.45 + (hash(fine, 87) - 0.5) * 0.06;
    n = n * 1.3 + (sun > 0.70 ? 0.42 : sun > 0.67 ? 0.16 : 0.0) * seen(1.2);
  } else if (s == ${S.swamp}) {
    // Still water, with scum on it in slow patches.
    vec2 q = floor(vPos * 4.0) / 4.0;
    float scum = drift(q / 5.0, 88) * 0.55 + drift(q / 1.4, 89) * 0.35 + hash(fine, 100) * 0.1;
    c = mix(c, vec3(0.13, 0.19, 0.09), scum > 0.6 ? 0.8 : scum > 0.56 ? 0.4 : 0.0);
    n *= 0.7;
  } else if (s == ${S.canopy} || s == ${S.thicket} || s == ${S.mire}) {
    // Crowns from high above: every cell has one, somewhere in it. The closest is the one you see, light in its middle.
    float wide = s == ${S.thicket} ? 5.5 : 8.5;
    vec2 g = vPos / wide;
    ivec2 cell = ivec2(floor(g));
    float least = 9.0, tone = 0.5;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
      ivec2 own = cell + ivec2(a, b);
      vec2 at = vec2(own) + 0.15 + 0.7 * vec2(hash(own, 90), hash(own, 91)) - g;
      float far = dot(at, at);
      if (far < least) { least = far; tone = hash(own, 92); }
    }
    float near = seen(4.5);
    n = (0.34 - sqrt(least) * 0.78 + (tone - 0.5) * 0.34) * near + (hash(mid, 93) - 0.5) * 0.14 * seen(1.5);
    c = mix(c, tone > 0.8 ? vec3(0.21, 0.27, 0.13) : tone < 0.25 ? vec3(0.11, 0.22, 0.17) : c, 0.6 * near);
    if (s == ${S.mire} && least > 0.22) c = mix(c, vec3(0.05, 0.10, 0.11), 0.75 * near);
    // Here and there a giant over all of them, and some of those are in flower.
    vec2 h = vPos / 74.0;
    ivec2 big = ivec2(floor(h));
    float far = length((h - vec2(big) - 0.3 - 0.4 * vec2(hash(big, 94), hash(big, 95))) * 74.0);
    float dice = hash(big, 96);
    far += (drift(vPos / 5.0, 99) - 0.5) * 11.0;
    // From lower than that the real ones stand there.
    if (s == ${S.canopy} && uMpp > 1.19 && dice < 0.5 && far < 16.0) {
      c = mix(c, dice < 0.035 ? vec3(0.50, 0.40, 0.18) : dice < 0.07 ? vec3(0.36, 0.25, 0.37) : vec3(0.14, 0.26, 0.155), 0.85 * seen(14.0));
      n = mix(n, n * 0.7 + 0.16 - far * 0.014, seen(14.0));
    }
    n += (drift(vPos / 130.0, 97) - 0.5) * 0.16 + (drift(vPos / 900.0, 98) - 0.5) * 0.18;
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
