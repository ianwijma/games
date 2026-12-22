/** Small pixel pictures, drawn by code: one of each kind. A new picture here changes them all. */
import { THINGS } from "../map/index";

export const CELL = 32;
export const COLUMNS = 8;

type Pen = (colour: string, x: number, y: number, w: number, h: number) => void;

/** A round blob of pixels, lighter at the top left. */
function blob(
  pen: Pen,
  cx: number,
  cy: number,
  r: number,
  colours: [string, string, string],
  seed: number,
) {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const bump = (((x * 7 + y * 13 + seed) % 5) + 5) % 5;
      const d = Math.sqrt(x * x + y * y);
      if (d > r - bump * 0.45) continue;
      const light = (-x - y) / r + (bump - 2) * 0.25;
      pen(colours[light > 0.55 ? 2 : light > -0.35 ? 1 : 0], cx + x, cy + y, 1, 1);
    }
  }
}

const DRAWINGS: ((pen: Pen) => void)[] = [
  // 0 tree
  (pen) => blob(pen, 15, 15, 14, ["#1d3a26", "#2c5533", "#477a42"], 3),
  // 1 bush
  (pen) => {
    blob(pen, 11, 17, 9, ["#223f22", "#35602f", "#538244"], 1);
    blob(pen, 21, 14, 8, ["#223f22", "#35602f", "#538244"], 4);
  },
  // 2 lamp, seen from above: an arm over the road with a lit head
  (pen) => {
    pen("#1b1626", 14, 14, 4, 18);
    pen("#3a3148", 15, 14, 1, 18);
    pen("#c98a35", 10, 4, 12, 12);
    pen("#ffdf8e", 12, 6, 8, 8);
  },
  // 3 fire hydrant
  (pen) => {
    pen("#7e1f24", 8, 12, 16, 8);
    pen("#c23a34", 10, 8, 12, 16);
    pen("#ef6b52", 12, 10, 8, 8);
    pen("#ffd0a8", 13, 11, 3, 3);
  },
  // 4 bin
  (pen) => {
    pen("#1f2a2c", 6, 6, 20, 20);
    pen("#3f5557", 8, 8, 16, 16);
    pen("#14191c", 11, 11, 10, 10);
  },
  // 5 bench
  (pen) => {
    pen("#2a1c18", 1, 9, 30, 15);
    for (let i = 0; i < 4; i++) pen(i % 2 ? "#8a5b3c" : "#a06d47", 2, 10 + i * 3, 28, 2);
  },
  // 6 car: white parts take the colour of the car
  (pen) => {
    pen("#120f1a", 1, 8, 30, 16);
    pen("#ffffff", 2, 9, 28, 14);
    pen("#d8d8d8", 2, 20, 28, 3);
    pen("#1a2233", 8, 10, 4, 12);
    pen("#1a2233", 20, 10, 4, 12);
    pen("#33445c", 21, 11, 2, 5);
    pen("#f0f0f0", 12, 11, 8, 10);
    pen("#fff2b8", 29, 10, 2, 3);
    pen("#fff2b8", 29, 19, 2, 3);
    pen("#d23b3b", 1, 10, 1, 3);
    pen("#d23b3b", 1, 19, 1, 3);
  },
  // 7 person: white parts take the colour of the coat
  (pen) => {
    pen("#1a1420", 9, 4, 13, 24);
    pen("#ffffff", 10, 5, 11, 22);
    pen("#d9a27c", 17, 5, 6, 4);
    pen("#d9a27c", 17, 23, 6, 4);
    pen("#2c1d1a", 10, 10, 12, 12);
    pen("#6b4430", 11, 11, 9, 9);
  },
  // 8 shadow, as a grid of loose pixels
  (pen) => {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.sqrt((x - 15.5) * (x - 15.5) + (y - 15.5) * (y - 15.5));
        if (d < 15 && (d < 11 || (x + y) % 2 === 0)) pen("#0d0a18", x, y, 1, 1);
      }
    }
  },
  // 9 tent: white parts take the colour of the cloth
  (pen) => {
    pen("#17121f", 3, 5, 26, 22);
    pen("#ffffff", 4, 6, 24, 9);
    pen("#c4c4c4", 4, 16, 24, 10);
    pen("#17121f", 4, 15, 24, 1);
    pen("#2a2233", 23, 13, 5, 6);
  },
  // 10 a fire in an oil barrel
  (pen) => {
    pen("#1a1216", 7, 7, 18, 18);
    pen("#4a3230", 9, 9, 14, 14);
    pen("#ff8a2e", 10, 10, 12, 12);
    pen("#ffd25e", 13, 12, 6, 8);
    pen("#fff3b0", 15, 14, 3, 3);
  },
  // 11 crate
  (pen) => {
    pen("#1d1412", 5, 5, 22, 22);
    pen("#7d5638", 6, 6, 20, 20);
    pen("#5b3d29", 6, 12, 20, 1);
    pen("#5b3d29", 6, 19, 20, 1);
    pen("#96704a", 7, 7, 18, 2);
  },
  // 12 hatch in the ground, a crack of light round the lid
  (pen) => {
    pen("#0f0d14", 4, 4, 24, 24);
    pen("#5fae86", 6, 6, 20, 20);
    pen("#3b3d4a", 7, 7, 17, 17);
    pen("#565a6b", 8, 8, 15, 2);
    pen("#23242e", 13, 14, 6, 3);
  },
  // 13 fountain
  (pen) => {
    blob(pen, 15, 15, 15, ["#6d6478", "#8d8398", "#a79db2"], 2);
    blob(pen, 15, 15, 12, ["#24497a", "#2f63a0", "#4f8ccb"], 1);
    blob(pen, 15, 15, 4, ["#8d8398", "#cfe4ff", "#ffffff"], 0);
  },
];

export const SHADOW = 8;

/** Which picture a kind of thing uses, its size in metres and how high it hangs above the ground. */
export interface SpriteLook {
  cell: number;
  width: number;
  depth: number;
  height: number;
  /** Sizes differ by this part, up and down. */
  vary: number;
  shadow: boolean;
  colours: [number, number, number][];
  /** Light on the ground: red, green, blue, strength, metres across, metres in front of it. */
  glow?: [number, number, number, number, number, number];
}

const PLAIN: [number, number, number][] = [[255, 255, 255]];
const LEAVES: [number, number, number][] = [
  [255, 255, 255],
  [225, 245, 215],
  [255, 235, 200],
];
const CARS: [number, number, number][] = [
  [176, 52, 58],
  [206, 160, 74],
  [62, 92, 140],
  [150, 152, 164],
  [66, 116, 92],
  [96, 62, 118],
  [210, 204, 190],
];
const COATS: [number, number, number][] = [
  [214, 116, 60],
  [74, 100, 172],
  [156, 62, 80],
  [82, 138, 112],
  [200, 176, 110],
];

const tree = { cell: 0, width: 7, depth: 7, height: 5, vary: 0.3, shadow: true, colours: LEAVES };
const bush = {
  cell: 1,
  width: 2.4,
  depth: 2.4,
  height: 0.7,
  vary: 0.3,
  shadow: false,
  colours: LEAVES,
};

const LOOKS_BY_SETTING: Record<string, SpriteLook> = {
  "park-trees": { ...tree, width: 8.5, depth: 8.5, height: 6 },
  "garden-trees": tree,
  "street-trees": { ...tree, width: 5, depth: 5, height: 4.5, vary: 0.15 },
  "park-bushes": bush,
  "garden-bushes": bush,
  "street-lamps": {
    cell: 2,
    width: 1.6,
    depth: 1.6,
    height: 6,
    vary: 0,
    shadow: false,
    colours: PLAIN,
    glow: [255, 176, 84, 120, 17, 1.5],
  },
  benches: { cell: 5, width: 2, depth: 2, height: 0.3, vary: 0, shadow: false, colours: PLAIN },
  bins: { cell: 4, width: 0.9, depth: 0.9, height: 0.8, vary: 0, shadow: false, colours: PLAIN },
  "fire-hydrants": {
    cell: 3,
    width: 0.9,
    depth: 0.9,
    height: 0.6,
    vary: 0,
    shadow: false,
    colours: PLAIN,
  },
  "parked-cars": {
    cell: 6,
    width: 4.5,
    depth: 4.5,
    height: 0.7,
    vary: 0.05,
    shadow: false,
    colours: CARS,
  },
  // Bigger than life, like in the mockups, or you would not see them.
  people: { cell: 7, width: 1.9, depth: 1.9, height: 1, vary: 0.1, shadow: false, colours: COATS },
};

export const SPRITES: SpriteLook[] = THINGS.map((t) => LOOKS_BY_SETTING[t.setting] as SpriteLook);

const small = (cell: number, size: number, more: Partial<SpriteLook> = {}): SpriteLook => ({
  cell,
  width: size,
  depth: size,
  height: 0.8,
  vary: 0,
  shadow: false,
  colours: PLAIN,
  ...more,
});
const TENTS: [number, number, number][] = [
  [86, 116, 160],
  [176, 96, 64],
  [104, 130, 84],
  [150, 140, 150],
];

/** In the order of `SPOT`. `like`: the street thing of about the same size, drawn from as far away. */
export const SPOTS: { look: SpriteLook; like: number }[] = (
  [
    ["street-lamps", LOOKS_BY_SETTING["street-lamps"]],
    ["benches", LOOKS_BY_SETTING.benches],
    ["park-trees", LOOKS_BY_SETTING["street-trees"]],
    ["park-bushes", LOOKS_BY_SETTING["park-bushes"]],
    ["people", LOOKS_BY_SETTING.people],
    ["parked-cars", small(9, 4, { height: 1.4, vary: 0.1, colours: TENTS })],
    ["street-lamps", small(10, 1.5, { glow: [255, 130, 48, 190, 14, 0] })],
    ["benches", small(11, 1.7)],
    ["park-bushes", small(12, 2.6, { height: 0.1, glow: [96, 230, 160, 90, 8, 0] })],
    ["parked-cars", small(13, 10, { height: 0.6, glow: [130, 180, 255, 70, 17, 0] })],
  ] as [string, SpriteLook][]
).map(([setting, look]) => ({ look, like: THINGS.findIndex((t) => t.setting === setting) }));

export function drawSprites(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * COLUMNS;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No 2D canvas");
  DRAWINGS.forEach((draw, i) => {
    const ox = (i % COLUMNS) * CELL;
    const oy = Math.floor(i / COLUMNS) * CELL;
    draw((colour, x, y, w, h) => {
      c.fillStyle = colour;
      c.fillRect(ox + x, oy + y, w, h);
    });
  });
  return canvas;
}
