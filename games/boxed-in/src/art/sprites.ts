/**
 * Boxed In art set, style "Punchboard": flat cardboard tokens, thick cream die-cut edge, hard offset
 * shadow (no blur), a few flat colours, top-down view. Every piece is a small hand-written SVG string.
 *
 * Units: 1 token width = TOKEN_UNIT (60) viewBox units. Weapons, hands and tokens share one
 * coordinate system, so drawing a weapon sprite at a token's centre (see SPRITE_META.originX/Y)
 * puts it in the token's hands, pointing right (+x). Rotate both around the token centre to aim.
 * Shadows are baked in at SHADOW_OFFSET (3, 4); a rotated sprite rotates its shadow with it.
 */

export const TOKEN_UNIT = 60;
export const SHADOW_OFFSET = [3, 4] as const;

// ---------------------------------------------------------------- ids

export const GUN_IDS = ["pea-pistol", "popper", "scatter", "dart-rifle", "longshot"] as const;
export const MELEE_IDS = ["flick", "rulebook"] as const;
export const ITEM_IDS = [
  "ammo",
  "armour-1",
  "armour-2",
  "armour-3",
  "dice-bag",
  "bandage",
] as const;
export type GunId = (typeof GUN_IDS)[number];
export type MeleeId = (typeof MELEE_IDS)[number];
export type WeaponId = GunId | MeleeId;
export type ItemId = (typeof ITEM_IDS)[number];
export type LootId = WeaponId | ItemId;
export type FaceId = `face-${LootId}`;

export const EFFECT_IDS = [
  "drop-card",
  "glider-shadow",
  "bullet",
  "pellet",
  "tracer",
  "muzzle-flash",
  "hit-spark",
  "knock-out",
  "heard-ring",
  "wall-block",
  "roof-tile",
  "board-felt",
  "board-surface",
  "lid-edge",
] as const;
export type EffectId = (typeof EFFECT_IDS)[number];

export const HUD_IDS = [
  "hud-health",
  "hud-armour",
  "hud-ammo",
  "hud-reload",
  "hud-melee",
  "hud-hop-off",
  "hud-bag",
  "hud-players-left",
  "hud-sound-on",
  "hud-sound-off",
  "hud-leave",
] as const;
export type HudId = (typeof HUD_IDS)[number];

export type TokenShape =
  | "circle"
  | "square"
  | "triangle"
  | "star"
  | "diamond"
  | "cross"
  | "ring"
  | "hexagon"
  | "pentagon"
  | "heart"
  | "moon"
  | "bolt"
  | "plus"
  | "bars"
  | "dots"
  | "drop"
  | "chevron"
  | "bowtie"
  | "half"
  | "arrow";

export interface PlayerStyle {
  colour: string;
  shape: TokenShape;
  name: string;
}

/** 20 colour + shape pairs. The shape is never optional: colour alone must not identify a player. */
export const PLAYER_STYLES = [
  { colour: "#c44a32", shape: "circle", name: "red" },
  { colour: "#3b82c4", shape: "square", name: "blue" },
  { colour: "#2f9e5f", shape: "triangle", name: "green" },
  { colour: "#e0ab45", shape: "star", name: "gold" },
  { colour: "#8b5fbf", shape: "diamond", name: "purple" },
  { colour: "#e8843c", shape: "cross", name: "orange" },
  { colour: "#2fa5a0", shape: "ring", name: "teal" },
  { colour: "#c0479a", shape: "hexagon", name: "magenta" },
  { colour: "#8fbf3f", shape: "pentagon", name: "lime" },
  { colour: "#f08fb0", shape: "heart", name: "pink" },
  { colour: "#4b53b8", shape: "moon", name: "indigo" },
  { colour: "#5fb4e6", shape: "bolt", name: "sky" },
  { colour: "#8a5a35", shape: "plus", name: "brown" },
  { colour: "#7e2f3a", shape: "bars", name: "maroon" },
  { colour: "#6fd1a8", shape: "dots", name: "mint" },
  { colour: "#3a3330", shape: "drop", name: "charcoal" },
  { colour: "#8c8a2f", shape: "chevron", name: "olive" },
  { colour: "#f2a77a", shape: "bowtie", name: "peach" },
  { colour: "#5b7083", shape: "half", name: "slate" },
  { colour: "#a9a39a", shape: "arrow", name: "silver" },
] as const satisfies readonly PlayerStyle[];

export type PlayerName = (typeof PLAYER_STYLES)[number]["name"];
export type TokenId = `token-${PlayerName}`;

export type SpriteId = TokenId | LootId | FaceId | EffectId | HudId;

/** Armour rings the canvas draws around a token (tier 1 to 3), colours as on the armour items. */
export const ARMOUR_RING = [
  { colour: "#a9a39a", width: 0.12 },
  { colour: "#3b82c4", width: 0.17 },
  { colour: "#e0ab45", width: 0.2 },
] as const;

// ---------------------------------------------------------------- building blocks

type Vb = readonly [number, number, number, number];
interface Piece {
  vb: Vb;
  inner: string;
}
interface Pal {
  a: string;
  b: string;
  o: string;
  k: string;
  c: string;
  l: string;
  t: string;
  s: string;
}

const INK = "#2b211a";
const CREAM = "#fffaf0";
const PAPER = "#f7f0e1";
const RED = "#c44a32";
const ORANGE = "#e8843c";
const BRASS = "#e0ab45";
const BROWN = "#b8763e";
const BLUE = "#3b82c4";
const TAN = "#f0d2a4";

const mk = (a: string, b: string, o: string = ORANGE): Pal => ({
  a,
  b,
  o,
  k: INK,
  c: PAPER,
  l: CREAM,
  t: TAN,
  s: "#c9b48a",
});
const SHADOW: Pal = { a: INK, b: INK, o: INK, k: INK, c: INK, l: INK, t: INK, s: INK };

/** An ad-hoc colour that turns to ink in the shadow pass. */
const tint = (p: Pal, hex: string): string => (p === SHADOW ? INK : hex);
/** Cream die-cut edge. */
const ln = (p: Pal, w = 4): string =>
  `stroke="${p.l}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
/** Thin ink detail line. */
const sk = (p: Pal, w = 2.5): string =>
  `fill="none" stroke="${p.k}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

const shaded = (vb: Vb, p: Pal, draw: (p: Pal) => string): Piece => ({
  vb,
  inner: `<g transform="translate(3 4)" opacity=".35">${draw(SHADOW)}</g>${draw(p)}`,
});
const plain = (vb: Vb, inner: string): Piece => ({ vb, inner });

const num = (n: number): string => String(Math.round(n * 10) / 10);
const poly = (n: number, r: number, rot = -90): string => {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    pts.push(`${num(r * Math.cos(a))},${num(r * Math.sin(a))}`);
  }
  return pts.join(" ");
};
const starPts = (n: number, ro: number, ri: number, rot = -90): string => {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? ro : ri;
    const a = ((rot + (180 / n) * i) * Math.PI) / 180;
    pts.push(`${num(r * Math.cos(a))},${num(r * Math.sin(a))}`);
  }
  return pts.join(" ");
};

const svgOf = (piece: Piece): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${piece.vb.join(" ")}">${piece.inner}</svg>`;

// ---------------------------------------------------------------- tokens

function shapeSvg(shape: TokenShape, c: string): string {
  const f = `fill="${c}"`;
  const st = `fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
  switch (shape) {
    case "circle":
      return `<circle r="11" ${f}/>`;
    case "square":
      return `<rect x="-10" y="-10" width="20" height="20" rx="2.5" ${f}/>`;
    case "triangle":
      return `<polygon points="0,-13 13,10 -13,10" ${f} stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`;
    case "star":
      return `<polygon points="${starPts(5, 14, 6)}" ${f}/>`;
    case "diamond":
      return `<polygon points="0,-14 12,0 0,14 -12,0" ${f}/>`;
    case "cross":
      return `<path d="M-9-9L9 9M9-9L-9 9" ${st}/>`;
    case "ring":
      return `<circle r="9.5" ${st}/>`;
    case "hexagon":
      return `<polygon points="${poly(6, 13, 0)}" ${f}/>`;
    case "pentagon":
      return `<polygon points="${poly(5, 13)}" ${f}/>`;
    case "heart":
      return `<path d="M0 12C-14 3-12-9-5-9C-2-9 0-6 0-4C0-6 2-9 5-9C12-9 14 3 0 12Z" ${f}/>`;
    case "moon":
      return `<path d="M3-13A13 13 0 1 0 13 6A10 10 0 0 1 3-13Z" ${f}/>`;
    case "bolt":
      return `<polygon points="3,-14 -9,2 -1,2 -4,14 9,-3 1,-3" ${f}/>`;
    case "plus":
      return `<path d="M-3-12H3V-3H12V3H3V12H-3V3H-12V-3H-3Z" ${f}/>`;
    case "bars":
      return `<path d="M-12-11H12V-6H-12ZM-12-2.5H12V2.5H-12ZM-12 6H12V11H-12Z" ${f}/>`;
    case "dots":
      return `<circle cy="-7" r="4.2" ${f}/><circle cx="-8" cy="6" r="4.2" ${f}/><circle cx="8" cy="6" r="4.2" ${f}/>`;
    case "drop":
      return `<path d="M0-14C8-4 11 1 11 5A11 11 0 0 1-11 5C-11 1-8-4 0-14Z" ${f}/>`;
    case "chevron":
      return `<path d="M-11-4L0-13L11-4M-11 7L0-2L11 7" ${st}/>`;
    case "bowtie":
      return `<path d="M-13-9L0 0L-13 9ZM13-9L0 0L13 9Z" ${f}/>`;
    case "half":
      return `<path d="M-12 5A12 12 0 0 1 12 5Z" ${f}/>`;
    case "arrow":
      return `<path d="M0-13L11 0H5V12H-5V0H-11Z" ${f}/>`;
  }
}

function lightness(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

const TOKEN_VB: Vb = [-36, -36, 76, 76];

function tokenPiece(colour: string, shape: TokenShape): Piece {
  const mark = lightness(colour) > 0.62 ? INK : CREAM;
  const body = (fill: string, edge: string, m: string, withShape: boolean): string =>
    `<circle r="30" fill="${fill}" stroke="${edge}" stroke-width="6"/>${
      withShape
        ? `<circle r="22" fill="none" stroke="${INK}" stroke-opacity=".16" stroke-width="1.5"/>${shapeSvg(shape, m)}`
        : ""
    }`;
  return {
    vb: TOKEN_VB,
    inner: `<g transform="translate(3 4)" opacity=".35">${body(INK, INK, INK, false)}</g>${body(colour, CREAM, mark, true)}`,
  };
}

/** One token as an SVG string: a disc in `colour` with a die-cut cream edge and `shape` inside. */
export function tokenSvg(colour: string, shape: TokenShape): string {
  return svgOf(tokenPiece(colour, shape));
}

const tokenPieces = {} as Record<TokenId, Piece>;
for (const s of PLAYER_STYLES) {
  const id: TokenId = `token-${s.name}`;
  tokenPieces[id] = tokenPiece(s.colour, s.shape);
}

// ---------------------------------------------------------------- weapons (top-down, pointing right)

const hand = (p: Pal, x: number, y: number, r = 6): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.t}" ${ln(p, 3.5)}/>`;

interface WeaponArt {
  pal: Pal;
  held: Vb;
  bare: Vb;
  accent: string;
  draw: (p: Pal, hands: boolean) => string;
}

const WEAPONS: Record<WeaponId, WeaponArt> = {
  "pea-pistol": {
    pal: mk("#2fa5a0", "#237f7b"),
    held: [24, -14, 40, 30],
    bare: [24, -10, 40, 24],
    accent: "#2fa5a0",
    draw: (p, h) =>
      `<rect x="28" y="-4.5" width="26" height="9" rx="2.5" fill="${p.a}" ${ln(p)}/><rect x="52" y="-3" width="6" height="6" rx="1" fill="${p.o}" ${ln(p, 3)}/><path d="M32 0H46" ${sk(p)}/>${
        h ? hand(p, 35, 4) + hand(p, 41, -4) : ""
      }`,
  },
  popper: {
    pal: mk("#e8843c", "#b8601f"),
    held: [24, -22, 44, 44],
    bare: [24, -12, 44, 28],
    accent: "#e8843c",
    draw: (p, h) =>
      `<rect x="50" y="-4" width="12" height="8" rx="2" fill="${p.b}" ${ln(p)}/><rect x="28" y="-8" width="26" height="16" rx="5" fill="${p.a}" ${ln(p)}/><circle cx="39" r="7" fill="${p.b}" stroke="${p.k}" stroke-width="2.5"/><circle cx="39" r="2" fill="${p.k}"/>${
        h ? hand(p, 33, -9) + hand(p, 46, 9) : ""
      }`,
  },
  scatter: {
    pal: mk("#8b5fbf", "#6a4396"),
    held: [24, -24, 52, 50],
    bare: [24, -22, 52, 50],
    accent: "#8b5fbf",
    draw: (p, h) =>
      `<rect x="28" y="-9.5" width="32" height="8.5" rx="3" fill="${p.a}" ${ln(p)}/><rect x="28" y="1" width="32" height="8.5" rx="3" fill="${p.a}" ${ln(p)}/><path d="M58-13L70-18V18L58 13Z" fill="${p.b}" ${ln(p)}/><circle cx="65.5" cy="-6" r="2.4" fill="${p.k}"/><circle cx="65.5" cy="6" r="2.4" fill="${p.k}"/>${
        h ? hand(p, 36, -8) + hand(p, 50, 8) : ""
      }`,
  },
  "dart-rifle": {
    pal: mk("#3b82c4", "#2a639b"),
    held: [24, -14, 80, 38],
    bare: [24, -10, 78, 34],
    accent: "#3b82c4",
    draw: (p, h) =>
      `<rect x="43" y="3" width="9" height="14" rx="2" fill="${p.c}" ${ln(p)}/><path d="M45 8H50M45 11.5H50M45 15H50" fill="none" stroke="${p.o}" stroke-width="1.8" stroke-linecap="round"/><rect x="60" y="-2.5" width="36" height="5" rx="2" fill="${p.b}" ${ln(p)}/><rect x="28" y="-5.5" width="36" height="11" rx="3.5" fill="${p.a}" ${ln(p)}/><circle cx="94" r="1.6" fill="${p.k}"/>${
        h ? hand(p, 35, 1) + hand(p, 72, -1) : ""
      }`,
  },
  longshot: {
    pal: mk("#e0ab45", "#b98a2f"),
    held: [24, -16, 82, 36],
    bare: [24, -14, 80, 32],
    accent: "#e0ab45",
    draw: (p, h) =>
      `<rect x="52" y="-2" width="48" height="4" rx="2" fill="${p.a}" ${ln(p)}/><rect x="28" y="-4.5" width="28" height="9" rx="3.5" fill="${p.a}" ${ln(p)}/><circle cx="58" r="8.5" fill="${p.b}" ${ln(p)}/><circle cx="58" r="5" fill="${p.k}"/><circle cx="56.3" cy="-1.7" r="1.7" fill="${p.c}"/>${
        h ? hand(p, 35, 1) + hand(p, 80, 0) : ""
      }`,
  },
  flick: {
    pal: mk(RED, RED),
    held: [-4, -22, 62, 66],
    bare: [34, -22, 30, 34],
    accent: RED,
    draw: (p, h) =>
      `<circle cx="46" cy="-10" r="8" fill="${p.t}" ${ln(p, 3.5)}/><path d="M48-16Q52-12 50-8M44-17Q47-13 45-9" ${sk(p, 1.6)}/>${
        h ? hand(p, 4, 31) : ""
      }`,
  },
  rulebook: {
    pal: mk(RED, RED),
    held: [24, -14, 44, 30],
    bare: [24, -12, 44, 26],
    accent: RED,
    draw: (p, h) =>
      `<rect x="28" y="-7" width="34" height="14" rx="7" fill="${p.c}"/><rect x="42" y="-7" width="8" height="14" fill="${p.b}"/><rect x="28" y="-7" width="34" height="14" rx="7" fill="none" ${ln(p)}/><circle cx="56" r="3" fill="none" stroke="${p.s}" stroke-width="2"/>${
        h ? hand(p, 34, 3) + hand(p, 46, -3) : ""
      }`,
  },
};

// ---------------------------------------------------------------- items

const ITEM_VB: Vb = [-24, -24, 54, 56];
const ARMOUR_COLOURS: readonly [string, string, string] = ["#a9a39a", BLUE, BRASS];

function armourDraw(n: 1 | 2 | 3): (p: Pal) => string {
  const ys = n === 1 ? [-4] : n === 2 ? [-8, 2] : [-10, -2, 6];
  return (p) =>
    `<path d="M-17-16H17V4Q17 17 0 23Q-17 17-17 4Z" fill="${tint(p, ARMOUR_COLOURS[n - 1] ?? BRASS)}" ${ln(p)}/>${ys
      .map((y) => `<path d="M-8 ${y}L0 ${y + 6}L8 ${y}" ${sk(p)}/>`)
      .join("")}`;
}

const ITEMS: Record<ItemId, { piece: Piece; accent: string }> = {
  ammo: {
    accent: BROWN,
    piece: shaded(
      ITEM_VB,
      mk(BROWN, BROWN),
      (p) =>
        `<rect x="-17" y="-13" width="34" height="26" rx="4" fill="${p.a}" ${ln(p)}/><path d="M-17-5H17" ${sk(p, 2)}/>${[
          -9, 0, 9,
        ]
          .map(
            (x) =>
              `<circle cx="${x}" cy="4" r="3.6" fill="${tint(p, BRASS)}" stroke="${p.k}" stroke-width="1.5"/><circle cx="${x}" cy="4" r="1.2" fill="${p.k}"/>`,
          )
          .join("")}`,
    ),
  },
  "armour-1": { accent: ARMOUR_COLOURS[0], piece: shaded(ITEM_VB, mk("", ""), armourDraw(1)) },
  "armour-2": { accent: ARMOUR_COLOURS[1], piece: shaded(ITEM_VB, mk("", ""), armourDraw(2)) },
  "armour-3": { accent: ARMOUR_COLOURS[2], piece: shaded(ITEM_VB, mk("", ""), armourDraw(3)) },
  "dice-bag": {
    accent: BROWN,
    piece: shaded(
      ITEM_VB,
      mk(BROWN, BROWN),
      (p) =>
        `<circle cy="3" r="16" fill="${p.a}" ${ln(p)}/><rect x="-6" y="-16" width="12" height="9" rx="3" fill="${p.a}" ${ln(p, 3)}/><path d="M-7-10H7" ${sk(p, 2)}/><circle cy="-10" r="3" fill="${tint(p, BRASS)}" stroke="${p.k}" stroke-width="1.4"/><rect x="-7" y="1" width="14" height="14" rx="3" fill="${p.l}" stroke="${p.k}" stroke-width="1.5"/><circle cx="-3" cy="5" r="1.4" fill="${p.k}"/><circle cx="0" cy="8" r="1.4" fill="${p.k}"/><circle cx="3" cy="11" r="1.4" fill="${p.k}"/>`,
    ),
  },
  bandage: {
    accent: "#e5b98a",
    piece: shaded(
      ITEM_VB,
      mk(TAN, TAN),
      (p) =>
        `<g transform="rotate(-35)"><rect x="-19" y="-8" width="38" height="16" rx="8" fill="${p.t}" ${ln(p)}/><rect x="-7" y="-8" width="14" height="16" fill="${tint(p, "#fff")}"/><path d="M0-4V4M-4 0H4" fill="none" stroke="${tint(p, RED)}" stroke-width="2.5" stroke-linecap="round"/></g>`,
    ),
  },
};

// ---------------------------------------------------------------- loot card faces (5:7)

const FACE_VB: Vb = [0, 0, 100, 140];

function faceOf(icon: Piece, accent: string): Piece {
  return plain(
    FACE_VB,
    `<rect x=".75" y=".75" width="98.5" height="138.5" rx="10" fill="${CREAM}" stroke="#d8cba9" stroke-width="1.5"/><rect x="7" y="7" width="86" height="126" rx="6" fill="${PAPER}"/><path d="M7 13Q7 7 13 7H87Q93 7 93 13V27H7Z" fill="${accent}"/><circle cx="20" cy="17" r="4" fill="${CREAM}"/><svg x="12" y="38" width="76" height="76" viewBox="${icon.vb.join(" ")}">${icon.inner}</svg>`,
  );
}

const lootPieces = {} as Record<LootId, Piece>;
const facePieces = {} as Record<FaceId, Piece>;
for (const id of [...GUN_IDS, ...MELEE_IDS] as const) {
  const w = WEAPONS[id];
  lootPieces[id] = shaded(w.held, w.pal, (p) => w.draw(p, true));
  const key: FaceId = `face-${id}`;
  facePieces[key] = faceOf(
    shaded(w.bare, w.pal, (p) => w.draw(p, false)),
    w.accent,
  );
}
for (const id of ITEM_IDS) {
  lootPieces[id] = ITEMS[id].piece;
  const key: FaceId = `face-${id}`;
  facePieces[key] = faceOf(ITEMS[id].piece, ITEMS[id].accent);
}

// ---------------------------------------------------------------- effects, tiles, patterns

const EFFECT_PIECES: Record<EffectId, Piece> = {
  /** A card face (what a card shows face up) with a brass drop chevron; the glider uses CardBack. */
  "drop-card": faceOf(
    plain(
      [-24, -24, 54, 56],
      `<path d="M-14-12L0 0L14-12M-14 2L0 14L14 2" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M-14-12L0 0L14-12M-14 2L0 14L14 2" fill="none" stroke="${BRASS}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
    BRASS,
  ),
  "glider-shadow": plain(
    [0, 0, 40, 56],
    `<rect x="2" y="2" width="36" height="52" rx="5" fill="${INK}" opacity=".3"/>`,
  ),
  bullet: shaded(
    [-7, -7, 18, 18],
    mk(BRASS, BRASS),
    (p) => `<circle r="3.6" fill="${p.a}" ${ln(p, 2.2)}/>`,
  ),
  pellet: shaded(
    [-6, -6, 16, 16],
    mk("#8b5fbf", "#8b5fbf"),
    (p) => `<circle r="3" fill="${p.a}" ${ln(p, 2)}/>`,
  ),
  tracer: plain(
    [-26, -5, 30, 10],
    `<path d="M-24 0L0-3V3Z" fill="${CREAM}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><circle r="3" fill="${CREAM}" stroke="${INK}" stroke-width="1.6"/><path d="M-22 0L0-1.4V1.4Z" fill="${CREAM}"/>`,
  ),
  "muzzle-flash": plain(
    [-14, -14, 28, 28],
    `<polygon points="${starPts(8, 10, 4.2, 0)}" fill="${BRASS}" stroke="${CREAM}" stroke-width="3" stroke-linejoin="round"/><polygon points="${starPts(8, 4.5, 1.9, 0)}" fill="${CREAM}"/>`,
  ),
  "hit-spark": plain(
    [-16, -16, 32, 32],
    `<polygon points="${starPts(6, 13, 5)}" fill="${CREAM}" stroke="${RED}" stroke-width="2.5" stroke-linejoin="round"/><circle r="3" fill="${RED}"/>`,
  ),
  /** The knocked-out token's back: a dark disc with the brass card-back rings. */
  "knock-out": plain(
    TOKEN_VB,
    `<circle cx="3" cy="4" r="30" fill="${INK}" stroke="${INK}" stroke-width="6" opacity=".35"/><circle r="30" fill="#1c1715" stroke="${CREAM}" stroke-width="6"/><circle r="20" fill="none" stroke="${BRASS}" stroke-width="1.6"/><circle r="12" fill="none" stroke="${BRASS}" stroke-width="3.6"/><circle r="3" fill="${BRASS}"/>`,
  ),
  "heard-ring": plain(
    [-34, -34, 68, 68],
    `<circle r="30" fill="none" stroke="${INK}" stroke-opacity=".45" stroke-width="7"/><circle r="30" fill="none" stroke="${CREAM}" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/>`,
  ),
  /** Cover, one cell (60 units) plus the shadow. Origin top left. */
  "wall-block": shaded(
    [0, 0, 64, 64],
    mk(BROWN, "#8f5a2d"),
    (p) =>
      `<rect x="2.5" y="2.5" width="55" height="55" rx="6" fill="${p.a}" ${ln(p, 5)}/><rect x="14" y="14" width="32" height="32" rx="3" ${sk(p, 2.5).replace(INK, tint(p, "#8f5a2d"))}/><path d="M14 14L46 46M46 14L14 46" ${sk(p, 2).replace(INK, tint(p, "#8f5a2d"))}/><circle cx="9" cy="9" r="2" fill="${tint(p, BRASS)}"/><circle cx="51" cy="9" r="2" fill="${tint(p, BRASS)}"/><circle cx="9" cy="51" r="2" fill="${tint(p, BRASS)}"/><circle cx="51" cy="51" r="2" fill="${tint(p, BRASS)}"/>`,
  ),
  /** Town building roof, 2 x 2 cells. Origin top left. */
  "roof-tile": shaded(
    [0, 0, 124, 124],
    mk(RED, "#9c3a27"),
    (p) =>
      `<rect x="2.5" y="2.5" width="115" height="115" rx="8" fill="${p.a}" ${ln(p, 5)}/><path d="M5 60H115V108Q115 115 108 115H12Q5 115 5 108Z" fill="${p.b}"/><path d="M5 22H115M5 40H115M5 80H115M5 98H115" fill="none" stroke="${tint(p, "#9c3a27")}" stroke-width="2"/><path d="M5 80H115M5 98H115" fill="none" stroke="${tint(p, "#7a2c1d")}" stroke-width="2"/><rect x="5" y="55" width="110" height="9" fill="${p.l}"/><rect x="86" y="12" width="18" height="18" rx="2" fill="${tint(p, "#6e4527")}" ${ln(p, 3)}/>`,
  ),
  /** Table cloth behind the board. Tile 40 x 40, repeats both ways. */
  "board-felt": plain(
    [0, 0, 40, 40],
    `<rect width="40" height="40" fill="#1f6b4a"/><g fill="#2f8f63" opacity=".5"><circle cx="6" cy="8" r="1.2"/><circle cx="26" cy="4" r="1"/><circle cx="34" cy="22" r="1.2"/><circle cx="14" cy="30" r="1"/></g><g fill="#154a34" opacity=".6"><circle cx="18" cy="14" r="1.2"/><circle cx="36" cy="34" r="1"/><circle cx="4" cy="22" r="1"/><circle cx="26" cy="36" r="1.2"/></g>`,
  ),
  /** The board itself. Tile 20 x 20, repeats both ways. */
  "board-surface": plain(
    [0, 0, 20, 20],
    `<rect width="20" height="20" fill="#8fd66f"/><circle cx="5" cy="5" r="1.6" fill="${CREAM}" opacity=".3"/><circle cx="15" cy="15" r="1.6" fill="${CREAM}" opacity=".3"/>`,
  ),
  /** The box lid's edge as a strip. Tile 40 x 24, repeats along x; the cream rim faces the safe area. */
  "lid-edge": plain(
    [0, 0, 40, 24],
    `<rect width="40" height="24" fill="${BROWN}"/><svg width="40" height="24" viewBox="0 0 40 24"><g fill="#8f5a2d">${[
      -1, 0, 1, 2,
    ]
      .map(
        (i) =>
          `<polygon points="${i * 20},24 ${i * 20 + 10},24 ${i * 20 + 34},0 ${i * 20 + 24},0"/>`,
      )
      .join(
        "",
      )}</g></svg><rect y="5" width="40" height="2" fill="${INK}" opacity=".35"/><rect width="40" height="5" fill="${CREAM}"/>`,
  ),
};

// ---------------------------------------------------------------- HUD icons (24px)

const HUD_VB: Vb = [0, 0, 24, 24];
const filled = (d: string, fill: string): string =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
const stroked = (d: string): string =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${CREAM}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
const SPEAKER = "M3 9H7L12 5V19L7 15H3Z";

const HUD_PIECES: Record<HudId, Piece> = {
  "hud-health": plain(
    HUD_VB,
    `${filled("M12 21C4 15 2.5 10.5 4.5 7C6.5 4 10 4.5 12 8C14 4.5 17.5 4 19.5 7C21.5 10.5 20 15 12 21Z", RED)}<path d="M6.5 8.5Q8 7 9.5 8" fill="none" stroke="${CREAM}" stroke-width="1.6" stroke-linecap="round"/>`,
  ),
  "hud-armour": plain(
    HUD_VB,
    `${filled("M12 2.5L20 5.5V12C20 17 16 20.5 12 22C8 20.5 4 17 4 12V5.5Z", BLUE)}${stroked("M8 10L12 13.5L16 10")}`,
  ),
  "hud-ammo": plain(
    HUD_VB,
    `${filled("M9 20V10Q9 4.5 12 2.5Q15 4.5 15 10V20Z", BRASS)}${filled("M8 20H16V22H8Z", "#b98a2f")}<path d="M9 14.5H15" stroke="${INK}" stroke-width="1.6"/>`,
  ),
  "hud-reload": plain(
    HUD_VB,
    `${stroked("M19 12A7 7 0 1 1 15 5.8")}${filled("M21 2.5V9.5H14Z", CREAM)}`,
  ),
  "hud-melee": plain(
    HUD_VB,
    `${filled("M5.5 11.5Q5.5 8 9 8H17Q19.5 8 19.5 10.5V15Q19.5 20 14.5 20H10Q5.5 20 5.5 15Z", CREAM)}<path d="M10 8V12M13.5 8V12M17 8.5V12" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>`,
  ),
  "hud-hop-off": plain(
    HUD_VB,
    `${filled("M8 2.5H16Q17 2.5 17 3.5V12.5Q17 13.5 16 13.5H8Q7 13.5 7 12.5V3.5Q7 2.5 8 2.5Z", BRASS)}${stroked("M12 15.5V21M8.5 18L12 21.5L15.5 18")}`,
  ),
  "hud-bag": plain(
    HUD_VB,
    `${filled("M12 8C6 8 4 13 4.5 17C5 21 8 22 12 22C16 22 19 21 19.5 17C20 13 18 8 12 8Z", BROWN)}${filled("M9 8L8 4.5H16L15 8Z", BROWN)}<circle cx="12" cy="9" r="1.9" fill="${BRASS}" stroke="${INK}" stroke-width="1.2"/>`,
  ),
  "hud-players-left": plain(
    HUD_VB,
    `${filled("M14 20Q14 14.5 18.5 14.5Q22 14.5 22 20Z", "#cfc3a4")}<circle cx="18" cy="9.5" r="3" fill="#cfc3a4" stroke="${INK}" stroke-width="1.5"/>${filled("M2.5 20Q2.5 13 9 13Q15.5 13 15.5 20Z", CREAM)}<circle cx="9" cy="8" r="3.6" fill="${CREAM}" stroke="${INK}" stroke-width="1.5"/>`,
  ),
  "hud-sound-on": plain(
    HUD_VB,
    `${filled(SPEAKER, CREAM)}${stroked("M15.5 9.5Q17.5 12 15.5 14.5M18 7Q22 12 18 17")}`,
  ),
  "hud-sound-off": plain(
    HUD_VB,
    `${filled(SPEAKER, CREAM)}${stroked("M16 9.5L21.5 15M21.5 9.5L16 15")}`,
  ),
  "hud-leave": plain(
    HUD_VB,
    `${stroked("M10 4H5V20H10")}${stroked("M10 12H20M16.5 8.5L20 12L16.5 15.5")}`,
  ),
};

// ---------------------------------------------------------------- the record

const PIECES: Record<SpriteId, Piece> = {
  ...tokenPieces,
  ...lootPieces,
  ...facePieces,
  ...EFFECT_PIECES,
  ...HUD_PIECES,
};

/** Every piece as an SVG string, keyed by id. */
export const SPRITES: Record<SpriteId, string> = Object.fromEntries(
  (Object.keys(PIECES) as SpriteId[]).map((id) => [id, svgOf(PIECES[id])]),
) as Record<SpriteId, string>;

export const SPRITE_IDS = Object.keys(SPRITES) as SpriteId[];

export interface SpriteMeta {
  /** viewBox size, in the same units as TOKEN_UNIT. */
  width: number;
  height: number;
  /** Where the token centre (or the piece centre) sits inside the viewBox. */
  originX: number;
  originY: number;
}

export const SPRITE_META: Record<SpriteId, SpriteMeta> = Object.fromEntries(
  (Object.keys(PIECES) as SpriteId[]).map((id) => {
    const [x, y, width, height] = PIECES[id].vb;
    return [id, { width, height, originX: -x, originY: -y }];
  }),
) as Record<SpriteId, SpriteMeta>;

/** A data URL for `<img>` or canvas. `scale` is raster pixels per viewBox unit (4: token is 304 px). */
export function spriteDataUrl(id: SpriteId, scale = 4): string {
  const m = SPRITE_META[id];
  const sized = SPRITES[id].replace(
    "<svg ",
    `<svg width="${m.width * scale}" height="${m.height * scale}" `,
  );
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
}

/** Decode every sprite once, for `ctx.drawImage`. */
export async function loadSprites(scale = 4): Promise<Record<SpriteId, HTMLImageElement>> {
  const out = {} as Record<SpriteId, HTMLImageElement>;
  await Promise.all(
    SPRITE_IDS.map(
      (id) =>
        new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            out[id] = img;
            resolve();
          };
          img.onerror = () => reject(new Error(`Sprite ${id} failed to load`));
          img.src = spriteDataUrl(id, scale);
        }),
    ),
  );
  return out;
}
