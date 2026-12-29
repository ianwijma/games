/**
 * The shaders (WebGL 2). Every program that draws in the light shares `LIGHT`: one sun with soft
 * shadows, light from everywhere that gets less in a pile, and the way a screen has colours. A package
 * with things of its own on the stage writes its shaders with `HEAD`, `TURN` and `LIGHT`.
 */
import { LAMPS, MOVERS } from "./look";

export const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\n";

export const LIGHT = `
uniform highp sampler2DShadow uShade;
uniform mat4 uSunMatrix;
uniform vec3 uSunWay, uSun, uSky, uGround, uEye;
uniform float uSoft;

float sunAt(vec3 p, vec2 off) {
  vec4 s = uSunMatrix * vec4(p, 1.0);
  return texture(uShade, vec3(s.xy * 0.5 + 0.5 + off, s.z * 0.5 + 0.5 - 0.0008));
}
/** How much of the sun gets here (x), and how open it is above here (y). */
vec2 open(vec3 p, vec3 n) {
  vec3 q = p + n * (0.05 * uSoft);
  vec2 near = vec2(uSunMatrix[0][0], uSunMatrix[1][1]) * uSoft;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 1.5708;
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
  float sun = 0.0, wide = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 d = turn * vec2(i < 2 ? 1.0 : -1.0, (i & 1) == 0 ? 1.0 : -1.0);
    sun += sunAt(q, d * 0.055 * near);
    wide += sunAt(p + n * (0.28 * uSoft) + vec3(0.0, 0.1 * uSoft, 0.0), d.yx * 0.42 * near);
  }
  vec2 o = vec2(sun, wide) * 0.25;
  if (uSoft > 1.0) {
    // Four are too few for a wide shadow: it would look like a net. So another ring of them, further in.
    vec2 more = vec2(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 d = turn * (i < 2 ? vec2(i == 0 ? 0.75 : -0.75, 0.0) : vec2(0.0, i == 2 ? 0.75 : -0.75));
      more.x += sunAt(q, d * 0.055 * near);
      more.y += sunAt(p + n * (0.28 * uSoft) + vec3(0.0, 0.1 * uSoft, 0.0), d.yx * 0.42 * near);
    }
    o = mix(o, more * 0.25, 0.5);
  }
  return o;
}
/** \`shine\`: how glossy. */
vec3 lit(vec3 base, vec3 p, vec3 n, float shine) {
  vec2 o = open(p, n);
  float towards = max(dot(n, uSunWay), 0.0);
  // Whoever stands in front of the machine brings some light along: what looks at you is not dark.
  vec3 around = mix(uGround, uSky, min(1.0, n.y * 0.5 + 0.5 + max(n.z, 0.0) * 0.45)) * (0.5 + 0.5 * o.y);
  around += uSky * max(n.z, 0.0) * 0.55;
  vec3 c = base * (uSun * towards * o.x + around);
  vec3 h = normalize(uSunWay + normalize(uEye - p));
  return c + uSun * shine * pow(max(dot(n, h), 0.0), 38.0) * o.x;
}
vec3 screen(vec3 c) {
  // The brightest part bends over to white, it is not cut off.
  vec3 over = max(c - 0.8, 0.0);
  c = min(c, 0.8) + over / (1.0 + over * 3.2);
  return pow(c, vec3(1.0 / 2.2));
}
`;

export const TURN = `
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

/** Only how far away from the sun it is. */
export const SHADE_FRAGMENT = `${HEAD}
void main() {}`;

/** The machine: all its boxes in one go. */
export const PART_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aStuff;   // what it is made of, what moves it, its grain or its lamp
layout(location=3) in vec3 aColour;
layout(location=4) in vec3 aDark;
uniform mat4 uCamera;
uniform vec3 uMoves[${MOVERS + 1}];
out vec3 vAt, vLocal, vNormal;
flat out vec3 vStuff, vColour, vDark;
void main() {
  vLocal = aAt;
  vAt = aAt + uMoves[int(aStuff.y)];
  vNormal = aNormal;
  vStuff = aStuff;
  vColour = aColour;
  vDark = aDark;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const PART_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal;
flat in vec3 vStuff, vColour, vDark;
uniform float uLamps[${LAMPS}];
out vec4 colour;
${LIGHT}
float dice(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 base = vColour;
  float shine = 0.0;
  vec3 a = abs(n);
  // The flat coordinates of the side we look at.
  vec2 flatAt = a.y > a.x && a.y > a.z ? vLocal.xz : a.x > a.z ? vLocal.zy : vLocal.xy;
  if (vStuff.x < 0.5) {
    shine = 0.03;
  } else if (vStuff.x < 1.5) {
    // Cloth: a fine grain, and a little unevenness in the large.
    float g = noise(flatAt * 9.0) * 0.6 + noise(flatAt * 23.0) * 0.4;
    float big = noise(flatAt * 0.35);
    base = mix(vDark, vColour, 0.55 + 0.35 * g + 0.25 * big);
  } else if (vStuff.x < 2.5) {
    // Wood: long lines along the grain that wander a little.
    vec3 w = vStuff.z < 0.5 ? vLocal : vStuff.z < 1.5 ? vLocal.yxz : vLocal.zyx;
    vec2 across = w.yz + vec2(noise(vec2(w.x * 0.16, 3.0)), noise(vec2(w.x * 0.13, 9.0))) * 0.9;
    float line = noise(vec2(w.x * 0.22, (across.x + across.y * 0.83) * 2.6));
    float fine = noise(vec2(w.x * 0.9, (across.x * 1.1 + across.y) * 13.0));
    base = mix(vDark, vColour, clamp(line * 0.85 + fine * 0.45 - 0.1, 0.0, 1.0));
    shine = 0.05;
  } else if (vStuff.x > 5.5) {
    // Leather over something soft: small creases, and a wide, dull shine.
    float crease = noise(flatAt * 5.0) * 0.55 + noise(flatAt * 13.0) * 0.45;
    base = mix(vDark, vColour, 0.62 + 0.5 * crease);
    shine = 0.09;
  } else if (vStuff.x > 3.5) {
    // A lamp: glass with a glow in it. It is brightest where you look straight into it.
    float on = uLamps[int(vStuff.z)];
    float in_ = max(dot(n, normalize(uEye - vAt)), 0.0);
    vec3 glass = lit(vDark, vAt, n, 0.25);
    colour = vec4(screen(mix(glass, vColour * (0.55 + 0.9 * in_ * in_), on)), 1.0);
    return;
  } else {
    // Brass: what it mirrors is brighter above than below.
    vec3 r = reflect(normalize(vAt - uEye), n);
    float sky = smoothstep(-0.9, 0.9, r.y) * 0.7 + 0.35 * smoothstep(0.3, 0.9, r.z);
    float brushed = noise(vec2(flatAt.x * 0.8, flatAt.y * 26.0)) * 0.1;
    base = mix(vDark, vColour, clamp(sky + brushed, 0.0, 1.15));
    shine = 0.35;
  }
  colour = vec4(screen(lit(base, vAt, n, shine)), 1.0);
}`;

/** Glass of the machine: you hardly see it straight on, more at its edges, with a slanting light in it. */
export const GLASS_FRAGMENT = `${HEAD}
in vec3 vAt, vLocal, vNormal;
flat in vec3 vStuff, vColour, vDark;
out vec4 colour;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  vec3 see = normalize(uEye - vAt);
  float edge = 1.0 - abs(dot(n, see));
  vec3 a = abs(n);
  vec2 flatAt = a.y > a.x && a.y > a.z ? vLocal.xz : a.x > a.z ? vLocal.zy : vLocal.xy;
  float slant = fract((flatAt.x + flatAt.y * 0.55) * 0.021 + 0.13);
  float shine = smoothstep(0.0, 0.03, slant) * smoothstep(0.2, 0.17, slant) + 0.6 * smoothstep(0.24, 0.25, slant) * smoothstep(0.29, 0.28, slant);
  float much = 0.03 + 0.055 * shine + 0.4 * edge * edge * edge;
  colour = vec4(screen(vColour * (uSky + uSun * 0.6)) * much, much);
}`;

/** Something printed on the machine: a picture with nothing around it. */
export const SIGN_VERTEX = `${HEAD}
uniform mat4 uCamera;
uniform vec3 uMiddle, uRight, uDown;
out vec2 vUv;
out vec3 vAt;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = uMiddle + uRight * (vUv.x - 0.5) + uDown * (vUv.y - 0.5);
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const SIGN_FRAGMENT = `${HEAD}
in vec2 vUv;
in vec3 vAt;
uniform sampler2D uPicture;
uniform vec3 uFaces;
out vec4 colour;
${LIGHT}
void main() {
  vec4 c = texture(uPicture, vUv);
  if (c.a < 0.004) discard;
  colour = vec4(screen(lit(c.rgb / c.a, vAt, uFaces, 0.0)) * c.a, c.a);
}`;

/** Makes chunky pixels of the picture: dark lines where the depth jumps, few steps in a colour. */
export const PIXEL_VERTEX = `${HEAD}
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

export const PIXEL_FRAGMENT = `${HEAD}
uniform sampler2D uImage;
uniform highp sampler2D uDepth;
uniform float uSize, uSteps;
uniform vec4 uLine;
uniform vec2 uRange;
out vec4 colour;
float far(ivec2 p) {
  float z = texelFetch(uDepth, clamp(p, ivec2(0), textureSize(uDepth, 0) - 1), 0).r * 2.0 - 1.0;
  return 2.0 * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy / uSize);
  vec3 c = texelFetch(uImage, min(p, textureSize(uImage, 0) - 1), 0).rgb;
  float here = far(p);
  // A line goes where this pixel is behind one of its neighbours. On a slope one neighbour is as much
  // closer as the other one is further away, so together they say nothing: that is no edge.
  float jump = max(2.0 * here - far(p + ivec2(1, 0)) - far(p - ivec2(1, 0)), 2.0 * here - far(p + ivec2(0, 1)) - far(p - ivec2(0, 1)));
  const int checker[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  float d = (float(checker[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0 - 0.5;
  c = floor(c * uSteps + 0.5 + d * 0.8) / uSteps;
  c = mix(c, uLine.rgb, uLine.a * smoothstep(0.22, 0.5, jump));
  colour = vec4(c, 1.0);
}`;
