/** The small map at the top of the screen, north at the top, and what both maps point out: see `bigmap.ts`. */
import type { Colour } from "./solids";
import type { Squares } from "./squares";

/** Something to point out. Out of sight it stays at the edge, on the side where it is. */
export interface Mark {
  x: number;
  y: number;
  colour: Colour;
  /**
   * A person for a friend and nobody else (feedback 271), with a cross on them when they need help. A ring for a place, a
   * coin for a bank, a car for who buys those, or in purple for one of the team, a diamond for the police, a pin for where you
   * want to be, a bar for a closed bridge, a triangle for spikes, a bag for a bag with cash, a ship, and a house for a
   * safehouse. For a job of the whole group a lorry for what they are after, a hall for where that is, an arrow for where it has
   * to go, and an exclamation mark for who has one. A crosshair is for a job on your own list.
   */
  kind:
    | ("mate" | "hurt" | "ring" | "bank" | "chop" | "law" | "goal")
    | ("shut" | "spikes" | "bag" | "haul" | "drop" | "hall" | "ship" | "den" | "talk" | "aim")
    /** A sail: here lie many boats that somebody can take. */
    | "sail";
}
/** The blue of a sail. */
export const SAIL: Colour = [116, 214, 240];
/** The red of a job on your own list. */
export const AIM: Colour = [255, 104, 88];
/** The purple of the roof of a safehouse. */
export const DEN: Colour = [206, 156, 255];
/** The hull of a container ship. */
export const HULL: Colour = [226, 150, 110];
/** The bags with cash that lie somewhere. */
export const SACK: Colour = [255, 222, 110];
/** The green of the roof of a bank, and the orange of the door of a chop shop. */
export const VAULT: Colour = [92, 196, 118];
export const CHOP: Colour = [255, 150, 60];
/** The way there and the pin at its end. No street, water or line of a tram has this colour. */
export const WAY: Colour = [255, 92, 200];

/**
 * One picture on a canvas of `wide` by `high` pixels. `metres`: how many of them fit from left to right. `at`: who
 * plays, in the middle. `way`: where to go, as x and y in pairs. `hunt`: where the police look for them.
 */
export function drawMinimap(
  c: CanvasRenderingContext2D,
  squares: Squares,
  [wide, high]: readonly [number, number],
  at: { x: number; y: number; dir: number },
  metres: number,
  marks: readonly Mark[],
  way: readonly number[] = [],
  hunt: Hunt | null = null,
) {
  const k = wide / metres;
  const [left, top] = [at.x - metres / 2, at.y - high / k / 2];
  c.imageSmoothingEnabled = false;
  squares.paint(c, [wide, high], left, top, k);
  if (hunt) huntOn(c, (hunt.x - left) * k, (hunt.y - top) * k, hunt.r * k, 1);
  wayOn(c, way, (x, y) => [(x - left) * k, (y - top) * k], 3);
  for (const m of marks) markOn(c, wide, high, (m.x - left) * k, (m.y - top) * k, m);
  arrowOn(c, wide / 2, high / 2, at.dir, 1);
}

/** The circle where the police look for somebody, in metres. */
export interface Hunt {
  x: number;
  y: number;
  r: number;
}
/** The same on a canvas, `r` pixels wide. What lies outside of it is where they want to be, so inside it is blue. */
export function huntOn(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  scale: number,
) {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = "rgb(64 120 255 / 0.36)";
  c.fill();
  [c.strokeStyle, c.lineWidth] = ["#17101f", 4 * scale];
  c.stroke();
  [c.strokeStyle, c.lineWidth] = ["#8fbaff", 2 * scale];
  c.stroke();
}

/** The green of a price, and round where a car is that somebody pays that for. */
export const PRICE: Colour = [143, 224, 154];
export function areaOn(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = "rgb(143 224 154 / 0.2)";
  c.fill();
  [c.strokeStyle, c.lineWidth] = ["#17101f", 4];
  c.stroke();
  [c.strokeStyle, c.lineWidth] = [`rgb(${PRICE.join(" ")})`, 2];
  c.stroke();
}

/** Where the wind goes to, in a corner of the small map: a longer arrow for a harder wind (row 482). */
export function windOn(
  c: CanvasRenderingContext2D,
  [, high]: readonly [number, number],
  [wx, wy]: readonly [number, number],
) {
  const v = Math.hypot(wx, wy);
  if (v < 0.3) return;
  const [dx, dy] = [wx / v, wy / v];
  const long = 5 + Math.min(1, v / 9) * 6;
  const [x, y] = [15, high - 15];
  c.beginPath();
  c.arc(x, y, 12, 0, 7);
  c.fillStyle = "rgb(23 16 31 / 0.72)";
  c.fill();
  const [tx, ty] = [x + dx * long * 0.9, y + dy * long * 0.9];
  c.beginPath();
  c.moveTo(x - dx * long * 0.8, y - dy * long * 0.8);
  c.lineTo(tx - dx * 3, ty - dy * 3);
  [c.strokeStyle, c.lineWidth, c.lineCap] = ["#dff3ff", 2.4, "round"];
  c.stroke();
  c.beginPath();
  c.moveTo(tx + dx * 1.5, ty + dy * 1.5);
  c.lineTo(tx - dx * 4.5 - dy * 4, ty - dy * 4.5 + dx * 4);
  c.lineTo(tx - dx * 4.5 + dy * 4, ty - dy * 4.5 - dx * 4);
  c.closePath();
  c.fillStyle = "#dff3ff";
  c.fill();
}

/** The way to go, `thick` pixels wide, with a dark edge. */
export function wayOn(
  c: CanvasRenderingContext2D,
  way: readonly number[],
  to: (x: number, y: number) => readonly [number, number],
  thick: number,
) {
  if (way.length < 4) return;
  c.beginPath();
  for (let i = 0; i + 1 < way.length; i += 2) {
    const [x, y] = to(way[i] as number, way[i + 1] as number);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  [c.lineJoin, c.lineCap] = ["round", "round"];
  [c.strokeStyle, c.lineWidth] = ["#17101f", thick + 2.4];
  c.stroke();
  [c.strokeStyle, c.lineWidth] = [`rgb(${WAY.join(" ")})`, thick];
  c.stroke();
}

/**
 * Where something stands on a canvas that stays `rim` pixels from its edge: at its own spot, or else on the way there from the middle. So
 * at the edge it still says which way.
 */
export function keptOn(
  wide: number,
  high: number,
  px: number,
  py: number,
  rim: number,
): [number, number] {
  const [dx, dy] = [px - wide / 2, py - high / 2];
  const out = Math.max(Math.abs(dx) / (wide / 2 - rim), Math.abs(dy) / (high / 2 - rim), 1);
  return [wide / 2 + dx / out, high / 2 + dy / out];
}
/** How far the middle of a friend stays from the edge. They are bigger than the rest, and stay whole there too. */
export const FRIEND = 11;

/** A mark at a spot of a canvas, or at its edge when that spot is off it. */
export function markOn(
  c: CanvasRenderingContext2D,
  wide: number,
  high: number,
  px: number,
  py: number,
  { colour, kind }: Mark,
) {
  const friend = kind === "mate" || kind === "hurt";
  const [x, y] = keptOn(wide, high, px, py, friend ? FRIEND : 6);
  const own = `rgb(${colour.join(" ")})`;
  if (friend) {
    /** A head on a pair of shoulders, so much bigger to every side. */
    const person = (grow: number, paint: string) => {
      c.fillStyle = paint;
      c.beginPath();
      c.arc(x, y - 4.6, 3.9 + grow, 0, 7);
      c.fill();
      c.beginPath();
      c.arc(x, y + 7, 7 + grow, Math.PI, 0);
      c.lineTo(x + 7 + grow, y + 7 + grow);
      c.lineTo(x - 7 - grow, y + 7 + grow);
      c.fill();
    };
    person(2.6, "#17101f");
    person(1.6, "#fff");
    person(0, own);
    if (kind === "mate") return;
    c.fillStyle = "#fff";
    c.fillRect(x - 3.5, y + 3, 7, 2.4);
    c.fillRect(x - 1.2, y + 0.7, 2.4, 7);
    return;
  }
  c.fillStyle = "#17101f";
  const round = (r: number, paint: string, up = 0) => {
    c.beginPath();
    c.arc(x, y - up, r, 0, 7);
    c.fillStyle = paint;
    c.fill();
  };
  if (kind === "goal") {
    // Its point is on the spot itself. At the top edge there is no room for that, so then it hangs lower.
    const up = Math.min(9, y - 7);
    for (const [r, paint] of [
      [6.4, "#17101f"],
      [4.8, own],
    ] as const) {
      c.beginPath();
      c.moveTo(x - r * 0.8, y - up + r * 0.6);
      c.lineTo(x, y - up + r * 1.9);
      c.lineTo(x + r * 0.8, y - up + r * 0.6);
      c.fillStyle = paint;
      c.fill();
      round(r, paint, up);
    }
    round(2, "#17101f", up);
    return;
  }
  if (kind === "law") {
    for (const [r, paint] of [
      [6.4, "#17101f"],
      [4.4, own],
    ] as const) {
      c.beginPath();
      c.moveTo(x - r, y);
      c.lineTo(x, y - r);
      c.lineTo(x + r, y);
      c.lineTo(x, y + r);
      c.fillStyle = paint;
      c.fill();
    }
    return;
  }
  if (kind === "shut") {
    // As on the sign for a road you cannot go into.
    round(7.6, "#17101f");
    round(6.2, own);
    c.fillStyle = "#fff";
    c.fillRect(x - 4, y - 1.3, 8, 2.6);
    return;
  }
  if (kind === "spikes") {
    for (const [r, paint] of [
      [7, "#17101f"],
      [4.6, own],
    ] as const) {
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r, y + r * 0.75);
      c.lineTo(x - r, y + r * 0.75);
      c.fillStyle = paint;
      c.fill();
    }
    return;
  }
  if (kind === "bank") {
    round(7, "#17101f");
    round(5.6, own);
    c.fillStyle = "#17101f";
    c.font = "bold 10px system-ui, sans-serif";
    [c.textAlign, c.textBaseline] = ["center", "middle"];
    c.fillText("$", x, y + 0.5);
    return;
  }
  if (kind === "den") {
    // A house with a door in it.
    const house = (grow: number, paint: string) => {
      c.fillStyle = paint;
      c.beginPath();
      c.moveTo(x, y - 7.5 - grow * 1.4);
      c.lineTo(x + 8 + grow * 1.3, y - 0.5 + grow * 0.4);
      c.lineTo(x + 5.5 + grow, y - 0.5 + grow * 0.4);
      c.lineTo(x + 5.5 + grow, y + 6 + grow);
      c.lineTo(x - 5.5 - grow, y + 6 + grow);
      c.lineTo(x - 5.5 - grow, y - 0.5 + grow * 0.4);
      c.lineTo(x - 8 - grow * 1.3, y - 0.5 + grow * 0.4);
      c.fill();
    };
    house(1.3, "#17101f");
    house(0, own);
    c.fillStyle = "#17101f";
    c.fillRect(x - 1.7, y + 1, 3.4, 5);
    return;
  }
  if (kind === "ship") {
    // From the side, with two rows of containers and its bridge.
    const hull = (grow: number, paint: string) => {
      c.fillStyle = paint;
      c.beginPath();
      c.moveTo(x - 9 - grow, y + 0.5 - grow);
      c.lineTo(x + 9 + grow, y + 0.5 - grow);
      c.lineTo(x + 5.5 + grow, y + 6 + grow);
      c.lineTo(x - 7.5 - grow, y + 6 + grow);
      c.fill();
      c.fillRect(x - 8 - grow, y - 6 - grow, 3.5 + grow * 2, 7 + grow);
      c.fillRect(x - 3 - grow, y - 3.5 - grow, 9 + grow * 2, 4.5 + grow);
    };
    hull(1.2, "#17101f");
    hull(0, own);
    c.fillStyle = "#17101f";
    for (const a of [0, 3]) c.fillRect(x + a - 0.5, y - 3.5, 1, 4);
    return;
  }
  if (kind === "sail") {
    // A small one from the side: its hull, and two sails on a mast.
    const boat = (grow: number, paint: string) => {
      c.fillStyle = paint;
      c.beginPath();
      c.moveTo(x - 7.5 - grow * 1.4, y + 2.5 - grow);
      c.lineTo(x + 7.5 + grow * 1.4, y + 2.5 - grow);
      c.lineTo(x + 4.5 + grow, y + 7 + grow);
      c.lineTo(x - 4.5 - grow, y + 7 + grow);
      c.fill();
      c.beginPath();
      c.moveTo(x + 0.6 - grow, y - 8 - grow * 1.6);
      c.lineTo(x + 7 + grow * 1.5, y + 1 + grow);
      c.lineTo(x + 0.6 - grow, y + 1 + grow);
      c.fill();
      c.beginPath();
      c.moveTo(x - 1 + grow, y - 5.5 - grow * 1.6);
      c.lineTo(x - 5.5 - grow * 1.5, y + 1 + grow);
      c.lineTo(x - 1 + grow, y + 1 + grow);
      c.fill();
    };
    boat(1.3, "#17101f");
    boat(0, own);
    return;
  }
  if (kind === "bag") {
    // From the side, with its handle.
    c.fillRect(x - 4, y - 7, 8, 5);
    c.fillRect(x - 8, y - 4, 16, 10);
    c.fillStyle = own;
    c.fillRect(x - 3, y - 6, 6, 2);
    c.fillRect(x - 7, y - 3, 14, 8);
    c.fillStyle = "#17101f";
    c.fillRect(x - 4, y - 3, 1, 8);
    c.fillRect(x + 3, y - 3, 1, 8);
    return;
  }
  if (kind === "haul" || kind === "drop" || kind === "hall") {
    // Square and a bit bigger than the rest: this is what they are here for.
    c.fillRect(x - 8, y - 8, 16, 16);
    c.fillStyle = own;
    c.fillRect(x - 7, y - 7, 14, 14);
    c.fillStyle = "#17101f";
    if (kind === "haul") {
      c.fillRect(x - 5, y - 4, 6, 6);
      c.fillRect(x + 2, y - 2, 3, 4);
      c.fillRect(x - 4, y + 2, 2, 2);
      c.fillRect(x + 2, y + 2, 2, 2);
    } else if (kind === "hall") {
      // A roof, and a big door in the wall below it.
      c.beginPath();
      c.moveTo(x - 6, y - 1);
      c.lineTo(x, y - 5.5);
      c.lineTo(x + 6, y - 1);
      c.fill();
      c.fillRect(x - 5, y - 1, 2, 6);
      c.fillRect(x + 3, y - 1, 2, 6);
      c.fillRect(x - 5, y - 1, 10, 2);
    } else {
      c.fillRect(x - 1.5, y - 5, 3, 5);
      c.beginPath();
      c.moveTo(x - 4.5, y);
      c.lineTo(x + 4.5, y);
      c.lineTo(x, y + 5);
      c.fill();
    }
    return;
  }
  if (kind === "chop") {
    round(7, "#17101f");
    round(5.6, own);
    // A car from the side.
    c.fillStyle = "#17101f";
    c.fillRect(x - 4, y - 0.5, 8, 2.5);
    c.fillRect(x - 2, y - 2.5, 4, 2);
    c.fillRect(x - 3, y + 2, 2, 1);
    c.fillRect(x + 1, y + 2, 2, 1);
    return;
  }
  if (kind === "aim") {
    // A ring with a line on every side of it, and a dot in the middle.
    const cross = (grow: number, paint: string) => {
      c.fillStyle = paint;
      c.fillRect(x - 8 - grow, y - 1 - grow, 16 + grow * 2, 2 + grow * 2);
      c.fillRect(x - 1 - grow, y - 8 - grow, 2 + grow * 2, 16 + grow * 2);
    };
    cross(1.2, "#17101f");
    round(6.6, "#17101f");
    cross(0, own);
    round(5.4, own);
    round(3.4, "#17101f");
    round(1.7, own);
    return;
  }
  if (kind === "talk") {
    // An exclamation mark: somebody has something for them.
    round(7, "#17101f");
    round(5.6, own);
    c.fillStyle = "#17101f";
    c.fillRect(x - 1, y - 4, 2, 5);
    c.fillRect(x - 1, y + 2, 2, 2);
    return;
  }
  round(5, "#17101f");
  round(3.6, own);
  round(1.6, "#17101f");
}

/** Whoever plays here: an arrow the way they look. */
export function arrowOn(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  size: number,
) {
  c.save();
  c.translate(x, y);
  c.rotate(dir);
  c.scale(size, size);
  c.beginPath();
  c.moveTo(7, 0);
  c.lineTo(-5, 5);
  c.lineTo(-3, 0);
  c.lineTo(-5, -5);
  c.closePath();
  c.lineWidth = 3;
  c.lineJoin = "round";
  c.strokeStyle = "#17101f";
  c.stroke();
  c.fillStyle = "#ffe14d";
  c.fill();
  c.restore();
}
