/** The machines. The first is the table of the site standing up: wood, felt and brass. The others only look different. */
import { type BonkLook, NAME, PAINT } from "@games/bonk";

const DISPLAY = '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

/** The name of the game on its plate, in the ink that fits it. */
const named =
  (ink: string, under?: string): BonkLook["name"] =>
  (ctx) => {
    ctx.font = `800 6.9px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    if (under) {
      ctx.fillStyle = under;
      ctx.fillText("Bonk a Cop", 0.28, 2.45, NAME.width - 2);
    }
    ctx.fillStyle = ink;
    ctx.fillText("Bonk a Cop", 0, 2.15, NAME.width - 2);
  };

const VIEW: BonkLook["view"] = { tilt: [44, 54], wide: 0.33 };
const FROM: BonkLook["light"]["from"] = [-26, 74, 44];

/** Its felt, wood and brass (`packages/react/src/table.css`). */
export const WOOD: BonkLook = {
  room: "#1a1411",
  light: {
    ...{ from: FROM, sun: "#ffe9c8", strength: 0.92, sky: "#f3e4cf", ground: "#5c4534" },
    ...{ around: 0.46, soft: 4 },
  },
  view: VIEW,
  deck: { kind: "felt", colour: "#23784f", dark: "#154a34" },
  side: { kind: "wood", colour: "#94623a", dark: "#5c391f" },
  trim: { kind: "metal", colour: "#e9b550", dark: "#8f6418" },
  plate: { kind: "metal", colour: "#e9b550", dark: "#a87619" },
  bulb: ["#ffd873", "#5f431c"],
  power: ["#ff5a36", "#4a1a12"],
  name: named("#3a2a10"),
  paint: PAINT,
};

/** A stall at a fair, in the evening. */
export const FAIR: BonkLook = {
  room: "#2a2250",
  light: {
    ...{ from: FROM, sun: "#ffe9c4", strength: 0.94, sky: "#ffdcc8", ground: "#8a4a52" },
    ...{ around: 0.5, soft: 4 },
  },
  view: VIEW,
  deck: { kind: "plain", colour: "#f3d9a4" },
  side: { kind: "plain", colour: "#c9372f" },
  trim: { kind: "plain", colour: "#2f9aa0" },
  plate: { kind: "plain", colour: "#fff1d0" },
  bulb: ["#fff0a0", "#8a5a3a"],
  power: ["#ffd84a", "#6b1d1a"],
  name: named("#c9372f", "#f2b632"),
  paint: PAINT,
};

/** A toy on the floor of a light room. */
export const TOYS: BonkLook = {
  room: "#cfe6ee",
  light: {
    ...{ from: FROM, sun: "#fff6e6", strength: 0.8, sky: "#ffffff", ground: "#c9b8a8" },
    ...{ around: 0.6, soft: 4 },
  },
  view: VIEW,
  deck: { kind: "plain", colour: "#8fd3b6" },
  side: { kind: "plain", colour: "#fbf6ea" },
  trim: { kind: "plain", colour: "#f08a6a" },
  plate: { kind: "plain", colour: "#ffd166" },
  bulb: ["#fff3b0", "#c9b79a"],
  power: ["#ff4438", "#8fa39e"],
  name: named("#3c5a78"),
  paint: { ...PAINT, uniform: "#3f6fd0" },
};

/** Pink sugar and chocolate, with lollipops on top. */
export const CANDY: BonkLook = {
  room: "#f6b3cb",
  light: {
    ...{ from: FROM, sun: "#fff3e2", strength: 0.82, sky: "#fff0f6", ground: "#d99ab0" },
    ...{ around: 0.58, soft: 4 },
  },
  view: VIEW,
  top: "candy",
  deck: { kind: "plain", colour: "#fff1e2" },
  side: { kind: "plain", colour: "#ee7ba6" },
  trim: { kind: "plain", colour: "#6b3d28" },
  plate: { kind: "plain", colour: "#6b3d28" },
  bulb: ["#fff3b0", "#b0577a"],
  power: ["#43d1b4", "#8e4663"],
  name: named("#ffe3ee", "#3f2015"),
  paint: PAINT,
};

/** Where they all come from. Its lights go on when you are at your record. */
export const STATION: BonkLook = {
  room: "#18223a",
  light: {
    ...{ from: FROM, sun: "#fff4e4", strength: 0.92, sky: "#d6e4ff", ground: "#46536e" },
    ...{ around: 0.5, soft: 4 },
  },
  view: VIEW,
  top: "sirens",
  deck: { kind: "plain", colour: "#c3ccd8" },
  side: { kind: "plain", colour: "#1f3a78" },
  trim: { kind: "plain", colour: "#f1f4f8" },
  plate: { kind: "plain", colour: "#f1f4f8" },
  bulb: ["#8fd0ff", "#2b4070"],
  power: ["#ff4a3d", "#4a2230"],
  name: named("#1f3a78"),
  paint: { ...PAINT, uniform: "#4a78d8" },
};

/** Nobody lives there, but nine of them look out. */
export const HAUNTED: BonkLook = {
  room: "#17101f",
  light: {
    ...{ from: FROM, sun: "#ffd9b0", strength: 0.95, sky: "#c9b6f2", ground: "#4a3560" },
    ...{ around: 0.58, soft: 4 },
  },
  view: VIEW,
  top: "pumpkins",
  deck: { kind: "plain", colour: "#75609a" },
  side: { kind: "wood", colour: "#4a3a52", dark: "#2a2032" },
  // Not orange: that is what a ring says for 50.
  trim: { kind: "plain", colour: "#5d8f45" },
  plate: { kind: "plain", colour: "#1d1524" },
  bulb: ["#ffb347", "#54321f"],
  power: ["#ff8a2e", "#4a2a1a"],
  name: named("#ff9a3c", "#4f8a3a"),
  paint: PAINT,
};

/** For who bonked everybody. Red velvet, marble and a lot of gold. */
export const PALACE: BonkLook = {
  room: "#2b0f16",
  light: {
    ...{ from: FROM, sun: "#ffefcf", strength: 0.95, sky: "#ffe9cc", ground: "#6b3a34" },
    ...{ around: 0.5, soft: 4 },
  },
  view: VIEW,
  top: "crown",
  deck: { kind: "felt", colour: "#a3263a", dark: "#6d1525" },
  side: { kind: "metal", colour: "#e0ab42", dark: "#8a5c18" },
  trim: { kind: "plain", colour: "#fbf4e6" },
  plate: { kind: "plain", colour: "#fbf4e6" },
  bulb: ["#fff0b0", "#8a5a2a"],
  power: ["#ff5a4a", "#6a2a1c"],
  name: named("#8c1f30", "#e0ab42"),
  paint: PAINT,
};

/** The street of Crime or Die after dark, in big pixels. */
export const PIXELS: BonkLook = {
  room: "#251c3a",
  light: {
    ...{ from: FROM, sun: "#ffb98a", strength: 1, sky: "#b8b2ea", ground: "#4b3560" },
    ...{ around: 0.62, soft: 4 },
  },
  view: VIEW,
  pixels: { size: 2, steps: 9, line: "#150f26" },
  deck: { kind: "plain", colour: "#6f6890" },
  side: { kind: "plain", colour: "#433d6b" },
  trim: { kind: "plain", colour: "#a34a78" },
  plate: { kind: "plain", colour: "#1f1838" },
  bulb: ["#ffd98a", "#3a2d58"],
  power: ["#ff4f86", "#2a2145"],
  name: named("#ff8ac0", "#4b83d6"),
  paint: { ...PAINT, uniform: "#3f62ad" },
};
