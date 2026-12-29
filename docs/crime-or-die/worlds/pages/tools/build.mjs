// Bundles the map engine of the branch for the pages, with a camera that can look from the side. The game's
// own files are not touched: the few lines that differ are replaced while bundling.
// Usage: node build.mjs <checkout of t3/crime-or-die-custom-map-research> <out folder>
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [repo, out] = process.argv.slice(2).map((p) => resolve(p));
const vite = createRequire(join(repo, "games/crime-or-die/package.json")).resolve("vite");
const { build } = await import(pathToFileURL(vite).href);
const here = dirname(fileURLToPath(import.meta.url));

const swap = (code, from, to) => {
  if (code.split(from).length !== 2) throw new Error(`Not there exactly once: ${from}`);
  return code.replace(from, () => to);
};
const tilt = {
  name: "look-from-the-side",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("src/draw/shaders.ts")) {
      let made = swap(
        code,
        "/** A spot at z metres above land that is this high. */",
        "uniform vec4 uTurn;\n",
      );
      made = swap(
        made,
        "vec4 placeOn(vec2 p, float ground, float z) {\n  vec2 r = p - uEye.xy;",
        `vec4 placeOn(vec2 p, float ground, float z) {
  vec2 r = p - uEye.xy;
  if (uTurn.x > 0.001) {
    vec2 q = vec2(r.x * uTurn.w - r.y * uTurn.z, r.x * uTurn.z + r.y * uTurn.w);
    float up = ground - uBase + z;
    float w = uEye.z - (q.y * uTurn.x + up * uTurn.y);
    float n = uEye.z * 0.05, f = uEye.z * 12.0;
    return vec4(q.x * uZoom.x, (-q.y * uTurn.y + up * uTurn.x) * uZoom.y, (f + n) / (f - n) * w - 2.0 * f * n / (f - n), w);
  }`,
      );
      // Crowns of trees turn towards you; everything else that is flat stays flat.
      return swap(
        made,
        "  gl_Position = place(p, iSize.z + iSize.w * uTall);\n}`;",
        `  gl_Position = place(p, iSize.z + iSize.w * uTall);
  if (uTurn.x > 0.001 && iSize.z >= 3.5) {
    gl_Position = place(iPos.xy, iSize.z + iSize.w * uTall);
    gl_Position.xy += vec2(aCorner.x, -aCorner.y) * iSize.xy * uGrow * uZoom;
  }
}\`;`,
      );
    }
    if (id.endsWith("src/draw/view.ts")) {
      let made = swap(
        code,
        "const more = this.terrain ? 1.6 : 1;",
        "const turn_ = (globalThis as any).__turn; const more = turn_.tilt > 0.001 ? turn_.far : this.terrain ? 1.6 : 1;",
      );
      made = swap(
        made,
        'gl.uniform1f(p.at("uTime"), seconds);',
        'gl.uniform1f(p.at("uTime"), seconds); gl.uniform4f(p.at("uTurn"), Math.sin(turn_.tilt), Math.cos(turn_.tilt), Math.sin(turn_.spin), Math.cos(turn_.spin));',
      );
      // Look at the middle of a tower instead of at its foot.
      made = swap(
        made,
        'gl.uniform1f(p.at("uBase"), base);',
        'gl.uniform1f(p.at("uBase"), base + (turn_.tilt > 0.001 ? turn_.lift : 0));',
      );
      return swap(
        made,
        "gl.clearColor(0, 0, 0, 1);",
        "gl.clearColor(turn_.sky[0], turn_.sky[1], turn_.sky[2], 1);",
      );
    }
    return null;
  },
};

await build({
  root: here,
  configFile: false,
  logLevel: "warn",
  plugins: [tilt],
  resolve: { alias: { "@game": join(repo, "games/crime-or-die/src") } },
  build: {
    outDir: out,
    // There are other things in that folder.
    emptyOutDir: false,
    lib: {
      entry: join(here, "live.ts"),
      name: "Live",
      formats: ["iife"],
      fileName: () => "live.js",
    },
  },
});
