/** Small pixel pictures, drawn by code: one of each kind. A new picture here changes them all. */

export const CELL = 32;
export const COLUMNS = 8;

type Pen = (colour: string, x: number, y: number, w: number, h: number) => void;
type Shades = [string, string, string];

/** A round blob of pixels, lighter at the top left. */
function blob(pen: Pen, cx: number, cy: number, r: number, colours: Shades, seed: number) {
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

/** A neat round disc, for things people made. */
function disc(pen: Pen, cx: number, cy: number, r: number, colour: string) {
  for (let y = Math.floor(-r); y <= r; y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    pen(colour, cx - half, cy + y, half * 2 + 1, 1);
  }
}

/** A line of small squares, for ropes, leaves and legs. */
function line(pen: Pen, colour: string, x0: number, y0: number, x1: number, y1: number, thick = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pen(colour, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), thick, thick);
  }
}

const GREENS: Shades = ["#223f22", "#35602f", "#538244"];

/**
 * Things face right. Nearly white parts take the colour of the thing itself, so one car or towel is
 * enough for all of them. A picture always fills its square, whatever size it gets on the map.
 */
const PICTURES = {
  tree: (pen: Pen) => blob(pen, 15, 15, 14, ["#1d3a26", "#2c5533", "#477a42"], 3),
  bush: (pen: Pen) => {
    blob(pen, 11, 17, 9, GREENS, 1);
    blob(pen, 21, 14, 8, GREENS, 4);
  },
  /** Seen from above: an arm over the road with a lit head. */
  lamp: (pen: Pen) => {
    pen("#1b1626", 14, 14, 4, 18);
    pen("#3a3148", 15, 14, 1, 18);
    pen("#c98a35", 10, 4, 12, 12);
    pen("#ffdf8e", 12, 6, 8, 8);
  },
  hydrant: (pen: Pen) => {
    pen("#7e1f24", 8, 12, 16, 8);
    pen("#c23a34", 10, 8, 12, 16);
    pen("#ef6b52", 12, 10, 8, 8);
    pen("#ffd0a8", 13, 11, 3, 3);
  },
  bin: (pen: Pen) => {
    pen("#1f2a2c", 6, 6, 20, 20);
    pen("#3f5557", 8, 8, 16, 16);
    pen("#14191c", 11, 11, 10, 10);
  },
  bench: (pen: Pen) => {
    pen("#2a1c18", 1, 9, 30, 15);
    for (let i = 0; i < 4; i++) pen(i % 2 ? "#8a5b3c" : "#a06d47", 2, 10 + i * 3, 28, 2);
  },
  car: (pen: Pen) => {
    pen("#120f1a", 1, 8, 30, 16);
    pen("#ffffff", 2, 9, 28, 14);
    pen("#d8d8d8", 2, 20, 28, 3);
    pen("#1a2233", 8, 10, 4, 12);
    pen("#1a2233", 20, 10, 4, 12);
    pen("#33445c", 21, 11, 2, 5);
    pen("#f0f0f0", 12, 11, 8, 10);
    lights(pen, 10, 19);
  },
  person: (pen: Pen) => {
    pen("#1a1420", 9, 4, 13, 24);
    pen("#ffffff", 10, 5, 11, 22);
    pen("#d9a27c", 17, 5, 6, 4);
    pen("#d9a27c", 17, 23, 6, 4);
    pen("#2c1d1a", 10, 10, 12, 12);
    pen("#6b4430", 11, 11, 9, 9);
  },
  /** A grid of loose pixels at the edge. */
  shadow: (pen: Pen) => {
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.sqrt((x - 15.5) * (x - 15.5) + (y - 15.5) * (y - 15.5));
        if (d < 15 && (d < 11 || (x + y) % 2 === 0)) pen("#0d0a18", x, y, 1, 1);
      }
    }
  },
  /** Flat and wide, with sky between the leaves. */
  acacia: (pen: Pen) => {
    for (const [x, y, r] of [
      [9, 12, 8],
      [21, 9, 8],
      [22, 21, 8],
      [10, 22, 7],
    ] as const) {
      blob(pen, x, y, r, ["#4a5226", "#6a7434", "#8f9648"], x);
    }
    line(pen, "#4a3524", 15, 16, 21, 10);
    line(pen, "#4a3524", 15, 16, 10, 21);
  },
  /** Loose tufts of grey-green leaves on pale branches. */
  gum: (pen: Pen) => {
    for (const [x, y] of [
      [7, 9],
      [22, 7],
      [25, 21],
      [10, 24],
    ] as const) {
      line(pen, "#cfc4b4", 16, 16, x, y, 2);
    }
    for (const [x, y, r] of [
      [8, 9, 7],
      [22, 8, 7],
      [24, 21, 7],
      [10, 23, 7],
      [16, 15, 5],
    ] as const) {
      blob(pen, x, y, r, ["#44523c", "#62745a", "#8a9a78"], y);
    }
  },
  /** A round tuft of sharp dry grass. */
  tuft: (pen: Pen) => {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 10 + (i % 3) * 2.5;
      const colour = i % 3 === 0 ? "#8a7c40" : i % 3 === 1 ? "#b5a45a" : "#d6c67c";
      line(pen, colour, 15, 15, 15 + Math.cos(a) * r, 15 + Math.sin(a) * r, 2);
    }
    disc(pen, 15, 15, 4, "#7a6c38");
  },
  tent: (pen: Pen) => {
    pen("#17121f", 3, 5, 26, 22);
    pen("#ffffff", 4, 6, 24, 9);
    pen("#c4c4c4", 4, 16, 24, 10);
    pen("#17121f", 4, 15, 24, 1);
    pen("#2a2233", 23, 13, 5, 6);
  },
  /** A fire in an oil barrel. */
  fire: (pen: Pen) => {
    pen("#1a1216", 7, 7, 18, 18);
    pen("#4a3230", 9, 9, 14, 14);
    pen("#ff8a2e", 10, 10, 12, 12);
    pen("#ffd25e", 13, 12, 6, 8);
    pen("#fff3b0", 15, 14, 3, 3);
  },
  crate: (pen: Pen) => {
    pen("#1d1412", 5, 5, 22, 22);
    pen("#7d5638", 6, 6, 20, 20);
    pen("#5b3d29", 6, 12, 20, 1);
    pen("#5b3d29", 6, 19, 20, 1);
    pen("#96704a", 7, 7, 18, 2);
  },
  /** A lid in the ground with a crack of light round it. */
  hatch: (pen: Pen) => {
    pen("#0f0d14", 4, 4, 24, 24);
    pen("#5fae86", 6, 6, 20, 20);
    pen("#3b3d4a", 7, 7, 17, 17);
    pen("#565a6b", 8, 8, 15, 2);
    pen("#23242e", 13, 14, 6, 3);
  },
  fountain: (pen: Pen) => {
    blob(pen, 15, 15, 15, ["#6d6478", "#8d8398", "#a79db2"], 2);
    blob(pen, 15, 15, 12, ["#24497a", "#2f63a0", "#4f8ccb"], 1);
    blob(pen, 15, 15, 4, ["#8d8398", "#cfe4ff", "#ffffff"], 0);
  },
  van: (pen: Pen) => {
    pen("#120f1a", 0, 6, 32, 20);
    pen("#ffffff", 1, 7, 30, 18);
    pen("#d8d8d8", 1, 21, 30, 4);
    pen("#1a2233", 23, 8, 4, 16);
    pen("#33445c", 24, 9, 2, 7);
    pen("#c9c9cf", 4, 9, 17, 1);
    pen("#c9c9cf", 4, 15, 17, 1);
    lights(pen, 9, 20);
  },
  taxi: (pen: Pen) => {
    pen("#120f1a", 1, 8, 30, 16);
    pen("#e8ae32", 2, 9, 28, 14);
    pen("#b98222", 2, 20, 28, 3);
    pen("#1a2233", 8, 10, 4, 12);
    pen("#1a2233", 20, 10, 4, 12);
    pen("#ffd15c", 12, 11, 8, 10);
    pen("#1d1a24", 14, 13, 3, 6);
    pen("#fff3c4", 15, 14, 1, 4);
    lights(pen, 10, 19);
  },
  pickup: (pen: Pen) => {
    pen("#120f1a", 0, 7, 32, 18);
    pen("#ffffff", 1, 8, 30, 16);
    pen("#2b2530", 2, 10, 12, 12);
    pen("#463c46", 3, 12, 10, 1);
    pen("#463c46", 3, 17, 10, 1);
    pen("#1a2233", 21, 9, 4, 14);
    pen("#d8d8d8", 15, 21, 15, 3);
    lights(pen, 9, 20);
  },
  /** A car that will never drive again. */
  wreck: (pen: Pen) => {
    pen("#120f1a", 1, 8, 29, 16);
    pen("#6d4a3a", 2, 9, 27, 14);
    pen("#8a5a3e", 3, 10, 9, 5);
    pen("#4b3530", 13, 11, 8, 10);
    pen("#17131a", 8, 10, 4, 12);
    pen("#17131a", 20, 11, 3, 10);
    pen("#2a2024", 24, 10, 5, 9);
    pen("#99806a", 25, 12, 2, 4);
    pen("#3c2a28", 4, 18, 5, 4);
  },
  trash: (pen: Pen) => {
    blob(pen, 11, 13, 9, ["#12131a", "#20222c", "#3d4150"], 1);
    blob(pen, 21, 19, 8, ["#141a1c", "#25302f", "#475552"], 3);
    pen("#c8b89a", 5, 24, 4, 3);
    pen("#a7523f", 25, 7, 3, 3);
    pen("#d2cbb8", 17, 27, 5, 2);
  },
  barrel: (pen: Pen) => {
    disc(pen, 15, 15, 14, "#17121c");
    disc(pen, 15, 15, 12, "#ffffff");
    disc(pen, 15, 15, 9, "#e0e0e0");
    pen("#17121c", 19, 13, 4, 4);
  },
  pallet: (pen: Pen) => {
    pen("#1e1613", 2, 2, 28, 28);
    for (let i = 0; i < 5; i++) pen(i % 2 ? "#8c6844" : "#a37b50", 2, 3 + i * 6, 28, 3);
    pen("#5e442f", 14, 2, 3, 28);
  },
  tyres: (pen: Pen) => {
    for (const [x, y] of [
      [10, 10],
      [21, 13],
      [13, 21],
    ] as const) {
      disc(pen, x, y, 9, "#101015");
      disc(pen, x, y, 7, "#2c2c35");
      disc(pen, x, y, 3, "#0a0a0d");
    }
  },
  /** A wooden reel for cable. */
  spool: (pen: Pen) => {
    disc(pen, 15, 15, 15, "#3a2a1f");
    disc(pen, 15, 15, 13, "#97714a");
    pen("#6d4f35", 3, 11, 25, 1);
    pen("#6d4f35", 3, 19, 25, 1);
    disc(pen, 15, 15, 5, "#3a2a1f");
    disc(pen, 15, 15, 2, "#0f0b0e");
  },
  pipes: (pen: Pen) => {
    for (let i = 0; i < 5; i++) {
      pen("#1a1a22", 0, 1 + i * 6, 32, 6);
      pen("#77716f", 1, 2 + i * 6, 30, 4);
      pen("#a8a19b", 1, 2 + i * 6, 30, 1);
    }
  },
  cone: (pen: Pen) => {
    pen("#2a1a18", 4, 4, 24, 24);
    pen("#d9602a", 5, 5, 22, 22);
    disc(pen, 15, 15, 8, "#d8d0c4");
    disc(pen, 15, 15, 5, "#f07a35");
    disc(pen, 15, 15, 2, "#2a1a18");
  },
  /** A grate in the ground that lets warm air out. */
  vent: (pen: Pen) => {
    pen("#0f0d14", 1, 6, 30, 20);
    for (let i = 0; i < 7; i++) pen(i % 2 ? "#4c4756" : "#6a6476", 3 + i * 4, 8, 2, 16);
  },
  boat: (pen: Pen) => {
    for (let y = 0; y < 32; y++) {
      // A pointed bow on the right.
      const side = Math.abs(y - 15.5) / 15.5;
      const nose = Math.round(31 - side * side * 13);
      pen("#17131f", 1, y, nose, 1);
      if (y > 1 && y < 30) pen("#ffffff", 2, y, nose - 2, 1);
      if (y > 6 && y < 25) pen("#a2784e", 4, y, Math.round(20 - side * 9), 1);
    }
    pen("#1a2233", 14, 8, 3, 16);
    pen("#4c6a86", 15, 9, 1, 8);
    pen("#c9b28c", 5, 9, 4, 14);
  },
  bollard: (pen: Pen) => {
    disc(pen, 15, 15, 12, "#0c0a10");
    disc(pen, 14, 14, 9, "#2b2833");
    disc(pen, 12, 12, 3, "#5d586a");
  },
  towel: (pen: Pen) => {
    pen("#ffffff", 0, 0, 32, 32);
    for (const x of [3, 9, 24]) pen("#dccba4", x, 0, 3, 32);
    pen("#c8b48c", 0, 29, 32, 3);
    pen("#b9a27c", 25, 6, 5, 20);
  },
  parasol: (pen: Pen) => {
    for (let y = -15; y <= 15; y++) {
      for (let x = -15; x <= 15; x++) {
        if (x * x + y * y > 236) continue;
        const slice = Math.floor(((Math.atan2(y, x) + Math.PI) / Math.PI) * 4);
        pen(slice % 2 ? "#ffffff" : "#dfd0ae", 15 + x, 15 + y, 1, 1);
      }
    }
    pen("#3a2c26", 15, 15, 2, 2);
  },
  palm: (pen: Pen) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const long = 12 + (i % 3) * 1.5;
      line(pen, "#1f4a2c", 15, 15, 15 + c * long, 15 + s * long, 4);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const long = 11 + (i % 3) * 1.5;
      line(pen, i % 2 ? "#4f8a42" : "#3b7238", 16, 16, 16 + c * long, 16 + s * long, 2);
    }
    disc(pen, 16, 16, 3, "#6b4a2e");
  },
  rock: (pen: Pen) => {
    blob(pen, 13, 17, 12, ["#3b3845", "#5a5665", "#847e8e"], 2);
    blob(pen, 22, 11, 7, ["#3b3845", "#625e6d", "#8d8797"], 4);
  },
  lounger: (pen: Pen) => {
    pen("#8f8578", 0, 3, 32, 26);
    pen("#ffffff", 1, 5, 30, 22);
    for (let i = 0; i < 5; i++) pen("#d2c4a6", 4 + i * 5, 5, 1, 22);
    pen("#cbb48c", 25, 7, 6, 18);
  },
  /** The cloth over a market stall. */
  stall: (pen: Pen) => {
    pen("#1b1420", 0, 0, 32, 32);
    for (let i = 0; i < 5; i++) pen(i % 2 ? "#d8cba9" : "#ffffff", 1 + i * 6, 1, 6, 28);
    pen("#00000055", 1, 15, 30, 1);
    pen("#7c5a3c", 1, 29, 30, 2);
  },
  planter: (pen: Pen) => {
    pen("#29232f", 1, 1, 30, 30);
    pen("#8a8194", 2, 2, 28, 28);
    pen("#3a2a26", 5, 5, 22, 22);
    blob(pen, 16, 16, 10, GREENS, 2);
    for (const [x, y] of [
      [10, 12],
      [19, 9],
      [22, 19],
      [13, 21],
    ] as const) {
      pen("#ffffff", x, y, 3, 3);
    }
  },
  table: (pen: Pen) => {
    for (const y of [2, 24]) {
      pen("#2a1c18", 2, y, 28, 6);
      pen("#8a5b3c", 3, y + 1, 26, 4);
    }
    pen("#2a1c18", 1, 9, 30, 14);
    for (let i = 0; i < 4; i++) pen(i % 2 ? "#a06d47" : "#b77f54", 2, 10 + i * 3, 28, 3);
    pen("#c0392f", 9, 13, 3, 3);
    pen("#e6dcc8", 18, 14, 4, 4);
  },
  trampoline: (pen: Pen) => {
    disc(pen, 15, 15, 15, "#20385e");
    disc(pen, 15, 15, 14, "#3f6fb0");
    disc(pen, 15, 15, 11, "#0f0f16");
    disc(pen, 13, 12, 5, "#22222d");
  },
  clothesline: (pen: Pen) => {
    pen("#6b6474", 0, 2, 2, 28);
    pen("#6b6474", 30, 2, 2, 28);
    const cloth = ["#ffffff", "#d8cba9", "#5f86b8", "#c25a50", "#d8b45c", "#7aa06a"];
    for (let i = 0; i < 3; i++) {
      const y = 6 + i * 9;
      pen("#b8b0bd", 0, y, 32, 1);
      for (let k = 0; k < 4; k++) {
        if ((i + k * 2) % 5 === 4) continue;
        pen(
          cloth[(i * 5 + k * 2) % cloth.length] as string,
          3 + k * 7,
          y - 1,
          5,
          4 + ((i + k) % 3),
        );
      }
    }
  },
  /** A bin on wheels. */
  wheelie: (pen: Pen) => {
    pen("#10151a", 3, 2, 26, 28);
    pen("#ffffff", 5, 4, 22, 24);
    pen("#d9d9d9", 5, 4, 5, 24);
    pen("#10151a", 11, 6, 1, 20);
  },
  hoop: (pen: Pen) => {
    pen("#2a2430", 1, 13, 10, 6);
    pen("#d8d4dc", 10, 3, 4, 26);
    pen("#c23a34", 11, 10, 2, 12);
    disc(pen, 21, 16, 7, "#f0762e");
    disc(pen, 21, 16, 5, "#8d8697");
  },
  /** Round bales of straw. */
  bales: (pen: Pen) => {
    pen("#3f2f16", 0, 3, 32, 26);
    pen("#c79d4a", 1, 4, 30, 24);
    for (let i = 0; i < 6; i++) pen(i % 2 ? "#a98239" : "#dfb661", 1, 4 + i * 4, 30, 2);
    pen("#7d5f29", 10, 4, 1, 24);
    pen("#7d5f29", 21, 4, 1, 24);
  },
  grave: (pen: Pen) => {
    pen("#3d5a36", 4, 8, 28, 16);
    pen("#5b7a4c", 6, 10, 24, 12);
    pen("#1d1a24", 0, 5, 7, 22);
    pen("#9a93a3", 1, 6, 5, 20);
    pen("#c2bbca", 1, 6, 2, 20);
  },
  manhole: (pen: Pen) => {
    disc(pen, 15, 15, 14, "#0d0b13");
    disc(pen, 15, 15, 12, "#2c2836");
    for (let i = 0; i < 4; i++) pen("#403b4d", 7, 7 + i * 5, 17, 2);
  },
  mailbox: (pen: Pen) => {
    pen("#1a1420", 2, 8, 28, 16);
    pen("#ffffff", 3, 9, 26, 14);
    pen("#d9d9d9", 3, 18, 26, 5);
    pen("#c23a34", 20, 4, 3, 6);
  },
  /** Six cars side by side, nose down. */
  newcars: (pen: Pen) => {
    for (let k = 0; k < 6; k++) {
      const x = 1 + k * 5;
      pen("#120f1a", x, 1, 5, 30);
      pen(k % 4 === 3 ? "#d8d4d0" : "#ffffff", x + 1, 2, 3, 28);
      pen("#1a2233", x + 1, 8, 3, 4);
      pen("#1a2233", x + 1, 21, 3, 4);
    }
  },
  /** A round table with four chairs. The chairs take the colour. */
  terrace: (pen: Pen) => {
    for (const [x, y] of [
      [12, 0],
      [12, 24],
      [0, 12],
      [24, 12],
    ] as const) {
      pen("#1d1720", x, y, 8, 8);
      pen("#ffffff", x + 1, y + 1, 6, 6);
    }
    disc(pen, 16, 16, 8, "#1d1720");
    disc(pen, 16, 16, 7, "#b9a58e");
    disc(pen, 15, 15, 4, "#d8c8b0");
    pen("#e6dcc8", 18, 13, 3, 3);
    pen("#8a4a3a", 12, 17, 2, 2);
  },
  rack: (pen: Pen) => {
    pen("#2a2430", 0, 14, 32, 3);
    const cloth = ["#ffffff", "#d8cba9", "#5f86b8", "#c25a50", "#ffffff", "#7aa06a", "#d8b45c"];
    cloth.forEach((c, i) => {
      pen("#1a1420", 2 + i * 4, 4, 4, 24);
      pen(c, 2 + i * 4, 5, 3, 22);
    });
  },
  fruit: (pen: Pen) => {
    pen("#3a2a1f", 0, 2, 32, 28);
    const kinds = ["#c8433a", "#e0a53a", "#6f9a3e", "#d8d06a", "#8a4a86", "#d9762e"];
    kinds.forEach((c, i) => {
      const [x, y] = [1 + (i % 3) * 10, 3 + Math.floor(i / 3) * 13];
      pen("#8a6440", x, y, 10, 12);
      for (let k = 0; k < 9; k++) pen(c, x + 1 + (k % 3) * 3, y + 1 + Math.floor(k / 3) * 3, 2, 2);
    });
  },
  solar: (pen: Pen) => {
    pen("#9a96a6", 0, 1, 32, 30);
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 2; k++) {
        const [x, y] = [1 + i * 8, 2 + k * 14];
        pen("#1b2c52", x, y, 7, 13);
        pen("#2c4678", x, y, 7, 2);
        pen("#24396a", x + 3, y, 1, 13);
      }
    }
  },
  helipad: (pen: Pen) => {
    disc(pen, 15, 15, 15, "#d8d4de");
    disc(pen, 15, 15, 14, "#3c4a56");
    disc(pen, 15, 15, 11, "#d8d4de");
    disc(pen, 15, 15, 10, "#4a5a66");
    pen("#f0ead8", 10, 9, 3, 13);
    pen("#f0ead8", 18, 9, 3, 13);
    pen("#f0ead8", 10, 14, 11, 3);
  },
  pool: (pen: Pen) => {
    pen("#cfc6c2", 0, 0, 32, 32);
    pen("#3f9ac8", 2, 3, 28, 26);
    pen("#62b9dc", 3, 4, 26, 8);
    for (const y of [10, 17, 24]) pen("#8ed0e6", 4, y, 24, 1);
    pen("#e6e0dc", 26, 0, 3, 5);
  },
  // The signs on the roofs of places. Dark round edge, one bright shape.
  markbank: (pen: Pen) => {
    badge(pen, "#1f6b45");
    for (const y of [8, 15, 22]) pen("#f6ecc0", 10, y, 12, 3);
    pen("#f6ecc0", 9, 9, 4, 7);
    pen("#f6ecc0", 19, 17, 4, 7);
    pen("#f6ecc0", 14, 5, 4, 23);
  },
  marksafe: (pen: Pen) => {
    badge(pen, "#6a4390");
    for (let k = 0; k < 8; k++) pen("#f4e6ff", 15 - k, 6 + k, 2 + k * 2, 1);
    pen("#f4e6ff", 10, 14, 12, 10);
    pen("#6a4390", 14, 18, 4, 6);
  },
  markhospital: (pen: Pen) => {
    badge(pen, "#f2eeee");
    pen("#d23b3b", 13, 6, 6, 20);
    pen("#d23b3b", 6, 13, 20, 6);
  },
  markpolice: (pen: Pen) => {
    badge(pen, "#274a9a");
    for (const [x, y, w, h] of [
      [14, 5, 4, 22],
      [5, 12, 22, 4],
      [10, 10, 12, 12],
      [8, 20, 5, 5],
      [19, 20, 5, 5],
    ] as const)
      pen("#ffe08a", x, y, w, h);
    disc(pen, 15, 15, 3, "#274a9a");
  },
  markchop: (pen: Pen) => {
    badge(pen, "#8a4a24");
    // A spanner from corner to corner.
    line(pen, "#f3e4cf", 11, 11, 21, 21, 4);
    pen("#f3e4cf", 6, 6, 8, 8);
    pen("#8a4a24", 6, 6, 4, 4);
    pen("#f3e4cf", 20, 20, 7, 7);
    pen("#8a4a24", 24, 24, 3, 3);
  },
  markspray: (pen: Pen) => {
    badge(pen, "#1f7f88");
    for (let k = 0; k < 8; k++)
      pen("#ff8fc0", 15 - Math.floor(k * 0.75), 5 + k, 2 + Math.floor(k * 1.5), 1);
    disc(pen, 15, 18, 7, "#ff8fc0");
    pen("#ffd6e8", 11, 16, 3, 5);
  },
  /** Only on the map from far away: the jump itself is big enough up close. */
  markjump: (pen: Pen) => {
    badge(pen, "#d8a42e");
    for (let k = 0; k < 8; k++) pen("#241a10", 15 - k, 7 + k, 2 + k * 2, 1);
    for (let k = 0; k < 8; k++) pen("#241a10", 15 - k, 16 + k, 2 + k * 2, 1);
  },
  markstore: (pen: Pen) => {
    badge(pen, "#a8641e");
    pen("#fff0cf", 9, 13, 14, 13);
    pen("#fff0cf", 12, 6, 2, 8);
    pen("#fff0cf", 18, 6, 2, 8);
    pen("#fff0cf", 12, 6, 8, 2);
    pen("#a8641e", 12, 15, 2, 2);
    pen("#a8641e", 18, 15, 2, 2);
  },
  /** Bowls, ramps and rails on smooth concrete. */
  skatepark: (pen: Pen) => {
    pen("#8d8794", 0, 0, 32, 32);
    pen("#a19ba8", 1, 1, 30, 30);
    disc(pen, 8, 9, 7, "#6d6876");
    disc(pen, 8, 9, 5, "#544f5e");
    disc(pen, 8, 9, 2, "#48434f");
    pen("#6d6876", 17, 2, 13, 6);
    pen("#c0bac6", 17, 2, 13, 2);
    pen("#5f7f9a", 18, 13, 12, 6);
    pen("#7fa2be", 18, 13, 12, 2);
    pen("#c25a3c", 3, 21, 14, 2);
    pen("#6d6876", 20, 23, 10, 7);
    pen("#c0bac6", 20, 28, 10, 2);
    pen("#d8b45c", 4, 27, 9, 1);
  },
};

/** The round field of a sign. */
function badge(pen: Pen, colour: string) {
  disc(pen, 15, 15, 15, "#171225");
  disc(pen, 15, 15, 13, colour);
}

function lights(pen: Pen, left: number, right: number) {
  for (const y of [left, right]) {
    pen("#fff2b8", 29, y, 2, 3);
    pen("#d23b3b", 1, y, 1, 3);
  }
}

export type Picture = keyof typeof PICTURES;
const NAMES = Object.keys(PICTURES) as Picture[];
if (NAMES.length > COLUMNS * COLUMNS) throw new Error("The sheet with pictures is full");

/** How a picture is coloured. Stored with its number: `cell + 64 * flag`. */
const FLAGS: Partial<Record<Picture, number>> = {
  // The whole picture takes the colour.
  tree: 1,
  bush: 1,
  palm: 1,
  rock: 1,
  // The bright part gives light.
  lamp: 2,
  fire: 2,
  shadow: 3,
};
export const cellOf = (name: Picture): number => NAMES.indexOf(name) + 64 * (FLAGS[name] ?? 0);

/**
 * All of these are seen from above. Through somebody's own eyes a flat one is only a line, so these stand up
 * and turn along with whoever looks. What is round from above is round from the side too.
 */
const UPRIGHT: readonly Picture[] = [
  ...(["tree", "bush", "palm", "acacia", "gum", "rock", "tuft", "fire"] as const),
];
/** And these are painted on the ground or on a roof. Everything else gets sides: see `SPRITE_VERTEX`. */
const PAINTED: readonly Picture[] = NAMES.filter((n) => n.startsWith("mark"));
const listed = (names: readonly Picture[]) =>
  names.map((n) => `c == ${NAMES.indexOf(n)}`).join(" || ");
export const SPRITE_KINDS = `
bool upright(int c) { return ${listed(UPRIGHT)}; }
bool painted(int c) { return ${listed(PAINTED)}; }
bool person(int c) { return ${listed(["person"])}; }
`;

export function drawSprites(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * COLUMNS;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("No 2D canvas");
  NAMES.forEach((name, i) => {
    const ox = (i % COLUMNS) * CELL;
    const oy = Math.floor(i / COLUMNS) * CELL;
    PICTURES[name]((colour, x, y, w, h) => {
      // Nothing may spill into the picture next to it.
      const [x0, y0] = [Math.max(0, x), Math.max(0, y)];
      const [x1, y1] = [Math.min(CELL, x + w), Math.min(CELL, y + h)];
      if (x1 <= x0 || y1 <= y0) return;
      c.fillStyle = colour;
      c.fillRect(ox + x0, oy + y0, x1 - x0, y1 - y0);
    });
  });
  return canvas;
}
