/**
 * How a picture is made, step by step: **the only place that says what goes over what.** `draw` of `view.ts` walks `PASSES`, and each gets
 * the view and the same `Frame`.
 *
 * - What a feature draws is no pass. It is a `Drawer` in `drawers.ts`, and its boxes go along with those of the street.
 * - Who adds one puts it in the list, says at its top what it finds and leaves on the card, and gives it something in a moment of
 *   `testmoments.ts`. The names in this order are in `viewmoments.test.ts` too.
 * - A pass that asks something of the `Frame` that another one found has to come after that one: all of the street needs `finds`.
 */
import type { Pass } from "./frame";
import { GROUND } from "./viewground";
import {
  above,
  boxes,
  finds,
  glows,
  houses,
  life,
  rails,
  shadows,
  smallThings,
  through,
  words,
} from "./viewstreet";

/** An empty picture, for what lies flat: in `GROUND` the order says what is on top, so there is no depth. */
const clears: Pass = (me) => {
  const { gl } = me;
  gl.viewport(0, 0, me.lens.width, me.lens.height);
  gl.depthMask(true);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, me.kit.landSheet);
  // Flat things lie on top of each other in this order, without depth.
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
};
/** From here on what is closer hides what is behind it. */
const deepens: Pass = ({ gl }) => {
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
};

export const PASSES: readonly Pass[] = [
  clears,
  ...GROUND,
  deepens,
  finds,
  shadows,
  rails,
  smallThings,
  houses,
  boxes,
  life,
  words,
  through,
  glows,
  above,
];
