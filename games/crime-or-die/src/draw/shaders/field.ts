/** The program that draws sports fields, car parks, runways and the like. */
import { RAIL_GAP, STACK } from "../../map/types";
import { BOXES } from "../palette";
import { SURFACE_COLOURS } from "../surfaces";
import { COMMON, LIGHT, S } from "./shared";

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
