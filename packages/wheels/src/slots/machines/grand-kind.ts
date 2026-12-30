/** What the machine of a grand casino in Crime or Die looks like: black and gold, with lamps like diamonds. */
import type { Kind } from "../kind";
import { ACE, CIGAR, CROWN, DIAMOND, GLASS, grand, MASK, PEARLS } from "./grand";
import { type Ctx, domino, glint, INK, shape, tube } from "./paint";

const round = Math.PI * 2;
const PAINT: Readonly<Record<number, (ctx: Ctx) => void>> = {
  [GLASS]: (ctx) => {
    ctx.rotate(0.2);
    // Wide enough to see from far away what it is.
    shape(ctx, "#f3d37a", () => {
      ctx.moveTo(-0.17, -0.42);
      ctx.lineTo(0.17, -0.42);
      ctx.quadraticCurveTo(0.2, 0.02, 0, 0.1);
      ctx.quadraticCurveTo(-0.2, 0.02, -0.17, -0.42);
      ctx.closePath();
    });
    const foot = () => {
      ctx.moveTo(0, 0.12);
      ctx.lineTo(0, 0.36);
      ctx.moveTo(-0.15, 0.39);
      ctx.lineTo(0.15, 0.39);
    };
    tube(ctx, "#e8f0f6", foot, 0.05, 0.045);
    for (const [x, y] of [
      [-0.05, -0.28],
      [0.06, -0.17],
      [-0.03, -0.06],
    ] as const) {
      glint(ctx, x, y, 0.035);
    }
  },
  [ACE]: (ctx) => {
    ctx.rotate(-0.15);
    shape(ctx, "#fffaf0", () => ctx.roundRect(-0.28, -0.4, 0.56, 0.8, 0.07));
    const spade = () => {
      ctx.moveTo(0, -0.24);
      ctx.bezierCurveTo(0.1, -0.06, 0.22, 0, 0.19, 0.1);
      ctx.quadraticCurveTo(0.1, 0.2, 0.03, 0.1);
      ctx.lineTo(0.08, 0.26);
      ctx.lineTo(-0.08, 0.26);
      ctx.lineTo(-0.03, 0.1);
      ctx.quadraticCurveTo(-0.1, 0.2, -0.19, 0.1);
      ctx.bezierCurveTo(-0.22, 0, -0.1, -0.06, 0, -0.24);
    };
    shape(ctx, INK, spade, 0.02);
  },
  [CIGAR]: (ctx) => {
    ctx.rotate(-0.5);
    shape(ctx, "#7a4a2a", () => ctx.roundRect(-0.44, -0.12, 0.82, 0.24, 0.12));
    shape(ctx, "#e9b550", () => ctx.rect(-0.12, -0.12, 0.19, 0.24), 0.04);
    shape(ctx, "#ff7a3a", () => ctx.arc(0.38, 0, 0.11, 0, round), 0.04);
  },
  [PEARLS]: (ctx) => {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.02 + (i / 8) * 0.96);
      const [x, y] = [Math.cos(a) * 0.36, Math.sin(a) * 0.5 - 0.18];
      shape(ctx, "#f6f0ff", () => ctx.arc(x, y, i === 4 ? 0.13 : 0.09, 0, round), 0.04);
    }
  },
  [CROWN]: (ctx) => {
    shape(ctx, "#f2c53d", () => {
      ctx.moveTo(-0.36, 0.3);
      ctx.lineTo(-0.44, -0.22);
      ctx.lineTo(-0.18, 0.02);
      ctx.lineTo(0, -0.34);
      ctx.lineTo(0.18, 0.02);
      ctx.lineTo(0.44, -0.22);
      ctx.lineTo(0.36, 0.3);
      ctx.closePath();
    });
    for (const [x, colour] of [
      [-0.2, "#d23b3b"],
      [0, "#2f9fc4"],
      [0.2, "#d23b3b"],
    ] as const) {
      shape(ctx, colour, () => ctx.arc(x, 0.18, 0.06, 0, round), 0.035);
    }
  },
  [DIAMOND]: (ctx) => {
    shape(ctx, "#8fe4f5", () => {
      ctx.moveTo(-0.26, -0.3);
      ctx.lineTo(0.26, -0.3);
      ctx.lineTo(0.45, -0.08);
      ctx.lineTo(0, 0.4);
      ctx.lineTo(-0.45, -0.08);
      ctx.closePath();
    });
    ctx.beginPath();
    ctx.moveTo(-0.45, -0.08);
    ctx.lineTo(0.45, -0.08);
    ctx.moveTo(0, -0.3);
    ctx.lineTo(-0.14, -0.08);
    ctx.lineTo(0, 0.4);
    ctx.lineTo(0.14, -0.08);
    ctx.lineTo(0, -0.3);
    ctx.lineWidth = 0.035;
    ctx.strokeStyle = INK;
    ctx.stroke();
    glint(ctx, -0.22, -0.2, 0.06);
  },
  [MASK]: (ctx) => domino(ctx, "#8a1f3d"),
};

const gold = { kind: "metal", colour: "#f0c04a", dark: "#8a5a14" } as const;
export const grandKind: Kind = {
  id: "slot-machine-grand",
  title: "High Society",
  machine: grand,
  paint(ctx, sign) {
    ctx.save();
    PAINT[sign]?.(ctx);
    ctx.restore();
  },
  style: {
    body: { kind: "plain", colour: "#1c1a26" },
    posts: { kind: "metal", colour: "#d8a83a", dark: "#6b4a12" },
    metal: gold,
    tray: { kind: "plain", colour: "#0f2a33" },
    dark: { kind: "plain", colour: "#0a0910" },
    glass: { kind: "glass", colour: "#eaf4f7" },
    ...{ lamps: ["#bff4ff", "#2a4a55"], ink: "#1c1408" },
    ...{ paper: "#fbf6ea", behind: "#e6fbff", held: "#8fe4f5" },
    lever: { rod: gold, ball: { kind: "plain", colour: "#8fe4f5" } },
    coin: gold,
    room: "#0d0c14",
    light: {
      ...{ from: [-14, 34, 40], sun: "#fff6e8", strength: 0.78 },
      ...{ sky: "#f0f6ff", ground: "#5a5560", around: 0.52, soft: 1.6 },
    },
  },
};
