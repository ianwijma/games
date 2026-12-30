/** What the machine of a casino in Crime or Die looks like: dark red and gold, and all that you need for a vault. */
import type { Kind } from "../kind";
import { BAG, DRILL, DYNAMITE, GOLD, heist, KEY, MASK, VAULT } from "./heist";
import { type Ctx, domino, glint, shape, tube } from "./paint";

const round = Math.PI * 2;
const PAINT: Readonly<Record<number, (ctx: Ctx) => void>> = {
  [BAG]: (ctx) => {
    const cloth = "#c9a06a";
    shape(ctx, cloth, () => {
      ctx.moveTo(-0.14, -0.2);
      ctx.bezierCurveTo(-0.5, 0.05, -0.44, 0.42, 0, 0.42);
      ctx.bezierCurveTo(0.44, 0.42, 0.5, 0.05, 0.14, -0.2);
      ctx.closePath();
    });
    shape(ctx, cloth, () => {
      ctx.moveTo(-0.12, -0.2);
      ctx.lineTo(-0.22, -0.42);
      ctx.lineTo(0.22, -0.42);
      ctx.lineTo(0.12, -0.2);
      ctx.closePath();
    });
    ctx.save();
    // Letters smaller than a pixel are not drawn well everywhere.
    ctx.scale(0.01, 0.01);
    ctx.fillStyle = "#2f6b3a";
    ctx.font = "900 44px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("$", 0, 28);
    ctx.restore();
  },
  [DYNAMITE]: (ctx) => {
    for (const x of [-0.24, 0, 0.24]) {
      shape(ctx, "#d23b3b", () => ctx.roundRect(x - 0.11, -0.22, 0.22, 0.62, 0.05));
    }
    shape(ctx, "#2b2140", () => ctx.rect(-0.38, 0.02, 0.76, 0.13), 0.04);
    const fuse = () => {
      ctx.moveTo(0, -0.22);
      ctx.quadraticCurveTo(0.04, -0.4, 0.24, -0.34);
    };
    tube(ctx, "#f4e3bd", fuse, 0.03, 0.03);
    shape(ctx, "#ffd34d", () => ctx.arc(0.27, -0.33, 0.09, 0, round), 0.04);
  },
  [KEY]: (ctx) => {
    ctx.rotate(-0.6);
    const shaft = () => {
      ctx.moveTo(0, -0.06);
      ctx.lineTo(0, 0.42);
      ctx.moveTo(0, 0.4);
      ctx.lineTo(0.16, 0.4);
      ctx.moveTo(0, 0.24);
      ctx.lineTo(0.13, 0.24);
    };
    tube(ctx, "#e9b550", shaft, 0.09);
    tube(ctx, "#e9b550", () => ctx.arc(0, -0.22, 0.17, 0, round), 0.09);
  },
  [DRILL]: (ctx) => {
    shape(ctx, "#4b7fd0", () => ctx.roundRect(-0.38, -0.28, 0.5, 0.26, 0.07));
    shape(ctx, "#2f4f8c", () => ctx.roundRect(-0.32, -0.04, 0.17, 0.42, 0.05));
    shape(ctx, "#c3ccd5", () => {
      ctx.moveTo(0.12, -0.21);
      ctx.lineTo(0.46, -0.15);
      ctx.lineTo(0.12, -0.09);
      ctx.closePath();
    });
  },
  [GOLD]: (ctx) => {
    for (const [x, y] of [
      [-0.22, 0.24],
      [0.22, 0.24],
      [0, -0.02],
    ] as const) {
      shape(ctx, "#f2c53d", () => {
        ctx.moveTo(x - 0.15, y - 0.11);
        ctx.lineTo(x + 0.15, y - 0.11);
        ctx.lineTo(x + 0.22, y + 0.12);
        ctx.lineTo(x - 0.22, y + 0.12);
        ctx.closePath();
      });
    }
    glint(ctx, -0.05, -0.05, 0.05);
  },
  [VAULT]: (ctx) => {
    shape(ctx, "#8b98a8", () => ctx.arc(0, 0, 0.42, 0, round));
    shape(ctx, "#b9c4d0", () => ctx.arc(0, 0, 0.29, 0, round), 0.045);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI + 0.3;
      const [x, y] = [Math.cos(a) * 0.2, Math.sin(a) * 0.2];
      const spoke = () => {
        ctx.moveTo(-x, -y);
        ctx.lineTo(x, y);
      };
      tube(ctx, "#e9b550", spoke, 0.05, 0.03);
    }
    shape(ctx, "#e9b550", () => ctx.arc(0, 0, 0.08, 0, round), 0.04);
  },
  [MASK]: (ctx) => domino(ctx, "#23262d"),
};

const gold = { kind: "metal", colour: "#f0c04a", dark: "#8a5a14" } as const;
export const heistKind: Kind = {
  id: "slot-machine-heist",
  title: "The Heist",
  machine: heist,
  paint(ctx, sign) {
    ctx.save();
    PAINT[sign]?.(ctx);
    ctx.restore();
  },
  style: {
    body: { kind: "plain", colour: "#7d1f2c" },
    posts: { kind: "plain", colour: "#5a1520" },
    metal: gold,
    tray: { kind: "plain", colour: "#3a0f18" },
    dark: { kind: "plain", colour: "#17090e" },
    glass: { kind: "glass", colour: "#f3e4d8" },
    ...{ lamps: ["#ffd873", "#6b3a1c"], ink: "#3a1a10" },
    ...{ paper: "#f7ecd8", behind: "#fff0ce", held: "#ffb93d" },
    lever: { rod: gold, ball: { kind: "plain", colour: "#241720" } },
    coin: gold,
    room: "#1c0d14",
    light: {
      ...{ from: [-14, 34, 40], sun: "#fff0da", strength: 0.76 },
      ...{ sky: "#fff0e0", ground: "#6b4a44", around: 0.5, soft: 1.6 },
    },
  },
};
