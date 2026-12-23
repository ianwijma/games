/**
 * A real place as a sketch, from OpenStreetMap data (ODbL: the credit has to stay on the screen).
 * This file only asks the question and reads the answer. Who fetches it, and from where, is up to the
 * page or the CLI.
 */
import { LANDMARK_NAMES, landmarkOf } from "../map/landmarks";
import { ZONES, type ZoneName } from "../map/settings";
import { ROAD } from "../map/types";
import { type Building, guessFrom } from "./guess";
import {
  type Fall,
  inShape,
  LIMIT,
  type Ring,
  type Shape,
  type Sketch,
  type SketchLandmark,
  type SketchRoad,
  simpler,
} from "./sketch";
import { type Climate, climateAt, hasFlatRoofs, isRed, localKind, natureOf } from "./world";

export const CREDIT = "© OpenStreetMap contributors";

export interface Place {
  name: string;
  lat: number;
  lon: number;
  /** Metres in the real world. */
  width: number;
  height: number;
  /** How many metres of map one real metre becomes. Game roads are wide, so old towns need more. */
  stretch: number;
}

const EARTH = 111_320;

/** South, west, north, east. */
export function boxOf({ lat, lon, width, height }: Place): [number, number, number, number] {
  const up = height / 2 / EARTH;
  const side = width / 2 / (EARTH * Math.cos((lat * Math.PI) / 180));
  return [lat - up, lon - side, lat + up, lon + side];
}

/** From important to small. A bigger piece of the world gets fewer of them. */
const ROADS =
  "motorway trunk primary secondary tertiary unclassified residential living_street pedestrian".split(
    " ",
  );
const LAND =
  "forest|grass|meadow|recreation_ground|village_green|cemetery|allotments|farmland|farmyard|" +
  "orchard|vineyard|greenhouse_horticulture|industrial|port|railway|quarry|depot|landfill|" +
  "salt_pond|paddy";
const HOMES = "residential|commercial|retail";
const LEISURE = "park|garden|golf_course|pitch|sports_centre|common|stadium";
const NATURAL =
  "water|beach|wood|scrub|heath|grassland|wetland|sand|dune|bare_rock|scree|glacier|shingle";

/** From this many real metres on it is a region: towns come from their outline, not from houses. */
const REGION = 6500;
export const isRegion = ({ width, height }: Place): boolean => Math.max(width, height) > REGION;

/**
 * The question for an Overpass server: only what the sketch uses. Of buildings, most of the data by
 * far, it asks for the size and the kind and not for the outline.
 */
export function question(place: Place): string {
  const [s, w, n, e] = boxOf(place).map((v) => v.toFixed(5));
  const wide = Math.max(place.width, place.height);
  const region = isRegion(place);
  const upTo =
    wide > 90_000 ? 4 : wide > 45_000 ? 5 : wide > 20_000 ? 6 : region ? 7 : ROADS.length;
  const area = region
    ? [
        `["natural"~"^(${NATURAL})$"]`,
        `["landuse"~"^(${LAND}|${HOMES}|basin|reservoir)$"]`,
        `["leisure"~"^(park|golf_course)$"]`,
      ]
    : [
        `["natural"~"^(${NATURAL})$"]`,
        `["waterway"~"^(riverbank|dock)$"]`,
        `["landuse"~"^(${LAND}|basin|reservoir)$"]`,
        `["leisure"~"^(${LEISURE})$"]`,
        `["amenity"="grave_yard"]`,
        `["highway"="pedestrian"]["area"="yes"]`,
        `["place"="square"]`,
      ];
  // Too small to see: anything with an outline shorter than this.
  const least = region ? `(if:length()>${Math.round(wide / 32)})` : "";
  const rivers = region ? "river" : "river|stream|canal";
  const places = region ? "city|town|village|suburb" : "suburb|quarter|neighbourhood";
  return `[out:json][timeout:60][maxsize:268435456][bbox:${s},${w},${n},${e}];(
way["highway"~"^(${ROADS.slice(0, upTo).join("|")})(_link)?$"]["area"!="yes"];
way["natural"="coastline"];
${area.map((a) => `way${a}${least};relation["type"="multipolygon"]${a}${least};`).join("\n")}
node["place"~"^(${places})$"];
node["natural"="volcano"];
way["waterway"~"^(${rivers})$"]["tunnel"!~"."]["intermittent"!="yes"]${least};
node["waterway"="waterfall"];
);out geom qt;
${region ? "" : '(way["building"];relation["building"];);out tags bb qt;'}`;
}

/** What other sources know about a place. Without it the land is flat and green. */
export interface Land {
  /** Real metres above the sea, on a grid over the whole place, row by row from the northwest. */
  across: number;
  heights: number[];
  climate: Climate[];
}

interface Spot {
  lat: number;
  lon: number;
}
interface Element {
  type: "node" | "way" | "relation";
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  nodes?: number[];
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  geometry?: (Spot | null)[];
  members?: { type: string; role: string; geometry?: (Spot | null)[] }[];
}

const CLASS: Record<string, number> = {
  motorway: ROAD.highway,
  trunk: ROAD.boulevard,
  primary: ROAD.boulevard,
  secondary: ROAD.avenue,
  tertiary: ROAD.avenue,
};

const has = (words: string, value: string | undefined): boolean =>
  value !== undefined && words.split("|").includes(value);

/**
 * Which tags mean which zone. A later line lies on top of an earlier one: a park on a meadow, a pond's
 * reeds in the park. Homes and shops are not here: `guess.ts` works those out from the buildings.
 */
const GROUND: [ZoneName, (t: Record<string, string>) => boolean][] = [
  [
    "countryside",
    (t) => has("farmland|farmyard|orchard|vineyard|greenhouse_horticulture|allotments", t.landuse),
  ],
  ["rice-fields", (t) => t.landuse === "paddy" || (t.landuse === "farmland" && t.crop === "rice")],
  ["grassland", (t) => has("grass|meadow", t.landuse) || t.natural === "grassland"],
  ["desert", (t) => has("sand|dune", t.natural)],
  ["rock", (t) => has("bare_rock|scree|shingle", t.natural)],
  ["bushland", (t) => has("scrub|heath", t.natural)],
  ["woodland", (t) => t.landuse === "forest" || t.natural === "wood"],
  ["snow", (t) => t.natural === "glacier"],
  ["wetland", (t) => t.natural === "wetland"],
  ["mangrove", (t) => t.natural === "wetland" && t.wetland === "mangrove"],
  ["salt-flat", (t) => t.landuse === "salt_pond"],
  ["suburbs", (t) => t.landuse === "residential"],
  ["shopping", (t) => has("commercial|retail", t.landuse)],
  ["industry", (t) => has("industrial|port|quarry|depot|landfill", t.landuse)],
  ["railway", (t) => t.landuse === "railway"],
  ["parks", (t) => has(LEISURE, t.leisure) || has("recreation_ground|village_green", t.landuse)],
  ["cemetery", (t) => t.landuse === "cemetery" || t.amenity === "grave_yard"],
  ["square", (t) => t.place === "square" || t.highway === "pedestrian"],
];

/** The line in `GROUND`, or -1. */
const groundOf = (t: Record<string, string>): number =>
  GROUND.reduce((found, [, is], line) => (is(t) ? line : found), -1);

/** A strip of grass along a road, or somebody's garden, is not a zone. In square metres. */
const LEAST = 500;

const isWater = (t: Record<string, string>): boolean =>
  t.natural === "water" || t.waterway !== undefined || has("basin|reservoir", t.landuse);

const same = (a: Ring, i: number, b: Ring, j: number): boolean =>
  a.at(i) === b.at(j) && a.at(i + 1) === b.at(j + 1);
const reversed = (r: Ring): Ring => {
  const out: Ring = [];
  for (let i = r.length - 2; i >= 0; i -= 2) out.push(r[i] as number, r[i + 1] as number);
  return out;
};

/** Twice the area of a ring. More than 0 when it runs clockwise on the screen. */
function signedArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    a += (r[j] as number) * (r[i + 1] as number) - (r[i] as number) * (r[j + 1] as number);
  }
  return a;
}

/**
 * Loose lines that share their ends, glued into long ones. `turn`: a line may be used backwards. An
 * island can have thousands of pieces, so it looks up who starts where.
 */
function glue(lines: Ring[], turn: boolean): Ring[] {
  const key = (r: Ring, i: number) => `${r.at(i)},${r.at(i + 1)}`;
  const at = new Map<string, number[]>();
  const note = (k: string, i: number) => {
    const known = at.get(k);
    if (known) known.push(i);
    else at.set(k, [i]);
  };
  const isEnd = new Set<string>();
  lines.forEach((l, i) => {
    note(key(l, 0), i);
    if (turn) note(key(l, -2), i);
    else isEnd.add(key(l, -2));
  });
  // A line nobody runs into has to come first, or it would be cut off from what follows.
  const heads = [...lines.keys()].filter((i) => !isEnd.has(key(lines[i] as Ring, 0)));
  const used = new Set<number>();
  const out: Ring[] = [];
  for (const first of [...heads, ...lines.keys()]) {
    if (used.has(first)) continue;
    used.add(first);
    const start = lines[first] as Ring;
    const pieces = [start];
    const home = key(start, 0);
    let here = key(start, -2);
    while (here !== home) {
      const next = at.get(here)?.find((i) => !used.has(i));
      if (next === undefined) break;
      used.add(next);
      const line = lines[next] as Ring;
      const piece = key(line, 0) === here ? line : reversed(line);
      pieces.push(piece.slice(2));
      here = key(piece, -2);
    }
    out.push(pieces.flat());
  }
  return out;
}

/** Outlines in pieces as closed rings. A line that never closes is left out. */
export const closeRings = (lines: Ring[]): Ring[] =>
  glue(
    lines.filter((l) => l.length >= 4),
    true,
  )
    .filter((ring) => same(ring, 0, ring, -2) && ring.length >= 8)
    .map((ring) => ring.slice(0, -2));

/** The part of a line inside a frame, in as many pieces as it takes. */
export function insideFrame(line: Ring, hw: number, hh: number): Ring[] {
  const out: Ring[] = [];
  let now: Ring = [];
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
    let [from, to] = [0, 1];
    for (const [p, d, h] of [
      [ax, bx - ax, hw],
      [ay, by - ay, hh],
    ] as const) {
      if (d === 0) {
        if (p < -h || p > h) to = -1;
        continue;
      }
      const [t0, t1] = d > 0 ? [(-h - p) / d, (h - p) / d] : [(h - p) / d, (-h - p) / d];
      from = Math.max(from, t0);
      to = Math.min(to, t1);
    }
    if (from >= to) {
      if (now.length > 0) out.push(now);
      now = [];
      continue;
    }
    if (from > 0 && now.length > 0) {
      out.push(now);
      now = [];
    }
    if (now.length === 0) now.push(ax + (bx - ax) * from, ay + (by - ay) * from);
    now.push(ax + (bx - ax) * to, ay + (by - ay) * to);
    if (to < 1) {
      out.push(now);
      now = [];
    }
  }
  if (now.length > 0) out.push(now);
  return out;
}

/**
 * The sea, from coastlines. They always have land on their left and water on their right, but they
 * only run through the frame; this walks along the frame to close them.
 */
export function seaFrom(coast: Ring[], hw: number, hh: number): Shape[] {
  // Pieces of one coast first become one line, or the loose ends in the middle go nowhere.
  const lines = glue(
    coast.filter((l) => l.length >= 4),
    false,
  );
  const round = 4 * (hw + hh);
  /** How far along the frame, clockwise on the screen from the top left corner. */
  const along = (x: number, y: number): number => {
    const near = 0.5;
    if (y < -hh + near) return x + hw;
    if (x > hw - near) return 2 * hw + y + hh;
    if (y > hh - near) return 2 * hw + 2 * hh + (hw - x);
    return 4 * hw + 2 * hh + (hh - y);
  };
  const corners = [0, 2 * hw, 2 * hw + 2 * hh, 4 * hw + 2 * hh];
  const cornerAt: Ring[] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  const islands: Ring[] = [];
  const open: Ring[] = [];
  for (const line of lines) {
    const pieces = insideFrame(line, hw, hh);
    const whole =
      pieces.length === 1 && same(line, 0, line, -2) && pieces[0]?.length === line.length;
    if (whole) islands.push(line.slice(0, -2));
    else {
      // A closed line that leaves the frame starts somewhere inside: join its two halves again.
      const [first, last] = [pieces[0], pieces[pieces.length - 1]];
      if (first && last && first !== last && same(line, 0, line, -2) && same(last, -2, first, 0)) {
        pieces[0] = [...last, ...first.slice(2)];
        pieces.pop();
      }
      for (const p of pieces) {
        const edge = (x: number, y: number) => Math.abs(x) > hw - 0.5 || Math.abs(y) > hh - 0.5;
        // A coast that stops in the middle of nowhere is a hole in the data.
        if (edge(p[0] as number, p[1] as number) && edge(p.at(-2) as number, p.at(-1) as number))
          open.push(p);
      }
    }
  }
  const seas: Ring[] = [];
  const ends = open.map((l) => ({
    from: along(l[0] as number, l[1] as number),
    to: along(l.at(-2) as number, l.at(-1) as number),
  }));
  const used = new Set<number>();
  for (let first = 0; first < open.length; first++) {
    if (used.has(first)) continue;
    const ring: Ring = [];
    let at = first;
    while (!used.has(at)) {
      used.add(at);
      ring.push(...(open[at] as Ring));
      // Water is on the right. Leaving the frame, that is further round it, clockwise.
      const here = (ends[at] as (typeof ends)[number]).to;
      const ahead = (v: number) => (v - here + round) % round;
      let next = first;
      for (let k = 0; k < open.length; k++) {
        if (used.has(k) && k !== first) continue;
        if (ahead((ends[k] as (typeof ends)[number]).from) < ahead(ends[next]?.from ?? 0)) next = k;
      }
      const stop = ahead((ends[next] as (typeof ends)[number]).from);
      corners
        .map((c, k) => ({ far: ahead(c), at: cornerAt[k] as Ring }))
        .filter((c) => c.far > 0 && c.far < stop)
        .sort((a, b) => a.far - b.far)
        .forEach((c) => {
          ring.push(...c.at);
        });
      at = next;
    }
    if (ring.length >= 6) seas.push(ring);
  }
  // With y down, land on the left of a ring means it runs the negative way round.
  const lands = islands.filter((r) => signedArea(r) < 0);
  const lakes = islands.filter((r) => signedArea(r) >= 0);
  if (seas.length === 0 && lands.length > 0) seas.push(cornerAt.flat());
  // One shape: inside it every next ring turns water into land and back.
  return seas.length + lakes.length === 0 ? [] : [[...seas, ...lands], ...lakes.map((l) => [l])];
}

/** Streets in the data are cut up at every crossing and name change. This glues them together. */
function joined(roads: { road: number; line: Ring; from: number; to: number }[]): SketchRoad[] {
  const at = new Map<number, number[]>();
  const note = (node: number, i: number) => {
    const known = at.get(node);
    if (known) known.push(i);
    else at.set(node, [i]);
  };
  roads.forEach((r, i) => {
    note(r.from, i);
    note(r.to, i);
  });
  const gone = new Set<number>();
  for (const [node, both] of at) {
    if (both.length !== 2) continue;
    const [i, j] = both as [number, number];
    const [a, b] = [roads[i], roads[j]];
    if (!a || !b || i === j || a.road !== b.road) continue;
    const head = a.to === node ? a.line : reversed(a.line);
    const tail = b.from === node ? b.line : reversed(b.line);
    const far = b.from === node ? b.to : b.from;
    roads[i] = {
      road: a.road,
      line: [...head, ...tail.slice(2)],
      from: a.to === node ? a.from : a.to,
      to: far,
    };
    gone.add(j);
    const others = at.get(far);
    if (others) others[others.indexOf(j)] = i;
  }
  return roads.filter((_, i) => !gone.has(i)).map(({ road, line }) => ({ road, line }));
}

function lengthOf(line: Ring): number {
  let sum = 0;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
    sum += Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
  }
  return sum;
}

const middleOf = (ring: Ring): [number, number] => {
  let [x, y] = [0, 0];
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i] as number;
    y += ring[i + 1] as number;
  }
  return [(x * 2) / ring.length, (y * 2) / ring.length];
};

/**
 * On a map of a whole island a town is a dot, and a game needs a town you can drive round in. So every
 * city gets a middle with towers, and a town that nobody outlined gets a circle of houses.
 */
function townsOf(
  towns: { x: number; y: number; kind: string }[],
  areas: Sketch["areas"],
  homes: ZoneName,
  tropics: boolean,
): Sketch["areas"] {
  const round = (x: number, y: number, r: number): Shape => [
    Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      const far = r * (0.86 + 0.14 * Math.sin(i * 2.3 + x));
      return [Math.round(x + Math.cos(a) * far), Math.round(y + Math.sin(a) * far)];
    }).flat(),
  ];
  const lived = new Set([ZONES.indexOf(homes), ZONES.indexOf("shopping")]);
  const known = (x: number, y: number) =>
    areas.some((a) => lived.has(a.zone) && inShape(a.shape, x, y));
  const zone = (name: ZoneName) => ZONES.indexOf(name);
  const out: Sketch["areas"] = [];

  // Shrunk this much, neighbours would lie on top of each other. The biggest one stays.
  const order = ["city", "town", "suburb", "village"];
  const kept: { x: number; y: number }[] = [];
  const apart = [...towns]
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .filter(({ x, y }) => {
      const free = kept.every((k) => (k.x - x) ** 2 + (k.y - y) ** 2 > 520 ** 2);
      if (free) kept.push({ x, y });
      return free;
    });
  for (const { x, y, kind } of apart) {
    if (kind === "city") {
      out.push({ zone: zone(homes), shape: round(x, y, 620) });
      out.push({ zone: zone("city-blocks"), shape: round(x, y, 400) });
      out.push({ zone: zone("downtown"), shape: round(x, y, 230) });
    } else if (kind === "town") {
      if (!known(x, y)) out.push({ zone: zone(homes), shape: round(x, y, 330) });
      out.push({ zone: zone("shopping"), shape: round(x, y, 110) });
    } else if (!known(x, y)) {
      out.push({ zone: zone(tropics ? "village" : homes), shape: round(x, y, 170) });
    }
  }
  // The same kinds together: every change of kind costs time later on. The middle lies on top.
  const layers = [zone("village"), zone(homes), zone("shopping"), zone("city-blocks")];
  const layer = (z: number) => (layers.includes(z) ? layers.indexOf(z) : layers.length);
  return out.sort((a, b) => layer(a.zone) - layer(b.zone));
}

/** Reads an answer to `question`. */
export function sketchOf(place: Place, answer: unknown, land?: Land): Sketch {
  const elements = (answer as { elements?: Element[] }).elements ?? [];
  const width = Math.min(LIMIT.most, place.width * place.stretch);
  const height = Math.min(LIMIT.most, place.height * place.stretch);
  const [hw, hh] = [width / 2, height / 2];
  const sx = EARTH * Math.cos((place.lat * Math.PI) / 180) * place.stretch;
  const sy = EARTH * place.stretch;
  const tidy = (v: number) => Math.round(v * 10) / 10;
  const ringOf = (points: (Spot | null)[] | undefined): Ring =>
    (points ?? []).flatMap((p) =>
      p ? [tidy((p.lon - place.lon) * sx), tidy((place.lat - p.lat) * sy)] : [],
    );
  const touches = (ring: Ring): boolean => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i] as number);
      x1 = Math.max(x1, ring[i] as number);
      y0 = Math.min(y0, ring[i + 1] as number);
      y1 = Math.max(y1, ring[i + 1] as number);
    }
    return x0 < hw && x1 > -hw && y0 < hh && y1 > -hh;
  };
  const roads: { road: number; line: Ring; from: number; to: number }[] = [];
  const tunnels: typeof roads = [];
  /** Rivers in pieces, by how wide they are. */
  const streams = new Map<number, Ring[]>();
  const falls: Fall[] = [];
  const coast: Ring[] = [];
  const buildings: Building[] = [];
  const grounds: { line: number; shape: Shape; big: boolean }[] = [];
  const sketch: Sketch = {
    name: place.name,
    width: Math.round(width),
    height: Math.round(height),
    base: "land",
    roads: [],
    areas: [],
    cuts: [],
    beaches: [],
    names: [],
    credit: CREDIT,
  };
  const region = isRegion(place);
  const volcano = elements.some((e) => e.tags?.natural === "volcano");
  /** Real metres above the sea at a spot of the map. */
  const heightOf = (x: number, y: number): number => {
    if (!land) return 0;
    const rows = land.heights.length / land.across;
    const i = Math.round(((x + hw) / width) * (land.across - 1));
    const j = Math.round(((y + hh) / height) * (rows - 1));
    return land.heights[Math.min(rows - 1, Math.max(0, j)) * land.across + i] ?? 0;
  };
  const natureAt = (x: number, y: number): ZoneName | null => {
    const [lat, lon] = [place.lat - y / sy, place.lon + x / sx];
    const weather = climateAt(land?.climate ?? [], lat, lon, heightOf(x, y));
    return weather && natureOf(weather, lat, lon, volcano);
  };
  const flat = hasFlatRoofs(place.lat, place.lon);
  const tropics = Math.abs(place.lat) < 30;
  const setting = (x: number, y: number) => ({
    nature: ZONES.indexOf(natureAt(x, y) ?? "grassland"),
    hot: tropics,
    flat,
  });
  const towns: { x: number; y: number; kind: string }[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    if (e.type === "node") {
      const [x, y] = ringOf([{ lat: e.lat ?? 0, lon: e.lon ?? 0 }]) as [number, number];
      if (Math.abs(x) >= hw || Math.abs(y) >= hh) continue;
      if (t.waterway) {
        const high = (Number.parseFloat(t.height ?? "") || 12) * place.stretch;
        // Shrunk with the rest of a country, a small one is only a splash.
        if (high >= 4) falls.push({ x, y, high });
        continue;
      }
      if (t.name) sketch.names.push({ text: t.name, x, y });
      if (t.place) towns.push({ x, y, kind: t.place });
      continue;
    }
    if (t.building && !e.geometry && !e.members) {
      if (!e.bounds) continue;
      const { minlat, minlon, maxlat, maxlon } = e.bounds;
      const [x0, y0, x1, y1] = ringOf([
        { lat: maxlat, lon: minlon },
        { lat: minlat, lon: maxlon },
      ]) as [number, number, number, number];
      // Most houses stand at an angle in the box round them.
      const size = (((x1 - x0) * (y1 - y0)) / place.stretch ** 2) * 0.65;
      const floors = Number.parseFloat(t["building:levels"] ?? "") || 0;
      const high = Number.parseFloat(t.height ?? "") || 0;
      buildings.push({
        x: (x0 + x1) / 2,
        y: (y0 + y1) / 2,
        wide: x1 - x0,
        deep: y1 - y0,
        size,
        floors: floors || high / 3.2,
        kind: t.building,
      });
      continue;
    }
    if (t.highway && t.area !== "yes" && e.type === "way") {
      const line = ringOf(e.geometry);
      if (line.length < 4 || !touches(line)) continue;
      const [from, to] = [e.nodes?.[0] ?? -1, e.nodes?.at(-1) ?? -2];
      // A slip road is one lane wide, whatever it leads to.
      const road = CLASS[t.highway] ?? ROAD.street;
      // A way through a building, or under a railway, is not a tunnel you drive into.
      if (t.tunnel && t.tunnel !== "no") {
        if (t.tunnel === "yes") tunnels.push({ road, line, from, to });
      } else roads.push({ road, line, from, to });
      continue;
    }
    if (has("river|stream|canal", t.waterway)) {
      const line = ringOf(e.geometry);
      if (line.length < 4 || !touches(line)) continue;
      const real = { river: 24, canal: 13, stream: 5 }[t.waterway as "river"] * place.stretch;
      const wide = (Number.parseFloat(t.width ?? "") || 0) * place.stretch;
      // On the map of an island a real river would be a hair wide.
      const m = Math.round(region ? 14 : Math.min(120, Math.max(4, wide || real)));
      streams.set(m, [...(streams.get(m) ?? []), line]);
      continue;
    }
    if (t.natural === "coastline") {
      coast.push(simpler(ringOf(e.geometry), region ? 4 : 0.5));
      continue;
    }
    const rings =
      e.type === "way"
        ? closeRings([ringOf(e.geometry)])
        : closeRings(
            (e.members ?? []).filter((m) => m.type === "way").map((m) => ringOf(m.geometry)),
          );
    const shape = rings.map((r) => simpler(r, region ? 6 : 1)).filter((r) => r.length >= 6);
    if (!shape.some(touches)) continue;
    if (isWater(t)) sketch.cuts.push(shape);
    else if (t.natural === "beach") sketch.beaches.push(shape);
    else {
      const line = groundOf(t);
      const size = shape.reduce((most, r) => Math.max(most, Math.abs(signedArea(r)) / 2), 0);
      const least = t.leisure === "garden" ? LEAST * 5 : LEAST;
      const scale = region ? 1.5 : place.stretch ** 2;
      const big = size > 400_000 * place.stretch ** 2;
      if (line >= 0 && size > least * scale) grounds.push({ line, shape, big });
    }
  }
  sketch.cuts.push(...seaFrom(coast, hw, hh));
  const homes: ZoneName = flat ? "medina" : "suburbs";
  sketch.areas = grounds
    .sort((a, b) => a.line - b.line)
    .map(({ line, shape, big }) => {
      const [zone] = GROUND[line] as (typeof GROUND)[number];
      const [x, y] = middleOf(shape[0] as Ring);
      const nature = natureAt(x, y);
      let kind = localKind(zone, nature);
      // A "park" of this size outside a temperate town is a reserve, not lawns and football.
      if (kind === "parks" && big && nature && nature !== "grassland") kind = nature;
      if (kind === "desert" && isRed(place.lat, place.lon)) kind = "red-desert";
      if (kind === "rock" && volcano) kind = "lava";
      if (kind === "suburbs") kind = homes;
      return { zone: ZONES.indexOf(kind), shape };
    });
  if (isRed(place.lat, place.lon)) sketch.red = true;
  if (region) sketch.areas.push(...townsOf(towns, sketch.areas, homes, tropics));
  if (buildings.length > 0 || land) {
    sketch.guess = guessFrom(buildings, width, height, place.stretch, setting);
  }
  if (land) {
    sketch.relief = {
      cell: width / (land.across - 1),
      across: land.across,
      heights: land.heights.map((h) => Math.round(Math.max(0, h) * place.stretch * 10) / 10),
    };
  }
  // A bit past the edge, so a road or a river runs right up to it.
  const onMap = (line: Ring): Ring[] =>
    insideFrame(simpler(line, region ? 3 : 0.8), hw + 30, hh + 30).map((part) => part.map(tidy));
  sketch.roads = joined(roads).flatMap(({ road, line }) =>
    onMap(line).map((part) => ({ road, line: part })),
  );
  for (const { road, line } of joined(tunnels)) {
    for (const part of onMap(line)) {
      if (lengthOf(part) > 45) sketch.roads.push({ road, line: part, tunnel: true });
    }
  }
  const rivers = [...streams].flatMap(([wide, lines]) =>
    glue(lines, false)
      .flatMap(onMap)
      .filter((line) => lengthOf(line) > 120)
      .map((line) => ({ line, wide })),
  );
  if (rivers.length > 0) sketch.rivers = rivers;
  if (falls.length > 0) sketch.falls = falls.map((f) => ({ ...f, high: tidy(f.high) }));
  const landmarks = LANDMARK_NAMES.flatMap((kind) =>
    landmarkOf(kind).places.flatMap(([lat, lon, turn]): SketchLandmark[] => {
      const [x = 0, y = 0] = ringOf([{ lat, lon }]);
      return Math.abs(x) < hw - 25 && Math.abs(y) < hh - 25 ? [{ kind, x, y, turn }] : [];
    }),
  );
  if (landmarks.length > 0) sketch.landmarks = landmarks;
  return sketch;
}
