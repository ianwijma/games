/** What the machine with things of Crime or Die looks like: dark metal and pink lamps. Only for previews, see `street.ts`. */
import type { Kind } from "../kind";
import { type Ctx, glint, INK, shape, tube } from "./paint";
import { CAR, CROWBAR, CUFFS, DONUT, MASK, SAFE, SIREN, street } from "./street";

const round = Math.PI * 2;
const PAINT: Readonly<Record<number, (ctx: Ctx) => void>> = {
  [DONUT]: (ctx) => {
    shape(ctx, "#d79a55", () => ctx.arc(0, 0.02, 0.4, 0, round));
    shape(
      ctx,
      "#ee7fb0",
      () => {
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * round;
          const r = 0.34 + 0.025 * Math.sin(a * 7);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
      },
      0.04,
    );
    for (const [i, colour] of [
      "#fff",
      "#ffe066",
      "#7fd8f0",
      "#fff",
      "#b6f09a",
      "#ffe066",
      "#7fd8f0",
      "#fff",
    ].entries()) {
      const a = (i / 8) * round + 0.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2);
      ctx.lineTo(Math.cos(a + 0.25) * 0.27, Math.sin(a + 0.25) * 0.27);
      ctx.strokeStyle = colour;
      ctx.lineWidth = 0.045;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    shape(ctx, "#efe6da", () => ctx.arc(0, 0.01, 0.12, 0, round), 0.05);
  },
  [CUFFS]: (ctx) => {
    tube(
      ctx,
      "#8d98a4",
      () => {
        ctx.moveTo(-0.06, -0.02);
        ctx.lineTo(0.06, 0.06);
      },
      0.06,
    );
    for (const [x, y] of [
      [-0.23, -0.1],
      [0.23, 0.14],
    ] as const) {
      tube(ctx, "#c3ccd5", () => ctx.arc(x, y, 0.17, 0, round), 0.075, 0.05);
      shape(ctx, "#8d98a4", () => ctx.rect(x - 0.07, y + (y < 0 ? 0.12 : -0.22), 0.14, 0.1), 0.045);
    }
  },
  [SIREN]: (ctx) => {
    for (const [side, colour] of [
      [-1, "#e23b3b"],
      [1, "#3b7fe2"],
    ] as const) {
      shape(ctx, colour, () => {
        ctx.moveTo(0, 0.2);
        ctx.lineTo(0, -0.26);
        ctx.quadraticCurveTo(side * 0.32, -0.26, side * 0.34, 0.2);
        ctx.closePath();
      });
    }
    glint(ctx, -0.13, -0.1, 0.07);
    shape(ctx, "#4b5563", () => ctx.roundRect(-0.42, 0.18, 0.84, 0.17, 0.05));
  },
  [CROWBAR]: (ctx) => {
    ctx.rotate(0.6);
    tube(
      ctx,
      "#c8472f",
      () => {
        ctx.moveTo(-0.13, -0.24);
        ctx.quadraticCurveTo(-0.16, -0.44, 0.02, -0.42);
        ctx.quadraticCurveTo(0.1, -0.4, 0.08, -0.24);
        ctx.lineTo(0.08, 0.36);
        ctx.lineTo(0.02, 0.43);
      },
      0.09,
      0.055,
    );
  },
  [CAR]: (ctx) => {
    ctx.rotate(-0.35);
    for (const x of [-0.24, 0.22]) {
      for (const y of [-0.21, 0.21])
        shape(ctx, INK, () => ctx.rect(x - 0.08, y - 0.05, 0.16, 0.1), 0.02);
    }
    shape(ctx, "#f2b632", () => ctx.roundRect(-0.44, -0.2, 0.88, 0.4, 0.12));
    shape(ctx, "#2f3d4f", () => ctx.roundRect(-0.2, -0.15, 0.36, 0.3, 0.06), 0.035);
    shape(ctx, "#f7cf6b", () => ctx.rect(-0.12, -0.15, 0.18, 0.3), 0.03);
    for (const y of [-0.12, 0.12])
      shape(ctx, "#fff6c9", () => ctx.arc(0.39, y, 0.035, 0, round), 0.025);
  },
  [SAFE]: (ctx) => {
    for (const x of [-0.24, 0.24])
      shape(ctx, "#39424e", () => ctx.rect(x - 0.07, 0.32, 0.14, 0.09), 0.04);
    shape(ctx, "#5d7f8f", () => ctx.roundRect(-0.38, -0.38, 0.76, 0.72, 0.07));
    shape(ctx, "#7fa3b3", () => ctx.roundRect(-0.28, -0.28, 0.56, 0.52, 0.04), 0.04);
    shape(ctx, "#f0c04a", () => ctx.arc(0, -0.02, 0.15, 0, round), 0.05);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * round + 0.4;
      tube(
        ctx,
        "#f0c04a",
        () => {
          ctx.moveTo(0, -0.02);
          ctx.lineTo(Math.cos(a) * 0.19, -0.02 + Math.sin(a) * 0.19);
        },
        0.03,
        0.02,
      );
    }
  },
  [MASK]: (ctx) => {
    shape(ctx, "#23262d", () => {
      ctx.moveTo(-0.3, 0.38);
      ctx.quadraticCurveTo(-0.38, -0.42, 0, -0.42);
      ctx.quadraticCurveTo(0.38, -0.42, 0.3, 0.38);
      ctx.closePath();
    });
    shape(ctx, "#f1c9a5", () => ctx.roundRect(-0.23, -0.16, 0.46, 0.17, 0.08), 0.035);
    for (const x of [-0.11, 0.11])
      shape(ctx, "#fff", () => ctx.ellipse(x, -0.075, 0.06, 0.05, 0, 0, round), 0.025);
    ctx.fillStyle = INK;
    for (const x of [-0.09, 0.13]) {
      ctx.beginPath();
      ctx.arc(x, -0.07, 0.025, 0, round);
      ctx.fill();
    }
    shape(ctx, "#d87a7a", () => ctx.ellipse(0, 0.17, 0.09, 0.04, 0, 0, round), 0.03);
  },
};

export const streetKind: Kind = {
  id: "slot-machine-street",
  title: "Street machine",
  machine: street,
  paint(ctx, sign) {
    ctx.save();
    PAINT[sign]?.(ctx);
    ctx.restore();
  },
  style: {
    body: { kind: "plain", colour: "#33244f" },
    posts: { kind: "plain", colour: "#4a3270" },
    metal: { kind: "metal", colour: "#cfd6e2", dark: "#4a5168" },
    tray: { kind: "plain", colour: "#1d1630" },
    dark: { kind: "plain", colour: "#120d1c" },
    glass: { kind: "glass", colour: "#d9d4f2" },
    ...{ lamps: ["#ff6bbd", "#5a2648"], ink: "#2a1840" },
    ...{ paper: "#e9e3f4", behind: "#ffd9f0", held: "#ff6bbd" },
    lever: {
      rod: { kind: "metal", colour: "#cfd6e2", dark: "#4a5168" },
      ball: { kind: "plain", colour: "#ff5fae" },
    },
    coin: { kind: "metal", colour: "#8fe08b", dark: "#2b6b3a" },
    room: "#120e1b",
    light: {
      ...{ from: [-14, 34, 40], sun: "#f0e4ff", strength: 0.72 },
      ...{ sky: "#e4dcff", ground: "#5a4a75", around: 0.5, soft: 1.6 },
    },
    page: {
      ...{ "--room": "#120e1b", "--felt": "#33244f", "--felt-dark": "#1d1630" },
      ...{ "--felt-light": "#6b4aa0", "--wood-light": "#8a6cc0" },
      ...{ "--brass": "#ff8ac8", "--brass-dark": "#a83a78" },
    },
  },
};
