/** A small town drawn by hand: only main roads, a river, a few zones. The streets fill themselves in. */
import { ZONE_LABELS, ZONES } from "../map/settings";
import { emptySketch, type Sketch } from "../sketch/sketch";

/** Every zone once, with its name: to see what each one looks like. */
export const ZONE_SAMPLES: Sketch = (() => {
  const [across, down, size] = [7, 3, 300];
  const [width, height] = [across * size, down * size];
  const left = (i: number) => i * size - width / 2;
  const top = (j: number) => j * size - height / 2;
  const sketch: Sketch = { ...emptySketch(width, height, "land"), name: "All zones" };
  for (let i = 1; i < across; i++) {
    sketch.roads.push({ road: 3, line: [left(i), -height / 2, left(i), height / 2] });
  }
  for (let j = 1; j < down; j++) {
    sketch.roads.push({ road: 3, line: [-width / 2, top(j), width / 2, top(j)] });
  }
  ZONES.forEach((name, zone) => {
    const [x, y] = [left(zone % across), top(Math.floor(zone / across))];
    sketch.areas.push({ zone, shape: [[x, y, x + size, y, x + size, y + size, x, y + size]] });
    sketch.names.push({ text: ZONE_LABELS[name], x: x + size / 2, y: y + size / 2 });
  });
  return sketch;
})();

export const EXAMPLE: Sketch = {
  ...emptySketch(2400, 2400, "land"),
  name: "River Bend",
  cuts: [
    [
      [
        -1200, 180, -760, 120, -420, 210, -120, 380, 240, 400, 560, 250, 800, 40, 1200, -60, 1200,
        110, 860, 200, 620, 410, 270, 560, -150, 540, -470, 370, -780, 280, -1200, 340,
      ],
    ],
  ],
  areas: [
    { zone: 0, shape: [[-420, -520, 260, -560, 300, 20, -380, 60]] },
    { zone: 5, shape: [[-1200, 420, -560, 420, -420, 1200, -1200, 1200]] },
    { zone: 8, shape: [[420, -560, 860, -600, 900, -200, 520, -120]] },
    { zone: 7, shape: [[700, 500, 1200, 420, 1200, 1200, 620, 1200]] },
    { zone: 2, shape: [[-1200, -1200, -560, -1200, -500, -620, -1200, -560]] },
  ],
  roads: [
    { road: 1, line: [-1200, -860, -500, -800, 300, -880, 900, -760, 1200, -780] },
    { road: 2, line: [-60, -1200, -40, -840, -80, -300, -60, 460, -20, 900, 20, 1200] },
    { road: 2, line: [-1200, -260, -700, -300, -80, -300, 480, -340, 1200, -420] },
    { road: 3, line: [560, -1200, 620, -820, 640, -350, 700, 300, 640, 760, 560, 1200] },
    { road: 3, line: [-700, -1200, -660, -810, -700, -300, -640, 240, -660, 720, -700, 1200] },
    { road: 3, line: [-1200, 740, -660, 720, -30, 780, 640, 760, 1200, 700] },
    { road: 4, line: [-700, 20, -380, 60, -70, 80, 300, 20, 670, -40] },
  ],
};
