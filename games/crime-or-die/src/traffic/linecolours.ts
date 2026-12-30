/** The colour of every line of trams, trains, the metro and buses. */
import type { Rgb as Colour } from "../drive/vehicles";
import type { System, TransitLine } from "../map/types";

/** The colours of the lines, in the order of their numbers. */
const LINES: Record<System, Colour[]> = {
  tram: [
    [246, 178, 62],
    [124, 206, 106],
    [240, 120, 78],
    [226, 214, 110],
    [92, 196, 168],
  ],
  express: [
    [94, 190, 255],
    [150, 150, 255],
    [84, 224, 214],
  ],
  metro: [
    [255, 92, 160],
    [188, 116, 255],
    [255, 128, 96],
    [116, 226, 150],
    [250, 214, 90],
  ],
  bus: [
    [214, 72, 66],
    [232, 168, 78],
    [104, 148, 206],
    [120, 176, 120],
  ],
  train: [[226, 58, 78]],
};
/** The line to the next island has a colour of its own, the same on both sides of the water. */
const STRAIT: Colour = [240, 240, 250];

export function lineColour(line: TransitLine, lines: TransitLine[]): Colour {
  if (line.name === "X") return STRAIT;
  const own = lines.filter((l) => l.system === line.system && l.name !== "X").indexOf(line);
  const list = LINES[line.system];
  return list[own % list.length] as Colour;
}
