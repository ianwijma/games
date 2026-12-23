/**
 * Weather, drawn over the finished picture: what falls and what hangs in the air. What it does to the
 * ground (wet, white, dusty) happens where the ground is drawn, see `weathered` in shaders.ts.
 */
import { SKIES } from "../map/index";
import { LIGHT } from "./shaders";

const K = Object.fromEntries(SKIES.map((name, i) => [name, i])) as Record<
  (typeof SKIES)[number],
  number
>;

export const WEATHER_VERTEX = `
layout(location=0) in vec2 aCorner;
uniform vec4 uView;       // the middle of the screen, metres from top to bottom, width divided by height
out vec2 vPos;
void main() {
  vPos = uView.xy + vec2(aCorner.x * uView.w, -aCorner.y) * uView.z;
  gl_Position = vec4(aCorner * 2.0, 0.0, 1.0);
}`;

export const WEATHER_FRAGMENT = `${LIGHT}
uniform vec4 uView;
uniform int uEdge;        // 1 when the map ends at a hard edge
uniform vec3 uEye;
uniform float uBase;
in vec2 vPos;
out vec4 colour;

// The spot on the land behind this pixel. High land is closer to the camera, so there it is less far
// from the middle: the same sum as placeOn, the other way round.
vec2 onLand() {
  vec2 r = vPos - uEye.xy, p = vPos;
  float room = uEye.z * 0.55;
  for (int k = 0; k < 3; k++) {
    float g = landHeight(p) - uBase;
    p = uEye.xy + r * (1.0 - room * g / (room + abs(g)) / uEye.z);
  }
  return p;
}

// What was drawn so far, with something half see-through on top of it.
vec4 over(vec4 below, vec3 c, float a) {
  float all = a + below.a * (1.0 - a);
  return all < 0.001 ? vec4(0.0) : vec4((c * a + below.rgb * below.a * (1.0 - a)) / all, all);
}

// Lines that fall along a slant. The same on the screen however high the camera hangs.
float streaks(vec2 way, float wide, float long_, float speed, float part, int layer) {
  vec2 q = (vPos - uView.xy) + uView.xy * (1.0 + float(layer) * 0.2);
  float u = dot(q, vec2(-way.y, way.x)), v = dot(q, way);
  int column = int(floor(u / wide));
  float shift = hash(ivec2(column, layer), 71) * 97.0;
  float t = v / long_ - uTime * speed + shift;
  float on = hash(ivec2(column, int(floor(t))), 72 + layer);
  return on < part && fract(t) < 0.5 && fract(u / wide) < max(0.16, uMpp / wide) ? 1.0 : 0.0;
}

// Flakes: one per square, somewhere in it, that swings while it falls.
float flakes(float cell, vec2 fall, float part, int layer) {
  vec2 q = vPos + uView.xy * float(layer) * 0.2 - fall * uTime * cell;
  ivec2 c = ivec2(floor(q / cell));
  vec2 f = fract(q / cell);
  if (hash(c, 80 + layer) > part) return 0.0;
  vec2 at = 0.2 + 0.6 * vec2(hash(c, 83 + layer), hash(c, 86 + layer));
  at.x += 0.16 * sin(uTime * 1.7 + hash(c, 89) * 6.3);
  float r = max(0.05, uMpp * 0.75 / cell);
  vec2 d = abs(f - at);
  return max(d.x, d.y) < r ? 1.0 : 0.0;
}

void main() {
  // Behind the edge of the map there is nothing at all, not even weather.
  vec2 spot = onLand();
  vec2 off = spot - uLandAt.xy, size_ = vec2(textureSize(uLand, 0) - 1) * uLandAt.z;
  if (uEdge == 1 && (min(off.x, off.y) < 0.0 || off.x > size_.x || off.y > size_.y)) discard;
  int sky = skyAt(spot);
  float much = uMuch;
  if (sky == ${K.clear} || much < 0.01) discard;
  float high = uView.z;
  // From high up you see the clouds from above, close by you are under them.
  float above = smoothstep(700.0, 2400.0, high);
  vec2 wind = vec2(0.045, 0.02) * uTime;
  float cloud = drift(vPos / 620.0 - wind, 91) * 0.6 + drift(vPos / 210.0 - wind * 1.7, 92) * 0.3 + drift(vPos / 70.0 - wind * 2.2, 93) * 0.14;
  float day = 1.0 - 0.72 * uDark;
  vec4 c = vec4(0.0);
  float s = high * 0.011;
  if (sky == ${K.rain} || sky == ${K.storm}) {
    bool storm = sky == ${K.storm};
    c = over(c, vec3(0.10, 0.13, 0.20) * day, (storm ? 0.34 : 0.2) * (1.0 - above * 0.7));
    vec2 way = normalize(storm ? vec2(0.55, 1.0) : vec2(0.2, 1.0));
    float fall = 0.0;
    for (int k = 0; k < 3; k++) {
      float size = s * (0.7 + float(k) * 0.5);
      fall += streaks(way, size, size * (storm ? 13.0 : 9.0), storm ? 5.5 : 4.0, storm ? 0.5 : 0.3, k) * (0.4 + float(k) * 0.3);
    }
    c = over(c, vec3(0.62, 0.70, 0.84) * (0.45 + 0.55 * day), min(0.5, fall * 0.42) * (1.0 - above));
    // Every drop that lands makes a small ring.
    ivec2 cell = ivec2(floor(spot / 1.6));
    float age = uTime * 2.2 + hash(cell, 94) * 9.0;
    float turn = hash(cell, 95 + int(floor(age)) % 7);
    vec2 d = fract(spot / 1.6) - 0.5;
    float ring = abs(length(d) - fract(age) * 0.34);
    if (turn > (storm ? 0.35 : 0.62) && ring < 0.09) c = over(c, vec3(0.66, 0.74, 0.86) * day, 0.45 * (1.0 - fract(age)) * seen(0.35) * (1.0 - above));
    // Lightning: one flash that fades, every now and then. More of them would hurt some people.
    float since = mod(uTime, 6.0);
    if (storm && since < 0.7 && hash(ivec2(int(floor(uTime / 6.0)), 3), 96) > 0.4) c = over(c, vec3(0.80, 0.85, 1.0), 0.34 * (1.0 - since / 0.7));
    c = over(c, (storm ? vec3(0.40, 0.42, 0.50) : vec3(0.60, 0.62, 0.68)) * day, smoothstep(storm ? -0.25 : 0.0, 0.5, cloud) * above * 0.72);
  } else if (sky == ${K.snow}) {
    c = over(c, vec3(0.60, 0.66, 0.76) * day, 0.14);
    float fall = 0.0;
    for (int k = 0; k < 3; k++) fall += flakes(s * (3.2 + float(k) * 2.2), vec2(0.18, 0.55) * (1.0 - float(k) * 0.16), 0.62, k);
    c = over(c, vec3(0.93, 0.95, 1.0) * (0.4 + 0.6 * day), min(0.92, fall) * (1.0 - above));
    c = over(c, vec3(0.80, 0.83, 0.90) * day, smoothstep(-0.1, 0.55, cloud) * above * 0.7);
  } else if (sky == ${K.sandstorm}) {
    // Long veils that race past, with loose sand between them.
    vec2 way = normalize(vec2(1.0, 0.28));
    vec2 q = vec2(dot(vPos, way), dot(vPos, vec2(-way.y, way.x)));
    float size = max(high / 170.0, 0.6);
    float veil = drift(vec2(q.x / (46.0 * size) - uTime * 1.5, q.y / (13.0 * size)), 97) * 0.6 + drift(vec2(q.x / (17.0 * size) - uTime * 2.6, q.y / (5.0 * size)), 98) * 0.4;
    bool red = uLandAt.w > 1.5;
    vec3 dust = (red ? vec3(0.62, 0.30, 0.17) : vec3(0.68, 0.52, 0.33)) * day;
    c = over(c, dust, 0.4 + 0.34 * veil);
    float grain = streaks(way, s * 0.6, s * 5.0, 6.0, 0.4, 1) + streaks(way, s, s * 7.0, 5.0, 0.3, 2);
    c = over(c, dust * 1.35, min(0.45, grain * 0.4) * (1.0 - above));
  } else if (sky == ${K.fog}) {
    float bank = drift(vPos / 130.0 - uTime * vec2(0.03, 0.012), 97) * 0.6 + drift(vPos / 41.0 - uTime * vec2(0.05, 0.02), 98) * 0.4;
    // You see a bit better right in front of you.
    float near = smoothstep(0.1, 0.55, length((vPos - uView.xy) / high));
    c = over(c, vec3(0.60, 0.63, 0.69) * day, clamp(0.3 + 0.34 * near + 0.28 * bank, 0.0, 0.86));
  } else {
    // A volcano that is awake: ash, and here and there a spark.
    c = over(c, vec3(0.15, 0.12, 0.13), 0.34 + 0.12 * cloud);
    float fall = 0.0;
    for (int k = 0; k < 3; k++) fall += flakes(s * (2.8 + float(k) * 2.0), vec2(0.3, 0.32) * (1.0 - float(k) * 0.16), 0.6, k);
    c = over(c, vec3(0.42, 0.39, 0.40) * (0.4 + 0.6 * day), min(0.8, fall) * (1.0 - above));
    c = over(c, vec3(1.0, 0.52, 0.18), flakes(s * 6.0, vec2(-0.12, -0.3), 0.22, 3) * (1.0 - above));
    c = over(c, vec3(0.20, 0.17, 0.18), smoothstep(-0.1, 0.5, cloud) * above * 0.75);
  }
  colour = vec4(c.rgb, c.a * much);
}`;
