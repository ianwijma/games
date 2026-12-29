import type { Gl } from "./gl";
import type { Colour, Paint } from "./look";

/** A canvas of this size, painted with the middle at 0, 0 and `unit` dots for one. */
export function painted(
  width: number,
  height: number,
  unit: number,
  paint: Paint,
  ground?: Colour,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas to paint on");
  if (ground) {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.translate(width / 2, height / 2);
  ctx.scale(unit, unit);
  paint(ctx);
  return canvas;
}

/** After a texture got its picture: how it is read, and its small versions. */
export function finish(gl: Gl, target: number) {
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  // Faces lie flat and are seen askew: without this the numbers wash out.
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharp) gl.texParameterf(target, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.generateMipmap(target);
}
