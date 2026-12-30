/** The shaders of the drums: paper around a drum, with a lamp behind it, that becomes a smear when it turns. */
import { HEAD, LIGHT } from "@games/stage";

export const DRUM_VERTEX = `${HEAD}
layout(location=0) in vec2 aAt;   // across the drum from -1 to 1, and up along it in rounds
uniform mat4 uCamera;
uniform vec4 uDrum;               // its x, half of its width, its radius, and the signs around it
uniform float uFront, uTurned;
out vec3 vAt, vNormal;
out vec2 vUv;
out float vRow;
void main() {
  float a = aAt.y * 6.2831853;
  vNormal = vec3(0.0, sin(a), cos(a));
  vAt = vec3(uDrum.x + aAt.x * uDrum.y, 0.0, uFront - uDrum.z) + vNormal * uDrum.z;
  vRow = aAt.y * uDrum.w;
  vUv = vec2(aAt.x * 0.5 + 0.5, 1.0 - (vRow + uTurned + 0.5) / uDrum.w);
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

/** Looks that are taken of the paper for a smear. */
const LOOKS = 14;

export const DRUM_FRAGMENT = `${HEAD}
precision highp sampler2DArray;
in vec3 vAt, vNormal;
in vec2 vUv;
in float vRow;
uniform sampler2DArray uPaper;
uniform float uLayer, uSmear, uDim, uHeld;
uniform vec3 uLit, uLamp, uHold;
out vec4 colour;
${LIGHT}
void main() {
  // Where this dot was while the picture was taken. Every dot looks at other moments than the one beside it,
  // or the smear is a row of copies.
  vec3 base = vec3(0.0);
  float other = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < ${LOOKS}; i++) {
    float at = (float(i) + other) / ${LOOKS}.0 - 0.5;
    base += texture(uPaper, vec3(vUv.x, vUv.y + at * uSmear, uLayer)).rgb;
  }
  base /= ${LOOKS}.0;
  // The rows below, on and above the line.
  vec3 inside = smoothstep(vec3(0.5), vec3(0.46), abs(vec3(vRow) - vec3(-1.0, 0.0, 1.0)));
  float on = dot(inside, uLit);
  float dark = uDim * (1.0 - min(on, 1.0));
  // A drum that is held has a bright edge.
  float side = smoothstep(0.88, 0.94, abs(vUv.x * 2.0 - 1.0));
  base = mix(base, uHold, side * uHeld);
  vec3 c = lit(base, vAt, normalize(vNormal), 0.02) * mix(1.0, 0.42, dark);
  c += base * uLamp * (0.10 + 0.95 * on) * mix(1.0, 0.3, dark);
  colour = vec4(screen(c), 1.0);
}`;
