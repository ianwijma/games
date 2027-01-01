/** The program that draws the lines on a road. */
import { COMMON, LIGHT } from "./shared";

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
