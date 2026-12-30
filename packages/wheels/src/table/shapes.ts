/** What stands on a roulette table besides its wheel: chips of clay, and the marker of brass. */
import type { Colour } from "@games/stage";
import { createShape, type Skin } from "../draw/shape";
import { CHIP } from "./chips";

/**
 * A chip of clay in any colour, with six light blocks in its edge. `blocks`: the colour of those. `middle`: whether that is light
 * too, or of the same clay.
 */
export function chipShape(blocks: Colour = "#fff6e2", middle: "light" | "clay" = "light") {
  const { radius, thick } = CHIP;
  const [top, inner, edge] = [thick / 2, radius * 0.6, 0.07];
  const clay: Skin = { kind: "dyed", colour: "#ffffff" };
  const light: Skin = { kind: "plain", colour: blocks };
  const shape = createShape()
    .ring(
      [
        [0.001, top],
        [inner, top],
      ],
      middle === "light" ? light : clay,
      { parts: 30 },
    )
    .ring(
      [
        [inner, top],
        [inner + 0.18, top + 0.02],
      ],
      { kind: "dyed", colour: "#8a8a8a" },
      { parts: 30 },
    );
  const outside = [
    [inner + 0.18, top + 0.02],
    [radius - edge, top + 0.02],
    [radius, top - edge],
    [radius, -top],
  ] as const;
  for (let k = 0; k < 12; k++) {
    const [from, to] = [(k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2];
    const wide = k % 2 === 0 ? -0.06 : 0.06;
    shape.ring(outside, k % 2 === 0 ? light : clay, {
      ...{ parts: 4, span: [from - wide, to + wide] },
    });
  }
  return shape.done();
}

/** The marker that goes on the number that came out: turned metal. */
export const markerShape = (metal: Skin) =>
  createShape()
    .ring(
      [
        [0.001, 5.2],
        [0.7, 5],
        [1, 4.4],
        [0.7, 3.7],
        [0.5, 3],
        [0.7, 2],
        [1.5, 1.1],
        [1.9, 0.6],
        [1.9, 0],
      ],
      metal,
      { smooth: true, parts: 28 },
    )
    .done();
