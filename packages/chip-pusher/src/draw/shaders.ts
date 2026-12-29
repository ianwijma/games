/** The shaders of the chips and the cards: one shape, many places. The machine is drawn by the stage. */
import { HEAD, LIGHT, TURN } from "@games/stage";

export const PIECE_VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aPicture;
layout(location=3) in vec4 aPlace;   // x y z, and the turn from here
layout(location=4) in vec4 aTurn;    // y z w of the turn, and the picture
uniform mat4 uCamera;
out vec3 vAt, vNormal;
out vec2 vUv;
flat out float vLayer;
out float vSide;
${TURN}
void main() {
  vec4 q = vec4(aPlace.w, aTurn.xyz);
  vAt = aPlace.xyz + turned(q, aAt);
  vNormal = turned(q, aNormal);
  vUv = aPicture.xy;
  vSide = aPicture.z;
  vLayer = aTurn.w;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;

export const PIECE_FRAGMENT = `${HEAD}
precision highp sampler2DArray;
in vec3 vAt, vNormal;
in vec2 vUv;
flat in float vLayer;
in float vSide;
uniform sampler2DArray uPictures;
uniform float uBack;     // the layer of the back, or -1: the same on both sides
uniform float uAround;   // the layer of the sides of a box, or -1: they have no picture
uniform vec4 uEdge;      // the colour of the side, with w = 1 when it has one of its own
out vec4 colour;
${LIGHT}
void main() {
  bool around = vSide > 2.5;
  float layer = around ? max(uAround, 0.0) : vSide > 1.5 && uBack >= 0.0 ? uBack : vLayer;
  vec3 base = texture(uPictures, vec3(vUv, layer)).rgb;
  if ((vSide < 0.5 && uEdge.w > 0.5) || (around && uAround < 0.0)) base = uEdge.rgb;
  colour = vec4(screen(lit(base, vAt, normalize(vNormal), 0.05)), 1.0);
}`;
