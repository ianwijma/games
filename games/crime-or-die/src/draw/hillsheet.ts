/** Hills for the graphics card: a picture with per point of the grid how high it is there, and how much light the slope catches. */
import type { Terrain } from "../map/types";

/** Fills that picture. Each land has one of its own. */
export function fillSheet(gl: WebGL2RenderingContext, sheet: WebGLTexture, t: Terrain) {
  const [w, h] = [Math.max(1, t.wide), Math.max(1, t.high)];
  const data = new Float32Array(w * h * 2);
  const up = (i: number, j: number) =>
    t.up[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))] ?? 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const east = (up(i + 1, j) - up(i - 1, j)) / (2 * t.cell);
      const south = (up(i, j + 1) - up(i, j - 1)) / (2 * t.cell);
      // The sun stands in the north-west: what rises towards the south-east faces it.
      const light = (east * 0.65 + south * 0.76) * 3.4;
      data[(j * w + i) * 2] = up(i, j);
      data[(j * w + i) * 2 + 1] = Math.max(-0.5, Math.min(0.34, light));
    }
  }
  gl.bindTexture(gl.TEXTURE_2D, sheet);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, w, h, 0, gl.RG, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}
