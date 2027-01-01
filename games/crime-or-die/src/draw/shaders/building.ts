/** The programs that draw buildings, and their shadows. */
import { BOX_INPUT, COMMON, LIGHT, SHEER } from "./shared";

/** The same as `CLOTH` in `draw/meshes.ts`. */
const AWNING_SKIN = 3;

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
