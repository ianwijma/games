/**
 * The three places as boxes: the table of the site standing up, a fence at dusk, and a stall at the fair. Only
 * pictures: where the shelves are for the physics is in `shelves.ts`.
 */
import type { Colour, Form, Material, Part, Point, Sign, StageLook } from "@games/stage";
import { PLACES, type Place } from "./shelves";
import { BACK, THICK } from "./stall";

export interface PlaceLook {
  look: StageLook;
  parts: readonly Part[];
  forms?: readonly Form[];
  signs?: Readonly<Record<string, Sign>>;
  show: readonly Point[];
  /** How many lamps it has. */
  lamps: number;
}

/** The letters of the site. */
const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const WOOD: Material = { kind: "wood", colour: "#94623a", dark: "#5c391f" };
const DARK: Material = { kind: "wood", colour: "#7a4e2c", dark: "#442a17" };
const UPRIGHT: Material = { ...DARK, along: "y" };
const BRASS: Material = { kind: "metal", colour: "#e9b550", dark: "#a87619" };
const FELT: Material = { kind: "felt", colour: "#1f6b4a", dark: "#154a34" };
const [ON, OFF]: [Colour, Colour] = ["#ffd873", "#6b4a1c"];

/** The counter before you, where what you throw next lies ready. It is above what falls to the front. */
export const COUNTER = { y: -23, z: 74 };
const counter = (top: Material, front: Material, edge: Material): Part[] => [
  { from: [-70, COUNTER.y - 4, 62], to: [70, COUNTER.y, 87], round: 0.8, material: top },
  { from: [-70, -75, 80], to: [70, COUNTER.y - 3, 86], round: 0.6, material: front },
  {
    from: [-70.5, COUNTER.y - 3.2, 86],
    to: [70.5, COUNTER.y - 0.7, 88],
    round: 0.8,
    material: edge,
  },
];
/** Every shelf of a place, with something along its front. */
const shelves = (id: Place["id"], board: Material, edge: Material | null): Part[] =>
  (PLACES.find((p) => p.id === id)?.planks ?? []).flatMap(({ x, y, wide, deep }): Part[] => {
    const [l, r, f] = [x - wide / 2, x + wide / 2, deep / 2];
    return [
      { from: [l, y - THICK, -f], to: [r, y, f], round: 0.4, material: board },
      ...(edge
        ? [
            {
              from: [l - 0.4, y - THICK - 0.2, f - 0.3] as Point,
              to: [r + 0.4, y - 0.4, f + 0.9] as Point,
              round: 0.7,
              material: edge,
            },
          ]
        : []),
    ];
  });
const sign = (
  at: Point,
  [width, height]: readonly [number, number],
  words: string,
  [size, letters]: readonly [size: number, letters: string],
): Sign => ({
  ...{ at, width, height, faces: "front", sharp: 14 },
  paint: (ctx) => {
    ctx.fillStyle = "#3a2a10";
    ctx.font = `800 ${size}px ${letters}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(words, 0, size * 0.33);
  },
});
const lamp = (x: number, y: number, z: number, r: number, n: number): Part => ({
  from: [x - r, y - r, z - r],
  to: [x + r, y + r, z + r],
  round: r,
  material: { kind: "lamp", colour: ON, dark: OFF, lamp: n },
});

/** From the counter to the board at the top, and both ends of the shelf. */
const show = (top: number, wide: number): Point[] => [
  ...[-wide, wide].flatMap((x): Point[] => [
    [x, top, 14],
    [x, 0, 14],
  ]),
  [-30, COUNTER.y - 5, 87],
  [30, COUNTER.y - 5, 87],
];

// ---------------------------------------------------------------- the table

const table = (letters: string): PlaceLook => ({
  look: {
    room: "#1a1411",
    light: {
      ...{ from: [-0.16, 1, 0.42], sun: "#fff3df", strength: 0.78 },
      ...{ sky: "#fff4e4", ground: "#75655a", around: 0.5, soft: 3.2 },
    },
    view: { tilt: [3, 9], wide: 0.25 },
  },
  parts: [
    { from: [-62, -90, BACK - 3], to: [62, 100, BACK], round: 0, material: FELT },
    ...[-1, 1].map((s): Part => {
      const [a, b] = s < 0 ? [-68, -60] : [60, 68];
      return { from: [a, -90, BACK - 3], to: [b, 87, 20], round: 1, material: UPRIGHT };
    }),
    ...shelves("table", WOOD, BRASS),
    // Something has to carry it.
    ...[-33, 33].map(
      (x): Part => ({
        from: [x - 3, -90, -7],
        to: [x + 3, -THICK, 3],
        round: 0.8,
        material: UPRIGHT,
      }),
    ),
    { from: [-69, 74, 12], to: [69, 88, 21], round: 1.2, material: WOOD },
    { from: [-69.5, 73, 12.5], to: [69.5, 75.4, 21.8], round: 0.9, material: BRASS },
    { from: [-25, 76.8, 20], to: [25, 86.4, 22], round: 0.6, material: BRASS },
    ...counter(WOOD, DARK, BRASS),
  ],
  signs: { name: sign([0, 81.6, 22.1], [48, 9], "Uncanny", [7.4, letters]) },
  show: show(87, 47),
  lamps: 0,
});

// ---------------------------------------------------------------- the fence

/** Blades of grass, each seen from both sides. */
function grass(many: number): Form {
  const [points, triangles]: [number[], number[]] = [[], []];
  let seed = 9;
  const luck = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < many; k++) {
    const [x, z] = [(luck() - 0.5) * 230, -48 + luck() * 100];
    const [high, lean, wide] = [16 + luck() * 22, (luck() - 0.5) * 12, 0.5 + luck() * 0.5];
    const n = points.length / 6;
    for (const [px, py] of [
      [x - wide, -90],
      [x + wide, -90],
      [x + lean, -90 + high],
    ] as const) {
      points.push(px, py, z, 0, 0.6, 0.8);
    }
    triangles.push(n, n + 1, n + 2, n, n + 2, n + 1);
  }
  return { points, triangles, material: { kind: "plain", colour: "#7d8a3d" } };
}
const OLD: Material = { kind: "wood", colour: "#a08258", dark: "#5d4328" };
const fence = (): PlaceLook => {
  let seed = 4;
  const luck = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const leaves: readonly Colour[] = ["#3d5a2e", "#486a34", "#345029"];
  return {
    look: {
      room: "#f0a869",
      light: {
        ...{ from: [-0.75, 0.62, 0.55], sun: "#ffbd7d", strength: 0.95 },
        ...{ sky: "#ffd9b8", ground: "#5a5a40", around: 0.46, soft: 3.2 },
      },
      view: { tilt: [3, 9], wide: 0.25 },
    },
    parts: [
      ...shelves("fence", OLD, null),
      ...[-14, -36].map(
        (y): Part => ({
          from: [-130, y - 4, -1],
          to: [130, y + 4, 3],
          round: 0.5,
          material: { ...OLD, colour: "#927550" },
        }),
      ),
      ...[-37, 37].map(
        (x): Part => ({
          from: [x - 4.5, -90, -6],
          to: [x + 4.5, -THICK, 5],
          round: 0.8,
          material: { ...OLD, along: "y" },
        }),
      ),
      // A hedge: it stops what flies over the fence. Deep in it is dark.
      {
        from: [-160, -92, BACK - 22],
        to: [160, -2, BACK - 14],
        round: 3,
        material: { kind: "felt", colour: "#22331c", dark: "#141f11" },
      },
      ...Array.from({ length: 132 }, (_, i): Part => {
        const [x, r] = [-135 + (i % 33) * 8.4 + luck() * 5, 7 + luck() * 5];
        const y = -66 + Math.floor(i / 33) * 21 + luck() * 13;
        const z = BACK - 9 + luck() * 5;
        return {
          from: [x - r, y - r, z - r],
          to: [x + r, y + r, z + r],
          round: r,
          material: {
            ...{ kind: "felt", colour: leaves[i % 3] as Colour, dark: "#1d2f19" },
          },
        };
      }),
      {
        from: [-200, -96, -120],
        to: [200, -90, 60],
        round: 0,
        material: { kind: "felt", colour: "#5f6c33", dark: "#3d4a22" },
      },
      ...counter(OLD, { ...OLD, colour: "#846843" }, { ...OLD, colour: "#b3946a" }),
    ],
    forms: [grass(420)],
    signs: {
      sky: {
        ...{ at: [0, 92, -104], width: 420, height: 230, faces: "front", sharp: 1.6 },
        paint: (ctx) => {
          const down = ctx.createLinearGradient(0, -115, 0, 115);
          for (const [at, colour] of [
            [0, "#3f3f78"],
            [0.3, "#8d5a86"],
            [0.52, "#e07b5e"],
            [0.72, "#f7b066"],
            [1, "#ffdf9c"],
          ] as const) {
            down.addColorStop(at, colour);
          }
          ctx.fillStyle = down;
          ctx.fillRect(-210, -115, 420, 230);
          // A few thin clouds that catch the last light.
          ctx.fillStyle = "rgb(255 214 170 / 0.35)";
          for (const [x, y, w] of [
            [-70, -30, 70],
            [40, -12, 90],
            [-20, 18, 60],
            [90, -52, 60],
          ] as const) {
            ctx.beginPath();
            ctx.ellipse(x, y, w, 2.6, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      },
    },
    show: show(76, 50),
    lamps: 0,
  };
};

// ---------------------------------------------------------------- the fair

const [RED, CREAM]: [Colour, Colour] = ["#8f221d", "#d8c8a2"];
const PAINTED: Material = { kind: "wood", colour: "#a4372b", dark: "#6b1c16" };
/** The edge of the awning: strips with a round end. */
function awning(y: number, z: number, wide: number, high: number, first: 0 | 1): Form {
  const [points, triangles]: [number[], number[]] = [[], []];
  const r = wide / 2;
  for (let k = -6 + first; k <= 6; k += 2) {
    const x = k * wide;
    const n = points.length / 6;
    const edge: [number, number][] = [
      [x + r, y + high],
      [x - r, y + high],
      ...Array.from({ length: 13 }, (_, i): [number, number] => {
        const a = Math.PI + (i / 12) * Math.PI;
        return [x + Math.cos(a) * r, y + Math.sin(a) * r];
      }),
    ];
    points.push(x, y + high / 2, z, 0, 0, 1);
    for (const [px, py] of edge) points.push(px, py, z, 0, 0, 1);
    for (let i = 0; i < edge.length; i++) {
      triangles.push(n, n + 1 + i, n + 1 + ((i + 1) % edge.length));
    }
  }
  const colour = first === 0 ? RED : CREAM;
  return {
    points,
    triangles,
    material: { kind: "felt", colour, dark: first === 0 ? "#5f1512" : "#b09f7a" },
  };
}
const fair = (): PlaceLook => {
  const row = (many: number, wide: number, y: number, z: number, first: number) =>
    Array.from({ length: many }, (_, i) =>
      lamp((i / (many - 1) - 0.5) * wide, y, z, 1.5, first + i),
    );
  return {
    look: {
      room: "#120b0d",
      light: {
        ...{ from: [-0.12, 1, 0.55], sun: "#ffe2b0", strength: 0.8 },
        ...{ sky: "#ffe3bd", ground: "#6a4438", around: 0.46, soft: 3.2 },
      },
      view: { tilt: [3, 9], wide: 0.25 },
    },
    parts: [
      ...Array.from({ length: 11 }, (_, i): Part => {
        const x = (i - 5.5) * 12;
        const red = i % 2 === 0;
        return {
          from: [x, -90, BACK - 3 - (red ? 0.8 : 0)],
          to: [x + 12, 112, BACK - (red ? 0.8 : 0)],
          round: 0.5,
          material: {
            ...{ kind: "felt", colour: red ? "#5e1614" : "#8f7f60" },
            dark: red ? "#380b0a" : "#66593f",
          },
        };
      }),
      ...[-1, 1].map((s): Part => {
        const [a, b] = s < 0 ? [-68, -60] : [60, 68];
        return {
          from: [a, -90, BACK - 3],
          to: [b, 106, 20],
          round: 1,
          material: { ...PAINTED, along: "y" },
        };
      }),
      ...shelves("fair", WOOD, BRASS),
      // Under the lower shelf is a board with lamps, and the upper one hangs from two rods.
      { from: [-46, -14, 10], to: [46, -3.4, 12.6], round: 0.5, material: PAINTED },
      ...[-31, 31].map(
        (x): Part => ({
          from: [x - 0.8, 44, -9],
          to: [x + 0.8, 100, -7.4],
          round: 0.8,
          material: BRASS,
        }),
      ),
      ...[-33, 33].map(
        (x): Part => ({
          from: [x - 3, -90, -7],
          to: [x + 3, -THICK, 3],
          round: 0.8,
          material: UPRIGHT,
        }),
      ),
      ...row(10, 84, -8.7, 13, 0),
      { from: [-69, 94, 12], to: [69, 102, 21], round: 1, material: PAINTED },
      ...row(12, 118, 93.5, 22.4, 10),
      ...counter(PAINTED, PAINTED, BRASS),
    ],
    forms: [awning(89, 21.4, 11, 10, 0), awning(89, 21.2, 11, 10, 1)],
    show: show(97, 47),
    lamps: 22,
  };
};

const LOOKS = { table, fence, fair } as const satisfies Record<
  Place["id"],
  (letters: string) => PlaceLook
>;
/** `letters`: another font for the sign, for a game that looks different. */
export const lookOf = (id: Place["id"], letters = DISPLAY): PlaceLook => LOOKS[id](letters);
