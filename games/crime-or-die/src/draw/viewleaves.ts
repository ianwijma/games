/**
 * The leaves of the lands beside the city: everything that grows there, and the opening over whoever is under it. What is in the picture
 * comes from `viewlands.ts`, and how a plant looks from `leaves.ts`. In a world with only the city this does nothing.
 *
 * **Leaves over your head open up, and trunks and bushes stay.** So bushes still hide you from others, and you can see where you walk.
 */
import type { Frame, Pass } from "./frame";
import { makeProgram } from "./gl";
import { LEAF_CELL, LEAF_COLUMNS, LEAF_ROWS, leafSheet } from "./leafsheet";
import { LEAF_FRAGMENT, LEAF_VERTEX, MOST_OPEN, OVER } from "./shaders/leaf";
import type { Viewed } from "./viewstate";

/** Metres round somebody that the leaves over them are open: the owner's word. */
const OPEN = 8;

/** The picture of all leaves on the card. From far away it reads smaller copies, or a forest would flicker. */
function leafTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const made = gl.createTexture();
  const [wide, high] = [LEAF_CELL * LEAF_COLUMNS, LEAF_CELL * LEAF_ROWS];
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, wide, high, 0, gl.RGBA, gl.UNSIGNED_BYTE, leafSheet());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return made;
}

/** Everybody in this picture who gets an opening: whoever plays here first, and then the others that are the closest. */
function heads(me: Viewed, { view }: Frame): { x: number; y: number; h: number }[] {
  const { play, others } = me;
  if (!play || play.inside) return [];
  const { x, y, h } = play.hero;
  const near = others
    .filter((o) => o.shop === 0)
    .filter((o) => o.x > view.x0 && o.x < view.x1 && o.y > view.y0 && o.y < view.y1)
    .map((o) => ({ x: o.x, y: o.y, h: o.h, far: (o.x - x) ** 2 + (o.y - y) ** 2 }))
    .sort((a, b) => a.far - b.far);
  return [{ x, y, h }, ...near.slice(0, MOST_OPEN - 1)];
}

/** Has the card draw with these shaders, and puts the picture of the leaves there. Both are made when the first forest comes in view. */
function begins(me: Viewed, f: Frame, shades: boolean) {
  const { gl, kit } = me;
  // A place of its own: the small things of the city count on what the shadows before this put on the first one.
  gl.activeTexture(gl.TEXTURE5);
  kit.leaf ??= { program: makeProgram(gl, LEAF_VERTEX, LEAF_FRAGMENT), sheet: leafTexture(gl) };
  const p = f.begin(kit.leaf.program);
  gl.bindTexture(gl.TEXTURE_2D, kit.leaf.sheet);
  gl.uniform1i(p.at("uLeaves"), 5);
  gl.uniform1f(p.at("uShades"), shades ? 1 : 0);
  return p;
}

/** The shadow right below a bush. It comes after `shadows`, and counts on the colours that multiply which that one leaves on. */
export const leafShades: Pass = (me, f) => {
  const { gl, sky } = me;
  const seen = me.shores.seen.filter(({ shades }) => shades.mesh.count > 0);
  if (seen.length === 0 || !f.on("show-shadows") || !f.on("show-things")) return;
  const p = begins(me, f, true);
  sky.shade(gl, p);
  gl.uniform1i(p.at("uOpens"), 0);
  // They all lie at one height, so where two overlap it does not get darker.
  for (const { shades } of seen) {
    if (f.visible(shades.bounds)) f.copies(shades.mesh, me.kit.square.count);
  }
  gl.clear(gl.DEPTH_BUFFER_BIT);
};

/** All leaves, over whoever walks below them. Nothing is see-through here: an opening is a hole with a rough edge. */
export const leaves: Pass = (me, f) => {
  const { gl } = me;
  const seen = me.shores.seen.filter(({ leaves: own }) => own.mesh.count > 0);
  if (seen.length === 0 || !f.on("show-things") || f.floor < 0) return;
  const p = begins(me, f, false);
  const all = heads(me, f);
  gl.uniform1i(p.at("uOpens"), all.length);
  all.forEach(({ x, y, h }, i) => {
    const z = me.high(x, y) + h + OVER - f.tells.ground;
    f.spot(`uOpen[${i}]`, (m) => gl.uniform4f(p.at(`uOpen[${i}]`), x - m.x, y - m.y, z, OPEN));
  });
  for (const { leaves: own } of seen) {
    if (!f.visible(own.bounds)) continue;
    f.copies(own.mesh, me.kit.square.count);
    me.stats.things += own.mesh.count;
  }
};
