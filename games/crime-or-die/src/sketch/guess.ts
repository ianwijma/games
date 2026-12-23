/**
 * What kind of neighbourhood is this? Map data hardly ever says "row houses" or "old town", but it
 * knows the buildings: how big, how close together, how high, and often what they are for. This turns
 * them into a coarse grid of zones, so a sketch stays small and never holds the buildings themselves.
 */
import { ZONES, type ZoneName } from "../map/settings";

export interface Building {
  /** Metres on the map. */
  x: number;
  y: number;
  /** The box round it, in metres on the map. Left out: small enough to be one spot. */
  wide?: number;
  deep?: number;
  /** Real square metres of the ground it covers, roughly. */
  size: number;
  /** 0: not known. */
  floors: number;
  /** The value of the `building` tag. */
  kind: string;
}

export interface Guess {
  /** Metres per square of the grid, and how many squares lie next to each other. */
  cell: number;
  across: number;
  /** Row by row from the top left corner: a place in `ZONES`, or -1 for not known. */
  zones: number[];
}

const z = (name: ZoneName): number => ZONES.indexOf(name);
const words = (text: string) => new Set(text.split(" "));
const LEARN = words(
  "school university college hospital kindergarten public civic government museum clinic",
);
const MAKE = words("industrial warehouse manufacture hangar storage_tank depot works");
const SELL = words("retail supermarket mall kiosk");
const DESK = words("office commercial hotel");
const FLATS = words("apartments residential dormitory");
/** Not a building anybody notices. */
const SMALL = words("shed garage garages roof carport hut houseboat static_caravan service bridge");

/** The part of a building in one square, and the size of the whole building. */
type Part = Building & { whole: number };

/** What the building data can't tell: which part of the world this is. */
export interface Setting {
  /** What grows here by itself: a place in `ZONES`. */
  nature: number;
  /** Between the tropics, more or less: people build light and small. */
  hot: boolean;
  /** Old towns here are of mud and stone, with flat roofs. */
  flat: boolean;
}
const PLAIN: Setting = { nature: z("grassland"), hot: false, flat: false };

/** One square with the squares around it. `ground` is their size in real square metres. */
function zoneOf(near: Part[], ground: number, { nature, hot, flat }: Setting): number {
  // Nothing stands here, so nature comes through.
  if (near.length === 0) return nature;
  let all = 0;
  let flats = 0;
  let tall = 0;
  let known = 0;
  const share = { learn: 0, make: 0, sell: 0, desk: 0 };
  for (const b of near) {
    all += b.size;
    if (LEARN.has(b.kind)) share.learn += b.size;
    else if (MAKE.has(b.kind)) share.make += b.size;
    else if (SELL.has(b.kind)) share.sell += b.size;
    else if (DESK.has(b.kind)) share.desk += b.size;
    else if (FLATS.has(b.kind)) flats += b.size;
    if (b.floors > 0) {
      tall += b.floors * b.size;
      known += b.size;
    }
  }
  const cover = all / ground;
  const each = near.reduce((sum, b) => sum + b.whole, 0) / near.length;
  const floors = known > all * 0.15 ? tall / known : 0;
  if (cover < 0.025) return nature;
  if (share.learn > all * 0.5) return z("campus");
  if (share.make > all * 0.45) return z("industry");
  if (floors >= 11 || (share.desk > all * 0.5 && floors >= 6)) return z("downtown");
  if (share.sell > all * 0.5 && each > 900) return z("shopping");
  if (hot && each < 85 && cover > 0.36 && floors < 4) return z(flat ? "medina" : "shanty-town");
  if (flat && cover > 0.12 && each < 600 && floors < 5) return z("medina");
  // A few small houses with a lot of room. More of them is a town.
  const perHectare = (near.length * 10_000) / ground;
  if (hot && each < 100 && cover < 0.12 && perHectare < 10) return z("village");
  // Small footprints wall to wall: people walked here, before there were cars.
  if ((each < 260 && cover > 0.36) || (each < 480 && cover > 0.5))
    return floors > 0 && floors < 2.6 ? z("row-houses") : z("old-town");
  if (cover > 0.34) return each > 2500 && floors < 3 ? z("industry") : z("city-blocks");
  if (floors >= 4 || (flats > all * 0.5 && each > 300)) return z("apartments");
  // Houses: in a row, loose, or loose with a lot of land.
  if (each < 130 && cover > 0.2) return z("row-houses");
  if (each > 1500) return z("industry");
  return each > 230 && cover < 0.2 ? z("rich-side") : z("suburbs");
}

export function guessFrom(
  buildings: Building[],
  width: number,
  height: number,
  stretch: number,
  /** For a spot on the map. */
  setting: (x: number, y: number) => Setting = () => PLAIN,
): Guess {
  // On a map of a whole island a square is hundreds of metres, or there would be millions.
  const cell = Math.max(50 * stretch, Math.max(width, height) / 220);
  const real = cell / stretch;
  const across = Math.ceil(width / cell);
  const down = Math.ceil(height / cell);
  const cells: Part[][] = Array.from({ length: across * down }, () => []);
  for (const b of buildings) {
    if (SMALL.has(b.kind) || b.size < 18) continue;
    // A hall that covers several squares counts in each of them, for its part.
    const [w, d] = [b.wide ?? 0, b.deep ?? 0];
    const [m, n] = [Math.max(1, Math.ceil(w / cell)), Math.max(1, Math.ceil(d / cell))];
    const part: Part = { ...b, size: b.size / (m * n), whole: b.size };
    for (let k = 0; k < m * n; k++) {
      const x = b.x + (((k % m) + 0.5) / m - 0.5) * w;
      const y = b.y + ((Math.floor(k / m) + 0.5) / n - 0.5) * d;
      const [i, j] = [Math.floor((x + width / 2) / cell), Math.floor((y + height / 2) / cell)];
      if (i >= 0 && j >= 0 && i < across && j < down) cells[j * across + i]?.push(part);
    }
  }
  const zones = cells.map((_, k) => {
    const [i, j] = [k % across, Math.floor(k / across)];
    const near: Part[] = [];
    let squares = 0;
    for (let a = Math.max(0, i - 1); a <= Math.min(across - 1, i + 1); a++) {
      for (let b = Math.max(0, j - 1); b <= Math.min(down - 1, j + 1); b++) {
        near.push(...(cells[b * across + a] ?? []));
        squares++;
      }
    }
    const here = setting((i + 0.5) * cell - width / 2, (j + 0.5) * cell - height / 2);
    return zoneOf(near, squares * real * real, here);
  });
  return { cell, across, zones };
}

/** The zone at a spot, or -1. */
export function guessAt(g: Guess, width: number, height: number, x: number, y: number): number {
  const [i, j] = [Math.floor((x + width / 2) / g.cell), Math.floor((y + height / 2) / g.cell)];
  return i < 0 || j < 0 || i >= g.across ? -1 : (g.zones[j * g.across + i] ?? -1);
}
