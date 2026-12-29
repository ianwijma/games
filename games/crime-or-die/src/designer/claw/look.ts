/**
 * The four claw machines as boxes and paint, in the big pixels of the game: a bright one for children, a dark one that gives no
 * money back, the evidence locker of the police with a line-up on its back wall, and a big one full of bears. Around each of
 * them the arcade goes on. It is only a picture: the physics know the box and the claw alone.
 */
import type { Colour, Facts, Look, Material, Paint, Part, Point, Sign } from "@games/claw";
import type { ClawName } from "../../casino/claw";
import { thingOf } from "./things";

const [INK, STEEL, GOLD] = ["#17101f", "#aeb6cc", "#ffc76a"] as const;
/** Big and wide, because everything is painted in big pixels. */
const LETTERS = 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

const plain = (colour: Colour, dark?: Colour): Material => ({
  kind: "plain",
  colour,
  ...(dark && { dark }),
});
type Ctx = CanvasRenderingContext2D;
const fill = (ctx: Ctx, colour: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
};
const write = (ctx: Ctx, text: string, x: number, y: number, size: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.font = `900 ${size}px ${LETTERS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
};

interface Style {
  /** The boards below and above, the posts, their edges, the floor of the box and its back wall. */
  board: Colour;
  head: Colour;
  post: Colour;
  edge: Colour;
  floor: Colour;
  wall: Colour;
  /** What the header says, and its colours. */
  says: string;
  size: number;
  paper: Colour;
  ink: Colour;
  /** The lamps in turn: on and off. */
  lamps: readonly (readonly [Colour, Colour])[];
  /** On the back wall, in a box of 56 by 66 with its middle at 0, 0. */
  behind: Paint;
  /** On the front board, 64 by 20. */
  front: Paint;
  claw: Look["claw"];
}

/** A star out of two bars. */
const star = (ctx: Ctx, x: number, y: number, r: number, colour: string) => {
  fill(ctx, colour, x - r, y - r / 3, r * 2, (r * 2) / 3);
  fill(ctx, colour, x - r / 3, y - r, (r * 2) / 3, r * 2);
};
/** A heart out of squares, `s` for each. */
const HEART = [".xx.xx.", "xxxxxxx", "xxxxxxx", ".xxxxx.", "..xxx..", "...x..."] as const;
const heart = (ctx: Ctx, x: number, y: number, s: number, colour: string) => {
  for (const [j, row] of HEART.entries()) {
    for (const [i, dot] of [...row].entries()) {
      if (dot === "x") fill(ctx, colour, x + (i - 3.5) * s, y + (j - 3) * s, s * 1.05, s * 1.05);
    }
  }
};
/** Stripes that lean, for a barrier. */
const barrier = (ctx: Ctx, y: number, high: number, one: string, other: string) => {
  fill(ctx, one, -40, y, 80, high);
  ctx.fillStyle = other;
  for (let k = -8; k < 9; k++) {
    ctx.beginPath();
    ctx.moveTo(k * 7, y + high);
    ctx.lineTo(k * 7 + 3.5, y + high);
    ctx.lineTo(k * 7 + 3.5 + high, y);
    ctx.lineTo(k * 7 + high, y);
    ctx.fill();
  }
};

export const STYLES: Record<ClawName, Style> = {
  bright: {
    ...{ board: "#e2558a", head: "#e2558a", post: "#2fb8a8", edge: "#ffe08a" },
    ...{ floor: "#5a3a94", wall: "#3b2a75" },
    ...{ says: "ALL MINE", size: 8.4, paper: "#ffe08a", ink: "#7a1f52" },
    lamps: [
      ["#ffe08a", "#6b4a2a"],
      ["#7be7ff", "#234a66"],
    ],
    behind: (ctx) => {
      for (const [x, y, r, colour] of [
        [-21, -20, 2.6, "#ffe08a"],
        [-8, -26, 1.6, "#ff8ec4"],
        [6, -17, 2.2, "#7be7ff"],
        [20, -24, 1.7, "#ffe08a"],
        [23, -8, 2.4, "#ff8ec4"],
        [-15, -5, 1.6, "#7be7ff"],
        [-24, 6, 2, "#ff8ec4"],
        [2, 0, 1.5, "#ffe08a"],
        [14, 7, 1.8, "#7be7ff"],
      ] as const) {
        star(ctx, x, y, r, colour);
      }
    },
    front: (ctx) => {
      for (let k = -3; k <= 3; k++) star(ctx, k * 9, -2, 2.1, k % 2 ? "#ffe08a" : "#ffffff");
    },
    claw: { hub: "#ffc76a", fingers: "#e8ecf6", tube: STEEL },
  },
  shady: {
    ...{ board: "#2c2440", head: "#221a31", post: "#3a3056", edge: "#6d6a8c" },
    ...{ floor: "#2a4438", wall: "#3a2334" },
    ...{ says: "NO REFUNDS", size: 6.9, paper: "#17101f", ink: "#ff4b5c" },
    lamps: [["#ff4b5c", "#4a1a26"]],
    // A wall of bricks, with something on it that nobody cleaned.
    behind: (ctx) => {
      for (let j = 0; j < 14; j++) {
        for (let i = -4; i < 5; i++) {
          const x = i * 8 + (j % 2) * 4;
          const colour = (i * 5 + j * 3) % 4 === 0 ? "#5a3240" : "#4a2a3a";
          fill(ctx, colour, x - 3.7, -32 + j * 4.7, 7.4, 4.1);
        }
      }
      ctx.save();
      ctx.rotate(-0.12);
      write(ctx, "HA HA", 5, -6, 10, "#8fe388");
      ctx.restore();
    },
    front: (ctx) => {
      // Old stickers.
      for (const [x, y, w, h, colour] of [
        [-24, -5, 9, 6, "#8fe388"],
        [-12, -1, 6, 6, "#c0392f"],
        [10, -6, 8, 5, "#6cc4ff"],
        [21, -1, 7, 7, "#e8a13c"],
      ] as const) {
        fill(ctx, colour, x, y, w, h);
        fill(ctx, INK, x + 1.2, y + h / 2 - 0.6, w - 2.4, 1.2);
      }
    },
    claw: { hub: "#8f5f9e", fingers: "#aeb6cc", tube: "#6d6a8c" },
  },
  evidence: {
    ...{ board: "#31497c", head: "#24406e", post: "#59607c", edge: "#aeb6cc" },
    ...{ floor: "#4a5270", wall: "#c9c2b0" },
    ...{ says: "EVIDENCE", size: 8.4, paper: "#f3ecf7", ink: "#24406e" },
    lamps: [
      ["#5aa2ff", "#1d2f5a"],
      ["#ff4b43", "#5a1f24"],
    ],
    // Whoever lies in here stood before this wall first.
    behind: (ctx) => {
      for (let k = 0; k < 7; k++) {
        const y = 24 - k * 9;
        fill(ctx, k % 2 ? "#8f8878" : "#4a4458", -28, y - 0.6, 56, k % 2 ? 0.8 : 1.4);
        if (k % 2 === 0) {
          write(ctx, `${3 + k / 2}FT`, -21.5, y - 3.6, 5, "#4a4458");
          write(ctx, `${3 + k / 2}FT`, 21.5, y - 3.6, 5, "#4a4458");
        }
      }
    },
    front: (ctx) => barrier(ctx, -6, 7, "#ffd34d", INK),
    claw: { hub: "#59607c", fingers: "#e8ecf6", tube: STEEL },
  },
  giant: {
    ...{ board: "#f0b13c", head: "#f0b13c", post: "#ff6a5e", edge: "#fff0c9" },
    ...{ floor: "#3f94cf", wall: "#7fd0ee" },
    ...{ says: "BIG HUGS", size: 8.4, paper: "#fff0c9", ink: "#d23a5c" },
    lamps: [
      ["#fff0a8", "#7a5a2a"],
      ["#ff8ec4", "#6b2f52"],
    ],
    behind: (ctx) => {
      for (const [x, y, s, colour] of [
        [-17, -18, 1.8, "#ff8ec4"],
        [16, -20, 1.5, "#ffffff"],
        [2, -8, 1.3, "#ff8ec4"],
        [-22, 4, 1.2, "#ffffff"],
        [22, 2, 1.8, "#ff8ec4"],
      ] as const) {
        heart(ctx, x, y, s, colour);
      }
    },
    front: (ctx) => {
      for (let k = -2; k <= 2; k++) heart(ctx, k * 12, -2, 1.1, k % 2 ? "#ffffff" : "#d23a5c");
    },
    claw: { hub: "#ff6a5e", fingers: "#fff0c9", tube: STEEL },
  },
};

/** How thick the posts are, where the header begins and ends, and how low the front board goes. */
const POST = 4.4;
const HEAD = { low: 66, high: 82 };
const FOOT = -26;
/** The numbers of the lamps: below the header from left to right, two on the roof, and the screens around it. */
export const BULBS = 11;
export const LAMP = { bulbs: 0, roof: BULBS, screens: BULBS + 2 } as const;
export const SCREENS = 6;

function cabinet(f: Facts, s: Style, siren: boolean): Part[] {
  const [w, d, { hole }] = [f.halfWidth, f.halfDepth, f];
  const [out, front] = [w + POST, d + POST];
  const [board, post, edge, floor, dark] = [
    plain(s.board),
    plain(s.post),
    plain(s.edge),
    plain(s.floor),
    plain("#0c0713"),
  ];
  const flat = { round: 0 };
  const lamp = (n: number, k: number): Material => {
    const [colour, off] = s.lamps[k % s.lamps.length] as readonly [Colour, Colour];
    return { kind: "lamp", colour, dark: off, lamp: n };
  };
  return [
    // The floor around the hole, and the wall behind.
    { from: [-w, -3, -d], to: [w, 0, hole.z], ...flat, material: floor },
    { from: [hole.x, -3, hole.z], to: [w, 0, d], ...flat, material: floor },
    { from: [-out, FOOT, -d - 3], to: [out, HEAD.high - 2, -d], ...flat, material: plain(s.wall) },
    { from: [-w - 1, FOOT + 1, hole.z - 1], to: [hole.x, -0.1, hole.z], ...flat, material: dark },
    { from: [hole.x, FOOT + 1, hole.z], to: [hole.x + 1, -0.1, d], ...flat, material: dark },
    { from: [-w - 1, FOOT + 1, hole.z], to: [-w, -0.1, d], ...flat, material: dark },
    { from: [-w - 1, FOOT + 1, hole.z], to: [hole.x, FOOT + 2, d], ...flat, material: dark },
    // Its edge, and the top of the glass around it. Glass itself is nothing but noise in big pixels.
    { from: [hole.x - 0.7, -0.5, hole.z], to: [hole.x + 0.5, 0.5, d], ...flat, material: edge },
    { from: [-w, -0.5, hole.z - 0.5], to: [hole.x, 0.5, hole.z + 0.7], ...flat, material: edge },
    {
      from: [hole.x - 0.2, hole.rim - 0.9, hole.z - hole.thick],
      to: [hole.x + hole.thick + 0.2, hole.rim + 0.3, d],
      ...{ ...flat, material: edge },
    },
    {
      from: [-w, hole.rim - 0.9, hole.z - hole.thick - 0.1],
      to: [hole.x + 0.2, hole.rim + 0.3, hole.z + 0.2],
      ...{ ...flat, material: edge },
    },
    { from: [hole.x, 0, hole.z - 1], to: [hole.x + 1, hole.rim, hole.z], ...flat, material: edge },
    ...[-1, 1].flatMap((side): Part[] => {
      const x = (a: number, b: number): [number, number] => (side < 0 ? [-b, -a] : [a, b]);
      const [a, b] = x(w, out);
      const [r, t] = x(w - 1.6, w - 0.1);
      return [
        { from: [a, FOOT, d - 0.5], to: [b, HEAD.low + 2, front], round: 0.5, material: post },
        { from: [a, FOOT, -front], to: [b, HEAD.high - 2, -d + 1], round: 0.5, material: post },
        { from: [a, FOOT, -d], to: [b, 0.8, d], round: 0.4, material: board },
        // The rail that the bar runs on.
        {
          from: [r, f.rail + 0.6, -d + 0.2],
          to: [t, f.rail + 2, d - 0.2],
          ...{ ...flat, material: plain(STEEL) },
        },
      ];
    }),
    // The board in front, its edge, and the header with its lamps.
    { from: [-out, FOOT, d], to: [out, -0.4, front + 0.6], round: 0.5, material: board },
    { from: [-out - 0.4, -0.6, d], to: [out + 0.4, 1.4, front + 1], round: 0.4, material: edge },
    {
      from: [-out, HEAD.low, d],
      to: [out, HEAD.high, front + 0.6],
      round: 0.6,
      material: plain(s.head),
    },
    {
      from: [-out - 0.4, HEAD.low - 0.6, d + 0.4],
      to: [out + 0.4, HEAD.low + 3.2, front + 0.9],
      ...{ ...flat, material: plain(INK) },
    },
    {
      from: [-w + 1, HEAD.low + 4.4, front],
      to: [w - 1, HEAD.high - 1.2, front + 1.2],
      ...{ round: 0.3, material: plain(s.paper) },
    },
    ...Array.from({ length: BULBS }, (_, i): Part => {
      const x = (i / (BULBS - 1) - 0.5) * (out * 2 - 6);
      const [y, z, r] = [HEAD.low + 1.3, front + 1, 1.35];
      return {
        from: [x - r, y - r, z - r],
        to: [x + r, y + r, z + r],
        ...{ round: 0.7, material: lamp(LAMP.bulbs + i, i) },
      };
    }),
    // The two lights on the roof of a police car.
    ...(siren
      ? [-1, 1].map((side, k): Part => {
          const [a, b] = side < 0 ? [-9, -0.4] : [0.4, 9];
          return {
            from: [a, HEAD.high, 4],
            to: [b, HEAD.high + 4, 14],
            ...{ round: 0.8, material: lamp(LAMP.roof + k, k) },
          };
        })
      : []),
    // The bar goes to and fro, and the cart on it from left to right.
    {
      from: [-w + 0.4, f.rail + 1.6, -0.9],
      to: [w - 0.4, f.rail + 3.4, 0.9],
      ...{ ...flat, material: plain(STEEL), moves: "rail" },
    },
    {
      from: [-3.2, f.rail - 0.6, -2.6],
      to: [3.2, f.rail + 4.2, 2.6],
      ...{ round: 0.4, material: plain(s.claw.hub as Colour), moves: "cart" },
    },
  ];
}

/** The hall it stands in: a carpet, and other machines in the dark with their screens on. */
function hall(f: Facts): Part[] {
  const far = -f.halfDepth - 34;
  const colours = ["#4a2f86", "#8a3f3c", "#2f5f6a", "#6a3a6c", "#3a5a3f", "#7a4d2a"] as const;
  const glows = ["#7be7ff", "#8fe388", "#ff8ec4", "#ffe08a", "#7be7ff", "#ff6a5e"] as const;
  return [
    {
      from: [-170, FOOT - 2, far - 30],
      to: [170, FOOT, f.halfDepth + 40],
      ...{ round: 0, material: plain("#2a1b40") },
    },
    {
      from: [-170, FOOT, far - 34],
      to: [170, 130, far - 30],
      round: 0,
      material: plain("#1a1130"),
    },
    // A strip of light along the wall.
    {
      from: [-170, 84, far - 30.2],
      to: [170, 86.5, far - 29.4],
      ...{ round: 0, material: plain("#e2558a") },
    },
    ...Array.from({ length: SCREENS }, (_, k): Part[] => {
      const side = k < SCREENS / 2 ? -1 : 1;
      const x = side * (58 + (k % (SCREENS / 2)) * 35);
      const own = plain(colours[k] as Colour);
      return [
        { from: [x - 13, FOOT, far - 26], to: [x + 13, 60, far], round: 0.6, material: own },
        { from: [x - 13, FOOT, far], to: [x + 13, 14, far + 12], round: 0.6, material: own },
        {
          from: [x - 10, 22, far - 0.4],
          to: [x + 10, 44, far + 0.6],
          round: 0.3,
          material: {
            ...{ kind: "lamp", colour: glows[k] as Colour, dark: INK },
            lamp: LAMP.screens + k,
          },
        },
        {
          from: [x - 13, 50, far],
          to: [x + 13, 58, far + 2],
          ...{ round: 0.3, material: plain(GOLD) },
        },
      ];
    }).flat(),
  ];
}

const signs = (f: Facts, s: Style): Record<string, Sign> => ({
  says: {
    at: [0, (HEAD.low + 4.4 + HEAD.high - 1.2) / 2, f.halfDepth + POST + 1.3],
    ...{ width: f.halfWidth * 2 - 2, height: 10.4, faces: "front", sharp: 8 },
    paint: (ctx) => write(ctx, s.says, 0, 0.3, s.size, s.ink),
  },
  behind: {
    at: [0, 33, -f.halfDepth + 0.06],
    ...{ width: f.halfWidth * 2, height: 66, faces: "front", sharp: 6 },
    paint: s.behind,
  },
  front: {
    at: [0, -10.5, f.halfDepth + POST + 0.7],
    ...{ width: 64, height: 19, faces: "front", sharp: 6 },
    paint: s.front,
  },
});

/**
 * `prizes`: what can lie in it, as places in `PRIZES`, in the order of the kinds of the box. -1 is a paper bag. `pixel`: how big
 * the pixels are now, 1 is usual. The stage asks for it at every `resize`.
 */
export function clawLook(
  kind: ClawName,
  prizes: readonly number[],
  pixel: () => number = () => 1,
): Look {
  const own = STYLES[kind];
  return {
    parts: (f) => [...hall(f), ...cabinet(f, own, kind === "evidence")],
    signs: (f) => signs(f, own),
    toys: prizes.map((prize) => thingOf(prize).look),
    claw: own.claw,
    room: "#120c1e",
    light: {
      // Nearly straight from above, so the shadow of the claw shows where it comes down, and the header has none in the box.
      from: [-0.06, 1, 0.03],
      sun: "#fff0dc",
      strength: 0.86,
      sky: "#e2d8ff",
      ground: "#6d4f8c",
      around: 0.66,
      soft: 4,
    },
    view: {
      tilt: [18, 26],
      wide: 0.27,
      show: (f): Point[] => {
        const [x, z] = [f.halfWidth + POST + 0.5, f.halfDepth + POST];
        const top = HEAD.high + (kind === "evidence" ? 4.5 : 0.6);
        return [
          [-x, top, z],
          [x, top, z],
          [-x, -13, z],
          [x, -13, z],
        ];
      },
    },
    pixels: {
      get size() {
        return 2 * pixel();
      },
      steps: 22,
      line: INK,
    },
  };
}
