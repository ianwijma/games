/** A small town drawn by hand: only main roads, a river, a few zones. The streets fill themselves in. */
import { smooth } from "../map/extras";
import { LANDMARK_NAMES, landmarkOf } from "../map/landmarks";
import { ZONE_LABELS, ZONES } from "../map/settings";
import { emptySketch, type Sketch } from "../sketch/sketch";

/** Every zone once, with its name: to see what each one looks like. */
export const ZONE_SAMPLES: Sketch = (() => {
  const [across, down, size] = [8, 5, 300];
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

/** Every landmark once, on a meadow. */
export const LANDMARK_SAMPLES: Sketch = (() => {
  const [across, size] = [6, 340];
  const down = Math.ceil(LANDMARK_NAMES.length / across);
  const [width, height] = [across * size, down * size];
  const sketch: Sketch = {
    ...emptySketch(width, height, "land"),
    name: "All landmarks",
    wild: ZONES.indexOf("grassland"),
    landmarks: [],
  };
  for (let j = 1; j < down; j++) {
    const y = j * size - height / 2;
    sketch.roads.push({ road: 3, line: [-width / 2, y, width / 2, y] });
  }
  for (const i of [2, 4]) {
    const x = i * size - width / 2;
    sketch.roads.push({ road: 3, line: [x, -height / 2, x, height / 2] });
  }
  LANDMARK_NAMES.forEach((kind, i) => {
    const x = (i % across) * size - width / 2 + size / 2;
    const y = Math.floor(i / across) * size - height / 2 + size / 2;
    sketch.landmarks?.push({ kind, x, y, turn: 0 });
    sketch.names.push({ text: landmarkOf(kind).label, x, y: y + size * 0.42 });
  });
  return sketch;
})();

const zone = (name: (typeof ZONES)[number]): number => ZONES.indexOf(name);
/** An outline without sharp corners. */
const soft = (ring: number[]): number[] =>
  smooth(
    Array.from({ length: ring.length / 2 }, (_, i): [number, number] => [
      ring[i * 2] as number,
      ring[i * 2 + 1] as number,
    ]),
    true,
    2,
  )
    .flat()
    .map(Math.round);

/**
 * An island with everything that has to do with height: a snowy mountain with a road that winds up it,
 * rivers with waterfalls, bridges, a ridge with a tunnel through it, and landmarks from all over.
 */
export const MOUNTAIN: Sketch = {
  ...emptySketch(3600, 3600, "water"),
  name: "Mountain Island",
  wild: zone("woodland"),
  cuts: [
    [
      soft([
        -1420, -300, -1380, -900, -900, -1420, -300, -1500, 400, -1500, 1100, -1300, 1460, -800,
        1560, -200, 1400, 400, 1530, 900, 1150, 1300, 700, 1400, 350, 1300, 60, 1390, -420, 1480,
        -950, 1330, -1200, 950, -1520, 500,
      ]),
    ],
  ],
  beaches: [[soft([-1240, 860, -1000, 1280, -420, 1480, -400, 1360, -850, 1190, -1060, 860])]],
  hills: [
    {
      kind: "mountain",
      high: 380,
      ring: [
        -1150, -520, -960, -1010, -480, -1230, 60, -1120, 330, -720, 270, -240, -120, 70, -640, 90,
        -1030, -120,
      ],
    },
    {
      kind: "mountain",
      high: 230,
      ring: [
        560, -640, 780, -700, 960, -560, 1020, -100, 1000, 380, 860, 640, 640, 620, 560, 300, 600,
        -160,
      ],
    },
  ],
  rivers: [
    { wide: 22, line: [-300, -400, -170, -240, -60, -30, 60, 200, 180, 480, 170, 840, 220, 1300] },
    {
      wide: 14,
      line: [-700, -640, -860, -480, -960, -200, -1120, 60, -1060, 300, -1240, 560, -1560, 620],
    },
  ],
  areas: [
    { zone: zone("city-blocks"), shape: [[-520, 620, 130, 640, 130, 1180, -520, 1220]] },
    { zone: zone("downtown"), shape: [[-300, 760, 60, 760, 60, 1040, -300, 1040]] },
    { zone: zone("old-town"), shape: [[260, 720, 760, 760, 740, 1180, 280, 1180]] },
    { zone: zone("village"), shape: [[1080, -480, 1400, -480, 1400, 60, 1080, 60]] },
    { zone: zone("rice-fields"), shape: [[1060, 160, 1330, 200, 1350, 640, 1040, 640]] },
  ],
  roads: [
    // Round the south, over both rivers.
    { road: 2, line: [-1250, 420, -900, 640, -520, 620, 130, 640, 420, 700, 760, 760, 1120, 800] },
    { road: 2, line: [1120, 800, 1220, 660, 1200, 160, 1240, -200, 1200, -620, 900, -980] },
    {
      road: 3,
      line: [-520, 620, -540, 940, -520, 1220, -120, 1240, 130, 1180, 420, 1160, 740, 1180],
    },
    { road: 3, line: [-120, 1240, -110, 900, -120, 630] },
    { road: 3, line: [740, 1180, 760, 760] },
    { road: 3, line: [420, 1160, 420, 700] },
    { road: 4, line: [1240, -200, 1100, -300, 1100, -20, 1220, 0] },
    // Straight up the mountain. The hairpins make themselves.
    { road: 3, line: [-900, 640, -820, 330, -640, 100, -460, -500] },
    // The highway goes through the ridge, not over it.
    { road: 1, line: [420, 700, 400, 420, 410, 260, 450, 170, 520, 110] },
    { road: 1, line: [520, 110, 760, 40, 1060, 70], tunnel: true },
    { road: 1, line: [1060, 70, 1130, 90, 1200, 160] },
    {
      road: 3,
      line: [900, -980, 420, -1260, -200, -1320, -800, -1200, -1160, -780, -1300, -200, -1250, 420],
    },
  ],
  landmarks: [
    { kind: "castle", x: 560, y: 960, turn: 0 },
    { kind: "pagoda", x: 330, y: 560, turn: 0 },
    { kind: "torii", x: -700, y: 1500, turn: 90 },
    { kind: "tokyotower", x: -220, y: 1130, turn: 0 },
    { kind: "eiffel", x: -350, y: 460, turn: 45 },
    { kind: "toriirow", x: 1300, y: -640, turn: 60 },
    { kind: "liberty", x: 1660, y: 900, turn: 135 },
    { kind: "moai", x: 100, y: -1390, turn: 0 },
  ],
  names: [
    { text: "Port Mercy", x: -200, y: 900 },
    { text: "Castle Town", x: 520, y: 1050 },
    { text: "Rice Coast", x: 1230, y: 400 },
  ],
};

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
