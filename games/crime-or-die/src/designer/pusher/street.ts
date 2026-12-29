/**
 * The coin pusher as a street at dusk, out of boxes: the table is the road, the shelf a plough, the pins hang on a building
 * with shops below, a tram drops the coins, and what you win falls into the getaway truck. On the roofs at both sides stands
 * somebody who throws things down. It is only a picture: the physics know the table alone.
 */
import type { Colour, Facts, Material, Part, Point, Turn } from "@games/chip-pusher";
import { BLUE, METER } from "../../casino/pusher";
import { windowsOf } from "./push";

const plain = (colour: Colour, dark?: Colour): Material => ({
  kind: "plain",
  colour,
  ...(dark && { dark }),
});
const [NIGHT, HOLE, GOLD, STEEL] = [
  plain("#221a31"),
  plain("#0c0713"),
  plain("#ffc76a"),
  plain("#aeb6cc"),
];
const ROAD = plain("#4a3a6c");
const TRUCK = plain("#c0392f");
const GLASS = plain("#bfe9ff");

/** The numbers of the lamps: the half moon, the shop windows, who throws from both roofs, and the sign in the moon. */
export const LAMP = {
  moon: 0,
  window: METER,
  roof: { left: METER + 16, right: METER + 17 },
  sign: METER + 18,
} as const;

/** How far the houses beside the table go on, and the gap in front of them. */
const [HOUSE, GAP] = [4.2, 2.4] as const;
const ROOF = 7;

/** Where everything above the pins is. The half moon is flat, because the panel is not high. */
export function sky(f: Facts) {
  const pins = f.pins as NonNullable<Facts["pins"]>;
  const long = pins.start + 3.4;
  const low = pins.y + long * Math.cos(pins.lean);
  return {
    /** The lower edge of the sky, and the front of it. */
    low,
    back: pins.z - long * Math.sin(pins.lean),
    /** The half moon: its middle, and how far its lamps are from that. */
    moon: { y: low + 0.9, wide: f.halfWidth - 0.6, high: 6.9 },
    top: low + 9.6,
  };
}

export function street(f: Facts): Part[] {
  const pins = f.pins as NonNullable<Facts["pins"]>;
  return [
    ...road(f),
    ...houses(f),
    ...shops(f, pins),
    ...tram(f, pins),
    ...halfMoon(f),
    ...truck(f),
    ...[-1, 1].flatMap((s) => thrower(f, s)),
  ];
}

function road(f: Facts): Part[] {
  const w = f.halfWidth;
  const floor = f.tray?.floor ?? -9;
  return [
    { from: [-w, -2.2, f.back - 2], to: [w, 0, f.front], round: 0, material: ROAD },
    {
      from: [-w, -1.7, f.front - 0.3],
      to: [w, 0, f.front + 0.24],
      round: 0.05,
      material: GOLD,
    },
    {
      from: [-w, floor, f.front - 1.2],
      to: [w, -1.5, f.front - 0.05],
      round: 0,
      material: HOLE,
    },
    // The plough.
    {
      from: [0.02 - w, 0.02, f.back - f.front],
      to: [w - 0.02, f.shelfTop, 0],
      round: 0.04,
      material: plain("#8576a0"),
      moves: "shelf",
    },
    // It holds the coins while the plough goes back.
    {
      from: [-w, f.shelfTop + 0.06, f.back - 1.2],
      to: [w, 4, f.back - 0.02],
      round: 0.1,
      material: STEEL,
    },
  ];
}

/** The houses at both sides, up to their roofs, and before them the gaps where coins are lost. */
function houses(f: Facts): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + HOUSE];
  const { floor, deep } = f.tray ?? { floor: -9, deep: 12 };
  const end = f.front + deep;
  return [-1, 1].flatMap((s) => {
    const side = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b]);
    const box = (
      [a, b]: [number, number],
      [y0, y1]: [number, number],
      [z0, z1]: [number, number],
      material: Material,
      round = 0.04,
    ): Part => ({ from: [a, y0, z0], to: [b, y1, z1], round, material });
    const [wall, edge] =
      s < 0 ? (["#4a3f78", "#8b84c4"] as const) : (["#8a3f3c", "#d08a80"] as const);
    const back = f.back - 2;
    return [
      box(side(w, out), [floor, ROOF], [back, f.wallEnd], plain(wall)),
      // A roof has an edge.
      box(side(w, w + 0.35), [ROOF, ROOF + 0.45], [back, f.wallEnd], plain(edge)),
      box(side(out - 0.35, out), [ROOF, ROOF + 0.45], [back, f.wallEnd], plain(edge)),
      box(side(w, out), [ROOF, ROOF + 0.45], [f.wallEnd - 0.35, f.wallEnd], plain(edge)),
      // What falls in between is lost.
      box(side(w + GAP, out), [floor - 2, 0.6], [f.wallEnd - 0.5, end + 1], TRUCK, 0.2),
      box(side(w, w + GAP), [floor - 1, floor + 0.6], [f.wallEnd - 1, end], HOLE, 0),
    ];
  });
}

/** A building that leans back, with the pins on it, and below a row of shop windows: one of them is lit. */
function shops(f: Facts, pins: NonNullable<Facts["pins"]>): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + HOUSE];
  const { y, z, start, radius } = pins;
  // All of it stands upright here, and leans back around its lower edge.
  const turn: Turn = { at: [0, y, z], back: pins.lean };
  const top = y + start + 3.6;
  const wall = plain("#31497c");
  const parts: Part[] = [
    { from: [-w, y - 0.5, z - 1.2], to: [w, top, z], round: 0, material: wall, turn },
    {
      from: [-out, f.tray?.floor ?? -9, f.back - 4],
      to: [out, y - 1.2, f.back - 0.9],
      round: 0,
      material: NIGHT,
    },
    { from: [-w, y - 2, f.back - 3], to: [w, y - 0.3, z - 0.25], round: 0.05, material: NIGHT },
  ];
  // The buildings at both sides of it, with their gutters.
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-out, -w] : [w, out];
    const [face, edge] =
      s < 0 ? (["#7a3638", "#b0605c"] as const) : (["#8a5230", "#c08050"] as const);
    parts.push(
      {
        from: [a, y - 1.6, z - 1.6],
        to: [b, top + 0.4, z + 1.1],
        round: 0.05,
        material: plain(face),
        turn,
      },
      {
        from: [a, top + 0.4, z - 1.6],
        to: [b, top + 0.9, z + 1.3],
        round: 0.05,
        material: plain(edge),
        turn,
      },
    );
  }
  for (const { x, up } of pins.at) {
    // A bit thicker than they are, or they are gone between two pixels.
    const r = radius * 1.35;
    parts.push({
      from: [x - r, y + up - r, z - 0.2],
      to: [x + r, y + up + r, z + 0.8],
      round: r * 0.7,
      material: GOLD,
      turn,
    });
  }
  const awnings = ["#e2558a", "#2fb8a8", "#ff6a5e", "#f0b13c"] as const;
  for (const [n, { from, to }] of windowsOf(f).entries()) {
    parts.push(
      {
        from: [from + 0.35, y - 0.2, z - 0.2],
        to: [to - 0.35, y + 1.25, z + 0.04],
        round: 0,
        material: { kind: "lamp", colour: "#ffe08a", dark: "#1a1430", lamp: LAMP.window + n },
        turn,
      },
      // Its awning, over the window.
      {
        from: [from + 0.2, y + 1.3, z - 0.2],
        to: [to - 0.2, y + 1.75, z + 0.42],
        round: 0.05,
        material: plain(awnings[n % awnings.length] as Colour),
        turn,
      },
    );
  }
  return parts;
}

/** What drops the coins is a tram on a high track. */
function tram(f: Facts, pins: NonNullable<Facts["pins"]>): Part[] {
  const w = f.halfWidth;
  const { y, z, start } = pins;
  const turn: Turn = { at: [0, y, z], back: pins.lean };
  const at = y + start;
  const own = (from: Point, to: Point, material: Material, round = 0.05): Part => ({
    ...{ from, to, material, round, turn },
    moves: "slot",
  });
  return [
    {
      from: [-w, at + 0.95, z + 0.1],
      to: [w, at + 1.35, z + 1.1],
      round: 0.05,
      material: plain("#6d6a8c"),
      turn,
    },
    own([-2.6, at + 1.35, z + 0.15], [2.6, at + 3.3, z + 1.7], plain("#e8a13c"), 0.12),
    own([-2.65, at + 1.6, z + 0.1], [2.65, at + 2, z + 1.76], plain("#4a3a94")),
    own([-2.4, at + 3.3, z + 0.3], [2.4, at + 3.55, z + 1.5], plain("#f7d28a")),
    ...[-2.1, -0.95, 0.2, 1.35].map((x) =>
      own([x, at + 2.25, z + 1.6], [x + 0.8, at + 2.95, z + 1.78], GLASS, 0),
    ),
    // The hatch that the coin falls out of.
    own([-1.35, at + 0.8, z + 0.2], [1.35, at + 1.4, z + 1.35], HOLE, 0),
  ];
}

/** Pieces of a ring that together look round. */
const PIECES = 20;

/** The moon that comes up over the city: it fills with light from left to right, and when it is full something falls. */
function halfMoon(f: Facts): Part[] {
  const { low, back, moon, top } = sky(f);
  const out = f.halfWidth + HOUSE;
  const spot = (t: number, more = 0): [number, number] => [
    -(moon.wide + more) * Math.cos(t),
    moon.y + (moon.high + more) * Math.sin(t),
  ];
  const parts: Part[] = [
    // The sky, and far away the city in front of it.
    {
      from: [-out, low - 3, back - 2.4],
      to: [out, top, back - 1],
      round: 0.05,
      material: plain("#241a40"),
    },
    ...(
      [
        [-14.6, 3.2, 3.6],
        [-11, 2.4, 2],
        [-8.2, 2.8, 4.6],
        [-5, 2.2, 1.6],
        [3, 2.4, 1.9],
        [5.8, 2.6, 4.2],
        [8.8, 2.6, 2.4],
        [11.8, 3, 3.9],
      ] as const
    ).map(([x, wide, high], n): Part => {
      return {
        from: [x, low - 1, back - 1.1],
        to: [x + wide, low + high * 0.62, back - 0.8],
        round: 0,
        material: plain(n % 2 ? "#33244f" : "#3b2a5a"),
      };
    }),
  ];
  // The ring that the lamps are on, out of straight pieces.
  for (let k = 0; k < PIECES; k++) {
    const [[ax, ay], [bx, by]] = [spot((Math.PI * k) / PIECES), spot((Math.PI * (k + 1)) / PIECES)];
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    const long = Math.hypot(bx - ax, by - ay) / 2 + 0.12;
    parts.push({
      from: [mx - long, my - 0.62, back - 1],
      to: [mx + long, my + 0.62, back - 0.55],
      round: 0.02,
      material: plain("#6d6a8c"),
      turn: { at: [mx, my, 0], left: Math.atan2(by - ay, bx - ax) },
    });
  }
  for (let i = 0; i < METER; i++) {
    const blue = BLUE.includes(i + 1);
    const last = i === METER - 1;
    const r = blue || last ? 0.72 : 0.5;
    const [x, y] = spot((Math.PI * i) / (METER - 1));
    parts.push({
      from: [x - r, y - r, back - 0.6],
      to: [x + r, y + r, back - 0.1],
      round: r * 0.55,
      material: {
        kind: "lamp",
        colour: blue ? "#6cc4ff" : last ? "#ff6a5e" : "#ffd34d",
        dark: blue ? "#1d3f66" : last ? "#5a2230" : "#4a3524",
        lamp: LAMP.moon + i,
      },
    });
  }
  return parts;
}

/** The back of the truck, open, right below the edge of the road. */
function truck(f: Facts): Part[] {
  const [w, out] = [f.halfWidth, f.halfWidth + HOUSE];
  const { floor, deep, wall } = f.tray ?? { floor: -9, deep: 12, wall: 0.6 };
  const end = f.front + deep;
  const lamp = (x: number, wide: number, colour: Colour): Part => ({
    from: [x, floor + 0.4, end + 3],
    to: [x + wide, floor + 2.2, end + 3.2],
    round: 0,
    material: { kind: "lamp", colour, dark: colour },
  });
  return [
    {
      from: [-w, floor - 2, f.front - 1],
      to: [w, floor, end + 1],
      round: 0,
      material: plain("#352a52"),
    },
    ...Array.from({ length: 7 }, (_, k): Part => {
      const x = -w + 1.6 + (k * (2 * w - 3.2)) / 6;
      return {
        from: [x - 0.35, floor, f.front],
        to: [x + 0.35, floor + 0.14, end],
        round: 0,
        material: plain("#483a6a"),
      };
    }),
    // Its tailgate.
    { from: [-out, floor - 7, end - 0.1], to: [out, -3.6, end + 3], round: 0.2, material: TRUCK },
    {
      from: [-out, floor - 7, end + 2.9],
      to: [out, floor - 0.6, end + 3.6],
      round: 0.1,
      material: STEEL,
    },
    lamp(-out + 0.7, 2.6, "#ff5a48"),
    lamp(-out + 3.5, 1.3, "#ffc76a"),
    lamp(out - 3.3, 2.6, "#ff5a48"),
    lamp(out - 4.8, 1.3, "#ffc76a"),
    ...[-1, 1].map((s): Part => {
      const [a, b] = s < 0 ? [-w - wall, -w] : [w, w + wall];
      return { from: [a, floor, f.front - 0.1], to: [b, -2.6, end], round: 0.1, material: TRUCK };
    }),
  ];
}

/** Whoever stands on the roof with a crate, and the lamp over their head that says when something comes. */
function thrower(f: Facts, s: number): Part[] {
  const at = f.dispensers.find((d) => (d.side === "right" ? 1 : -1) === s);
  if (!at) return [];
  const [x, z] = [s * (f.halfWidth + HOUSE / 2 + 0.1), at.foot[2]];
  const [coat, legs, skin, hair] = (
    s < 0
      ? ["#3f6fd8", "#2c3f78", "#a8704c", "#24408c"]
      : ["#4f9a5a", "#3f6fb8", "#d9a27c", "#ff8a2e"]
  ) as [Colour, Colour, Colour, Colour];
  const box = (
    [x0, x1]: [number, number],
    [y0, y1]: [number, number],
    [z0, z1]: [number, number],
    material: Material,
  ): Part => ({
    from: [x + Math.min(s * x0, s * x1), ROOF + y0, z + z0],
    to: [x + Math.max(s * x0, s * x1), ROOF + y1, z + z1],
    round: 0.05,
    material,
  });
  return [
    box([-0.55, 0.55], [0, 1.5], [-0.8, 0.8], plain(legs)),
    box([-0.7, 0.7], [1.5, 3.3], [-1, 1], plain(coat)),
    // Both arms over the edge.
    box([-1.9, -0.6], [2.4, 3], [-1.15, -0.6], plain(coat)),
    box([-1.9, -0.6], [2.4, 3], [0.6, 1.15], plain(coat)),
    box([-0.6, 0.6], [3.3, 4.5], [-0.65, 0.65], plain(skin)),
    box([-0.7, 0.7], [4.3, 5], [-0.75, 0.75], plain(hair)),
    // What is still to be thrown.
    box([-1, 1.2], [0, 1.5], [2.2, 4.4], plain("#b0844e")),
    box([-1, 1.2], [0.6, 0.9], [2.1, 4.5], plain("#7a5832")),
    // A lantern on a pole.
    box([0.9, 1.2], [0, 6.4], [-2.6, -2.3], plain("#2a2140")),
    {
      ...box([0.2, 1.9], [6.4, 7.4], [-3.2, -1.7], plain("#ffd34d")),
      material: {
        kind: "lamp",
        colour: "#ffe08a",
        dark: "#5a4324",
        lamp: s < 0 ? LAMP.roof.left : LAMP.roof.right,
      },
    },
  ];
}

/** What has to be in the picture. `short`: there is little room, so the truck drives out of it at the bottom. */
export function outline(f: Facts, short: boolean): Point[] {
  const out = f.halfWidth + HOUSE;
  const { top, back } = sky(f);
  const { floor, deep } = f.tray ?? { floor: -9, deep: 12 };
  return [
    [-f.halfWidth, top - 0.4, back],
    [f.halfWidth, top - 0.4, back],
    [-out + 0.8, ROOF, f.wallEnd],
    [out - 0.8, ROOF, f.wallEnd],
    short ? [0, floor, f.front + 8] : [0, -8, f.front + deep + 3],
  ];
}
